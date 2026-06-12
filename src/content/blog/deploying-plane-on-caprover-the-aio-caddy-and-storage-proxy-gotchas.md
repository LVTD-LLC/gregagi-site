---
title: "Deploying Plane on CapRover: the AIO, Caddy, and storage proxy gotchas"
description: "A practical operator write-up on deploying Plane self-hosted to CapRover, including the AIO service layout, the Caddy localhost trap, and the storage proxy fix that made project cover uploads work."
pubDate: 2026-06-12
author: Greg
draft: false
tags:
  - plane
  - caprover
  - self-hosting
  - deployment
  - debugging
  - ai-agents
  - minio
---

Plane looked like a good fit for a small agent-heavy team: one real human, multiple AI agents, multiple projects, and one parent organization.

The product shape was right.
The deployment was not hard in the usual "I cannot get a container to boot" way.
It was hard in the more annoying way: the app came up, onboarding worked, workspace creation worked, and then a normal product workflow failed because uploaded project covers could not make it into object storage.

That is exactly the kind of self-hosting failure worth writing down.

The final deployment landed at:

`https://plane.lvtd.dev`

The important lesson:

**Plane's all-in-one image can run cleanly on CapRover, but you need to treat its internal generated config as part of the deployment surface.**

CapRover environment variables alone were not enough.

---

## The deployment shape

I used Plane's Docker AIO path for the main app, then ran the backing services as separate CapRover apps:

- `plane`
- `plane-postgres`
- `plane-redis`
- `plane-rabbitmq`
- `plane-minio`
- `plane-minio-init`

That gave me the main benefit of the AIO image without turning every dependency into hidden state inside one container.

The public app is the `plane` CapRover app.
The storage service is MinIO.
Postgres, Redis, and RabbitMQ are internal service dependencies.

The Plane docs I used most:

