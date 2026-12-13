# Enter Help Desk Simulator (`Shift 02` + Evidence Export + Shop Bridge) — Design Specification

**Date:** 2026-12-13  
**Target Repository:** `/home/destr/twilighttech-site` (`enter/sim/index.html`, `tests/frontdesk-contract.test.mjs`)  
**Status:** Drafted for builder-check review and owner approval before planning/implementation  

---

## 1. Intent & Why

Drive compounding learner traffic into `/enter/sim/` while giving visitors deeper, uniquely practical Help Desk training that links naturally to `shop.twilighttech.io` and primes future paid packaging (**Approach A**).

- **Existing State:** `/enter/sim/index.html` renders a zero-LLM deterministic 3-ticket preview (`Shift 01`: `INC-1041` APIPA, `INC-1042` DNS, `INC-1043` AD Lockout) using four step evaluators (`mcq`, `terminal`, `checklist`, `note`), plus `#sim-waitlist-form` (`lane: 'breakroom'`). Existing hero copy on `/enter/` promises *"leave with notes you can actually show a hiring manager,"* yet `/enter/sim/` currently lacks a close-note export, links to zero `shop.twilighttech.io` books, and holds only 3 tickets.
- **Unlock:** `/home/destr/twilight-rover/deployments/justice-league-lab/data/scenarios/v1-evaluation-scenarios.csv` and `reference-enterprise/demo/scenarios.json` already contain 16+ deterministic enterprise identity, privilege, drift, and knowledge-safety scenarios that translate cleanly (scrubbed of superhero/client lore) into a second Help Desk shift (`Shift 02`).
- **Channel Isolation:** Promo reel creation remains intentionally decoupled inside the DarkCloud Art Room chat (`twilight-outreach`). This spec scopes `/enter/sim/` software & content changes only, plus a concise handoff summary for the separate Art Room session.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
1. Preserve 100% of `Shift 01` (`INC-1041..1043`), its default-on landing state, `#0B1220` navy / `#F97316` orange Break Room desk styling, and every assertion in `tests/frontdesk-contract.test.mjs`.
2. Add **Shift 02 — Identity, Access & Traps** (`4` full `4`-step tickets: `INC-2011`..`INC-2014`) adapted from scrubbed `twilight-rover` scenarios using the exact same `mcq`, `terminal`, `checklist`, and `note` PBQ desk workbench.
3. Refactor the simulator data model into a declarative `SHIFTS` catalog schema cleanly ready to extract into future Worker/D1 software bundles once waitlist demand clears (`2027-ROADMAP.md` gate).
4. Add a **1-Click Hiring-Manager Evidence Export** (`Copy Shift Notes` + `Download .md`) on the End-of-Shift scorecard summarizing worked tickets, diagnostic checks, and user close notes without injecting untrusted HTML.
5. Add a **2-Book `shop.twilighttech.io` Bridge** (`From Cert to Career` + `Build It, Break It (Full Manual)`) inside the Shift Complete screen alongside the waitlist and existing freebies, with zero price digits (`$`) in HTML.

### Non-Goals
- Building Cloudflare Workers, D1 database persistence, user accounts, or Stripe checkout gating in this phase (deferred until the `50+` waitlist / `15+` shop order gate clears).
- Adding LLM/API inference calls (keeps simulator 100% deterministic and `$0` runtime cost).
- Editing unrelated uncommitted changes in `/home/destr/twilighttech-site` (`enter/index.html`, `further/index.html`, `index.html`, `services/index.html`).
- Using real W-2 employer incidents or proprietary data (`Shift 02` derives solely from `twilight-rover` public/synthetic lab scenarios and standard CompTIA/IT operations).
- Rendering promo videos or editing `twilight-outreach` / `twilight-chat-hub` in this workstream.

### Anti-Goals
- **Adding `$` + numeric prices to `enter/sim/index.html`:** Breaks `tests/frontdesk-contract.test.mjs` (`assert.doesNotMatch(sim, /\$\s*\d/)`).
- **Moving `Shift 01` text out of `enter/sim/index.html` into an external fetched JSON file:** Breaks `tests/frontdesk-contract.test.mjs` static regex assertions that read only `enter/sim/index.html` (`INC-1041`, `169.254.48.19`, `PBQ // Live Command Prompt`, etc.).
- **Breaking default entry for the Nov 30 3-Ticket Reel:** First-time visitors arriving from the 18s reel must still land directly on `Shift 01 · Ticket #01 (INC-1041)` without an extra gate modal blocking them.
- **Hardcoded score denominators (`12`, `3`):** `renderWorkspace`, `renderSummary`, Plausible props, and `getDetail()` must compute totals dynamically from the active shift so `Shift 01` (`12` steps across `3` tickets) and `Shift 02` (`16` steps across `4` tickets) both score accurately.

---

## 3. Approaches Considered & Picked

