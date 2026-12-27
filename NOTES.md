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
- Deployed so far: `mint-intake`, `mint-delivery`, `mint-test-app`, `mint-web` and `mint-db`. Deploy anything else only when
  asked.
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
- An app that fails again before the recovery message goes out continues the same outage. After
  it, a new outage starts, or Riya would believe it was still fine. (This replaces "within 10
  minutes".)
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

- The code expires after 30 minutes and allows 5 tries.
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

## First deployed tests, 25 December 2026

Deployed `mint-intake`, `mint-test-app` and `mint-db` on the free plan, then ran
`scripts/check-intake.ts` twice from India against the live address (served from Singapore).
CPU times are from Cloudflare's stored logs, which had all 200 requests.

|                              | Run 1, just after deploying | Run 2, about 45 seconds later |
| ---------------------------- | --------------------------- | ----------------------------- |
| Sent in 10 seconds           | 100                         | 100                           |
| Accepted with a 200          | 100                         | 100                           |
| Saved, body unchanged        | 100                         | 100                           |
| CPU, median                  | 2 ms                        | 1 ms                          |
| CPU, 95th percentile         | 7 ms                        | 3 ms                          |
| CPU, highest                 | **15 ms**                   | 9 ms                          |
| Requests over 10 ms          | 4                           | 0                             |
| Reply time, median / slowest | 116 / 416 ms                | 106 / 332 ms                  |

**Saving works, but CPU had little room** (fixed below). The free limit is 10 ms per request. Four requests
went over (15, 11, 12 and 13 ms) and none were stopped. Cloudflare [allows occasional
overruns][cpu] but stops a Worker that keeps going over. Three of the four came in the first
0.2 seconds, so warm-up is the likely cause; the fourth came 5.6 seconds in and is
unexplained. Size was not the cause: the 15 ms request was one of the smallest.

- Signature checks and duplicate checks will add CPU to intake. Measure again after each.
- The temporary read-back check used 28 and 33 ms because it hashes 100 bodies at once. It
  will be removed, but it shows that work on many events must be split into small batches.

**The public address works.** With `global_fetch_strictly_public`, intake reached the test app
at its `workers.dev` address in 3 of 3 tries, and the test app returned the ID it was sent.
The service binding also worked 3 of 3 times. So the [fetch page][fetch] is right and the
[custom domains page][domains] is wrong or out of date for this case. Deliver through the
public address, so test apps and Riya's own apps take the same path.

Private addresses and redirects are really blocked: see "Step 7 live".

### Intake rewritten in plain Worker code, same day

Intake loaded Hono and Drizzle to do one insert. Replacing both with plain Worker code and SQL
cut the minified code from 131 KB to 1.7 KB. Only `mint-intake` was redeployed. The same test
ran three times on each version, and all 600 events were saved unchanged.

|                                          | Before            | After            |
| ---------------------------------------- | ----------------- | ---------------- |
| **CPU, highest:** right after deploying  | 15 ms             | **3 ms**         |
| **CPU, highest:** about 45 seconds later | 9 ms              | **4 ms**         |
| **CPU, highest:** after a quiet period   | 19 ms             | **5 ms**         |
| Requests over 10 ms, of 300              | 5                 | **0**            |
| CPU, median in each run                  | 2, 1, 2 ms        | 1, 1, 2 ms       |
| Slowest reply in each run                | 416, 332, 1630 ms | 309, 334, 803 ms |

- The quiet periods differ: about 12 minutes before and 32 minutes after. The second was meant
  to match but started late. The new version had the longer wait and still used less CPU.
- One run per case, so treat small differences as noise.
- **Decision:** intake stays free of frameworks and ORMs. The table is still defined with
  Drizzle in `packages/db`, and a test runs intake's SQL against the real migrations so the two
  can't drift apart. The dashboard API keeps Hono, oRPC and Drizzle.
- The first replies after a quiet period are still slow (up to 0.8 seconds), though CPU is low.

### Stripe signature and duplicate checks

Built and deployed on 25 December 2026. Only `mint-db` and `mint-intake` changed.

- Intake accepts only `stripe` for now. Any other sender name gets a 404.
- `verified_at` is empty on a held event. `held_reason` says why: `signature_missing`,
  `signature_wrong`, `signature_too_old` or `event_id_missing`.
- The unique index `events_verified_once` covers sender plus event ID, for verified events
  only. One SQL statement saves the event or adds one to `duplicates`, so two copies arriving
  together can't both count, and a forged copy can't block the genuine event.
- A duplicate gets a 200, so Stripe stops retrying. Its body is not stored again.
- Signatures in the tests come from Stripe's own library, not from our code.
- Events saved before this change count as not verified.
- Rechecking, the alert and the limit came later: see "Held events".

**Measured before and after the checks.** 100 signed events in 10 seconds, three times each.

|                                      | Before           | After                      |
| ------------------------------------ | ---------------- | -------------------------- |
| Saved unchanged, of 300              | 300              | 300 (4 by the old version) |
| CPU, highest: right after deploying  | 3 ms             | 7 ms                       |
| CPU, highest: about 45 seconds later | 4 ms             | 4 ms                       |
| CPU, highest: after 32 quiet minutes | 5 ms             | 8 ms                       |
| CPU, median in each run              | 1, 1, 2 ms       | 2, 1, 1 ms                 |
| Slowest reply in each run            | 309, 334, 803 ms | 322, 359, 490 ms           |

Each run then sent 35 more in bursts: 10 new events as two copies at once, 10 repeats and 5 with
a bad signature. In runs 2 and 3 every one was counted once or held correctly. Of those 105
requests, one used 11 ms and the rest 10 ms or less.

**Run 1 failed its check, because the old version was still answering.** For at least 11 seconds
after the deploy finished, the old version took 8 of the 135 requests. All 8 were saved, but
with `verified_at` and `held_reason` both empty, so they would never be delivered.

- The recheck of held events must include every event with an empty `verified_at`, not only
  those with a `held_reason`.
- After changing what intake does, expect both versions to run side by side for a while.

**Large events were over the CPU limit** (fixed below). Three of each size, sent one at a time. All 12 were
saved unchanged on both versions, and 1,000,001 bytes got a 413. None were stopped.

| Size   | CPU, highest before | CPU, highest after |
| ------ | ------------------- | ------------------ |
| 100 KB | 7 ms                | 7 ms               |
| 250 KB | 9 ms                | 8 ms               |
| 500 KB | **18 ms**           | **15 ms**          |
| 990 KB | **37 ms**           | **41 ms**          |

- Every 500 KB and 990 KB event went over 10 ms, so many arriving together could be stopped.
  The sender would get an error and nothing would be saved.
- The checks aren't the main cause: the old version was about as slow. Likely cause, not
  proven: D1 turns the raw bytes into a list of numbers to send them.

### Bodies stored as text, 25 December 2026

Intake now stores a body as text when that text turns back into exactly the same bytes, and as
raw bytes otherwise (invalid UTF-8 or a zero character). Only `mint-intake` was redeployed. The
tests started once the new version had answered 40 checks in a row.

| Highest CPU                     | Raw bytes  | Text     |
| ------------------------------- | ---------- | -------- |
| 100 normal events in 10 seconds | 4 to 8 ms  | 3 ms     |
| 100 KB                          | 7 ms       | 3 ms     |
| 250 KB                          | 8 ms       | 3 ms     |
| 500 KB                          | 15 ms      | 5 ms     |
| 750 KB                          | not tested | 7 ms     |
| 990 KB                          | **41 ms**  | **8 ms** |

- Raw bytes had 3 events of each large size, text had 10. The normal events were one run for
  text and three for raw bytes. All 187 test requests were logged and none went over 10 ms.
- All 50 large events were saved unchanged as text, and a 1 KB event that is not valid text was
  saved unchanged as raw bytes.
- **Decision:** the size limit stays at 1 MB.
- Not covered: large events that arrive together or right after a quiet period, and large
  bodies that are not valid text, which should still cost about as much as before.

## Delivery and retries

Built, tested locally and deployed on 25 December 2026.

- Intake saves the event and one delivery per app in one transaction, then wakes each app's
  sender in `mint-delivery`. The sender has one Durable Object per app.
- The sender claims a delivery for 60 seconds and records the attempt before sending.
- **A success retries what is waiting for that app right away.** After a pause that means
  everything. Otherwise each event gets this once, or one broken event would be sent again
  after every success.
- After a recovery, requests at once go 1, 2, 4, 6. A failure on the way drops it back to 1.
- A paused app is tested once a minute with a different real event each time.
- The 24 hours count from when the delivery was created, and the last try is on the deadline.
- **The one-minute check** also finds verified events that have no deliveries and arrived after
  the app chose their sender.
- **Each app chooses its senders**, one or several, in `app_sources`. Intake and the one-minute
  check both follow it. Each choice has its own start time from the database clock, so choosing
  Shopify later never brings in old Shopify events. An app with no choice gets nothing, so the
  Setup page must ask for at least one.

Local results:

| Check                                                                 | Result                                                               |
| --------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Crash at every database call and request, healthy app and failing app | Every event delivered                                                |
| Real processes killed while sending                                   | 55 saved events per app, all delivered, 1 sent again each            |
| One event, one healthy and one failing app                            | Healthy app had it in 57 ms                                          |
| 100 events in 10 seconds while one app is down                        | Healthy app got all 100, slowest 28 ms                               |
| Attempts on the failing app before and during the pause               | 4 for those 100 events                                               |
| After bringing it back                                                | All 100 confirmed 50 seconds later, mostly waiting for the next test |

Run again after adding the sender choice, on a very busy Mac (load average 62 to 115): all checks
passed, and an app that chose only Shopify got none of the Stripe events. The healthy app's
slowest delivery took 13.6 seconds. Every event went out on the first try, but the local test app
itself took up to 3.3 seconds to reply, so this shows the Mac's load and not a missed wake.

**Tests must not depend on speed.** The heavy ones used to hit Bun's 5-second limit on a busy
Mac. They now wait for the thing they check, and a 60-second limit per test only stops a hang.
All 23 delivery tests passed in four slowed-down runs at once.

The account uses 2 of its 5 scheduled jobs, and `mint-delivery` adds one.

### Live results

Tests began after the new intake had answered 40 checks in a row. Cloudflare took about 7 minutes
to start the new one-minute schedule (it allows up to 15). The check then settled the 501 old
verified events without sending any.

The same test ran three times. Each run sends one event, then 100 in 10 seconds while one app is
down, then brings that app back.

|                 | Healthy app | Failing app                |
| --------------- | ----------- | -------------------------- |
| Events sent     | 303         | 303                        |
| Delivered       | 303         | 303                        |
| Delivered twice | 0           | 0                          |
| Requests made   | 303         | 320 (17 were the failures) |

- An app that chose only Shopify got none of the Stripe events.
- **Recovery:** all 100 waiting events arrived 43, 40 and 45 seconds after the app came back.
- **Problem: deliveries to the healthy app stalled once in every run**, for 13.2, 15.1 and 11.8
  seconds. In the first run, events before the stall left within 26 ms. Nothing was lost or sent twice.
  The sender's Cloudflare alarm was set for "now" but started that much later. All three stalls
  ended about 58 seconds past the minute, whenever they began, so a periodic pass on Cloudflare's
  side probably picks up the late alarm. The cause is not proven.
  Our one-minute check doesn't help, because `wake` leaves an alarm alone if it is already
  overdue. See the fix below.
  The earlier 13.6 second local result was blamed on the Mac's load and may be partly this.

| CPU time                          | Runs seen | Highest | Middle |
| --------------------------------- | --------- | ------- | ------ |
| Intake, per event                 | all 303   | 7 ms    | 1 ms   |
| Sender, per run of up to 40 sends | 59        | 36 ms   | 2 ms   |
| One-minute check                  | 4         | 2 ms    | 2 ms   |

12 of the 59 sender runs used more than 10 ms, and all of them finished normally. Cloudflare's
Durable Objects page gives alarms 30 seconds by default, not the 10 ms for normal requests.
The sender numbers come from the live log stream, which skips some runs when busy.

**Database rows written per event: 11 with one app, 19 with two.** That is 3 to save the event, then for
each app 3 to create the delivery and 5 to send it (claim 1, start attempt 2, finish attempt 1,
mark delivered 1). The claim is worked out, because Cloudflare mixes it with claims that found
nothing. The database's total since the deploy (about 5,900 rows) fits this. The free limit of
100,000 rows a day allows about 9,000 events with one app or 5,200 with two. Failures cost extra.

### Sending without waiting for an alarm

Built, tested locally and deployed on 25 December 2026. Only `mint-delivery` changed.

- An event starts the sender directly. The alarm is a backup, plus the timer for later retries and
  for testing a paused app. Those can still start late, but never later than the next one-minute
  check, which also starts the sender directly.
- **More than 40 events:** the sender calls itself for each batch, which should give every batch its
  own limit of 50 outgoing requests, so no batch waits for an alarm.
- **One run per app at a time:** events, alarms and the one-minute check all go through `Runner`.
  If a run is going, it notes that and looks again before it ends.
- **Crash:** a backup alarm is saved before anything is sent. If that never fires, the one-minute
  check finds the work.
- **Known limit, not tested:** Cloudflare allows 32 Worker calls per request over service bindings.
  If that also covers a sender calling itself, one run would stop near 1,000 waiting events. The
  alarm or the one-minute check would then continue it, so events would be late, not lost. The
  largest live test was 500.

| Local check                                         | Result                                           |
| --------------------------------------------------- | ------------------------------------------------ |
| 100 events at once                                  | All delivered to both apps, slowest 0.41 seconds |
| 100 events in 10 seconds while one app is down      | Healthy app's slowest 75 ms                      |
| Processes killed with 757 of 800 deliveries waiting | All 800 delivered within a minute                |
| Crash at every step, with no alarm ever firing      | Every event delivered                            |

Live, the same outage test three times before and three times after:

|                                          | Before                | After                 |
| ---------------------------------------- | --------------------- | --------------------- |
| Healthy app, slowest delivery            | 13.2, 15.0 and 11.7 s | 0.13, 0.05 and 0.07 s |
| Healthy app, longest pause between sends | 13.2, 15.1 and 11.8 s | 0.18, 0.18 and 0.20 s |
| Delivered, each app                      | 303 of 303            | 303 of 303            |
| Delivered twice                          | 0                     | 0                     |
| Recovery of 100 waiting events           | 43, 40 and 45 s       | 50, 50 and 50 s       |

Recovery is not faster, and the fix wasn't meant to change it. A paused app is tested once a minute,
so the time depends on when it comes back within that minute. The test now brings it back sooner
after the pause, because it no longer waits out the stall, so more of the minute is left.

**500 events at once to the healthy app only:** all 500 accepted and delivered, none twice, none
retried. They arrived over 4.4 seconds and the last was delivered 4.9 seconds after the first
arrived. The slowest took 4.2 seconds and the average was 2.3, because at most 6 are sent at a time.

In that burst, 1 of the 183 wake calls seen from intake was cut short. Nothing was lost. For a single
event it could mean waiting for the one-minute check.

## Outages and alerts

Built, tested and deployed on 25 December 2026. Only `mint-db` and `mint-delivery` changed.

- **Opens** when an app is paused, or fails for 1 minute with no success. It is dated from the
  first failure. **Closes** at the first success.
- **Its events** are saved in `outage_events`. Everything still waiting is saved in the same
  transaction as the first success. Events whose retries stop are saved as they stop, so an outage
  that never ends still has them.
- **Messages:** 10 minutes, 1 hour, retries stopped, recovered. One of each per outage, enforced by
  the database. An outage under 10 minutes is saved without a message.
- **The recovery message** waits for the backlog, at most 5 minutes. Then it says how many are
  still waiting, and how many stopped and need Riya.
- **Stuck events:** when some events keep failing while others get through, one message covers all
  of them. They never reopen an outage by themselves.
- **Sending:** an alert is saved first, then sent and retried for 24 hours. If the app recovers
  first, the outdated alert is skipped. After a crash one can arrive twice.
- A problem with alerts never stops events, and a slow Slack doesn't hold up deliveries.
- **Channel:** one address in `ALERT_WEBHOOK_URL`, Slack or Discord. `alertChannel` in
  `apps/delivery/src/index.ts` is the only place that reads it. For one per sandbox, look it up by
  app there.
- **Limits:** no alert goes out if Cloudflare itself is down. Alerts can be about a minute late.
  Once every waiting event has stopped, we only notice a recovery when a new event arrives.
- **Local runs** must set `ALERT_WEBHOOK_URL=http://localhost:<port>/`, or they post for real.

### Live 12-minute outage

`switchable` was down from 00:54:10 to 01:06:11 UTC on 25 December 2026. 300 made-up events were sent
in three bursts during it. Times are when Discord confirmed it had saved the message. All UTC.

| Sent     | Message                                                                                                                                              |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| 01:04:12 | switchable has been failing for 10 minutes. 300 events are saved and waiting. Last reply: 500. We keep trying, so you don't need to resend anything. |
| 01:06:13 | switchable is back after 12 minutes. All 300 waiting events were delivered.                                                                          |

- The first message went out 10 minutes and 1.4 seconds after the first failure. The second went out
  0.6 seconds after the last waiting event was delivered. Both took one try.
- All 300 waiting events were delivered, none twice, and all 300 were saved with the outage. They
  took 2.3 seconds, but the one-minute test of the paused app happened to come just after it was
  fixed. It can take up to a minute longer.

| Delivery to the healthy app, 100 events in 10 seconds | Before alerts (3 runs) | After (4 runs)          |
| ----------------------------------------------------- | ---------------------- | ----------------------- |
| Middle                                                | 27, 27 and 27 ms       | 41, 39, 43 and 41 ms    |
| Average                                               | 30, 29 and 34 ms       | 47, 44, 46 and 45 ms    |
| Slowest                                               | 129, 47 and 70 ms      | 143, 96, 100 and 103 ms |

**A typical delivery is about 15 ms slower.** The likely cause, not proven: the alert check runs after
every batch, and an event that arrives during it waits. Skipping the check when nothing is wrong should remove most of it. Decided on 25 December 2026 to leave it as a known limit.

| CPU time                          | Before: highest / middle | After: highest / middle |
| --------------------------------- | ------------------------ | ----------------------- |
| Sender, per run of up to 40 sends | 36 / 2 ms                | 27 / 2 ms               |
| One-minute check                  | 2 / 2 ms                 | 2 / 1 ms                |

7 of the 86 sender runs seen used more than 10 ms, and all finished normally. Intake didn't change, so
it wasn't measured again.

**Database rows written per event: the same as before, 11 with one app and 19 with two.** Each write of a
normal delivery still costs the same, and the alert checks write nothing when all is well. An event held
up by an outage costs 2 more, to save it with the outage. That 2 is worked out (the row and its index),
because Cloudflare's counts had not shown it yet. Failed tries cost extra, as before. The checks also
read more, which was not measured.

## Held events

Built, tested and deployed on 25 December 2026 (`mint-db`, `mint-delivery` and `mint-intake`).

- **Secret:** kept in `senders`, changed without a deploy, never shown again. Until the first change we
  use the one from the deploy. Changing it needs `SETUP_KEY`, because senders know the intake address.
- **Intake** remembers the secret for a minute. If a signature fails, it reads the latest one before
  holding the event. So a replaced secret can still be accepted for up to a minute.
- **Recheck:** each held event notes which version of the secret it was checked with. Older or empty
  means it is due. Empty is an event an older version of intake saved without checking, as happened
  during our own deploy. A change starts the recheck, and the one-minute check continues it.
- **Once:** the unique index decides. A copy of an accepted event gets `duplicate_of` and is not
  delivered. Retries last 24 hours from the recheck, not from arrival.
- **Limit:** 1,000 events or 50 MB per sender. Past it we save nothing and answer 503, so Stripe tries
  again for up to 3 days. Good events are never affected.
- **Alerts:** one when events are held, one if we start refusing. Again only after the secret changes
  or held events are cleared.
- **Clearing** deletes exactly the events listed, and never one that still has to be checked.
- **Until there is a Setup page:** `scripts/sender.ts` (`secret`, `held` or `clear`).
- **Known limits:** secrets are not encrypted by us in the database. Fakes can fill the limit while the
  real secret is wrong. A flood can still use up the 100,000 free requests a day.

| Local check, real Workers                   | Result                                              |
| ------------------------------------------- | --------------------------------------------------- |
| 61 events held (one twice), then fixed      | 60 delivered once to each of two apps, 1 duplicate  |
| 1,200 bad events with 20 already held       | 980 saved, 220 refused, a good event still accepted |
| Those 980 after the fix                     | All delivered in 3.9 seconds, none sent twice       |
| A never-checked event with a good signature | Accepted and delivered by the one-minute check      |
| Crash at every step                         | Nothing lost, each event delivered                  |

### Live held-events test

Before the deploy, 639 old test events that had never been accepted were deleted by exact ID. All 2,037
accepted events were still there afterwards, and again after the tests.

| Live, 25 December 2026                                   | Result                                                 |
| -------------------------------------------------------- | ------------------------------------------------------ |
| 60 events and one copy, signed with a secret Mint lacked | 61 saved and held, 0 delivered                         |
| After changing the secret in Mint                        | 60 of 60 delivered to each app, one try each, in 2.6 s |
| Duplicates                                               | The copy was marked as one. Nothing was sent twice     |
| 3 fakes                                                  | Stayed held, then cleared. Nothing else was deleted    |

One Discord message, confirmed at 01:42:29 UTC: "61 Stripe events are held because we couldn't confirm
they came from Stripe. They are saved but not delivered. If you changed the signing secret in Stripe,
update it in Mint and we'll check them again." A second, for the 3 fakes, was written but skipped,
because they were cleared before it was sent.

| CPU time                          | Requests or runs seen | Highest   | Middle |
| --------------------------------- | --------------------- | --------- | ------ |
| Intake, normal event              | all 101               | 4 ms      | 1 ms   |
| Intake, held event, 61 at once    | 50 of 61              | **17 ms** | 2 ms   |
| Recheck, per batch                | 2                     | 3 ms      | 2.5 ms |
| Sender, per run of up to 40 sends | 23                    | 44 ms     | 4 ms   |

**5 of those 50 held events used more than the free plan's 10 ms.** All were answered and saved. The burst
came about 20 seconds after the deploy, so new Workers starting up is a likely part of it. A failed
signature is also checked twice. Neither is proven. If Cloudflare did stop one, Stripe would get an
error and send it again.

Normal delivery didn't get slower: middle 45 ms (39 to 43 before), slowest 114 ms (96 to 143 before).
A normal event should write as many rows as before, because its new columns and index stay empty.
Holding one writes about 4: 1 measured for the count, and 3 worked out for the event and its indexes.

## Replay

Built, tested and deployed on 25 December 2026 (`mint-db`, `mint-delivery` and `mint-intake`).

Riya can send events again: ones she picks, everything an outage held up, or everything that arrived in a
time range. She picks the apps, including one that never got the event. `scripts/replay.ts` does it until
there is a dashboard.

- **Preview first.** It says how many were never delivered, how many were, and what is left out. Nothing
  starts if the number changed since then. Asking twice with the same ID starts one replay.
- **Delivered events** are left out of an outage or time range unless she includes them. Events she picks
  are always sent. Held events and events already on their way are never sent.
- **History stays.** The event ID, body, old tries and first delivery time don't change. New tries are
  added and marked with the replay. The signature is fresh.
- **Gradual.** At most 5 a second per app, through the app's one sender. New events go first. A delivery
  isn't touched until its turn, so stopping a replay leaves the rest as it was.
- **App down.** It pauses as usual, and the replay waits. A replayed event gets a new 24 hours of retries.
- **Limit:** 1,000 sends per replay. One event to two apps counts as two.

| Local check on real Workers              | Result                              |
| ---------------------------------------- | ----------------------------------- |
| 100 delivered events sent again          | 100, each exactly once, in 20 s     |
| 20 new events during the replay          | Slowest 19 ms                       |
| A second replay, stopped after 3 seconds | 15 sent, 85 left as they were       |
| Database writes per replayed event       | About 12, so 1,000 use 12% of a day |

Known limits:

- An app that doesn't check event IDs handles a replayed event twice. One that does will ignore it. We
  can't change either, so the preview warns.
- Stopping can't take back an event that was already sent, or stop the retries of one that failed.
- A preview reads every saved event, about 4 rows each. An index on arrival time would fix that but cost
  one more write per new event, so it can wait.

### Live replay test

| Live, 25 December 2026                   | Result                                           |
| ---------------------------------------- | ------------------------------------------------ |
| 100 delivered events sent again          | 100, each exactly once more, in 22 s             |
| 20 new events during the replay          | All delivered, slowest 301 ms                    |
| A second replay, stopped after 3 seconds | 20 sent, 80 left as they were                    |
| 20 replayed, app broken partway          | 5 arrived, 1 kept failing, 14 waited. App paused |
| After bringing it back                   | All 20 arrived, each exactly once more, in 20 s  |
| 40 new events sent during that failure   | Each arrived once                                |
| Normal delivery check, 100 events        | All delivered, healthy app's slowest 102 ms      |

All 2,198 earlier accepted events are still there, plus 313 from these tests. Nothing is undelivered,
nothing arrived twice within one send or replay, and no Discord message was sent.

**One run stopped early.** The first replay check lost its connection (`ECONNRESET`) while sending its
first events, before any replay. Cloudflare's logs show 133 answers in that minute: the 32 events saved
from that run and the 101 of the next check. So nothing that was accepted got lost. The Mac was starting
local servers at that moment, which may be why, but that isn't proven. The same check passed when run
again on its own.

**CPU:** intake's middle was 1 ms and its highest **14 ms**, with 4 of 313 normal events over the free
plan's 10 ms. Before, normal events stayed at 4 ms or less. All were answered and saved. All four came in the first seconds of a burst after a quiet spell, so new Workers starting up is the likely cause, not proven. Sender runs took
at most 45 ms (their limit is 30 s), and a preview or start at most 3 ms.

The sender reads an app's address once per run of up to 40 sends. A changed address therefore only counts
from the next run. The failing-app check sends 40 new events to get there partway through a replay.
(Since the sandboxes, a test app's switch no longer goes through its address, so it counts at once.)

## Private sandboxes

Live since 25 December 2026 at https://mint-web.anuragsingh2313.workers.dev. Login is not built.

- "Try the demo" makes a sandbox without an account: its own Stripe address and signing secret, two test
  apps, events, outages, replays and alerts. Only opening the page creates nothing.
- **Separation:** each sandbox has its own sender ID in `events.source`, so duplicates, secrets and held
  events never mix. Every read and change names the sandbox in its SQL. A row without a sandbox is
  visible to nobody, not to everybody.
- **The key** is a random cookie that scripts can't read. We store only its hash.
- **Private link:** `/open#<key>`. Browsers don't send what is after `#`, so it can't end up in a log. It
  is a different key from the cookie. A new link turns off the old one; devices that opened it stay in. A
  browser that already has another sandbox is asked first.
- **The switch:** the test app reads its setting from the database on every request. Changing a paused
  app to succeed or slow also tests it at once. An event already on its way may still get the old answer.
- The site and its API are one Worker. On two addresses Safari would block the cookie.
- A demo's alerts stay in its sandbox, or go to the visitor's own Slack or Discord. Never to the owner's.
- What existed before is the `owner` sandbox. It keeps its address, secret and channel, and has no limits.

| Limit                         | Value                                                          |
| ----------------------------- | -------------------------------------------------------------- |
| Events per demo, per day      | 500 or 10 MB, held ones and duplicates included                |
| Replayed sends per demo, day  | 500 (one event to two apps is two)                             |
| All demos, per day            | an estimated 80,000 of the free 100,000 database rows          |
| All demos, storage            | an estimated 300 MB of the free 500 MB                         |
| New demos, per day            | 200, and 20 from one network                                   |
| Unused demo                   | closed after 30 days, then deleted at up to 50 events an hour  |
| Test app left failing or slow | back to succeed after 2 hours: each forgotten one costs writes |

Past a limit we save nothing, answer 429 or 503 with the reason, and never say an event was accepted.

**Tests:** 164 pass. In the main one, a second sandbox tries every API action with the first one's IDs,
and the first one's rows must not change. A new API action without such an attempt fails the test. Of 32
deliberate bugs, 31 are now caught. The last one, a replay ID of someone else, is stopped by a second check.
At first the test missed sending my own event to someone else's app; the code blocked it already.

**Measured locally** with 3,000 sandboxes and 6,000 apps: 11 rows written to save an event and 10 to
deliver it to two apps; 20 to start a demo; 14 per replayed send. The one-minute check used to read every
app, which would have used up the free daily reads. It now reads about 20 rows when nothing is wrong.

**An outdated check:** `check-replay-outage.ts` failed with "it failed partway through the replay". The
tries in the database showed why: the first 5 replayed events already got a 500. The sender used to keep
an app's address for up to 40 sends, so "fail" came late and those 5 got through. Now it counts at once.
The check waits until some have arrived, then breaks the app, and also needs replayed events to have
failed: 10 arrived, 5 failed, 5 queued, then all 20 exactly once more.

**Known limits:** clearing cookies without a private link loses the sandbox. Whoever has the link can
change everything in it. The shared limits are remembered for up to a minute, so they can be passed
slightly.

### Live sandbox tests

Deployed at 03:20 UTC on 25 December 2026: database, intake, delivery, test app and the new `mint-web`.

| Live check                            | Result                                                           |
| ------------------------------------- | ---------------------------------------------------------------- |
| Visitor check                         | All 26 parts pass                                                |
| The switch, for the very next event   | Right 7 of 7 times                                               |
| 100 events in a demo, one app failing | Saved in 0.7 s, healthy app done in 1.4 s, other caught up 1.3 s |
| Other sandbox, using the first's IDs  | Refused every time                                               |
| Intake, 100 events in 10 seconds      | 100 saved unchanged, duplicates counted once                     |
| 100 events while an app is down       | 100 arrived, 50 s after it came back                             |
| Replay of 100, and one stopped early  | 100 once more in 21 s; 20 sent and 80 left alone                 |
| App broken partway through a replay   | 5 arrived, 5 failed, 10 queued; all 20 exactly once more in 60 s |
| Held events                           | 60 delivered once after the fix, 3 fakes stayed held             |

**Earlier events:** 2,512 events and 2,511 accepted before, the same after, all in the owner's sandbox.
Nothing is undelivered. Apart from replays, no app accepted the same event twice.

**A demo and the owner's Discord:** a demo app failed for 10 minutes and the demo got a fake event. Its
three alerts (held, failing, recovered) were written for its own sandbox and not sent: "No alert channel is
set". The owner's Discord did get one message, at 03:22:29 UTC, from our own intake check: "5 Stripe events
are held ...". Those 5 fakes are still held in the owner's sandbox.

| Intake CPU, normal events | Before (replay test) | After (this test) |
| ------------------------- | -------------------- | ----------------- |
| Events                    | 313                  | 594               |
| Middle                    | 1 ms                 | 1 ms              |
| Highest                   | 14 ms                | 16 ms             |
| Over the free 10 ms       | 4 (1.3%)             | 4 (0.7%)          |

The two tests sent different mixes of events. The 4 slow ones came within the first 85 seconds after the
deploy, and all 594 were answered. New Workers starting up is the likely cause, not proven.

**Known limit:** `mint-web` went over 10 ms in 6 of 112 requests, up to 17 ms: 4 of 18 "send samples" and 2
of 4 "start a demo". All were answered. Cloudflare allows an occasional overrun, so watch this when the
dashboard is added.

## Dashboard pages

Approved 25 December. Each page opens with the one thing Riya needs to know, in a sentence. Built in seven
steps: 1 test bench, 2 Now, 3 Events and event details, 4 Outages and report, 5 Setup, 6 speed up time,
7 her own app. Steps 1 to 4 are built and tested locally, not deployed. They look plain on purpose: design
comes last.

- **Test address:** each demo has a second address that needs no signature, so a reviewer can use `curl`.
  Its events are marked "Test", count towards the daily limit and only ever go to test apps. An empty body
  gets a made-up order.
- **Sample events:** 20 customers and four currencies. About one in six is messy: no name, no customer, a
  very long name, no order number, a free order, or 400 products.
- **An outage that is still going on** shows its waiting events in the report too. The saved list is only
  complete when the outage ends.
- **Sending again** always shows how many events go to which app first.
- **Pages ask for news** every 2.5 seconds while something is waiting or failing, else every 10.

### Local results, 25 December 2026

- Orders failing, 100 events sent: all saved, Stock got its copies, all 100 reached Orders after it came back.
- Both `curl` commands work: 100 of 100 answered 200. Text that isn't JSON is refused with 400.
- The visitor check and the five older checks pass.
- No sideways scrolling at 375 pixels, also with very long names.
- Not measured yet: CPU time and database reads of the new pages on Cloudflare. Locally, pages took about
  2 seconds to open on a busy Mac, because the development server sends about 40 separate files.

### Fixes after trying steps 1 to 4, then Setup and Speed up time (25 Dec, local only)

- **Now** says why an app is failing ("Orders answers with error 500. Something is broken inside it."). The last bad answer is saved with the app (`apps.last_failure`), so no page searches old tries.
- An event for a failing app says "Orders is down", not "Orders is next". Pages say that waiting events send by themselves, and that too slow counts as a failure.
- New visitors see 3 steps until they have been through one outage. Tries show ms; older times show the day, and the year if it is another one.
- **Setup:** whether Stripe events arrive, the signing secret, held events (with a button that makes one to try it), Slack or Discord, latest alerts, which app gets which sender, the private link. A new alert address is saved only if a test message gets through. It and an entered secret are never shown again.
- **Speed up time:** `packages/senders/src/timing.ts` has two lists of waits, and the same delivery code reads one of them per sandbox. Alert 10 s, reminder 30 s, retries stop 60 s, answers within 3 s. Demos only. The database refuses the switch while anything waits, fails or isn't settled. Every page has a banner; alerts start with "[Sped-up test]" and outages stay marked after switching back.
- Posting to Slack or Discord keeps its normal waits: those are real services.
- Measured locally with `scripts/check-speed.ts`: alert after 10.0 s, reminder after 30.0 s, retries stopped after about 61 s; after the app came back 10 waiting events arrived in 3.1 s, once each. On Cloudflare alarms can be 10 to 15 s late, so we measured there too, see below.
- Not tried: a real Slack or Discord address from the setup page.
- New migrations: `test_address`, `failure_reason`, `sped_up`. Deployed, see below.

### Steps 1 to 6 live (25 Dec, deployed 16:35 UTC)

Deployed database, intake, delivery, test app and web. Later intake alone, for a cheaper test query.

- **Fixed first:** the event page says "it didn't reply within 3 seconds". "Send it again" leaves out an app the event is still waiting for. The first visit logged a 401 because the start page asks for the sandbox; `overview` now answers "none yet" (`null`). Every other action is still refused without a sandbox.

| Live check                        | Result                                                               |
| --------------------------------- | -------------------------------------------------------------------- |
| Sped-up outage, app stays down    | Alert 10.0 s, reminder 30.0 s, retries stopped 60.2 s after it began |
| Sped-up outage, app comes back    | 10 waiting events in 3.6 s, one good answer each                     |
| Visitor check                     | All parts pass; 100 events saved in 1.9 s, caught up in 2.3 s        |
| Intake, 100 events in 10 seconds  | 100 saved unchanged, 10 repeats counted once, 5 fakes held           |
| 100 events while an app is down   | 100 arrived, 48 s after it came back                                 |
| Replay of 100, and one stopped    | 100 once more in 24 s; 20 sent and 80 left alone                     |
| App broken partway through replay | All 20 exactly once more, 59 s after it came back                    |
| Held events                       | 60 delivered once, 3 s after the secret was fixed                    |
| Events from before the deploy     | 3,078 and 3,075 accepted, the same after                             |
| Accepted twice by an app          | 0, apart from replays                                                |

- **Discord:** two messages, from our own fakes in the owner's sandbox (5 held at 16:41 UTC, 3 at 16:45). The 7 demo alerts were not sent anywhere.
- **CPU, free limit 10 ms:** intake middle 2 ms, highest 20, over in 13 of 639. Web: over in 11 of 270, highest 47 ("send samples"); "start a demo" 4 of 7, up to 20 ms. Sending to apps: 23 of 1,378, highest 48. Cloudflare stopped none of them.
- **One intake reply took 7.5 s** on our side (middle 0.36 s). Every request ended within 0.47 s inside the Worker, so the wait was outside our code.
- **Database reads:** 81% of the day's reads came from one query in our check scripts, which looked at every event once a second. It uses the index now: 257 rows instead of 3,189. The product was not the cause. After the tests: 4.2 of 5 million reads and 79,000 of 100,000 writes in 24 hours.
- Two crash tests hit their 60 s limit when everything ran at once, and passed alone in 41 and 44 s.

### Fewer database writes, and step 7 (built 25 Dec, deployed 26 Dec)

Rows written per event for two apps, measured locally with the real queries:

|                                                      | Before   | After    |
| ---------------------------------------------------- | -------- | -------- |
| Normal event, two healthy apps                       | 21       | 19       |
| Event during an outage, one healthy and one down app | about 25 | about 22 |
| Each try while an app is paused, one a minute        | 7        | 6        |

- Saving an event is 11 of those rows. The history of tries and the events of an outage are now stored by their key, so each row no longer needs a second write for an index. An app's health is only written when it changed.
- **Not done:** the same change for `deliveries` would save more, but its table has to be copied while events arrive, and one saved in between could be lost.
- **CPU of starting a demo:** it is the first request in a fresh copy of the Worker. Locally the first start takes 12 to 23 ms, later ones mostly 4 to 6. There is no easy fix, and Cloudflare stopped none.

**An app of her own:** Setup sends the address a 6-digit code, signed like an event. Until the code is entered the app is in its own table, `new_apps`, which nothing that sends events reads.

- Refused: anything but https, IP addresses in any spelling, local names, ports, passwords, Mint's own addresses. Redirects are never followed.
- A code works for 30 minutes and 5 guesses. A demo can ask for 10 codes a day and add 2 apps.
- We show the status an app answers with, never its reply.
- **Only testable once deployed:** a public name that points to a private address. Cloudflare refuses that when it connects; the local version does not. Tested, see below.
- **Removing one** stops everything that waits for it, in one transaction, and closes its outage. The app is only marked as removed, so its past events, tries and reports stay and keep its name.
- **Known limit:** an app can't be edited. Remove it and add it again.

### Step 7 live (26 Dec, deployed 02:50 UTC)

Deployed commit `2353111`: database, delivery, intake and web. `mint-test-app` kept its version. The new design was not part of it.

Three database changes ran. One copies the tries and the events of an outage into new tables and drops the old ones, so we compared before and after:

|                 | Before | After | Also equal                                                      |
| --------------- | ------ | ----- | --------------------------------------------------------------- |
| `attempts`      | 6,465  | 6,465 | Sums of try numbers, times, statuses and lengths of the replies |
| `outage_events` | 1,036  | 1,036 | 14 outages, 1,036 events                                        |
| Events          | 3,694  | 3,694 | 5,867 deliveries, 5,857 of them delivered                       |

- **Before it:** nothing waiting, no try unfinished, no replay queued, no alert unsent. One old demo app was still failing, with 10 events whose retries had stopped.
- **Restore point,** 02:49:50 UTC: `wrangler d1 time-travel restore mint-db --bookmark=00000006-00008cf6-0000514d-e4d0a9fd39da6d6509f745b976b923f1`. It puts the whole database back, so everything saved since is lost, and the older Workers have to go back with it. The free plan keeps it for 7 days.

Tested as a visitor, with 11 events and a small server on our side as "her own app", behind a temporary public address:

| Live check                                                           | Result                                                                    |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Before the code is entered                                           | The app gets the code and nothing else                                    |
| Wrong code, then the right one                                       | Refused, then added                                                       |
| 2 events                                                             | Arrived once each within 0.9 s, signed with the secret that Setup shows   |
| Removed while 2 events wait                                          | Gone from Now and Setup. Nothing more was sent in 65 s                    |
| Removed during an outage, 5 events wait                              | The outage is closed and its report keeps the app's name and the 5 events |
| Next event after removing                                            | Reached the two test apps only                                            |
| A redirect                                                           | Not followed                                                              |
| http, IP addresses, local names, a port, a password, our own address | All 9 refused with a reason, nothing sent                                 |

**Private addresses:** `10.0.0.1.nip.io`, `127.0.0.1.nip.io`, `192.168.1.1.nip.io`, `169.254.169.254.nip.io` and `localtest.me` are public names for private addresses, so our own check lets them through. Cloudflare answered 530 for each, without connecting. The same kind of name for a public address, `1.1.1.1.nip.io`, gave 526: there it did connect and only the certificate was wrong.

- For those the page said "It answered with error 530", although no app answered. A name that doesn't exist gives 530 too. Fixed with the design, see below.
- **Not tried:** a name that is public when the app is added and becomes private later. Mint sends the code and every event the same way, so Cloudflare should refuse that too.

### The design live (26 Dec, deployed 03:08 UTC)

Deployed commit `be45b35`. Only `mint-web` changed.

- **An address we can't reach** now gives "We couldn't reach this address. Check it and try again." The code stops working, and the form keeps what was typed. Checked live in both browsers.
- **Browsers:** Chrome, and the WebKit inside macOS, which Safari uses. The phone is a 390 pixel wide window, not a real iPhone.

| Live check, both browsers unless noted               | Result                                                         |
| ---------------------------------------------------- | -------------------------------------------------------------- |
| Try the demo                                         | Opens the new sandbox in under half a second                   |
| Outage with 10 events, in Chrome                     | All 10 saved in 286 ms, Orders down, 10 waiting                |
| Recovery                                             | All 10 arrived 3.4 s after "Succeed", one good answer per app  |
| 8 pages during the outage, 9 after, laptop and phone | All open, nothing sideways, right fonts, no unexpected errors  |
| Afterwards                                           | Nothing waiting, no alert unsent, the older 6,465 tries intact |

**Two faults that only WebKit shows,** found by comparing screenshots. Fixed, and live since 12:22 UTC:

- Numbers in the headline of Now and of an outage sat higher than the words. WebKit lines up a box with `overflow: clip` differently, so the digits are clipped with `clip-path` now.
- On Test bench and Setup, 6 kinds of buttons jumped up 14 to 16 pixels when their text changed, for example to "Sending…". WebKit drops the space above an inline button then, so buttons are blocks now. Checked by changing the text of 136 buttons on 42 pages.

**A private link that was cut off** now says "This link isn't complete. Copy the whole link and open it again." It said "Input validation failed" before.

**Checked again after that deploy** (commit `f8a160c`, only `mint-web` changed): Now, Test bench, Setup, an outage and a cut-off link, on laptop and phone, in Chrome and WebKit. Headline numbers sit on their line, no button moves when its text changes, nothing is sideways. The live pages were shown example data from a local copy, so this check sent no live events.

### Design rounds live (26 and 27 Dec)

Only `mint-web` changed in all four. The other Workers and the database were not touched.

| Deployed (UTC) | Commit    | What changed                                                                          |
| -------------- | --------- | ------------------------------------------------------------------------------------- |
| 26 Dec, 16:15  | `4952f12` | Start page sections, phone menu, status pills, events as a table                      |
| 26 Dec, 16:25  | `46a0633` | The app's page links in a centred pill                                                |
| 26 Dec, 17:28  | `6da118a` | The start page lifts off its last section, tries shown as circles                     |
| 27 Dec, 02:58  | `99e1611` | Start page animations, app cards on Now, steps on the test bench, shorter Events list |

- **After the last deploy:** the start page, Now, Events, Outages, Test bench and Setup open at laptop and phone size without errors, and choosing one app on Events works. No live events were sent, to keep writes low.
- **Events page fix:** with one app chosen, the bars still showed the worst status of all apps, and the rows showed every app. Both now show only the chosen app.
- **Tests:** all 305 pass, and so do the type checks.
- **Not checked live:** "Show 10 more" (the live sandbox had 5 events, so it was only tested locally), and a real iPhone.
- **To go back:** the website version before the last deploy is `a0bbfc45-e6ad-446e-b533-e44f90552a3d`.

**Before publishing `/ai/sessions`:** the test intake key appears in the raw session logs, so
replace `INTAKE_KEY` and `STRIPE_WEBHOOK_SECRET` first.

[cpu]: https://developers.cloudflare.com/workers/platform/limits/#cpu-time
[fetch]: https://developers.cloudflare.com/workers/runtime-apis/fetch/
[domains]: https://developers.cloudflare.com/workers/configuration/routing/custom-domains/
