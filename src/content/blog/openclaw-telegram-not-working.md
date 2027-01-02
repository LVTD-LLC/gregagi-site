---
title: "OpenClaw Telegram not working: pairing, groups and fixes"
description: "OpenClaw Telegram bot not responding? Find out if it's a pairing code, the allowlist, a group rule, the token or the model. Tested on OpenClaw 2026.12.24."
pubDate: 2026-12-30
author: LVTD
draft: false
tags:
  - openclaw
  - debugging
  - self-hosting
---

If your OpenClaw Telegram bot is not responding, run these two commands on the machine where OpenClaw runs:

```bash
openclaw channels status --probe
openclaw pairing list telegram
```

The first tells you if OpenClaw can reach Telegram. The second shows people waiting for approval. If you are on that list, approve yourself with the code next to your ID:

```bash
openclaw pairing approve telegram <CODE>
```

If that didn't fix it, these are the traps we hit in testing:

- **The pairing code is sent only once.** Write to the bot again and you get silence, not a second code. The code is still in `openclaw pairing list telegram`.
- **`works` in the status doesn't mean the bot will answer you.** We saw it while the bot was ignoring every private message.
- **Pairing doesn't cover groups.** A person who was approved in a private chat got no answer in a group.
- **Naming one owner takes the commands away from everyone else.** They can still chat, but `/status` gets no reply at all.

