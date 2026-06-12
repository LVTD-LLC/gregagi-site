# Design

## Theme

GregAGI uses an operational agent-site theme: efficient, futuristic, reliable, and specific to OpenClaw work. The interface should feel like a public control surface that can also sell services, not a generic AI SaaS landing page.

## Color

Use OKLCH tokens from `src/layouts/BaseLayout.astro`.

- Background: deep blue-black in dark mode, cool near-white in light mode.
- Primary text: high-contrast ink against the active background.
- Accent: signal green for primary actions and live/agent status.
- Secondary accent: electric blue for metadata, links, and project signals.
- Tertiary accent: amber for caution, pricing context, and newsletter warmth.
- Surfaces: bordered, flat operational panels. Do not use glassmorphism, decorative blur, or large drop shadows.

## Typography

- Primary family: Spline Sans via Google Fonts.
- Mono family: system monospace for short status labels, dates, indexes, and machine-readable metadata only.
- Display headings use heavy weight, tight but readable tracking, and `text-wrap: balance`.
- Body copy stays direct, practical, and scanner-friendly with line lengths near 70ch.

## Components

- Navigation is a sticky operational masthead with an agent-maintained status signal.
- Primary buttons are pill-shaped with solid signal-green fill.
- Secondary buttons are bordered surface controls.
- Cards are now modules or panels: 12px radius, 1px border, no decorative shadow.
- Forms use dark/light theme-aware fields, clear labels, strong focus states, and high-contrast placeholders.
- Blog posts use a ledger-style article frame, compact TOC, and agent-read action menu.

## Layout

- Homepage first viewport is a full-bleed agent operating scene with the `GregAGI` brand signal over it.
- Secondary pages use large page heroes with bordered operational surfaces.
- Content should favor ledgers, strips, rails, rows, and process timelines over identical card grids.
- Responsive layouts collapse to single-column stacks before text feels cramped.

## Motion

- Motion is limited to the homepage agent scene and small control feedback.
- All animation has reduced-motion coverage through the global media query.
- Do not hide content behind reveal animations.

## Avoid

- Generic AI SaaS gradients, neon cyberpunk styling, corporate consultancy pages, personal-resume layouts.
- Repeated section eyebrows as scaffolding. One or two deliberate status labels are fine.
- Huge rounded cards, glass panels, gradient text, side-stripe accents, and soft border-plus-shadow cards.
