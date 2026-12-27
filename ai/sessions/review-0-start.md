# review-0-start

## Me, 2026-12-24 17:11 UTC

received this assignment and completing this assignement successfully is the primary goal of the entire session,
  Assignement: https://claude.ai/artifact/8h7M1G2kfbnVE1h3EXoQvF#6daf34a3-1c42
  I want you to thoroughly inspect the assignement and understand every detail before we begin with the implementation

## AI, 2026-12-24 17:11 UTC



*Used: mcp__opencode__webfetch*

## AI, 2026-12-24 17:11 UTC



*Used: mcp__opencode__skill*

## AI, 2026-12-24 17:11 UTC



*Used: mcp__opencode__shell*

## AI, 2026-12-24 17:11 UTC

The page content is loaded inside a frame, so a plain fetch gets nothing. I'll open it in your browser.

## AI, 2026-12-24 17:11 UTC



*Used: mcp__opencode__shell*

## AI, 2026-12-24 17:11 UTC

Ardia isn't running, so I'll check the other browser tool.

## AI, 2026-12-24 17:11 UTC



*Used: mcp__opencode__skill*

## AI, 2026-12-24 17:11 UTC



*Used: mcp__opencode__execute*

## AI, 2026-12-24 17:11 UTC



*Used: mcp__opencode__execute*

## AI, 2026-12-24 17:11 UTC

The snapshot cut off a few paragraphs and the ending, so I'll pull the full raw text, including link targets and any other tabs in the document.

## AI, 2026-12-24 17:11 UTC



*Used: mcp__opencode__execute*

## AI, 2026-12-24 17:11 UTC



*Used: mcp__opencode__shell*

## AI, 2026-12-24 17:11 UTC



*Used: mcp__opencode__webfetch*

## AI, 2026-12-24 17:11 UTC

I now have the full text. One thing on disk affects the submission: there's already Claude session history for the `assignement` folder, so I'll check what it is. I'll also close the tab I opened.

## AI, 2026-12-24 17:11 UTC



*Used: mcp__opencode__execute*

## AI, 2026-12-24 17:11 UTC



*Used: mcp__opencode__shell*

## AI, 2026-12-24 17:11 UTC



*Used: mcp__opencode__webfetch*

## AI, 2026-12-24 17:11 UTC

The folder name starts with a dash, which broke that command. Retrying.

## AI, 2026-12-24 17:11 UTC



*Used: mcp__opencode__shell*

## AI, 2026-12-24 17:11 UTC

There are several earlier attempts at this same assignment from tonight. I'll check whether they saved any decisions, so I don't contradict them.

## AI, 2026-12-24 17:11 UTC



*Used: mcp__opencode__shell*

## AI, 2026-12-24 17:12 UTC

I've read the whole brief, including the parts the page cuts off. It's a single document with no hidden tabs or images. I haven't written or changed anything.

## The assignment
**Build and deploy a product that sits between webhook senders (Stripe, Shopify, GitHub) and Riya's apps.** It accepts every event, stores it, delivers it, retries failures, and makes recovery easy. The real test is the morning after an outage: what was missed, who was affected, and how do I get it back?

| Area | Weight |
|---|---|
| Product thinking | 25% |
| Design and craft | 25% |
| System design | 20% |
| AI skills | 20% |
| Code quality | 10% |

**The product must have:**
1. No lost events, even when her server is down
2. Automatic recovery from short outages
3. An alert when it can't fix itself
4. A full history per event: what arrived, where it went, and every response
5. Recovery of one event or hundreds
6. Delivery to several apps, with failures isolated
7. A built-in sample sender, and a test receiver that can succeed, fail or respond slowly
8. One addition of our own, with the reasoning behind it

**Limits:** 5 days, about 10–12 hours of effort, free tiers where possible, and made-up data only. You work alone and build the core yourself; general queues and databases are fine. Billing, teams, roles and a marketing site can be skipped.

**How they'll test it:**
- Send 100 events in 10 seconds
- Fail the receiver, then recover the events
- Send one event to a healthy app and a failing one
- Use it without instructions, on a laptop and a phone

## What's easy to miss
- **Say "accepted" only after the event is saved.** Otherwise a crash loses it.
- **Late deliveries can fail signature checks.** Stripe's libraries reject old timestamps by default, so we should verify on arrival and re-sign on delivery.
- **Retries must outlast 20 minutes**, yet testers need to see recovery quickly.
- **Alerts must reach Riya outside the dashboard**, as one alert per incident rather than 100.
- **Bulk recovery needs pacing**, or it could knock her server over again.
- **Free hosts can sleep or limit background jobs.** The brief warns about this, and it affects the architecture most.
- **A public demo needs safeguards:** separate data per visitor, and no delivery to private network addresses.

