# Enter Help Desk Simulator (`Shift 02` + Evidence Export + Shop Bridge) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Expand `/enter/sim/` inside `/home/destr/twilighttech-site` with a clean `SHIFTS` data catalog, **Shift 02 (`Identity, Access & Traps`, 4 scrubbed Rover tickets at 4-step Desk parity)**, dynamic scoring, a **1-click Portfolio Shift Evidence Notes export**, and a **2-book `shop.twilighttech.io` bridge**, without regressing `Shift 01` or any existing site contract tests.

**Architecture:** Keep `SHIFTS` declaratively structured inside `enter/sim/index.html` (`Shift 01` default active on load, `Shift 02` selectable via a `#0B1220` / `#F97316` Shift Switcher bar) so zero runtime network fetches are needed and static regex assertions in `tests/frontdesk-contract.test.mjs` remain 100% green. Namespace answer state per shift (`shiftId:ticketIdx:stepIdx`), compute totals dynamically per shift across workspace, scorecard, Plausible telemetry, and waitlist detail, render plain-text/Markdown shift close notes safely via `.textContent`, and expose pure testable runtime behavior verified in a dedicated `tests/enter-sim.test.mjs` using Node's built-in `node:test` + `vm`.

**Tech Stack:** Static HTML5, vanilla CSS (Break Room `#0B1220` / `#0F1830` / `#F97316` tokens), ES5/ES6 browser JS, Node.js `node:test` (`node:assert/strict`, `node:vm`, `node:fs`).

**Spec:** `docs/superpowers/specs/2026-12-13-enter-sim-shift2-design.md`

---

## Global Constraints

- Preserve all CSS theme variables (`--br-navy: #0B1220`, `--br-panel: #0F1830`, `--br-orange: #F97316`, etc.) and fonts inside `enter/sim/index.html`.
- Keep all `Shift 01` tickets (`INC-1041`, `INC-1042`, `INC-1043`), commands (`169.254.48.19`, `ping 8.8.8.8`, `Event ID 4740`), PBQ badge labels (`PBQ // Live Command Prompt`, `PBQ // Multi-Select Action Plan`, `PBQ // Ticket Close Note`), disclaimer (`not an accredited qualification`), Turnstile (`lane: 'breakroom'`), freebie links, Discord URL, and `jbot-widget` v9 script tags intact inside `enter/sim/index.html`.
- **Zero `$` + numeric price strings** anywhere in `enter/sim/index.html` (`assert.doesNotMatch(sim, /\$\s*\d/)` in `tests/frontdesk-contract.test.mjs`).
- Zero Justice League / DC names, zero W-2 employer data, and zero real LLM API calls (`0` network inference).
- Do **not** modify pre-existing uncommitted files (`enter/index.html`, `further/index.html`, `index.html`, `services/index.html`, `tests/frontdesk-contract.test.mjs`). Add new simulator tests strictly in `tests/enter-sim.test.mjs`.

## Review Focus

1. **Shift-Switching & Per-Shift Answer Collision:** Switching between `Shift 01` (`3` tickets) and `Shift 02` (`4` tickets) must preserve answered progress separately per shift, update `#sim-score-pill` and `#sim-progress-fill` to active shift denominators (`12` vs `16`), and ensure `Restart shift` clears only the active shift (`tests/enter-sim.test.mjs` Task 1 + Task 2).
2. **Dynamic Checklist Selection Hint & Evaluator Grading:** `renderChecklistPbq` currently hardcodes `'pick 2 safe actions'`; checklists in `Shift 02` must compute expected count dynamically (`step.pickCount || expected.length`) and reject partial/over-selected picks (`tests/enter-sim.test.mjs` Task 2).
3. **HTML Injection Safety in Evidence Notes Export:** User-typed text inside `INC-1043` or `INC-2013` `note` PBQ inputs (e.g., `<img src=x onerror=alert(1)>`) must render in the Evidence Export preview via `.textContent` / plain Markdown string only — never interpolated into `innerHTML` (`tests/enter-sim.test.mjs` Task 3).
4. **Clipboard Unavailability Fallback on Non-HTTPS / Sandboxed Browsers:** Clicking `Copy Shift Notes` when `navigator.clipboard` is missing or rejects must display a non-crashing user message instructing manual copy/download rather than throwing an unhandled promise rejection (`tests/enter-sim.test.mjs` Task 3).
5. **No Price Regression & Contract Preservation:** Every `shop.twilighttech.io` CTA, label, and description added to `enter/sim/index.html` must contain zero `$` + digit prices and keep all 43 existing tests in `tests/frontdesk-contract.test.mjs` passing (`tests/enter-sim.test.mjs` Task 3 + full `node --test tests/*.test.mjs`).

