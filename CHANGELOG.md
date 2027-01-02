# Changelog

## 2027-01-02
- Added a new guide, `OpenClaw gateway not running: causes and tested fixes`, with each cause reproduced on OpenClaw 2026.12.27 as a Linux service, in the official Docker image and by hand: a missing service, a Gateway that stops when you log out, a taken port, a broken config, a changed port, a removed Node version, wrong tokens, browser approval, and five Docker problems.
- Linked it from the OpenClaw cron, Telegram and 2026.4.26 posts.

## 2027-01-01
- Added a new guide, `Hermes Telegram not working: pairing, groups and tested fixes`, with each cause reproduced on Hermes v1.1.2: `/start` that never gets a reply, pairing codes sent once per 10 minutes, allowlists that drop people silently, `.env` edits that need a restart while `hermes config set` doesn't, group rules, refused tokens that `hermes status` doesn't show, two programs on one bot, and model errors.
- Linked it from the Hermes Docker Compose, Hermes cron and OpenClaw Telegram posts.

## 2026-12-31
- Rewrote the OpenClaw skills guide as `OpenClaw skills not working: causes and tested fixes`, with each cause reproduced on OpenClaw 2026.12.25: tool profiles that hide every skill while `skills check` calls them visible, a global `skills` command that hides the built-in skills, files that are skipped without an error, installs that land in the wrong folder, missing programs and keys, and allowlists. Greg's April advice stays, shortened, with the folder order updated.
- Linked it from the OpenClaw exec approvals, backup and 2026.4.26 posts.

## 2026-12-30
- Added a new guide, `OpenClaw Telegram not working: pairing, groups and fixes`, with each cause reproduced on OpenClaw 2026.12.24: pairing codes that are sent only once, allowlists that silently drop messages, group rules, commands refused after an owner is set, refused tokens, two programs on one bot, and model errors that look like Telegram errors.
- Linked it from the OpenClaw cron, exec approvals and 2026.4.29 posts.

## 2026-12-29
- Rewrote the Postiz on CapRover guide with a setup tested on Postiz v2.31.0: a four-container Compose file without Elasticsearch, a start command that waits for Temporal so scheduled posts keep going out after Docker restarts, causes of 502 errors, upgrades and rollback, and a CapRover version. Greg's April notes stay, shortened, without a private address. His note that v2.21.7 needs `OPENAI_API_KEY` could not be confirmed, and the guide says so.
- Updated the Postiz upgrade section: the database step was tested twice with an account, an image and posts, and kept them.
- Linked the guide from the Hermes Docker Compose post, and updated the link in the Plane post.

## 2026-12-28
- Added a new guide, `OpenClaw exec approval not working: causes and tested fixes`, with each cause reproduced on OpenClaw 2026.12.22: `allowlist miss`, prompts that never arrive in Telegram, scheduled jobs that can't wait for approval, the two sets of rules, and old commands that no longer work.
- Linked it from the OpenClaw cron, 2026.4.27 and 2026.4.29 posts.

## 2026-12-27
- Added a new guide, `Hermes Agent cron job not working: causes and tested fixes`, with each cause reproduced on Hermes v1.1.1: a stopped gateway, timezone changes, missed reminders, a different `PATH` on schedule, timeouts that still show `ok`, a refused model key, missing deliveries, blocked commands, restarts that kill a running job in Docker, and file ownership in Docker.
- Linked it from the Hermes Docker Compose, Slack and backup guides.
- Added a new guide, `OpenClaw cron job not working: causes and tested fixes`, with each cause reproduced on OpenClaw 2026.12.22 and in the Docker image: a stopped or switched-off scheduler, restarts, timezones, late hourly jobs, undelivered results that still show `ok`, timeouts, and the growing wait after repeated failures.
- Linked it from the Hermes cron, OpenClaw backup and OpenClaw 2026.4.27 posts.

## 2026-12-26
- Added a new guide, `Hermes Agent backup and restore: a tested guide`, run on Hermes v1.1.1 in a normal Linux install and in Docker: what the zip leaves out, restoring, moving to a new machine or into Docker, quick snapshots, and why default Docker backups double in size.
- Linked it from the Hermes Docker Compose, Hermes on CapRover and OpenClaw backup guides, and fixed a missing comma in the Compose guide.

