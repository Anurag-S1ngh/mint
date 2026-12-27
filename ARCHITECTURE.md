# Architecture

Mint is four small Cloudflare Workers, one Durable Object per app and one D1 database, all on the free plan.

## The path of an event

```mermaid
flowchart TD
    S[Stripe] -->|webhook| I[mint-intake<br/>checks the signature]
    I -->|saves the event and<br/>one delivery per app| D[(D1 database)]
    I -.->|200 only after saving,<br/>503 if it can't| S
    I -->|wakes| O[Sender for Orders]
    I -->|wakes| K[Sender for Stock]
    O -->|signed again| A[Orders app]
    K -->|signed again| B[Stock app]
    O <-->|claims and results| D
    K <-->|claims and results| D
    C[Check every minute] -->|finds anything missed| D
    C -->|wakes| O
    C -->|wakes| K
    W[mint-web<br/>dashboard and API] <--> D
```

1. **Check.** Intake checks Stripe's signature on the exact bytes that arrived. An event that fails is saved and held, not sent on.
2. **Save.** It saves the event and one delivery per app in one transaction. Only then does it answer 200. If saving fails, it answers 503 and Stripe tries again.
3. **Wake.** It wakes the sender of each app. If that fails, a check that runs every minute finds the delivery.
4. **Send.** The sender claims the delivery, records the try, signs the event with that app's own secret and sends it.

| Worker          | Job                                                                      |
| --------------- | ------------------------------------------------------------------------ |
| `mint-intake`   | Receives webhooks. Separate, so a dashboard change can't break it.       |
| `mint-delivery` | The senders, retries, outages and alerts. No public address.             |
| `mint-web`      | The dashboard and its API.                                               |
| `mint-test-app` | Orders and Stock, two fake apps that can succeed, fail or answer slowly. |

## Data model

D1 is the source of truth. Timers only say when to look at it, so losing one never loses an event.

| Table                      | One row is                                                                                       |
| -------------------------- | ------------------------------------------------------------------------------------------------ |
| `sandboxes`                | One visitor's private copy. Everything below belongs to one.                                     |
| `senders`                  | A Stripe address and its signing secret                                                          |
| `apps`, `app_sources`      | An app that receives events, and which senders it listens to                                     |
| `events`                   | One webhook, with its body unchanged, and why it is held if it is                                |
| `deliveries`               | One event for one app: waiting, delivered or needs you, when to try next, and who has claimed it |
| `attempts`                 | One try: when, the answer and any error. Old tries are kept.                                     |
| `outages`, `outage_events` | One time an app was down, and the events it affected                                             |
| `alerts`                   | One message to send, so each goes out once per outage and kind                                   |
| `replays`, `replay_events` | One "Send again", and what it included                                                           |

The same event ID from the same sender is saved once. A repeat is counted, not sent again. A fake event can't block a real one, because only checked events count.

## If Mint crashes in the middle of a delivery

The try is recorded before the request goes out, with a claim that lasts 60 seconds. If Mint crashes, nobody marks the delivery as done, the claim runs out, and it is sent again. The tests crash Mint at every database call and every request, and check that each event still arrives.

## Can an app get the same event twice?

Yes. If the app got the event but Mint crashed before writing that down, Mint sends it again. I chose this over the other risk, which is losing it. Order isn't guaranteed either.

**What the app's developer should do:** save the event ID in the same transaction as the order, and answer 200 without doing anything if it is already there. Mint sends the ID as `x-mint-event-id` with every try.

## How one slow app can't delay the others

Each app has its own sender (a Durable Object), so they never wait for each other.

- An app has 10 seconds to answer, and gets at most 6 requests at once.
- **Retries:** after 10 s, 30 s, 1, 2, 5 and 15 minutes, then every 15 minutes for 24 hours. Then the event is kept and marked "Needs you".
- **Pause:** after 5 failures in a row on different events, the app gets one test a minute. When it works again, the waiting events go out 1, 2, 4, then 6 at a time.

I didn't use Cloudflare Queues because on the free plan they drop messages after 24 hours.

**Measured live:** 100 events in 10 seconds with one app down were all saved, and the healthy app's slowest delivery was 0.13 s. 500 events at once were all delivered in 4.9 s, none twice.

## Alerts

An outage alert goes out after 10 minutes, once more after 1 hour, and when the app is back. There is one alert per outage and kind, never one per event, and customers' details are never in it.

## Safety

- Each demo is found by a random cookie, and only its hash is saved.
- A new app must confirm a code before it gets any events, so Mint can't be used to flood someone else's site.
- App addresses must be https. IP addresses, local names and redirects are refused.

## What breaks first at 100 times the traffic

**1. Database writes.** An event for two apps writes about 19 rows. The free plan allows 100,000 a day, which is about 5,200 events. After that Mint refuses new events and Stripe retries them. I'd move to the paid plan first, then write fewer rows per event.

**2. One database for everyone.** D1 handles one write at a time, so big bursts would queue up at intake. I'd give each shop its own database and move large event bodies to R2.

**3. Six requests at once per app.** A big, healthy app would fall behind. I'd let the limit grow while the app answers quickly and shrink when it slows down.

I haven't tested this scale. The largest live burst was 500 events, and more than 1,000 waiting for one app is untested. More limits and measurements are in [`NOTES.md`](NOTES.md).