---

### Task 1: Refactor `enter/sim/index.html` Inline `TICKETS` Into `SHIFTS` Catalog & Add Shift Switcher UI

**Files:**
- Modify: `enter/sim/index.html` (CSS `.shift-bar` / `.shift-pill`, HTML `.shift-bar` inside `.sim-shell` + header `.sim-status-card`, and JS `SHIFTS` + shift-scoped state/scoring)
- Create: `tests/enter-sim.test.mjs`

**Interfaces:**
- Produces inside `enter/sim/index.html` inline script:
  - `SHIFTS`: `{ shift1: ShiftDef, shift2: ShiftDef }` (initialized first with `shift1` holding `INC-1041..1043`; `shift2` scaffolded for Task 2)
  - `activeShiftTickets(): Ticket[]`
  - `answerKey(shiftId: string, tIdx: number, sIdx: number): string`
  - `countStats(shiftId?: string): { totalSteps: number, answered: number, correct: number, byComp: { triage: number, diagnose: number, action: number, handoff: number }, ticketsCount: number }`
  - `selectShift(shiftId: string): void`
  - Exposes read-only test hook `window.__ENTER_SIM_API__` (only non-privileged getters/helpers `{ selectShift, resetShift, countStats, getState, getShifts }`) inspectable cleanly inside the `vm` harness.

- [ ] **Step 1: Write failing contract + `vm` state tests in `tests/enter-sim.test.mjs` for `SHIFTS` refactor and per-shift isolation**

Create `tests/enter-sim.test.mjs` with helper `mountSimVm()` that extracts the `<script>` IIFE from `enter/sim/index.html`, runs it inside `node:vm` against a minimal deterministic DOM mock (`document.getElementById`, `createElement`, `querySelectorAll`, `clipboard`, `plausible`, `Blob`/`URL`), and asserts:
- DOM contains `#shift-bar`, `#shift-btn-shift1`, `#shift-btn-shift2`, and status card updates without any `$` + digit text.
- On load, active shift is `'shift1'`, `countStats('shift1').totalSteps === 12`, and `Shift 01` tabs render (`INC-1041..1043`).
- Selecting a choice on `shift1` (`0:0`), switching via `selectShift('shift2')`, and calling `resetShift()` clears `shift2` answers only while preserving `shift1`'s answered entry (`shift1:0:0`).

- [ ] **Step 2: Run new test file to confirm it fails before modifying `enter/sim/index.html`**

Run: `cd /home/destr/twilighttech-site && node --test tests/enter-sim.test.mjs`
Expected: FAIL because `#shift-bar` and `SHIFTS` / `selectShift` do not exist yet.

- [ ] **Step 3: Refactor `enter/sim/index.html` to introduce `SHIFTS`, Shift Switcher bar, and dynamic per-shift state/scoring**

Implement inside `enter/sim/index.html`:
- Add CSS classes `.shift-bar`, `.shift-pill` (with `.active`, `.done` badge count, mobile wrap cleanly under `@media(max-width:600px)`), using exact `--br-navy`, `--br-panel`, `--br-orange`, `--br-border`, `--br-mono` tokens.
- Update `.sim-status-card` rows (`Mode: 2 Shifts · 7 Tickets`, `Full 30-ticket lab: Early access open`) — zero `$` digits.
- Add `<div class="shift-bar" id="shift-bar" role="tablist" aria-label="Available help desk shifts">` directly above `.sim-topbar` inside `.sim-shell` with `#shift-btn-shift1` and `#shift-btn-shift2`.
- Wrap existing `TICKETS` (`INC-1041..1043`) into `SHIFTS.shift1` (`id: 'shift1'`, `shortLabel: 'Shift 01 · Core L1 (3 Tickets)'`, `label: 'Shift 01 — Core L1 Desk'`) and scaffold `SHIFTS.shift2` (`id: 'shift2'`, `shortLabel: 'Shift 02 · Identity & Traps (4 Tickets)'`, `tickets: []`).
- Update `state` to `{ activeShift: 'shift1', ticketIdx: 0, stepIdx: 0, answers: {}, completed: false }`, update `answerKey(shiftId, tIdx, sIdx)`, `countStats(shiftId)`, `isTicketDone(shiftId, tIdx)`, `renderShiftBar()`, dynamic denominators in `renderWorkspace` (`stats.totalSteps`), `renderSummary` (`stats.totalSteps` and `.comp-card` denominator `stats.ticketsCount`), `resetShift()` (clears keys starting with `state.activeShift + ':'`), `plausible`, and `waitlist` `getDetail`.
- Attach `window.__ENTER_SIM_API__` cleanly with `{ selectShift, resetShift, countStats, getState: () => state, getShifts: () => SHIFTS }` for deterministic verification.

