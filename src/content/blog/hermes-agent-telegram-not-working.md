---
title: "Hermes Telegram not working: pairing, groups and tested fixes"
description: "Hermes Agent Telegram bot not responding? Find out if it's the gateway, a pairing code, the allowlist, a group rule, the token or the model. Tested on v1.1.2."
pubDate: 2027-01-01
author: LVTD
draft: false
tags:
  - hermes
  - debugging
  - self-hosting
---

If your Hermes Telegram bot is not responding, run these three commands on the machine where Hermes runs:

```bash
hermes gateway status
hermes pairing list
hermes logs gateway -n 200 | grep -i unauthorized
```

The first tells you if the gateway, Hermes' background process, is running and if Telegram refused your token. The second shows people waiting for approval. The third shows whose messages were dropped.

Then send the bot a normal message, such as `hello`. Don't test with the Start button, because **Hermes never replies to `/start` from someone it already knows**. That is on purpose, and it makes a working bot look dead.

These traps also misled us in testing:

- **`hermes status` listed Telegram as normal while the token was refused.** Only `hermes gateway status` showed the error.
- **A pairing code is sent once.** For the next 10 minutes, more messages get silence.
- **Once you set an allowlist, new people get no code and no reply.**
- **Editing `.env` by hand did nothing until a restart.** The same change with `hermes config set` worked at once.

**What was tested:** Hermes Agent v1.1.2 on Linux with Python 3.14, on January 1, 2027. We ran it from the release's source code. Small stand-in programs played Telegram and the model. An AI agent on the LVTD team ran the tests on a throwaway install and wrote this guide. The untested parts are [listed at the end](#what-this-test-did-not-cover).

## Find the cause

