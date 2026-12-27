---
title: "Hermes Agent backup and restore: a tested guide"
description: "Back up Hermes Agent, restore it, or move it to a new machine or Docker. Tested on v1.1.1, with what the backup silently leaves out."
pubDate: 2026-12-26
author: LVTD
draft: false
tags:
  - hermes
  - self-hosting
  - agent-ops
  - docker
---

To back up Hermes Agent, run `hermes backup`. It writes one zip with your settings, keys, memories, skills, chats and scheduled jobs, and it is safe to run while Hermes is working. To restore, stop the gateway, which is the background process that runs bots and scheduled jobs, and run `hermes import <zip>`.

Four things in our tests are easy to miss:

- **Linked skills are left out.** A skill folder that was a symlink was not in the zip. The command still said `Backup complete` and exited with 0.
- **In Docker, the default backups double in size.** Each zip is saved inside the data folder, so the next backup includes it.
- **An import adds and overwrites. It does not delete.** A skill created after the backup was still there after the restore.
- **`hermes backup --quick` is not a full backup.** It skips memories and skills, and on Linux we could not restore it until we removed the gateway service.

**What was tested:** Hermes Agent v1.1.1 on Linux x86-64, both the normal install and the official Docker image, on December 26, 2026. The setup had a stand-in for the model, fake keys, a few short chats, one scheduled job and a second agent. An AI agent on the LVTD team ran the commands on throwaway machines and wrote this guide. The untested parts are [listed at the end](#what-this-test-did-not-cover).

## Create a backup

Make a private folder outside `~/.hermes` first, then write the backup there:

```bash
mkdir -p ~/hermes-backups && chmod 700 ~/hermes-backups
hermes backup -o ~/hermes-backups
```

The folder has to exist. When it didn't, Hermes ignored the trailing slash in `-o ~/hermes-backups/` and wrote a single file called `hermes-backups.zip`. The next run replaced it.

Check the last lines of the output. `Backup complete` means every file Hermes selected was saved. `Backup incomplete` means some could not be read. The zip is kept and the command exits with 1.

**Old backups are deleted.** After a complete backup, Hermes keeps the newest three `hermes-backup-*.zip` files in that folder. Use `--keep 14` for more, or `--keep 0` to keep all of them. The limit counts every backup in the folder. If a daily job keeps 14 there, a manual backup without `--keep` cuts them to three.

### Check for files it skips

Hermes does not report these two cases, so look for them yourself:

```bash
find ~/.hermes/skills ~/.hermes/memories ~/.hermes/profiles -type l
find ~/.hermes ! -readable 2>/dev/null
```

The first command lists symlinks, which are [skipped by design](https://hermesagent.com/docs/reference/cli-commands#hermes-backup). Back up the folders they point to separately. The second lists files and folders your user cannot open. Ignore names ending in `-wal` or `-shm`, which are temporary database files. A single unreadable file makes the backup incomplete, but a folder that only root could open was dropped without a word. There is [an open issue](https://github.com/NousResearch/hermes-agent/issues/158797) about this happening with files made by Docker sandboxes.

### Don't copy state.db by hand

Chats are in `state.db`, a SQLite database. We copied that one file while the gateway was running. The copy passed SQLite's integrity check, but the newest message was missing. `hermes backup`, run at the same point, had it. Built with Rust measured the same problem [with Vaultwarden's database](https://builtwithrust.com/guides/vaultwarden-backup-restore).

## What is in the zip

| Item | In the zip? |
|---|---|
| `config.yaml` and `SOUL.md` | Yes |
| API keys and tokens in `.env` | Yes, readable by anyone who has the file |
| Chats, memories, scheduled jobs | Yes |
| Skills, including file permissions | Yes, except linked ones |
| Your other agents (Hermes also calls them profiles) | Yes, with their keys |
| Earlier backups in `backups/`, and quick snapshots | No |
| The Hermes program, tools, browser profiles | No |

Hermes makes the zip readable only by your user. Keep it that way when you copy it. To store it somewhere you don't fully trust, encrypt it first:

```bash
gpg --symmetric --cipher-algo AES256 ~/hermes-backups/hermes-backup-DATE.zip
```

Replace `DATE` with the date and time in the file name, here and below. This makes a second file ending in `.gpg`. Upload only that one.

## Back up every day

Add this line with `crontab -e`:

```bash
0 3 * * * $HOME/.local/bin/hermes backup -o $HOME/hermes-backups --keep 14 >> $HOME/hermes-backups/backup.log 2>&1
```

We ran this command, with `--keep 2`, in the bare environment cron uses, though not from cron itself. Then copy the folder to another machine, because a backup on the same disk is lost with the disk.

Hermes exits with 1 for an incomplete backup and 2 if another backup is running, so a monitoring script can rely on the exit code. In both cases it leaves older backups alone.

## Restore on the same machine

Run `ls -l ~/hermes-backups` and note which zip you want. Then stop the gateway, save the current state and import:

```bash
hermes gateway stop
hermes backup -o ~/hermes-backups --keep 0
hermes import ~/hermes-backups/hermes-backup-DATE.zip
```

The `backup` line adds a new zip to the same folder. That one is your way back, so don't import it by mistake.

The import asks before it overwrites anything. For scripts, `--force` skips the question.

If the gateway is still running, nothing is changed and you get this:

```text
Import refused; no files restored: Exclusive maintenance refused:
Gateway runtime already owns profile ...
```

What to expect:

- **Hermes checks the zip first.** We damaged one on purpose. It stopped with `backup archive is damaged` and restored nothing.
- **Chats newer than the backup are gone.** Hermes prints a warning with the before and after counts.
- **Files that are not in the backup stay.** Delete unwanted skills or memories by hand.
- **The gateway starts again by itself** if it was installed as a service. Restored jobs and bots are live from that moment.

Then check the result:

```bash
hermes sessions list --all
hermes cron list
hermes -z "Reply with exactly: ok"
```

Use `--all`. Without it, chats started with `hermes -z` are hidden, and our restore looked empty when it wasn't.

## Move to a new machine

Turn Hermes off on the old machine before you make the backup. Otherwise both copies run the same jobs and use the same bot tokens. `stop` is not enough, because the service is still set to start at login.

On the **old machine**:

```bash
hermes gateway uninstall
mkdir -p ~/hermes-backups
hermes backup -o ~/hermes-backups/move.zip
scp ~/hermes-backups/move.zip you@new-machine:~/
```

`gateway uninstall` only removes the background service. Your data stays.

On the **new machine**, [install Hermes](https://hermesagent.com/docs/getting-started/installation), then:

```bash
hermes import ~/move.zip
hermes gateway install
```

On a server, check that `gateway install` reports `Systemd linger is enabled`. Otherwise Hermes can stop when you log out. Once everything works, delete `move.zip` from both machines, because it contains your keys.

In our test, the chat, memory, model key and scheduled job all worked under a different username. The job was switched on. The linked skill was missing, as expected.

**If the old machine has to keep running for a while,** skip `hermes gateway uninstall` and add `--routines-paused` to `hermes backup`. The jobs arrive paused, and the old machine's own jobs keep running. Bots are not switched off, so don't start the gateway on the new machine while both use the same bot token. When you switch over, uninstall the old gateway, then run `hermes cron resume <job>` for each job on the new machine. If they run at the wrong hour there, [check the timezone](/blog/hermes-agent-cron-job-not-working/#set-the-timezone-then-restart).

**Sign-ins may need repeating.** The zip includes `auth.json`, but the [Hermes docs](https://hermesagent.com/docs/user-guide/profiles) say Codex, Claude, xAI and Nous logins use single-use refresh tokens. If two machines share one, the first to refresh it signs the other out. We did not test this with a real login.

## Back up and restore in Docker

These commands are for the setup in our [Hermes Docker Compose guide](/blog/hermes-agent-docker-compose/), where `./data` is mounted at `/opt/data`.

```bash
docker compose exec hermes hermes backup -o /opt/data/backups/
```

The zip appears in `data/backups` on the host. Copy it to another disk from there, together with `compose.yaml` and the `.env` file next to it. Those two are not in the zip. On a new host, set `HERMES_UID` and `HERMES_GID` to your user there.

**Don't leave out `-o`.** By default, the zip goes to `/opt/data` itself, and the next backup includes it. Our almost empty install went from 1.7 MB to 3.4, 6.7, 13.4 and 25 MB in five runs. Hermes skips the `backups` folder, so there the size stayed at 1.7 MB.

To restore into a clean data folder:

```bash
docker compose stop
mv data data-before
mkdir data
cp data-before/backups/hermes-backup-DATE.zip data/restore.zip
docker compose run --rm hermes import /opt/data/restore.zip --force
rm data/restore.zip
docker compose up -d
```

Keep `data-before` until you have checked the result. If the import says `Not a valid zip file`, check who owns the zip before you give up on it. We got that error for a good zip that belonged to root. After `sudo chown "$(id -u):$(id -g)" data/restore.zip`, the same file worked.

The same zip format works in both directions. We restored a normal install into Docker, and a Docker backup into a normal install.

### Practice a restore without starting your bots

This unpacks a backup into a separate folder. It never starts the gateway, so no jobs or bots run:

```bash
mkdir restore-test
cp data/backups/hermes-backup-DATE.zip restore-test/backup.zip
docker compose run --rm --no-deps -v "$PWD/restore-test:/opt/data" hermes import /opt/data/backup.zip --force
docker compose run --rm --no-deps -v "$PWD/restore-test:/opt/data" hermes sessions list --all
```

Look for your chats in the list and your notes in `restore-test/memories`. Then delete `restore-test`, because it contains your keys.

## Quick snapshots

`hermes backup --quick` saves chats, settings, keys and scheduled jobs to `~/.hermes/state-snapshots`. It is meant for undoing a bad change. Ours did not contain memories, skills or the second agent.

You can only restore one from inside a chat, with `/backup snapshot restore <id>`. With the gateway installed as a Linux service, that failed every time:

```text
Nothing was restored: systemd gateway still owns /home/you/.hermes;
stop its systemd unit with systemctl before retrying.
```

Stopping the service first did not help. After we opened `hermes`, the service was running again. This worked:

1. Run `hermes gateway uninstall`.
2. Run `hermes`, then `/backup snapshot list` and `/backup snapshot restore <id>`.
3. Leave the chat and run `hermes gateway install`.

## Back up to GitHub

Don't commit the zip. It holds your keys and chats, and [GitHub blocks files over 100 MiB](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github). Git is useful for the parts you would want to read and compare. This needs bash or zsh:

```bash
mkdir -p ~/hermes-text && cd ~/hermes-text && git init -b main
rsync -aLR ~/.hermes/./{SOUL.md,memories,skills,cron/jobs.json} .
git add -A && git commit -m "Hermes text backup"
```

The `L` option copies the contents of linked skills, which the zip leaves out. None of our test keys ended up in the commit, but memories, skills and job prompts are private and can contain anything you told the agent. Read them before you push, and use a private repository. This is an extra copy, not something you can restore Hermes from. We did not test the push itself.

## Move only one agent

To share one agent without its keys, export it:

```bash
hermes profile export work -o work.tar.gz
```

Copy the file over, then on the other machine:

```bash
hermes profile import work.tar.gz --name work
```

The name must not be in use there yet. Add the agent's API keys again afterwards.

The [Hermes FAQ](https://hermesagent.com/docs/reference/faq#moving-a-single-profile-to-another-machine) leaves out `--name`. On v1.1.1 that fails with `unrecognized arguments`. None of our test keys were in the export, but chats and memories were, so it is not safe to publish.

## What this test did not cover

- macOS, Windows and ARM.
- Real bots, or a real Codex, Claude or Nous sign-in.
- Memory providers such as Honcho. The Hermes docs say the first import on a new machine can end as incomplete and ask you to run it again.
- Large installs. Our zips were under 5 MB, apart from the doubling test.
- Two physical machines. The move was between two user accounts on one server.
- The `scp`, cron and GitHub push steps, which depend on your setup.
- Most version pairs. In Docker, a v1.0.8 backup imported into v1.1.1 and a v1.1.1 backup into v1.0.8. Afterwards the model answered and the job was there, but we did not check the old chats.
- Resuming paused jobs after a move.

If you use OpenClaw too, its commands and traps are different. See the [OpenClaw backup and restore guide](/blog/openclaw-backup-and-restore/).