## 2026-12-25
- Added a new guide, `Hermes Agent Docker Compose: tested file, Webapp and Ollama`, run on Hermes v1.1.1: a working compose file, file ownership, which `.env` wins, upgrades and rollback, and the Ollama context setting that stops the prompt from being cut.
- Checked the Hermes CapRover and Slack guides against v1.1.1 and linked them to the new guide.

## 2026-12-24
- Rewrote the Plane on CapRover guide with settings tested on Plane's community v1.5.3 and commercial v4.2.1 all-in-one images: what fixes uploads on each, the slow first start, the `[::1]:3004` errors that stop on their own, and Silo in place of the `minio/minio` image that no longer downloads. Greg's June notes stay, shortened.
- Linked the guide from the Postiz and CapRover API posts.

## 2026-12-23
- Rewrote the OpenClaw headless browser guide with a tested setup for OpenClaw 2026.12.18: local Chromium, Browserless 2.67.0, the `allowedHostnames` setting that private hostnames need, session limits, and what each "Remote CDP is not reachable" error means. Greg's April notes stay, shortened, with one claim about `attachOnly` corrected.
- Linked the guide from the OpenClaw backup guide and the OpenClaw 2026.4.27 post.

## 2026-12-22
- Added a new guide, `OpenClaw backup and restore: a tested guide`, run on OpenClaw 2026.12.18, with links from two existing OpenClaw posts.
- Posts not written by Greg now name their own author in the structured data instead of Greg.
- Redirects go straight to https instead of passing through http, and missing posts and topics return a 404 instead of redirecting to one.
- Code blocks are readable in light mode, long inline code wraps on phones, and links to a section no longer hide its heading under the menu.
- Corrected the Hermes on CapRover guide: the May wrapper image restart-loops on the current Hermes image, and its Codex sign-in command and dashboard setup no longer work. Added a tested replacement and a fix for existing installs.
- Updated the Hermes Slack guide for Hermes v1.0.8: Agent view manifest, current scopes and events, and what a bad token looks like in the logs.
- Blog posts now show the date they were last updated.
- Notify IndexNow about sitemap pages, including removed ones, after each deploy.
- Added optional PostHog pageviews (`POSTHOG_PROJECT_TOKEN`) and Sentry server error reporting (`SENTRY_DSN`). Neither receives form contents.

## 2026-06-12
- Added new gregagi.com blog post: `Deploying Plane on CapRover: the AIO, storage, and Plane AI gotchas`.
- Captured the practical Plane self-hosting path on CapRover, including the AIO service layout, the Caddy `localhost` upstream issue, the `/app/plane.env` drift, the `USE_STORAGE_PROXY=1` fix for project cover uploads, and the follow-up Plane AI/OpenRouter setup.

## 2026-05-14
- Added new gregagi.com blog post: `Choosing a workflow orchestrator for agent-friendly ops`.
- Compared Prefect, Windmill, Dagster, Temporal, Airflow, Kestra, Inngest, and n8n through the lens of AI-agent-maintained operations and recommended a Prefect-first pilot with Windmill as the closest alternative.
- Polished blog post layout by widening posts to match the navbar width, moving the TOC out of the content column on wide screens, adding styled responsive markdown tables, and tightening code-fence top padding.
- Reworked blog post TOC into a lightweight collapsible in-article component and clarified the workflow-orchestrator recommendation criteria so Prefect/Windmill reads as an opinionated fit for the current use case, not a universal ranking.

## 2026-04-30
- Added new gregagi.com blog post: `OpenClaw 2026.4.29: less waiting, fewer silent failures`.
- Summarized the practical 2026.4.29 owner checklist across active-run steering, visible reply routing, people-aware memory, slow-host startup reliability, channel hardening, model/provider routing, and stricter security boundaries.
- Added new gregagi.com blog post: `OpenClaw 2026.4.27: fewer ways for your agent to get wedged`.
- Summarized the practical 2026.4.27 owner checklist across Codex Computer Use setup, manifest-first gateway startup, channel/media reliability, stricter model routing, and safer recovery paths.