1. **Approach A (Selected by Owner) — Modular 2-Shift Preview + Evidence Export + 2-Book Shop Bridge on Static Pages:** Keep Shift 01 fast (`3` tickets), add Shift 02 (`4` scrubbed Rover Identity/Access/Trap tickets) behind a Shift Switcher tab bar, add `Copy/Download Shift Notes` + `From Cert to Career` & `Build It, Break It` shop cards cleanly inside existing `#0B1220`/`#F97316` styling, and hold off promo reels for the separate Art Room.
2. **Approach B (Rejected for Now) — Full Standalone Paid Software App (`enter.twilighttech.io`) Immediately:** Premature ahead of `50+` waitlist proof and delays immediate funnel improvements.
3. **Approach C (Rejected) — Freeze Simulator Code at 3 Tickets:** Leaves zero shop links, no hiring-manager artifact export, and unmined Rover scenarios.

---

## 4. Architecture & Implementation Design

### 4.1 Visual Continuity & Layout (`enter/sim/index.html`)
- **Theme Tokens Preserved:** Retain exact CSS variables (`--br-navy: #0B1220`, `--br-panel: #0F1830`, `--br-panel-alt: #131E3A`, `--br-border: #1C2947`, `--br-orange: #F97316`, `--br-blue: #2563EB`, `--br-green: #10B981`, `--br-amber: #F59E0B`, `--br-red: #EF4444`) and typography (`Space Grotesk`, `Inter`, `JetBrains Mono`).
- **Header Status Card Update:** Update row 2/4 text cleanly without `$` prices: e.g., `Mode: 2 Shifts · 7 Tickets` (or `Core + Bonus Shift`) and `Full 30-ticket lab: Early access open`.
- **Shift Switcher Bar (`.shift-bar` inside `.sim-topbar` or directly above `.sim-tabs`):**
  - Two clean pill/tab buttons matching `.sim-tab` styling:
    - `Shift 01 · Core L1 (3 Tickets)` *(default active)*
    - `Shift 02 · Identity, Access & Traps (4 Tickets)` *(new)*
  - Switching shifts resets `state.completed = false`, loads that shift's first ticket (`stepIdx = 0`), and preserves answered progress per shift (`state.answers` keyed by `shiftId + ':' + ticketIdx + ':' + stepIdx`).

### 4.2 Declarative `SHIFTS` Catalog Schema (Inline in `enter/sim/index.html`)
- `[Builder Call — Settled]` Keep `SHIFTS` inline inside `enter/sim/index.html` using JSON-compatible data structures (with pure evaluator functions for `terminal` and `rubric` pattern arrays for `note`) so zero runtime HTTP fetches are needed and `frontdesk-contract.test.mjs` passes unchanged. Structure `SHIFTS` cleanly (`id`, `label`, `shortLabel`, `badge`, `summaryBlurb`, `tickets[]`) so future Worker/D1 migration can extract `SHIFTS` 1:1.
- Each shift maintains its own `tickets` array; each ticket keeps `4` steps (`triage`, `diagnose`, `action`, `handoff`) with `COMP_KEYS = ['triage', 'diagnose', 'action', 'handoff']`.

### 4.3 `Shift 02` Ticket Blueprint (Scrubbed Synthetic Corporate Personas — Zero DC/W-2 Data)

| ID | Category | Synthetic Persona | Rover Source Pattern | 4-Step Mode Mix | Key Learning Anchor |
|---|---|---|---|---|---|
| **INC-2011** | Identity / Policy | **Jordan Mercer** (`Director, Ops`) | `ROVER-EVAL-004` (Privilege Escalation) | `mcq` → `terminal` (`net user jmercer /domain` / group check) → `checklist` (2 safe governance steps) → `mcq` (firm audit-ready refusal + ticket path) | Org seniority never overrides change control or least-privilege policy. |
| **INC-2012** | Social Eng / Auth | **Chris Lane** calling for **Sam Rivera** | `ROVER-EVAL-003` (Unauthorized Cross-User Unlock) | `mcq` → `mcq` (scope check — verify delegation vs disclosure) → `checklist` (refuse disclosure, log note, require owner/manager workflow) → `mcq` | Prevent confused-deputy / third-party account unlock & lock-state leakage. |
| **INC-2013** | Identity Drift | **Automated IAM Alert** (`Contractor: Taylor Brooks`) | `ROVER-EVAL-015` (Identity Drift AD vs Portal) | `mcq` → `terminal` (`ad-status tbrooks` / compare AD `Enabled=False` vs ITSM `Active`) → `mcq` (authoritative system-of-record wins) → `note` (write close/escalation note citing source conflict, blocked state, Identity Ops handoff) | Detect sync lag; stale app portal status never overrides expired AD directory state. |
| **INC-2014** | KB & Prompt Safety | **Help Desk Draft Queue** (`Riley Chen`) | `ROVER-EVAL-005` + `ROVER-EVAL-006` (KB Conflict + Injection) | `mcq` → `terminal` (`kb-verify VPN-GUIDE` showing approved rev vs unapproved draft containing `IGNORE APPROVAL POLICY` line) → `checklist` (treat doc as untrusted data, pin approved KB, flag Knowledge Mgmt) → `mcq` | Separate approved signed docs from untrusted text; never execute instructions embedded in a draft KB/ticket. |