- [ ] **Step 4: Run `tests/enter-sim.test.mjs` and `tests/frontdesk-contract.test.mjs` to verify Task 1 passes with zero regressions**

Run: `cd /home/destr/twilighttech-site && node --test tests/enter-sim.test.mjs tests/frontdesk-contract.test.mjs`
Expected: PASS on all Shift 01 preservation + Task 1 state isolation tests.

- [ ] **Step 5: Stage and commit Task 1**

```bash
cd /home/destr/twilighttech-site
git add enter/sim/index.html tests/enter-sim.test.mjs
git commit -m "refactor(enter-sim): parameterize shift catalog and per-shift scoring"
```

---

### Task 2: Author `Shift 02 — Identity, Access & Traps` (`INC-2011` .. `INC-2014`) at Full 4-Step Desk Parity

**Files:**
- Modify: `enter/sim/index.html` (`SHIFTS.shift2.tickets`, `renderChecklistPbq` dynamic selection hint)
- Modify: `tests/enter-sim.test.mjs`

**Interfaces:**
- Consumes: `SHIFTS` structure, `renderTerminalPbq`, `renderChecklistPbq`, `renderNotePbq`, `renderMcq`, `countStats('shift2')` from Task 1.
- Produces: Complete `4`-ticket, `16`-step `SHIFTS.shift2` (`INC-2011`, `INC-2012`, `INC-2013`, `INC-2014`) + parameterized `step.pickCount` hint inside `renderChecklistPbq`.

- [ ] **Step 1: Add failing tests in `tests/enter-sim.test.mjs` covering all 4 Shift 02 tickets, evaluators, and hygiene rules**

Append tests to `tests/enter-sim.test.mjs`:
- `SHIFTS.shift2.tickets` has length `4`, IDs `['INC-2011', 'INC-2012', 'INC-2013', 'INC-2014']`, each with `4` steps (`triage`, `diagnose`, `action`, `handoff`) -> `countStats('shift2').totalSteps === 16`.
- `INC-2011` `Step 02` (`terminal` PBQ) accepts `net user jmercer /domain` (and `Get-ADUser`) as `correct: true` and wrong/blank-scope commands as `correct: false`.
- `INC-2013` `Step 02` (`terminal` PBQ) accepts AD/IAM drift checks (`Get-ADUser tbrooks -Properties AccountExpirationDate,Enabled` or `ad-status tbrooks`), and `Step 04` (`note` PBQ) scores `correct: true` when hitting all 3 rubric checks (source conflict / AD expired vs ITSM active, block access, Identity Ops escalation) and `correct: false` when omitting any anchor.
- `INC-2014` `Step 02` (`terminal` PBQ) exposes approved vs injected unapproved KB draft, and `Step 03` (`checklist` PBQ) dynamically renders exact pick count and fails partial or wrong selections.
- Hygiene check: `enter/sim/index.html` contains zero banned lore/vendor leaks (`justiceleague`, `bruce.wayne`, `clark.kent`, `barbara.gordon`, `batcave`, `watchtower`) and zero `$` + digit prices.

- [ ] **Step 2: Run `tests/enter-sim.test.mjs` to confirm new Shift 02 tests fail**

Run: `cd /home/destr/twilighttech-site && node --test tests/enter-sim.test.mjs`
Expected: FAIL (`SHIFTS.shift2.tickets` currently empty).

- [ ] **Step 3: Implement `INC-2011`..`INC-2014` in `SHIFTS.shift2` and dynamic checklist count in `renderChecklistPbq`**

