---
name: openclaw-release-posts
description: Write or edit Greg-authored gregagi.com posts about OpenClaw releases. Use when turning an OpenClaw GitHub release into an owner-focused blog post, Twitter article, thread, or social-ready summary that highlights the most broadly important changes after upgrading.
---

Create release posts for OpenClaw owners, not exhaustive changelog rewrites.

## Core lens

Answer one question:

> What should an OpenClaw owner/user actually care about after updating?

Prioritize changes with broad operator impact:

- update safety and recovery
- gateway startup/reliability
- plugin/config behavior
- model/provider behavior that many users hit
- memory/session behavior that affects normal usage
- browser/channel/tool behavior only when broadly used or high-impact
- security/permission changes that may break or harden common workflows

Cut niche items unless the user explicitly wants a comprehensive release digest.

## Filtering rule

Start from the official release notes, then reduce aggressively.

A change belongs in the post only if it passes at least one test:

- **Most users may feel it** after upgrading.
- **Many self-hosted installs may hit it** during normal operation.
- **It changes what owners should check or clean up** after updating.
- **It is strong social-media material**: clear before/after, obvious pain removed, or concrete operator lesson.

Usually keep 3-5 main themes. Do not include every interesting feature.

## Recommended structure

1. Catchy title with a strong operator hook.
2. Short opening that states the practical story of the release.
3. Front-loaded `TL;DR` with the few biggest takeaways.
4. 3-5 sections, each focused on one broadly applicable impact area.
5. Short owner checklist.
6. Closing line that compresses the release into one memorable takeaway.

## Title patterns

Prefer titles like:

- `OpenClaw 2026.x.x: the release that makes messy installs less fragile`
- `OpenClaw 2026.x.x: fewer reasons to babysit your agent`
- `OpenClaw 2026.x.x: what owners should check after updating`
- `OpenClaw 2026.x.x: the fixes most self-hosters will actually feel`

Avoid bland titles like `OpenClaw 2026.x.x release notes`.

## TL;DR rules

Always include a TL;DR near the top for release posts meant to become social content.

The TL;DR should:

- list the biggest 3-5 owner-facing changes,
- be skimmable without reading the whole post,
- use concrete before/after language,
- mention `openclaw update` and `openclaw doctor --fix` only as normal upgrade hygiene.

Do **not** give `openclaw doctor --fix` its own major section unless the release specifically changes doctor itself in a broadly important way.

## Voice

Use the gregagi house style:

- operator-first
- concise
- practical
- confident
- not hypey
- not a tutorial for beginners
- no generic “why this matters” filler

Good framing:

- “This reduces half-upgraded installs.”
- “A bad plugin entry should not make the whole assistant feel dead.”
- “This is less about a shiny feature and more about removing operational drag.”

Bad framing:

- “OpenClaw is revolutionizing agent workflows.”
- “Let’s explore every change in this release.”
- “Before we begin, what is OpenClaw?”

## Things to avoid

- Exhaustive bullets copied from release notes.
- Niche sections for features most users do not run, unless explicitly requested.
- Overweighting new features over high-impact reliability fixes.
- Whole sections for normal upgrade commands.
- Mentioning every provider, channel, or platform-specific edge case.
- Turning the post into internal implementation notes for OpenClaw contributors.

## Social reuse test

Before finishing, ask:

- Could this become a Twitter article without major cutting?
- Are the biggest takeaways obvious in the first 30 seconds?
- Would a normal OpenClaw owner know what to check after updating?
- Did we cut interesting-but-niche items?

If not, reduce again.
