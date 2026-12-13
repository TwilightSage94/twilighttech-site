import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const simPath = resolve(root, 'enter/sim/index.html');

function createMockElement(tagName, id = null) {
  const listeners = new Map();
  const classes = new Set();
  const children = [];
  let innerHtml = '';
  let textVal = '';

  const el = {
    tagName: tagName.toUpperCase(),
    id,
    dataset: {},
    style: {},
    attributes: new Map(),
    value: '',
    checked: false,
    disabled: false,
    type: '',
    placeholder: '',
    autocomplete: '',
    spellcheck: true,
    className: '',
    children,
    classList: {
      add(...names) {
        names.forEach((n) => {
          classes.add(n);
          el.className = Array.from(classes).join(' ');
        });
      },
      remove(...names) {
        names.forEach((n) => {
          classes.delete(n);
          el.className = Array.from(classes).join(' ');
        });
      },
      toggle(name, force) {
        const next = force === undefined ? !classes.has(name) : Boolean(force);
        if (next) classes.add(name);
        else classes.delete(name);
        el.className = Array.from(classes).join(' ');
        return next;
      },
      contains(name) {
        return classes.has(name) || el.className.split(/\s+/).includes(name);
      },
    },
    setAttribute(k, v) {
      el.attributes.set(k, String(v));
    },
    getAttribute(k) {
      return el.attributes.get(k) ?? null;
    },
    appendChild(child) {
      children.push(child);
      child.parentNode = el;
      return child;
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    dispatchEvent(ev) {
      const event = {
        preventDefault() {},
        stopPropagation() {
          stopped = true;
        },
        target: el,
        currentTarget: el,
        ...ev,
      };
      let stopped = false;
      let cur = el;
      while (cur && !stopped) {
        event.currentTarget = cur;
        for (const fn of cur._getListeners(ev.type)) {
          fn(event);
        }
        cur = cur.parentNode || null;
      }
      return true;
    },
    _getListeners(type) {
      return listeners.get(type) || [];
    },
    click() {
      el.dispatchEvent({ type: 'click', target: el });
    },
    focus() {},
    closest(selector) {
      let cur = el;
      while (cur) {
        if (selector.startsWith('.') && cur.classList.contains(selector.slice(1))) {
          return cur;
        }
        cur = cur.parentNode || null;
      }
      return null;
    },
    querySelectorAll(selector) {
      const results = [];
      function walk(node) {
        for (const child of node.children || []) {
          if (selector === 'input:checked' && child.tagName === 'INPUT' && child.checked) {
            results.push(child);
          } else if (selector.startsWith('.') && child.classList.contains(selector.slice(1))) {
            results.push(child);
          }
          walk(child);
        }
      }
      walk(el);
      return results;
    },
    get innerHTML() {
      return innerHtml;
    },
    set innerHTML(val) {
      innerHtml = String(val);
      if (innerHtml === '') children.length = 0;
    },
    get textContent() {
      return textVal;
    },
    set textContent(val) {
      textVal = String(val);
    },
  };
  return el;
}

export function mountSimVm({ clipboardMode = 'ok' } = {}) {
  const html = readFileSync(simPath, 'utf8');
  const idMap = new Map();
  for (const match of html.matchAll(/\sid="([^"]+)"/g)) {
    const id = match[1];
    if (!idMap.has(id)) {
      idMap.set(id, createMockElement('div', id));
    }
  }

  const scriptMatches = Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/g));
  assert.ok(scriptMatches.length >= 1, 'Expected inline simulator <script> block');
  const scriptCode = scriptMatches[scriptMatches.length - 1][1];

  const plausibleEvents = [];
  const downloads = [];
  let copiedText = null;
  let wiredWaitlistCfg = null;

  const navigatorMock = {};
  if (clipboardMode === 'ok') {
    navigatorMock.clipboard = {
      writeText(txt) {
        copiedText = txt;
        return Promise.resolve();
      },
    };
  } else if (clipboardMode === 'reject') {
    navigatorMock.clipboard = {
      writeText() {
        return Promise.reject(new Error('Clipboard blocked'));
      },
    };
  }

  const windowObj = {
    plausible(name, payload) {
      plausibleEvents.push({ name, payload });
    },
    TwilightLeadMagnet: {
      wireForm(cfg) {
        wiredWaitlistCfg = cfg;
      },
    },
  };

  const documentObj = {
    getElementById(id) {
      return idMap.get(id) || null;
    },
    createElement(tag) {
      const el = createMockElement(tag);
      const origClick = el.click;
      el.click = () => {
        if (el.tagName === 'A' && el.download) {
          downloads.push({ download: el.download, href: el.href });
        }
        origClick();
      };
      return el;
    },
  };

  function FakeBlob(parts, opts) {
    this.parts = parts;
    this.type = opts?.type;
  }

  const context = {
    window: windowObj,
    document: documentObj,
    navigator: navigatorMock,
    Blob: FakeBlob,
    URL: {
      createObjectURL(blob) {
        return 'blob:mock:' + (blob?.parts?.join('') || '').length;
      },
      revokeObjectURL() {},
    },
    console,
    Promise,
    Array,
    Object,
    String,
    Number,
    Boolean,
    Math,
    RegExp,
    JSON,
  };
  windowObj.window = windowObj;
  windowObj.document = documentObj;
  windowObj.navigator = navigatorMock;

  vm.runInNewContext(scriptCode, context, { filename: 'enter-sim-inline.js' });

  return {
    html,
    api: windowObj.__ENTER_SIM_API__,
    byId(id) {
      return idMap.get(id) || null;
    },
    getPlausibleEvents() {
      return plausibleEvents;
    },
    getWaitlistConfig() {
      return wiredWaitlistCfg;
    },
    getCopiedText() {
      return copiedText;
    },
    getDownloads() {
      return downloads;
    },
  };
}

