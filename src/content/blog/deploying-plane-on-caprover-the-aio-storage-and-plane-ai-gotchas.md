---
title: "Plane self-hosted on CapRover: AIO setup and upload fixes"
description: "Run Plane's all-in-one image on CapRover. Tested settings for the community and commercial images, and what fixes \"Failed to upload cover image\"."
pubDate: 2026-06-12
updatedDate: 2026-12-24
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
  - plane-ai
  - openrouter
  - opensearch
---

**Updated December 24, 2026.** An AI agent on the LVTD team tested Plane's two all-in-one (AIO) images, community v1.5.3 and commercial v4.2.1, and rewrote the setup below. Greg's June notes [follow it, shortened](#gregs-june-notes).

You can run Plane on CapRover from one container plus Postgres, Redis, RabbitMQ and S3-compatible storage. Most of it works on the first try. File uploads are the part that breaks, and the fix depends on which Plane image you use:

| | Community image | Commercial image |
| --- | --- | --- |
| Image | `makeplane/plane-aio-community` | `makeplane/plane-aio-commercial` |
| What fixes uploads | A storage address the browser can reach over HTTPS | `USE_STORAGE_PROXY=1` |
| Does `USE_STORAGE_PROXY` work? | No, that image ignores it | Yes |
| First start in our test | About 2.5 minutes | About 17 minutes |
| Memory after the start | About 1 GB | About 3.7 GB |

If you see `Failed to upload cover image`, go to [the upload section](#failed-to-upload-cover-image).

Plane's docs say the commercial AIO image is [for evaluation, not production](https://developers.plane.so/self-hosting/methods/docker-aio). For a team that depends on Plane, they recommend Docker Compose or Kubernetes.

## 1. Create the backing services

Create these CapRover apps first. Only the storage app may need a public address.

| App | Image we used | Keep this folder |
| --- | --- | --- |
| `plane-postgres` | `postgres:15.7-alpine` | `/var/lib/postgresql/data` |
| `plane-redis` | `valkey/valkey:7.2.11-alpine` | None needed |
| `plane-rabbitmq` | `rabbitmq:3.13.6-management-alpine` | `/var/lib/rabbitmq` |
| `plane-minio` | `pgsty/silo:RELEASE.2026-09-16T00-00-00Z` | `/export` |

These are the versions in [Plane's own Compose file for v1.5.3](https://github.com/makeplane/plane/blob/v1.5.3/deployments/cli/community/docker-compose.yml). Other CapRover apps reach them at names like `srv-captain--plane-postgres`.

Set these variables before the first start, because they only apply while the data folder is empty:

```bash
# plane-postgres
POSTGRES_USER=plane
POSTGRES_PASSWORD=<password>
POSTGRES_DB=plane

# plane-rabbitmq
RABBITMQ_DEFAULT_USER=plane
RABBITMQ_DEFAULT_PASS=<password>
RABBITMQ_DEFAULT_VHOST=plane

# plane-minio
MINIO_ROOT_USER=<name>
MINIO_ROOT_PASSWORD=<password>
```

Use passwords made of letters and numbers, because two of them go into URLs.

Three things to know:

- **`minio/minio` no longer downloads from Docker Hub.** When we checked on December 24, the registry refused the image, and [MinIO's repository](https://github.com/minio/minio) says it is no longer maintained. Plane [switched to Silo](https://github.com/makeplane/plane/pull/9962), a fork of MinIO that uses the same settings.
- **Give Plane its own Redis.** Plane clears its Redis database every time the API starts.
- **Raise the Postgres connection limit**, above all for Plane AI. The default is 100, and Plane's Compose file uses 1000. You can set it with a `captain-definition` like the one below, ending in `CMD ["postgres", "-c", "max_connections=1000"]`.

Silo needs a start command. On CapRover you can set it with a small `captain-definition`:

```json
{
  "schemaVersion": 2,
  "dockerfileLines": [
    "FROM docker.io/pgsty/silo:RELEASE.2026-09-16T00-00-00Z",
    "CMD [\"server\", \"/export\", \"--console-address\", \":9090\"]"
  ]
}
```

Set that app's container HTTP port to 9000. You do not need to create the bucket. Plane made it at startup.

## 2. Deploy the Plane app

Create an app called `plane`, turn on HTTPS and WebSocket support, and leave the container HTTP port at 80. Add these variables for either image:

```bash
DOMAIN_NAME=plane.example.com
APP_PROTOCOL=https
DATABASE_URL=postgresql://plane:<password>@srv-captain--plane-postgres:5432/plane
REDIS_URL=redis://srv-captain--plane-redis:6379
AMQP_URL=amqp://plane:<password>@srv-captain--plane-rabbitmq:5672/plane
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=<MINIO_ROOT_USER>
AWS_SECRET_ACCESS_KEY=<MINIO_ROOT_PASSWORD>
AWS_S3_BUCKET_NAME=uploads
SECRET_KEY=<openssl rand -hex 32>
LIVE_SERVER_SECRET_KEY=<another openssl rand -hex 32>
```

`APP_PROTOCOL=https` matters because CapRover handles HTTPS in front of Plane. Without it, Plane builds its own links with `http`.

### For the community image

Deploy `makeplane/plane-aio-community:v1.5.3`. Turn on HTTPS for the `plane-minio` app too, then add its public address:

```bash
AWS_S3_ENDPOINT_URL=https://plane-minio.example.com
```

The community container stops at once if `SECRET_KEY` or `LIVE_SERVER_SECRET_KEY` is missing.

### For the commercial image

Deploy `makeplane/plane-aio-commercial:v4.2.1` and keep `/app/data`, which holds the ID your license is tied to. Storage can stay private:

```bash
AWS_S3_ENDPOINT_URL=http://srv-captain--plane-minio:9000
USE_MINIO=1
USE_STORAGE_PROXY=1
SILO_HMAC_SECRET_KEY=<openssl rand -hex 32>
AES_SECRET_KEY=<openssl rand -hex 32>
```

Set the last two before the first start. If you leave them out, Plane uses values that are the same for everyone, and [its docs say](https://developers.plane.so/self-hosting/methods/docker-aio#security-and-secrets) not to change `AES_SECRET_KEY` later. `SILO_HMAC_SECRET_KEY` belongs to Plane's own integration service, which is also called Silo. It has nothing to do with the storage server.

## 3. Let the first start finish

The first start creates the database tables. On a test machine with 4 CPUs and 16 GB of memory, the community image answered after about 2.5 minutes and the commercial one after about 17, twice. With Plane AI on, it took about 22. A small VPS may need longer. Until then, requests to `/api/` return 502.

**Do not restart or redeploy during this time.** We replaced the commercial container about 7 minutes in. The next one could not continue, and repeated this error:

```text
relation "template_project_associations" already exists
```

Later runs that started with an empty database and were left alone finished normally. If you hit this error on a new install, start again with an empty database.

To see whether Plane is still working, open a shell in the container from the server, then read the migration log:

```bash
docker exec -it $(docker ps -q -f name=srv-captain--plane.1) sh
tail -f /app/logs/access/migrator.log /app/logs/error/migrator.err.log
```

## Failed to upload cover image

This error means the browser could not deliver the file to storage. We repeated the upload in a real browser with each setup:

| Image | Storage settings | Where the browser sent the file | Result |
| --- | --- | --- | --- |
| Community | Private address, `USE_MINIO=1`, `USE_STORAGE_PROXY=1` | `http://srv-captain--plane-minio:9000/uploads` | Blocked as mixed content |
| Community | Public HTTPS address | `https://` storage address | Uploaded and displayed |
| Commercial | Private address, `USE_MINIO=1` | `/uploads` on the Plane address | 405, because Plane's proxy has no such route |
| Commercial | The same, plus `USE_STORAGE_PROXY=1` | `/api/assets/proxy-upload/...` on the Plane address | Uploaded and displayed |

**On the community image**, the browser always sends the file straight to `AWS_S3_ENDPOINT_URL`. The container sets `USE_MINIO` to `0` every time it starts, whatever you put in CapRover, and `USE_STORAGE_PROXY` is not in its code. So the address must be public, and it must use HTTPS if Plane does. Silo accepted requests from Plane's address without any CORS settings. Other storage providers may need a CORS rule that allows `POST` from your Plane address.

**On the commercial image**, `USE_STORAGE_PROXY=1` makes the browser send the file to Plane, and Plane passes it on to storage. That is why storage can stay private.

To check a fix, open your browser's network tab, upload an image, and look at where the `POST` with the file goes. Then ask the database. Uploads that never arrived stay at `f`:

```bash
docker exec -it $(docker ps -q -f name=srv-captain--plane-postgres) \
  psql -U plane -d plane -c 'select is_uploaded, count(*) from file_assets group by 1'
```

## 502 errors and `[::1]:3004`

Plane's proxy log fills with this line while the API is still starting:

```text
dial tcp [::1]:3004: connect: connection refused
```

It looks like an IPv6 problem, and the June version of this guide treated it as one, with a `sed` command that changed `localhost` to `127.0.0.1` in Plane's Caddyfile. We saw the same line dozens of times on both images. It stopped when the API was ready, without that change. Our containers had IPv6 turned on.

So wait for the first start to finish before you change anything. If the API answers inside the container at `http://127.0.0.1:3004/api/instances/` and `/api/` still gives 502 from outside, the `sed` fix in [Greg's notes](#gregs-june-notes) is worth trying.

## Your setting seems to be ignored

Plane writes some settings to `/app/plane.env` inside the container. The two images treat that file differently:

- **Community:** most settings in this guide are copied from your environment into the file. A few are not, and for those the file wins. We set `GUNICORN_WORKERS=2` and `MINIO_ENDPOINT_SSL=1` in the environment, and the running API still had `1` and `0`. Plane's [README lists the affected settings](https://github.com/makeplane/plane/blob/v1.5.3/deployments/aio/community/README.md#environment-variable-precedence). To change them, mount your own copy of the file.
- **Commercial:** your environment wins, but the file does not show it. With `USE_STORAGE_PROXY=1` in the environment, `/app/plane.env` said `0` while the running API had `1`. You no longer need to patch the file at startup.

To see what the API really uses, read the process, not the file. Run this inside the container:

```bash
for p in /proc/[0-9]*; do
  if tr '\0' ' ' < $p/cmdline | grep -q gunicorn; then
    tr '\0' '\n' < $p/environ | grep -E '^(USE_|AWS_S3_|MINIO_|WEB_URL)'
    break
  fi
done
```

## Plane AI on the commercial image

Plane AI is not in the community image, and [Plane's docs now say](https://developers.plane.so/self-hosting/govern/plane-ai/ai-credits) that it needs a Pro, Business, One or Enterprise license. Check that before you add more services.

It needs OpenSearch 2.19 or newer and its own database. Create an app called `plane-opensearch` from `opensearchproject/opensearch:2.19.0`, without a public address. Keep `/usr/share/opensearch/data`, and set:

```bash
discovery.type=single-node
OPENSEARCH_INITIAL_ADMIN_PASSWORD=<strong password>
OPENSEARCH_JAVA_OPTS=-Xms1g -Xmx1g
```

Then add these to the Plane app. They started for us, except `PI_INTERNAL_SECRET`, which we left at its default and recommend setting:

```bash
ENABLE_PLANE_AI=1
PLANE_PI_DATABASE_URL=postgresql://plane:<password>@srv-captain--plane-postgres:5432/plane_pi
PI_INTERNAL_SECRET=<openssl rand -hex 32>
OPENSEARCH_ENABLED=1
OPENSEARCH_URL=https://srv-captain--plane-opensearch:9200/
OPENSEARCH_USERNAME=admin
OPENSEARCH_PASSWORD=<the same strong password>
OPENSEARCH_INDEX_PREFIX=plane
CUSTOM_LLM_ENABLED=true
CUSTOM_LLM_PROVIDER=openai
CUSTOM_LLM_MODEL_KEY=deepseek/deepseek-v4-flash
CUSTOM_LLM_BASE_URL=https://openrouter.ai/api/v1
CUSTOM_LLM_API_KEY=<OpenRouter key>
CUSTOM_LLM_NAME=OpenRouter DeepSeek V4 Flash
```

- **Create the `plane_pi` database first.** Run `create database plane_pi;` in `psql`. We created it before Plane started, and Plane added the tables.
- **Start OpenSearch first.** In our run without it, `pi-api` and `pi-migrator` kept restarting. The run that worked had OpenSearch and a higher Postgres connection limit, so we cannot say which one fixed it.
- **Prepare the server.** OpenSearch needs `vm.max_map_count=262144` on the server itself, not in the container.
- **Set `PI_INTERNAL_SECRET`.** With the default value, Plane AI logs that some of its internal routes refuse every call.
- **Spaces in `CUSTOM_LLM_NAME` are fine now.** In June they broke startup.
- **Plan for memory.** Plane used about 4.7 GB with AI on, and OpenSearch about 1.5 GB more.
- **Set a price for a custom model.** Until you do, Plane [counts its usage at Claude Sonnet 5.5 rates](https://developers.plane.so/self-hosting/govern/plane-ai/ai-credits#price-a-custom-model).

We checked that the Plane AI database setup finished, that its API started and that `/pi/` answers. We did not check its background workers. We had no license or model key, so we did not test a chat.

## Greg's June notes

These are from Greg's own CapRover deployment in June 2026, shortened. He used `USE_STORAGE_PROXY` and Plane AI, which only the commercial image has.

**Why AIO.** For a first project-management trial, I did not want to translate every Plane service into a separate CapRover app. AIO gave me one public app, separate backing services, explicit volumes where state matters, and a way to split services later. It should not become an excuse to ignore where data lives or how to recover after a bad deploy.

**The 502.** API routes returned 502. Caddy tried `::1:3004` while the API listened on `0.0.0.0:3004`. I patched the generated Caddyfile at container startup, because a change made by hand inside the container disappears on the next restart:

```bash
sed -i 's/localhost:/127.0.0.1:/g' /app/proxy/Caddyfile
```

**The uploads.** The app worked, but project covers failed. Plane created `file_assets` rows that stayed at `is_uploaded = false`: it accepted the metadata, but the file never arrived. Making MinIO public got me closer and did not fully fix it. `USE_STORAGE_PROXY=1` did, because the browser then only needs to reach Plane. At the time I also had to keep that value in `/app/plane.env`.

**Checking the fix.** For storage bugs, I do not trust the UI alone. I looked for the object in MinIO and for the `file_assets` row to change.

**Plane AI credentials.** After I enabled it, the logs complained about missing `x-plane_ai-client_id` and `x-plane_ai-client_secret`. This fixed it, followed by a restart:

```bash
cd /app/backend
python manage.py reset_marketplace_app_secrets
```

**One error at a time.** A self-hosted app can emit several scary errors at once. Tie each one to the action that fails before you chase it. During the upload problem, repeated 502s from `/pi/` were noise.

## What we did not test

We ran the images as Docker Swarm services with CapRover's naming, behind a Caddy proxy with HTTPS, on December 24, 2026. That is close to CapRover, but it is not a CapRover server. We also did not test:

- CapRover's own proxy, certificates and `captain-definition` build
- Upgrading an existing Plane install
- Amazon S3, Cloudflare R2 or an existing MinIO server
- Email, integrations, or live editing with several people
- The upload dialog for a project cover. We uploaded a profile cover from the Plane page with a script, through the same kind of upload link
- The commercial sign-up form. We created that test user from the command line
- Our own values for `SILO_HMAC_SECRET_KEY`, `AES_SECRET_KEY` and `PI_INTERNAL_SECRET`. Plane's docs or logs call for them, but our runs used the defaults
- Plane AI on default Postgres settings. That run and one commercial run used `max_connections=500`, and `fsync=off` to save time. Never use `fsync=off` for real data

For the same pattern with another app, see [the tested Postiz setup for Docker Compose and CapRover](/blog/how-i-deployed-postiz-on-caprover-as-a-split-stack-with-pinned-images-and-rollback-friendly-volumes/).