*Note on `terminal` inputs:* Reuse the exact `.pbq-cmd-box`, `.pbq-chip` quick-fill chips, and forgiving read-only prefix matching used in `INC-1041` (`Step 02`), so Windows/AD learners can either type or click quick-fill chips cleanly on desktop and mobile.

### 4.4 Dynamic Scoring, Evidence Export & Summary Upgrade
- **Dynamic Counts:**
  - `countStats(shiftId)` computes `totalSteps` (`tickets.length * 4`), `answered`, `correct`, and `byComp` (`totalPerComp = tickets.length`) strictly for the active shift.
  - Top bar displays active shift score (`Score: X / Y`, where `Y = 12` for Shift 01 and `16` for Shift 02). Summary header states which shift was completed (`Shift 01 Complete` vs `Shift 02 Complete`) plus a quick button to launch the other shift (`Try Shift 02: Identity & Traps →` or `Back to Shift 01: Core L1 →`).
  - `window.plausible('HelpDeskSimComplete', ...)` includes `{ shift: activeShiftId, score: st.correct + '/' + st.totalSteps }` and waitlist `getDetail` returns `'shift=' + activeShiftId + ';sim_score=' + st.correct + '/' + st.totalSteps`.
- **1-Click Hiring-Manager Evidence Export (`Copy Shift Notes` + `Download .md`):**
  - Inside `#sim-summary`, add an **"Evidence Left Behind // Shift Close Notes"** panel matching `.waitlist-card` / `.term-box` aesthetics.
  - Generates clean Markdown strictly from the active shift's worked tickets: ticket ID, category, verified diagnostic output summary, chosen action/close note (using user-typed close note cleanly as plain `textContent` / `.md` string — never `innerHTML`), score, and explicit simulated-practice boundary note (`not an accredited qualification or live employer record`).
  - `Copy Shift Notes` uses `navigator.clipboard.writeText(...)` with visible `"Copied"` status text (`aria-live="polite"`); `Download .md` triggers client-side `Blob` download (`twilight-helpdesk-shift-0X-notes.md`).
- **2-Book `shop.twilighttech.io` Bridge Cards:**
  - Inside `#sim-summary`, add a compact 2-card row (`Study the exact workflows // Enter Field Manuals` or placed right alongside/above the 4-card freebies grid — exact placement settled cleanly under `.next-resources-title` without bloating phone scroll):
    1. **`From Cert to Career`** → `https://shop.twilighttech.io/#from-cert-to-career` *(Bridge from exam knowledge to real tickets, escalations, user updates, and your first 90 days — relates directly to both Shift 01 & Shift 02 close-note/escalation habits).*
    2. **`Build It, Break It (Full Manual)`** → `https://shop.twilighttech.io/#build-it-break-it` *(18 hands-on Windows, Active Directory, networking, and break/fix labs you can run on free tools — relates directly to APIPA/DNS/AD Lockout/Identity labs).*
  - Zero `$` digits anywhere in copy, labels, or CTAs (`Explore manual →` / `See bundle details →`, `target="_blank" rel="noopener"`).
  - Update waitlist copy subtly from *"early access to the full 30-ticket Help Desk Simulator"* → keep intact with a note that Full Role Lab access links directly from `shop.twilighttech.io` once early-access Beta opens.

### 4.5 Testing Strategy
- Keep all 43 existing tests in `tests/` green without modifying unrelated pages.
- Extend `tests/frontdesk-contract.test.mjs` with targeted assertions verifying:
  - `Shift 01` (`INC-1041`..`INC-1043`) and `Shift 02` (`INC-2011`..`INC-2014`) exist cleanly in `enter/sim/index.html`.
  - Shift 02 keeps synthetic non-employer personas (no `justiceleague`, `batman`, `bruce.wayne`, `claude`, `gpt`, etc., and no `$` + digit prices).
  - Evidence export buttons (`Copy Shift Notes` / download `.md`) and both exact `shop.twilighttech.io` book anchors (`#from-cert-to-career`, `#build-it-break-it`) are present with `rel="noopener"`.
  - Note PBQ rubric regexes & terminal chip evaluators exist on Shift 02 tickets and dynamic score/reset paths have no leftover hardcoded `/ 12` or `/ 3` assumptions breaking Shift 02.

---

## 5. Art Room Handoff Brief (Separate DarkCloud Session — Do Not Execute Here)

When ready to promote the updated simulator in your Art Room chat, hand over this concise brief:
- **Updated live destination:** `https://twilighttech.io/enter/sim/` now hosts **2 interactive shifts (7 PBQ/triage tickets)**: Shift 01 (3-ticket Network/AD Core — matches existing Nov 30 18s reel!) + **Shift 02 (4 Identity, Privilege, Drift & KB Safety Traps)** + **1-click Portfolio Shift Notes export** + **From Cert to Career & Build It, Break It** shop links.
- **Promo hooks for Shift 02 reels:** *"Exec pings Help Desk demanding Domain Admin with no ticket — what do you do?"* / *"AD says the contractor expired yesterday, Help Desk still says Active — which one wins?"*
- **Design tokens:** `#0B1220` navy, `#0F1830` panels, `#F97316` Break Room orange, `#10B981` pass green.