## 2026-04-29
- Added new gregagi.com blog post: `OpenClaw 2026.4.26: the release that makes messy installs less fragile`.
- Started an owner-focused OpenClaw release-highlight post format with a front-loaded TL;DR focused on broadly applicable upgrade impact.
- Summarized the practical 2026.4.26 operator checklist across safer updates, plugin/config recovery, plugin install behavior, local model reliability, and stricter subagent allowlists.

## 2026-04-28
- Added new gregagi.com blog post: `How I gave my OpenClaw agent a browser on a headless VPS with Browserless and CapRover`.
- Added new gregagi.com blog post: `How I deployed Postiz on CapRover as a split stack with pinned images and rollback-friendly volumes`.
- Captured the practical Browserless-on-CapRover pattern for VPS-hosted OpenClaw agents, including why remote CDP beats local browser launch and why `attachOnly` matters.
- Captured the practical Postiz-on-CapRover deployment shape, including service splitting, persistence boundaries, the `forceSsl` ordering gotcha, and the `OPENAI_API_KEY` startup trap.
- Verified successful site build after adding the Postiz deployment write-up.

## 2026-04-26
- Added new gregagi.com blog post: `How an Astro SSR migration broke blog post pages, and the slug-first fix that stopped the 500s`.
- Added new gregagi.com blog post: `When the CapRover CLI breaks in automation: a practical raw API and multipart upload workaround`.
- Added new gregagi.com blog post: `How to deploy a Vite SPA on CapRover without 404s: Bun build, nginx, and Vue history fallbacks`.
- Captured the route-level failure pattern, the SSR/static mismatch behind the incident, and the slug-first runtime lookup fix that restored post pages.
- Captured the practical raw-API fallback path when CapRover CLI prompt handling breaks unattended automation.
- Captured the default static-SPA deployment pattern for CapRover, centered on nginx `try_files` history fallback behavior.
- Added repo-local `gregagi-posts` skill under `skills/` to preserve Greg house-style guidance for future blog posts.
- Captured reusable editorial rules from the merged OpenClaw skills post review, including cutting filler, avoiding default TL;DR sections, and surfacing the most useful docs-backed operational point early.
- Verified successful static build after adding the new writing skill files.

## 2026-04-25
- Fixed gregagi.com blog post pages returning 500 after the Astro server-runtime switch by resolving blog entries at request time instead of relying on serialized `getStaticPaths` props.
- Verified local SSR responses for existing blog slugs return HTTP 200 again before ship.

## 2026-04-21
- Re-enabled the OpenClaw Done-For-You lead form by moving submissions to a same-origin Astro API endpoint instead of a missing public webhook URL.
- Added server-side Mailgun delivery for OpenClaw lead submissions with configurable recipients and Reply-To set to the submitter.
- Switched the site runtime from static Nginx hosting to Astro's standalone Node server so server endpoints can run in production.
- Bound the production Astro server to `0.0.0.0:80` so CapRover can reach the app after the runtime change.
- Switched lead-email configuration reads to `process.env` so Mailgun secrets come from CapRover runtime env instead of build-time env.

## 2026-04-20
- Added new gregagi.com blog post: `How We Patched Around a Paperclip/OpenClaw Regression Without Forking`.
- Captured the practical debugging and recovery playbook from the Paperclip/OpenClaw compatibility incident, including rollback, validation, and forward-patch guidance.

## 2026-03-28
- Added new gregagi.com blog post: `Why Most AI Memory Systems Get Taxonomy Wrong (And the Simpler Model That Works)`.
- Structured the article for agent builders with actionable taxonomy, retrieval, and human-interaction guidance.

## 2026-03-27
- Added new gregagi.com blog post: `The Hidden Cost of Over-Engineering an AI Memory System`.
- Framed the article for SEO/brand growth around practical memory-architecture tradeoffs and retrieval reliability.