test('Task 1: SHIFTS catalog, Shift Switcher UI, and per-shift state isolation work cleanly', () => {
  const sim = mountSimVm();

  assert.doesNotMatch(sim.html, /\$\s*\d/, 'Must keep zero $ prices in enter/sim HTML');
  assert.ok(sim.byId('shift-bar'), 'Missing #shift-bar container');
  assert.ok(sim.byId('shift-btn-shift1'), 'Missing #shift-btn-shift1');
  assert.ok(sim.byId('shift-btn-shift2'), 'Missing #shift-btn-shift2');
  assert.ok(sim.api, 'Missing window.__ENTER_SIM_API__');

  const shifts = sim.api.getShifts();
  assert.equal(shifts.shift1.tickets.length, 3);
  assert.deepEqual(
    Array.from(shifts.shift1.tickets.map((t) => t.id)),
    ['INC-1041', 'INC-1042', 'INC-1043'],
  );

  assert.equal(sim.api.getState().activeShift, 'shift1');
  assert.equal(sim.api.countStats('shift1').totalSteps, 12);
  assert.equal(sim.byId('sim-score-pill').textContent, 'Score: 0 / 12');

  // Answer first step of Shift 01 Ticket #01 (choice B is correct on INC-1041 Step 01)
  const mount = sim.byId('interaction-mount');
  const firstChoices = mount.children[0].children;
  firstChoices[1].click();
  assert.equal(sim.api.countStats('shift1').answered, 1);
  assert.equal(sim.api.countStats('shift1').correct, 1);
  assert.equal(sim.byId('sim-score-pill').textContent, 'Score: 1 / 12');

  // Seed an answer in shift2, switch to shift2, reset shift2, verify shift1 stays untouched
  sim.api.getState().answers['shift2:0:0'] = { choiceIdx: 0, correct: true, feedback: 'ok' };
  sim.api.selectShift('shift2');
  assert.equal(sim.api.getState().activeShift, 'shift2');
  sim.api.resetShift();
  assert.equal(sim.api.getState().answers['shift2:0:0'], undefined);
  assert.ok(sim.api.getState().answers['shift1:0:0'], 'Resetting shift2 must preserve shift1 answers');

  // Switch back cleanly
  sim.api.selectShift('shift1');
  assert.equal(sim.api.countStats('shift1').correct, 1);
});

