# Mint

Mint is a safety layer between Stripe and a small shop's own server. It saves every order webhook before passing it on, keeps trying while the shop's server is down, and tells the owner when something is wrong for long enough to matter.

Built by Anurag Singh for the "the missing events" take-home, December 2026.

## The problem

When a shop's server goes down, customers don't stop paying. Stripe sends a webhook for each payment, the server can't answer, and after a while Stripe stops trying. The customer has paid, but the shop never gets the order.

I call the shop owner Riya. She usually finds out from an angry customer. Then she has to work out which orders are missing, check who was charged, and put each one back by hand.

## What Mint does

Mint sits between Stripe and Riya's apps:

1. It checks Stripe's signature on every webhook.
2. It saves the event first. Only then does it tell Stripe "got it". If it can't save, it says so, and Stripe sends the event again.
3. It sends the event to each of her apps, signed with that app's own secret.
4. If an app is down, Mint keeps trying: after 10 seconds, 30 seconds, 1, 2, 5 and 15 minutes, then every 15 minutes for 24 hours. When the app is back, everything that waited goes out by itself.

## The promise I built around

**Never say "got it" before the event is saved, and never lose an event quietly.**

Most other choices follow from this. If an app still fails after 24 hours, Mint stops trying, but it keeps the event, marks it "Needs you", and Riya can send it again.

The promise has a cost: an event can arrive twice. If Mint sends an event and crashes before it writes that down, it sends it again. I accept that. An app can check the event ID and skip an order it already has. It can't do anything about an order it never got.

## The extra feature: an outage report

Sending the events again fixes the shop's data. It doesn't tell Riya which customers were waiting for their orders.

So every outage gets its own report. It lists each customer who paid while the app was down, with their order, the amount, and whether it has arrived yet. She can download the list and give it to whoever answers customers.

I chose this over charts because a chart of downtime doesn't tell her what to do next. A list of people does.

## What I left out, and why

- **Email alerts.** Alerts show in Mint and go to Slack or Discord. That was enough to prove the idea without setting up an email provider.
- **Login.** I built it with WorkOS on a separate branch, then left it out. Using it for real needs a card on file, and the demo is easier to try without an account.
- **Teams, roles and billing.** Mint is for one shop owner.
- **Shopify and GitHub.** Only Stripe's signatures are checked. I wanted one sender done properly first.
- **Editing an app.** Riya can remove an app and add it again. Its past events are kept.

## Changing my mind along the way

- **From one queue to one sender per app.** My first plan was a queue with a worker that sends to every app. The problem is that one slow app would hold up the others. Now each app has its own sender, and an app that keeps failing is paused and tested once a minute.
- **From a timer to sending straight away.** In the first live tests, deliveries to a healthy app stalled for 12 to 15 seconds. Mint now starts sending when the event arrives and keeps the timer as a backup. The slowest delivery in the same test fell to 0.13 seconds.
- **From built-in test apps to real ones.** The AI suggested that the public demo should only send to my test apps, to be safe. I said no, because Riya has to be able to add her own app. Mint sends a code to the new address first, and nothing else goes there until she enters it.
- **From plain pages to a designed product.** I built everything with plain pages first and did the design last. The start page then grew bigger than I planned, because showing an outage is clearer than describing one.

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
- A test app left on "fail" or "slow" goes back to "succeed" after 2 hours.

## How this was built

I used AI coding agents for most of the code. One Claude Code session built Mint, and a second AI session reviewed its work and helped me write prompts. The outage report and the one-sender-per-app design started as AI suggestions that I agreed with.

My part was choosing the stack and the save-first design, deciding what to build and what to leave out, approving deploys, and directing the design from my own early drafts, one screenshot at a time. The decisions and test results are in `NOTES.md`.

The phone menu, the card style and some of the start page animations were inspired by [Family's website](https://family.co).

Hours spent: about 18 hours of my own time over 4 days, alongside other work, plus the AI agents' working time.

## Try it

https://mint-web.anuragsingh2313.workers.dev

Click "Try the demo". You get a private sandbox with a real Stripe address and two fake apps, Orders and Stock, which you can switch between succeed, fail and too slow.
