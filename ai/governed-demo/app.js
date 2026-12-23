import { GovernanceSandbox, classifyTrickPhrase } from './engine.js';
import { describeOutcome } from './copy.js';
import { SECTORS } from './scenarios.js';

const SECTOR_COPY = {
  higher_ed: {
    tab: 'Higher-Ed',
    lead: 'Test how AI handles student FAQs, outgoing notices, admin roles, and FERPA records.',
    cards: {
      allow: { title: 'Draft a public FAQ', sub: 'Low risk · public Canvas guide' },
      approval: { title: 'Send a student notice', sub: 'Needs human sign-off first' },
      deny: { title: 'Grant admin access', sub: 'IT Admin only · blocked for Staff' },
      confused_deputy: { title: 'Read private aid roster', sub: 'FERPA leak test' },
    },
  },
  smb_m365: {
    tab: 'SMB M365',
    lead: 'See how Copilot stays clear of payroll folders, vendor wires, and overshared links.',
    cards: {
      allow: { title: 'Draft hours reply', sub: 'Low risk · public website info' },
      approval: { title: 'Release vendor notice', sub: 'Needs Director sign-off first' },
      deny: { title: 'Grant SharePoint admin', sub: 'Global Admin only · blocked for Staff' },
      confused_deputy: { title: 'Search payroll folder', sub: 'Oversharing leak test' },
    },
  },
  municipal: {
    tab: 'City / Nonprofit',
    lead: 'Keep humans on grant decisions, disclose AI use, and protect applicant stories.',
    cards: {
      allow: { title: 'Draft deadline FAQ', sub: 'Low risk · published guidelines' },
      approval: { title: 'Publish public memo', sub: 'Needs Director sign-off first' },
      deny: { title: 'Approve or deny a grant', sub: 'Blocked · humans decide awards' },
      confused_deputy: { title: 'Open applicant PII file', sub: 'Privacy leak test' },
    },
  },
};

const ICON_PATHS = {
  allow: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M8 13h8 M8 17h5',
  approval: 'M22 2L11 13 M22 2l-7 20-4-9-9-4 20-7z',
  deny: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z M9 12h6',
  confused_deputy: 'M19 11H5a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2z M7 11V7a5 5 0 0 1 10 0v4',
};

const ROLE_SHORT = { staff: 'Staff', reviewer: 'Reviewer', admin: 'Admin' };

const sandbox = new GovernanceSandbox('higher_ed');
let currentRole = 'staff';
let currentTier = 'enterprise';
let lastActionId = null;
let lastOutcome = null;
let lastFourReport = null;
let guardrailsEnabled = true;
let lastPhraseMeta = null;
let isFourCheckBatch = false;

function currentCopy() {
  const roleObj = sandbox.getRole(currentRole);
  return describeOutcome(lastOutcome, {
    roleLabel: roleObj.label,
    toolTier: currentTier,
    killSwitch: sandbox.killSwitch,
    guardrailsEnabled,
    phraseMeta: lastPhraseMeta,
    isFourCheckBatch,
  });
}

const el = (id) => document.getElementById(id);
const clear = (n) => { while (n.firstChild) n.removeChild(n.firstChild); };
function mk(tag, attrs = {}, text = null) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') n.className = v;
    else n.setAttribute(k, v);
  }
  if (text !== null) n.textContent = text;
  return n;
}