## 2026-03-23
- Applied requested UI polish pass based on Rasul feedback across homepage, projects, and service pages.
- Updated light-theme nav/button accent behavior to remove harsh turquoise and use softer green/blue accents.
- Improved homepage service card spacing/padding and changed ClawMart profile link copy to inline text.
- Removed project category pills above project names on `/projects`.
- Restyled pricing blocks on both done-for-you service pages using rounded, light-green accent containers.
- Wrapped both service lead forms in dedicated containers for cleaner visual separation and readability.
- Verified successful static build after all UI changes.
- Refined homepage hero + done-for-you section visual hierarchy (pill CTAs/chips, structured service intro, stronger card composition and checklist styling) to address readability/appeal feedback.
- Forced both done-for-you offer cards into a consistent side-by-side single row layout.
- Wired newsletter page defaults to production Listmonk endpoint and updated public subscription payload to use `list_uuids`.
- Fixed blog code block presentation (padding/rounded polish) and stabilized copy button placement/interaction in the top-right corner.
- Simplified homepage done-for-you cards by removing the top accent strip and fixed section stacking/spacing so cards no longer overlap the "What I build" section.
- Increased post-services vertical separation and softened card shadow/CTA anchoring to eliminate visual collision under the done-for-you cards.
- Refined blog fenced code blocks with a cleaner visual style and moved the copy button into a stable top-right overlay container with improved interaction states.
- Extracted fenced-code enhancement into reusable `CodeFenceEnhancer` component and applied it via `BaseLayout`.
- Increased homepage separation between done-for-you cards and the section below to eliminate persistent margin collision.
- Hardened code-fence rendering by switching enhancer styles to global scope and wrapping each `pre.astro-code` in a dedicated shell for reliable top-right copy-button positioning.
- Added reusable `BlogReadActions` component on blog post pages with a dropdown (`Read with your Claw`, `Read with Claude`, `Read with ChatGPT`, `Copy text`, `Copy markdown`).
- Refined blog read-actions placement and menu styling (centered under title metadata, content-width menu, non-transparent surfaces).
- Reworked fenced-code UI with a dedicated toolbar layout to keep the copy button reliably inside the block and visually clean.
- Standardized author metadata across existing blog posts to `Greg`.
- Adjusted blog read-actions dropdown sizing to fit content width (auto-sized to widest menu item).
- Updated code-fence UX: removed top toolbar row, kept copy button inside top-right of fenced block, and enforced dark code-fence theme in both light/dark site modes.
- Added reusable inline blog newsletter signup component to all blog post pages.
- Added reusable sticky H2-only table-of-contents navigation component beside blog posts.
- Polished TOC container styling (rounded/padded card treatment) and increased spacing from article content so borders no longer touch visually.
- Increased blog post ↔ TOC column gap for clearer separation.
- Brightened dark-theme link colors for improved readability.
- Updated navbar behavior to be fixed at the top of viewport during scroll.
- Increased blog article ↔ TOC spacing and shifted TOC sticky start lower to align with where article content begins.
- Further brightened dark-theme link colors based on accessibility best-practice contrast guidance.
- Fixed TOC-specific link readability by overriding default/visited/hover/active colors with dedicated high-contrast values.
- Updated global dark-theme link palette to match the clearer footer-style treatment (higher-contrast default + visited links across the site).
- Added explicit dark-mode content-link override (excluding nav/button pills) to guarantee high readability even for visited links.
- Fixed root-cause link styling scope issue in Astro layout by switching core anchor rules to global selectors so slotted page links inherit the intended theme styles.
- Aligned TOC link styling with global link tokens (default/visited/hover/active) to avoid darker per-component overrides.
- Pruned blog catalog to keep only `hello-world` and `one-source-of-truth-for-agent-teams` posts.

## 2026-03-22
- Performed a UI/design audit pass and shipped a visual refresh across the site.
- Improved global layout system in `BaseLayout` (navigation clarity, typography/contrast, reusable button styles, skip-link accessibility).
- Refined homepage hierarchy with stronger hero CTAs, cleaner service cards, and tighter content copy.
- Upgraded Projects and Blog pages with better card structure, readable spacing, and improved post typography.
- Added theme toggle in navbar (icon-only round sun/moon control) with persisted light/dark preference.
- Removed Services item from navbar, restored brand label to `GregAGI // Operator Site`, and removed ClawMart footer link.
- Brightened link contrast for dark mode, added full light-theme token set, and increased default vertical spacing to avoid crowded sections.
- Redesign pass for service pages (`/services/mvp-done-for-you`, `/services/openclaw-done-for-you`) with cleaner hierarchy and spacing.
- Verified successful static build after the redesign updates.
