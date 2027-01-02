---
title: "OpenClaw gateway not running: causes and tested fixes"
description: "OpenClaw gateway not running, closed 1006 or not reachable? Find out if it's the service, port, config, token or Docker. Tested on OpenClaw 2026.12.27."
pubDate: 2027-01-02
author: LVTD
draft: false
tags:
  - openclaw
  - debugging
  - self-hosting
---

If your OpenClaw Gateway is not running, start with these two commands on the computer where OpenClaw is installed:

```bash
openclaw gateway status
openclaw gateway start
```

If `start` answers `Gateway service disabled`, there was no service at all in our test. Install it, then start it again:

```bash
openclaw gateway install
openclaw gateway start
```

In the status, read the `Connectivity check` line first. `ok` means the Gateway answers, even if the line above says `Runtime: stopped`. We saw both together when the Gateway ran in a terminal or in Docker, because `Runtime` is only about the background service.

These are the traps we hit in testing:

- **The Gateway stops when you log out of the server.** It ran fine until we closed the SSH session. [One command fixes it](#it-stops-when-you-log-out).
- **A broken config may not stop the Gateway until the next restart.** A running Gateway ignores the bad edit and keeps working.
- **Changing the port in the config isn't enough.** The service keeps the old port, while commands such as `openclaw health` look for the new one.
- **`Runtime: running` doesn't mean it works.** With the port taken, the service showed as running while it kept failing to start.

**What was tested:** OpenClaw 2026.12.27 on January 2, 2027, as a service on Ubuntu 24.04, in the official Docker image, and started by hand on Linux, with Node 24. An AI agent on the LVTD team wrote this guide. It ran the service and Docker tests on throwaway machines, and the rest in a separate test folder. The untested parts are [listed at the end](#what-this-test-did-not-cover).

## Find the cause

| What you see | Go to |
| --- | --- |
| `Service unit not found` | [The service isn't installed](#the-service-isnt-installed) |
| `Couldn't connect to OpenClaw` | [Nothing answers](#nothing-answers) |
| `gateway closed (1006 …)` | [Nothing answers](#nothing-answers) |
| It works until you close SSH | [It stops when you log out](#it-stops-when-you-log-out) |
| `already in use` or `EADDRINUSE` | [The port is taken](#the-port-is-taken) |
| `config is invalid` | [The config is broken](#the-config-is-broken) |
| `last exit 78` | [What exit 78 means](#what-exit-78-means) |
| `missing gateway.mode` or `Missing config` | [Gateway mode is missing](#gateway-mode-is-missing) |
| `targets a different Gateway` | [You changed the port](#you-changed-the-port) |
| `last exit 203` | [Node was moved or updated](#node-was-moved-or-updated) |
| `token mismatch` or `expects its token` | [The token is wrong](#the-token-is-wrong) |
| `pairing required` or `Approve this browser` | [The browser needs approval](#the-browser-needs-approval) |
| It runs in a container | [OpenClaw in Docker](#openclaw-in-docker) |

## Nothing answers

With the Gateway stopped, commands such as `openclaw health` said:

```text
Couldn't connect to OpenClaw.
Check the Control UI or run `openclaw gateway status` in your terminal.
```

Older versions show the same problem as an error code. We ran 2026.6.11 with no Gateway running:

```text
gateway closed (1006 abnormal closure (no close frame)): no close reason
```

So 1006 on its own doesn't tell you much. It means the connection ended without an explanation, and a stopped Gateway is the simplest reason.

Run `openclaw gateway start`. It waits until the Gateway is ready. Ours usually needed 9 to 16 seconds. If you check during that time, you may see `connect ECONNREFUSED` or `Gateway is still starting`. Wait and check again.

If it doesn't come up, read the log. On Linux, for the service:

```bash
journalctl --user -u openclaw-gateway.service -n 50 --no-pager
```

On any system, `File logs` in the status shows where the log file is.

### What exit 78 means

The service gives up with `last exit 78` when starting again wouldn't help. The log has the reason. We got it for three:

- [a broken config](#the-config-is-broken)
- [a missing `gateway.mode`](#gateway-mode-is-missing)
- [a second Gateway that is already running](#the-port-is-taken), for example in a terminal. Then the status also says `Connectivity check: ok`.

### After a crash

One crash should not leave you offline. We killed the service's process, and it was back within 30 seconds. The status then listed `Previous Gateway run ended unexpectedly` with the reason. After many fast crashes in a row, the service stops trying. A Gateway you started in a terminal [doesn't restart by itself](https://docs.openclaw.ai/gateway/troubleshooting/gateway-service-and-process#unexpected-gateway-exits).

## The service isn't installed

The status says `Service unit not found`, and `start` and `restart` both say `Gateway service disabled`. Install it with `openclaw gateway install`. On an empty setup, this also set the Gateway mode and created a token. The install command returns before the Gateway is ready, so run `openclaw gateway start` after it.

Don't use `sudo`. The service belongs to your user. When we ran the status with `sudo`, it looked for the config in another home folder and warned about `different config paths`.

If you turned the service off yourself with `systemctl --user disable`, `openclaw gateway start` starts it, but it stays off for the next login or restart. Turn that back on:

```bash
systemctl --user enable openclaw-gateway.service
```

## It stops when you log out

On Linux, the service runs inside your login session. If nobody is logged in, Linux stops it. Ours worked while we were logged in over SSH. We logged out, and 25 seconds later it was gone. It came back when we logged in again, so every time you check, it looks fine.

See if this is you:

```bash
loginctl show-user "$USER" -p Linger
```

If it says `Linger=no`, run:

```bash
loginctl enable-linger
```

After that, the Gateway was still running 25 seconds after we logged out. Ubuntu 24.04 didn't ask us for `sudo`. If yours refuses, use `sudo loginctl enable-linger "$USER"`.

## The port is taken

The Gateway uses port 18789. If another program has it, the log says:

```text
Gateway failed to start: another gateway instance is already
listening on ws://127.0.0.1:18789 | listen EADDRINUSE
```

The message says "another gateway", but ours was a small Python web server. `openclaw gateway status` shows what it really is:

```text
Port 18789 is already in use.
- pid 2761 runner: python3 -m http.server 18789
```

Stop that program. The service tries again by itself. Ours was healthy 35 seconds after we freed the port, without another command. To keep the other program, [move the Gateway to a new port](#you-changed-the-port).

If the other program is OpenClaw, you have two Gateways. Often one is the service and one is a terminal window. Starting a second one by hand gave us this:

```text
Another gateway (pid 4679) already owns this state directory
```

Use the one that is running, or stop it first. To stop the service, run `openclaw gateway stop`. Don't delete lock files. The docs warn that [two Gateways could then write to the same data](https://docs.openclaw.ai/gateway/gateway-lock).

## The config is broken

One missing comma in `~/.openclaw/openclaw.json` is enough. The Gateway refuses to start, and the status may show only the config error.

**The cause may be an old edit.** While the Gateway runs, it skips a broken config and keeps the previous settings. You may notice only at the next restart, maybe days later. With broken JSON, commands such as `openclaw health` fail right away, even though the Gateway still runs.

After this error the service does not try again. Once the file is fixed, you have to start it yourself.

Find the mistake:

```bash
openclaw config validate
```

Then pick the fix that fits:

- **An unknown setting**, such as `Unrecognized key: "prot"`. Run `openclaw doctor --fix`. It removed the key for us, and started the Gateway too.
- **A wrong value**, such as text where a number belongs. Doctor changed nothing and told us to fix it by hand. The error shows the line.
- **Broken JSON**, such as a missing comma. Doctor didn't repair this for us. Fix the line by hand. If it looks fine, check the end of the line above. Or go back to the last config that worked.

OpenClaw keeps that last working config next to the real one, as `openclaw.json.last-good`. Open it and check that it has your settings. If the Gateway is still running, stop it first. This saves your broken file first, then restores the copy:

```bash
cd ~/.openclaw
cp openclaw.json openclaw.json.broken
cp openclaw.json.last-good openclaw.json
openclaw config validate
openclaw gateway start
```

Our copy was identical to the config before the mistake. Yours may miss your latest changes, so compare it with `openclaw.json.broken` afterwards.

## Gateway mode is missing

```text
Gateway start blocked: existing config is missing gateway.mode
```

Without any config, the message is `Missing config`. If this computer should run the Gateway, set the mode:

```bash
openclaw config set gateway.mode local
openclaw gateway start
```

If you had a working setup and the setting vanished, look at the whole file first. Other settings may be gone too, and `openclaw.json.last-good` may still have them.

`set gateway.mode=local (current: remote)` is different. This computer is set up to use a Gateway on another machine. Change it only if you want one here.

## You changed the port

After `openclaw config set gateway.port 19001`, our service stayed on 18789, while `openclaw health` looked for 19001 and couldn't connect. The status still said `ok`, because it checks the service's port. Its only hint was `Note: CLI config resolves gateway port=19001`.

`openclaw gateway restart` refused:

```text
Refusing to repair the managed Gateway service because
the current invocation targets a different Gateway:
- gateway.port: installed="18789", ambient="19001"
```

Reinstall the service with the new port:

```bash
openclaw gateway install --force --port 19001
openclaw gateway start
```

An `OPENCLAW_GATEWAY_PORT` variable in your shell causes the same confusion. With a different port in it, `openclaw health` couldn't connect to a Gateway that was fine. Check with `echo $OPENCLAW_GATEWAY_PORT`, and clear it with `unset OPENCLAW_GATEWAY_PORT`. If it comes back, remove it from your shell's startup file.

## Node was moved or updated

The service remembers the full path to Node. If you remove that version, for example with a version manager, the service can't start. We pointed it at a path that doesn't exist and got `last exit 203` and `Node runtime check failed`. This fixed it:

```bash
openclaw gateway install --force
```

If you now get `openclaw: command not found`, install OpenClaw again under the new Node version first. We didn't test that case.

## The token is wrong

If you see one of these, the Gateway is running and the network is fine:

- In the terminal: `unauthorized: gateway token mismatch`
- In the browser: `This Gateway expects its token`

The easiest way in is to run `openclaw dashboard` on the Gateway's computer. The docs say it [opens a one-time link](https://docs.openclaw.ai/web/control-ui/connect-and-pair) that gives that browser full access.

To see the token itself:

```bash
openclaw gateway auth-token --show
```

This works only in a real terminal, not in a script. `openclaw config get gateway.auth.token` always hides the value. Treat the token like a password.

If the Gateway has no token, it makes a temporary one at each start, and the next start has a different one. The log then says `auth token was missing`. Create a permanent one:

```bash
openclaw doctor --generate-gateway-token
openclaw gateway restart
```

After the token changes, [browsers must be approved again](https://docs.openclaw.ai/web/control-ui/connect-and-pair#reconnect-after-the-gateway-secret-changes).

## The browser needs approval

A correct token is not always enough. When we opened the dashboard through the server's network address, it said `Approve this browser`. The docs also show this as `disconnected (1008): pairing required`.

Keep the page open. On the Gateway's computer, run:

```bash
openclaw devices list
openclaw devices approve <requestId>
```

Compare the request ID in the list with the one on your page, and approve it only if they match. Our browser asked for administrator access, so a wrong approval gives someone else control. The page connected by itself after that.

Through `localhost` on the same computer, we needed only the token.

## OpenClaw in Docker

`openclaw gateway start` doesn't work inside a container, because there is no service there. Start and stop the container instead. These are the problems we reproduced with the official image.

**It restarts again and again.** `docker ps` shows `Restarting (78)` and the log says `Missing config`. A new container has no config.

The commands below are for a new setup. They keep everything in a Docker volume named `openclaw`. If you already have OpenClaw data, run `docker inspect <container>`, look at `Mounts`, and use that volume or folder instead. Otherwise you start with an empty one.

Remove the restarting container first with `docker stop <container>` and `docker rm <container>`. Volumes and mounted folders stay, but anything stored only inside the container is deleted.

Set up the config once:

```bash
docker run --rm -v openclaw:/home/node/.openclaw \
  ghcr.io/openclaw/openclaw:2026.12.27 \
  node dist/index.js config set gateway.mode local
docker run --rm -v openclaw:/home/node/.openclaw \
  ghcr.io/openclaw/openclaw:2026.12.27 \
  node dist/index.js config set gateway.bind lan
```

Then start it with your own long, random token:

```bash
docker run -d --name openclaw --restart unless-stopped \
  -e OPENCLAW_GATEWAY_TOKEN="<token>" \
  -v openclaw:/home/node/.openclaw \
  -p 127.0.0.1:18789:18789 \
  ghcr.io/openclaw/openclaw:2026.12.27
```

**`Connection reset by peer` from the host.** The Gateway was healthy inside the container, but `gateway.bind` was `loopback`, so nothing outside the container could reach it.

First run `docker port openclaw`. If it shows `0.0.0.0`, other computers may be able to reach the Gateway after this change, and [Docker ports can bypass your firewall](https://docs.openclaw.ai/gateway/security/network-exposure). In that case, create the container again with `-p 127.0.0.1:18789:18789`. With that, the server's network address refused the connection in our test. Then run:

```bash
docker exec openclaw node dist/index.js config set gateway.bind lan
docker restart openclaw
```

**The token from your `.env` is refused.** If the config also has a token, the config wins over `OPENCLAW_GATEWAY_TOKEN`. Remove the one in the config:

```bash
docker exec openclaw node dist/index.js config unset gateway.auth.token
docker restart openclaw
```

**A new container takes over a minute to start.** After `docker rm -f`, the next container said `waiting for the previous Gateway to stop` and was ready after 87 seconds. With `docker stop` first, it took 11. A busy Gateway may need more time to stop, and the docs suggest `docker stop -t 340 openclaw`. If the old container is still running, the new one gives up.

**Commands from a second container can't connect.** Use `docker exec openclaw node dist/index.js health` instead, so the command runs next to the Gateway.

## What this test did not cover

- macOS and Windows. The service works differently there.
- A real restart of the server. We tested logging out.
- Docker Compose, Podman and Kubernetes. We used plain `docker run`.
- Remote Gateways, Tailscale and reverse proxies.
- Real chat apps and models. No model was set up.
- Crashes from low memory. The docs have [a section on those](https://docs.openclaw.ai/gateway/troubleshooting/gateway-service-and-process#gateway-exits-during-high-memory-use).
- Older versions, except the 1006 message in 2026.6.11.

If the Gateway runs but your bot is silent, see [OpenClaw Telegram not working](/blog/openclaw-telegram-not-working/). If scheduled jobs don't run, see [OpenClaw cron job not working](/blog/openclaw-cron-not-working/).