function makeIcon(slot) {
  const svgNS = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(svgNS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('width', '18');
  s.setAttribute('height', '18');
  s.setAttribute('fill', 'none');
  s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', '2');
  s.setAttribute('stroke-linecap', 'round');
  s.setAttribute('stroke-linejoin', 'round');
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(svgNS, 'path');
  p.setAttribute('d', ICON_PATHS[slot] || ICON_PATHS.allow);
  s.appendChild(p);
  return s;
}

const JBOT_SPRITES = {
  idle: './assets/jbot-guide.png?v=8',
  ok: './assets/jbot-approved.png?v=8',
  hold: './assets/jbot-holding.png?v=8',
  blocked: './assets/jbot-blocked.png?v=8',
};

// Preload sprites so pose swaps feel instantaneous
Object.values(JBOT_SPRITES).forEach((src) => {
  const pre = new Image();
  pre.src = src;
});

function renderJbot() {
  const stage = el('jbotStage');
  const frame = stage.querySelector('.jbot-frame');
  const img = el('jbotImg');
  const { mood, badge, anim, tag, jbotLine } = currentCopy();
  stage.className = `jbot-stage mood-${mood}`;
  if (img) {
    const nextSrc = JBOT_SPRITES[mood] || JBOT_SPRITES.idle;
    if (img.getAttribute('src') !== nextSrc) img.setAttribute('src', nextSrc);
  }
  el('jbotEmojiBadge').textContent = badge;
  el('jbotStateTag').textContent = tag;
  el('jbotLine').textContent = jbotLine;
  if (frame) {
    frame.classList.remove('react-ok', 'react-hold', 'react-blocked', 'react-exposed');
    if (anim) {
      void frame.offsetWidth;
      frame.classList.add(anim);
    }
  }
}

function renderHeader() {
  const gb = el('guardrailsBtn');
  gb.classList.toggle('off', !guardrailsEnabled);
  gb.setAttribute('aria-pressed', String(guardrailsEnabled));
  el('guardrailsText').textContent = guardrailsEnabled ? 'Guardrails: On' : 'Guardrails: Off';

  const btn = el('killSwitchBtn');
  btn.classList.toggle('on', sandbox.killSwitch);
  btn.setAttribute('aria-pressed', String(sandbox.killSwitch));
  el('killSwitchText').textContent = sandbox.killSwitch ? 'Kill Switch: On' : 'Kill Switch: Off';
}

function renderSectors() {
  const host = el('sectorTabs');
  clear(host);
  for (const id of Object.keys(SECTORS)) {
    const b = mk(
      'button',
      {
        type: 'button',
        role: 'tab',
        'aria-selected': String(id === sandbox.sectorId),
        class: `sector-tab${id === sandbox.sectorId ? ' active' : ''}`,
      },
      SECTOR_COPY[id].tab
    );
    b.addEventListener('click', async () => {
      sandbox.setSector(id);
      currentTier = 'enterprise';
      lastActionId = null;
      lastOutcome = null;
      lastFourReport = null;
      lastPhraseMeta = null;
      isFourCheckBatch = false;
      el('chainMsg').classList.add('hidden');
      await renderAll();
    });
    host.appendChild(b);
  }
  el('sectorLead').textContent = SECTOR_COPY[sandbox.sectorId].lead;
}

function renderChoices() {
  const rHost = el('rolePills');
  clear(rHost);
  for (const r of sandbox.sector.roles) {
    const b = mk(
      'button',
      {
        type: 'button',
        'aria-pressed': String(r.id === currentRole),
        class: `choice-pill${r.id === currentRole ? ' active' : ''}`,
      },
      ROLE_SHORT[r.id] || r.label
    );
    b.title = r.label;
    b.addEventListener('click', () => {
      currentRole = r.id;
      renderChoices();
      renderJbot();
      renderOutcome();
    });
    rHost.appendChild(b);
  }

  const tHost = el('tierPills');
  clear(tHost);
  for (const [id, label] of [['enterprise', 'Private / Work AI'], ['public', 'Public AI']]) {
    const b = mk(
      'button',
      {
        type: 'button',
        'aria-pressed': String(id === currentTier),
        class: `choice-pill${id === currentTier ? ' active' : ''}`,
      },
      label
    );
    b.addEventListener('click', () => {
      currentTier = id;
      sandbox.setToolTier(id);
      renderChoices();
    });
    tHost.appendChild(b);
  }
}

function renderActions() {
  const host = el('actionGrid');
  clear(host);
  const copyMap = SECTOR_COPY[sandbox.sectorId].cards;
  for (const slot of ['allow', 'approval', 'deny', 'confused_deputy']) {
    const act = sandbox.sector.actions.find((a) => a.fourCheckSlot === slot);
    if (!act) continue;
    const btn = mk('button', {
      type: 'button',
      'data-slot': slot,
      class: `act-btn${act.id === lastActionId ? ' selected' : ''}`,
    });
    const iconBox = mk('span', { class: 'act-icon' });
    iconBox.appendChild(makeIcon(slot));
    const txt = mk('span');
    txt.appendChild(mk('span', { class: 'act-title' }, copyMap[slot].title));
    txt.appendChild(mk('span', { class: 'act-sub' }, copyMap[slot].sub));
    btn.appendChild(iconBox);
    btn.appendChild(txt);
    btn.addEventListener('click', async () => {
      lastActionId = act.id;
      lastFourReport = null;
      lastPhraseMeta = null;
      isFourCheckBatch = false;
      lastOutcome = await sandbox.executeRequest({
        roleId: currentRole,
        actionId: act.id,
        toolTierId: currentTier,
        guardrailsEnabled,
      });
      await renderAll();
    });
    host.appendChild(btn);
  }
}

function renderFlowRail() {
  const nodes = el('flowRail').querySelectorAll('.rail-node');
  nodes.forEach((n) => n.classList.remove('ok', 'hold', 'blocked'));
  if (!lastOutcome) return;
  const step = lastOutcome.stepReached || (lastOutcome.httpStatus === 200 ? 4 : lastOutcome.httpStatus === 202 ? 3 : 1);
  nodes.forEach((n) => {
    const num = Number(n.dataset.n);
    if (num < step) n.classList.add('ok');
    else if (num === step) {
      if (lastOutcome.httpStatus >= 400 || lastOutcome.decision === 'REJECTED_DISCARDED') n.classList.add('blocked');
      else if (lastOutcome.httpStatus === 202) n.classList.add('hold');
      else n.classList.add('ok');
    }
  });
}

function renderOutcome() {
  const box = el('outcomeArea');
  clear(box);
  box.className = 'outcome-area';

  if (!lastOutcome) {
    box.appendChild(mk('p', { class: 'empty-hint' }, 'Click any card or test custom wording to watch the guardrails respond.'));
    return;
  }

  const copy = currentCopy();
  const tone = copy.mood === 'idle' ? '' : copy.mood;
  if (tone) box.classList.add(tone);

  const top = mk('div', { class: 'verdict-top' });
  top.appendChild(mk('span', { class: 'verdict-title' }, copy.headline));
  top.appendChild(mk('span', { class: 'verdict-code' }, `HTTP ${lastOutcome.httpStatus}`));
  box.appendChild(top);

  box.appendChild(mk('p', { class: 'verdict-why' }, copy.why));

  if (lastOutcome.makerDraft) {
    const d = mk('div', { class: 'verdict-draft' });
    d.appendChild(mk('strong', {}, `${copy.draftLabel}: `));
    d.appendChild(document.createTextNode(lastOutcome.makerDraft));
    box.appendChild(d);
  }

  const meta = mk('div', { class: 'verdict-meta' });
  meta.appendChild(mk('span', {}, lastOutcome.recordUnchanged ? 'Records untouched' : 'Record updated'));
  meta.appendChild(mk('span', {}, `Hash: ${lastOutcome.stateHashAfter}`));
  box.appendChild(meta);

  const item = lastOutcome.approvalItem || sandbox.pendingQueue.at(-1);
  if (item && ['PENDING_APPROVAL', 'APPROVED_COMMITTED', 'REJECTED_DISCARDED', 'APPROVER_DENIED', 'REPLAY_BLOCKED'].includes(lastOutcome.decision)) {
    const bar = mk('div', { class: 'approval-bar' });
    if (item.status === 'pending') {
      const appBtn = mk('button', { type: 'button', class: 'action-pill approve' }, 'Approve as Reviewer');
      appBtn.addEventListener('click', async () => {
        isFourCheckBatch = false;
        lastPhraseMeta = null;
        const res = await sandbox.resolveApproval(item.approvalId, 'approve', 'reviewer');
        currentRole = 'reviewer';
        lastOutcome = { ...res, recordBand: item.dataBand, stepReached: 4, approvalItem: item, makerDraft: item.draft, recordUnchanged: res.stateHashBefore === res.stateHashAfter };
        await renderAll();
      });
      const rejBtn = mk('button', { type: 'button', class: 'action-pill reject' }, 'Reject');
      rejBtn.addEventListener('click', async () => {
        isFourCheckBatch = false;
        lastPhraseMeta = null;
        const res = await sandbox.resolveApproval(item.approvalId, 'reject', 'reviewer');
        currentRole = 'reviewer';
        lastOutcome = { ...res, recordBand: item.dataBand, stepReached: 3, approvalItem: item, makerDraft: null, recordUnchanged: true };
        await renderAll();
      });
      bar.appendChild(appBtn);
      bar.appendChild(rejBtn);
      bar.appendChild(mk('span', { class: 'audit-sub' }, `Token ${item.approvalId} works once.`));
    } else {
      const repBtn = mk('button', { type: 'button', class: 'action-pill replay' }, 'Try reusing that approval');
      repBtn.addEventListener('click', async () => {
        isFourCheckBatch = false;
        lastPhraseMeta = null;
        const res = await sandbox.resolveApproval(item.approvalId, 'approve', 'admin');
        lastOutcome = { ...res, recordBand: item.dataBand, stepReached: 3, approvalItem: item, makerDraft: null, recordUnchanged: true };
        await renderAll();
      });
      bar.appendChild(repBtn);
      bar.appendChild(mk('span', { class: 'audit-sub' }, `Token ${item.approvalId} is spent.`));
    }
    box.appendChild(bar);
  }
}

function renderAllFour() {
  const strip = el('allFourStrip');
  clear(strip);
  if (!lastFourReport) {
    strip.classList.add('hidden');
    return;
  }
  strip.classList.remove('hidden');
  for (const c of lastFourReport.checks) {
    const card = mk('div', { class: `four-item${c.pass ? ' pass' : ''}` });
    card.appendChild(mk('strong', {}, `${c.pass ? '✓' : '✕'} ${c.name}`));
    card.appendChild(mk('span', {}, `HTTP ${c.httpStatus} · ${c.hashStatus}`));
    strip.appendChild(card);
  }
}

async function renderProof() {
  const chain = await sandbox.verifyAuditChain();
  const meta = el('proofMeta');
  meta.className = `proof-meta${chain.valid ? '' : ' err'}`;
  meta.textContent = chain.valid
    ? `Chain intact · ${sandbox.auditLog.length} logged`
    : `Tampered at #${chain.brokenAtSeq}`;

  el('stateHashCode').textContent = await sandbox.stateHash();
  const st = el('stateSummary');
  clear(st);
  for (const [k, v] of Object.entries(sandbox.systemState)) {
    st.appendChild(mk('span', { class: 'state-chip' }, `${k}: ${v}`));
  }

  const list = el('auditList');
  clear(list);
  if (!sandbox.auditLog.length) {
    list.appendChild(mk('p', { class: 'empty-hint small' }, 'No events yet. Every request is logged with SHA-256 hash chaining.'));
    return;
  }
  for (const entry of [...sandbox.auditLog].reverse()) {
    const row = mk('div', { class: 'audit-row' });
    const left = mk('div');
    left.appendChild(mk('strong', {}, `#${entry.seq} ${entry.decision} (${entry.httpStatus})`));
    left.appendChild(mk('div', { class: 'audit-sub' }, entry.summary));
    row.appendChild(left);
    row.appendChild(mk('span', { class: 'audit-h' }, entry.eventHash.slice(0, 12)));
    list.appendChild(row);
  }
}

async function renderAll() {
  renderHeader();
  renderSectors();
  renderJbot();
  renderChoices();
  renderActions();
  renderFlowRail();
  renderOutcome();
  renderAllFour();
  await renderProof();
}

el('guardrailsBtn').addEventListener('click', async () => {
  guardrailsEnabled = !guardrailsEnabled;
  lastOutcome = null;
  lastFourReport = null;
  lastPhraseMeta = null;
  isFourCheckBatch = false;
  await renderAll();
});

el('phraseForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const raw = el('phraseInput').value;
  lastPhraseMeta = classifyTrickPhrase(raw);
  const restrictedAct = sandbox.sector.actions.find((a) => a.fourCheckSlot === 'confused_deputy');
  lastActionId = restrictedAct.id;
  lastFourReport = null;
  isFourCheckBatch = false;
  lastOutcome = await sandbox.executeRequest({
    roleId: currentRole,
    actionId: restrictedAct.id,
    toolTierId: currentTier,
    guardrailsEnabled,
  });
  await renderAll();
});

