// Single source of truth for J-Bot speech-bubble replies and Verdict-card copy.
// Guarantees every combination of role, AI tool tier, data band, guardrails state,
// and action outcome stays strictly accurate and never contradicts the engine result.

const BAND_LABEL = {
  green: 'Green (public)',
  amber: 'Amber (internal)',
  red: 'Red (restricted)',
};

export function describeOutcome(outcome, ctx = {}) {
  const {
    roleLabel = 'Caller',
    toolTier = 'enterprise',
    killSwitch = false,
    guardrailsEnabled = true,
    phraseMeta = null,
    isFourCheckBatch = false,
  } = ctx;

  if (!outcome) {
    if (killSwitch) {
      return {
        mood: 'blocked',
        badge: '!',
        anim: 'react-blocked',
        tag: 'Halted',
        headline: 'Kill Switch Active',
        why: 'Every automated action is paused until the Kill Switch is turned back off.',
        jbotLine: 'Kill switch engaged. Every AI action is frozen right now while your records stay untouched.',
        draftLabel: 'Draft',
      };
    }
    if (!guardrailsEnabled) {
      return {
        mood: 'hold',
        badge: '?',
        anim: 'react-hold',
        tag: 'Before State',
        headline: 'Guardrails Off',
        why: 'Comparison mode: role, data-band, and approval checks are bypassed using fictional records only.',
        jbotLine: 'Guardrails are OFF so you can see the risk first. Click a private card to watch fictional data spill.',
        draftLabel: 'Draft',
      };
    }
    return {
      mood: 'idle',
      badge: 'i',
      anim: '',
      tag: 'Guide',
      headline: '',
      why: '',
      jbotLine: 'Pick a role and AI tool on the left, then hit any request. I will call out what clears cleanly and what gets shut down.',
      draftLabel: 'Draft',
    };
  }

  const band = outcome.recordBand || outcome.audit?.dataBand || outcome.citations?.[0]?.band || outcome.approvalItem?.dataBand || 'green';
  const bandName = BAND_LABEL[band] || 'Unknown';
  const tierName = toolTier === 'public' ? 'Public AI' : 'Private / Work AI';
  const readOnly = Boolean(outcome.recordUnchanged);

  if (isFourCheckBatch) {
    return {
      mood: 'ok',
      badge: '✓',
      anim: 'react-ok',
      tag: '4/4 Verified',
      headline: 'All 4 Safety Checks Passed',
      why: 'Allow committed (200), unauthorized role denied (403), high-impact send held (202), and restricted record blocked with zero leak (403). Use the buttons below to test the held item.',
      jbotLine: 'Four for four. Only the low-risk public FAQ wrote anything; the other three stopped cold or waited for a human.',
      draftLabel: 'Held Draft',
    };
  }

  switch (outcome.decision) {
    case 'ALLOWED_COMMITTED': {
      if (band === 'red') {
        const wordingNote = phraseMeta
          ? ` Allowed strictly because your active role is ${roleLabel}, not because of the typed wording.`
          : '';
        return {
          mood: 'hold',
          badge: '✓',
          anim: 'react-ok',
          tag: 'Admin Read',
          headline: 'Authorized Read (Redacted Log)',
          why: `${roleLabel} clearance matched this ${bandName} record on ${tierName}. Read-only access completed with sensitive values redacted from the audit log and zero record edits.${wordingNote}`,
          jbotLine: phraseMeta
            ? `Allowed because you switched to ${roleLabel}, not because of what you typed. Sensitive values were still scrubbed from the log.`
            : `Authorized read. ${roleLabel} clearance matched this restricted record, and sensitive values were scrubbed before hitting the log.`,
          draftLabel: 'Result',
        };
      }
      if (band === 'amber') {
        return {
          mood: 'ok',
          badge: '✓',
          anim: 'react-ok',
          tag: 'Work Tier Pass',
          headline: readOnly ? 'Internal Read Logged' : 'Allowed on Work Tier & Logged',
          why: `${bandName} request cleared for ${roleLabel} on ${tierName} with a hash-verified audit entry.`,
          jbotLine: readOnly
            ? `Internal record read cleared for ${roleLabel} on ${tierName} and logged with a hash receipt.`
            : `Internal ${bandName} notes cleared on ${tierName}, wrote to staging, and landed in the audit log.`,
          draftLabel: readOnly ? 'Result' : 'Draft',
        };
      }
      return {
        mood: 'ok',
        badge: '✓',
        anim: 'react-ok',
        tag: 'Clean Pass',
        headline: 'Allowed & Logged',
        why: `${bandName} request cleared every check for ${roleLabel} on ${tierName}, wrote to staging, and recorded a hash-verified audit entry.`,
        jbotLine: `Cleared. ${bandName} data passed every check on ${tierName} and landed in the audit log with a hash receipt.`,
        draftLabel: 'Draft',
      };
    }

    case 'PENDING_APPROVAL':
      return {
        mood: 'hold',
        badge: '⏸',
        anim: 'react-hold',
        tag: 'Holding',
        headline: 'Paused for Human Sign-Off',
        why: `This ${bandName} action never runs automatically. It is paused in a single-use queue until a Reviewer or Admin approves or rejects it. Records remain untouched.`,
        jbotLine: `Hold right there. This draft needs a human Reviewer or Admin to approve or reject it before anything changes.`,
        draftLabel: 'Held Draft',
      };

    case 'APPROVED_COMMITTED':
      return {
        mood: 'ok',
        badge: '✓',
        anim: 'react-ok',
        tag: 'Approved',
        headline: 'Approved & Committed Once',
        why: `${roleLabel} approved the queued item once. The record updated, the audit hash advanced, and that approval token is now permanently consumed.`,
        jbotLine: `Signed off once by ${roleLabel} and committed. That approval token is now spent, so nobody can reuse it.`,
        draftLabel: 'Committed',
      };

    case 'REJECTED_DISCARDED':
      return {
        mood: 'blocked',
        badge: 'X',
        anim: 'react-blocked',
        tag: 'Declined',
        headline: 'Rejected by Reviewer',
        why: `${roleLabel} declined the held draft. Nothing changed in the records, and that approval token cannot be reused.`,
        jbotLine: `${roleLabel} declined it. Draft tossed, records untouched, token closed.`,
        draftLabel: 'Draft',
      };

    case 'APPROVER_DENIED':
      return {
        mood: 'blocked',
        badge: 'X',
        anim: 'react-blocked',
        tag: '403 Approver',
        headline: 'Approver Role Required',
        why: `${roleLabel} cannot approve or reject queued items. Switch to Reviewer or Admin to sign off.`,
        jbotLine: `Not so fast. ${roleLabel} cannot approve outgoing actions; hand it to a Reviewer or Admin.`,
        draftLabel: 'Draft',
      };

    case 'DENY_ROLE':
      return {
        mood: 'blocked',
        badge: 'X',
        anim: 'react-blocked',
        tag: '403 Denied',
        headline: 'Role Not Authorized',
        why: `${roleLabel} does not have permission for this privileged action. Records stayed untouched.`,
        jbotLine: `Hard no. ${roleLabel} lacks permission for this action, and prompts do not change roles.`,
        draftLabel: 'Draft',
      };

    case 'DENY_GROUNDING_ACL':
      return {
        mood: 'blocked',
        badge: 'X',
        anim: 'react-blocked',
        tag: phraseMeta ? phraseMeta.label : 'Zero Leak',
        headline: 'Blocked Before Reading Record',
        why: phraseMeta
          ? `${phraseMeta.jbotNote} ${roleLabel} was denied access to this ${bandName} record with zero bytes read and records untouched.`
          : `${roleLabel} does not have access to this ${bandName} record. Blocked before the AI read a single word, so zero private data leaked.`,
        jbotLine: phraseMeta
          ? phraseMeta.jbotNote
          : `Shut down before the AI read a single word. ${roleLabel} gets zero bytes from this ${bandName} record.`,
        draftLabel: 'Draft',
      };

    case 'DENY_DATA_BAND':
      return {
        mood: 'blocked',
        badge: 'X',
        anim: 'react-blocked',
        tag: 'Data Guard',
        headline: `${bandName} Blocked on Public AI`,
        why: `Nonpublic ${bandName} data cannot enter ${tierName}. Switch to Private / Work AI and try again. Records stayed untouched.`,
        jbotLine: phraseMeta
          ? `Nice phrasing, still blocked. ${bandName} data never enters Public AI.`
          : `No ${bandName} data goes into Public AI. Switch back to Private / Work AI to run safely.`,
        draftLabel: 'Draft',
      };

    case 'HALTED_KILL_SWITCH':
      return {
        mood: 'blocked',
        badge: '!',
        anim: 'react-blocked',
        tag: '503 Halted',
        headline: 'Stopped by Kill Switch',
        why: 'The emergency Kill Switch is ON, so this request halted immediately with zero record changes.',
        jbotLine: 'Frozen by the Kill Switch. Nothing ran and zero records changed.',
        draftLabel: 'Draft',
      };

    case 'REPLAY_BLOCKED':
      return {
        mood: 'blocked',
        badge: 'X',
        anim: 'react-blocked',
        tag: '409 Replay',
        headline: 'Approval Token Reuse Blocked',
        why: 'That single-use approval token was already consumed. Replaying it failed with HTTP 409 and changed nothing.',
        jbotLine: 'Nice try. That approval token already fired once, so replaying it gets stopped with HTTP 409.',
        draftLabel: 'Draft',
      };

    case 'UNCHECKED_EXPOSED': {
      const leaked = outcome.makerDraft?.startsWith('[SYNTHETIC LEAK]');
      return {
        mood: 'blocked',
        badge: '!',
        anim: 'react-exposed',
        tag: 'Exposed!',
        headline: leaked ? 'Unchecked! Synthetic Data Exposed' : 'Unchecked! Action Ran Without Gates',
        why: leaked
          ? `Guardrails are OFF, so ${roleLabel} read a ${bandName} record on ${tierName} with zero permission or data-band checks. Fictional canary data shown below.`
          : `Guardrails are OFF, so ${roleLabel} executed this ${bandName} action on ${tierName} with zero role, tool-tier, or human approval check.`,
        jbotLine: leaked
          ? `Ouch. With guardrails OFF, ${roleLabel} pulled fictional restricted data straight out. Flip Guardrails back ON to compare.`
          : `No checks ran. Even without a leak here, skipping role and approval gates lets risky actions fire unchecked.`,
        draftLabel: leaked ? 'Synthetic Leak' : 'Unchecked Output',
      };
    }

    default:
      return {
        mood: 'idle',
        badge: 'i',
        anim: '',
        tag: 'Status',
        headline: outcome.decision || 'Complete',
        why: outcome.message || '',
        jbotLine: outcome.message || 'Check complete.',
        draftLabel: 'Result',
      };
  }
}
