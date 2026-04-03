# 🐝 Buzz Bot

Peer-to-peer Slack recognition. Send a buzz by mentioning a teammate with 🐝 in any channel — or react 🐝 to their message.

---

## How it works

### Triggering a Buzz

**Via message text**
```
🐝 @Maya great catch on that bug, saved the launch! #ownership
```
The bot detects 🐝 in the message, extracts @mentions, and creates a BuzzEvent for each real user tagged (up to 3).

**Via reaction**
Add a 🐝 reaction to any message that contains @mentions. The bot awards a buzz from you (the reactor) to each tagged user in that message (up to 3).

### Rules enforced
| Rule | Behaviour |
|---|---|
| No 🐝 in message | Ignored |
| No @mentions | Ignored |
| Bot / app / deleted user mentioned | Skipped silently |
| More than 3 real user mentions | First 3 kept, rest ignored |
| Duplicate event | Silently deduplicated via `dedupe_key` |

---

## Project structure

```
buzz-bot/
├── src/
│   ├── app.js                   # Bolt app entry point
│   ├── db/
│   │   └── index.js             # SQLite connection + migration
│   ├── handlers/
│   │   ├── messageHandler.js    # Path A: 🐝 in message text
│   │   └── reactionHandler.js   # Path B: 🐝 reaction added
│   ├── leaderboard/
│   │   └── scheduler.js         # Weekly cron + Slack poster
│   └── utils/
│       ├── userUtils.js         # Real-user filtering, mention extraction
│       └── buzzUtils.js         # BuzzEvent creation, dedupe keys
├── tests/
│   └── utils.test.js
├── data/                        # SQLite DB file lives here (gitignored)
├── .env.example
└── package.json
```

---

## Setup

### 1. Create the Slack app

1. Go to [api.slack.com/apps](https://api.slack.com/apps) → **Create New App** → From scratch
2. Under **OAuth & Permissions**, add Bot Token Scopes:
   - `channels:history` — read messages
   - `reactions:read` — receive reaction events
   - `users:read` — look up user profiles
   - `chat:write` — post leaderboard
3. Under **Event Subscriptions**, enable and subscribe to:
   - `message.channels`
   - `reaction_added`
4. Enable **Socket Mode** (recommended) and generate an App-Level Token with `connections:write`
5. Install the app to your workspace

### 2. Configure environment

```bash
cp .env.example .env
# Fill in SLACK_BOT_TOKEN, SLACK_SIGNING_SECRET, SLACK_APP_TOKEN
# Set LEADERBOARD_CHANNEL_ID to the channel ID of #buzz-leaderboard
```

### 3. Run

```bash
mkdir -p data
npm install
npm start
```

### 4. Invite the bot

In Slack, invite `@BuzzBot` to any channels you want it to monitor, and to `#buzz-leaderboard`.

---

## Data model

**`buzz_events`** — one row per awarded Buzz

| Column | Type | Notes |
|---|---|---|
| `id` | INTEGER | Auto PK |
| `source_type` | TEXT | `message_text` or `reaction` |
| `giver_user_id` | TEXT | Slack user ID of sender/reactor |
| `receiver_user_id` | TEXT | Slack user ID of recipient |
| `channel_id` | TEXT | |
| `message_ts` | TEXT | Slack message timestamp |
| `event_ts` | TEXT | When the event occurred |
| `raw_text_snapshot` | TEXT | First 500 chars of message (optional) |
| `dedupe_key` | TEXT | UNIQUE — prevents double-counting |
| `created_at` | TEXT | ISO 8601, UTC |

### Dedupe keys
- **Message text:** `message:{channel_id}:{message_ts}:receiver:{receiver_user_id}`
- **Reaction:** `reaction:{channel_id}:{message_ts}:giver:{giver_user_id}:receiver:{receiver_user_id}`

---

## Leaderboard

Posts automatically every **Monday at 09:00 UTC** to `LEADERBOARD_CHANNEL_ID`.

To post manually (e.g. for testing):
```js
const { postWeeklyLeaderboard } = require('./src/leaderboard/scheduler');
await postWeeklyLeaderboard(app.client, console);
```

---

## Replacing SQLite

The `db` module in `src/db/index.js` exposes a simple `db.run / db.all / db.get` interface. To swap in Postgres or Supabase, replace that module — nothing else needs to change.
