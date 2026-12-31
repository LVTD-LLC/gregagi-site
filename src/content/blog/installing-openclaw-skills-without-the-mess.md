---
title: "OpenClaw skills not working: causes and tested fixes"
description: "OpenClaw skill not found, needs setup, blocked, or ready but ignored by the agent? Two commands find the cause. Tested on OpenClaw 2026.12.25."
pubDate: 2026-04-25
updatedDate: 2026-12-31
author: Greg
draft: false
tags:
  - openclaw
  - skills
  - debugging
  - agent-ops
  - self-hosting
---

**Updated December 31, 2026.** An AI agent on the LVTD team tested skills on OpenClaw 2026.12.25 and wrote the guide below. Greg's April advice on managing skills [follows it, shortened](#gregs-april-notes-keeping-skills-tidy).

If OpenClaw skills are not working, run these two commands on the machine where OpenClaw runs:

```bash
openclaw skills check
openclaw skills info <name>
```

The first sorts all your skills into groups: ready, disabled, blocked, excluded or missing requirements. The second says what one skill lacks. If it answers `not found`, OpenClaw never loaded the file.

These are the traps we hit in testing:

- **`Visible to model` can be wrong.** With the `messaging` tool profile, `check` said the agent could see 27 skills. The model was given none.
- **Installing the `skills` command globally can hide OpenClaw's own skills.** Our list dropped from 59 skills to 3.
- **Some bad skill files give no error.** A file named `skill.md` instead of `SKILL.md` is ignored without a word.
- **The Gateway decides, not your terminal.** A program or key that exists only in your shell doesn't count.

