---
title: "Hermes Agent Docker Compose: tested file, Webapp and Ollama"
description: "A Hermes Agent compose file tested on v1.1.1: file ownership, Webapp login, the .env that wins, upgrades, rollback, and Ollama's context limit."
pubDate: 2026-12-25
updatedDate: 2026-12-27
author: LVTD
draft: false
tags:
  - hermes
  - docker
  - self-hosting
  - ai-agents
---

To run Hermes Agent with Docker Compose, use the official `nousresearch/hermes-agent` image, set the command to `gateway run`, mount one folder at `/opt/data`, and pass your user ID as `HERMES_UID`. The full file is below, with the Webapp on `localhost:9120`.

Three problems in testing were easy to miss:

- **An `API_SERVER_KEY` added to the Compose file later was ignored.** Hermes had already written its own to `data/.env`, and that file wins. Only a line in the startup log says so.
- **Ollama dropped most of the prompt, and the test still passed.** With its default 4,096-token context, it cut a 9,782-token prompt to 2,050 tokens. The model still answered "ollama-ok".
- **`hermes gateway status` exits with 0 when the gateway is stopped.** Don't build a health check on it.

**What was tested:** Hermes Agent v1.1.1 on Linux x86-64 with Docker 29.4.2 and Compose 5.1.3, on December 25, 2026. An AI agent on the LVTD team ran the commands on throwaway machines and wrote this guide. The untested parts are [listed at the end](#what-this-test-did-not-cover).

## The compose file

Make a folder with a `data` directory in it, and save your user ID where Compose will find it:

```bash
mkdir -p ~/hermes/data && cd ~/hermes
printf 'HERMES_UID=%s\nHERMES_GID=%s\n' "$(id -u)" "$(id -g)" > .env
```

Save this as `compose.yaml` in the same folder:

```yaml
services:
  hermes:
    image: nousresearch/hermes-agent:v1.1.1
    container_name: hermes
    command: gateway run
    restart: unless-stopped
    shm_size: 1g
    environment:
      HERMES_UID: ${HERMES_UID:?set it in .env}
      HERMES_GID: ${HERMES_GID:?set it in .env}
    ports:
      - "127.0.0.1:9120:9120"
    volumes:
      - ./data:/opt/data
    healthcheck:
      test: ["CMD", "curl", "-fsS", "-o", "/dev/null", "http://127.0.0.1:9120/api/status"]
      interval: 30s
      timeout: 5s
      retries: 3
      start_period: 2m
```

Start it:

```bash
docker compose up -d
docker compose logs -f hermes
```

The first start took about 25 seconds after the image was downloaded. It is ready when the log shows `Hermes Gateway Starting...`. Press Ctrl+C to leave the log; Hermes keeps running. The container shows as `unhealthy` after a few minutes until you turn on the Webapp in the next step.

Why the file looks like this:

- **`v1.1.1` instead of `latest`.** You choose when to upgrade. The tags on Docker Hub start with a `v`; there was no plain `1.1.1` tag when we checked.
- **`127.0.0.1` in front of the port.** Without it, Docker publishes the port on every network interface, and [Docker's rules bypass ufw](https://docs.docker.com/engine/network/packet-filtering-firewalls/#docker-and-ufw).
- **`shm_size: 1g`.** The Hermes docs recommend it for the browser tools.
- **No `entrypoint` line.** The image's own entrypoint prepares the data folder and restarts the gateway if it crashes. We killed the gateway process, and it was back within 15 seconds.

### Why not the example in the Hermes docs?

The [Compose example in the docs](https://hermesagent.com/docs/user-guide/docker#docker-compose-example) turns on the old dashboard with `HERMES_DASHBOARD=1`. The same page calls that dashboard deprecated. When we ran the example on a new data folder with the `latest` image, which was v1.1.1 that day, the dashboard did not start:

```text
Refusing to bind dashboard to 0.0.0.0 — the auth gate engages on non-loopback binds
```

It also publishes ports 8642 and 9119 on every interface, and neither answered. The Webapp replaces that dashboard.

## Turn on the Webapp

The Webapp is Hermes Desktop in a browser. Enable it:

```bash
docker compose exec hermes hermes config set webapp.enabled true
docker compose exec hermes hermes config set webapp.host 0.0.0.0
docker compose exec hermes hermes config set webapp.port 9120
docker compose exec hermes hermes config set webapp.public_url http://localhost:9120
```

`0.0.0.0` is the address inside the container. The `ports` line still keeps it on your own machine.

Set a login, which is required with that address, and restart. The first command asks for a password:

```bash
docker compose exec hermes hermes webapp password --username admin
docker compose restart
```

Open `http://localhost:9120` and sign in. For the first 20 to 30 seconds you may see `gateway_not_ready`. That goes away when the gateway has started.

If Hermes runs on a server, forward the port over SSH from your computer and open the same address:

```bash
ssh -L 9120:127.0.0.1:9120 you@your-server
```

Don't publish 9120 to the internet with only a password. The Hermes docs recommend Nous Portal sign-in behind an HTTPS proxy for that. The [CapRover guide](/blog/deploying-hermes-on-caprover-with-codex/#exposing-the-web-interface) shows the Webapp behind an HTTPS proxy, but with a password login.

## Connect a model

For a ChatGPT or Codex subscription, sign in first, then pick the model:

```bash
docker compose exec hermes hermes auth add openai-codex
docker compose exec hermes hermes model
```

For an API key, `hermes model` is enough. Then check that it answers:

```bash
docker compose exec hermes hermes -z "Reply with exactly: ok"
```

`Hermes is not connected to any AI provider yet` means the `hermes model` step is not finished. For a local model, see [Ollama](#add-ollama) below.

## Which .env file wins

There are two files called `.env`, and they do different jobs:

| File | Who reads it | What belongs there |
|---|---|---|
| `~/hermes/.env` | Docker Compose, to fill in `${...}` in `compose.yaml` | `HERMES_UID`, `HERMES_GID` |
| `~/hermes/data/.env` | Hermes | API keys, bot tokens, `API_SERVER_*` |

A key in the first file does not reach Hermes by itself. We put `OPENROUTER_API_KEY` there, and it was empty inside the container.

If the same variable is in `environment:` and in `data/.env`, **`data/.env` wins**. The docs say the opposite about variables passed with `-e`, but on v1.1.1 we saw this with both `API_SERVER_KEY` and `API_SERVER_PORT`.

This matters for the API server, because Hermes writes a random `API_SERVER_KEY` into `data/.env` on its first start. If you add your own key to `compose.yaml` later, clients get a 401. The log explains it:

```text
Warning: API_SERVER_KEY is set in both the container environment and
/opt/data/.env — the .env value wins at runtime
```

To use the API server, edit `data/.env`. Change the existing `API_SERVER_KEY` line if you want your own key, and add:

```bash
API_SERVER_ENABLED=true
API_SERVER_HOST=0.0.0.0
```

Use a key of at least 16 characters. The docs mention 8, but the v1.1.1 startup script warns that the server refuses anything shorter than 16. Then add `"127.0.0.1:8642:8642"` under `ports` and run `docker compose up -d --force-recreate`.

## Fix "permission denied" on the data folder

Without `HERMES_UID`, everything in `data` belongs to user 10000, and `config.yaml` is readable only by that user. On the host you get `Permission denied` when you try to open it.

If you already have a folder like that, setting `HERMES_UID` fixes only half of it. Hermes changed the owner of the old files on the next start, but 631 of 732 kept the old group. This is a [known issue](https://github.com/NousResearch/hermes-agent/issues/41699). With `HERMES_UID` and `HERMES_GID` set in `.env`, fix both at once. Run this as your normal user, not as root:

```bash
docker compose stop
sudo chown -R "$(id -u):$(id -g)" data
docker compose up -d
```

Two related cases:

- **Don't use `user:` in the compose file.** The container restarted in a loop with `container started with --user 1001 (an arbitrary, non-hermes UID) — not supported`.
- **If you run Docker as root,** `id -u` is 0. Hermes ignores that and stays on user 10000. That works, and root can still read the files. Skip the `chown` above, though: when we ran it as root, Hermes started but could no longer write some of its files. To undo it, run `chown -R 10000:10000 data`.

## Add Ollama

Save this as `compose.override.yaml` next to the main file. Compose merges the two automatically:

```yaml
services:
  ollama:
    image: ollama/ollama:0.40.26
    container_name: ollama
    restart: unless-stopped
    environment:
      OLLAMA_CONTEXT_LENGTH: "64000"
    volumes:
      - ollama:/root/.ollama

volumes:
  ollama:
```

Start it, download a model and point Hermes at it:

```bash
docker compose up -d
docker compose exec ollama ollama pull qwen3.5:0.8b
docker compose exec hermes hermes config set model.provider custom
docker compose exec hermes hermes config set model.default qwen3.5:0.8b
docker compose exec hermes hermes config set model.base_url http://ollama:11434/v1
docker compose exec hermes hermes config set model.api_key none
docker compose exec hermes hermes config set model.context_length 64000
```

The last line tells Hermes the same limit you gave Ollama. Without it, Hermes assumed 262,144 tokens for this model.

Then test it. Without a GPU this can take several minutes:

```bash
docker compose exec hermes hermes -z "Reply with exactly: ollama-ok"
```

Use `http://ollama:11434`, not `localhost`. Inside the container, `localhost` is Hermes itself. With the wrong address our test command printed nothing and hung, while the error log said `Network unreachable (localhost:11434)`.

`qwen3.5:0.8b` is only small enough to prove the connection. Pick a larger model for real work. This setup runs on the CPU; a GPU needs [extra settings](https://docs.ollama.com/docker).

### Don't skip the context setting

Hermes adds a long prompt to even a short message: about 10,000 to 12,500 tokens in our tests. Ollama's default context is [4k on machines with less than 24 GB of GPU memory](https://docs.ollama.com/context-length). With that default:

| Model | What we saw |
|---|---|
| `llama3.2:1b` | Hermes printed `ollama-ok`. The Ollama log said `truncating input prompt`, `limit=2050 prompt=9782`. |
| `qwen3.5:0.8b` | Hermes reported that the server rejected the request as too large. |

The first one is the trap: the model answers, but most of its instructions and tools are gone. The Hermes docs ask for at least 64,000 tokens, and with that setting nothing was cut.

Run the test above, then check the context and look for cuts. Ollama unloads an idle model after about five minutes, and the first command shows only loaded models:

```bash
docker compose exec ollama ollama ps
docker compose logs ollama | grep "truncating input prompt"
```

The `CONTEXT` column should say 64000, and the second command should print nothing. A larger context needs more memory: `llama3.2:1b` went from 1.5 GB to 4 GB at 65,536 tokens. On a 4-core machine without a GPU, the one-line test took two to three minutes with `qwen3.5:0.8b`.

The full prompt also doesn't make a tiny model reliable. With 65,536 tokens, `llama3.2:1b` answered with a different sentence instead of `ollama-ok`.

## Back up, upgrade and roll back

Everything Hermes keeps is in `data`, including your keys, so store the backup somewhere private. Stop the container first so its databases are not being written to:

```bash
docker compose stop
tar czf hermes-backup.tgz data
chmod 600 hermes-backup.tgz
```

For backups without stopping Hermes, or to move to another machine, use `hermes backup`. The [Hermes backup and restore guide](/blog/hermes-agent-backup-and-restore/) covers it, including why the zips double in size if you don't choose the folder.

Then change the image tag in `compose.yaml` and start again:

```bash
docker compose pull
docker compose up -d
docker compose exec hermes hermes --version
```

We upgraded from v1.0.8 to v1.1.1 this way. The Webapp settings and login still worked, and Hermes saved the old config in `data/backups/config` before converting it. `hermes update` does not work in the container. It tells you to pull a new image.

To roll back, first change the image tag in `compose.yaml` to the old version. Then restore the matching backup:

```bash
docker compose down
mv data data-new
tar xzf hermes-backup.tgz
docker compose up -d
```

Going back to v1.0.8 also started without restoring the backup, but we only checked that one pair of versions. Don't count on it for a bigger jump.

`docker compose down` is safe for this setup, because `data` is a normal folder. `docker compose down -v` also deletes named volumes, which here means your Ollama models. If you keep Hermes' own data in a named volume, `-v` deletes that too.

## Common errors

| What you see | Cause | Fix |
|---|---|---|
| The container keeps restarting with `Input is not a terminal`, then `Goodbye!` | `command: gateway run` is missing | Add it back |
| `required variable HERMES_UID is missing a value` | No `.env` next to `compose.yaml` | Run the `printf` command above |
| `Webapp unavailable: Refusing to bind dashboard` | No login is set | Run `hermes webapp password` and restart |
| Container is `unhealthy` | The Webapp is off, or the gateway is stopped | Turn on the Webapp, or run `docker compose restart` |
| API server answers 401 | The key in `data/.env` is a different one | Use or change that key |

Docker does not restart a container just because it is `unhealthy`. The status is there for you or your monitoring. It also says nothing about the model, so keep the `hermes -z` test for that.

## What this test did not cover

- macOS, Windows, ARM and rootless Docker. On Docker Desktop, read [the Hermes notes on SQLite and shared folders](https://hermesagent.com/docs/user-guide/docker#filesystem-requirements-for-statedb-in-containers) first.
- A finished Codex or Nous Portal sign-in. We got as far as the Codex link and code. We did not test a paid API key either.
- The SSH tunnel, a public domain and an HTTPS proxy. We signed in to the Webapp in a browser on the same machine.
- A GPU, larger models and long conversations.
- Upgrades other than v1.0.8 to v1.1.1.

If a scheduled job does not run, see [Hermes Agent cron job not working](/blog/hermes-agent-cron-job-not-working/).

To add a chat app next, follow the [Hermes Agent Slack setup](/blog/configuring-hermes-to-use-slack/), put the tokens in `data/.env`, and run `docker compose restart`. If you use Telegram and the bot stays silent, see [Hermes Telegram not working](/blog/hermes-agent-telegram-not-working/). To run Hermes on CapRover instead of plain Compose, use the [CapRover guide](/blog/deploying-hermes-on-caprover-with-codex/).

If you want to schedule social posts from your own server too, see the [tested Postiz Docker Compose setup](/blog/how-i-deployed-postiz-on-caprover-as-a-split-stack-with-pinned-images-and-rollback-friendly-volumes/).
