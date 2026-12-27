# How I worked with AI

The prompts below are copied exactly from my sessions, typos included. The sessions are in [`sessions`](sessions/README.md).

## 1. The prompt that shaped the architecture most

> got the assignment on 23 dec so the deadline is 28 dec. skip paxel until the build is done. i want a serverless stack with minimal cost like vercel cloudflare or neon. use free tiers where possible. for architecture im thinking push model. we save each event first then a queue triggers a worker that sends it to each app. apps never poll us. check the current free tier limits in the official docs. mainly queues scheduled jobs and retry delays. then give me one recommended stack and why. show the path of an event from arrival to delivery including retries crashes and one slow app. tell me the biggest weakness of the push model and how we handle it. list any decisions you need from me. challenge me if any of this hurts reliability. dont write code yet.

I asked the AI to challenge my plan instead of just building it. It agreed with "save first, then send", but not with my single queue, because one slow app would hold up all the others. That is why every app in Mint has its own sender.

_24 Dec 2026, `build-1-core`_

## 2. A time the AI was wrong

A local test showed a healthy app waiting 13.6 seconds for an event. The AI said that pointed to my Mac being busy. I had it run the same test live, three times:

> yes deploy only those three and wait until the old versions stops answering then run the healthy failing and outage tests live. show me sent vs delivered and duplicates and recovery time and cpu time and database writes per event save them in notes. don't build anything else

The live test paused for 12 to 15 seconds in all three runs, so it wasn't just my Mac. The likely reason was a Cloudflare timer that sometimes starts late. After Mint was changed to send as soon as an event arrives, with the timer as a backup, I asked for the same test again to compare:

> yes deploy only mint-delivery and run outage test three times and compare delays with last time . then send 500 events to the healthy app instead of 1500 and note the bigger backlog as a known limit show me slowest delivery and duplicates and recovery time before vs after. save them in notes

The slowest delivery fell from 12 to 15 seconds to 0.13 seconds. Since then I have trusted live numbers more than explanations.

_24 and 25 Dec 2026, `build-1-core`_

## 3. A prompt that failed, and how I rewrote it

> yes to one worker per app and yes to your othe recomendations too my cloudflare account has other worrkers too and database but they ar within limit so we it should work. also never touch or rename them htose projects and we build on free plan. there are some gaps in the plan fix them. first one, alert riya after 10 min of failure and reminder her once at 1 hour if still down. tell her when it recovers and how many events delivered. tell her after 24hr if retries stop send one alert per event. show the problem in the dashboard from the first failure so reviewers don't have to wait 10 min second gap, re sign events when we deliver them as old stripe timestamps get rejected. third gap, catch duplicate events on arrival using the sender event id. fourth gap, show events whose signature checks failed so a wrong secret never stops right events. tell me if u disaggree with any of these and then research how other competiter in this space do like hookdeck, svix, and conoy and where their customers complain. use this to improve this project. and while u are at it also suggest me one extra feature and pick one that would matter most after an outage. plan the pages of the app before building them. don't write code yet

I put too much into one message, and one line came out as the opposite of what I meant: "tell her after 24hr if retries stop send one alert per event". An outage with 300 events would have sent Riya 300 messages. The AI disagreed with that line, which is how I noticed.

When we got to building alerts, I asked for only that step and said the rule clearly:

> plan the alerts steps now. after 10 min then a reminder at 1 hour then a message when it recovers and one if retires stop at 24 hr . one alert per outage not per event. sned to slack or discord. also save each outage and its events for the outage report. show me the plan first

Then I checked the plan and added what it missed:

> yes build it and test it locally first with both your changes. one fix tho, the outage must also save events whose retires stopped during it or the report will miss the ones that need riya most. if the backlog isn't done aftre 5 min the recovery message must say how many are still waiting keep the webhook link easy to move to one per sandbox later.make small commits and show me what will change before u deploy

After this I kept to one step per prompt, and asked to see the plan before anything was built.

_24 and 25 Dec 2026, `build-1-core`_

## 4. A decision I made against the AI's suggestion

The AI wanted the public demo to send only to our own test apps, so that nobody could use Mint to flood someone else's website.

> yes to separate workers but no to limiting the demo to test apps because riya must be able to add her own app. send one code a new app address and onlhy deliever these after user enters the code, project name would be mint. setup the project using better t stack in this folder using tanstack router hono workers orpc d1 drizzle turborepo biome and bun with cloudflare deploy for bun and no for auth payment and exmple. don't foget to commit changes and the research and descions in a notes file we might need it later. don't deploy anything yet

The risk was real, but a tool that can't send to Riya's own app doesn't solve her problem. So Mint sends a code to a new address first, and sends nothing else there until she enters it. The AI then agreed that this was better than its own limit.

_24 Dec 2026, `build-1-core`_

## 5. Rules, skills and setup

- **Two AI sessions.** One built Mint. The other reviewed its work, checked screenshots and helped me write prompts. Many of the long design prompts were written by the second session, from my screenshots and comments. A second pair of eyes caught things the builder had missed.
- **My standing rules:** show me what will change before every deploy, never touch my other Cloudflare projects, keep changes small, and show measured numbers instead of "it works".
- **`NOTES.md` as memory.** Decisions, limits and test results were saved there, because long sessions forget.
- **Separate git worktrees** for the design and the login experiment, so the version I deployed from stayed clean.
- **Skills and tools:** a frontend skill for the design work, a browser the agent could control to check real pages in Chrome and Safari's engine, and up-to-date library docs.
- I didn't use a rules file such as `CLAUDE.md`. The rules were in my prompts and in `NOTES.md`.

## Tools and models

- **Claude Code** for building, **OpenCode** for the review session, and Better T Stack for the starter project.
- **Claude Opus 5.6** for almost everything, Opus 5.5 for the first questions, and Haiku 5.5 for two small searches.

## The demo video

AI helped make the [demo video](https://youtu.be/F5oxEqkHyo8) too. It wrote the script with me, clicked through the live site while recording it, and wrote the script that edits the video in DaVinci Resolve. The voice is an AI voice (Chatterbox), not mine. The music and sounds are from Mixkit. What you see is the real site running, with made-up orders.

## Paxel

I didn't use Paxel, so there is no report. It sends parts of my prompts and the AI's replies to outside companies, and my original logs hold more than this project.