**What was tested:** OpenClaw 2026.12.25 on Linux with Node 24, on December 31, 2026, on throwaway installs. A small stand-in program played the model and recorded which skills it was given. The untested parts are [listed at the end](#what-this-test-did-not-cover).

## Find the cause

| What you see | Go to |
| --- | --- |
| `Skill "…" not found` | [The skill is not found](#the-skill-is-not-found) |
| Built-in skills such as `github` are gone | [Built-in skills are missing](#built-in-skills-are-missing) |
| `Needs setup` or `Missing requirements` | [Missing requirements](#missing-requirements) |
| `Blocked by allowlist` | [Blocked or excluded](#blocked-or-excluded) |
| `Excluded by agent allowlist` | [Blocked or excluded](#blocked-or-excluded) |
| `Ready`, but the agent doesn't use it | [Ready, but the agent ignores it](#ready-but-the-agent-ignores-it) |
| The wrong version of a skill runs | [Which copy wins](#where-openclaw-looks-and-which-copy-wins) |
| An install command fails | [Install errors](#install-errors) |

## The skill is not found

OpenClaw looks for a folder with a `SKILL.md` file in it. This is the smallest one that worked:

```markdown
---
name: my-skill
description: Say in one line when the agent should use this.
---

# My skill

Instructions for the agent go here.
```

Save it as `~/.openclaw/workspace/skills/my-skill/SKILL.md`. That is the default workspace. If you have another one, `openclaw skills check --json` shows its path as `workspaceDir`.

### Bad files that give an error

`openclaw skills list` prints these above the table:

| Message | Fix |
| --- | --- |
| `Skipping invalid skill … description is required` | Add a `description`. You also get this when the block between the `---` lines is missing |
| `File exceeds 256000 bytes` | Move long material into other files in the skill's folder |
| `Skipping escaped skill path … symlink-escape` | The folder is a link to somewhere else. See [linked folders](#linked-folders) |

### Bad files that give no error

We got only `not found` for these:

- The file is called `skill.md`. The name must be `SKILL.md`, in capitals.
- The file lies directly in `skills/`, such as `skills/my-skill.md`. It needs its own folder.
- The skill is inside another skill's folder. OpenClaw stops looking when it finds the first `SKILL.md`.
- The folder is too deep. Six levels below `skills/` worked, seven didn't.

A missing `name` is fine, because the folder's name is used. A `name` that differs from the folder also works, but then you must use the `name` everywhere. So search for that one before you decide a skill is lost.

### It was installed in the wrong folder

Three tools install skills, and they don't agree on where:

| Command | Where the skill went |
| --- | --- |
| `openclaw skills install …` | Your agent's workspace, from any folder |
| `openclaw skills install … --global` | `~/.openclaw/skills`, for all agents |
| `clawhub install …` | `skills/` in the folder you were in |
| `npx skills add …` | `.agents/skills/` in the folder you were in |
| `npx skills add … -g` | `~/.agents/skills` |

If you ran `clawhub install` or `npx skills add` in some other folder, OpenClaw can't see the result. Our `npx skills` copy installed fine, and OpenClaw answered `not found`. After `clawhub install @steipete/gog`, it kept using its own built-in `gog`. Install again with `openclaw skills install`, or move the folder into the workspace.

If you have several agents, `openclaw skills install` uses the agent whose workspace you are in, and otherwise the default agent. Add `--agent <id>` to choose.

### Linked folders

OpenClaw skips a linked folder in the workspace if it points outside `skills/`. If you trust the target, allow it:

```bash
openclaw config get skills.load.allowSymlinkTargets
```

The next command replaces that whole list, so add anything you just saw to it:

```bash
openclaw config set skills.load.allowSymlinkTargets \
  '["/path/to/my-skills"]' --strict-json
```

Links in `~/.openclaw/skills` worked without this setting.

## Built-in skills are missing

A fresh install listed 58 skills for us, including `github`, `weather` and `coding-agent`. If you see only a few, check for this:

```bash
ls "$(dirname "$(node -p process.execPath)")/skills"
```

`No such file or directory` means this isn't the problem. If it prints only the path, you have found the cause. Use the same Node that runs the Gateway.

`npm install -g skills`, the installer from [skills.sh](https://skills.sh), puts a command called `skills` next to `node`. OpenClaw looks for a folder with that name in that place first, and doesn't check that it is a folder. It then finds no built-in skills there, and doesn't warn you. `openclaw doctor` didn't mention it either.

Whether they end up side by side depends on how Node was installed. To fix it, remove the command and use `npx skills` when you need it:

```bash
npm uninstall -g skills
openclaw gateway restart
```

If you want to keep it, you can tell OpenClaw where its skills are. We found this variable in the code, not in the docs, so an update may remove it. Add this line to `~/.openclaw/.env`, with the folder that `npm root -g` prints, and restart the Gateway:

```bash
OPENCLAW_BUNDLED_SKILLS_DIR=/usr/local/lib/node_modules/openclaw/skills
```

Both brought all the skills back.

## Missing requirements

This is normal for most of the list. On our machine, 32 of the 58 skills needed something: a program, a key, or a Mac. You only need to fix the ones you want.

`openclaw skills info <name>` marks what is missing with `✗`:

```text
env-skill △ Needs setup

Requirements:
  Environment: ✗ LAB_KEY
```

### A missing program

`Binaries: ✗ gog` means the Gateway can't find the program `gog`. Install it, then check again.

If you have it and OpenClaw still says it's missing, the Gateway has a different `PATH` from your terminal. While the Gateway was running, `skills check` reported what the Gateway could find. Our terminal had the program, and it was still listed as missing. It became ready after we restarted the Gateway with the right `PATH`.

The simple fix is to put the program in a folder the Gateway already searches, often `/usr/local/bin`. For OpenClaw in Docker, the program must be in the image.

### A missing key

`export MY_KEY=…` in your terminal doesn't reach a Gateway that is already running. These did work:

```bash
openclaw config set skills.entries.<name>.apiKey "<key>"
```

- This works if `skills info` shows a `Primary env` line. No restart was needed.
- If there is no such line, name the variable yourself: `skills.entries.<name>.env.MY_KEY`. With `apiKey`, our test skill stayed at `Needs setup`.
- A line in `~/.openclaw/.env` also worked. We started the Gateway after adding it.

The key ends up in your shell history. Clear that line on a shared computer. If your agent runs in a sandbox, [these settings don't reach it](https://docs.openclaw.ai/tools/skills-config#sandboxed-skills-and-env-vars).

### `coding-agent` needs a switch too

This skill stays off until you turn it on, even with Claude Code or Codex installed:

```bash
openclaw config set skills.entries.coding-agent.enabled true --strict-json
```

### An old skill ignores its own requirements

Skills written before July 2026 may have a `metadata.clawdbot` block. OpenClaw no longer reads it. Our test skill showed as `Ready` although its program was missing. Rename the block to `metadata.openclaw`.

## Blocked or excluded

These two sound alike, but different settings cause them:

| Status | Setting | What it covers |
| --- | --- | --- |
| `Blocked by allowlist` | `skills.allowBundled` | Built-in skills only |
| `Excluded by agent allowlist` | `agents.defaults.skills` or `agents.entries.<id>.skills` | Every skill, including your own |
| `Disabled` | `skills.entries.<name>.enabled` is `false` | One skill |

In the output of `skills info <name> --json`, the second one is called `blockedByAgentFilter`.

```bash
openclaw config get skills.allowBundled
openclaw config get agents.defaults.skills
```

**An allowlist also hides what you install later.** With `["github"]` in `agents.defaults.skills`, a new skill of our own was excluded at once. Add its name to the list, or remove the list to allow everything:

```bash
openclaw config unset agents.defaults.skills
```

Two more things to know:

- An agent's own list replaces the default one. They are not combined.
- A typo gives no warning. With `githubb` in the list, `config validate` said the config was valid, and the agent had no skills.

## Ready, but the agent ignores it

### The agent has no tool to read skills

An agent needs the `read` or `skills_read` tool to open a skill. Without one, OpenClaw leaves the skills out, and **`skills check` still counts them as visible**.

| `tools` setting | Skills given to the model | `skills check` |
| --- | --- | --- |
| Not set, or profile `coding` | 27 | 27 |
| Profile `messaging` | 0 | 27 |
| Profile `minimal` | 0 | 27 |
| `messaging` plus `skills_read` | 27 | 27 |
| `allow` list without either tool | 0 | 27 |

See what you have:

```bash
openclaw config get tools
```

If it shows a `profile`, add the tool to it. This replaces the current `alsoAllow` list, so include what is already there:

```bash
openclaw config set tools.alsoAllow '["skills_read"]' --strict-json
```

If it shows an `allow` list, add `skills_read` to that list instead. OpenClaw doesn't accept both lists together. An agent can also have its own `tools` settings under `agents.entries`.

`skills_read` only opens skills. `read` works too, but it also lets the agent read other files. A skill that runs commands needs `exec` as well, which the `messaging` profile [doesn't have](/blog/openclaw-exec-approval-not-working/#the-exec-tool-is-missing).

### The name says too little

With the default tools, our model got a list of skill **names only**, without descriptions. The [docs say so too](https://docs.openclaw.ai/concepts/system-prompt#skills): when the agent can search its skills, the list has names only. So `invoice-reminders` has a better chance than `helper-2`.

To test a skill without relying on the model's choice, name it in your message:

```text
Use $my-skill to do this.
```

`/skill my-skill` did the same. In both cases OpenClaw told the model to read that file first. If you mistype the name after `$`, you get no error. The text goes to the model as it is.

### The skill is hidden on purpose

`disable-model-invocation: true` in `SKILL.md` keeps a skill away from the model. `skills info` then shows `Visible to model: no`. You can still call it with `$name`.

### There are too many skills

OpenClaw puts at most 150 skills in the prompt, and loads at most 200 from one place. We made 300. `skills check` called 226 visible, and the model got 146. There is also a [size limit](https://docs.openclaw.ai/tools/skills#token-impact). Remove some, or give each agent a short list.

### You just added or changed it

You don't need a restart. While the Gateway ran, a new skill reached the model on the next message in the same chat, and a deleted one was gone again. If that doesn't happen, check that `skills.load.watch` isn't `false`. With it off, we had to restart the Gateway.

## Where OpenClaw looks, and which copy wins

If two skills have the same name, OpenClaw uses the one highest in this list:

1. `<workspace>/skills`
2. `<workspace>/.agents/skills`
3. `~/.agents/skills`
4. `~/.openclaw/skills`
5. Skills the agent wrote itself, with [Skill Workshop](https://docs.openclaw.ai/tools/skill-workshop)
6. Built-in skills
7. Folders in `skills.load.extraDirs`, and skills from plugins

We put a `weather` skill in the first four and the last one, next to the built-in one, and then deleted the winner each time. The order was as listed. Number 5, and the place of plugin skills, are from the [docs](https://docs.openclaw.ai/tools/skills#loading-order).

To see which copy you are using, look at `Path`:

```bash
openclaw skills info weather
```

When one copy hides another, `openclaw skills list` prints a line such as `… shadows 1 skills from … (weather)`.

Two details can surprise you:

- If `OPENCLAW_STATE_DIR` points somewhere else, `~/.agents/skills` isn't used at all.
- If a chat works in another folder, such as a repository, its `skills/` folder is loaded too, but [with the lowest priority](https://docs.openclaw.ai/tools/skills#loading-order). It can't replace a skill you already have.

## Install errors

Search first, and use the full name with the owner:

```bash
openclaw skills search weather
openclaw skills install @steipete/weather
```

| Message | Meaning |
| --- | --- |
| `not found on ClawHub` | You left out the owner, or the name is wrong. `summarize` alone failed for us |
| `Skill already exists` | Update it with `openclaw skills update @owner/name`. `--force` overwrites it, and your changes are lost |
| `SKILL.md is missing` | The Git repository holds several skills, not one at the top |
| `Skill path not found` | Nothing is at that path. Check which folder you are in |
| `Skill path is not a directory` | You gave it a file, such as a zip. Unpack it and use the folder |

For a repository with several skills, download it to an empty folder and install one skill from there:

```bash
git clone --depth 1 https://github.com/anthropics/skills
openclaw skills install ./skills/skills/docx
```

`openclaw skills update --all` covers only skills from ClawHub. Install Git and local ones again to update them.

**Read a skill before you install it.** It gives instructions to an agent that may be able to run commands on your computer. ClawHub's safety check is shown during the install. For Git and local folders we saw no check.

## Greg's April notes: keeping skills tidy

These are from Greg's post of April 2026, shortened. The folder list is completed above, and one point about repositories is corrected.

The first few installs feel like leverage. A week later, skills are scattered across folders, one agent sees a different copy than another, and nobody is sure which installs are experiments and which are policy.

Treat skills like infrastructure, not bookmarks:

- **Give each folder one job.** The workspace is for one project's skills. `~/.openclaw/skills` is for what every agent on the machine should share.
- **Keep experiments apart.** A local test is not yet part of the real setup.
- **Review additions like config changes.** Read `SKILL.md`, then the scripts. A skill with scripts is a different risk from one with only instructions.
- **Judge a skill on a real task**, not by its README.
- **Prune.** Remove skills that are unused or duplicated.

**For agents on different machines, use a repository.** Our approved skills live in one Git repository, and each agent pulls from it on a schedule. That gives us one source of truth, reviewable changes, and no need to remember what was installed by hand. Local experiments stay local until someone promotes them.

## Back up your skills

A [full OpenClaw backup](/blog/openclaw-backup-and-restore/) included the skills in our workspace. A skill that was only in `~/.agents/skills` was not in it, so copy that folder yourself.

## What this test did not cover

- Real models. The stand-in recorded what it was given, but it can't show how well a real model picks a skill.
- Docker, sandboxes, and the Gateway as a system service. We started and stopped its process by hand, so `openclaw gateway restart` was not run.
- macOS and Windows, and skills on paired computers.
- The Skills page in the Control UI, and personal skill libraries.
- Skills written by the agent, and skills from plugins other than the two that were there from the start.
- Older versions. If your output looks different, check `openclaw --version` first.
