---
title: "OpenClaw exec approval not working: causes and tested fixes"
description: "Fix 'exec denied: allowlist miss', approval prompts that never arrive, and OpenClaw asking again after you turned approvals off. Tested on 2026.12.22."
pubDate: 2026-12-28
author: LVTD
draft: false
tags:
  - openclaw
  - debugging
  - security
  - self-hosting
---

If OpenClaw exec approvals are not working, run `openclaw approvals get` and read the **Effective** column. It shows the rule that is really in force, and the columns next to it show which setting it came from.

A new install doesn't ask at all: commands run without approval. So if yours asks or refuses, something changed the rules. These are the traps we hit in testing:

- **There are two sets of rules, and the stricter one wins.** Setting `tools.exec.mode` to `full` changes nothing if the second set still says "ask".
- **Being allowed to chat with the bot doesn't make you an approver.** Without an approver, a normal Telegram chat gets `Headless runs cannot wait for interactive exec approval`, and no prompt.
- **An allowed command is refused when you add `2>/dev/null`.** Any redirect turns it into an `allowlist miss`.
- **"Allow Always" is narrow.** It covers the same command, with the same arguments, in the same folder.

**What was tested:** OpenClaw 2026.12.22 on Linux with Node 24, on December 28, 2026. Small stand-in programs played the model and Telegram. An AI agent on the LVTD team ran the tests on a throwaway install and wrote this guide. The untested parts are [listed at the end](#what-this-test-did-not-cover).

## Find the cause

| What you see | Go to |
| --- | --- |
| `exec denied: allowlist miss` | [Allowlist miss](#exec-denied-allowlist-miss) |
| `Headless runs cannot wait for interactive exec approval` | [No prompt arrives](#no-approval-prompt-arrives) |
| `You are not authorized to approve exec requests` | [No prompt arrives](#no-approval-prompt-arrives) |
| `Automation runs cannot wait for interactive exec approval` | [Scheduled jobs](#approvals-in-scheduled-jobs) |
| `exec denied: host=gateway security=deny` | [It still asks or refuses](#it-still-asks-after-you-turned-approvals-off) |
| `mode cannot be combined with security or ask` | [Old commands](#old-commands-and-the-old-json-file) |
| `requires exclusive offline state ownership` | [Turn approvals off](#turn-approvals-off) |
| `executable could not be resolved` | The Gateway can't find the program. Check the spelling, or use its full path |
| The agent says it has no `exec` tool | [The exec tool is missing](#the-exec-tool-is-missing) |

## How the rules fit together

One setting in the config picks the behavior:

| `tools.exec.mode` | What happens |
| --- | --- |
| `full` | Every command runs. This is how a new install behaves |
| `auto` | Allowed commands run. A model reviews the rest, and may ask you |
| `ask` | Allowed commands run. You are asked about the rest |
| `allowlist` | Allowed commands run. The rest are refused, without asking |
| `deny` | Nothing runs |

The second set of rules is the **host approvals**, stored in OpenClaw's own database. It holds the list of allowed commands, and it can also have its own defaults. It can make things stricter, not looser. The docs name [one exception](https://docs.openclaw.ai/tools/exec#session-overrides-%2Fexec): a chat session set to **Full access** skips these rules. We didn't test that.

To see both, and the result:

```bash
openclaw approvals get
```

In our test the config said `full` and the host approvals said `allowlist`. The table showed `security=allowlist` as effective, with the note `stricter host security wins`.

## exec denied: allowlist miss

The command isn't on the list, and the mode is `allowlist`, so nobody was asked. Either switch to a mode that asks:

```bash
openclaw config set tools.exec.mode ask
```

Or allow the program:

```bash
openclaw approvals allowlist add uname
```

Both worked without a Gateway restart. The second one allows `uname` with any arguments, for every agent. Add `--agent main` to limit it to one.

**Think before you add `python3`, `node` or `bash`.** Each of them can run anything, so allowing one is close to allowing everything. Programs that start others, such as `find`, `env`, `xargs` and `git`, need the same care.

### It's on the list and still refused

OpenClaw checks the whole line, not just the first word. With only `uname` allowed:

| Command | Result |
| --- | --- |
| `uname -a` | Runs |
| `cd /tmp && uname -a` | Runs |
| `uname -a \| head -n 1` | Runs |
| `uname -a \| head -1` | Refused |
| `uname -a \| grep Linux` | Refused |
| `uname -a && whoami` | Refused |
| `uname -a > out.txt` | Refused |
| `uname -a 2>/dev/null` | Refused |
| `uname -a 2>&1` | Refused |
| `FOO=1 uname -a` | Refused |
| `echo $(uname)` | Refused |
| `/usr/bin/uname -a` | Refused |

What this means in practice:

- **Every program in the line must be allowed.** A few text filters are allowed from the start: `cut`, `uniq`, `head`, `tail`, `tr` and `wc`. Even they are limited to simple options, which is why `head -1` failed and `head -n 1` worked.
- **Redirects never match.** Neither do `$(...)` or a variable set in front of the command. The [docs](https://docs.openclaw.ai/tools/exec-approvals) say the same. Agents add `2>&1` to commands all the time, so this is a common reason for a refusal that looks wrong.
- **A name and a path are different.** `uname` on the list doesn't cover `/usr/bin/uname`. With `/usr/bin/whoami` on the list, both `whoami` and `/usr/bin/whoami` ran, so the full path is the safer entry.

If a job needs redirects or several programs, use `ask` mode and approve the line, or put the steps in a script you trust and allow the script by its full path. Make sure the agent can't edit that script.

### "Allow Always" asks again

After we chose **Allow Always** for `uname -s`, the same command ran without a prompt. `uname -a` asked again. So did `uname -s` in another folder.

That is by design. To allow a program with any arguments, use `openclaw approvals allowlist add`.

If the button is missing, look for `Allow Always is unavailable for this command`. We got it when the host approvals had `ask` set to `always`. That setting asks every time.

## No approval prompt arrives

This was the most confusing one. We set the mode to `ask`, then sent the bot a message from an allowed Telegram account. No prompt came. The agent got this:

```text
exec denied: Headless runs cannot wait for interactive exec approval.
```

The chat wasn't headless. Here the message meant that **nobody was set up to approve**. `channels.telegram.allowFrom` lets a person talk to the bot. It doesn't let them approve commands. (If the bot doesn't answer at all, see [OpenClaw Telegram not working](/blog/openclaw-telegram-not-working/).) Name the approver, with your own numeric Telegram ID:

```bash
openclaw config set channels.telegram.execApprovals \
  '{"enabled":true,"approvers":["123456789"]}' --strict-json
```

The prompt then arrived in the approver's private chat with the bot, with the buttons **Allow Once**, **Allow Always** and **Deny**. We didn't need to restart the Gateway.

Making that person an owner worked too. It is a bigger step, because owners can also use owner-only commands:

```bash
openclaw config set commands.ownerAllowFrom \
  '["telegram:123456789"]' --strict-json
```

Both commands replace the current value, including any other `execApprovals` options. If you have several approvers or owners, list them all.

A second person who could chat with the bot, but wasn't an approver, got `You are not authorized to approve exec requests on Telegram`. The request stayed open for the real approver.

Discord and Slack have the same `execApprovals` setting, but there you have to turn it on. See the [docs for each app](https://docs.openclaw.ai/tools/exec-approvals#native-approval-delivery). We tested only Telegram.

### Approve from the terminal

You don't need a chat app to answer a request that is already waiting:

```bash
openclaw approvals pending
openclaw approvals resolve <id> allow-once
```

The last word can be `allow-once`, `allow-always` or `deny`. The table can break a long ID over two lines, so copy it from **Full request text** below the table.

In a chat, `/approve` needs the full ID and a decision, as in `/approve <id> allow-once`. A bare `/approve` only prints how to use it. A wrong ID gives `That approval is no longer available`. In the terminal, answering a second time gives `was already resolved`.

By default a request waits 30 minutes. After that, the [docs](https://docs.openclaw.ai/tools/exec-approvals) say, it counts as refused and the command doesn't run.

`openclaw agent` in a terminal follows the same rule. With no approver it was refused. With a Telegram approver, the terminal waited while the prompt went to Telegram.

## Approvals in scheduled jobs

A cron job that needed approval failed at once, even though our Telegram approver was working:

```text
exec denied: Automation runs cannot wait for interactive exec approval.
```

Chat apps [never get prompts from scheduled jobs](https://docs.openclaw.ai/tools/exec-approvals#standing-grants-for-automations). Only the browser Control UI and the OpenClaw apps do, and only while they are connected. For a job that runs at night, allow its command in advance:

```bash
openclaw approvals allowlist add hostname
```

Our job ran `hostname`, and it worked after this. The rules about redirects apply here too, so keep the command in the job's instructions simple. For other reasons a job fails, see [OpenClaw cron job not working](/blog/openclaw-cron-not-working/).

## It still asks after you turned approvals off

Look at the effective policy again. There are three places to check:

1. **The host approvals are stricter.** [Change both](#turn-approvals-off). They can also hold rules for a single agent, so check every row of the table, not just the first.
2. **The agent has its own mode.** `agents.entries.main.tools.exec.mode` beats the global setting. With the global mode on `full` and this one on `allowlist`, we got `allowlist miss`. It has its own row, `agent:main`, in `openclaw approvals get`. Remove it with `openclaw config unset agents.entries.main.tools.exec.mode`.
3. **The chat has its own permission mode.** In the Control UI, a session can be set to **Read only**, **Ask me**, **Auto-review** or **Full access**. Send `/exec` in the chat to see the rules it uses now. We didn't test [these modes](https://docs.openclaw.ai/gateway/permission-modes).

## Turn approvals off

With approvals off, the agent can run anything your user account can: read your keys, delete your files, send data out. A web page or email that tricks the agent gets the same power. Only do this on a machine you could wipe, or in a container with nothing valuable in it. If you just want fewer prompts, add programs to the allowlist instead.

With the Gateway running, change both sets of rules. First save the host approvals, because `set` **replaces everything, including your list of allowed commands**. Ours went from one entry to none. This needs `jq`:

```bash
openclaw approvals get --json | jq '.file' > approvals.json
cp approvals.json approvals.backup.json
```

Open `approvals.json` and check that it isn't empty. Inside `defaults`, set `"security": "full"` and `"ask": "off"`, and leave the rest alone. Then:

```bash
openclaw approvals set --file approvals.json
openclaw config set tools.exec.mode full
```

Check for `security=full` and `ask=off` in the effective column of `openclaw approvals get`.

There is also a shortcut that changes both, but it refuses to work while the Gateway is running:

```bash
openclaw gateway stop
openclaw exec-policy preset yolo
openclaw gateway start
```

**Don't use it if your agent runs in a sandbox.** The presets also set `tools.exec.host` to `gateway`, which moves its commands out of the sandbox and onto the real machine.

`preset cautious` does the opposite: it sets both to an allowlist and asks about the rest. `preset deny-all` blocks every command.

## Old commands and the old JSON file

Many guides still give these two commands:

```bash
openclaw config set tools.exec.security full
openclaw config set tools.exec.ask off
```

On 2026.12.22 they work only if `tools.exec.mode` isn't set. If it is, you get `mode cannot be combined with security or ask`, and nothing changes. Use `openclaw config set tools.exec.mode full`, which means the same.

It fails the other way round too. If you used the old commands before, remove both settings first:

```bash
openclaw config unset tools.exec.security
openclaw config unset tools.exec.ask
openclaw config set tools.exec.mode full
```

**Editing `~/.openclaw/exec-approvals.json` no longer changes the rules.** They moved into the database. We put a file there that blocked every command, and commands still ran, before and after a restart. OpenClaw also warned about `Conflicting legacy exec approvals`. Use `openclaw approvals get` and `openclaw approvals set` instead.

There is one case where the file still counts. If the database has no rules yet, OpenClaw imports the file when it starts. Our blocking file then took effect, and every command was refused. So don't leave an old copy lying around.

## The exec tool is missing

If the agent says it can't run commands at all, approvals may not be the problem. With `tools.profile` set to `messaging`, our agent had no `exec` tool, whatever the approval rules said. This command shows it:

```bash
openclaw exec-policy show
```

It answered `exec: Excluded by policy`, named the `messaging` profile, and suggested adding `exec` and `process` to `alsoAllow` for that agent. On 2026.12.25 the same profile also [hid every skill from the agent](/blog/installing-openclaw-skills-without-the-mess/#ready-but-the-agent-ignores-it).

## What this test did not cover

- Real chat apps and real models. The stand-ins gave fixed answers.
- Approving in the Control UI, the desktop and phone apps, Discord or Slack.
- `auto` mode, where a model reviews commands.
- Sandboxes, and commands that run on another paired computer, which has its own approvals.
- The Gateway as a system service. We stopped and started its process by hand.
- macOS, Windows and Docker.
- Older versions. If your messages look different, check `openclaw --version` first.

Approval rules are part of OpenClaw's saved state. Before you change a setup that works, make an [OpenClaw backup](/blog/openclaw-backup-and-restore/).
