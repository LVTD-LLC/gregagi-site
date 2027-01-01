---
title: "Hermes Agent cron job not working: causes and tested fixes"
description: "Find out why a Hermes Agent cron job didn't run, ran at the wrong time, timed out or sent nothing. The main causes were reproduced on v1.1.1."
pubDate: 2026-12-27
author: LVTD
draft: false
tags:
  - hermes
  - automation
  - debugging
  - self-hosting
---

If a Hermes Agent cron job is not working, run `hermes cron status` first. Jobs only run on schedule while the gateway, Hermes' background process, is running. If the status says `No scheduler is serving profile`, start it with `hermes gateway install`. In Docker, [check the container's command](#the-job-never-runs) instead.

If the gateway is fine, check these four things. Each one misled us in testing:

- **`hermes cron runs` needs the job ID, not its name.** With a name, it said `No cron execution attempts recorded` for jobs that had run.
- **A manual run can work while the scheduled one fails.** `hermes cron run` uses your terminal's `PATH`. The schedule uses the gateway's.
- **`ok` doesn't mean the work got done.** A command was cut off after 180 seconds, and the job still showed `ok`.
- **A new timezone needs a gateway restart.** Without one, a job we had just created was moved six hours later.

**What was tested:** Hermes Agent v1.1.1 on Linux x86-64, as a normal install and in Docker, on December 27, 2026. A small stand-in program played the model, so its replies were scripted. An AI agent on the LVTD team ran the tests on throwaway machines and wrote this guide. The untested parts are [listed at the end](#what-this-test-did-not-cover).

## Find the cause

Run these in order:

```bash
hermes cron status
hermes cron list
hermes cron runs
```

`status` tells you whether anything is running your jobs. `list` shows each job's ID, next run and last error. `runs` shows the latest attempts of all jobs. For one job, add the ID from the list: `hermes cron runs a1b2c3d4e5f6`.

| What you see | Go to |
|---|---|
| `No scheduler is serving profile` | [The job never runs](#the-job-never-runs) |
| `[paused]` next to the job | Run `hermes cron resume` with its ID |
| `Next run` shows the wrong hour or offset | [It runs at the wrong time](#it-runs-at-the-wrong-time) |
| A `missed` row in `runs`, or a reminder is gone | [It was missed while Hermes was off](#it-was-missed-while-hermes-was-off) |
| `command not found` | [It works by hand but not on schedule](#it-works-by-hand-but-not-on-schedule) |
| `Command timed out`, `Script timed out` or `Provider has been unresponsive` | [It times out](#it-times-out) |
| `HTTP 401` | [The model key is refused](#the-model-key-is-refused) |
| `blocked_config`, or `ok` but no message arrives | [It runs but sends nothing](#it-runs-but-sends-nothing) |
| `Every tool call in this run was refused` | [Its command is blocked](#its-command-is-blocked) |
| `Cron store is NOT writable` | [Docker: permission denied](#docker-permission-denied) |

The full output of each job's latest 50 runs is saved in `~/.hermes/cron/output/`, in a folder named after the job ID. With our Docker Compose file, that is `data/cron/output/`.

`hermes cron doctor` is useful too, but slow to notice a stopped gateway. It said `found no issues` until a job was more than 15 minutes overdue.

## The job never runs

An open chat does not run scheduled jobs. Install the gateway as a service:

```bash
hermes gateway install
hermes cron status
```

Look for `Gateway is running — cron jobs will fire automatically`. On a server, the install should also report `Systemd linger is enabled`. Otherwise the gateway can stop when you log out.

In Docker, the container has to run `gateway run`. Our [Docker Compose guide](/blog/hermes-agent-docker-compose/) has a file that does.

## It runs at the wrong time

### Check what the schedule means

| You write | What v1.1.1 does |
|---|---|
| `30m` | Repeats every 30 minutes |
| `in 30m` | Runs once, in 30 minutes |
| `every day at 9am` | Runs daily at 9:00 |
| `0 9 * * *` | Runs daily at 9:00 |
| `9am`, `@daily`, `every 10s` | Refused with an error |

The first row is a trap. The [Hermes troubleshooting page](https://hermesagent.com/docs/guides/cron-troubleshooting) still says `30m` runs once. It doesn't, so a reminder written that way keeps coming back.

### Set the timezone, then restart

Without a timezone setting, Hermes uses the server's clock, which is often UTC. The Docker container was on UTC too. Set your own zone and restart the gateway:

```bash
hermes config set timezone Europe/Istanbul
hermes gateway restart
```

In Docker, run `docker compose exec hermes hermes config set timezone Europe/Istanbul`, then `docker compose restart`.

Don't skip the restart. We changed the zone from Istanbul to Tokyo without one and created a job for 00:49. `cron list` first showed 00:49 Tokyo time. The gateway still used Istanbul time, so it moved the job to 00:49 there, six hours later. This is a [known issue](https://github.com/NousResearch/hermes-agent/issues/54260).

**Jobs you already had can run once more at the old time,** even after the restart. Ours ran at the old hour and then switched to the new zone. To switch right away, pause and resume the job:

```bash
hermes cron pause morning-report
hermes cron resume morning-report
```

`Next run` should now end in your own offset, such as `+03:00`. Saving the same schedule again with `cron edit` did not change it.

For a single job in another zone, add `--timezone Asia/Tokyo` when you create it.

### Intervals drift

Hermes checks for due jobs about once a minute, and an interval counts from the previous run. In a 20-minute test, `every 5m` ran every six minutes, while `*/5 * * * *` ran every five. Use a cron expression when the clock time matters. Don't count on one-minute jobs: both `every 1m` and `* * * * *` ran only every two minutes in that test.

## It was missed while Hermes was off

We stopped the gateway for seven minutes while four jobs came due:

| Job | After the restart |
|---|---|
| Repeating | Ran once, late, to catch up |
| Repeating, with `--catch-up off` | Skipped the missed runs |
| One-time reminder | **Never ran, and disappeared from the list** |
| One-time reminder, with `--catch-up on` | Ran late |

Without `--catch-up on`, a one-time job is normally dropped when it is more than two minutes late. It leaves a `missed` row in `hermes cron runs`, but no message is sent. For a reminder that matters, create it like this:

```bash
hermes cron create "in 2h" "Remind me to renew the domain" --name domain --catch-up on
```

`hermes pause`, which stops all jobs at once, can also drop a one-time job that comes due during the pause, according to [an open bug report](https://github.com/NousResearch/hermes-agent/issues/153683). We did not test that one.

## It works by hand but not on schedule

Our test script called a program that was on the terminal's `PATH` but not on the gateway's. The scheduled run failed with `command not found`. `hermes cron run` on the same job succeeded.

So a manual run is not proof. Set the path inside the script, using the folder your program is in:

```bash
#!/bin/bash
export PATH="$HOME/tool:$PATH"
mytool
```

With that line, the scheduled run worked. The other differences we saw:

- Variables exported in your terminal were empty in the scheduled run. A test variable we saved in `~/.hermes/.env` was there. Model keys and other secrets Hermes manages are kept from scripts, according to its [docs](https://hermesagent.com/docs/user-guide/features/cron).
- Scripts start in `~/.hermes/scripts`, not in your project folder.
- Scripts have to be in that folder. `--script /tmp/x.sh` was refused when we created the job.

To test the real thing, create a copy of the job with `--repeat 1` and a schedule of `every 1m`. The copy does everything the real job does, so only do this if running it twice is safe. Wait two or three minutes, then look at `hermes cron runs`. A scheduled run says `source=builtin`. A manual one says `source=direct`.

## It times out

Several limits can stop a job. These are the ones we hit:

| Limit | Default | What you see | Setting |
|---|---|---|---|
| A command the agent runs | 180 seconds | `Command timed out after 180s`, but only the agent sees it | `terminal.timeout` |
| A script attached to the job | 1 hour | `Script timed out after ...` | `cron.script_timeout_seconds` |
| A local model that doesn't answer | 900 seconds per try | `Provider has been unresponsive` | `agent.local_stream_stale_timeout` |

Our run with the silent local model failed after five tries. At the default, that could hold a job for over an hour. Cloud models have their own, shorter limit, starting at 180 seconds. If you see this message with one, check the provider or switch models.

**The first one hides.** Our 250-second command was stopped at 180 seconds. The stand-in model replied anyway, and Hermes recorded the run as `ok`. A real model may mention the timeout or try again, but the status won't tell you.

Raise the limit:

```bash
hermes config set terminal.timeout 600
```

The next scheduled run finished the same command, without a restart. For anything longer than 10 minutes, use a [script job](https://hermesagent.com/docs/user-guide/features/cron#no-agent-mode-script-only-jobs) instead.

Then make failures visible. Add this to the job's prompt:

```text
If any command fails or times out, start your reply with [CRON_FAILURE]
on a line of its own, then say what went wrong.
```

When a reply started that way, Hermes marked the run as failed and saved the reason. This depends on the model following the instruction.

**`HERMES_CRON_TIMEOUT` is probably not your problem.** It stops a job after 600 seconds without activity, but waiting for a command or a model counts as activity. We set it to 60 seconds, and jobs that waited 150 seconds for either one still finished.

## The model key is refused

With a wrong model key, the scheduled run failed with `HTTP 401: invalid api key`. We saved the right key, and the next scheduled run worked without a restart:

```bash
hermes config set model.api_key YOUR_KEY
```

That fits a custom endpoint like the one we tested. For other providers, run `hermes model` and sign in again.

## It runs but sends nothing

Jobs created in the terminal save their result to a file and send it nowhere. `hermes cron list` shows this as `Deliver: local`. To get a message, set a target:

```bash
hermes cron edit morning-report --deliver telegram
```

The app has to be connected, and it needs a home channel, such as `TELEGRAM_HOME_CHANNEL` in `~/.hermes/.env`. You can also name the chat: `--deliver telegram:123456`. For Slack, see our [Hermes Slack setup](/blog/configuring-hermes-to-use-slack/). If the Telegram bot doesn't answer at all, see [Hermes Telegram not working](/blog/hermes-agent-telegram-not-working/).

Hermes accepts any target when you create the job, even a typo like `telegrm`. The mistake shows up only when the job runs, as `blocked_config`. The model is not called, so the work isn't done either.

Two cases show `ok` and no warning:

- **`--deliver origin` on a job made in the terminal.** There is no chat to answer. If no app has a home channel either, `hermes cron runs` says `not delivered: no target`.
- **The agent replied `[SILENT]`.** Hermes tells every job it can do that when there is nothing new to report. Check the saved output.

## Its command is blocked

Nobody is there to approve a risky command during a scheduled run, so Hermes refuses it. Our `rm -rf` test failed with:

```text
Every tool call in this run was refused before it ran
```

The best fix is to put that one step in a script you have checked and run it as a script job. `hermes config set approvals.cron_mode approve` also works, but it allows risky commands in **every** scheduled job. With it on, our test folder was deleted without a question.

If any other tool call in the same run goes through, the run can still count as `ok`, according to the [Hermes docs](https://hermesagent.com/docs/user-guide/features/cron#declaring-a-failed-run).

## Docker: permission denied

If `jobs.json` belongs to root, no job runs. `hermes cron status` prints `Cron store is NOT writable`, followed by a long Python error. Changing the file with `sudo` on the host can cause this.

With the setup from our [Compose guide](/blog/hermes-agent-docker-compose/), a restart repaired the ownership:

```bash
docker compose restart
```

Manage jobs with `docker compose exec hermes hermes cron ...` instead of editing the file. Jobs created that way had the right owner.

## Get told when jobs stop

`hermes cron status` exits with 0 even when nothing is running your jobs, so don't use it in a monitoring script. `hermes cron doctor` exits with 1 when a repeating job failed, wasn't delivered or is more than 15 minutes overdue. Run it from the system's own cron, not from a Hermes job, because a stopped gateway can't report itself. Give the full path, since plain `hermes` was not found with cron's short `PATH`:

```bash
$HOME/.local/bin/hermes cron doctor
```

**It doesn't watch one-time jobs.** After several of ours had run once and failed, it still said `found no issues` and exited with 0. Check those with `hermes cron runs`.

It also exits with 1 after a late catch-up run, until the next run is on time.

## Is it safe to restart the gateway?

It depends on how Hermes is installed. Check `hermes cron runs` for a `running` row first.

- **Normal Linux install:** yes, in our test. While a job was running, `hermes gateway restart` refused and named the job. With `--yes`, it waited for the job to finish, then restarted. The job completed normally. The [Hermes docs](https://hermesagent.com/docs/user-guide/features/cron) say this protection needs a user session that stays on, which is what linger provides.
- **Docker:** no. `docker compose restart` stopped the running job, and Hermes recorded it as `failed`, `interrupted`. The job ran again at its next scheduled time, from the start.

## What this test did not cover

- macOS, Windows and ARM.
- Real models. Ours sent fixed replies, so we can't say how often a real one reports a timeout or uses `[CRON_FAILURE]`.
- Real messages to Telegram, Slack or Discord.
- Jobs you create by asking in a chat, and Hermes Desktop.
- Clock changes for summer time. There is [an open report](https://github.com/NousResearch/hermes-agent/issues/119969) of jobs running an hour off when no timezone is set.
- Runs longer than about five minutes. The 900-second and one-hour defaults come from the Hermes code and docs; we lowered both to 60 seconds to test them.

Before you change a lot of jobs, make a copy. The [Hermes backup and restore guide](/blog/hermes-agent-backup-and-restore/) shows how, and scheduled jobs are included.

Running OpenClaw instead? Its scheduler has other traps. See [OpenClaw cron job not working](/blog/openclaw-cron-not-working/).
