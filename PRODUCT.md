# Mint

Mint sits between Stripe and a small shop's apps. It saves every webhook before passing it on, keeps trying while an app is down, and shows which customers were affected.

Built by Anurag Singh for "the missing events" take-home, December 2026.

**Live:** https://mint-web.anuragsingh2313.workers.dev (press "Try the demo", no account needed)

## Riya's real problem

When Riya's server goes down, customers don't stop paying. Stripe sends a webhook for each payment, her server can't answer, and after a while Stripe stops trying. The customer has paid, but she never gets the order. She often finds out from an angry customer.

So the most important thing she needs is a quick answer to two questions: **is anything lost, and which customers do I need to help?** The first page answers the first one in a single sentence. The outage report answers the second.

## The promise I built around

**Never say "got it" before the event is saved, and never lose an event quietly.** If Mint can't save an event, it says so and Stripe sends it again. If an app still fails after 24 hours, Mint stops trying, but it keeps the event, marks it "Needs you", and Riya can send it again.

The cost is that an event can sometimes arrive twice. I accept that. An app can skip an order it already has, but it can't do anything about an order it never got.

## How people solve this today

I read the docs, reviews and bug reports of Hookdeck, Svix and Convoy. I didn't use the products themselves.

They are good at moving events. Reviewers of Hookdeck mention its price and complex interface. One open issue on Outpost, Hookdeck's open-source sender, says events for a turned-off app are not kept at all.

They are organised around events and endpoints, for developers. Riya thinks about customers and orders, so Mint starts there. I found no report like Mint's in their docs, but I can't be sure none exists.

## What I added: the outage report

Sending the events again fixes the shop's data. It doesn't tell Riya who was left waiting.

So every outage gets a report. It lists each customer who paid while the app was down, with their order, the amount, and whether it has arrived. She can download the list for whoever answers customers. The AI suggested it as one of the options, and I picked it because a list of people tells her what to do next. A chart of downtime doesn't.

**Ideas I rejected:** comparing with Stripe's own records (needs her live API keys), AI explanations of an outage (guessing at the worst moment), and editing an event before sending it again (too easy to make things worse).

**What I left out:** email alerts (Slack, Discord and the dashboard were enough), Shopify and GitHub (I wanted Stripe done properly first), and login. I built login on a separate branch, then dropped it because it needs a card on file and makes the demo harder to try.

## Two times I changed the plan

- **One sender per app.** My first plan was one queue with a worker sending to every app. The AI pointed out that one slow app would hold up the others, so each app now has its own sender.
- **Real apps in the demo.** The AI wanted the public demo to send only to built-in test apps. I said no, because Riya has to be able to add her own. Mint sends a code to the new address first, and nothing else goes there until she enters it.

## Look and feel

I wanted it to feel calm, because Riya opens it when something is already wrong. Each event is one bar: blue when it arrived, orange when it is waiting. Orange is kept for trouble, so it stands out. The words are short and plain, and big text says the most important thing first.

I gave the AI my own early draft of the start page: a blue hero with paper texture and blocks. Then I changed a lot of what came back:

- I took out its little drawings, and a row of five cards that looked too close to another site.
- I replaced the browser's own dropdowns and checkboxes, and turned chunky blocks into thin bars.
- I replaced a stock-looking shield in the security section with a small scene that shows a real event passing and a fake one being held.
- When scrolling felt slow, I had it measure the cause first and then fix it.

[Family's website](https://family.co) was my biggest inspiration, for the rounded type, the cream cards and pill buttons, the phone menu and some of the start page animations.

## What I'd build next

1. **WhatsApp alerts**, so Riya hears about a problem on her phone, wherever she is.
2. **Login**, so a shop can use Mint from more than one device without a private link.
3. **Shopify**, using the same save-first path.

**How I'd know it worked:** no paid order is ever missing after an outage, Riya hears from Mint before she hears from a customer, and most outages end without her having to press anything.

## How this was built

I used AI agents for most of the code. One Claude Code session built Mint, and a second AI session reviewed its work and helped me write prompts. I chose the stack and the save-first design, decided what to build and leave out, approved deploys, and directed the design one screenshot at a time. The prompts are in [`ai/PROMPTS.md`](ai/PROMPTS.md), and the decisions and test results are in [`NOTES.md`](NOTES.md).

Hours spent: about 18 hours of my own time over 4 days, alongside other work, plus the AI agents' working time.