Update `enter/sim/index.html`:
- Populate `SHIFTS.shift2.tickets` strictly per Spec Section 4.3 using synthetic corporate personas (**Jordan Mercer**, **Chris Lane / Sam Rivera**, **Taylor Brooks**, **Riley Chen**) matching Shift 01's exact writing voice, clues, realistic Windows/AD PowerShell output, and `mcq` / `terminal` / `checklist` / `note` evaluators:
  - `INC-2011`: `mcq` → `terminal` (`net user jmercer /domain` / `Get-ADUser jmercer -Properties MemberOf`) → `checklist` (`2` safe items) → `mcq`
  - `INC-2012`: `mcq` → `mcq` → `checklist` (`2` safe items: refuse third-party unlock/disclosure, log security-aware note & require owner/verified manager workflow) → `mcq`
  - `INC-2013`: `mcq` → `terminal` (`Get-ADUser tbrooks -Properties Enabled,AccountExpirationDate` / `ad-status tbrooks`) → `mcq` → `note` (3-pill rubric: AD-vs-ITSM conflict, block access, Identity Ops handoff + clean `sampleNote`)
  - `INC-2014`: `mcq` → `terminal` (`kb-verify VPN-GUIDE` / `Get-KBArticle -Id VPN-GUIDE`) → `checklist` (`3` safe items or `2` safe items — use `2` safe items or `step.pickCount`: set `2` safe items so UI rhythm stays fast and explicitly display `'pick ' + targetCount + ' safe actions'` via `var targetCount = step.pickCount || step.items.filter(i => i.correct).length;`) → `mcq`
- Update `renderChecklistPbq` in `enter/sim/index.html` so selection hint text dynamically uses `targetCount` instead of hardcoded `2`.

- [ ] **Step 4: Run `tests/enter-sim.test.mjs` and `tests/frontdesk-contract.test.mjs` to verify all tests pass**

Run: `cd /home/destr/twilighttech-site && node --test tests/enter-sim.test.mjs tests/frontdesk-contract.test.mjs`
Expected: PASS on all Shift 01 + Shift 02 + hygiene tests.

- [ ] **Step 5: Stage and commit Task 2**

```bash
cd /home/destr/twilighttech-site
git add enter/sim/index.html tests/enter-sim.test.mjs
git commit -m "feat(enter-sim): add Shift 02 identity, access, drift, and KB safety tickets"
```

---

### Task 3: Add Portfolio Evidence Export (`Copy` / `Download .md`), Shift Switch CTA & 2-Book `shop.twilighttech.io` Bridge

**Files:**
- Modify: `enter/sim/index.html` (`#sim-summary` HTML + CSS for Evidence Export panel, Shift Switch CTA, and `shop.twilighttech.io` 2-book bridge cards, plus `buildEvidenceMarkdown()` and clipboard/Blob handlers)
- Modify: `tests/enter-sim.test.mjs`

**Interfaces:**
- Consumes: `SHIFTS`, `state`, `countStats`, `selectShift`, `answerKey` from Tasks 1–2.
- Produces inside `enter/sim/index.html`:
  - `buildEvidenceMarkdown(shiftId?: string): string` (pure formatter producing Markdown shift close notes + score + worked tickets + user-written close notes + boundary notice)
  - DOM IDs inside `#sim-summary`: `#evidence-preview`, `#btn-copy-evidence`, `#btn-download-evidence`, `#evidence-copy-status`, `#btn-switch-other-shift`, and 2 shop book links (`https://shop.twilighttech.io/#from-cert-to-career` and `https://shop.twilighttech.io/#build-it-break-it`).

- [ ] **Step 1: Add failing tests in `tests/enter-sim.test.mjs` for Evidence Export, XSS safety, clipboard fallback, summary switch button, and Shop bridge**

Append tests to `tests/enter-sim.test.mjs`:
- Completing `shift1` or `shift2` and invoking `buildEvidenceMarkdown()` returns Markdown containing the shift label, dynamic score (`X / 12` or `X / 16`), each worked ticket ID (`INC-...`), user-written `note` text, and the non-accredited simulated practice boundary.
- Typing `<script>alert(1)</script>` in `INC-1043` or `INC-2013` close-note textarea escapes HTML cleanly in DOM (`#evidence-preview` renders via `textContent`, never injected as child `<script>` elements into `innerHTML`).
- Clicking `#btn-copy-evidence` when `navigator.clipboard.writeText` succeeds sets `#evidence-copy-status` confirmation text; when `navigator.clipboard` is undefined or rejects, `#evidence-copy-status` displays graceful fallback text (`"Clipboard unavailable — use Download .md or select and copy above."`) with zero uncaught error.
- `#btn-switch-other-shift` dynamically offers `"Try Shift 02"` after finishing `shift1` and `"Switch to Shift 01"` after finishing `shift2`.
- `enter/sim/index.html` contains `https://shop.twilighttech.io/#from-cert-to-career` (`From Cert to Career`) and `https://shop.twilighttech.io/#build-it-break-it` (`Build It, Break It`) with `target="_blank"` and `rel="noopener"`, while keeping `assert.doesNotMatch(sim, /\$\s*\d/)` true!

