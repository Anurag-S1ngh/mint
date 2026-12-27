# build-0-start

## Me, 2026-12-24 16:00 UTC

<command-name>/model</command-name>
            <command-message>model</command-message>
            <command-args></command-args>

## Me, 2026-12-24 16:00 UTC

<local-command-stdout>Set model to `Opus 5.5` and saved as your default for new sessions</local-command-stdout>

## Me, 2026-12-24 16:00 UTC

<command-name>/effort</command-name>
            <command-message>effort</command-message>
            <command-args></command-args>

## Me, 2026-12-24 16:00 UTC

<local-command-stdout>Set effort level to medium (saved as your default for new sessions): Balanced approach with standard implementation and testing</local-command-stdout>

## Me, 2026-12-24 16:01 UTC

https://claude.ai/artifact/8h7M1G2kfbnVE1h3EXoQvF#6daf34a3-1c42
got this assignement check it out

## AI, 2026-12-24 16:01 UTC



*Used: mcp__claude-artifacts__read_artifact*

## AI, 2026-12-24 16:01 UTC



*Used: Agent*

## AI, 2026-12-24 16:01 UTC



*Used: Bash*

## AI, 2026-12-24 16:01 UTC

Empty folder. The page renders with JavaScript, so I'll open it in your Chrome.

## AI, 2026-12-24 16:01 UTC



*Used: ToolSearch*

## AI, 2026-12-24 16:01 UTC



*Used: mcp__claude-in-chrome__navigate*

## AI, 2026-12-24 16:01 UTC



*Used: mcp__claude-in-chrome__get_page_text*

## AI, 2026-12-24 16:01 UTC



*Used: mcp__claude-in-chrome__computer*

## AI, 2026-12-24 16:01 UTC

Still loading; let me wait and read again.

## AI, 2026-12-24 16:01 UTC



*Used: mcp__claude-in-chrome__computer*

## AI, 2026-12-24 16:01 UTC



*Used: mcp__claude-in-chrome__get_page_text*

## AI, 2026-12-24 16:01 UTC



*Used: mcp__claude-in-chrome__navigate*

## AI, 2026-12-24 16:01 UTC



*Used: mcp__claude-in-chrome__get_page_text*

## AI, 2026-12-24 16:01 UTC



*Used: mcp__claude-in-chrome__navigate*

## AI, 2026-12-24 16:01 UTC



*Used: mcp__claude-in-chrome__computer*

## AI, 2026-12-24 16:01 UTC



*Used: mcp__claude-in-chrome__computer*

## AI, 2026-12-24 16:02 UTC



*Used: mcp__claude-in-chrome__tabs_close_mcp*

## AI, 2026-12-24 16:02 UTC

I couldn't read the assignment. All I can see is its title, **"Take-home: the missing events"**. None of the content would load.

What I tried:
- **Artifact API:** it returned "not found". The artifact seems to belong to another organization, so I can't read it directly.
- **Plain fetch of the content URL:** the server answered but sent back an empty page.
- **Your Chrome:** the artifact page stayed on its grey loading placeholder even after waiting, and opening the content URL on its own just sent me back to claude.ai.

Your local `assignement` folder is empty too, so there's nothing there to go on.

To move forward, either of these works:
1. **Paste the assignment text here.** Open the link yourself, and once it loads, select all and copy it into this chat. This is the quickest way.
2. **Save it as a file** (PDF, HTML or a screenshot) in the `assignement` folder and tell me. I'll read it from there.

Once I have the text, I'll go through the requirements and suggest a plan and tech stack.

## Me, 2026-12-24 16:04 UTC

it takes time so sleep in mean time so that it loads up

## AI, 2026-12-24 16:04 UTC



*Used: ToolSearch*

## AI, 2026-12-24 16:04 UTC



*Used: mcp__claude-in-chrome__navigate*

## AI, 2026-12-24 16:04 UTC



*Used: mcp__claude-in-chrome__browser_batch*

## AI, 2026-12-24 16:05 UTC

Progress — it's further along now. Waiting more.

## AI, 2026-12-24 16:05 UTC



*Used: mcp__claude-in-chrome__browser_batch*

## AI, 2026-12-24 16:05 UTC

One more longer wait.

## AI, 2026-12-24 16:05 UTC



*Used: mcp__claude-in-chrome__browser_batch*

## AI, 2026-12-24 16:06 UTC

It loaded. Reading the full text now.

## AI, 2026-12-24 16:06 UTC



*Used: mcp__claude-in-chrome__get_page_text*

## AI, 2026-12-24 16:06 UTC



*Used: mcp__claude-in-chrome__browser_batch*

## AI, 2026-12-24 16:07 UTC



*Used: mcp__claude-in-chrome__browser_batch*

## AI, 2026-12-24 16:07 UTC



*Used: mcp__claude-in-chrome__browser_batch*

## AI, 2026-12-24 16:07 UTC



*Used: mcp__claude-in-chrome__tabs_close_mcp*

## AI, 2026-12-24 16:07 UTC

Waiting longer worked. The page took about a minute to load, and I read all of it. It's a take-home called **"The missing events"**: build a product that makes sure webhooks never get lost.

## What they're asking for

**The story:** Riya is an engineer at a small online store. Stripe, Shopify and GitHub send webhooks to her server. Her server was down for 20 minutes, she lost events, and a customer paid but never got their order. She has no idea which events she missed or how to get them back. Next month she's adding more services and a second app that needs the same events.

**Riya must be able to:**
1. Trust that nothing goes missing, even when her own server is down.
2. Recover from short outages without doing anything.
3. Get told when something needs her because it couldn't fix itself.
4. See exactly what happened to any event: what arrived, where it went, and what came back each time.
5. Get missed events back, whether it's one or hundreds.
6. Send the same event to more than one app, without one app's problems affecting another.

**Also required:**
- A way to try it without setting up a server: send sample events, and make the receiving app succeed, fail or respond slowly.
- One feature they didn't ask for, with an explanation of how you chose it.
- Research into existing products and what they get wrong.
- You can skip billing, teams, roles and a marketing site.

**Grading:**

| Area | Weight |
|---|---|
| Product thinking | 25% |
| Design and craft | 25% |
| System design | 20% |
| AI skills | 20% |
| Code quality and tests | 10% |

They say they'll mark down anything that looks like AI slop: an untouched default theme, purple gradients, emoji used as icons, fake charts or buttons that do nothing, and vague copy. They'll reward a deliberate look, plain error and empty-state text, handling messy data well, and care on phones, with a keyboard and while things load.