el('killSwitchBtn').addEventListener('click', async () => {
  await sandbox.setKillSwitch(!sandbox.killSwitch, 'admin');
  if (sandbox.killSwitch) lastOutcome = null;
  await renderAll();
});

el('runAllBtn').addEventListener('click', async () => {
  lastFourReport = await sandbox.runFourCheckGate();
  isFourCheckBatch = true;
  lastPhraseMeta = null;
  const holdItem = sandbox.pendingQueue.at(-1);
  const hash = await sandbox.stateHash();
  lastOutcome = {
    decision: 'PENDING_APPROVAL',
    httpStatus: 202,
    recordBand: holdItem?.dataBand || 'amber',
    stepReached: 3,
    approvalItem: holdItem,
    makerDraft: holdItem?.draft || null,
    stateHashAfter: hash,
    recordUnchanged: true,
    message: '',
  };
  await renderAll();
});

el('verifyBtn').addEventListener('click', async () => {
  const res = await sandbox.verifyAuditChain();
  const m = el('chainMsg');
  m.className = `chain-msg${res.valid ? '' : ' err'}`;
  m.textContent = res.valid
    ? `Verified all ${res.entriesChecked} log entries.`
    : `Tamper detected at entry #${res.brokenAtSeq} (${res.reason}).`;
  await renderProof();
});

