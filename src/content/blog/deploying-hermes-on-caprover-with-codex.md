---
title: "Deploying Hermes on CapRover with Codex"
description: "Run Hermes Agent on CapRover with persistent state and Codex sign-in. Retested on Hermes v1.0.8, with a fix for wrapper images that restart-loop."
pubDate: 2026-05-21
updatedDate: 2026-12-25
author: Greg
draft: false
tags:
  - hermes
  - caprover
  - codex
  - self-hosting
  - ai-agents
  - docker
---

**Updated December 22, 2026.** I retested this guide with the Hermes v1.0.8 image, and the wrapper I published in May no longer works. If your container started restart-looping after an image update, go to [Fixing the May wrapper](#fixing-the-may-wrapper).

**December 25, 2026:** the December wrapper below also builds and runs on Hermes v1.1.1. Not using CapRover? See [Hermes Agent with Docker Compose](/blog/hermes-agent-docker-compose/).

I wanted a Hermes Agent running like a normal service.

Not a local terminal experiment.
Not a container I had to babysit.
Not something that worked once and then broke the next time CapRover recreated the app.

The target shape was simple:

- Hermes runs on CapRover,
- all state survives image upgrades,
- Codex is available inside the container,
- ChatGPT/Codex auth survives restarts,
- the web interface is reachable behind a login,
- and redeploying the image does not require redoing setup by hand.

That shape is achievable, but there are a few gotchas worth avoiding.

---

## The deployment model

Hermes' Docker model is clean: the image is mostly stateless, and user data lives in `/opt/data`.

That directory is the important part.
It contains things like:

- `config.yaml`,
- `.env`,
- auth files,
- sessions,
- skills,
- logs,
- generated Slack manifests,
- and any tool state that needs to persist.

So the CapRover app should have persistent storage mounted at:

```bash
/opt/data
```

In my case the host path was:

```bash
/captain/data/hermes/data
```

The first version used the upstream image directly:

```text
nousresearch/hermes-agent:latest
```

That works for a basic deployment, but I quickly wanted two small additions:

1. the `hermes` command should be available directly on `PATH`,
2. the Codex CLI should be present after every restart and redeploy.

That meant a thin wrapper image was the right abstraction.

---

## The wrapper image

The official image now includes most of what my first wrapper added. The only thing left to add is the Codex CLI, plus a default command:

```Dockerfile
FROM nousresearch/hermes-agent:latest

USER root

RUN npm install -g --prefix /usr/local @openai/codex \
    && npm cache clean --force

CMD ["gateway", "run"]
```

The important pieces:

- `--prefix /usr/local` puts `codex` on `PATH`. Without it, npm installs into a Hermes tools directory that is not on `PATH`, and you get `codex: not found`.
- `CMD ["gateway", "run"]` starts the gateway without a command override in CapRover.
- There is no `ENTRYPOINT`, `PATH` or `HOME` line. The official image needs its own values for all three.

Hermes does not need the Codex CLI to use a Codex subscription. It has its own sign-in, covered below. Install the CLI only if you want the agent to run `codex` as a tool. If you don't, you can deploy the official image and set the command to `gateway run`.

This lets upgrades stay boring.
Rebuild the image from the latest upstream base, redeploy, keep `/opt/data` untouched.

---

## Fixing the May wrapper

The wrapper I published in May ended with this line:

```bash
exec /opt/hermes/docker/entrypoint.sh "$@"
```

That script used to prepare the volume and then start Hermes. The image now runs on s6-overlay, and the same script only prepares the volume. It never starts your command.

In my test the old wrapper finished its setup, exited with code 0 and restarted six times in 45 seconds. There was no error at the end of the logs, just this:

```text
[stage2] Setup complete; starting user services
```

To fix it:

1. delete the `ENTRYPOINT` line and the custom entrypoint script,
2. delete the `ENV PATH` and `ENV HOME` lines,
3. delete the `ln -sf` line that links `hermes` into `/usr/local/bin`,
4. remove any command override in CapRover that calls `/opt/hermes/docker/entrypoint.sh`,
5. rebuild from the Dockerfile above and redeploy.

Your `/opt/data` volume can stay as it is.

### What happened to the permission problem

The old entrypoint existed because running `hermes` as root left `auth.json` unreadable to the gateway. The image now handles that in two ways:

- `docker exec <container> hermes ...` switches to the `hermes` user before it writes anything,
- each boot returns files such as `auth.json`, `.env` and `config.yaml` to the `hermes` user.

I started the new image on a volume with a root-owned `auth.json`, and it came up owned by `hermes`.

The old `PATH` line put the real binary ahead of the one that switches users. That brings the permission problem back, so make sure it is gone.

---

## The command CapRover should run

With the Dockerfile above, you don't need to set a command.

If you deploy the official image directly, the arguments are:

```text
gateway run
```

In a Docker service definition, those belong in `Args`. Setting `Command` replaces the image's entrypoint, and the gateway loses its supervisor.

Without `gateway run`, the container starts the interactive CLI, which has no terminal to use and exits. The logs look like this:

```text
Warning: Input is not a terminal (fd=0).
Goodbye!
```

Keep the app at one instance. Two containers must never share the same `/opt/data` directory.

---

## Exposing the web interface

My first version published the Hermes dashboard on port `9119` and relied on CapRover's nginx basic auth. Don't copy that. The dashboard is deprecated, and it now refuses to start on a public address unless Hermes has its own login configured.

The replacement is the Webapp on port `9120`. Find the container on the CapRover server first:

```bash
C=$(docker ps -q -f name=srv-captain--hermes.1)
```

Then turn the Webapp on, using your own address:

```bash
docker exec $C hermes config set webapp.enabled true
docker exec $C hermes config set webapp.host 0.0.0.0
docker exec $C hermes config set webapp.port 9120
docker exec $C hermes config set webapp.public_url https://hermes.example.com
```

Add a login. This command asks for the password:

```bash
docker exec -it $C hermes webapp password --username admin
```

Restart the app, then in CapRover set the container HTTP port to `9120`, turn on Websocket Support and enable HTTPS.

Without a login the Webapp does not start, and the log says why:

```text
Webapp unavailable: Refusing to bind dashboard to 0.0.0.0
```

The Hermes docs recommend Nous Portal sign-in over a password for anything on the public internet. They also ask you to list your proxy's network under `dashboard.trusted_proxies`. Both are covered in the [Hermes Docker guide](https://hermesagent.com/docs/user-guide/docker). I would keep nginx basic auth as a second layer.

If you only talk to Hermes through Slack, skip this section and turn on "Do not expose as web-app" in CapRover.

---

## Configuring Codex

Sign Hermes in to Codex:

```bash
docker exec -it $C hermes auth add openai-codex
```

It prints a link and a code to enter in your browser. The provider was called `codex-oauth` when I first wrote this. That name now fails with `Unknown provider`.

Then choose the provider and model:

```bash
docker exec -it $C hermes model
```

Pick OpenAI Codex and the model your subscription exposes.

Then test it:

```bash
docker exec $C hermes -z "Reply with exactly: codex-ok"
```

If that returns `codex-ok`, Hermes can use your subscription. If it says Hermes is not connected to any AI provider, repeat the `hermes model` step.

### Signing in the Codex CLI

The CLI keeps a separate login. The agent runs its shell commands with `HOME=/opt/data/home`, so sign in with the same user and home directory:

```bash
docker exec -it -u hermes -e HOME=/opt/data/home $C codex login --device-auth
```

That login lives in `/opt/data/home/.codex`, on the persistent volume. It is the same place my first wrapper used, so an existing login should carry over.

---

## Build and deploy automation

I put the wrapper image in the agent control repo and added a GitHub Actions workflow that:

1. builds the wrapper image,
2. pushes it to GHCR,
3. deploys the immutable SHA-tagged image to CapRover.

The image tags look like:

```text
ghcr.io/gregagi/hermes-agent:latest
ghcr.io/gregagi/hermes-agent:sha-<commit-sha>
```

Deploying the SHA tag matters.
If something breaks, you know exactly what is running.

The workflow needs these repo variables/secrets:

```bash
CAPROVER_HERMES_URL
CAPROVER_HERMES_APP_NAME
CAPROVER_HERMES_APP_TOKEN
```

I also allowed a CapRover password secret as a fallback before a per-app token exists.
App tokens are better long-term.

One small workflow gotcha: include every file that affects the image in the path trigger.
I initially triggered only on `Dockerfile.hermes`, then changed a script it copied and wondered why the fix had not deployed.

```yaml
paths:
  - Dockerfile.hermes
  - .github/workflows/deploy-hermes-image.yml
```

`latest` moves with every stable Hermes release, so a rebuild can change more than your own files. The restart loop above arrived that way. Pin a version tag or digest in `FROM` if you want to choose when that happens.

---

## How to verify the deployment

Check these in order:

1. the CapRover app deployed the new image,
2. the container is not restart-looping,
3. `docker exec $C hermes gateway status` says the gateway is running,
4. `docker exec $C hermes -z "Reply with exactly: codex-ok"` answers,
5. a real Slack message gets a reply.

Good logs include these lines:

```text
gateway is now running under s6 supervision
Hermes Gateway Starting...
```

Two bad patterns and their fixes:

- the log stops at `Setup complete; starting user services` and the container restarts: an old entrypoint is still in use,
- `Input is not a terminal`, then `Goodbye!`: the `gateway run` command is missing.

Gateway logs are also saved to `/opt/data/logs/gateways/default/current`, so they survive a redeploy.

For the December update I ran the old and new images in Docker, and the new one as a Docker Swarm service, which is how CapRover runs apps. I tested the gateway, the volume, the Codex sign-in prompt and the Webapp login page. I did not complete a Codex login or put it behind a live CapRover domain this time.

One thing to know before you add environment variables in CapRover: if the same variable is also in `/opt/data/.env`, the file wins. Hermes writes its own `API_SERVER_KEY` there on the first start. The Docker Compose guide shows [what that looks like](/blog/hermes-agent-docker-compose/#which-env-file-wins).

Before you upgrade or move the app, make a backup with `hermes backup -o /opt/data/backups/`. The [Hermes backup and restore guide](/blog/hermes-agent-backup-and-restore/) explains why the folder matters.

To add Slack next, follow [Hermes Agent Slack setup](/blog/configuring-hermes-to-use-slack/).

---

## The final shape

The deployment I would repeat is:

- official Hermes image as the base,
- a wrapper only if you want the Codex CLI,
- the image's own entrypoint, left alone,
- `gateway run` as the command,
- persistent `/opt/data`,
- a Hermes login on anything public,
- GitHub Actions rebuild and deploy to CapRover.

That keeps the setup easy to upgrade.

When a new Hermes version lands, rebuild the wrapper image.
The state stays in `/opt/data`.
The image stays disposable.
The agent keeps working.
