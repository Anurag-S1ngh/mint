# Mint: research and decisions

Working notes behind `PRODUCT.md` and `ARCHITECTURE.md`. Limits and vendor claims
were read from the linked pages on 24–25 December 2026 and may change.

## Rules

- **Never touch, rename or delete anything else in the Cloudflare account.** It holds
  other projects. List names read-only before the first deploy, and never use
  Alchemy's `--adopt`, which takes over resources it did not create.
- **Check every new name is unused before its first deploy.** Alchemy silently reuses a D1
  database that already has the same name, and uploading a Worker overwrites one with the
  same name. Everything we create starts with `mint-`.
- Nothing has been deployed yet. Deploy only when asked.
- Build on the free plan. Its daily limits are shared by the whole account.
- Due 28 December 2026. Paxel runs last, after the build.

## Decisions

| Decision                                                        | Why                                                                          |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Push model: save first, then deliver. Apps never poll           | Reply 200 only once the event is safely stored                               |
| All Cloudflare: Workers, D1, Durable Objects, a one-minute cron | No sleeping server, per-minute cron and exact timers on the free plan        |
| One Durable Object per receiving app, not one shared queue      | A slow app only delays itself. Free Queues also drop messages after 24 hours |
| D1 is the source of truth                                       | Losing a timer never loses an event; cron finds overdue work                 |
| Intake is its own small Worker                                  | A dashboard change can't break the part that must never fail                 |
| Test receiver is its own Worker                                 | Reviewers get a real HTTP target without setting up a server                 |
| No login; a private sandbox per visitor                         | Reviewers don't affect each other                                            |
| Riya can add her own app, after confirming a code               | See "Confirming a new app"                                                   |
| Extra feature: the outage report                                | Retries fix the events, but not the customers                                |

### Delivery

- Retries: 10s, 30s, 1m, 2m, 5m, then every 15m for 24 hours. After that the event is
  marked "Needs you", kept, and can be replayed at any time.
- 10-second timeout, at most 6 requests at once per app.
- After 5 failures in a row across different events, pause that app and test it once a
  minute. On recovery, release the backlog gradually.
- Record each attempt before sending, with a 60-second claim. If we crash, the claim
  expires and we send again.
- We promise at least once, not exactly once. Apps must ignore event IDs they have
  already handled. Order is not guaranteed.

### Alerts (dashboard, plus a Slack or Discord webhook)

- The dashboard shows a problem from the first failure, and when Riya will be alerted.
- Alert after 10 minutes of failure, one reminder at 1 hour, then a recovery message
  with the delivered count once the backlog is cleared.
- The 10-minute rule also covers one event that keeps failing while its app is fine.
- An app that fails again within 10 minutes reopens the same outage.
- When retries stop at 24 hours: one alert per app, not per event.
- Bad signatures: one alert per sender when the first event is held. It can fire again
  only after the secret is fixed or the held events are reviewed.
- Alerts never include the event payload.

### Signatures and duplicates

- Verify on arrival, then sign again on every delivery with a fresh timestamp and a
  secret we issue per app, in the sender's own format. Stripe's libraries reject
  signatures older than 5 minutes. Never alter the raw body.
- Failed signature: save it, reply 200, never deliver it. After the secret is fixed,
  recheck held events against their arrival time and deliver those that pass.
- Cap held events per sender. Past the cap, return an error so the sender retries.
- Duplicates match on sender plus event ID, and only against verified events, so a fake
  event can't block a real one. Record them as "arrived again, not resent".
- Stripe can send two events with different IDs for one change, so apps still need
  their own check.

### Confirming a new app

Delivery to a new address starts only after its owner proves they control it. Without
this, anyone could use Mint to flood someone else's website.

1. Mint sends one request containing a code to the new address.
2. Riya reads the code in her app's logs and enters it in Mint.
3. Only then are events delivered. Changing the address needs a new code.

- The code expires after 10 minutes and allows 5 tries.
- Limit sends per sandbox **and** per target address, because sandboxes are free to make.
- **Never show the reply to the code request.** Some sites echo back what they receive,
  which would reveal the code to someone who doesn't own the address.
- The built-in test receiver skips the code.

### Blocking private addresses (SSRF)

- Cloudflare blocks raw IP addresses and names that resolve to private ranges, but only
  once deployed: https://developers.cloudflare.com/workers/runtime-apis/fetch/#outbound-fetch-ip-protections
- We also require HTTPS on the standard port, reject IP addresses, local names and
  passwords in URLs, refuse redirects, and refuse our own intake address (loops).

### Speed up time

Same retry and alert code, with a different list of waits: alert at 10s, reminder at
30s, stop at 60s, 3-second timeout. One sandbox only, locked during an outage, and
labelled on the banner, alerts and reports.

## Pages

1. **Now:** one sentence on whether anything needs Riya, then problems, then each app.
2. **Events:** search, filter, replay one or hundreds. Held and duplicate events too.
3. **Event detail:** what arrived, where it went, every reply, then the payload.
4. **Outages:** each opens its report of customers, orders, amounts and status.
5. **Setup:** senders, apps, secrets, alert channel.
6. **Test bench:** send 1 or 100 events; make apps succeed, fail or respond slowly.