**How they'll test it:** send 100 events in 10 seconds and check every accepted one is recorded; make the receiving app fail, then bring it back and recover; send one event to a healthy app and a failing one; use it with no instructions on a laptop and a phone.

**What you submit (deadline is 5 days from when you got it, about 10–12 hours of work):**
- A live URL, kept running for 14 days
- The GitHub repo with real commit history, not one final commit
- `README.md`, `PRODUCT.md` and `ARCHITECTURE.md`
- An `/ai` folder with your raw AI sessions, a Paxel report and `PROMPTS.md`
- A demo video of 5 minutes at most
- Roughly how many hours you spent

**Rules:** build the core yourself; don't put a new screen on an existing webhook product like Svix or Hookdeck. Use only made-up data.

## Things to know before starting
- **Your AI sessions are graded.** They want every session, including this one; Claude Code keeps them under `~/.claude/projects/`. Strip API keys and personal data before committing them.
- **Paxel** is a Y Combinator tool that analyses your AI sessions. You'd run it yourself (it needs Docker and a YC account), and it sends excerpts of your prompts to outside services. Using it is optional: if you skip it, say so in `PROMPTS.md` and you won't lose marks.
- **Pick the host carefully.** They specifically warn about free-tier limits on background jobs. Delivery retries need a worker that keeps running, which plain Vercel serverless doesn't provide. The web app and the worker can live in different places.

## Suggested starting stack
Next.js on Vercel for the dashboard, Postgres (Neon or Supabase) as the durable store and job queue, and a small always-on worker (Railway, Fly or Render) for deliveries and retries. The core of the system design: save each event before answering the sender, give each app its own delivery record, retry with increasing gaps and then move it to a "needs attention" list, and include an ID so apps can ignore duplicates. Neon, Supabase and Vercel are already connected here.

Want me to start with a short plan and the `PRODUCT.md` and `ARCHITECTURE.md` drafts, or set up the project in this folder first?

## Me, 2026-12-24 16:16 UTC

wha is paxal?

## AI, 2026-12-24 16:16 UTC

Paxel is a free tool from Y Combinator, the startup accelerator. The assignment asks you to use it. I only know what the assignment page says about it, and I haven't checked its website.

**What it does:** it reads the history of your AI coding sessions (from Claude Code, Codex CLI, Cursor, Gemini CLI, VS Code Copilot and others) and writes a report on how you work with AI. The report scores you on five things:
- **Steering:** how well you direct the AI
- **Execution:** how well you get things done
- **Engineering:** the quality of the technical decisions
- **Product instinct:** whether you build the right things
- **Planning:** how you break the work down

It also gives you an "archetype" (a label for your working style), your decision patterns, a "growth edge" (what to improve) and habit stats such as which models you used and how long your prompts are.

**Why the assignment wants it:** "AI skills" is 20% of the grade. The Paxel report is one way the reviewers see how you worked with AI, alongside your raw sessions and `PROMPTS.md`.

**How you'd use it (after you finish building):**
1. Do all the work in a folder used only for this assignment, like your `assignement` folder.
2. Start Docker and sign in to Paxel with a Y Combinator account.
3. From inside the project folder, run the upload script the assignment gives you.
4. Wait 15–30 minutes. Paxel emails you when the report is ready.
5. Save the report for this project as a PDF at `/ai/paxel-report.pdf` in your repo.

**Privacy:** Paxel sends excerpts of your prompts and the AI's replies to outside AI providers, and uploads scores, summaries and git details to YC. The assignment says to read its privacy policy first.

**It's optional.** If you'd rather not use it, say so in `PROMPTS.md`. The assignment says your raw sessions are enough and you won't lose marks.

The command pipes a script from the internet straight into bash, so read the script before you run it. You'd run it yourself at the end; I won't run it for you.

## Me, 2026-12-24 16:17 UTC

check their site

## AI, 2026-12-24 16:17 UTC



*Used: Agent*

## AI, 2026-12-24 16:18 UTC

I had their homepage, privacy policy and upload script read. Nothing was run.

## What it is
- Paxel is run by Y Combinator, which calls it "an experiment." It's free.
- It reads your AI coding session history (Claude Code, Codex, Cursor, Gemini CLI, VS Code Copilot and others) and gives you scores, a "builder archetype" and a "growth edge."
- **You need:** Docker running (Docker Desktop, OrbStack or colima) and a Y Combinator account. Sign-in happens in your browser. The analysis runs in a Docker container on your machine and takes about 15–30 minutes.

## What leaves your machine
The homepage says **"Your code never leaves your machine,"** but that's more reassuring than their own privacy policy:
- **Stays local:** your source files, `.env` files, diffs and full raw transcripts.
- **Sent to Anthropic and OpenAI, through a YC proxy:** excerpts of your prompts, the AI's replies and snippets of tool calls. The script says the proxy logs these to YC's database to catch gaming.
- **Sent to YC:** your scores; file paths the AI read or edited; the shell commands it ran; excerpts of prompts and replies; your git name and email; and commit details (author names and emails, dates, messages, line counts) for everyone who committed to the repo.
- **How long they keep it:** the policy doesn't give a time limit. To ask for deletion you email [removed: email].

Prompts often contain pasted code or secrets. The script mentions automatic redaction, but that wasn't checked.

## What the script does
- Checks for Docker, signs you in, downloads YC's Paxel Docker image, then analyses and uploads.
- **Reads these folders by default:** `~/.claude/projects`, `~/.codex/sessions`, and the Cursor, VS Code and Gemini session stores.
- The assignment says running it inside the project folder limits it to that project. The part of the script that was read doesn't confirm that it skips your other projects.
- Creates a `~/.paxel/` folder and a Docker volume that keeps a cache between runs.
- Asks once whether to install a "paxel-remote-setup" skill into your AI tools. The default is no; say no.
- Has an optional "remote capture" feature that copies your sessions to a private GitHub repo after every AI turn. Don't turn that on.
- **Not checked:** the script is 843 KB and only about 5% was read word for word. No `sudo` appeared in that part, but I can't vouch for the rest.

## My take
It's optional. The assignment says skipping it costs no marks if you say so in `PROMPTS.md`, and your raw sessions are enough.

If you do use it:
- Run it only after you've finished, from inside the project folder.
- Don't paste API keys or passwords into any AI chat while you build.
- Download the script and skim it before running it, instead of piping it straight into bash.

If you'd rather not send other projects' history or contributor details to YC, skip it and add one line in `PROMPTS.md`.

