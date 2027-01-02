---
title: "OpenClaw cron job not working: causes and tested fixes"
description: "Find out why an OpenClaw cron job didn't run, ran at the wrong time, timed out or sent nothing. Causes reproduced on OpenClaw 2026.12.22."
pubDate: 2026-12-27
author: LVTD
draft: false
tags:
  - openclaw
  - automation
  - debugging
  - self-hosting
---

If an OpenClaw cron job is not working, run `openclaw cron list --all` and read the **Status** and **Next** columns. They separate the four usual problems: the job never started, it started at the wrong time, it failed, or it worked and the message never reached you.

The last one is the easiest to miss. These four things misled us in testing:

- **`ok` can mean you got nothing.** A job that finished but could not send its message is saved with `"status": "ok"`. For a repeating job, the list shows `ok (not delivered)`. A one-time job shows `disabled` instead.
- **A job that keeps failing slows down.** A one-minute job that timed out four times in a row was waiting 15 minutes for its next try.
- **An hourly job doesn't run on the hour.** Ours, set to `0 * * * *`, ran at 17:01:41. That is on purpose.
- **Changing the computer's timezone doesn't move the next run.** Jobs you already had run once more at the old time.

**What was tested:** OpenClaw 2026.12.22 on Linux with Node 24, and the official Docker image, which was still on 2026.12.21, on December 27, 2026. Small stand-in programs played the model and Telegram. An AI agent on the LVTD team ran the tests on throwaway installs and wrote this guide. The untested parts are [listed at the end](#what-this-test-did-not-cover).

## Find the cause

`openclaw cron` and `openclaw automations` are the same command. The docs now use the second name.

```bash
openclaw cron status
openclaw cron list --all
openclaw cron show <job-id>
openclaw cron runs <job-id> --limit 5
```

`status` tells you if the scheduler is on. `list --all` includes disabled jobs, which plain `list` hides. `show` gives the last error and where the result goes. `runs` is the history.

| What you see | Go to |
| --- | --- |
| `Couldn't connect to OpenClaw` | [The job never runs](#the-job-never-runs) |
| `the automations scheduler is disabled` | [The job never runs](#the-job-never-runs) |
| Status `disabled` | [The job is disabled](#the-job-is-disabled) |
| Status `waiting` | [It was missed during a restart](#it-was-missed-during-a-restart) |
| **Next** shows the wrong hour | [It runs at the wrong time](#it-runs-at-the-wrong-time) |
| Status `ok (not delivered)` or `delivery unknown` | [It ran, but no message arrived](#it-ran-but-no-message-arrived) |
| `job execution timed out` or `command timed out` | [It times out](#it-times-out) |
| Status `error (4x)` and a late **Next** | [It keeps failing and slows down](#it-keeps-failing-and-slows-down) |
| `Automation runs cannot wait for interactive exec approval` | [Approvals in scheduled jobs](/blog/openclaw-exec-approval-not-working/#approvals-in-scheduled-jobs) |
| Exit code 127, `not found` | [OpenClaw cron in Docker](#openclaw-cron-in-docker) |

To test a job without waiting for its time, run:

```bash
openclaw cron run <job-id> --wait
echo $?
```

With `--wait`, the command exits with 0 if the job worked and its message was delivered, or if it had no message to send. Best-effort jobs are [an exception](#dont-use-best-effort-to-make-the-error-go-away). Without it, the command returns as soon as the job is queued. `--due` is different: it does nothing if the job isn't due, and answers `"reason": "not-due"`.

## The job never runs

Jobs run inside the Gateway, OpenClaw's background process. With the Gateway stopped, nothing fires, and `openclaw cron list` says `Couldn't connect to OpenClaw`. Start it and check:

```bash
openclaw gateway status
openclaw gateway start
```

On a Linux server, the Gateway can stop when you log out. The [Gateway docs](https://docs.openclaw.ai/gateway) fix that with `sudo loginctl enable-linger $(whoami)`. We tested this later: see [It stops when you log out](/blog/openclaw-gateway-not-running/#it-stops-when-you-log-out).

If the Gateway is up, the scheduler may be switched off. In that case `openclaw cron list` starts with:

```text
warning: the automations scheduler is disabled in the Gateway; jobs are
saved but will not run automatically.
```

Two settings cause this: `cron.enabled: false` in the config, and `OPENCLAW_SKIP_CRON=1` in the Gateway's environment. A manual `cron run` still works in this state, so it proves nothing about the schedule. Turn it back on:

```bash
openclaw config set cron.enabled true
```

The warning tells you to restart the Gateway. We didn't need to for this setting. The environment variable does need a restart.

## The job is disabled

Look at the error before you switch the job on again:

```bash
openclaw cron show <job-id>
```

**A one-time job also ends as `disabled`, even when only its message failed.** Enabling such a job runs the whole job again, straight away. Ours did, and the message failed a second time. Fix the target first.

For a repeating job, fix any error shown, then run `openclaw cron enable <job-id>`.

## It was missed during a restart

We stopped the Gateway for about three minutes while jobs came due, then started it again.

| Job | After the restart |
| --- | --- |
| Repeating, runs a command | Ran once, right away |
| Repeating, asks the agent | Ran once, about 2 minutes later |
| One-time, asks the agent | Ran about 2 minutes later |

So several missed runs become one late run. During the two-minute wait, the one-time job showed `waiting` and `Waiting after restart`. You can also start it by hand. Ours then ran once, not twice.

If a late run is worse than no run, skip the missed ones:

```bash
openclaw config set cron.skipMissedJobs true
```

With that on, our repeating commands waited for their next normal time. One-time jobs still catch up, according to the [docs](https://docs.openclaw.ai/automation/cron-jobs/managing-jobs#configuration).

A sleeping computer looks similar. We froze the Gateway process for three minutes, and each repeating job ran once when it woke up. That was a frozen process, not a real laptop lid.

## It runs at the wrong time

### The timezone is the server's

A cron schedule without `--tz` uses the Gateway computer's timezone, which is often UTC on a server. A one-time `--at` time with no offset and no `--tz` is UTC, even when the computer isn't. On a machine set to Berlin time:

| You write | It was scheduled for |
| --- | --- |
| `--cron "0 9 * * *"` | 9:00 Berlin |
| `--at 2026-12-28T09:00` | 9:00 UTC, so 10:00 Berlin |

For a `--cron` job, set the timezone on the job, and it no longer depends on the machine:

```bash
openclaw cron edit <job-id> --tz Europe/Berlin
```

This also moved the next run straight away. The command is refused for one-time jobs. For those, include the offset when you create the job, as in `--at 2026-12-28T09:00+01:00`.

**Changing the computer's timezone does not.** After that change, an existing job kept its old next run time, ran once at the old hour, and only then moved to the new zone.

### Hourly jobs start up to five minutes late

For schedules like `0 * * * *`, OpenClaw [spreads the start](https://docs.openclaw.ai/automation/cron-jobs/schedules) over five minutes. The list marks them `(stagger 5m)`. A daily `0 9 * * *` was marked `(exact)`. For an exact hourly start:

```bash
openclaw cron edit <job-id> --cron "0 * * * *" --exact
```

### A date and a weekday mean "either"

`0 9 15 * 1` looks like "the 15th, if it's a Monday". It runs on every 15th **and** every Monday. For both at once, put a plus before the weekday: `0 9 15 * +1`. On December 27, the first version was next due on December 28, and the second on February 15.

## It ran, but no message arrived

Start with the `delivery:` line:

```bash
openclaw cron show <job-id>
```

It says where the next result will go, or `no route, will be blocked`. You don't have to wait for a failed run to see it. The same warning is in the output when you create the job.

| What you see | What it means |
| --- | --- |
| `Channel is required` | No chat app is connected, and the job has no target |
| `requires target <chatId>` | The app is known, but not the chat |
| `Refusing implicit isolated cron delivery` | OpenClaw won't guess between chats |
| `chat not found` | Wrong ID, or you never started a chat with the bot |
| `bot was blocked by the user` | Unblock the bot. The list says `delivery unknown` |
| `not-requested` | The job was made with `--no-deliver`. Not an error |
| `ok (suppressed)` | In our test, an empty reply or `NO_REPLY` |

The first three have the same cause. A job created in the terminal sends to the `last` chat by default, and there may not be one. Name the chat, using your own ID in place of `123456789`:

```bash
openclaw cron edit <job-id> --announce \
  --channel telegram --to 123456789
```

After this, our blocked job delivered on its next run. If the Telegram bot doesn't answer your own messages either, fix that first: [OpenClaw Telegram not working](/blog/openclaw-telegram-not-working/). To cover every job that has no target of its own, set a default once:

```bash
openclaw config set cron.delivery \
  '{"channel":"telegram","to":"123456789"}' --strict-json
```

If you searched for `cron delivery target is missing`, that is [an error from early 2026](https://github.com/openclaw/openclaw/issues/17599). The text is no longer in 2026.12.22, but the fix is the same: set the channel and the target.

### Don't use best effort to make the error go away

`--best-effort-deliver` stops a failed message from failing the job. With a chat that didn't exist, `cron run --wait` then exited with 0, although nothing arrived. Use it only for messages you can afford to lose.

### Webhooks to your own network are blocked

A job with `--webhook http://127.0.0.1:...` failed with `Blocked hostname or private/internal/special-use IP address`. This is a safety default. The docs show how to [allow one exact host](https://docs.openclaw.ai/automation/cron-jobs/delivery#delivery-and-output).

## It times out

The error looks like this:

```text
cron: job execution timed out (last phase: model-call-started)
```

The end tells you where it was stuck. Here, the job was waiting for the model. A job that runs a command says only `command timed out`.

Without a limit of its own, a job that asks the agent gets [60 minutes](https://docs.openclaw.ai/automation/cron-jobs/how-it-works), and a job that runs a command gets 10. So an earlier timeout usually means that someone, or the agent itself, put a short limit on the job. Look for it, then raise it:

```bash
openclaw cron get <job-id> | grep timeoutSeconds
openclaw cron edit <job-id> --timeout-seconds 900
```

If the first command prints nothing, the job has no limit of its own.

The limit covers startup and sending the message too, so leave some room. Our job had a 10-second limit and a model that needed 25. With 60 seconds, it worked.

A message about `openclaw cron run --wait` giving up is something else. The command stops waiting after 10 minutes by default, but the job goes on. Check it with `openclaw cron runs <job-id>`.

## It keeps failing and slows down

After each failure in a row, OpenClaw waits longer. This was a job set to run every minute, which kept timing out:

| Failures in a row | Wait before the next try |
| --- | --- |
| 1 | 30 seconds |
| 2 | 1 minute |
| 3 | 5 minutes |
| 4 | 15 minutes |

After that it is [60 minutes](https://docs.openclaw.ai/automation/cron-jobs/managing-jobs#retry-behavior), according to the docs. Such a job looks dead, but it is only waiting. If the next normal run is later than the wait, the normal time counts.

Fixing the cause may not be enough. When we raised the time limit, the job still waited out its 15 minutes. One good manual run put it back on schedule:

```bash
openclaw cron run <job-id> --wait
```

The usual causes, as they appear in `last error`:

- `The model provider rejected your API key`: replace the key. The job stays enabled and keeps trying.
- `The AI service is having trouble`: the provider returned a server error. OpenClaw had already retried for over a minute.
- `command exited with code 3`: your own command failed. `openclaw cron runs` shows its output.
- Status stays on `running`: the provider may be limiting you. With a rate-limit error on every request, our job was still running after eight minutes, when we restarted the Gateway.

Messages that can't be delivered don't count as failures here, so those jobs stay on schedule.

## OpenClaw cron in Docker

We used the project's own Compose file. Three things are different in a container.

**The clock is UTC.** Put your zone in `.env`, then recreate the container:

```bash
echo "OPENCLAW_TZ=Europe/Berlin" >> .env
docker compose up -d openclaw-gateway
```

`docker compose restart` is not enough. After it, the container was still on UTC. Jobs you already had keep their old next run time, unless you set `--tz` on them.

**Commands run inside the container.** A job that called a script on the host failed with exit code 127 and `not found`. Put the script in a mounted folder, such as the OpenClaw workspace, and use the path it has inside the container.

**Jobs stop with the container.** The Compose file has `restart: unless-stopped`, so it comes back after a crash, but not after you stop it yourself. After three minutes off, a missed command job ran once, right away. The agent job was planned for two minutes later, but we ended the test before it ran.

## Get told when a job breaks

A job that sends nothing has nobody to complain to. Set one place for failures:

```bash
openclaw config set cron.failureAlert \
  '{"channel":"telegram","to":"123456789"}' --strict-json
```

We then got a message for a failed command, a model error, a refused key and an undelivered result:

```text
Automation "cmdfail" failed 2 times in a row
Cause: command exited with code 3
```

You won't get a message for every failure. The [docs](https://docs.openclaw.ai/automation/cron-jobs/delivery#failure-notifications) say the same unresolved problem is repeated at most once a day, and that best-effort jobs don't use this default alert.

To look for problems across all jobs, run all three of these. The first one misses undelivered messages, because their status is `ok`:

```bash
openclaw cron runs --all --status error --limit 10
openclaw cron runs --all --delivery-status not-delivered --limit 10
openclaw cron runs --all --delivery-status unknown --limit 10
```

The second list also has jobs that stayed quiet on purpose. Those have a `deliverySuppressionReason`.

A stopped Gateway can't send any alert. For that you need something outside it that notices silence. [Healthchecks.io](https://healthchecks.io/docs/monitoring_cron_jobs/) works this way: you call a URL on a schedule, and it warns you when the calls stop.

```bash
openclaw cron add --name heartbeat --every 10m --no-deliver \
  --command "curl -fsS -m 10 --retry 3 https://hc-ping.com/YOUR-ID"
```

Set the check there to expect a call every 10 minutes, with a few minutes of grace. We tested this job against a local address, not the real service. It shows that the Gateway and its scheduler are alive. It doesn't use a model, so it can't tell you that your model key still works.

## What this test did not cover

- Real chat apps and real models. The stand-ins gave fixed answers, and the Telegram errors were copies of the real ones.
- macOS, Windows and ARM.
- The Gateway as a system service, and a computer that really sleeps.
- Jobs you create by asking the agent in a chat. These normally remember that chat as their target.
- The change to and from summer time.
- Older versions. If your messages look different, check `openclaw --version` first.

Before you change many jobs, make a copy. Scheduled jobs are part of a full [OpenClaw backup](/blog/openclaw-backup-and-restore/), and they come back switched on, so don't leave two copies running.

If a job opens web pages, its error may come from the browser instead. See [the headless browser setup](/blog/how-i-gave-my-openclaw-agent-a-browser-on-a-headless-vps-with-browserless-and-caprover/). Hermes Agent has a different scheduler with different traps, covered in [the Hermes cron guide](/blog/hermes-agent-cron-job-not-working/).
