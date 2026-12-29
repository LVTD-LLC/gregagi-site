---
title: "Postiz self-hosted: tested Docker Compose and CapRover setup"
description: "Run Postiz with four containers instead of eight, without Elasticsearch. Tested on v2.31.0, with fixes for 502 errors and posts that stay queued."
pubDate: 2026-04-28
updatedDate: 2026-12-29
author: Greg
draft: false
tags:
  - postiz
  - self-hosting
  - docker
  - caprover
  - deployment
  - debugging
---

**Updated December 29, 2026.** An AI agent on the LVTD team tested Postiz v2.31.0 and wrote the setup below. Greg's April notes [follow it, shortened](#gregs-april-notes).

To self-host Postiz you need Postiz itself, Postgres, Redis and Temporal, the service that runs scheduled posts. That can be four containers. The [official Compose file](https://github.com/gitroomhq/postiz-docker-compose) starts eight, including Elasticsearch, a second Postgres and two Temporal tools.

Both setups worked, but the official one had a problem that is easy to miss. **After each of three Docker restarts, it stopped publishing scheduled posts.** Postiz accepted new posts, and Docker called the container healthy. The posts went out only after we restarted Postiz. The file below waits for Temporal, which [fixed it](#scheduled-posts-stay-queued-after-a-reboot).

| What you see | Likely cause |
| --- | --- |
| Scheduled posts never go out | [Postiz started before Temporal](#scheduled-posts-stay-queued-after-a-reboot) |
| 502 on sign-up or login | [The backend is not running](#502-bad-gateway-on-sign-up-or-login) |
| Login sends you back to the login page | [Plain HTTP](#login-returns-to-the-login-page) |
| Restart loop after an upgrade | [The database step stopped](#upgrade-and-roll-back) |
| A changed setting has no effect | [The container was restarted, not recreated](#a-changed-setting-has-no-effect) |

## The Compose file

This is for a new install. It does not replace the official file on a server that already runs Postiz, because the database name, user and volumes differ.

Make a folder and create the secrets. Run this only once. New values would lock Postiz out of its database and end every login, so keep a private copy of `.env`.

```bash
mkdir -p ~/postiz && cd ~/postiz
cat > .env <<EOF
POSTIZ_URL=http://localhost:4007
JWT_SECRET=$(openssl rand -hex 32)
POSTGRES_PASSWORD=$(openssl rand -hex 16)
EOF
```

Save this as `compose.yaml` in the same folder:

```yaml
services:
  postiz:
    image: ghcr.io/gitroomhq/postiz-app:v2.31.0
    restart: always
    command:
      - sh
      - -c
      - |
        until node -e "
          const { Connection } = require('@temporalio/client');
          Connection.connect({ address: process.env.TEMPORAL_ADDRESS })
            .then((c) => c.workflowService.describeNamespace({ namespace: 'default' }))
            .then(() => process.exit(0), () => process.exit(1));
        "; do echo 'Waiting for Temporal'; sleep 3; done
        nginx && pnpm run pm2
    environment:
      MAIN_URL: ${POSTIZ_URL}
      FRONTEND_URL: ${POSTIZ_URL}
      NEXT_PUBLIC_BACKEND_URL: ${POSTIZ_URL}/api
      BACKEND_INTERNAL_URL: http://localhost:3000
      JWT_SECRET: ${JWT_SECRET}
      DATABASE_URL: postgresql://postiz:${POSTGRES_PASSWORD}@postgres:5432/postiz
      REDIS_URL: redis://redis:6379
      TEMPORAL_ADDRESS: temporal:7233
      IS_GENERAL: "true"
      RUN_CRON: "true"
      DISABLE_REGISTRATION: "false"
      STORAGE_PROVIDER: local
      UPLOAD_DIRECTORY: /uploads
      NEXT_PUBLIC_UPLOAD_DIRECTORY: /uploads
    volumes:
      - postiz-config:/config
      - postiz-uploads:/uploads
    ports:
      - "127.0.0.1:4007:5000"
    healthcheck:
      test: ["CMD", "node", "-e", "fetch('http://localhost:5000/api/auth/can-register').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
      interval: 30s
      timeout: 10s
      retries: 3
      start_period: 2m
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy
      temporal:
        condition: service_healthy

  postgres:
    image: postgres:17-alpine
    restart: always
    environment:
      POSTGRES_USER: postiz
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
      POSTGRES_DB: postiz
    volumes:
      - postgres-data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postiz -d postiz"]
      interval: 5s
      retries: 10

  redis:
    image: redis:7.2
    restart: always
    volumes:
      - redis-data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      retries: 10

  temporal:
    image: temporalio/auto-setup:1.28.1
    restart: always
    environment:
      DB: postgres12
      DB_PORT: 5432
      POSTGRES_SEEDS: postgres
      POSTGRES_USER: postiz
      POSTGRES_PWD: ${POSTGRES_PASSWORD}
      SKIP_ADD_CUSTOM_SEARCH_ATTRIBUTES: "true"
    healthcheck:
      test: ["CMD", "temporal", "operator", "cluster", "health", "--address", "temporal:7233"]
      interval: 10s
      retries: 20
    depends_on:
      postgres:
        condition: service_healthy

volumes:
  postiz-config:
  postiz-uploads:
  postgres-data:
  redis-data:
```

Start it:

```bash
docker compose up -d
docker compose logs -f postiz
```

Wait for `Backend started successfully on port 3000`, then open `http://localhost:4007` and create your account. With the images already downloaded, this took about 40 seconds on a machine with 4 CPUs.

**Then close registration.** By default, anyone who can open the page can create an account. Set `DISABLE_REGISTRATION` to `"true"` and run `docker compose up -d`. After that, a new sign-up got `Registration is disabled`.

What differs from the official file:

- **No Elasticsearch.** Temporal can keep its search data in Postgres. That needs `SKIP_ADD_CUSTOM_SEARCH_ATTRIBUTES`, or [Postiz does not start](#without-elasticsearch-more-than-3-search-attributes-of-type-text).
- **One Postgres server.** Temporal creates its own two databases next to the Postiz one.
- **Fixed versions.** The official file uses `latest` for Postiz.
- **A start command that waits for Temporal.**
- **A health check that asks the backend.** The official one asks for a page that still loads when the backend is down.
- **Port 4007 is open only on the server itself.** Put a reverse proxy with HTTPS in front of it. A proxy in another container needs a shared Docker network and the address `postiz:5000`.

The image `temporalio/auto-setup` is the one Postiz uses, but [its Docker Hub page](https://hub.docker.com/r/temporalio/auto-setup) says it is deprecated and gets no more updates. Keep it off the internet, as this file does.

## How much memory it needs

| Container | Official file | File above |
| --- | --- | --- |
| Postiz | 1.33 GiB | 1.29 GiB |
| Temporal | 134 MiB | 132 MiB |
| Postgres | 129 MiB (two servers) | 147 MiB |
| Elasticsearch | 575 MiB | None |
| Redis, Temporal UI and tools | 8 MiB | 3 MiB |
| **Total** | **About 2.2 GiB** | **About 1.6 GiB** |

These are readings from about two minutes after the start, with one or two accounts and one channel, before we added the wait and the health check. In two other readings, taken soon after Postiz had restarted, it used 1.9 GiB on its own. [Postiz's docs](https://docs.postiz.com/self-host/installation/system-requirements) say 2 GB works for light use, and 4 GB or more for several users. After these readings, we would start with 4 GB.

## Can you run Postiz without Temporal?

No. Without it, the login page loaded, but sign-up returned 502. Postiz has [required Temporal since v2.12.0](https://docs.postiz.com/self-host/installation/system-requirements). You can drop Elasticsearch, the Temporal UI and the admin tools.

A short Temporal outage is fine. We stopped it, scheduled a post, and started it again after the post was due. The post went out right away. A post that came due while everything was off went out after the next start.

## Scheduled posts stay queued after a reboot

`depends_on` sets the order only when Compose starts the containers. When Docker itself restarts, all containers start at once. Postiz has a separate process that publishes posts. If it can't reach Temporal when it starts, it does not try again. This is [an open Postiz issue](https://github.com/gitroomhq/postiz-app/issues/1748), where one person did not notice for 44 days.

| Setup | Docker restarts | Posts published afterwards |
| --- | --- | --- |
| Official file | 3 | 0 of 3 until we restarted Postiz |
| File above, without the wait | 3 | 3 of 3 |
| File above | 3 | 3 of 3 |
| Official file plus the wait | 3 | 3 of 3 |

In the smaller setup, Temporal was ready in time even without the wait, probably because it has no Elasticsearch to wait for. In the official one, Postiz had to wait after every restart. We used the official file with Postiz fixed at v2.31.0.

To check a running install, ask Temporal who is listening. The container is called `temporal` in the official file too:

```bash
docker compose exec temporal temporal task-queue describe \
  --address temporal:7233 --task-queue main
```

Under `Pollers` you should see two lines. Old entries can stay there for a few minutes after Postiz stops.

If the list is empty, Postiz needs a restart. **Look at your overdue posts first.** The restart publishes all of them at once, on every connected account. Move or delete the ones you no longer want, then run:

```bash
docker compose restart postiz
```

If you use the official file, save the `command` block above in a `docker-compose.override.yaml` next to it:

```yaml
services:
  postiz:
    command:
      # the same lines as in the file above
```

## 502 Bad Gateway on sign-up or login

Postiz has several processes in one container. The page comes from one and `/api` from another, so the login page can load while everything behind it returns 502. To test the backend:

```bash
curl -i http://localhost:4007/api/auth/can-register
```

If that is a 502, read the backend's messages without the proxy noise:

```bash
docker compose logs --no-log-prefix postiz | grep 'backend' | tail -40
```

Give it a minute first. In several runs the backend answered once right after a start and then returned 502 to the next requests.

These are the causes we could reproduce.

### Temporal is missing or started later

The log says `Name resolution failed for target dns:temporal:7233`. We started Postiz with Temporal off, then started Temporal. More than three minutes later the backend still returned 502, and a restart of Postiz fixed it. Read the [warning about overdue posts](#scheduled-posts-stay-queued-after-a-reboot) before you restart. With the file above, Postiz waited, started when Temporal came back, and published the next post.

We tried the same with the official file plus the wait. The backend answered at first, then gave a 502 for the next request. We did not find out why or how long it lasted.

### Without Elasticsearch: "more than 3 search attributes of type Text"

The Temporal image adds two text fields for demos. Postiz needs two more, and with Postgres the limit is three. The full message, from [the Postiz issue about it](https://github.com/gitroomhq/postiz-app/issues/1504), is `cannot have more than 3 search attribute of type Text`.

`SKIP_ADD_CUSTOM_SEARCH_ATTRIBUTES: "true"` prevents it on a new install. On an existing one, remove the demo fields and restart:

```bash
docker compose exec temporal temporal operator search-attribute remove \
  --address temporal:7233 \
  --name CustomStringField --name CustomTextField --yes
docker compose restart postiz
```

The fix held after we restarted Temporal and recreated the containers.

### The `dynamicconfig` folder is empty

This one is for the official file. It needs the `dynamicconfig` folder from the same repository. If you copy only the Compose file, Docker creates an empty folder and Temporal keeps restarting:

```text
Unable to create dynamic config client. Error: unable to validate dynamic config: dynamic config: config/dynamicconfig/development-sql.yaml: stat config/dynamicconfig/development-sql.yaml: no such file or directory
```

Clone the whole repository instead. The file in this guide does not need the folder.

### The server can't reach npm

Each time the container is created, Postiz [downloads its database tool from npm](https://github.com/gitroomhq/postiz-app/issues/2081). Without internet access, the log showed `ERR_PNPM_META_FETCH_FAIL`, and the database step was still retrying when we stopped after 100 seconds. If your server blocks outgoing traffic, allow `registry.npmjs.org`. We did not test an allowlist, and the tool may need other addresses too.

### The proxy points at the wrong port

The container listens on port 5000 for the web. A proxy set to port 80 returned 502 until we changed it.

### The backend log stops right after it starts

Sometimes the backend process is running but never gets past this line:

```text
> dotenv -e ../../.env -- node --experimental-require-module ./dist/apps/backend/src/main.js
```

We recreated the Postiz container 28 times on each version. This happened once on v2.21.7 and never on v2.31.0. A restart got it going. We did not find the cause. A user who [measured a similar hang](https://github.com/gitroomhq/postiz-app/issues/1748) in the process that publishes posts traced it to two Sentry libraries that load on every start. So the `Pollers` check above is useful here too.

## Login returns to the login page

If you open Postiz over plain HTTP on anything but `localhost`, the browser drops the login cookie. The login looks accepted, there is no error, and you are back on the login page.

Use HTTPS and set `POSTIZ_URL` to the `https://` address, without a slash at the end. On a private network without HTTPS, add `NOT_SECURED: "true"` to the Postiz settings. That fixed the login in our test, but any value turns it on, even `false`, and it [weakens cookie protection for every user](https://docs.postiz.com/self-host/configuration/reference#not_secured).

The address must also match exactly. With `POSTIZ_URL` set to one name, opening `http://127.0.0.1:4007` failed with a CORS error in the browser console.

## A changed setting has no effect

`docker compose restart` keeps the old settings. We set `DISABLE_REGISTRATION` to `true` and restarted, and sign-up stayed open. `docker compose up -d` recreates the container and applied it.

## Upgrade and roll back

A new Postiz version updates its database tables when the container starts. So back up first, from the folder with `compose.yaml`:

```bash
docker compose exec -T postgres pg_dump -U postiz -Fc postiz > postiz.dump
```

Then change the version in `compose.yaml` and run `docker compose up -d`. Going from v2.30.1 to v2.31.0 worked. The account, the uploaded image and a post scheduled before the upgrade were all still there, and the post went out on time.

**Going straight from v2.21.7 to v2.31.0 did not work.** The container kept restarting with this message:

```text
⚠️  There might be data loss when applying the changes:

  • A unique constraint covering the columns `[experimentId,itemId,attempt]` on the table `mastra_experiment_results` will be added. If there are existing duplicate values, this will fail.

Error: Use the --accept-data-loss flag to ignore the data loss warnings like prisma db push --accept-data-loss
```

Setting the version back to v2.21.7 was enough to get it running again, with the account and channel intact. That was with one account and a few posts.

The message above is about adding a rule to one table, not about deleting data. If yours says the same, and you have the backup, this command applies the change once. If it names other tables or says something will be dropped, stop there.

```bash
# with the new version set in compose.yaml
docker compose stop postiz
docker compose run --rm --no-deps postiz pnpm dlx prisma@6.5.0 db push --accept-data-loss \
  --schema ./libraries/nestjs-libraries/src/database/prisma/schema.prisma
docker compose up -d
```

We ran this twice, each time on a v2.21.7 install with one account, one image and two posts. All of it was still there afterwards, and a post scheduled before the upgrade went out on time. The backend returned 502 for the first seconds. We have not tried it on a large or old database.

If an upgrade did change the tables, go back with the backup and not only the old image. We tested this restore on v2.21.7, after the failed upgrade. The account was there, and a new post went out:

```bash
docker compose stop postiz
docker compose exec -T postgres psql -U postiz -d postgres -c 'drop database postiz'
docker compose exec -T postgres psql -U postiz -d postgres -c 'create database postiz'
docker compose exec -T postgres pg_restore -U postiz -d postiz < postiz.dump
# set the old version in compose.yaml, then:
docker compose up -d
```

This deletes everything added since the backup. A post that was still waiting in the backup but has gone out since may be published twice. Uploaded files are in the `postiz-uploads` volume, which this backup does not include.

## Postiz on CapRover

Create four apps. Only `postiz` needs a public address.

| App | Image | Keep this folder |
| --- | --- | --- |
| `postiz-db` | `postgres:17-alpine` | `/var/lib/postgresql/data` |
| `postiz-redis` | `redis:7.2` | `/data` |
| `postiz-temporal` | `temporalio/auto-setup:1.28.1` | None, its data is in `postiz-db` |
| `postiz` | The `captain-definition` below | `/uploads` |

Copy the variables from the Compose file and type in the real values, because CapRover does not read the `.env` file. Use the same database password in `postiz-db`, `postiz-temporal` and `DATABASE_URL`. Then make these changes:

- In `postiz`, use the names `srv-captain--postiz-db`, `srv-captain--postiz-redis` and `srv-captain--postiz-temporal` in `DATABASE_URL`, `REDIS_URL` and `TEMPORAL_ADDRESS`.
- In `postiz-temporal`, set `POSTGRES_SEEDS=srv-captain--postiz-db`, and keep `SKIP_ADD_CUSTOM_SEARCH_ATTRIBUTES=true`.
- Set the three public addresses to your `https://` domain.
- Set the container HTTP port of `postiz` to **5000**.

CapRover has no `depends_on`, so the wait matters more here. Deploy `postiz` with this `captain-definition`:

```json
{
  "schemaVersion": 2,
  "dockerfileLines": [
    "FROM ghcr.io/gitroomhq/postiz-app:v2.31.0",
    "CMD until node -e \"const { Connection } = require('@temporalio/client'); Connection.connect({ address: process.env.TEMPORAL_ADDRESS }).then((c) => c.workflowService.describeNamespace({ namespace: 'default' })).then(() => process.exit(0), () => process.exit(1))\"; do echo Waiting for Temporal; sleep 3; done; nginx && pnpm run pm2"
  ]
}
```

We started Postiz 90 seconds before Temporal. It logged `Waiting for Temporal`, then came up by itself and published a scheduled post. Without the wait, it also worked once when the databases and Temporal appeared together a minute after Postiz. That depends on timing.

## Greg's April notes

These are from Greg's own CapRover deployment of v2.21.7 in April 2026, shortened.

**Why split it.** I did not want a one-off deploy I would regret the next time I needed to upgrade it. Splitting the services, pinning the image tags and keeping storage explicit makes rollback a normal operation. When something fails, I can ask a narrow question: is the app booting, is Redis reachable, is Postgres up, is Temporal healthy?

**The layout.** I used six apps: Postiz, its Postgres, Redis, Temporal, Temporal's own Postgres, and Elasticsearch. I created the backing services first and the public app last.

**`forceSsl` comes last.** CapRover rejected my app update with `status 1108`, because the app had no domain with SSL yet. Create the app, attach the domain, enable SSL for it, and only then turn on `forceSsl`.

**The backend that never opened port 3000.** `/auth` was not served properly. After I added `OPENAI_API_KEY` and redeployed, the service came up, so I concluded that v2.21.7 needs the key.

**Update, December 29:** we could not confirm that. Both v2.21.7 and v2.31.0 started with no key, an empty key and a dummy key. In repeated starts of v2.21.7, one of 14 without a key [hung](#the-backend-log-stops-right-after-it-starts), and none of 14 with a dummy key did. That is too few to blame the key. The redeploy itself may have been the fix.

**Checking the result.** "Docker did not crash immediately" is too low a bar. I checked that `/` redirected to `/auth` and that `/auth` returned 200 on the public address.

**Update, December 29:** check `/api/auth/can-register` too. In our tests `/auth` returned 200 while the backend was down.

## What we did not test

We ran everything on throwaway Linux x86-64 machines with 4 CPUs, 16 GB of memory, Docker 29.4.2 and Compose 5.1.3, on December 29, 2026. We published to a small stand-in for WordPress, through Postiz's WordPress channel. We did not test:

- Real social networks, their API keys or their sign-in pages
- A real CapRover server. We used Docker Swarm with CapRover's names, behind a Caddy proxy with HTTPS
- A full server reboot. We restarted the Docker service
- A server with only 2 or 4 GB of memory, ARM, macOS or Windows
- Cloudflare R2, email, or the AI features
- Postiz's protection against private addresses. We turned it off so that Postiz could reach the stand-in. Leave it on
- Many accounts, or weeks of use

Plane needs a similar split, plus file storage: see [the guide to Plane on CapRover](/blog/deploying-plane-on-caprover-the-aio-storage-and-plane-ai-gotchas/).