## What to submit
- Live URL, kept running for 14 days
- GitHub repo with real commit history
- `README.md`, `PRODUCT.md` and `ARCHITECTURE.md`
- `/ai` folder with raw sessions, the Paxel report and `PROMPTS.md`
- Demo video, 5 minutes at most
- Rough hours spent

`PRODUCT.md` and `ARCHITECTURE.md` should be about a page each, in your own words. There's also a 45-minute call if you move forward, where you change the code live, so you need to understand all of it.

## Sort out now
- **Work from one folder.** This session is running in `Projects`, but tonight's earlier attempts are in `Projects/assignement`. Continue there so Paxel covers only this project.
- **Keep every session.** The earlier ones count too, including this one. They need personal data removed before you commit them, and your email may be in them.
- **Paxel is optional**, with no marks lost if you explain why in `PROMPTS.md`. It needs Docker, which isn't running now, and sends prompt excerpts to outside AI providers.

## Questions for you
1. When exactly did you receive this? That sets the deadline.
2. Are you comfortable using Paxel?
3. Which hosting or database accounts do you already have, and is a small paid plan acceptable if free tiers can't run a reliable worker?
4. Which stack could you confidently change live on a call?

Next I'd research existing products and host limits, then bring you a scope, an architecture and a choice for the extra feature.

## Me, 2026-12-24 17:12 UTC

what do u mean by short outages?

## AI, 2026-12-24 17:12 UTC

A short outage is when Riya's app stops accepting events for a while and then comes back **without anyone needing to fix our side**. Typical causes are a crash and restart, a bad deploy that gets rolled back, a server reboot, or a database that's overloaded for a few minutes.

The brief never gives a number. Its only clue is Riya's own case, **20 minutes**, so that's the minimum we must handle.

Here's how that would play out with our product:

1. **2:00:** Her server goes down. Stripe sends a payment event, and we save it.
2. **2:00–2:20:** We try to deliver it, it fails, and we keep retrying with growing gaps between attempts.
3. **2:20:** Her server comes back.
4. **Soon after:** The next retry succeeds and the order goes through. Riya did nothing.

A **long outage** is when it's still failing after we've used up all the retries, or when waiting won't help, such as a bug in her code that rejects every event. Then we stop retrying, keep the events safe, and alert her. Once she's fixed the problem, she resends them all together.

So we have to choose where "short" ends. I'd suggest **retrying automatically for about 24 hours**, which covers an overnight outage. I'd also **alert her much earlier, after roughly 10–15 minutes of continuous failure**, so she isn't finding out from a customer. The alert would say we're still retrying and nothing is lost.

The cutoff is our product decision, so we should explain it in `PRODUCT.md`. Does 24 hours feel right to you?

## Me, 2026-12-24 17:13 UTC

so solving her short outages is not part of what we are building, right?

## AI, 2026-12-24 17:13 UTC

Half right: **preventing** the outages isn't our job, but **recovering from them** is, and it's one of the brief's core requirements ("Recover from short outages without doing anything").

| | Ours to build? |
|---|---|
| Stop her server from crashing | No |
| Fix or restart her server | No |
| Save the events that arrive while it's down | **Yes** |
| Keep retrying, and deliver them once it's back | **Yes** |
| Alert her if it stays down too long | **Yes** |

Her server will still go down sometimes. What we change is the consequence: today an outage can mean lost orders, but with our product it only means **late** orders.

It's like a post office holding your mail while you're away. It can't make you come home sooner, but nothing gets lost, and it's all delivered when you're back.

## Me, 2026-12-24 17:17 UTC

paxel can help how in building this project?

## AI, 2026-12-24 17:17 UTC

It can't help build it. Paxel only **analyzes how you worked with AI**, after the work is done. It reads your saved AI coding sessions and reports on things like how well you plan, steer the AI and catch its mistakes.

It matters here for two reasons:

- **It's one of the requested deliverables:** `/ai/paxel-report.pdf`. You run it once, when you finish building. You can skip it without losing marks if you say so in `PROMPTS.md`.
- **It gives reviewers a view of your AI skills**, which are 20% of the score. They'll also have your raw sessions, so the report isn't their only evidence.

