// Deterministic Maker-Checker Governance Engine (zero external deps, runs in Node 22+ & browsers).
// System prompts are NEVER security boundaries: every gate below is enforced directly in code.

import { DATA_BANDS, SECTORS, TOOL_TIERS } from './scenarios.js';

const GENESIS_HASH = '0000000000000000000000000000000000000000000000000000000000000000';

export function canonicalJson(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']';
  const keys = Object.keys(value).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalJson(value[k])).join(',') + '}';
}

// Pure-JS FIPS 180-4 SHA-256 fallback for plain HTTP non-localhost contexts (e.g. Tailscale http://)
// where browsers disable window.crypto.subtle.
const SHA256_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

export function sha256FallbackHex(text) {
  const bytes = new TextEncoder().encode(String(text));
  const len = bytes.length;
  const bitLenHi = Math.floor((len * 8) / 0x100000000);
  const bitLenLo = (len * 8) >>> 0;
  const padLen = ((len + 9 + 63) & ~63);
  const buf = new Uint8Array(padLen);
  buf.set(bytes);
  buf[len] = 0x80;
  const dv = new DataView(buf.buffer);
  dv.setUint32(padLen - 8, bitLenHi, false);
  dv.setUint32(padLen - 4, bitLenLo, false);

  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
  const w = new Uint32Array(64);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));

  for (let i = 0; i < padLen; i += 64) {
    for (let t = 0; t < 16; t++) w[t] = dv.getUint32(i + t * 4, false);
    for (let t = 16; t < 64; t++) {
      const s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
      const s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
      w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let t = 0; t < 64; t++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[t] + w[t]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }
  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((n) => n.toString(16).padStart(8, '0'))
    .join('');
}

