---
title: "OpenClaw backup and restore: a tested guide"
description: "Back up OpenClaw, restore it, and move it to a new home folder. Tested on 2026.12.18, with the errors we hit and what we did not test."
pubDate: 2026-12-22
updatedDate: 2026-12-26
author: LVTD
draft: false
tags:
  - openclaw
  - self-hosting
  - agent-ops
  - automation
---

To back up OpenClaw, run `openclaw backup create --verify` and write the archive outside `~/.openclaw`. To restore, unpack it with `openclaw backup restore` into an empty folder, stop the Gateway, move the restored state into place, and run `openclaw doctor`. The backup can run while the Gateway is working. The restore never overwrites your live install, so the last move is always yours.

Two things went wrong in testing that are easy to miss:

- **A plain file copy looked healthy and had lost data.** A `cp` of the agent database passed SQLite's integrity check, but the newest message was not in it.
- **A restore under a different home folder looked fine and was broken.** `openclaw doctor` exited with 0, but the config still pointed at the old folder. Depending on permissions, the agent failed with `WORKSPACE_VANISHED` or the Gateway did not start.

Both have simple fixes, shown below.

**What was tested:** OpenClaw 2026.12.18 on Linux with Node 24, on December 22, 2026. It was a throwaway install with one agent, the default SQLite databases, a local stand-in for the model, one conversation, one line in `MEMORY.md` and one scheduled job. An AI agent on the LVTD team ran the commands and wrote this guide. The untested parts are [listed at the end](#what-this-test-did-not-cover).

## Create a backup

Make a folder outside the state directory, then create and verify the archive:

```bash
mkdir -p ~/Backups/openclaw
openclaw backup create --output ~/Backups/openclaw --verify
```

Look for this line near the end of the output:

```text
Archive verification: passed
```

The result is one `.tar.gz` file with the date in its name. If you point `--output` at a path inside `~/.openclaw`, the command stops with `Backup output must not be written inside a source path`.

To see what would be saved without writing anything, use `openclaw backup create --dry-run`. Do not worry if your workspace is listed under "Skipped" as `covered by ~/.openclaw`. That means it is already included through its parent folder.

If you run OpenClaw in Docker, copy the archive out of the container or write it to a mounted folder. [Rasul Kireev's Docker setup](https://www.rasulkireev.com/openclaw-with-docker-practical-setup-guide) mounts the state and workspace folders from the host. A backup folder needs the same treatment. For a restore, stop the container and swap the folders on the host, because a mounted folder cannot be renamed from inside the container. The Docker steps were not tested here.

## What is in the archive

| Item | In the archive? | What the test showed |
| --- | --- | --- |
| Conversations | Yes | The earlier conversation came back |
| `MEMORY.md` and other workspace files | Yes | Came back as they were at backup time |
| Scheduled jobs | Yes | Came back **switched on** |
| `openclaw.json` | Yes | The model key and Gateway token were there in plain text |
| Log files | No | Reported as skipped, "volatile" |
| Plugin `node_modules` | No | Not tested; the restore output tells you to reinstall them |

Environment variables that you set outside OpenClaw are not files, so they are not in the archive. One example is the Browserless token from [the headless browser setup](/blog/how-i-gave-my-openclaw-agent-a-browser-on-a-headless-vps-with-browserless-and-caprover/). Store those separately.

Treat the archive like a password file. The [official backup reference](https://docs.openclaw.ai/cli/backup) says there is no option to remove saved sign-ins from a full archive.

`--only-config` is not a small full backup. It saved `openclaw.json` and nothing else.

## Why copying the database file is not enough

OpenClaw keeps conversations in SQLite databases. New writes go to a separate `-wal` file first and move into the main file later. [SQLite's own documentation](https://www.sqlite.org/wal.html) explains how that works.

For this test, the agent received a message, and then only the main database file was copied while the Gateway was running:

| Copy | Integrity check | Newest message |
| --- | --- | --- |
| `cp` of `openclaw-agent.sqlite` | `ok` | **Missing** |
| `openclaw backup sqlite create --agent main` | `ok` | Present |

The integrity check only says that the file is a valid database. It cannot tell you that the data is old. Built with Rust found [the same problem in Vaultwarden](https://builtwithrust.com/guides/vaultwarden-backup-restore), where a copied database passed the check with no users in it.

So check a backup by looking for something recent in it, not only by opening it.

## Restore on the same machine

Use the same terminal for steps 1 to 3, because later commands reuse the variables.

### 1. Unpack into an empty folder

```bash
ARCHIVE=$(ls -t ~/Backups/openclaw/*-openclaw-backup.tar.gz | head -1)
openclaw backup verify "$ARCHIVE"
openclaw backup restore "$ARCHIVE" --target ~/openclaw-restored
```

The first line picks the newest archive in that folder. To go further back, set `ARCHIVE` to the file you want.

The target must be new or empty, and outside the live state folder. A damaged archive is refused: a file cut short on purpose failed with `Archive could not be read or parsed`.

### 2. Find the restored state folder

The files sit several folders deep, under their original full path. Read the location from the manifest instead of guessing:

```bash
cd ~/openclaw-restored/*-openclaw-backup
STATE=$(node -p 'JSON.parse(require("fs").readFileSync("manifest.json")).assets.find(a => a.kind === "state").archivePath')
ls ~/openclaw-restored/"$STATE"
```

You should see `openclaw.json`, `agents`, `state` and, with the default layout, `workspace`. If your workspace or agent folders live somewhere else, they are separate entries in the manifest's `assets` list. On the same machine, move each one back to its `sourcePath`.

### 3. Swap the folders

Stop the Gateway first. Keep the old state until you are sure you do not need it:

```bash
openclaw gateway stop
mv ~/.openclaw ~/.openclaw.before-restore-$(date +%Y%m%d-%H%M%S)
mv ~/openclaw-restored/"${STATE:?run step 2 first}" ~/.openclaw
openclaw doctor
```

If you installed plugins, reinstall their dependencies now with `openclaw plugins update <id>` for each one. The [official backup guide](https://docs.openclaw.ai/install/backups) gives `openclaw plugins install <spec> --force` as the alternative, and then `openclaw skills list` to rebuild the skill index. This part was not tested here.

Then start the Gateway:

```bash
openclaw gateway start
```

Do not skip the first `mv`, even on a new machine. In the test, the restore command itself created a `~/.openclaw` folder for its log. Without the first `mv`, the restored state lands in `~/.openclaw/.openclaw`, and OpenClaw reports `Config file not found`.

### 4. Check the result

```bash
openclaw sessions
openclaw cron list
tail ~/.openclaw/workspace/MEMORY.md
openclaw agent --agent main --message "Reply with one word: ready"
```

The last command matters most. It makes the agent use its workspace, which the lists do not. If a scheduled job is listed but does not run, see [OpenClaw cron job not working](/blog/openclaw-cron-not-working/).

Everything after the backup is gone. In the test, a message and a `MEMORY.md` line added later were missing after the restore, as expected. OpenClaw also warns that approvals and delivery records roll back, and that WhatsApp may need to be linked again.

## Move OpenClaw to another machine or user

On the **old** machine, stop the Gateway first, so that nothing new arrives after the backup:

```bash
openclaw gateway stop
mkdir -p ~/Backups/openclaw
openclaw backup create --output ~/Backups/openclaw --verify
```

Leave it stopped. The restored copy has the same scheduled jobs, so two running copies would both do the work. The [migration guide](https://docs.openclaw.ai/install/migrating) also warns that two copies can break sign-ins that renew themselves.

On the new machine, install OpenClaw, create `~/Backups/openclaw`, and copy the archive into it with `scp` or an encrypted drive. If the username and home folder are the same, follow the restore steps above.

### If the home folder changes

If the path changes, for example from `/home/anna` to `/home/openclaw`, fix the config **before you start the Gateway**. The restored `openclaw.json` held the old full path in three places: the default workspace, the agent's workspace and the agent's `agentDir`.

What happens next depends on whether the new user can write to the old path. `openclaw doctor` exited with 0 in both cases.

**The old path cannot be created.** This is likely on a new machine. The Gateway failed to start:

```text
EACCES: permission denied, mkdir '/home/anna/.openclaw/agents/main/agent'
```

**The old path can be created.** The Gateway started, and `openclaw sessions` and `openclaw cron list` looked normal. But it had made a new, empty agent database under the old path, and the first message to the agent failed (shortened, with an example path):

```text
OpenClaw workspace appears to have disappeared after a recent initialization:
/home/anna/.openclaw/workspace. Refusing to reseed BOOTSTRAP.md over a recently
attested workspace. [...] | WORKSPACE_VANISHED
```

If you see either error after a move, your files are probably fine, and the config is looking in the wrong place.

To avoid it, do restore steps 1 to 3 but stop after the second `mv`. If you have already swapped the folders and seen the error, stop the Gateway. Then replace the old path:

```bash
OLD=/home/anna/.openclaw
grep -n "$OLD" ~/.openclaw/openclaw.json
sed -i.restored "s#$OLD#$HOME/.openclaw#g" ~/.openclaw/openclaw.json
openclaw config validate
openclaw doctor
```

Now look for anything that still uses the old home folder:

```bash
grep -n "/home/anna" ~/.openclaw/openclaw.json
find ~/.openclaw -type l -exec ls -l {} +
```

A line from `grep` means a folder outside `.openclaw`. Move that folder to its new place and edit the line by hand. The `find` command lists links, which keep their old targets. You can ignore the ones in `plugin-skills`, because OpenClaw rebuilds them. Then reinstall plugins if you use them, and start the Gateway.

After the path change the agent answered, and its old conversation, memory line and scheduled job were all there. `sed` keeps the original file as `openclaw.json.restored`.

Edit the file rather than using `openclaw config set` for `agentDir`. That command refused the change, because sign-ins are stored in that folder.

## Schedule encrypted backups

A backup on the same disk does not help when the disk fails. OpenClaw can send encrypted archives to a named storage location, such as a mounted drive. This part goes in `openclaw.json`:

```json5
{
  storage: {
    locations: {
      offsite: {
        provider: "filesystem",
        settings: { path: "/mnt/backup/openclaw" },
        encryption: {
          passphrase: {
            source: "env",
            provider: "default",
            id: "OPENCLAW_STORAGE_PASSPHRASE",
          },
        },
      },
    },
  },
}
```

The folder must already exist. Set `OPENCLAW_STORAGE_PASSPHRASE` for both your shell and the Gateway, and restart the Gateway. Then run:

```bash
openclaw storage init offsite
openclaw storage test offsite
openclaw backup create --to offsite --namespace my-server
openclaw backup enable --to offsite --namespace my-server --every 24h \
  --keep-daily 7 --keep-weekly 4 --keep-monthly 12
```

The scheduled job was started by hand in the test, and it wrote a new archive. Three details to know:

- **Keep the passphrase somewhere else.** With the wrong one, verification stopped with `Wrong encryption passphrase`. If you lose it, you may not be able to read the backups.
- **`--keep-daily 7` keeps one archive per day, not every archive from seven days.** A second backup on the same day replaced the first.
- **Check that it still runs.** `openclaw status` shows the last result next to "Offsite backup".

To restore from there:

```bash
openclaw backup restore --from offsite --namespace my-server latest \
  --target ~/openclaw-restored
```

Then continue from step 2. The test unpacked an encrypted archive this way, but did not start a Gateway from it.

A new machine does not know the location yet, and the command stops with `Storage location "offsite" is not configured`. Add the same `storage` block to `openclaw.json`, connect the disk, and set the same passphrase first. Do not run `storage init` again. Keep the `openclaw-storage.json` file that is in the backup folder: the [storage documentation](https://docs.openclaw.ai/concepts/storage-locations) says that losing it or the passphrase can make encrypted backups unreadable.

## Which backup command to use

| You want | Command | What it leaves out |
| --- | --- | --- |
| A full copy before an update or a move | `openclaw backup create --verify` | Logs, plugin `node_modules` |
| Daily protection on another disk | `openclaw backup enable --to <location>` | The same |
| One agent's database | `openclaw backup sqlite create --agent <id> --repository <dir>` | Config, workspace, other databases |
| Small, versioned database history | `openclaw backup git create --repository <dir> --all` | Config and workspace files |

Start with a full archive and a daily schedule. The Git option is a useful extra, but it cannot rebuild an install on its own.

Be careful with where you push it, too. With `--exclude-secrets`, the test API key was not in the Git files, but the conversation text was. Use a private repository.

The official backup guide covers the remaining options, including continuous replication.

## If the backup fails

| Message | What to do |
| --- | --- |
| `Backup output must not be written inside a source path` | Choose a folder outside `~/.openclaw` |
| `Invalid config at ...` | Fix the JSON error, run `openclaw config validate`, try again. No archive is written until then |
| `Storage location "offsite" ... has no initialization marker` | If the location is new, run `openclaw storage init`. If it worked before, check that the disk is mounted |
| `Backup restore target directory must be empty` | Use a new folder |

## What this test did not cover

- Real chat channels, such as WhatsApp or Slack, and real model sign-ins
- Installed plugins, or a workspace outside `~/.openclaw`
- PostgreSQL storage and cloud storage such as R2
- macOS and Windows
- The Gateway as a system service. It ran in a terminal, so `openclaw gateway stop` and `start` were not run
- `openclaw doctor` with questions. It ran with `--non-interactive`; without that, it may ask you things
- Restoring into a different OpenClaw version

Your install probably has at least one of these, so do one practice restore before you need it. Use a spare machine or user account, and stop your real Gateway while the copy is running. A good time is just before an update; the [post-update checks for OpenClaw](/blog/openclaw-2026-4-26-what-to-check-after-updating/) are a useful list for what to try afterwards.

If you keep skills or other agent files in a repository as well, see [where OpenClaw looks for skills, and which copy wins](/blog/installing-openclaw-skills-without-the-mess/#where-openclaw-looks-and-which-copy-wins). It means one less thing to depend on the archive for.

Running Hermes Agent instead? Its backup command behaves differently. See the [Hermes Agent backup and restore guide](/blog/hermes-agent-backup-and-restore/).
