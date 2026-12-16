# Twilight Technology Site

Production website for [Twilight Technology](https://twilighttech.io). It covers the company's three public tracks (Enter, Sustain, and Further) along with the live Website Front Desk widget and edge lead-capture flow.

## What lives here

The site holds service pages for managed IT, Microsoft 365 cleanup, Private AI, J-Bot Operations, pre-launch agent access reviews, CompTIA A+ study guides, free homelab resources, and the BreakRoom community.

Every page also loads the Website Front Desk widget, which serves reviewed public answers from static JSON, routes visitors to the right page or next step, and submits contact notes through Cloudflare Pages Functions with Turnstile verification, rate limiting, and server-side delivery into Google Sheets and Gmail.

## Front Desk operations

- Operating guide: `docs/jbot-frontdesk-runbook.md`
- Security contract: `docs/jbot-security-rails.md`