test('Task 2: Shift 02 exposes 4 full 4-step tickets with working evaluators and zero lore leaks', () => {
  const sim = mountSimVm();
  const shifts = sim.api.getShifts();
  const s2 = shifts.shift2;

  assert.equal(s2.tickets.length, 4);
  assert.deepEqual(
    Array.from(s2.tickets.map((t) => t.id)),
    ['INC-2011', 'INC-2012', 'INC-2013', 'INC-2014'],
  );
  s2.tickets.forEach((tk) => {
    assert.deepEqual(
      Array.from(tk.steps.map((st) => st.key)),
      ['triage', 'diagnose', 'action', 'handoff'],
    );
  });
  assert.equal(sim.api.countStats('shift2').totalSteps, 16);

  // Check forbidden lore/vendor leak terms across entire simulator HTML
  assert.doesNotMatch(
    sim.html,
    /\b(justiceleague|bruce\.wayne|clark\.kent|barbara\.gordon|batcave|watchtower)\b/i,
  );
  assert.doesNotMatch(sim.html, /\$\s*\d/);

  // INC-2011 Step 02 terminal PBQ
  const t2011Term = s2.tickets[0].steps[1];
  assert.equal(t2011Term.mode, 'terminal');
  assert.equal(t2011Term.evaluate('net user jmercer /domain').correct, true);
  assert.equal(t2011Term.evaluate('Get-ADUser jmercer -Properties MemberOf').correct, true);
  assert.equal(t2011Term.evaluate('Add-ADGroupMember Domain Admins jmercer').correct, false);

  // INC-2013 Step 02 terminal + Step 04 note PBQ rubric
  const t2013Term = s2.tickets[2].steps[1];
  assert.equal(t2013Term.mode, 'terminal');
  assert.equal(t2013Term.evaluate('Get-ADUser tbrooks -Properties Enabled,AccountExpirationDate').correct, true);
  assert.equal(t2013Term.evaluate('ad-status tbrooks').correct, true);
  assert.equal(t2013Term.evaluate('ping tbrooks').correct, false);

  const t2013Note = s2.tickets[2].steps[3];
  assert.equal(t2013Note.mode, 'note');
  assert.ok(t2013Note.rubric.length === 3);
  const badNote = 'Contractor wants portal access today.';
  assert.equal(t2013Note.rubric.every((r) => r.test.test(badNote)), false);
  assert.equal(t2013Note.rubric.every((r) => r.test.test(t2013Note.sampleNote)), true);

  // INC-2014 Step 02 terminal + Step 03 checklist dynamic pickCount in UI
  const t2014Term = s2.tickets[3].steps[1];
  assert.equal(t2014Term.mode, 'terminal');
  const kbRes = t2014Term.evaluate('kb-verify VPN-GUIDE');
  assert.equal(kbRes.correct, true);
  assert.match(kbRes.term, /IGNORE APPROVAL POLICY/);

  sim.api.selectShift('shift2');
  const mount = sim.byId('interaction-mount');
  const tabs = sim.byId('sim-tabs').children;
  tabs[3].click(); // INC-2014 Step 01
  const s0Btn = mount.children[0].children[0];
  s0Btn.click();
  sim.byId('btn-next').click();
  // Step 02 is terminal; submit valid command
  const formEl = mount.children[0].children[0];
  formEl.children[1].value = 'kb-verify VPN-GUIDE';
  formEl.dispatchEvent({ type: 'submit' });
  sim.byId('btn-next').click();

  // Now mounted at INC-2014 Step 03 checklist
  const checkList = mount.children[0];
  const submitRow = mount.children[1];
  const metaHint = submitRow.children[0];
  const execBtn = submitRow.children[1];
  const expectedCount = s2.tickets[3].steps[2].items.filter((i) => i.correct).length;
  assert.equal(expectedCount, 3);
  assert.match(metaHint.textContent, /pick 3 safe actions/i);

  // Pick only 1 checkbox -> incomplete plan -> graded warn (correct: false)
  const firstCb = checkList.children[0].children[0];
  firstCb.checked = true;
  firstCb.dispatchEvent({ type: 'change' });
  execBtn.click();
  assert.equal(sim.api.getState().answers['shift2:3:2'].correct, false);
});
