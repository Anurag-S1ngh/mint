# Mint

Mint is a safety layer between Stripe and a small shop's own server. It saves every order webhook before passing it on, keeps trying while the shop's server is down, and tells the owner when something is wrong for long enough to matter.

Built by Anurag Singh for the "the missing events" take-home, December 2026.

## The problem

When a shop's server goes down, customers don't stop paying. Stripe still sends the `checkout.session.completed` webhook, the shop's server can't answer it, and Stripe gives up retrying after a while. The customer has paid and the order never arrived.

The shop owner usually finds out from the customer. By then she has to work out which orders were lost, check whether those people were charged, and put the orders back by hand.

## What Mint does

Mint sits between Stripe and the shop's app:

1. It receives each webhook and checks Stripe's signature on the exact bytes that arrived.
2. It saves the event and one delivery per app in one transaction. Only then does it answer Stripe with a 200. If saving fails, it answers 503, so Stripe sends it again.
3. It sends the event to each app, signed again with a secret made for that app.
4. If an app is down, Mint keeps trying: after 10 s, 30 s, 1, 2, 5 and 15 minutes, then every 15 minutes for 24 hours. The event stays saved the whole time and can be sent again later with one click.

## The promise I built around

**Never say "got it" before the event is saved, and never quietly drop an event.** Everything else follows from that. If Mint can't save, it refuses and lets Stripe retry. If an app won't take an event after 24 hours, the event stays saved and is marked "Needs you" rather than disappearing.

The cost of that promise is duplication: if Mint sends an event and crashes before noting that it worked, it sends again. My view is that a shop can handle receiving an order twice (apps check event IDs), but it can't handle losing one.

## The extra feature: an outage report

When a shop's server is down for 10 minutes, the owner has two questions: is anything broken, and which customers were affected? Retrying answers the first. The outage report answers the second.

Each outage opens a report showing every customer who paid while the app was down: name, order, amount and whether it has arrived yet, plus a CSV download. It's the list she would otherwise build by hand from Stripe and her inbox.

I chose it because it's the part that helps a real person after the technical fix has already worked. A chart of downtime wouldn't change what she does next; a list of customers to check on would.

## What I left out, and why

- **Email alerts.** No email provider was set up, so alerts go to the dashboard and to a Slack or Discord webhook. Slack or Discord was enough to show the idea.
- **Signing in (WorkOS login).** I built it on a separate branch, but WorkOS production needs a card on file, and the brief doesn't ask for accounts. The demo works without one, so I left it out rather than add a paid dependency. The branch keeps the demo a visitor is already using, so login could be added later.
- **Teams, roles and billing.** The product is for one shop owner. I also skipped purchases for extra sends or extra apps.
- **Shopify and GitHub signatures.** Stripe was the one that mattered. The same check would slot in for other senders.
- **A marketing site.** The brief says it can be skipped. The start page explains the product and gets out of the way.
- **Editing an app.** Riya can add an app of her own and remove it, but not edit it. Removing and re-adding covers the real case, and past events keep the removed app's name.

## Changing my mind along the way

- **One shared queue became one sender per app.** With a shared queue, one slow app delays events for every other app. Each app now has its own sender, and a failing app is paused and tested once a minute instead of being hammered.
- **Time's up at 24 hours, not silently forever.** Events that can't be delivered are kept and flagged, not retried indefinitely and not thrown away.
- **The demo got three steps.** In testing, people who hadn't read anything didn't know they could break an app on purpose. The first page now says: set Orders to fail, send events, set it back. The steps tick off and disappear after the first outage.
- **"Order" and "Stock" instead of "Webhook 1".** A shop owner thinks in orders, not endpoints.

## What I'd build next

- Email alerts, for owners who don't use Slack or Discord.
- Logging in with WorkOS, and keeping sandboxes across devices.
- Editing an app in place instead of removing and re-adding it.
- Signatures for Shopify and GitHub senders.

## Known limits

- Delivery is at least once. An app should ignore event IDs it has already handled; Mint sends `x-mint-event-id` for that.
- Order between events isn't guaranteed.
- On Cloudflare's free plan, Mint can save about 5,200 normal events a day. Past the limit it refuses new events and Stripe retries them.
- A demo holds 500 events and 500 sends again per day, and is deleted after 30 days without use.
- A disabled app's "fail" or "slow" switch resets after 2 hours.

## How this was built

I chose the stack and made the product decisions, and wrote the decisions and test results in `NOTES.md`. I used AI coding agents (Claude Code) to write most of the code, with me reviewing and testing at each step.

The extra "Riya adds her own app" feature was suggested by a separate AI reviewer I used to check my work. I decided to build it and tested it.

Hours spent: about 4 hours of my own time over 3 days, plus the AI agent's working time.

## Try it

https://mint-web.anuragsingh2313.workers.dev

Click "Try the demo". You get a private sandbox with a real Stripe address and two fake apps, Orders and Stock, which you can switch between succeed, fail and too slow.