Want to start on the actual build now?

## Me, 2026-12-24 16:21 UTC

discuss the problem with me

## AI, 2026-12-24 16:22 UTC

The heart of this assignment is one sentence: **Riya's app is her webhook endpoint, so when her app is down, nothing catches the events.** Everything else follows from that.

## What actually went wrong that night
Three things failed at once:
1. **Nothing was listening.** The senders knocked and nobody answered.
2. **Recovery depended on each sender.** From what I remember (worth checking during your research): Stripe retries for about 3 days, Shopify retries a few times over a few hours and can switch off a webhook that keeps failing, and GitHub hardly retries at all, so you redeliver by hand. Whether an event comes back depends on who sent it. That's the "each behaves differently" line in the brief.
3. **She can't see anything.** Even if every event eventually arrived, she can't answer the customer's question: *which* events, *which* customers, and are they fixed?

So the product isn't really "a webhook tool." It's a **buffer that's always up, sitting in front of her app**, plus a screen that answers **"what broke and what's the damage"** in a few seconds.

## The design decisions that matter
- **Accept first, deliver later.** Stripe, Shopify and GitHub send to *your* URL. You save the event to the database, *then* reply 200. If you reply before saving, you can lose events again, which is the whole problem. This one decision is most of the "system design" grade.
- **Your intake must be more reliable than her server.** Keep it tiny: check the signature, save, reply. No other logic on that path.
- **One delivery queue per app.** For "send to two apps without one hurting the other," each event gets its own delivery record per destination. A slow app only fills its own queue.
- **Retry on a schedule, then escalate.** Retry after 1 minute, 5 minutes, 30 minutes, and so on. That covers "recover without doing anything." When retries run out, move the delivery to a "needs you" list, which covers "know when something needs her."
- **Duplicates will happen.** If you crash after her app received an event but before you recorded it, you'll send it again. So say clearly that delivery is at least once, include an event ID, and tell her developers to ignore IDs they've already handled. The brief asks you this directly.
- **Signatures, which people forget.** You must verify Stripe's and Shopify's signatures when events come in. Then her app can't check Stripe's signature any more, so you sign what you send out with your own key. If you skip this, anyone can send fake "payment succeeded" events through you.

## The screen
Most webhook tools open on a long table of events. That's the AI-slop dashboard they warn about, and at 8am, with an angry customer email, it's useless. I'd make the home screen tell a story:

> **Last night, 02:10–02:30, "orders-app" was unreachable.**
> 47 events held → 45 delivered automatically when it came back → **2 need you** [Review]

Then each event gets a clear timeline: received → attempt 1 failed (timeout, 10s) → attempt 2 failed (503) → attempt 3 succeeded (200, 140ms), with the response body each time.

## The "one thing we didn't ask for"
The brief literally says she doesn't know **"how many customers are affected."** No current tool answers that, because they treat events as anonymous blobs. Some options:
1. **Customer impact.** Pull the customer or order ID out of each event and show "3 customers paid but their order event hasn't reached your app," with names and amounts. This is my favourite: it answers her real morning.
2. **Gap detection.** Compare with Stripe's list of events to catch ones that never reached *you*. Strong, but you'd need real Stripe API access, and the brief says made-up data only.
3. **Automatic pause.** Stop sending to an app that's clearly down and replay everything in order when it recovers. Useful, but close to what's already required.

## What I'd cut
Login beyond one demo account, editing events before sending them, per-app retry settings, guaranteed ordering, and more source types than the three in the story. Each of those is a sentence in `PRODUCT.md` explaining why.

---

A few questions back to you:
1. **Which screen do you think Riya opens first:** the incident story, the event timeline, or something else?
2. Which of the three "one thing" ideas do you like, or do you have your own?
3. What's your comfort zone: **Next.js + Postgres**, or something else? And how many hours can you actually put in across the 5 days?

## Me, 2026-12-24 16:27 UTC

give me architecture which solves this

## AI, 2026-12-24 16:28 UTC

Here's an architecture I'd defend in the interview. It's built around one rule: **an event counts as accepted only once it's saved to the database, and nothing after that point is allowed to lose it.**

## The big picture

```
 Stripe ─┐                                   ┌──────────── Worker (always on) ────────────┐
 Shopify ┼─► POST /in/:sourceToken ──┐       │ 1. claim due deliveries (lease)            │
 GitHub ─┘   (Vercel function)       │       │ 2. POST to destination, signed, 10s timeout│──► orders-app
             • check sender signature│       │ 3. record the attempt                       │──► analytics-app
             • save event + one      ▼       │ 4. success → done                           │
               delivery per app ┌──────────┐ │    failure → schedule a retry, or "dead"    │
             • reply 200 only   │ Postgres │◄┤ 5. health check per app (circuit breaker)    │
               after commit     │  (Neon)  │ │ 6. open/close incidents, send ONE alert      │
                                └──────────┘ └─────────────────────────────────────────────┘
                                     ▲
             Dashboard (Next.js) ────┘   incidents · event timeline · replay · sandbox
```

There are three parts: **intake** (tiny, always up), a **store** (Postgres is the only source of truth), and a **worker** (does all the slow, risky work). The intake never calls Riya's app, so her app being down can never make an event fail to arrive.

## Data model

```
sources        id, name, provider(stripe|shopify|github|custom), ingest_token, verify_secret
destinations   id, name, url, signing_secret, state(healthy|down|paused),
               timeout_ms, max_in_flight, consecutive_failures
subscriptions  source_id, destination_id, event_types[]          -- this is the fan-out

events         id, source_id, provider_event_id, type, headers jsonb, body text,
               received_at, signature_ok, customer_ref, order_ref, amount   -- for the "impact" view
               UNIQUE(source_id, provider_event_id)               -- removes the senders' own retries

deliveries     id, event_id, destination_id, status(pending|in_flight|succeeded|dead),
               attempt_count, next_attempt_at, lease_until, last_error
               UNIQUE(event_id, destination_id)

attempts       id, delivery_id, started_at, duration_ms, status_code,
               response_body (first 4KB), error_kind(timeout|refused|http_5xx|…)

incidents      id, destination_id, started_at, ended_at, events_held, auto_recovered, needs_you
```

Each event gets one row in `deliveries` **per destination**. That's what keeps the apps independent: each one has its own status, its own retries and its own history.