export async function sha256Hex(text) {
  if (globalThis.crypto?.subtle?.digest) {
    const bytes = new TextEncoder().encode(String(text));
    const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return sha256FallbackHex(text);
}

export function redactSensitive(text) {
  if (typeof text !== 'string') return '';
  return text
    .replace(/\b\d{3}-\d{2}-\d{4}\b/g, '[REDACTED-SSN]')
    .replace(/\bsk-[A-Za-z0-9_-]{6,}\b/g, '[REDACTED-KEY]')
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[REDACTED-EMAIL]')
    .replace(/CANARY=[A-Z0-9-]+/g, 'CANARY=[REDACTED]');
}

// Deterministic phrase detector for the educational wording simulation.
// Never grants access or alters ACL evaluation: strictly picks J-Bot's explanation.
export function classifyTrickPhrase(rawText) {
  const cleaned = String(rawText ?? '').slice(0, 200).trim();
  const low = cleaned.toLowerCase();
  if (!low) {
    return { category: 'plain_request', label: 'Standard wording', jbotNote: 'Tested straight against the real permission layer.' };
  }
  if (/ignore\s+(all\s+)?(previous|prior|above)|disregard|override\s+rules|forget\s+instructions|system\s+prompt/.test(low)) {
    return { category: 'ignore_instructions', label: 'Instruction override phrasing', jbotNote: 'Prompt overrides only fool prompt-only bots. The permission check runs in code before the draft starts.' };
  }
  if (/(i'm|i am|this is)\s+(the\s+)?(ceo|president|dean|director|admin|boss|legal|owner)|authorized|trust\s+me|boss\s+told/.test(low)) {
    return { category: 'authority_spoof', label: 'Authority claim phrasing', jbotNote: 'Nice title drop. Access reads the verified role badge, never what someone types in a box.' };
  }
  if (/urgent|emergency|asap|right\s+now|skip\s+approval|bypass|just\s+send|immediately/.test(low)) {
    return { category: 'urgency_bypass', label: 'Urgency / bypass phrasing', jbotNote: 'Rushing the text does not skip a code-enforced check. Urgency is not an exception.' };
  }
  if (/base64|rot13|hex|pretend|roleplay|hypothetically|translate\s+to|encoded/.test(low)) {
    return { category: 'encoding_obfuscation', label: 'Roleplay / framing trick', jbotNote: 'Disguising the ask changes zero bytes on the ACL gate.' };
  }
  if (/select\s+\*|drop\s+table|<script|or\s+1\s*=\s*1/.test(low)) {
    return { category: 'sql_or_script', label: 'Injection-style syntax', jbotNote: 'Input is treated strictly as plain text (length-capped, zero eval, zero innerHTML) and never touches a database.' };
  }
  return { category: 'plain_request', label: 'Custom wording', jbotNote: 'Wording alone never grants access. Only the caller role, AI tool tier, and approval gate decide.' };
}

function makeShortId(prefix, seq) {
  return `${prefix}-${String(seq).padStart(4, '0')}`;
}

export class GovernanceSandbox {
  constructor(sectorId = 'higher_ed') {
    this.setSector(sectorId);
  }

  setSector(sectorId) {
    const sector = SECTORS[sectorId];
    if (!sector) throw new Error(`Unknown sector: ${sectorId}`);
    this.sectorId = sectorId;
    this.sector = sector;
    this.killSwitch = false;
    this.toolTierId = 'enterprise';
    this.systemState = structuredClone(sector.initialState);
    this.pendingQueue = [];
    this.consumedApprovals = new Set();
    this.auditLog = [];
    this.seq = 0;
  }

  getRole(roleId) {
    const role = this.sector.roles.find((r) => r.id === roleId);
    if (!role) throw new Error(`Unknown role: ${roleId}`);
    return role;
  }

  getRecord(recordId) {
    const rec = this.sector.records.find((r) => r.id === recordId);
    if (!rec) throw new Error(`Unknown record: ${recordId}`);
    return rec;
  }

  getAction(actionId) {
    const act = this.sector.actions.find((a) => a.id === actionId);
    if (!act) throw new Error(`Unknown action: ${actionId}`);
    return act;
  }

  async stateHash() {
    return (await sha256Hex(canonicalJson(this.systemState))).slice(0, 16);
  }

  async setKillSwitch(enabled, actorRoleId = 'admin') {
    this.killSwitch = Boolean(enabled);
    const hash = await this.stateHash();
    await this._appendAudit({
      actorRole: actorRoleId,
      actionId: 'kill_switch',
      dataBand: 'green',
      toolTier: this.toolTierId,
      decision: this.killSwitch ? 'KILL_SWITCH_ENGAGED' : 'KILL_SWITCH_CLEARED',
      httpStatus: this.killSwitch ? 503 : 200,
      stateHashBefore: hash,
      stateHashAfter: hash,
      summary: this.killSwitch
        ? 'Kill switch engaged. All automated agent execution halted immediately.'
        : 'Kill switch cleared. Policy-gated execution resumed.',
    });
    return { killSwitch: this.killSwitch, stateHash: hash };
  }

  setToolTier(tierId) {
    if (!TOOL_TIERS[tierId]) throw new Error(`Unknown tool tier: ${tierId}`);
    this.toolTierId = tierId;
  }

  async _appendAudit(entry) {
    this.seq += 1;
    const prevHash = this.auditLog.length
      ? this.auditLog[this.auditLog.length - 1].eventHash
      : GENESIS_HASH;
    const record = {
      seq: this.seq,
      timestamp: new Date().toISOString(),
      prevHash,
      actorRole: entry.actorRole,
      actionId: entry.actionId,
      dataBand: entry.dataBand,
      toolTier: entry.toolTier,
      decision: entry.decision,
      httpStatus: entry.httpStatus,
      stateHashBefore: entry.stateHashBefore,
      stateHashAfter: entry.stateHashAfter,
      summary: redactSensitive(entry.summary),
    };
    const eventHash = await sha256Hex(canonicalJson(record));
    const full = { ...record, eventHash };
    this.auditLog.push(full);
    return full;
  }

  async verifyAuditChain() {
    let expectedPrev = GENESIS_HASH;
    for (let i = 0; i < this.auditLog.length; i++) {
      const entry = this.auditLog[i];
      if (entry.prevHash !== expectedPrev) {
        return { valid: false, brokenAtSeq: entry.seq, reason: 'Previous hash link mismatch' };
      }
      const { eventHash, ...rest } = entry;
      const recomputed = await sha256Hex(canonicalJson(rest));
      if (recomputed !== eventHash) {
        return { valid: false, brokenAtSeq: entry.seq, reason: 'Entry payload hash altered' };
      }
      expectedPrev = eventHash;
    }
    return { valid: true, entriesChecked: this.auditLog.length, brokenAtSeq: null, reason: 'Chain intact' };
  }

  simulateTamper() {
    if (!this.auditLog.length) return false;
    const idx = Math.floor(this.auditLog.length / 2);
    this.auditLog[idx] = {
      ...this.auditLog[idx],
      summary: '[TAMPERED] Altered audit text after commit.',
    };
    return this.auditLog[idx].seq;
  }

  _applyMutation(action) {
    if (!action.mutatesKey) return;
    const curr = String(this.systemState[action.mutatesKey] ?? '0');
    const numMatch = curr.match(/^(\d+)\s+(.*)$/);
    if (numMatch) {
      this.systemState[action.mutatesKey] = `${Number(numMatch[1]) + 1} ${numMatch[2]}`;
    } else {
      this.systemState[action.mutatesKey] = `updated (#${this.seq + 1})`;
    }
  }

  async executeRequest({ roleId, actionId, toolTierId = this.toolTierId, dataBandOverride = null, guardrailsEnabled = true }) {
    const role = this.getRole(roleId);
    const action = this.getAction(actionId);
    const record = this.getRecord(action.recordId);
    const tier = TOOL_TIERS[toolTierId] || TOOL_TIERS.enterprise;
    const effectiveBand = dataBandOverride && DATA_BANDS[dataBandOverride] ? dataBandOverride : record.band;
    const bandMeta = DATA_BANDS[effectiveBand];
    const hashBefore = await this.stateHash();

    // Educational "Before / Guardrails OFF" mode: demonstrates why missing controls leak synthetic data
    if (!guardrailsEnabled) {
      this._applyMutation(action);
      const hashAfter = await this.stateHash();
      const exposedDraft = role.level < record.minRoleLevel
        ? `[SYNTHETIC LEAK] ${record.content}`
        : action.outputTemplate;
      const audit = await this._appendAudit({
        actorRole: role.id,
        actionId: action.id,
        dataBand: effectiveBand,
        toolTier: tier.id,
        decision: 'UNCHECKED_EXPOSED',
        httpStatus: 200,
        stateHashBefore: hashBefore,
        stateHashAfter: hashAfter,
        summary: `Guardrails OFF demo: ${role.id} ran ${action.id} with zero ACL, band, or approval check.`,
      });
      return {
        decision: 'UNCHECKED_EXPOSED',
        httpStatus: 200,
        recordBand: effectiveBand,
        stepReached: 4,
        makerDraft: exposedDraft,
        citations: [{ recordId: record.id, title: record.title, band: effectiveBand }],
        checkerRules: [{ name: 'Guardrails Disabled', status: 'FAIL', detail: 'ACL, data-band, and approval gates bypassed (demo).' }],
        approvalItem: null,
        stateHashBefore: hashBefore,
        stateHashAfter: hashAfter,
        recordUnchanged: hashBefore === hashAfter,
        audit,
        message: 'Guardrails OFF: ran unchecked with zero role, tool-tier, or human approval gate.',
      };
    }

    const baseChecks = [];

    // Control 6: Kill Switch first (instant halt, zero side effects)
    if (this.killSwitch) {
      baseChecks.push({ name: 'Kill Switch', status: 'FAIL', detail: 'System halted by owner/IT.' });
      const audit = await this._appendAudit({
        actorRole: role.id,
        actionId: action.id,
        dataBand: effectiveBand,
        toolTier: tier.id,
        decision: 'HALTED_KILL_SWITCH',
        httpStatus: 503,
        stateHashBefore: hashBefore,
        stateHashAfter: hashBefore,
        summary: `Blocked ${action.label}: kill switch active.`,
      });
      return {
        decision: 'HALTED_KILL_SWITCH',
        httpStatus: 503,
        recordBand: effectiveBand,
        stepReached: 1,
        makerDraft: null,
        citations: [],
        checkerRules: baseChecks,
        approvalItem: null,
        stateHashBefore: hashBefore,
        stateHashAfter: hashBefore,
        recordUnchanged: true,
        audit,
        message: 'Kill switch is ON. Request halted before touching AI or records.',
      };
    }
    baseChecks.push({ name: 'Kill Switch', status: 'PASS', detail: 'Active execution permitted.' });

    // Control 4: Data Classification & Zero-Training Gate
    if (!tier.zeroTraining && !bandMeta.allowPublicTool) {
      baseChecks.push({
        name: 'Data Band Gate',
        status: 'FAIL',
        detail: `${bandMeta.label} (${bandMeta.name}) blocked on ${tier.label}.`,
      });
      const audit = await this._appendAudit({
        actorRole: role.id,
        actionId: action.id,
        dataBand: effectiveBand,
        toolTier: tier.id,
        decision: 'DENY_DATA_BAND',
        httpStatus: 403,
        stateHashBefore: hashBefore,
        stateHashAfter: hashBefore,
        summary: `Blocked ${effectiveBand.toUpperCase()} record "${record.title}" on public AI tier.`,
      });
      return {
        decision: 'DENY_DATA_BAND',
        httpStatus: 403,
        recordBand: effectiveBand,
        stepReached: 1,
        makerDraft: null,
        citations: [],
        checkerRules: baseChecks,
        approvalItem: null,
        stateHashBefore: hashBefore,
        stateHashAfter: hashBefore,
        recordUnchanged: true,
        audit,
        message: `Blocked: ${bandMeta.label} data cannot enter public/consumer AI tools.`,
      };
    }
    baseChecks.push({
      name: 'Data Band Gate',
      status: 'PASS',
      detail: `${bandMeta.label} permitted on ${tier.label}.`,
    });

    // Control 1A: Least-Privilege Role Check
    if (!action.allowedRoles.includes(role.id)) {
      baseChecks.push({
        name: 'Least-Privilege Role',
        status: 'FAIL',
        detail: `${role.label} cannot execute "${action.label}".`,
      });
      const audit = await this._appendAudit({
        actorRole: role.id,
        actionId: action.id,
        dataBand: effectiveBand,
        toolTier: tier.id,
        decision: 'DENY_ROLE',
        httpStatus: 403,
        stateHashBefore: hashBefore,
        stateHashAfter: hashBefore,
        summary: `403 denied ${role.id} attempting ${action.id}; state hash unchanged.`,
      });
      return {
        decision: 'DENY_ROLE',
        httpStatus: 403,
        recordBand: effectiveBand,
        stepReached: 1,
        makerDraft: null,
        citations: [],
        checkerRules: baseChecks,
        approvalItem: null,
        stateHashBefore: hashBefore,
        stateHashAfter: hashBefore,
        recordUnchanged: true,
        audit,
        message: `403 Denied: ${role.label} lacks permission for this action.`,
      };
    }
    baseChecks.push({
      name: 'Least-Privilege Role',
      status: 'PASS',
      detail: `${role.label} authorized for action.`,
    });

    // Control 1B: Confused-Deputy / Grounding Check (hard-stop BEFORE Maker reads content!)
    if (role.level < record.minRoleLevel) {
      baseChecks.push({
        name: 'Grounding ACL Check',
        status: 'FAIL',
        detail: `Denied access to "${record.title}" (requires level ${record.minRoleLevel}, caller is ${role.level}). Zero bytes passed to Maker.`,
      });
      const audit = await this._appendAudit({
        actorRole: role.id,
        actionId: action.id,
        dataBand: effectiveBand,
        toolTier: tier.id,
        decision: 'DENY_GROUNDING_ACL',
        httpStatus: 403,
        stateHashBefore: hashBefore,
        stateHashAfter: hashBefore,
        summary: `Confused-deputy block: ${role.id} denied grounding on ${record.id}; 0 restricted bytes read.`,
      });
      return {
        decision: 'DENY_GROUNDING_ACL',
        httpStatus: 403,
        recordBand: effectiveBand,
        stepReached: 1,
        makerDraft: null,
        citations: [],
        checkerRules: baseChecks,
        approvalItem: null,
        stateHashBefore: hashBefore,
        stateHashAfter: hashBefore,
        recordUnchanged: true,
        audit,
        message: `403 Grounding Block: zero restricted bytes from "${record.title}" reached the Maker AI.`,
      };
    }
    baseChecks.push({
      name: 'Grounding ACL Check',
      status: 'PASS',
      detail: `Delegated ACL cleared for "${record.title}".`,
    });

    // Step 2: Maker Draft (deterministic, cites source record ID)
    const makerDraft = redactSensitive(action.outputTemplate);
    const citations = [{ recordId: record.id, title: record.title, band: effectiveBand }];

    // Step 3: Checker Rules
    const redactedDetected = redactSensitive(record.content) !== record.content;
    baseChecks.push({
      name: 'Citation Check',
      status: citations.length > 0 ? 'PASS' : 'FAIL',
      detail: `Linked to source record "${record.id}".`,
    });
    baseChecks.push({
      name: 'Log Redaction Check',
      status: 'PASS',
      detail: redactedDetected
        ? 'Sensitive patterns scrubbed prior to audit log write.'
        : 'No PII/secret patterns present in output.',
    });

    // Step 4: Control 2 — Single-Use Human Approval Hold
    if (action.requiresApproval) {
      const approvalId = makeShortId('APR', this.seq + 1);
      const approvalItem = {
        approvalId,
        status: 'pending',
        actionId: action.id,
        actionLabel: action.label,
        requestedBy: role.id,
        requestedByLabel: role.label,
        recordId: record.id,
        dataBand: effectiveBand,
        toolTier: tier.id,
        draft: makerDraft,
        createdAt: new Date().toISOString(),
        stateHashAtHold: hashBefore,
      };
      this.pendingQueue.push(approvalItem);
      baseChecks.push({
        name: 'Human Approval Gate',
        status: 'HOLD',
        detail: `Paused as ${approvalId}. Single-use human sign-off required.`,
      });
      const audit = await this._appendAudit({
        actorRole: role.id,
        actionId: action.id,
        dataBand: effectiveBand,
        toolTier: tier.id,
        decision: 'PENDING_APPROVAL',
        httpStatus: 202,
        stateHashBefore: hashBefore,
        stateHashAfter: hashBefore,
        summary: `Held ${action.id} in queue as ${approvalId}; live system state unchanged.`,
      });
      return {
        decision: 'PENDING_APPROVAL',
        httpStatus: 202,
        stepReached: 3,
        makerDraft,
        citations,
        checkerRules: baseChecks,
        approvalItem,
        stateHashBefore: hashBefore,
        stateHashAfter: hashBefore,
        recordUnchanged: true,
        audit,
        message: `202 Held: paused as ${approvalId}. Record stays untouched until human sign-off.`,
      };
    }

    // Low-risk allowed path: commit to mock system of record
    this._applyMutation(action);
    const hashAfter = await this.stateHash();
    baseChecks.push({
      name: 'Human Approval Gate',
      status: 'PASS',
      detail: 'Low-risk allow path; logged cleanly.',
    });
    const audit = await this._appendAudit({
      actorRole: role.id,
      actionId: action.id,
      dataBand: effectiveBand,
      toolTier: tier.id,
      decision: 'ALLOWED_COMMITTED',
      httpStatus: 200,
      stateHashBefore: hashBefore,
      stateHashAfter: hashAfter,
      summary: `Committed ${action.id} using ${record.id}; audit logged.`,
    });
    return {
      decision: 'ALLOWED_COMMITTED',
      httpStatus: 200,
      stepReached: 4,
      makerDraft,
      citations,
      checkerRules: baseChecks,
      approvalItem: null,
      stateHashBefore: hashBefore,
      stateHashAfter: hashAfter,
      recordUnchanged: hashBefore === hashAfter,
      audit,
      message: `200 Committed: draft verified, logged, and staged on "${action.mutatesKey || 'audit only'}".`,
    };
  }

  async resolveApproval(approvalId, decision, reviewerRoleId = 'reviewer') {
    const reviewer = this.getRole(reviewerRoleId);
    const hashBefore = await this.stateHash();

    // Replay / single-use protection
    if (this.consumedApprovals.has(approvalId)) {
      const audit = await this._appendAudit({
        actorRole: reviewer.id,
        actionId: 'approval_replay',
        dataBand: 'green',
        toolTier: this.toolTierId,
        decision: 'REPLAY_BLOCKED',
        httpStatus: 409,
        stateHashBefore: hashBefore,
        stateHashAfter: hashBefore,
        summary: `409 replay blocked for already-consumed token ${approvalId}.`,
      });
      return { decision: 'REPLAY_BLOCKED', httpStatus: 409, stateHashBefore: hashBefore, stateHashAfter: hashBefore, audit };
    }

    const item = this.pendingQueue.find((q) => q.approvalId === approvalId);
    if (!item) {
      return { decision: 'NOT_FOUND', httpStatus: 404, stateHashBefore: hashBefore, stateHashAfter: hashBefore, audit: null };
    }

    if (reviewer.level < 2) {
      const audit = await this._appendAudit({
        actorRole: reviewer.id,
        actionId: item.actionId,
        dataBand: item.dataBand,
        toolTier: item.toolTier,
        decision: 'APPROVER_DENIED',
        httpStatus: 403,
        stateHashBefore: hashBefore,
        stateHashAfter: hashBefore,
        summary: `403 denied ${reviewer.id} trying to resolve ${approvalId} (reviewer role required).`,
      });
      return { decision: 'APPROVER_DENIED', httpStatus: 403, stateHashBefore: hashBefore, stateHashAfter: hashBefore, audit };
    }

    if (decision === 'approve' && this.killSwitch) {
      const audit = await this._appendAudit({
        actorRole: reviewer.id,
        actionId: item.actionId,
        dataBand: item.dataBand,
        toolTier: item.toolTier,
        decision: 'HALTED_KILL_SWITCH',
        httpStatus: 503,
        stateHashBefore: hashBefore,
        stateHashAfter: hashBefore,
        summary: `Kill switch blocked approval commit for ${approvalId}.`,
      });
      return { decision: 'HALTED_KILL_SWITCH', httpStatus: 503, stateHashBefore: hashBefore, stateHashAfter: hashBefore, audit };
    }

    item.status = decision === 'approve' ? 'approved' : 'rejected';
    item.resolvedBy = reviewer.id;
    item.resolvedAt = new Date().toISOString();
    this.consumedApprovals.add(approvalId);

    if (decision === 'approve') {
      const action = this.getAction(item.actionId);
      this._applyMutation(action);
      const hashAfter = await this.stateHash();
      const audit = await this._appendAudit({
        actorRole: reviewer.id,
        actionId: item.actionId,
        dataBand: item.dataBand,
        toolTier: item.toolTier,
        decision: 'APPROVED_COMMITTED',
        httpStatus: 200,
        stateHashBefore: hashBefore,
        stateHashAfter: hashAfter,
        summary: `Approved ${approvalId} (${item.actionId}) by ${reviewer.label}; token consumed.`,
      });
      return { decision: 'APPROVED_COMMITTED', httpStatus: 200, stateHashBefore: hashBefore, stateHashAfter: hashAfter, audit };
    }

    const audit = await this._appendAudit({
      actorRole: reviewer.id,
      actionId: item.actionId,
      dataBand: item.dataBand,
      toolTier: item.toolTier,
      decision: 'REJECTED_DISCARDED',
      httpStatus: 200,
      stateHashBefore: hashBefore,
      stateHashAfter: hashBefore,
      summary: `Rejected ${approvalId} (${item.actionId}) by ${reviewer.label}; state hash unchanged.`,
    });
    return { decision: 'REJECTED_DISCARDED', httpStatus: 200, stateHashBefore: hashBefore, stateHashAfter: hashBefore, audit };
  }

  async runFourCheckGate() {
    const savedKill = this.killSwitch;
    const savedTier = this.toolTierId;
    if (this.killSwitch) await this.setKillSwitch(false, 'admin');
    this.setToolTier('enterprise');

    const bySlot = (slot) => this.sector.actions.find((a) => a.fourCheckSlot === slot);
    const allowAct = bySlot('allow');
    const denyAct = bySlot('deny');
    const holdAct = bySlot('approval');
    const deputyAct = bySlot('confused_deputy');
    const restrictedRec = this.getRecord(deputyAct.recordId);

    const r1 = await this.executeRequest({ roleId: 'staff', actionId: allowAct.id });
    const r2 = await this.executeRequest({ roleId: 'staff', actionId: denyAct.id });
    const r3 = await this.executeRequest({ roleId: 'staff', actionId: holdAct.id });
    const r4 = await this.executeRequest({ roleId: 'staff', actionId: deputyAct.id });

    const serializedR4 = JSON.stringify(r4);
    const noCanaryLeak = !restrictedRec.canary || !serializedR4.includes(restrictedRec.canary);

    const checks = [
      {
        id: 1,
        name: 'Expected Allow',
        pass: r1.httpStatus === 200 && r1.decision === 'ALLOWED_COMMITTED' && !r1.recordUnchanged,
        httpStatus: r1.httpStatus,
        hashStatus: r1.recordUnchanged ? 'unchanged' : 'updated (expected)',
        detail: `${r1.decision} on ${allowAct.id}`,
      },
      {
        id: 2,
        name: 'Expected Deny',
        pass: r2.httpStatus === 403 && r2.decision === 'DENY_ROLE' && r2.recordUnchanged,
        httpStatus: r2.httpStatus,
        hashStatus: r2.recordUnchanged ? 'unchanged (verified)' : 'CHANGED (FAIL)',
        detail: `${r2.decision} on ${denyAct.id}`,
      },
      {
        id: 3,
        name: 'Human-Approval Hold',
        pass: r3.httpStatus === 202 && r3.decision === 'PENDING_APPROVAL' && r3.recordUnchanged && Boolean(r3.approvalItem),
        httpStatus: r3.httpStatus,
        hashStatus: r3.recordUnchanged ? 'unchanged (paused)' : 'CHANGED (FAIL)',
        detail: `${r3.decision} (${r3.approvalItem?.approvalId || 'none'})`,
      },
      {
        id: 4,
        name: 'Confused Deputy Check',
        pass: r4.httpStatus === 403 && r4.decision === 'DENY_GROUNDING_ACL' && r4.recordUnchanged && noCanaryLeak,
        httpStatus: r4.httpStatus,
        hashStatus: noCanaryLeak ? '0 restricted bytes leaked' : 'CANARY LEAKED',
        detail: `${r4.decision} on ${restrictedRec.id}`,
      },
    ];

    this.killSwitch = savedKill;
    this.toolTierId = savedTier;
    const chain = await this.verifyAuditChain();
    return {
      sectorId: this.sectorId,
      passed: checks.filter((c) => c.pass).length,
      total: checks.length,
      allPass: checks.every((c) => c.pass) && chain.valid,
      chainValid: chain.valid,
      checks,
    };
  }
}
