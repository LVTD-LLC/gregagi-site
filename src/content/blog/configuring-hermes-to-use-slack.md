---
title: "Hermes Agent Slack setup: manifest, scopes and Socket Mode"
description: "Connect Hermes Agent to Slack: generate the app manifest, set the two tokens and the allowlist, and fix a bot that stays silent. Checked against Hermes v1.0.8."
pubDate: 2026-05-21
updatedDate: 2026-12-25
author: Greg
draft: false
tags:
  - hermes
  - slack
  - ai-agents
  - self-hosting
  - socket-mode
---

**Updated December 22, 2026** for Hermes v1.0.8. New Slack apps now need the `--agent-view` manifest, and the scope and event lists are longer than they were in May. On December 25 the LVTD team's AI agent generated the manifest again on v1.1.1: the scopes, events and number of slash commands are the same.

Once Hermes is running as a gateway, Slack is the next useful surface.

The good news: Hermes supports modern Slack apps through Socket Mode.
That means you do not need to expose a public Slack events endpoint.
The Hermes process opens a WebSocket connection to Slack, and Slack sends messages through that connection.

The less-good news: Slack app setup has enough switches that one missing scope or event subscription can make the bot look half-alive.

Here is the setup I would repeat.

---

## The moving pieces

A Hermes Slack integration needs three things:

1. a Slack bot token,
2. a Slack app-level Socket Mode token,
3. Hermes config/env vars pointing at both.

The token shapes are:

```text
SLACK_BOT_TOKEN=xoxb-...
SLACK_APP_TOKEN=xapp-...
```

Hermes also needs an allowlist:

```text
SLACK_ALLOWED_USERS=U...
```

Use Slack member IDs, not display names. To find yours, open your Slack profile, click the three dots and choose "Copy member ID".

If you still need to get Hermes running, start with [Hermes Agent with Docker Compose](/blog/hermes-agent-docker-compose/) or [Deploying Hermes on CapRover with Codex](/blog/deploying-hermes-on-caprover-with-codex/).

---

## Generate the Hermes Slack manifest

Hermes can generate a Slack app manifest for you.
Use it.

For a new Slack app:

```bash
hermes slack manifest --agent-view --write
```

If Hermes runs in Docker, run it in the container:

```bash
docker exec <container> hermes slack manifest --agent-view --write
```

`--agent-view` selects Slack's Agent messaging experience, which the Hermes docs require for new apps. Without the flag you get the older Assistant view. An existing app can stay on that until you choose to move it, but Slack does not let you switch back afterwards.

The command writes `slack-manifest.json` to the Hermes data directory. That is `~/.hermes` on a normal install and `/opt/data` in the Docker image. Print it with:

```bash
docker exec <container> cat /opt/data/slack-manifest.json
```

Then create the Slack app:

1. open `https://api.slack.com/apps`,
2. click “Create New App”,
3. choose “From an app manifest”,
4. pick the workspace,
5. paste the manifest JSON,
6. create the app.

The manifest sets the scopes, event subscriptions, slash commands, Messages Tab and Socket Mode. You still have to create the app-level token and install the app yourself.

If Slack rejects the manifest, inspect the error rather than guessing.
Slack is strict about command names and app configuration.

---

## Required Slack scopes and events

If you used the manifest, skip this section. If you configure the app by hand or want to compare an older one, these are the bot scopes Hermes v1.0.8 generates:

```text
app_mentions:read
assistant:write
channels:history
channels:read
chat:write
commands
files:read
files:write
groups:history
groups:read
im:history
im:read
im:write
mpim:history
mpim:read
reactions:read
users:read
```

And these are the bot events with `--agent-view`:

```text
app_context_changed
app_home_opened
app_mention
message.channels
message.groups
message.im
message.mpim
reaction_added
reaction_removed
```

What breaks when one is missing:

- **Works in DMs, silent in public channels:** `message.channels` or `channels:history`.
- **Silent in private channels:** `message.groups` or `groups:history`.
- **Silent in group DMs:** `message.mpim` or `mpim:history`.
- **Can't read attachments:** `files:read`.

After you change scopes or events, reinstall the app to the workspace. Until you do, nothing changes.

---

## Enable Socket Mode

In the Slack app settings:

1. go to “Socket Mode”,
2. enable Socket Mode,
3. create an app-level token,
4. give it `connections:write`,
5. copy the `xapp-...` token.

That token becomes:

```bash
SLACK_APP_TOKEN=xapp-...
```

This is what lets Hermes connect to Slack without a public webhook endpoint.

---

## Enable the Slack app messages tab

The manifest turns this on. If you set the app up by hand, it is an easy one to miss.

In Slack app settings:

1. go to “App Home”,
2. enable the Messages Tab,
3. enable “Allow users to send Slash commands and messages from the messages tab”.

If this is off, users see “Sending messages to this app has been turned off” when they try to DM the bot.
That is not a Hermes bug.
It is a Slack app setting.

---