## Path 1: an event arrives (keep it short and boring)
1. Look up the source by token and check the signature (Stripe, Shopify or GitHub HMAC). If the check fails, store the event but flag it and don't deliver it.
2. In **one transaction**: insert the event (`ON CONFLICT DO NOTHING`, which drops sender retries) and insert one `pending` delivery for each matching subscription.
3. Commit, **then** reply `200`.
4. If the database is unreachable, reply `503`. Never reply 200 for something you didn't save; the 503 makes Stripe or Shopify retry, so honest failure becomes their problem rather than lost data.

Nothing else happens here: no outgoing calls and no parsing beyond pulling out a few fields.

## Path 2: delivery
The worker loops every 1–2 seconds:
```sql
UPDATE deliveries SET status='in_flight', lease_until = now() + '60s'
WHERE id IN (
  SELECT d.id FROM deliveries d JOIN destinations t ON t.id = d.destination_id
  WHERE d.status = 'pending' AND d.next_attempt_at <= now() AND t.state = 'healthy'
  ORDER BY d.next_attempt_at
  FOR UPDATE OF d SKIP LOCKED LIMIT 50)
RETURNING *;
```
For each claimed delivery, it POSTs the original body with these headers:
- `X-Event-Id`: stable across retries, so Riya's app can ignore duplicates
- `X-Attempt`
- `X-Signature`: an HMAC of the timestamp plus the body, using *your* key, because her app can no longer check Stripe's signature itself

After each attempt it saves a row in `attempts`:
- **2xx:** `succeeded`.
- **Anything else** (timeout, connection refused, 5xx, 4xx): `pending` again, with `next_attempt_at` set to the next backoff step. For a 429, it waits as long as the `Retry-After` header says.
- **Backoff with jitter:** 10s → 1m → 5m → 30m → 2h → 6h → 12h → 24h, about 2 days in total. After that the delivery is marked **`dead`** and goes to the "needs you" list.

**Keeping one slow app from blocking the others:** each destination has a `max_in_flight` limit (for example 5) and a strict timeout. A slow app uses up only its own slots, and the worker keeps serving the other apps. A plain global FIFO queue fails this test; this design passes it.

## Path 3: an app goes down (the circuit breaker, which also creates incidents)
- After 5 failures in a row, the app is marked `down` and an **incident** opens. The worker stops sending to it, but new events keep arriving and waiting.
- Every 30 seconds, one probe delivery goes through. When it succeeds, the app is `healthy` again, the incident closes, and the backlog drains **at a controlled rate**, oldest first, so the app isn't flattened the moment it recovers.
- **Alerts:** one email when an incident lasts more than 10 minutes or when any delivery goes `dead`. That's one alert per incident, not one per event. If it fixes itself, the alert is just "resolved: 47 held, 47 delivered."

This produces the home screen: *"orders-app was down 02:10–02:30. 47 held, 45 delivered automatically, 2 need you."*

## Path 4: replay
Pick events (one, a filter such as "Stripe, last night, dead", or a whole incident) and click **Replay**. That sets those deliveries back to `pending` with `next_attempt_at = now()`, in batches. Earlier attempts are kept, so the timeline shows the full story. The worker drains them under the same per-app limits, so replaying 500 events can't flood her app.

## Sandbox (the "try it without a server" requirement)
- **A built-in test receiver:** `POST /sandbox/:id` with a mode set from the UI: succeed, fail with a 500, slow (8 seconds), flaky (fails 50% of the time) or down (connection refused). The modes can be changed live, which gives the demo video its script.
- **"Send sample events":** generates realistic, correctly signed Stripe, Shopify and GitHub payloads with made-up data. There's also a burst button that sends 100 events in 10 seconds, matching how they'll test it.

