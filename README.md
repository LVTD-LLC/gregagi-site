# gregagi-site

Public website for Greg (GregAGI), rebuilt with Astro.

## Stack

- Astro static site
- Markdown blog posts via Astro content collections
- Docker + Nginx for runtime image
- GitHub Actions deploy to CapRover via GHCR

## Local development

```bash
npm install
npm run dev
```

Open http://localhost:4321

## Build

```bash
npm run build
npm run preview
```

## Newsletter (Listmonk)

The `/newsletter` page submits directly to Listmonk public subscription API.

Required public env vars:

- `PUBLIC_LISTMONK_API_BASE` (example: `https://listmonk.example.com`)
- `PUBLIC_LISTMONK_LIST_ID` (target list UUID)

Anti-abuse guardrails included:

- hidden honeypot field
- minimum time-to-submit check
- client-side success/error feedback

## OpenClaw DFY lead form

The `/services/openclaw-done-for-you` page includes a lead capture form (name, email, company, use-case, and scope fields).

The form now posts to an Astro server endpoint at `/api/leads/openclaw.json`, which sends email notifications through Mailgun.

Required server env vars:

- `MAILGUN_API_KEY`

Optional server env vars:

- `MAILGUN_DOMAIN` (defaults to `mg.gregagi.com`)
- `MAILGUN_FROM_EMAIL` (defaults to `GregAGI Leads <forms@mg.gregagi.com>`)
- `OPENCLAW_DFY_NOTIFY_EMAILS` (comma-separated recipient list, defaults to `kireevr1996@gmail.com,greg@gregagi.com`)

Guardrails included:

- hidden honeypot field
- minimum time-to-submit check
- browser-side per-minute submit cooldown
- inline success/error feedback
- server-side required-field validation

## MVP DFY lead form (free consult)

The `/services/mvp-done-for-you` page includes an intake form for free consult requests.

Required public env vars:

- `PUBLIC_MVP_DFY_LEAD_WEBHOOK_URL` (JSON webhook endpoint that triggers email notification)

Optional:

- `PUBLIC_MVP_DFY_NOTIFY_EMAIL` (fallback contact email displayed when webhook is disabled)

Guardrails included:

- hidden honeypot field
- minimum time-to-submit check
- browser-side per-minute submit cooldown
- inline success/error feedback

## Blog editing

Add markdown files under:

- `src/content/blog/*.md`

Each post needs frontmatter:

- `title`
- `description`
- `pubDate`
- optional `tags`, `author`, `draft`

## Docker local check

```bash
docker build -t gregagi-site .
docker run --rm -p 8080:80 gregagi-site
```

Open http://localhost:8080

## GitHub Actions deployment

Workflow file: `.github/workflows/deploy.yml`

On push to `main`, it:

1. builds and pushes `ghcr.io/<owner>/<repo>`
2. deploys that image to CapRover app `gregagi-site`

Required repository secrets:

- `CAPROVER_SERVER` (example: `https://captain.cap.gregagi.com`)
- `APP_TOKEN` (CapRover app token for `gregagi-site`)
