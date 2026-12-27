# Architecture

Mint is three Cloudflare Workers, one Durable Object class and one D1 database, all on the free plan.

## Pieces

| Piece           | What it does                                                                                        |
| --------------- | --------------------------------------------------------------------------------------------------- |
| `mint-intake`   | The only public way in for webhooks. Checks the Stripe signature, saves the event, answers Stripe.  |
| `mint-delivery` | Sends events to apps, retries, pauses failing apps, opens outages, sends alerts. No public address. |
| `mint-web`      | The dashboard and its API, on one address so the sandbox cookie works.                              |
| `mint-test-app` | Two fake shops (Orders and Stock) that can succeed, fail or answer too slowly, for the demo.        |
| `mint-db`       | One D1 database. It is the source of truth.                                                         |

Intake is separate so a dashboard change can't break the part that must never fail.

## Path of an event

1. Intake checks the Stripe signature on the exact bytes received, before parsing anything.
2. In one D1 transaction it saves the event and creates one delivery per app. Only then does it answer 200. If the save fails, it answers 503.
3. Intake wakes the sender for each app directly.
4. Each app has its own Durable Object. It claims a delivery, records the try, signs the event with that app's secret and sends it. A slow app only delays itself.
5. A one-minute check picks up anything that was missed, so losing a timer never loses an event.

## Why not Queues

Cloudflare Queues on the free plan drop messages after 24 hours. A shared queue also lets a slow app hold up deliveries to other apps. Durable Objects give each app its own sender and exact timers. A direct wake cuts a healthy delivery's worst case from about 13 s to 0.13 s, because alarms can start up to 15 s late.

## Delivery rules

- An app has 10 seconds to answer; at most 6 requests at once per app.
- Retries: 10 s, 30 s, 1, 2, 5 and 15 minutes, then every 15 minutes for 24 hours. After that the event is kept and marked "Needs you".
- After 5 failures in a row across different events, the app is paused and tested once a minute. When it recovers, requests go out 1, 2, 4, 6 at a time.
- Delivery is at least once. Each try is recorded before sending, with a 60-second claim. If Mint crashes after sending but before recording success, the claim expires and the event is sent again.

**The trade-off:** an app may receive the same event twice, but it shouldn't lose one. Apps should ignore event IDs they've already handled; Mint sends `x-mint-event-id` on every delivery.

## Failures and alerts

- Events with a bad signature are saved but not delivered. They're held, and rechecked when the signing secret changes. The limit is 1,000 events or 50 MB per sender. Past it, intake refuses new events so Stripe retries.
- An outage opens when an app is paused or has failed for 1 minute, and closes at the first success.
- Alerts go to the dashboard and an optional Slack or Discord webhook: at 10 minutes, a reminder at 1 hour, when retries stop at 24 hours, and on recovery with the count delivered. One alert per outage and kind, never one per event. Alert text never includes the event body.
- Sending events again previews how many go to each app first. At most 1,000 sends at a time (one event to two apps counts as two) and 5 per second per app.

## Isolation and safety

- Each visitor's demo is a separate sandbox, found by a random cookie. Only hashes of the cookie and the private phone link are stored.
- A visitor can add their own app: Mint sends a 6-digit code to that app, and events only go there after the code is entered. The code lasts 30 minutes and allows 5 guesses.
- App addresses must be https, with no IP addresses, local names or custom ports. Redirects aren't followed. Cloudflare also refuses to fetch a public name that points at a private address; I tested that live and it blocked five such names.

## Testing

Tests crash Mint at every database call and at every request and check that every event still arrives. Other tests run it locally with a sped-up clock and the fake apps. Measured live: 500 events at once all delivered in 4.9 s, none twice; 100 events in 10 s all accepted. The full list is in `NOTES.md`.

## Limits

- Delivery is at least once and order isn't guaranteed.
- The free plan allows 100,000 database rows written a day. At about 19 rows per event with two apps, that's roughly 5,200 events a day. Past the limit, Mint refuses new events (503) and Stripe retries them.
- Login with WorkOS is built on a separate branch but not deployed: WorkOS production needs a card on file.