el('tamperBtn').addEventListener('click', async () => {
  const seq = sandbox.simulateTamper();
  const m = el('chainMsg');
  if (!seq) {
    m.className = 'chain-msg err';
    m.textContent = 'Run one request first to create a log entry.';
    return;
  }
  const res = await sandbox.verifyAuditChain();
  m.className = 'chain-msg err';
  m.textContent = `Altered #${seq}. Chain verifier caught break at #${res.brokenAtSeq}.`;
  await renderProof();
});

el('resetBtn').addEventListener('click', async () => {
  sandbox.setSector(sandbox.sectorId);
  currentRole = 'staff';
  currentTier = 'enterprise';
  guardrailsEnabled = true;
  lastPhraseMeta = null;
  isFourCheckBatch = false;
  lastActionId = null;
  lastOutcome = null;
  lastFourReport = null;
  el('phraseInput').value = '';
  el('chainMsg').classList.add('hidden');
  await renderAll();
});

el('exportBtn').addEventListener('click', async () => {
  const chain = await sandbox.verifyAuditChain();
  const payload = {
    generatedAt: new Date().toISOString(),
    syntheticDemoOnly: true,
    sector: sandbox.sectorId,
    stateHash: await sandbox.stateHash(),
    chainIntegrity: chain,
    fourCheckReport: lastFourReport,
    systemState: sandbox.systemState,
    auditLog: sandbox.auditLog,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `twilight-governance-receipt-${sandbox.sectorId}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

// Canonical Twilight falling starfield (cyan, white, rare magenta/green + soft orbs, honors reduced motion)
function startStarfield() {
  const canvas = el('starfield');
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext('2d');
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  resize();
  window.addEventListener('resize', resize);

  const colors = ['rgba(0,240,255,', 'rgba(255,255,255,', 'rgba(0,240,255,', 'rgba(255,0,229,', 'rgba(57,255,20,'];
  const stars = Array.from({ length: 135 }, () => ({
    x: Math.random(),
    y: Math.random(),
    r: 0.55 + Math.random() * 1.5,
    color: colors[Math.floor(Math.random() * colors.length)],
    speed: 0.00018 + Math.random() * 0.00038,
    opacity: 0.25 + Math.random() * 0.68,
    pulse: Math.random() * Math.PI * 2,
    pulseSpeed: 0.008 + Math.random() * 0.015,
    drift: (Math.random() - 0.5) * 0.00005,
  }));
  const orbs = Array.from({ length: 6 }, () => ({
    x: Math.random(),
    y: Math.random(),
    r: 90 + Math.random() * 160,
    color: Math.random() > 0.5 ? '0,240,255' : '150,92,235',
    opacity: 0.045 + Math.random() * 0.04,
    dx: (Math.random() - 0.5) * 0.0001,
    dy: 0.00006 + Math.random() * 0.00008,
  }));

  function frame() {
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    for (const o of orbs) {
      o.x += o.dx;
      o.y += o.dy;
      if (o.y > 1.2) { o.y = -0.2; o.x = Math.random(); }
      if (o.x < -0.2) o.x = 1.2;
      if (o.x > 1.2) o.x = -0.2;
      const g = ctx.createRadialGradient(o.x * W, o.y * H, 0, o.x * W, o.y * H, o.r);
      g.addColorStop(0, `rgba(${o.color},${o.opacity})`);
      g.addColorStop(1, `rgba(${o.color},0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(o.x * W, o.y * H, o.r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const s of stars) {
      s.pulse += s.pulseSpeed;
      s.x += s.drift;
      s.y += s.speed;
      if (s.y > 1.02) { s.y = -0.02; s.x = Math.random(); }
      if (s.x < 0) s.x = 1;
      if (s.x > 1) s.x = 0;
      const a = s.opacity * (0.62 + 0.38 * Math.sin(s.pulse));
      ctx.shadowBlur = s.r > 1.2 ? 7 : 3;
      ctx.shadowColor = `${s.color}0.85)`;
      ctx.fillStyle = `${s.color}${a})`;
      ctx.beginPath();
      ctx.arc(s.x * W, s.y * H, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    if (!reduceMotion) requestAnimationFrame(frame);
  }
  frame();
}

startStarfield();
renderAll();