The outage report only covers events that reached us. "Delivered" means the app replied
200, not that the order exists. GitHub events have no customer.

Rejected extras: comparing with Stripe's records (needs live API keys), AI explanations
(guesswork during an outage), payload editing (risky).

## Free limits that shaped the design

| Service                 | Limit                                                          | Source                                                              |
| ----------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------- |
| Workers                 | 100,000 requests/day, 10 ms CPU, 50 outgoing requests per call | https://developers.cloudflare.com/workers/platform/limits/          |
| D1                      | 100,000 rows written/day, 500 MB per database                  | https://developers.cloudflare.com/d1/platform/pricing/              |
| Durable Objects         | 100,000 requests/day; alarms run at least once                 | https://developers.cloudflare.com/durable-objects/platform/pricing/ |
| Queues (not used)       | 10,000 operations/day, 24-hour retention                       | https://developers.cloudflare.com/queues/platform/limits/           |
| Vercel Hobby (not used) | Cron once a day                                                | https://vercel.com/docs/cron-jobs/usage-and-pricing                 |
| Neon Free (not used)    | 100 compute-hours/month                                        | https://neon.com/docs/introduction/plans                            |

About 5,000 events/day fits in D1's free writes. This is an estimate, not measured.

## Senders

- **Stripe** retries for up to 3 days: https://docs.stripe.com/webhooks
- **Shopify** retries 8 times over 4 hours: https://shopify.dev/docs/apps/build/webhooks/subscribe/https
- **GitHub** never retries by itself, so an event is lost if our intake is down:
  https://docs.github.com/en/webhooks/using-webhooks/handling-failed-webhook-deliveries

## Competitors

Verified against the linked page unless marked otherwise.

**Hookdeck** (closest to Mint)

- 4.8 from 71 reviews. Complaints: price, a complex interface, and one reviewer on
  hard-to-find settings: https://www.g2.com/products/hookdeck/reviews
- Duplicate checks are best-effort, 1 hour at most: https://hookdeck.com/docs/deduplication
- Slack starts at $39/month: https://hookdeck.com/pricing. Email alerts also exist.
- Holds failed signatures for retry: https://hookdeck.com/docs/requests
- A bad setting took intake down for 2 minutes in November 2025. Events from senders
  that don't retry were lost: https://hookdeck.notion.site/HTTP-Ingestion-Outage-2a2783a05de280838ec6eba29de797bf
- A Cloudflare outage disrupted it the same month. We share that risk:
  https://status.hookdeck.com/incident/769069
- Outpost, its open-source sender, doesn't keep events for turned-off apps (open issue):
  https://github.com/hookdeck/outpost/issues/611

**Svix**

- 5.0 from 14 reviews. One reviewer each on price and admin speed:
  https://www.g2.com/products/svix/reviews
- Svix Ingest receives, verifies, retries and fans out, so it competes directly:
  https://www.svix.com/ingest/
- Turns off an endpoint after 5 days of failures, notifies the account, and lets you
  switch this off: https://docs.svix.com/retries

**Convoy**

- Pausing failing endpoints needs a licence and is off by default:
  https://www.getconvoy.io/docs/product-manual/circuit-breaker
- Retries stopped after a 2023 update, since fixed: https://github.com/frain-dev/convoy/issues/1811

**Not verified**

- That none of them has a customer-level outage report. None appeared in their docs
  indexes or a web search, but one could exist.
- How they feel to use. We read docs, reviews and issues, but didn't use the products.

**Corrected along the way**

- We first cited Convoy issue 2074 as an event that returned 200 and never appeared. The
  reporter had misconfigured their setup. Don't use it.
- We first described Svix as mainly for sending. Svix Ingest receives too.

**Our view:** these tools are organised around events and endpoints. Riya's question is
"which customers were hurt, and is it fixed?"

## Project setup

- Generated with Better-T-Stack 3.49.7; the exact command is in `bts.jsonc`.
- Deploy state is kept in `packages/infra/.alchemy/` and is not committed. The default,
  `Cloudflare.state()`, deploys an extra Worker to the account even from `bun run dev`:
  https://alchemy.run/state-store/. Don't lose this folder after the first deploy.
- Alchemy is a beta (2.0.0-beta.88), so keep its version pinned.

## Test first, once deploying is allowed

1. Whether `global_fetch_strictly_public` lets our Worker call the test receiver on
   `workers.dev`. Cloudflare's docs conflict: the [fetch page][fetch] says yes, the
   [custom domains page][domains] says only a service binding works. The fallback is a
   service binding, which skips the public internet and the address blocking.
2. Whether private addresses and redirects are really blocked.
3. Whether intake stays under 10 ms CPU with 100 events in 10 seconds.

[fetch]: https://developers.cloudflare.com/workers/runtime-apis/fetch/
[domains]: https://developers.cloudflare.com/workers/configuration/routing/custom-domains/