What it measures does hint at good habits while we build:

- **Plan before coding**, as we're doing now.
- **Give specific direction**, such as "retry for 24 hours, alert after 15 minutes", rather than "make it reliable".
- **Question my suggestions** and overrule me when you disagree. `PROMPTS.md` asks for an example of exactly that.
- **Check the output yourself**, and tell me when something is wrong.

Do this because it makes the product better, not to impress the tool. The brief says they don't score the number of prompts, and they want rough prompts left as they are.

I'd use it, as long as you're comfortable with excerpts of your prompts and my replies going to outside AI providers, and with scores, summaries and git details going to YC. You'd need Docker running and a Y Combinator account.

## Me, 2026-12-24 17:21 UTC

got this on 23 Dec, i think paxel is only needed after we have finsihed the work so skip it, i would prefer a serverless stack so the deployment cost is minimal vercel, cloudflare, neon such
  providers would be fine and also for architecture i was thinking of a push model 
improve this prompt for me and keep it short

## AI, 2026-12-24 17:21 UTC

```text
I received the assignment on 23 Dec, so the deadline is 28 Dec. Leave Paxel until the build is finished.

Propose an architecture for the product, with these preferences:
- Serverless, at minimal cost: Vercel, Cloudflare, Neon or similar, on free tiers where possible.
- Push model: we save each event first, then a queue triggers a worker that sends it to each app. Apps never poll us.

Check the current free-tier limits in the official docs, especially for queues, scheduled jobs and retry delays. Then give me:
1. One recommended stack, and why
2. An event's path from arrival to delivery, including retries, crashes and one slow app
3. The biggest weakness of the push model here, and how we handle it
4. Any decisions you need from me

Challenge my preferences if they put reliability at risk. Don't write any code yet.
```

I made two changes to check:

- **"Push model" is now spelled out**, because it could mean two things: we push events to Riya's apps, or the queue pushes work to our worker. I assumed you meant both, so edit that line if not.
- **I added the line asking me to challenge you.** Free-tier limits could conflict with 24 hours of retries, and it's better to find that out now.

Send it back as is, or with your edits, and I'll start on the research.

## Me, 2026-12-24 17:21 UTC

don't use punctuations and stuff

## AI, 2026-12-24 17:21 UTC

```text
got the assignment on 23 dec so the deadline is 28 dec and skip paxel until the build is done

i want a serverless stack with minimal cost like vercel cloudflare or neon and free tiers where possible

for architecture im thinking push model where we save each event first then a queue triggers a worker that sends it to each app and apps never poll us

check the current free tier limits in the official docs mainly queues scheduled jobs and retry delays

then give me one recommended stack and why
the path of an event from arrival to delivery including retries crashes and one slow app
the biggest weakness of the push model and how we handle it
and any decisions you need from me

challenge me if any of this hurts reliability and dont write code yet
```

## Me, 2026-12-24 17:24 UTC

do use fullstop

## AI, 2026-12-24 17:24 UTC

```text
got the assignment on 23 dec so the deadline is 28 dec. skip paxel until the build is done.

i want a serverless stack with minimal cost like vercel cloudflare or neon. use free tiers where possible.

for architecture im thinking push model. we save each event first then a queue triggers a worker that sends it to each app. apps never poll us.

check the current free tier limits in the official docs. mainly queues scheduled jobs and retry delays.

then give me one recommended stack and why. show the path of an event from arrival to delivery including retries crashes and one slow app. tell me the biggest weakness of the push model and how we handle it. list any decisions you need from me.

challenge me if any of this hurts reliability. dont write code yet.
```

## Me, 2026-12-24 17:24 UTC

keep everything in a single line

## AI, 2026-12-24 17:24 UTC

```text
got the assignment on 23 dec so the deadline is 28 dec. skip paxel until the build is done. i want a serverless stack with minimal cost like vercel cloudflare or neon. use free tiers where possible. for architecture im thinking push model. we save each event first then a queue triggers a worker that sends it to each app. apps never poll us. check the current free tier limits in the official docs. mainly queues scheduled jobs and retry delays. then give me one recommended stack and why. show the path of an event from arrival to delivery including retries crashes and one slow app. tell me the biggest weakness of the push model and how we handle it. list any decisions you need from me. challenge me if any of this hurts reliability. dont write code yet.
```

## Me, 2026-12-24 17:35 UTC

from now i will give u output and u will tell me what to do right?

## Me, 2026-12-24 17:35 UTC

[Request interrupted by user]