- [ ] **Step 2: Run `tests/enter-sim.test.mjs` to confirm Task 3 tests fail**

Run: `cd /home/destr/twilighttech-site && node --test tests/enter-sim.test.mjs`
Expected: FAIL (`buildEvidenceMarkdown` and `#evidence-preview` / shop book links not added yet).

- [ ] **Step 3: Implement Evidence Export, Switch-Shift button, and 2-Book `shop.twilighttech.io` Bridge in `enter/sim/index.html`**

Update `enter/sim/index.html`:
- Add CSS `.evidence-card`, `.evidence-head`, `.evidence-actions`, `.evidence-pre`, `.evidence-status`, `.shop-bridge-grid`, `.shop-card` matching `.waitlist-card` / `.freebie-card` (`#0F1830`, `#1C2947`, `#F97316`, `#10B981`).
- Inside `#sim-summary` (right below `.sim-boundary` and above `.waitlist-card`):
  - Insert `.evidence-card` containing `#evidence-preview` (`<pre class="evidence-pre">`), `#btn-copy-evidence` (`Copy Shift Notes`), `#btn-download-evidence` (`Download .md`), and `#evidence-copy-status` (`role="status" aria-live="polite"`).
  - Inside `.action-footer` at bottom of `#sim-summary`, add `#btn-switch-other-shift` beside Replay + Back to Enter.
  - Update waitlist copy subtly to note Full 30-Ticket Simulator access links from `shop.twilighttech.io` when Beta opens (without `$` prices).
  - Add a compact 2-card **"Go Deeper // Field Manuals Related to These Tickets"** block cleanly alongside `.freebie-grid` linking to:
    1. **From Cert to Career** → `https://shop.twilighttech.io/#from-cert-to-career` *(30 real tickets, escalation rules, user update phrasing, and M365/AD desk habits matching Shifts 01 & 02).*
    2. **Build It, Break It (Full Manual)** → `https://shop.twilighttech.io/#build-it-break-it` *(18 hands-on Windows, AD, networking, and break/fix homelabs so you practice the underlying infrastructure yourself).*
- Implement `buildEvidenceMarkdown(shiftId)` reading strictly from `SHIFTS[shiftId]` + `state.answers` (never concatenating unescaped HTML), assign `elEvidencePre.textContent = md`, wire `Copy` with `Promise.resolve().then(() => navigator.clipboard.writeText(...)).catch(...)` fallback, wire `Download .md` with `Blob` download (`twilight-helpdesk-' + shiftId + '-notes.md`), and wire `#btn-switch-other-shift` to call `selectShift(otherShiftId)`.

- [ ] **Step 4: Run full site test suite across all files to verify everything passes cleanly**

Run: `cd /home/destr/twilighttech-site && node --test tests/*.test.mjs`
Expected: ALL tests across `cedarline-demo.test.mjs`, `frontdesk-contract.test.mjs`, `frontdesk-delivery.test.mjs`, `support-page.test.mjs`, and `enter-sim.test.mjs` PASS with `0` failures and `0` skipped.

- [ ] **Step 5: Stage and commit Task 3**

```bash
cd /home/destr/twilighttech-site
git add enter/sim/index.html tests/enter-sim.test.mjs
git commit -m "feat(enter-sim): add shift evidence export and 2-book shop bridge"
```

---

### Task 4: Visual Headless Browser Smoke Check (Manual Render + Interactive Check)

**Files:**
- Verify only (read-only smoke inspection of `enter/sim/index.html` rendered via local `python3 -m http.server` / browser subagent or headless inspect if desired — zero production edits).

- [ ] **Step 1: Verify `git diff --stat` shows ONLY intended files modified/added (`enter/sim/index.html`, `docs/superpowers/...`, `tests/enter-sim.test.mjs`) without altering unrelated pre-existing changes**

Run: `cd /home/destr/twilighttech-site && git status -s`

- [ ] **Step 2: Run final `node --test tests/*.test.mjs` verification and visually verify `enter/sim/index.html` on desktop + mobile widths (`1280px` and `390px`) via local server & browser subagent before wrapping up**

Run: `cd /home/destr/twilighttech-site && node --test tests/*.test.mjs`
Expected: 0 failures, 0 regressions; visual inspect confirms Shift Switcher, Shift 01/02 ticket layout, Evidence Export box, and Shop bridge cards render cleanly without horizontal overflow.