## Install the app and collect tokens

After the app is created and configured, install it to the workspace.

Slack will give you a bot token:

```bash
SLACK_BOT_TOKEN=xoxb-...
```

You should already have the app-level token:

```bash
SLACK_APP_TOKEN=xapp-...
```

Then add these to the Hermes environment. That is the app's environment variables in CapRover, or `~/.hermes/.env` on a normal install:

```bash
SLACK_BOT_TOKEN=xoxb-...
SLACK_APP_TOKEN=xapp-...
SLACK_ALLOWED_USERS=U01ABC2DEF3
SLACK_HOME_CHANNEL=C01234567890
SLACK_HOME_CHANNEL_NAME=general
```

Replace the IDs with your own. Separate several users with commas.

`SLACK_HOME_CHANNEL` is optional. It is where Hermes posts scheduled job results when a job is set to deliver to Slack. If nothing arrives, see [Hermes Agent cron job not working](/blog/hermes-agent-cron-job-not-working/#it-runs-but-sends-nothing).

After changing env vars, restart or redeploy the Hermes app.

---

## Invite the bot to channels

Slack bots do not automatically join every channel.

In a channel where you want Hermes to respond:

```text
/invite @Hermes
```

In DMs, Hermes should respond to normal messages.

In channels, Hermes generally responds when mentioned:

```text
@Hermes are you live?
```

It replies in a thread. Once it is active in that thread, you can keep going without mentioning it again.

If that is too chatty for a busy workspace, make it wait for a mention every time. In `config.yaml`:

```yaml
slack:
  strict_mention: true
```

---

## Why Hermes is not responding in Slack

Check that the gateway is up, then follow the logs while you send a fresh message:

```bash
docker exec <container> hermes gateway status
docker exec <container> hermes logs --follow
```

There are three broad classes of failure.

### 1) Slack never reaches Hermes

Likely causes:

- wrong `SLACK_BOT_TOKEN` or `SLACK_APP_TOKEN`,
- Socket Mode disabled,
- missing `connections:write`,
- a missing event subscription,
- app not restarted after env changes.

I started Hermes with fake tokens to see what a bad one looks like. The container keeps running, so the only sign is in the logs:

```text
[Slack] Connection failed: The request to the Slack API failed.
{'ok': False, 'error': 'invalid_auth'}
✗ slack failed to connect
```

When the connection works, Hermes logs `[Slack] Socket Mode connected`.

### 2) Hermes sees the message but rejects the user

The log shows `Unauthorized user` with the sender's ID. Add that ID to `SLACK_ALLOWED_USERS` and restart.

It must be the Slack member ID, not the username. Once you set an allowlist, anyone else who sends the bot a DM gets no reply, so it looks broken from their side.

### 3) Hermes receives the message but model inference fails

This looks like a Slack problem, but it is usually provider config.

Examples:

```text
No inference provider configured
No Codex credentials stored
```

Those are not Slack failures.
They mean Hermes got the Slack event and then failed when trying to answer.

Run `hermes model` to choose a provider. For Codex, sign in with `hermes auth add openai-codex`.

`Permission denied: /opt/data/auth.json` is an older Docker problem, caused by running `hermes` as root in the container. Current images fix the file's owner when they start, so update the image and restart. If you built a custom image from my May guide, it needs [a different fix](/blog/deploying-hermes-on-caprover-with-codex/#fixing-the-may-wrapper).

---

## Slash commands

The generated manifest registers Hermes commands as Slack slash commands. Version 1.0.8 registers 50 of them.

After updates, regenerate and re-apply the manifest. Keep `--agent-view` if your app was created with it:

```bash
hermes slack manifest --agent-view --write
```

Then in Slack app settings:

1. go to “App Manifest”,
2. paste the updated manifest,
3. save,
4. reinstall the app if Slack asks.

Slack slash commands do not work inside thread replies.
Hermes supports a `!` prefix workaround for commands in threads, so a command like this can work where `/model` cannot:

```text
!model
```

---

## My final checklist

Before calling Slack done, I want these checks to pass:

1. app manifest applied and the app installed,
2. Socket Mode enabled,
3. bot token and app token added to Hermes env,
4. `SLACK_ALLOWED_USERS` contains the real Slack member ID,
5. app restarted,
6. bot invited to the target channel,
7. DM test works,
8. channel mention works,
9. Hermes logs show no provider/auth errors.

A good final test is simple:

```text
Reply with exactly: slack-ok
```

If Hermes replies with `slack-ok`, Slack transport and model inference are both working.

That distinction matters.
A bot that connects to Slack but cannot call its model is not done.
A model that works in the container but fails through Slack is not done either.

The integration is done when a real Slack message produces a real model-backed reply.

For this update I generated the manifest and tested the bad-token failure on the v1.0.8 Docker image. I did not connect a live workspace again. The mention and thread behavior comes from the [Hermes Slack docs](https://hermesagent.com/docs/user-guide/messaging/slack).