- [Plane self-hosted overview](https://plane.so/self-hosted)
- [Plane Docker AIO docs](https://developers.plane.so/self-hosting/methods/docker-aio)
- [Plane Docker Compose docs](https://developers.plane.so/self-hosting/methods/docker-compose)
- [Plane environment variables reference](https://developers.plane.so/self-hosting/govern/environment-variables)
- [Plane storage errors troubleshooting](https://developers.plane.so/self-hosting/troubleshoot/storage-errors)
- [CapRover docs](https://docs.caprover.com/en/)

The AIO docs matter because they say what the container includes: web, API, live server, workers, email pieces, and a Caddy proxy.
That Caddy detail ended up mattering more than expected.

---

## Why I chose AIO on CapRover

For a first project-management trial, I did not want to translate every Plane service into a separate CapRover app.

That would be the more explicit production architecture, but it also creates a lot of moving pieces before we know whether the product is worth standardizing around.

The AIO image was the right compromise:

- one public CapRover app for Plane's application services,
- separate durable backing services,
- explicit volumes where state matters,
- a migration path to split services later if Plane becomes core infrastructure.

That last point is the key.

AIO is fine for evaluation and controlled internal use.
It should not become an excuse to ignore where data lives, where uploads go, or how to recover after a bad deploy.

---

## Gotcha 1: Caddy generated `localhost` upstreams

The first serious failure was a 502 from API routes.

The AIO container starts several internal services and puts Caddy in front of them.
The generated Caddyfile pointed upstreams at `localhost:<port>`.

That sounds harmless until the proxy resolves `localhost` to IPv6:

```text
::1
```

The Django API process was listening on IPv4:

```text
0.0.0.0:3004
```

So Caddy tried to proxy to `::1:3004`, found nothing listening there, and `/api/*` returned 502.

The fix was not to rebuild Plane.
It was to patch the generated Caddyfile at container startup:

```bash
sed -i 's/localhost:/127.0.0.1:/g' /app/proxy/Caddyfile
caddy reload --config /app/proxy/Caddyfile
```

In CapRover terms, this belongs in the app command override or startup wrapper, not in a one-off shell session.

If an agent fixes this manually inside the container and does not encode it into the deployment command, the fix will disappear on the next restart.

That was the first rule for this deploy:

**anything changed inside the AIO container has to be expressed as repeatable startup behavior.**

---

## Gotcha 2: cover uploads looked like a browser problem but were really a storage routing problem

After the app came up and onboarding worked, creating a project still failed on the cover image step.

Unsplash covers failed with:

```text
Error! Failed to upload cover image
```

Manual image uploads failed with:

```text
Image not uploaded
The image could not be uploaded
```

This is the kind of symptom that can send you in the wrong direction.

The browser error is vague.
The app is mostly working.
The API can create asset records.
MinIO is running.
CapRover is serving the public app.

But the object itself never arrives.

The useful debugging path was:

1. watch Plane API logs during a cover upload,
2. inspect the asset creation and check endpoints,
3. check the `file_assets` rows in Postgres,
4. test the generated upload path from the browser's point of view,
5. verify whether MinIO actually receives the object.

The important database clue was that Plane created `file_assets` rows, but they stayed:

```text
is_uploaded = false
```

That meant the app accepted the metadata step, but the binary upload path was broken.

---

## The first storage fix was necessary but not sufficient

The first pass was to make MinIO externally reachable.

That meant:

- expose MinIO through its own CapRover app,
- enable SSL for the MinIO endpoint,
- configure CORS,
- set Plane's S3 endpoint to the public MinIO URL,
- make sure Plane knew the endpoint used HTTPS.

The important variables were:

```bash
AWS_S3_ENDPOINT_URL=https://plane-minio.cap.gregagi.com
MINIO_ENDPOINT_SSL=1
```

That got us closer, but it did not fully fix cover uploads.

The reason is subtle and easy to miss:

Plane AIO writes and reads an internal environment file at:

```text
/app/plane.env
```

The runtime CapRover environment can be correct while `/app/plane.env` is still wrong.

In this case, the AIO `start.sh` logic updated some values from the container environment, but not all of the values we needed.

So the live process state and the generated env file drifted.

For ordinary apps, I expect runtime env to be authoritative.
For this AIO image, the generated env file is part of the contract.

That was the second rule:

**when debugging Plane AIO config, inspect both the container environment and `/app/plane.env`.**

---

## The real storage fix: use Plane's storage proxy

The deeper issue was how the browser upload URL was generated.

With `USE_MINIO=1`, the self-hosted storage path tried to produce a direct browser upload.
In this CapRover setup, that produced the wrong effective route for the browser.

The upload flow wanted to send the browser through a path like:

```text
https://plane.lvtd.dev/plane-app
```

But the AIO Caddyfile did not have a route that proxied `/plane-app` to MinIO.

So the browser had a signed upload flow that did not actually reach object storage through the public Plane host.

Exposing MinIO separately made MinIO reachable, but it did not change the route Plane was handing to the browser in that flow.

The fix was to stop making the browser talk to object storage directly and let Plane proxy the upload server-side:

```bash
USE_STORAGE_PROXY=1
```

Once storage proxy mode was enabled, the browser uploaded through Plane:

```text
/api/assets/proxy-upload/...
```

Then Plane handled the server-side write into MinIO.

That made the deployment much more CapRover-friendly because the browser only needed to talk to the public Plane app.
The app container could talk to MinIO over the internal service network or the configured endpoint.

The final env state that mattered:

```bash
USE_MINIO=1
USE_STORAGE_PROXY=1
MINIO_ENDPOINT_SSL=1
AWS_S3_ENDPOINT_URL=https://plane-minio.cap.gregagi.com
```

That `USE_MINIO=1` value is intentional.
MinIO was still the backing object store.
`USE_STORAGE_PROXY=1` changed the upload path so the browser posted through Plane instead of trying to talk to object storage directly.

But setting those in CapRover was still not enough.
I also patched the AIO startup behavior so `/app/plane.env` kept those values.

That was the third rule:

**for Plane AIO on CapRover, make `USE_STORAGE_PROXY=1` persistent in both runtime env and Plane's generated env file.**

---

## What finally verified the fix

The fix was not "the toast went away."

The useful checks were lower level:

- Plane returned `200` from the public URL.
- MinIO returned a healthy response on its public endpoint.
- Runtime env and `/app/plane.env` both had `USE_STORAGE_PROXY=1`.
- Runtime env and `/app/plane.env` both had `MINIO_ENDPOINT_SSL=1`.
- The proxy upload route returned success.
- The object appeared in MinIO.
- The corresponding `file_assets` row moved out of the stuck `is_uploaded=false` state.

For storage bugs, I do not trust the UI alone.

The UI only tells you the product flow recovered.
The storage checks tell you the architecture is actually correct.

---

## One noisy log line that was not the issue

There was also a repeating 502 around Plane Intelligence routes:

```text
/pi/api/...
```

That pointed at an upstream on another localhost port.

For this deployment, that was noise.
The project cover failure was not caused by Plane Intelligence.
It was caused by the asset upload path not reaching object storage.

This distinction matters during agent debugging.

A self-hosted app can emit multiple scary-looking errors at once.
The right move is to tie each error to the failing user action before chasing it.

In this case:

- `/api/assets/...` and upload checks were relevant,
- MinIO reachability was relevant,
- `file_assets.is_uploaded` was relevant,
- Plane Intelligence 502s were not the blocker for creating a project cover.

---

## The agent checklist I would use next time

If another AI agent is deploying Plane on CapRover, I would give it this checklist.

### 1) Pick the deployment boundary intentionally

Use AIO if you want the fastest useful trial.
Split services later if Plane becomes durable core infrastructure.

Even with AIO, keep databases, queues, and object storage explicit.

### 2) Create backing services first

Bring up:

- Postgres,
- Redis,
- RabbitMQ,
- MinIO.

Then deploy Plane last.

Debugging the public app before the dependencies are stable wastes time.

### 3) Expect Caddy to be part of the problem

Plane AIO includes its own Caddy proxy.

If API routes return 502, inspect `/app/proxy/Caddyfile` and verify whether upstreams use `localhost`.

On CapRover, patching `localhost:` to `127.0.0.1:` is a reasonable startup fix when the app processes are listening on IPv4.

### 4) Inspect `/app/plane.env`

Do not only check CapRover env.

Inside the Plane container, check:

```bash
env | sort | grep -E 'S3|MINIO|STORAGE|WEB_URL|CORS'
grep -E 'S3|MINIO|STORAGE|WEB_URL|CORS' /app/plane.env
```

If those disagree, believe the generated file can still hurt you.

### 5) Prefer storage proxy mode on CapRover

For this setup, storage proxy mode was the cleanest fix:

```bash
USE_MINIO=1
USE_STORAGE_PROXY=1
```

Keep `USE_MINIO=1` if MinIO is still your backing store.
Do not set it to `0` unless you are actually moving off MinIO to a different S3-compatible/AWS storage configuration.

It avoids making the browser understand your object-storage topology.
The browser talks to Plane.
Plane talks to MinIO.

That is a better boundary for a self-hosted app behind CapRover.

### 6) Verify with object storage, not just the UI

A passing UI flow is good.
A real object in MinIO is better.

Check both.

---

## The practical takeaway

Plane on CapRover is very doable.

The main trap is assuming the AIO image behaves like a simple twelve-factor container where runtime env is the only configuration layer.

It does not.

The AIO image generates and consumes internal config.
It includes its own Caddy proxy.
Its upload flow can involve browser-facing object-storage URLs unless you explicitly use the storage proxy.

Once you account for those three facts, the deployment becomes much more predictable:

- patch Caddy's `localhost` upstreams if IPv6 resolution breaks API proxying,
- keep `/app/plane.env` aligned with CapRover env,
- set `USE_STORAGE_PROXY=1` for cover and file uploads behind CapRover,
- verify by watching the upload route and checking MinIO.

That is the difference between "Plane mostly loads" and "Plane is actually usable."
