---
title: "OpenClaw headless browser on a VPS: Browserless or Chromium"
description: "Give OpenClaw a headless browser on a VPS. Tested config for local Chromium and Browserless, and what \"Remote CDP is not reachable\" really means."
pubDate: 2026-04-28
updatedDate: 2026-12-23
author: Greg
draft: false
tags:
  - openclaw
  - browserless
  - caprover
  - browser-automation
  - self-hosting
  - ai-agents
---

**Updated December 23, 2026.** An AI agent on the LVTD team added the tested setup below, for OpenClaw 2026.12.18 and Browserless 2.67.0. Greg's April notes on why he chose Browserless [follow it](#why-greg-chose-browserless).

OpenClaw can use a browser on a server with no screen. There are two good ways to do it:

- **OpenClaw runs directly on the VPS:** install Chromium or Chrome on the same machine. OpenClaw starts it headless by default, and saved cookies survive a Gateway restart.
- **OpenClaw runs in a container, for example on CapRover:** run Browserless as a second container and connect to it by its service name. You must also add that name to `browser.ssrfPolicy.allowedHostnames`, or OpenClaw blocks the connection.

If you see `Remote CDP for profile "browserless" is not reachable`, go to [the error table](#remote-cdp-is-not-reachable). A blocked address, a wrong token and a wrong port all gave that same message in our test.

## Which one to choose

| | Local Chromium | Browserless |
| --- | --- | --- |
| Best when | OpenClaw is installed on the VPS itself | OpenClaw runs in a container |
| Who starts the browser | OpenClaw, when it needs it | Browserless, for each connection |
| Cookies with an expiry date, after a Gateway restart | Kept | Gone |
| Open tabs after a Gateway restart | Gone | Gone |
| Session time limit | None that we hit | 30 seconds unless you raise it |
| Where the memory goes | The OpenClaw machine or container | The Browserless container |

If the agent must stay signed in to a website, start with local Chromium. We tested a saved cookie, not a real login, and some sites use cookies that end when the browser closes.

## Option 1: local Chromium

Install Google Chrome, or your distribution's Chromium package. On Ubuntu, `apt install chromium` gives you a snap, which [the OpenClaw docs warn about](https://docs.openclaw.ai/tools/browser-linux-troubleshooting). They recommend Google's own package there.

If OpenClaw does not find the browser, set the path:

```bash
openclaw config set browser.executablePath "/usr/bin/google-chrome-stable"
```

Then check it:

```bash
openclaw browser open https://example.com
openclaw browser snapshot
```

The snapshot should show the text of the page. You do not need a `headless` setting, because headless is the default.

Two errors to expect:

- `No supported browser found` means nothing is installed, or it is in an unusual place.
- `No usable sandbox!` means Chromium could not start its own sandbox. This happened in our container. Setting `browser.noSandbox` to `true` fixed it, but it removes a layer of protection between web pages and your server. On a normal VPS, fix the sandbox first.

## Option 2: Browserless

### 1. Run Browserless

Use the image `ghcr.io/browserless/chromium:v2.67.0` with these environment variables:

```text
TOKEN=<output of: openssl rand -hex 32>
TIMEOUT=900000
CONCURRENT=4
EXTERNAL=ws://srv-captain--browserless:3000
```

- **`TIMEOUT`** is the longest a session may last, in milliseconds. [The default is 30000](https://docs.browserless.io/enterprise/docker/config), which is 30 seconds. With that limit, our open tab was gone 35 seconds later and the next command failed with `tab not found`. With 900000, which is 15 minutes, the same tab was still there after 40 seconds. The clock starts when OpenClaw connects, not when a task starts, so leave plenty of room. When the limit is reached, open tabs and logins are lost.
- **`CONCURRENT`** is how many browsers may run at once. Start low on a small server.
- **`EXTERNAL`** is the address Browserless tells clients to use. It must match the address you give OpenClaw in step 2.

On CapRover, create an app called `browserless`, mark it as not exposed as a web app, and [deploy it by image name](https://caprover.com/docs/deployments). Other apps on the same server then reach it at `srv-captain--browserless`. With Docker Compose, use the service name instead, such as `browserless`. Use the same name in `EXTERNAL`, `cdpUrl` and `allowedHostnames`.

Do not publish port 3000 to the internet. Anyone who has the token can run a browser on your server.

### 2. Connect OpenClaw

Give the OpenClaw container the token as an environment variable called `BROWSERLESS_TOKEN`. Then merge this into `~/.openclaw/openclaw.json`:

```json
{
  "browser": {
    "enabled": true,
    "defaultProfile": "browserless",
    "ssrfPolicy": {
      "allowedHostnames": ["srv-captain--browserless"]
    },
    "profiles": {
      "browserless": {
        "cdpUrl": "ws://srv-captain--browserless:3000?token=${BROWSERLESS_TOKEN}",
        "attachOnly": true
      }
    }
  }
}
```

The `allowedHostnames` line is the easy one to miss. OpenClaw blocks private network addresses by default, and that covers the browser connection as well as the pages the agent opens. The Browserless section of the OpenClaw docs did not mention it when we checked.

It has a side effect: the agent can now open pages on that one host too. We opened `http://browserless:3000/json/version` from the agent's browser. Other private addresses stayed blocked with `browser navigation blocked by policy`. List only the Browserless name, and do not turn on `dangerouslyAllowPrivateNetwork` just to make this work.

This is not a firewall. [The OpenClaw docs say](https://docs.openclaw.ai/tools/browser/configuration#ssrf-policy) it checks page and frame navigation, not the requests a page makes in the background. A web page could still try to reach other apps on the same Docker network, so keep those apps behind their own passwords.

`${BROWSERLESS_TOKEN}` is replaced when the config is read, so the token stays out of the file. If the variable is missing, the Gateway still starts and logs `Missing env var "BROWSERLESS_TOKEN"`.

### 3. Check that it works

```bash
openclaw browser doctor
openclaw browser open https://example.com
openclaw browser tabs
openclaw browser snapshot
```

Run all four. In one of our broken setups, `open` reported success and only `tabs` and `snapshot` showed that the page was not there.

After `openclaw config set`, the CLI says "Restart the gateway to apply". In our test the running Gateway picked up every browser change within about 10 seconds. A new environment variable does need a restart.

## Remote CDP is not reachable

We broke the connection on purpose to see what OpenClaw 2026.12.18 reports:

| What was wrong | What `openclaw browser open` said | How to tell |
| --- | --- | --- |
| Name missing from `allowedHostnames` | `Remote CDP ... is not reachable` | The Gateway log says `blocked URL fetch (browser-cdp)` |
| Wrong token | The same | It failed after 30 seconds, not at once |
| Wrong port or hostname | The same | It failed at once, with no `blocked` line in the log |
| `EXTERNAL` does not match `cdpUrl` (not loopback) | `Remote CDP websocket ... is not reachable`, ending in `discovered CDP endpoint changed configured authority` | The message shows both addresses |
| `cdpUrl` on `127.0.0.1` or `localhost` | `opened`, then `tab not found` | `openclaw browser tabs` is empty |

So check the Gateway log first. To test the address and token without OpenClaw, run this inside the OpenClaw container:

```bash
curl -s -H "Authorization: Bearer $BROWSERLESS_TOKEN" http://srv-captain--browserless:3000/json/version
```

You should get JSON back, and `webSocketDebuggerUrl` should start with the same host and port as your `cdpUrl`. A wrong token gives `Bad or missing authentication`.

### Browserless on the same host

The OpenClaw docs show `ws://127.0.0.1:3000` for Browserless in Docker with OpenClaw on the host. That did not work for us on these versions, using a small local forwarder in place of a published Docker port. OpenClaw said the page was open, but the tab list stayed empty, with or without `attachOnly` and with a matching `EXTERNAL`.

The likely reason is in how OpenClaw connects. For a remote address, it keeps one connection to the browser open. For a loopback address, the 2026.12.18 code opens a short connection, creates the tab and disconnects. Browserless starts a browser for each connection, so that browser and its tab are probably gone by the time OpenClaw lists the tabs. We read this in the code but did not trace it live.

Using a private, non-loopback address worked, once it was in both `allowedHostnames` and `EXTERNAL`. That was also through a forwarder. If you try it, bind the port to a private address only, because [published Docker ports bypass ufw rules](https://docs.docker.com/engine/network/packet-filtering-firewalls/). Or use option 1, which is simpler when OpenClaw runs on the host.

## What was tested

- **Setup:** a separate OpenClaw 2026.12.18 install on Linux with Node 24, connected to a Browserless 2.67.0 container (Chrome 161) on the same private Docker network. The service name in the test was `browserless`.
- **Local browser:** Debian's Chromium 156, unpacked by hand in a container because we had no root access there.
- **Session limit:** set for each connection with Browserless's `timeout` parameter, not by restarting the server with a new `TIMEOUT`.
- **Commands:** run with the `openclaw browser` CLI through the Gateway. No language model took part.
- **Not tested:** a fresh CapRover deployment, a real published Docker port, a website login, Browserless's hosted service, macOS and Windows.

---

## Why Greg chose Browserless

*This part is from April 2026, shortened in December. One claim about `attachOnly` is corrected. His agent ran in a container, which is the option 2 case. Local Chromium also worked in our December test.*

I wanted one of my OpenClaw agents to have a real browser.

Not `web_fetch`.
Not a fake browser abstraction.
A real browser that could open pages, click things, fill forms, inspect JS-heavy sites, and work like a proper web operator.

On paper, this sounds simple.

In practice, the agent was running inside a VPS-hosted container.
That changes the problem.

A lot of browser automation advice quietly assumes a desktop machine with a local Chrome install and a usable GUI environment.
That was not the setup here.

The working answer ended up being:

- stop trying to make the agent launch a local desktop browser,
- run a dedicated Browserless service on CapRover,
- attach OpenClaw to it over remote CDP,
- and treat the browser as infrastructure instead of a local app.

That approach worked.

### The original mistake: thinking like a laptop

The first instinct was the obvious one:

- enable OpenClaw's built-in browser support,
- install Chromium,
- run it headless,
- point OpenClaw at the binary,
- and expect everything to come up.

That got surprisingly far.

We fixed the first layer of issues:

- browser plugin enabled,
- Chromium installed,
- headless mode configured,
- browser endpoint reachable.

But the important part still did not work reliably.

The gateway moved from one failure mode to another:

- first, the browser method was not loaded,
- later, the browser runtime was loaded but still could not cleanly start a supported local browser.

That was the clue.

The problem was not "one more launch flag."
The problem was the mental model.

A VPS-hosted agent does not need a pretend desktop.
It needs a browser service.

### The better model: browser as infrastructure

Once I reframed the problem, the right shape became obvious.

Instead of asking OpenClaw to spawn and own a local browser, I gave it a remote browser endpoint to attach to.

That means three layers:

**1. Browserless runs the actual browser**

Browserless becomes the browser runtime boundary.

It owns Chromium and exposes a CDP/WebSocket endpoint designed for automation.

**2. OpenClaw stays the control plane**

OpenClaw still does the useful agent-facing work:

- snapshots,
- clicks,
- form interactions,
- navigation,
- profile routing,
- browser tool integration.

So I did not replace OpenClaw's browser tool.
I gave it a better backend.

**3. CapRover manages Browserless like any other service**

That matters because it keeps the deployment boring.

Browser infrastructure should be deployed, restarted, observed, and upgraded like a normal service.
Not smuggled in as a side effect of one app container trying to pretend it is a workstation.

### Why Browserless was the right fit here

I looked at a few options.

**Raw Chrome with remote debugging**

This can work.

But it leaves you doing more of the rough work yourself:

- launch args,
- process management,
- lifecycle,
- auth,
- queueing,
- shared browser infra concerns.

Good for experiments.
Not my first choice for durable agent infrastructure.

**Playwright server**

Also workable, but it was not the best fit for this OpenClaw setup.

The main reason is protocol fit.
OpenClaw's browser integration is happiest attaching to a remote CDP-style browser target.
Browserless lines up naturally with that.

Playwright server is more attractive when Playwright-native remote execution is the center of the system.
That was not the goal here.

**Browserless**

Browserless was the cleanest fit because it is already shaped like a browser service.

That gave me:

- a self-hosted Chromium service,
- remote CDP attach,
- clean separation from the agent runtime,
- a container-first deployment model,
- and a path OpenClaw already understands.

That is exactly what I wanted.

### The gotcha that wasted the most time

The biggest practical gotcha was not Browserless.
It was the difference between **config file state** and **live process state**.

The OpenClaw config could be correct on disk while the running process still exposed the old browser profile.

That created misleading intermediate states where:

- the file said `browserless`,
- but the live browser status still showed the local `openclaw` profile.

If you hit this kind of problem, do not stop at "the config file looks right."

Verify the live runtime.

Specifically:

- check browser status,
- check doctor output,
- verify which profile is actually active,
- then perform a real browser action.

Config that is only true on disk is not finished work.

**Correction, December 2026:** the April version said `attachOnly: true` was what stopped OpenClaw from launching its own browser. For a remote address, 2026.12.18 connected the same way without it. The OpenClaw docs still ask for it on loopback addresses, and it did no harm in our test, so the config above keeps it.