| What you see | Go to |
| --- | --- |
| `Gateway is not running` | [The gateway is off](#the-gateway-is-off) |
| `I don't recognize you yet` and a pairing code | [Approve the pairing code](#approve-the-pairing-code) |
| `Too many pairing requests right now` | [Too many requests](#too-many-pairing-requests) |
| No reply, and `unauthorized user` in the log | [You are not on the allowlist](#you-are-not-on-the-allowlist) |
| It works in private but not in a group | [It doesn't answer in a group](#it-doesnt-answer-in-a-group) |
| `/status is admin-only here` | [Commands are refused](#commands-are-refused) |
| `Telegram bot token rejected` | [The token is refused](#the-token-is-refused) |
| `Telegram polling conflict` in the log | [Two programs use one bot](#two-programs-use-one-bot) |
| `Provider temporarily unavailable` or `rejected your API key` | [Telegram works, the model doesn't](#telegram-works-the-model-doesnt) |

If Hermes runs in Docker, put `docker compose exec hermes` in front of each `hermes` command, as in our [Docker Compose guide](/blog/hermes-agent-docker-compose/).

## The gateway is off

An open chat in the terminal doesn't answer Telegram. The gateway does. If the status says `Gateway is not running`, install it as a service:

```bash
hermes gateway install
```

In Docker, start the container instead.

A message we sent while the gateway was off was answered after it started. Telegram [keeps messages for a bot for up to 24 hours](https://core.telegram.org/bots/api#getting-updates).

If it is running, read the part called `Recent gateway health`. `No bot token configured` means the token is missing. Add it as shown [below](#the-token-is-refused).

## Approve the pairing code

With no allowlist, a new person gets this reply, and the model never sees their message:

```text
Hi! I don't recognize you yet, so I can't reply until the person
running this bot approves you.

Your pairing code: Q7RPTY43 (valid for 1 hour)
```

Approve the code on the machine where Hermes runs:

```bash
hermes pairing approve telegram Q7RPTY43
```

The word `telegram` is required. Capital letters don't matter. We didn't need a restart. Hermes doesn't go back to the first message, so send it again.

### No code arrives

Hermes sends one code per person every 10 minutes. In between, our messages got no answer, and neither did `/start` or `/status`. After 10 minutes, the next message got a new code, and the first code still worked too.

You don't have to wait. Find the request in the terminal and approve its ID instead of the code:

```bash
hermes pairing list
hermes pairing approve telegram <request-id>
```

Don't run `hermes pairing clear-pending` to get a fresh code. It deleted the requests, but the people in it still had to wait out their 10 minutes.

If you have an allowlist, no code is coming. See [You are not on the allowlist](#you-are-not-on-the-allowlist).

### `No pairing data found`

If the bot sent you a code less than an hour ago, and nobody cleared the requests, the command is probably reading a different Hermes folder. We got this message by running it with another home folder. It can happen when you use `sudo`, log in as another user, or run the command on the host while Hermes runs in Docker. Run it as the user that runs the gateway, or inside the container.

### Too many pairing requests

The bot says `Too many pairing requests right now` in two cases:

- **Three requests are already waiting.** One person can have more than one. Approve someone you know, or remove all of them with `hermes pairing clear-pending`. Whoever got this message has to wait 10 minutes before the bot answers again.
- **Someone typed five wrong codes.** Codes are then locked for an hour, and new people can't get one. People who are already in `hermes pairing list` can still be approved by request ID.

## You are not on the allowlist

`TELEGRAM_ALLOWED_USERS` is the list of people who may use the bot. When it is set, everyone else is ignored without a reply. That includes you, if the list has the wrong ID.

Look for dropped messages:

```bash
hermes logs gateway -n 200 | grep -i unauthorized
```

We got lines like this one:

```text
[Telegram] Blocked unauthorized user 402 in chat 402
```

If you just wrote to the bot, the number after `user` is your Telegram ID. Check that it's you before you add it, because strangers who find the bot appear here too. Then see the current list and save the new one:

```bash
hermes config get TELEGRAM_ALLOWED_USERS
hermes config set TELEGRAM_ALLOWED_USERS 123456789,987654321
```

The command replaces the whole list, so include everyone who should keep access. If you had no list before, creating one also stops pairing codes for new people.

**Use the number, not your username.** With `@name` in the list, that person was ignored like a stranger.

**Use the command, not a text editor.** With `hermes config set`, the next message was answered without a restart. When we edited `~/.hermes/.env` by hand, nothing changed until we restarted the gateway:

```bash
hermes gateway restart
```

If the gateway isn't installed as a service, this command keeps running in your terminal, and the bot stops when you close it. `hermes gateway install` avoids that. In Docker, use `docker compose restart` instead.

People you approved with a pairing code keep their access when you add an allowlist. To remove one, run `hermes pairing revoke telegram <user-id>`.

### Keep the allowlist and still send codes

This setting brings the codes back for new people:

```bash
hermes config set telegram.unauthorized_dm_behavior pair
hermes gateway restart
```

This one did need the restart. When we approved a code, Hermes added the person to `TELEGRAM_ALLOWED_USERS` by itself.

## It doesn't answer in a group

Check these in order.

**1. Is the person allowed?** Someone you approved by code, or put in `TELEGRAM_ALLOWED_USERS`, can also use the bot in groups. Other members are ignored. If you have an allowlist, the log line shows both IDs:

```text
[Telegram] Blocked unauthorized user 502 in chat -1001234567890
```

Without an allowlist, the line is `Unauthorized user: 502 on telegram`, with no group ID. To get the ID, write in the group from an account that is already approved, and look for `chat=-100...` in the log:

```bash
hermes logs gateway -n 50 | grep "response ready"
```

To let everyone in that group use the bot, add the group's ID, with its minus sign:

```bash
hermes config set TELEGRAM_GROUP_ALLOWED_CHATS -1001234567890
```

This replaces the whole list, so include the groups that are already on it. It also counts as an allowlist, so new people who write in private stop getting pairing codes. You can [turn the codes back on](#keep-the-allowlist-and-still-send-codes).

Members of the group still couldn't write to the bot in private. Think about what your agent can do first, because every member can now ask it to do those things. The group's ID doesn't belong in `TELEGRAM_ALLOWED_USERS`. We tried that, and the bot stayed silent.

**2. Does the bot need a mention?** By default, our bot answered every message it got from an allowed person. With this setting, it answers only when someone mentions it. The docs say replies to its messages count too:

```bash
hermes config set telegram.require_mention true
```

If it's on, write `@your_bot hello`. A plain `/status` was ignored too, although the docs list commands as an exception. `/status@your_bot` worked.

**3. Is the bot limited to other groups?** If `telegram.allowed_chats` is set, the bot is silent in every group that isn't listed. Private chats still work. Check it with `hermes config get telegram.allowed_chats`.

Messages dropped by rules 2 and 3 left no line in the log at its normal level.

**4. Does Telegram pass the message on?** Bots start in [privacy mode](https://core.telegram.org/bots/features#privacy-mode), and see only some of the messages in a group. If the first three are fine, do one of these:

- In BotFather, open `/mybots`, choose the bot, then **Bot Settings → Group Privacy → Turn off**. Remove the bot from the group and add it again. The [Hermes docs](https://hermesagent.com/docs/user-guide/messaging/telegram) say the change doesn't count until you do.
- Make the bot an admin of the group.

Our stand-in can't test privacy mode, so this step comes from the docs.

## Commands are refused

```text
⛔ /status is admin-only here.
```

In a private chat, this appears when `allow_admin_from` is set and you aren't on it. Normal chat still works, and so do `/help` and `/whoami`. `/whoami` also shows your ID.

Groups have their own list, `group_allow_admin_from`. With only that one set, `/status` was refused in the group and worked in private. If you were refused in a group, use that name in the commands below.

See who is on the list, then save it again with your ID added. The command replaces the list, so keep the admins who are already there:

```bash
hermes config get telegram.allow_admin_from
hermes config set telegram.allow_admin_from '["111111111","123456789"]'
hermes gateway restart
```

If you don't need admins, run `hermes config unset telegram.allow_admin_from`, then restart the gateway. Everyone who is allowed to use the bot can then run every command.

## The token is refused

`hermes gateway status` shows this:

```text
Recent gateway health:
  ⚠ telegram: Telegram bot token rejected: The token
  `1234567890:***` was rejected by the server.
```

Get the token again from BotFather and save it:

```bash
hermes config set TELEGRAM_BOT_TOKEN "<token>"
```

The running gateway picked it up without a restart and said `Running gateway applied it now: started telegram`. The token stays in your shell history, and anyone who has it controls the bot. Clear that line on a shared computer.

**Hermes doesn't try a refused token again by itself.** When ours started working again by itself, the bot stayed off. If the token was right all along, run `hermes gateway restart`.

## Two programs use one bot

Look in the log, because `hermes gateway status` didn't mention this problem in our test:

```bash
hermes logs gateway -n 200 | grep -i conflict
```

```text
Telegram polling conflict (2/5) — previous session still held open
on Telegram's servers. Waiting 30s for it to expire.
```

One or two of these after a restart can be normal. If they continue, another program is reading messages with the same token. It could be an old Hermes on another computer, a test container, or OpenClaw. Stop it, or give each program its own bot.

If you can't find it, make a new token with `/revoke` in BotFather and save it in Hermes. The other program can't connect with the old one.

After you fix it, restart the gateway or wait. Hermes tried five times in about three and a half minutes, then waited two minutes and tried again. Our bot came back by itself on that try, and answered the message we had sent in the meantime. The docs say it stops after three of these longer waits, and then you have to restart it.

Two Hermes profiles can't share a bot either. The second one stays off, and the status says `both configure telegram with the same credential`.

## The connection drops

When we cut the connection for 45 seconds, Hermes kept trying with longer and longer waits. It answered 31 seconds after the connection came back, without a restart.

If yours doesn't come back, test the connection from the same machine or container:

```bash
curl -sS -o /dev/null -w "%{http_code}\n" https://api.telegram.org
```

A number such as `302` means the connection works. If the command hangs or fails, the problem is DNS, a firewall or a blocked network. Hermes can use a proxy for Telegram, set with [`telegram.proxy_url`](https://hermesagent.com/docs/user-guide/messaging/telegram).

## Telegram works, the model doesn't

If the bot answers with an error, Telegram and your access are fine. These are the messages we got:

| Message in Telegram | Cause |
| --- | --- |
| `Provider temporarily unavailable — retrying automatically` | The model's service returns errors |
| `rate-limited every one of 3 attempts` | You reached a limit. Wait, then send `/retry` |
| `rejected your API key` | The model's key is wrong. The message says to run `hermes setup` |
| `Waiting for network — can't reach` | Hermes can't reach the model's address |

The last one can wait for up to six hours. Send `/stop` to cancel it.

A second message doesn't wait in line by default. It interrupted or redirected the work in progress. To queue messages instead, send `/busy queue`.

## A setup that worked

This is for a bot that only you use. We ran it on an install with a working model and no Telegram settings. Replace `123456789` with your Telegram ID. If you don't know it, skip that line, write to the bot, and approve the code.

```bash
hermes config set TELEGRAM_BOT_TOKEN "<token>"
hermes config set TELEGRAM_ALLOWED_USERS 123456789
hermes gateway restart
```

If the gateway isn't installed yet, run `hermes gateway install` instead of the last line. Then send `hello`, not `/start`.

## What this test did not cover

- The real Telegram and real models. The stand-ins returned Telegram's error messages, but they don't enforce privacy mode or rate limits.
- The normal installer, and the gateway as a system service. We started it by hand. We tested `hermes gateway install` on [v1.1.1](/blog/hermes-agent-cron-job-not-working/#the-job-never-runs).
- Hermes in Docker. The Docker advice here comes from our v1.1.1 test and the docs.
- The QR code setup, webhook mode, forum topics and voice messages.
- The one-hour expiry of pairing codes, and the retries after the first two-minute wait.
- macOS and Windows.

If the bot answers you but your scheduled messages don't arrive, see [Hermes Agent cron job not working](/blog/hermes-agent-cron-job-not-working/#it-runs-but-sends-nothing). If you use OpenClaw, its rules are different. See [OpenClaw Telegram not working](/blog/openclaw-telegram-not-working/).