**What was tested:** OpenClaw 2026.12.24 on Linux with Node 24, on December 30, 2026. Small stand-in programs played Telegram and the model. An AI agent on the LVTD team ran the tests on throwaway installs and wrote this guide. The untested parts are [listed at the end](#what-this-test-did-not-cover).

## Find the cause

| What you see | Go to |
| --- | --- |
| `You need approval to continue` and a pairing code | [Approve the pairing code](#approve-the-pairing-code) |
| `access not configured` (older versions) | [Approve the pairing code](#approve-the-pairing-code) |
| `This bot is not taking new access requests` | [The waiting list is full](#the-waiting-list-is-full) |
| No reply in a private chat | [The bot is silent in a private chat](#the-bot-is-silent-in-a-private-chat) |
| No reply in a group | [It doesn't answer in a group](#it-doesnt-answer-in-a-group) |
| `You are not authorized to use this command` | [Commands are refused](#commands-are-refused) |
| `401`, `404` or `Unauthorized` | [The token is refused](#the-token-is-refused) |
| `getUpdates conflict` | [Two programs use one bot](#two-programs-use-one-bot) |
| `Model busy, retrying…` or `rejected your API key` | [Telegram works, the model doesn't](#telegram-works-the-model-doesnt) |
| `not configured` or `no configured chat channels` | [The channel is off](#the-channel-is-off) |

## Approve the pairing code

By default, a new person gets this reply, and OpenClaw doesn't process their message:

```text
OpenClaw: You need approval to continue.
Share this pairing code privately with the bot owner.

Your Telegram user id: 123456789
Pairing code: 4B5T8HVV
```

Older versions start with `OpenClaw: access not configured.` We found that text in the code of 2026.6.6. It means the same thing.

Approve the code on the machine where OpenClaw runs:

```bash
openclaw pairing approve telegram 4B5T8HVV
```

The word `telegram` is required. Without it, the command only prints how to use it. Capital letters don't matter. We didn't need to restart the Gateway, and the next message got an answer.

If this is your own account and you haven't set an owner yet, add `--owner`. It lets you use owner-only commands and [approve commands the agent wants to run](/blog/openclaw-exec-approval-not-working/#no-approval-prompt-arrives). Read [what an owner changes for other people](#commands-are-refused) first. If you already approved yourself without it, send `/config` to the bot. The reply has the command that makes you an owner.

### No code arrives

The bot sends a code only when it creates a new request. While that request is open, a second message and even `/start` got no reply in our test. So if you deleted the first message, or missed it, the bot looks dead. Get the code from the terminal instead:

```bash
openclaw pairing list telegram
```

Codes [expire after one hour](https://docs.openclaw.ai/channels/pairing). After that, write to the bot again for a new one.

### `No pending telegram pairing requests`

If the bot sent you a code but the list is empty, the command is probably reading a different OpenClaw folder. We got this answer by running it with another home folder. The same happens when you:

- use `sudo` or log in as another user
- run the command on the host while OpenClaw runs in Docker

Run it as the user that runs the Gateway, or inside the container. If the list is right but the code isn't accepted, it was already used or it expired.

`openclaw devices approve` is a different command. It connects phones and browsers, and doesn't know Telegram codes. We gave it a made-up code in the same format, and it answered `No pending device request matches`.

### The waiting list is full

Only three people can wait at once. The fourth got `This bot is not taking new access requests right now. Try again later.` If they are strangers, don't approve them to make room. Dismiss them in the Control UI, under **Settings → Channels → DM access requests**, then [allow only your own account](#a-setup-that-worked).

## The bot is silent in a private chat

First check that the Gateway is running. If it isn't, the status command says `Gateway not reachable`. Start it, and wait. If it doesn't start, see [OpenClaw gateway not running](/blog/openclaw-gateway-not-running/). A message we sent while it was stopped was answered after the start. Telegram [keeps messages for a bot for up to 24 hours](https://core.telegram.org/bots/api#getting-updates).

Then run `openclaw pairing list telegram`. If you are on the list, [approve the code](#approve-the-pairing-code).

If you aren't, and the status says `connected` and `works`, the token and connection are fine. A setting is dropping your messages. In our tests these settings dropped them without a reply:

| Setting | Who is ignored |
| --- | --- |
| `dmPolicy` is `allowlist` and `allowFrom` is empty | Everyone, even people you approved before |
| `dmPolicy` is `allowlist` | Everyone not in `allowFrom` |
| `allowFrom` has a name such as `@alice` | That person. Only the numeric ID counts |
| `dmPolicy` is `open`, but `allowFrom` has no `"*"` | Everyone not in `allowFrom` |
| `dmPolicy` is `disabled` | Everyone |

See what you have now:

```bash
openclaw config get channels.telegram
openclaw config validate
```

`validate` warned us about the empty list and about `open` without `"*"`. It is not an error, so the config still counts as valid.

**The first row catches people who tighten a working setup.** Under `allowlist`, earlier pairing approvals don't count. Add your numeric ID to `allowFrom` before you change the policy.

Don't use `open` to get around the problem. It lets any Telegram user who finds the bot give your agent orders.

The normal log doesn't say who was blocked. To see it, turn on debug logging:

```bash
openclaw config get logging.level
openclaw config set logging.level debug
```

Write to the bot, read the log, and turn debug logging off again. If the first command showed a level you had set, set that one again instead of using `unset`:

```bash
openclaw logs --limit 200 --json | grep -i "blocked"
openclaw config unset logging.level
```

We got `Blocked unauthorized telegram sender 777000777 (dmPolicy=allowlist)`. That number is the ID to add. With `dmPolicy` set to `disabled`, there is no such line.

## A setup that worked

This is for a bot that only you use, in a private chat and in one group. We ran it on a fresh install. Replace `123456789` with your Telegram ID, which the pairing message shows, and `-1001234567890` with the group's ID:

```bash
openclaw config set channels.telegram.allowFrom \
  '["123456789"]' --strict-json
openclaw config set channels.telegram.dmPolicy allowlist
openclaw config set channels.telegram.groups \
  '{"-1001234567890":{"requireMention":true}}' --strict-json
```

Each command replaces the current value. Include other people or groups only if you want to keep them. If you don't use a group, skip the last command. If `groupAllowFrom` is set, check it too, because it decides who can write in groups.

The bot then answered in the private chat, and in the group when we mentioned it. It ignored another person in the same group. No restart was needed.

## It doesn't answer in a group

Three things must be right. Each one alone was enough to keep the bot silent:

1. **The group is allowed.** On a new install, no group is. Add its ID, which starts with a minus sign, under `channels.telegram.groups`.
2. **The person is allowed.** Their ID must be in `channels.telegram.allowFrom`, or in `groupAllowFrom` if you use it. Pairing approval doesn't count here.
3. **The bot is mentioned.** Write `@your_bot hello`. This is the default, and you can turn it off with `"requireMention": false`.

A common mistake is to put the group's ID in `groupAllowFrom`. That list is for people. Our bot stayed silent, and the log said `Invalid allowFrom entry: "-1001234567890"`.

To find the group's ID, mention the bot in the group and run:

```bash
openclaw logs --limit 200 --json | grep "skipping group message"
```

The line has a `chatId` and a `reason`. `not-allowed` means the group isn't on your list. `no-mention` means nobody mentioned the bot. If the group is fine but the person isn't allowed, there is no such line. You need debug logging for that, as above.

If there's no line at all, Telegram may not be passing the message on. Bots start in [privacy mode](https://core.telegram.org/bots/features#privacy-mode), and see only some of the messages in a group. The OpenClaw docs say even a plain `@your_bot` message [may not reach the bot](https://docs.openclaw.ai/channels/telegram/setup#privacy-mode-and-group-visibility).

Send `/status@your_bot` in the group and run the log command again. In a group that isn't allowed yet you get no reply, but the line with the `chatId` appears. If this command gets through and a plain mention doesn't, privacy mode is the cause. Do one of these:

- Turn privacy mode off with `/setprivacy` in BotFather. Then remove the bot from the group and add it again.
- Make the bot an admin of the group. You don't need to add it again.

With `"requireMention": false` and privacy mode on, `openclaw channels status --probe` warned us about it.

### Let everyone in one group use the bot

```bash
openclaw config set channels.telegram.groups \
  '{"-1001234567890":{"requireMention":true,"groupPolicy":"open"}}' \
  --strict-json
```

This replaces your whole group list. Run `openclaw config get channels.telegram.groups` first, and include the groups you already have.

A stranger could then chat with the agent, but not use `/status`. Think about what your agent can do first. Everyone in that group can now ask it to do those things.

## Commands are refused

`You are not authorized to use this command` surprised us, because the same person could still chat with the bot.

It started when we set an owner. Before that, everyone who was approved could use `/status` and `/help`. After we named someone else as the owner, a person who wasn't one got this:

| Message | Answer |
| --- | --- |
| Normal text | Works |
| `/new` | Works |
| `/help`, `/whoami`, `/restart` | `You are not authorized to use this command` |
| `/status` | Nothing at all |

Approving someone with `--owner` had the same effect on the people approved before. There is an [open issue](https://github.com/openclaw/openclaw/issues/173244) about it.

To give a person the normal commands back, list everyone who may use them:

```bash
openclaw config set commands.allowFrom \
  '{"telegram":["123456789","987654321"]}' --strict-json
```

**Put the owner on this list too.** Once it exists, it decides alone. When we left the owner out, the owner lost `/status`.

The command also replaces the whole setting. If `openclaw config get commands.allowFrom` shows other chat apps or `"*"`, include them.

The other message, `You are not authorized to use this owner-only command`, is for commands such as `/config`. The bot's reply includes the exact command that makes you an owner. Owners can change settings and approve what the agent runs, so do this only for yourself.

## The token is refused

With a bad token, the status shows `check failed` and this error:

```text
Telegram bot token unauthorized for account "default"
(getMe returned 401 from Telegram; source: config token)
```

A `404` instead of `401` gives the same error. Copy the token again from BotFather and save it:

```bash
openclaw config set channels.telegram.botToken "<token>"
```

This leaves the token in your shell history. Anyone with the token controls the bot, so clear that line on a shared computer.

The channel restarted by itself, and a message we had sent in the meantime was answered.

Look at `source` in the error. It says where the token came from. A `tokenFile` wins over `botToken`, and both win over the `TELEGRAM_BOT_TOKEN` variable, so [you may be changing the wrong one](https://docs.openclaw.ai/channels/telegram/setup).

**OpenClaw doesn't try again after this error.** When our token was refused for a moment and then worked again, the channel stayed off. The status said `stopped` and `works` in the same line. Restart the Gateway if that happens to you.

## Two programs use one bot

```text
Telegram getUpdates conflict: Conflict: terminated by other
getUpdates request; make sure that only one bot instance is running
```

Two programs are reading messages with the same token. Often it is an old OpenClaw on another computer, a test container, or a different bot script. Give each one its own bot, or stop one.

If you can't find the other program, make a new token in BotFather with `/revoke` and save it in OpenClaw. The other program can't connect with the old one.

After you fix it, wait or restart the Gateway. OpenClaw tries again by itself, but more slowly each time. The first three waits were about 30 seconds, one minute and two minutes.

If the message says `can't use getUpdates method while webhook is active`, another service has set a webhook on your bot. OpenClaw removes webhooks when the channel starts, so if this comes back, that service is still setting it.

## The connection drops

When we cut the connection to Telegram, the status showed `disconnected` and `check failed`. It came back by itself, and we didn't need a restart. If yours doesn't, test the connection from the same machine or container:

```bash
curl -sS https://api.telegram.org
```

A short `302 Found` page means the connection works. If the command hangs or fails, the problem is DNS, a firewall or a blocked network, not OpenClaw. The docs also mention [servers with broken IPv6](https://docs.openclaw.ai/channels/troubleshooting-teams-slack-telegram#polling-or-network-instability).

## Telegram works, the model doesn't

If the bot answers with an error, pairing and Telegram are fine. These are the messages we got:

| Message in Telegram | Cause |
| --- | --- |
| `Model busy, retrying…` | The model's service returned an error or a rate limit |
| `The AI service is having trouble` | It gave up after the retries |
| `Connection dropped, retrying…` | It can't reach the model |
| `Couldn't connect to the AI service` | It gave up after the retries |
| `The model provider rejected your API key` | The key is wrong or was removed |

**Your next message waits while it retries.** With a rate limit, one message was still retrying after four minutes, and the normal messages after it got no answer. `/status` still worked. `/stop` ended it and also cancelled the waiting messages. After that, a new message worked.

## The channel is off

- `enabled, not configured` means there is no token. Add it as shown [above](#the-token-is-refused).
- `no configured chat channels` appeared when `channels.telegram.enabled` was `false`, and also when the Telegram plugin was turned off.

To turn both on:

```bash
openclaw config set channels.telegram.enabled true --strict-json
openclaw config set plugins.entries.telegram.enabled true --strict-json
```

## What this test did not cover

- The real Telegram and real models. The stand-ins returned Telegram's error messages, but they don't enforce privacy mode, rate limits or webhooks.
- The guided setup with a QR code, and approving in the Control UI.
- Webhook mode, forum topics, and several bots in one OpenClaw.
- The one-hour expiry of pairing codes. That is from the docs.
- OpenClaw in Docker, or the Gateway as a system service. We started and stopped its process by hand.
- macOS and Windows.
- Older versions. We only looked for one message in the code of 2026.6.6.

If the bot answers you but your scheduled messages don't arrive, see [OpenClaw cron job not working](/blog/openclaw-cron-not-working/#it-ran-but-no-message-arrived).

Running Hermes instead? Its pairing and group rules are different. See [Hermes Telegram not working](/blog/hermes-agent-telegram-not-working/).
