# Mint

Mint saves every webhook before it does anything else, then delivers it to your apps and retries until they answer.
When an app is down, it alerts you, and afterwards shows which customers and orders were affected.

**Live:** https://mint-web.anuragsingh2313.workers.dev (press "Try the demo", no account needed)

**Demo video:** https://youtu.be/F5oxEqkHyo8 (1:45, with captions)

## Run it locally

You need [Bun](https://bun.sh) 1.4.4 and Node 22.12 or newer. You don't need a Cloudflare account.

```bash
git clone https://github.com/Anurag-S1ngh/mint.git
cd mint
bun install
```

Make the settings file. These values are made up, which is fine locally:

```bash
cat > packages/infra/.env <<EOF
INTAKE_KEY=$(openssl rand -hex 24)
SETUP_KEY=$(openssl rand -hex 24)
STRIPE_WEBHOOK_SECRET=whsec_$(openssl rand -hex 24)
ALERT_WEBHOOK_URL=http://localhost:9999/
EOF
```

Start it:

```bash
bun run dev
```

Open http://localhost:3001 and press "Try the demo". Ports 3001 to 3004 must be free. The database is local too.

## Settings

All of them go in `packages/infra/.env`, which git ignores. The first four are required.

| Name                    | What it is for                                                                                                                       |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `INTAKE_KEY`            | Secret part of the owner's webhook address: `/in/<INTAKE_KEY>/stripe`. Any long random text. Demos get their own.                    |
| `SETUP_KEY`             | Lets the owner's scripts change the Stripe secret, delete held events and send events again. Any long random text.                   |
| `STRIPE_WEBHOOK_SECRET` | Checks that the owner's events really come from Stripe. Starts with `whsec_`. Used until it is changed in Mint.                      |
| `ALERT_WEBHOOK_URL`     | Slack or Discord webhook for the owner's alerts. Locally, use a `http://localhost` address so nothing is posted. Demos never use it. |
| `ALCHEMY_STAGE`         | Optional. Which copy to deploy, the same as `--stage`.                                                                               |
| `ALCHEMY_PASSWORD`      | Not used by the Alchemy version we have. Leave it empty.                                                                             |

The deploy gives the Workers the rest by itself: `DB`, `DELIVERY`, `INTAKE`, `INTAKE_URL` and `TEST_APP_URL`.

## Tests

```bash
bun run test
bun run check-types
bunx biome check .
```

The tests need no settings and no network. The error text they print is on purpose: they crash Mint at every step and check that nothing is lost.

With `bun run dev` running, this acts as two visitors, with 100 events and an outage:

```bash
bun scripts/check-sandboxes.ts http://localhost:3001
```

## Deploy

Mint runs on Cloudflare's free plan. Connect your account once:

```bash
cd packages/infra
bunx alchemy profile edit --profile default --add Cloudflare
```

Put real values in `packages/infra/.env`. Look at the plan first, then deploy:

```bash
bunx alchemy plan --stage production
bunx alchemy deploy --stage production
```

- Always give `--stage production`. Without it, Alchemy sees a new, separate copy.
- Don't lose `packages/infra/.alchemy`. It remembers what was deployed and is not in git. With it, the plan shows only what changed. Without it, the plan wants to create everything again.
- Never use `--adopt`. On a first deploy, check that the account has no `mint-db`, `mint-web`, `mint-intake`, `mint-delivery` or `mint-test-app` yet: Alchemy reuses or overwrites things with the same name.

## Known problems

- **An event can arrive twice, or out of order.** Apps must ignore event IDs they already handled.
- **Free plan limits.** The account can write 100,000 database rows a day, about 5,000 events for two apps. A demo gets 500 events a day.
- **The site sometimes goes over the free 10 ms of CPU,** mostly on "Try the demo" and "Send". Cloudflare has not stopped a request so far.
- **No alert goes out if Cloudflare itself is down.** Alerts can also be about a minute late.
- **No login.** Clearing cookies without a private link loses the sandbox, and anyone with the link can change everything in it.
- **Secrets are not encrypted by Mint** in the database.
- **Only Stripe signatures are checked.** Other senders are not built.
- **An app can't be edited.** Remove it and add it again.
- **Over 1,000 waiting events for one app is not tested.** The largest live burst was 500.
- **Not tried:** a real iPhone, or a real Slack address entered in Setup.

Details, measurements and decisions are in [NOTES.md](NOTES.md).