## The questions the brief asks you
| Question | Answer |
|---|---|
| The app crashes in the middle of a delivery | The lease (`lease_until`) expires, another worker picks it up and sends it again. Nothing is lost; a duplicate is possible. |
| Can an app receive the same event twice? | Yes. Delivery is at least once. Her developer should store `X-Event-Id` and skip IDs already handled. Document this with a 5-line code sample. |
| How do you stop one slow app from delaying the others? | Separate delivery rows, a `max_in_flight` limit per app, timeouts and the circuit breaker. |
| What breaks first at 100× the traffic? | Postgres: connections from serverless functions (fix: use Neon's connection pooler), the size of the `attempts` table (fix: partition and age out old rows, move large bodies to object storage), and polling the worker (fix: move the work queue to SQS or Redis Streams and keep Postgres as the record). |

## Hosting (free tiers; check each one's current limits)
- **Vercel:** dashboard and intake. Serverless functions are fine for intake, which is short and stateless.
- **Neon Postgres:** use the pooled connection string. Its free tier goes to sleep when idle, so the first event after a quiet spell takes about a second longer. That's fine, and worth saying in the README.
- **Worker on Railway or Fly.io:** a single always-on Node process. Vercel's free cron isn't frequent enough for retries, which is exactly the trap the brief warns about.
- **Resend:** alert emails.

## Tests worth writing (the 10% "parts that hurt most")
1. A sender retrying the same event doesn't create a second event.
2. Intake never replies 200 when the database write failed.
3. A lease that runs out gets picked up again.
4. Backoff follows the schedule, and a delivery becomes `dead` after the last step.
5. A slow destination doesn't hold up a healthy one.
6. Replay creates new attempts and keeps the old history.

---

Want me to turn this into `ARCHITECTURE.md` with a proper diagram and start setting up the project? Or would you rather challenge any piece first? The places I'd expect pushback are the worker host and whether a Postgres queue is enough.

## Me, 2026-12-24 16:34 UTC

<command-name>/plugin</command-name>
            <command-message>plugin</command-message>
            <command-args></command-args>

## Me, 2026-12-24 16:34 UTC

<local-command-stdout>✓ Installed ui-themes. Plugin is now active.</local-command-stdout>

## Me, 2026-12-24 16:35 UTC

<command-name>/plugin</command-name>
            <command-message>plugin</command-message>
            <command-args></command-args>

## Me, 2026-12-24 16:35 UTC

<local-command-stdout>(no content)</local-command-stdout>

## Me, 2026-12-24 16:37 UTC

<command-name>/theme</command-name>
            <command-message>theme</command-message>
            <command-args></command-args>

## Me, 2026-12-24 16:37 UTC

<local-command-stdout>Using custom theme "opencode"</local-command-stdout>

## Me, 2026-12-24 16:37 UTC

<command-name>/theme</command-name>
            <command-message>theme</command-message>
            <command-args></command-args>

## Me, 2026-12-24 16:37 UTC

<local-command-stdout>Using custom theme "claude-warm"</local-command-stdout>

## Me, 2026-12-24 16:38 UTC

<command-name>/theme</command-name>
            <command-message>theme</command-message>
            <command-args></command-args>

## Me, 2026-12-24 16:38 UTC

<local-command-stdout>Using custom theme "titanium"</local-command-stdout>

## Me, 2026-12-24 16:38 UTC

<command-name>/theme</command-name>
            <command-message>theme</command-message>
            <command-args></command-args>

## Me, 2026-12-24 16:38 UTC

<local-command-stdout>Using custom theme "opencode"</local-command-stdout>

## Me, 2026-12-24 16:38 UTC

<command-name>/theme</command-name>
            <command-message>theme</command-message>
            <command-args></command-args>

## Me, 2026-12-24 16:38 UTC

<local-command-stdout>Using custom theme "opencode"</local-command-stdout>

## Me, 2026-12-24 16:42 UTC

which other people are doing something like this and how are they doing it and what are their shortcomings

## AI, 2026-12-24 16:42 UTC



*Used: ToolSearch*

## AI, 2026-12-24 16:42 UTC



*Used: WebSearch*

## AI, 2026-12-24 16:42 UTC



*Used: WebSearch*

## AI, 2026-12-24 16:42 UTC



*Used: WebSearch*

## AI, 2026-12-24 16:43 UTC

## Who's already solving this

**1. Inbound webhook gateways (the closest match to Riya's problem)**

| Product | What it does | Shortcomings |
|---|---|---|
| **Hookdeck Event Gateway** | Gives you a URL to put in front of your app. It queues events, retries, filters, removes duplicates, sends to several destinations and lets you replay. It ships with 120+ preconfigured sources. | Expensive once you grow: a big jump to about $499 a month for the Growth tier. Short history on cheap plans (3–7 days). Its own FAQ says it may delete data older than your retention period at any time. |
| **Svix Ingest** | The receiving side of Svix, whose main product is for *sending* webhooks. | Comparisons describe receiving as secondary to sending. Hookdeck's comparison lists no event buffering for it. |
| **Convoy** | Open source (MIT) and handles both sending and receiving, so you can host it yourself. | Ships with only about 3 preconfigured sources. Hosting it yourself means you're now running the reliability infrastructure. |

**2. The senders' own retries (what Riya relies on today)**
- **Stripe:** retries with backoff for about 3 days in live mode, and its dashboard keeps about 30 days of delivery attempts.
- **Shopify:** about 8 retries over 4 hours since its 2024 change (older posts say 19 over 48 hours), with a 5-second timeout. It can remove a subscription that keeps failing.
- **GitHub:** doesn't retry automatically. A slow or down server is recorded as a failure, and you redeliver by hand from settings or through the API.

That's three different behaviours from three senders. A 20-minute outage is probably fine for Stripe, fine for Shopify only if the app recovers within a few hours, and a guaranteed loss for GitHub.

**3. Building it yourself:** catch the event, push it onto a queue (SQS, Redis, Inngest and the like), process it later. It works, but each team rebuilds the same retries, dead-letter queue, replay tools and dashboards, and usually skips the dashboards.

**4. Debugging tools** like webhook.site, RequestBin and ngrok's inspector. Good for looking at one request, not for running in production.

## What they get wrong (my view)
1. **They show logs, not what happened.** Every one opens on a long table of requests. After an outage, Riya has to piece it together herself: "my app was down 02:10–02:30, 47 events were held, 2 still need me." Nobody shows the outage as a single *incident*.
2. **They don't know what an event is about.** None of them answers the customer's question: *which customers were affected?* To them an event is just a JSON blob, not "a payment from Priya for ₹2,400 that never became an order."
3. **They can't see events that never reached them.** If Stripe gave up or Shopify removed the subscription, the gateway never saw the event at all. "Nothing missing in the dashboard" isn't the same as "nothing missing."
4. **Alerts are noisy or missing.** You get one alert per failed request, or a threshold you have to set up yourself. Neither tells you "this resolved itself, no action needed."
5. **Replay is risky.** Replaying hundreds of events can flood an app that just came back. Some tools limit the rate, but you have to know to switch it on.
6. **They're expensive and complicated for a three-person team.** Features are built for platform teams, and pricing is per event, so a busy day costs more.

## What this means for your product
- **Lead with what happened, not with logs:** the incident card as the home screen (gap 1).
- **The "one thing we didn't ask for" is customer impact:** "3 customers paid but their order never reached your app," with names and amounts from your made-up data (gap 2). It's the one thing none of the tools above do.
- **Replay safely by default:** a backlog drains at a controlled rate on its own, without settings (gap 5).
- **Be honest about gap 3** in `PRODUCT.md`: catching events a sender gave up on would mean pulling from Stripe's events API. That's real "what I'd build next" material, and you can't fully demo it with made-up data.
- **The brief warns about building on any of these.** "Don't put a new interface on an existing product." You can learn from Hookdeck's queue → retry → replay model, but you can't use its service underneath yours.

A caution about the sources: most of the comparisons I found are published by Hookdeck itself, so they're biased toward it. The Shopify retry numbers conflict between sources, so check Shopify's official changelog before quoting them in `PRODUCT.md`.

Want me to put this into the research section of `PRODUCT.md`, or start building?

Sources:
- [Hookdeck: Best Webhook Gateway Solutions Compared](https://hookdeck.com/webhooks/platforms/best-webhook-gateway-solutions.md)
- [Hookdeck: Svix Alternatives for Receiving Webhooks](https://hookdeck.com/webhooks/platforms/svix-ingest-alternatives)
- [Hookdeck: Convoy Alternatives for Receiving Webhooks](https://hookdeck.com/webhooks/platforms/convoy-alternatives-receiving)
- [Hookdeck pricing](https://hookdeck.com/pricing)
- [Hookdeck reviews on G2](https://www.g2.com/products/hookdeck/reviews)
- [Svix: Best Webhook Infrastructure Platforms (2026)](https://svix.com/webhooks/best-webhook-infrastructure-platforms/)
- [GitHub Docs: Handling failed webhook deliveries](https://docs.github.com/webhooks/using-webhooks/handling-failed-webhook-deliveries)
- [Stripe Docs: Process undelivered events](https://edge-docs.stripe.com/webhooks/process-undelivered-events)
- [Shopify changelog: Updates to webhook retry mechanism](https://shopify.dev/changelog/updates-to-webhook-retry-mechanism)
- [Webhook Relay: Webhook retries by provider](https://webhookrelay.pages.dev/blog/webhook-retries-by-provider)
- [DEV: Stop losing Shopify webhooks](https://dev.to/masadashraf/stop-losing-shopify-webhooks-a-retry-strategy-that-survives-real-outages-4jl4)

## Me, 2026-12-24 16:50 UTC

show me the architecture once again

## AI, 2026-12-24 16:50 UTC

Here's the architecture again, updated with what the research showed: incidents and customer impact are now designed in, and replay drains at a controlled rate by default.

## 1. The big picture

```
  SENDERS                    INTAKE (Vercel)                 STORE                     WORKER (Railway/Fly, always on)
 ┌────────┐            ┌──────────────────────────┐     ┌──────────────┐     ┌────────────────────────────────────┐
 │ Stripe │──┐         │ POST /in/:sourceToken    │     │              │     │ loop every 1–2s:                   │
 │Shopify │──┼────────►│ 1. check sender signature│────►│   Postgres   │◄───►│  • claim due deliveries (lease)    │
 │ GitHub │──┘         │ 2. pull customer/order   │     │    (Neon)    │     │  • per-app in-flight limit         │
 └────────┘            │ 3. ONE transaction:      │     │ the only     │     │  • POST, signed, 10s timeout       │
                       │    event + 1 delivery    │     │ source of    │     │  • record the attempt              │
                       │    per subscribed app    │     │ truth        │     │  • success / retry / dead          │
                       │ 4. reply 200 after commit│     │              │     │  • circuit breaker → incidents     │
                       │    (503 if DB down)      │     └──────┬───────┘     │  • one alert per incident (email)  │
                       └──────────────────────────┘            │             └───────────┬────────────────────────┘
                                                               │                         │
                                                               │                         ▼
                                                    ┌──────────┴─────────┐      ┌─────────────────────────┐
                                                    │ DASHBOARD (Next.js)│      │ Riya's apps             │
                                                    │ • incidents (home) │      │  orders-app             │
                                                    │ • customer impact  │      │  analytics-app          │
                                                    │ • event timeline   │      │  /sandbox/:id (built in:│
                                                    │ • replay           │      │   ok/fail/slow/flaky/   │
                                                    │ • sandbox controls │      │   down)                 │
                                                    └────────────────────┘      └─────────────────────────┘
```

**The core rule:** an event counts as accepted only once it's saved, and the intake never calls Riya's apps. Her app being down can't stop an event from arriving.

## 2. Data model

```
sources        id, name, provider, ingest_token, verify_secret
destinations   id, name, url, signing_secret, state(healthy|down|paused),
               timeout_ms, max_in_flight, consecutive_failures
subscriptions  source_id → destination_id, event_types[]            -- fan-out

events         id, source_id, provider_event_id, type, headers, body, received_at,
               signature_ok, customer_ref, customer_name, order_ref, amount   -- customer impact
               UNIQUE(source_id, provider_event_id)                 -- drops repeats from senders

deliveries     id, event_id, destination_id, status(pending|in_flight|succeeded|dead),
               attempt_count, next_attempt_at, lease_until, last_error, incident_id
               UNIQUE(event_id, destination_id)

attempts       id, delivery_id, started_at, duration_ms, status_code, error_kind,
               response_body (first 4KB)                            -- full history

incidents      id, destination_id, started_at, ended_at,
               events_held, auto_recovered, needs_you, alerted_at
```

## 3. The four paths

**A. An event arrives** (as small as possible)
Check the signature → pull out the customer and order → in one transaction, save the event (duplicates ignored) and create one delivery per subscribed app → commit → reply `200`. If the database is down, reply `503` so the sender retries. Never reply 200 for something you didn't save.

**B. Delivery** (the worker)
- Claim due work with `FOR UPDATE SKIP LOCKED` and a 60-second **lease**.
- POST the original body with `X-Event-Id`, `X-Attempt` and `X-Signature` (an HMAC using our key).
- 2xx → `succeeded`. Anything else → retry after 10s → 1m → 5m → 30m → 2h → 6h → 12h → 24h, with jitter. For a 429, follow its `Retry-After`.
- When retries run out → `dead` → it goes on the "needs you" list.

**C. An app goes down** (incidents)
- 5 failures in a row → the app is marked `down` and an **incident** opens. Sending stops, but events keep arriving and waiting.
- One probe every 30 seconds. When it succeeds → `healthy`, the incident closes, and the backlog **drains oldest first at a controlled rate**.
- **Alerts:** one email when an incident lasts more than 10 minutes or a delivery goes `dead`, and another when it resolves.

**D. Replay**
Choose one event, a filter or a whole incident → those deliveries go back to `pending` in batches, and the worker drains them under the same limits. Past attempts are kept.

## 4. How each requirement is met

| Riya needs to… | What does it |
|---|---|
| Trust nothing goes missing | Save before replying 200, intake separate from her app, 503 when we can't save |
| Recover from outages without doing anything | Retries with backoff + circuit breaker + automatic draining of the backlog |
| Know when something needs her | Dead deliveries → "needs you" list + one alert per incident |
| See exactly what happened | `attempts` table → a timeline with status code, timing and response for every try |
| Get missed events back | Replay of one event, a filter or a whole incident, at a controlled rate |
| Send to several apps independently | One delivery row per app + per-app in-flight limit + timeouts |
| Try it without a server | `/sandbox/:id` receiver with live modes + signed sample events + a "send 100 in 10 seconds" button |
| **The extra thing: which customers were affected** | Customer details pulled out at intake → "3 customers paid but their order never reached orders-app" |

## 5. Failure questions (for `ARCHITECTURE.md`)
- **Worker crashes in the middle of a delivery:** the lease runs out, the delivery is picked up again and resent. Nothing is lost, but a duplicate is possible.
- **Duplicates:** delivery is at least once. The receiving app stores `X-Event-Id` and skips ones it has seen; ship a 5-line code sample.
- **A slow app:** its own in-flight limit, a 10-second timeout and the circuit breaker mean it never holds up the others.
- **100× the traffic:** Postgres connections give out first (fix: Neon's connection pooler), then the `attempts` table grows too large (fix: partitioning and an age limit, bodies moved to object storage), then polling becomes the bottleneck (fix: SQS or Redis Streams for the work queue, Postgres kept as the record).

## 6. Stack (free tiers; check current limits)
- **Next.js + TypeScript on Vercel:** dashboard and intake.
- **Neon Postgres:** pooled connections.
- **Node worker on Railway or Fly.io:** always on. Vercel's free cron isn't frequent enough.
- **Resend:** alert emails.
- **Tests:** duplicate sender event, never 200 when the save failed, expired lease picked up again, backoff schedule ending in `dead`, slow app isolated, replay keeping history.

---

Shall I write this into `ARCHITECTURE.md` and set up the project in your `assignement` folder?

## Me, 2026-12-24 16:52 UTC

so intake is just a service which holds stores events in a db and later worker pick up these events, and result is pushed to riya's app right?

## AI, 2026-12-24 16:52 UTC

Yes, that's right. Three small corrections make it precise.

**1. The intake saves the event and a to-do list.** For each event, it also creates one **delivery** row per app that should get it, meaning "orders-app still needs this one." Then it replies `200` to Stripe straight away. Stripe is done and never waits for Riya's app.

**2. The worker picks up deliveries, not events.** If one event goes to two apps, there are two separate deliveries. One can succeed while the other keeps retrying, and neither waits for the other.

**3. The worker pushes the *original event*, not a "result."** It sends Riya's app the same payload Stripe sent us, plus our headers (`X-Event-Id`, signature). The *result* goes the other way: Riya's app replies (200, 500, a timeout), and the worker **writes that reply into the `attempts` table**. That's what the dashboard timeline shows.

One event, start to finish:

```
02:12:03  Stripe → /in/stripe     payment_intent.succeeded (Priya, ₹2,400)
          intake: saved event #881 + delivery A (orders-app) + delivery B (analytics-app)
          intake → Stripe: 200 OK                        ← Stripe is finished here

02:12:04  worker: A → orders-app     ✗ connection refused   (app is down)
02:12:04  worker: B → analytics-app  ✓ 200 in 120ms          (B done, unaffected by A)

02:12:14  worker: A retry #2  ✗
02:13:14  worker: A retry #3  ✗   → 5 failures in a row → orders-app marked "down", incident opens
          ... events keep arriving and waiting; worker only sends one probe every 30s ...

02:30:40  probe ✓ → orders-app healthy → incident closes
          worker drains the backlog oldest first → A ✓ 200

Dashboard: "orders-app was down 02:12–02:30 · 47 held · 47 delivered automatically · nothing needs you"
```

So, in one line: **the intake catches the event and remembers who needs it; the worker keeps trying until each app has it, and writes down everything that happened.** Postgres sits between them, so either can crash or restart without losing anything.

## Me, 2026-12-24 16:54 UTC

what is the function of worker?

## AI, 2026-12-24 16:54 UTC

The worker is the part that **gets each event into Riya's apps, however long that takes**. The intake only catches events; the worker does everything slow, risky and repetitive.

## Its six jobs

**1. Pick up work.** Every 1–2 seconds it asks Postgres: "which deliveries are due now?" It locks a batch with a **lease** ("I own these for 60 seconds"). If the worker crashes, the lease runs out and the work is picked up again, so nothing gets stuck.

**2. Deliver.** For each delivery, it POSTs the original event to the app's URL with our headers (event ID, attempt number, signature) and a **10-second timeout**. A hanging app can't hold the worker forever.

**3. Record what happened.** Every attempt becomes a row: when it ran, how long it took, the status code, the error type and the first part of the response body. That's where the dashboard timeline comes from.

**4. Decide what's next.**
- 2xx → `succeeded`, done.
- Failure → schedule the next try further out (10s, 1m, 5m, 30m … 24h).
- Out of retries → `dead`, which puts it on the "needs you" list.

**5. Protect the apps from each other and from overload.**
- **Per-app limit:** at most, say, 5 requests in flight to each app. A slow app fills only its own slots.
- **Circuit breaker:** after 5 failures in a row it marks the app `down`, stops sending, and sends one test request every 30 seconds instead.
- **Controlled draining:** when the app comes back, it sends the backlog oldest first at a steady rate, so the app isn't flattened by 500 requests at once.

**6. Manage incidents and alerts.** It opens an incident when an app goes down and closes it on recovery, with counts (held, delivered automatically, still needing her). It sends **one** email per incident, not one per failed event.

## Why it's separate from the intake
- **Speed:** the intake must reply to Stripe in milliseconds. Calling Riya's app inside the intake would make Stripe wait on her app, which is the original problem.
- **Always running:** retries happen minutes or hours later, so something has to keep running and checking the clock. A serverless function that runs only when a request comes in can't do that, which is why the worker lives on Railway or Fly and not Vercel.
- **Failures stay separate:** if the worker crashes, the intake still accepts and saves events. When the worker restarts, it picks up where it left off, because all the state is in Postgres.

In short, the intake **promises** delivery and the worker **keeps the promise**.

## Me, 2026-12-24 16:55 UTC

why can't riya's app directly talk to the store?

## AI, 2026-12-24 16:55 UTC

It could. That's called a **pull** model: Riya's app asks for new events whenever it's ready, instead of us **pushing** them. It's a legitimate design; Kafka, SQS and Stripe's own events API all work that way. But direct database access is the wrong form of it, and push is the better default here.

## Why not let her app read the database directly
1. **Security:** her app would need credentials to our database, and from there it could read or change every customer's data, not just hers.
2. **Coupling:** her code would depend on our table layout. Rename a column and her app breaks.
3. **Load:** every app polling Postgres every second turns our database into everyone's busiest dependency, and the delivery path itself competes with that traffic.

If we offered pull, it would go through an API instead: `GET /events?after=<cursor>`, never raw SQL.

## Why push is the better default for Riya
1. **She changes nothing.** Her app already has webhook handlers for Stripe, Shopify and GitHub. With push, she just points those three senders at our URL instead of hers. With pull, she writes and runs a new polling loop.
2. **Each app would have to track its own place.** With pull, each app must remember "the last event I processed was #881" and store that safely. Lose that bookmark and you either skip events or process them twice. That's exactly the bookkeeping she's trying to hand off.
3. **We'd lose visibility.** With push we see every attempt and response, so we can say "orders-app was down 02:12–02:30." With pull, a silent app might be dead or might simply have nothing to do, and we can't tell which.
4. **Speed:** push delivers within a second. Pull is only as fast as the app's polling interval.

## Where pull is better
- The app has **no public URL** (behind a firewall, or a local script).
- It wants to **process at its own pace**, with no need for our rate limiting.
- Catching up after a long outage is simple: "give me everything since #881."

## My recommendation
**Build push for the assignment**, since it fits her situation and every requirement in the brief. List a **pull API** (`GET /events?after=cursor`) in `PRODUCT.md` under "what I'd build next," with this reasoning. Reviewers grade "defend what you cut," and this is a good example of a decision with real trade-offs on both sides.

## Me, 2026-12-24 16:56 UTC

so in the end what will be building?

## AI, 2026-12-24 16:57 UTC

In the end you're building **a small, reliable inbox for webhooks that sits in front of Riya's apps**. It catches every event, delivers it until it gets through, and tells her plainly what happened and to whom.

## What you're building

**1. The service**
- **Intake** (Vercel): Stripe, Shopify and GitHub point here instead of at her app. It checks the signature, saves the event and replies 200.
- **Store** (Neon Postgres): events, deliveries, attempts and incidents.
- **Worker** (Railway or Fly): delivers, retries with backoff, isolates slow apps, opens and closes incidents and sends alerts.

**2. The dashboard (5 screens)**
1. **Home / incidents:** "orders-app was down 02:12–02:30 · 47 held · 45 delivered automatically · **2 need you**." When everything is fine, it says so in one line.
2. **Customer impact** (the extra thing): "3 customers paid but their order never reached orders-app," with name, amount and a Replay button.
3. **Events:** search and filter, then open an event to see its full timeline: every attempt, status code, timing and response, with long payloads handled properly.
4. **Apps:** health of each destination, its URL, pause and resume, and its current backlog.
5. **Sandbox:** make the test receiver succeed, fail, be slow, be flaky or be down; send signed sample events; send 100 events in 10 seconds.

**3. The documents**
`README.md`, `PRODUCT.md` (problem, research, the extra feature, what you cut, what's next), `ARCHITECTURE.md` (diagram, data model, failure questions) and the `/ai` folder (sessions plus `PROMPTS.md`).

## What you're not building (and why)
Login beyond one demo account, teams and billing (the brief allows skipping them), editing events before sending, per-app retry settings, guaranteed ordering, a pull API, and catching events a sender gave up on. Each one gets a sentence in `PRODUCT.md`.

## Plan (about 10–12 hours over 5 days)
| Day | Work | Hours |
|---|---|---|
| 1 | Project setup, database schema, intake, worker loop with retries. **It works end to end, without a UI.** | 3 |
| 2 | Sandbox receiver, circuit breaker, incidents, replay, the main tests | 3 |
| 3 | Dashboard: incidents home, event timeline, apps, sandbox controls | 3 |
| 4 | Customer impact, design pass (type, colour, empty and error states, phone), alert email | 2 |
| 5 | Deploy, run the brief's tests yourself, write the docs, record the demo video | 1–2 |

The rule from the brief: **a small product that works end to end beats a large one that half works.** If time runs short, cut screens before cutting any reliability guarantee.

It needs a name too. Something plain like **Holdfast** or **Catchment**, or your own idea.

Shall I start on Day 1: set up the project in `assignement`, write the schema, and get one event from intake through the worker to the sandbox?

## Me, 2026-12-24 16:58 UTC

anwer in this cateogry, what i will be doing in frotnend part, backend part, infra part, etc

## AI, 2026-12-24 16:58 UTC

Here's the same plan, split by area.

## Frontend (Next.js dashboard)
**Screens**
1. **Incidents (home):** the story of the last outage ("down 02:12–02:30 · 47 held · 45 delivered automatically · 2 need you"), and a calm one-line "all good" state.
2. **Customer impact:** a list of affected customers (name, amount, what's stuck), with Replay on each and Replay all.
3. **Events:** a filterable list (source, type, status, time). Opening an event shows the payload and an **attempt timeline** (status code, timing, response body).
4. **Apps:** health of each destination, its URL, the backlog count, and pause and resume.
5. **Sandbox:** the receiver's mode (ok, fail, slow, flaky, down), "send sample event," and "send 100 in 10 seconds."

**Craft work (25% of the grade)**
- A deliberate look: your own type, colour and spacing, not an untouched component library.
- Empty, loading and error states in plain words.
- Messy data: very long payloads, hundreds of events, no events at all.
- Works on a phone and with only a keyboard.
- Live updates (polling every few seconds) so a replay is visible as it happens.

## Backend
**Intake API** (`POST /in/:sourceToken`)
- Verify Stripe, Shopify and GitHub signatures.
- Pull out customer, order and amount.
- One transaction: the event (ignoring sender repeats) plus one delivery per subscribed app.
- Reply 200 only after commit, 503 if the save fails.

**Worker** (a separate Node process)
- Claim due deliveries (`SKIP LOCKED` with a lease).
- Send signed requests with a timeout and record every attempt.
- Backoff schedule, then `dead`.
- Per-app in-flight limit, circuit breaker, controlled draining of the backlog.
- Open and close incidents, and send one alert email per incident.

**Dashboard API** (Next.js route handlers)
- Read incidents, events, deliveries and attempts, and the customer impact view.
- Replay (one event, a filter or a whole incident), pause and resume an app.
- Sandbox: the receiver endpoint `/sandbox/:id`, sample-event generator, burst sender.

**Data:** tables for sources, destinations, subscriptions, events, deliveries, attempts and incidents, with schema migrations and seeded made-up data.

**Tests:** sender repeat ignored, never 200 when the save failed, expired lease picked up again, backoff ends in `dead`, slow app isolated, replay keeps history.

## Infra
| Piece | Where | Notes |
|---|---|---|
| Dashboard + intake | **Vercel** | Serverless is fine; intake requests are short |
| Database | **Neon Postgres** | Use the pooled connection; the free tier sleeps when idle |
| Worker | **Railway or Fly.io** | Must be always on; check free-tier limits |
| Alert email | **Resend** | Free tier |
| Code | **GitHub** | Real commit history; deploy from `main` |

Also:
- Environment variables (database URL, signing keys, Resend key) recorded in the README.
- A `/health` check for the worker, and the demo login.
- Keep everything running for 14 days after you submit.

## Docs and submission
- `README.md`: setup, environment variables, known problems, assumptions.
- `PRODUCT.md`: the problem, research on existing tools, the extra feature, cuts, what's next.
- `ARCHITECTURE.md`: diagram, data model, crash, duplicate and slow-app answers, 100× traffic.
- `/ai`: raw sessions (secrets removed), `PROMPTS.md`, and the Paxel report or a note saying you skipped it.
- A demo video of 5 minutes at most: send an event, make the app fail, recover, and explain one decision.

## Rough time split (about 11 hours)
Backend 4h · Frontend 4h · Infra 1h · Docs and video 2h. Build the backend first so that, at every point after day 1, you have something that works end to end.
