import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const source = readFileSync(new URL('../web/admin.js', import.meta.url), 'utf8');
const settle = () => new Promise((resolve) => setImmediate(resolve));

// Small DOM/event fixture for the actual client script. This exercises polling
// and submission races; it is not a browser layout or hardware test.
async function setup(language = 'fa') {
  const elements = new Map();
  const timers = new Map();
  let nextTimer = 0;
  let click;
  let renders = 0;
  let html = '';
  let confirmCalls = 0;
  const calls = [];
  const storage = new Map([['smsrelay-admin-lang', language]]);
  const state = {
    status: { csrfToken: 'test-csrf', brokerConnected: false, canSubmit: true, hasUnknownAttempts: false,
      deviceReachability: null, testDevices: [{ uid: 'esp32-ec94cb6d7380', reachability: 'unknown' }],
      attempts: [], destination: '+989••••000', testDestination: '+989332926862', message: 'تست', job: null },
    statusError: false,
    statusCode: 200,
    submit: async () => ({ status: 202, data: { id: 'test', status: 'broker_accepted' } }),
  };
  function element() {
    return { checked: false, value: '', disabled: false, textContent: '', className: '',
      events: {}, addEventListener(name, handler) { this.events[name] = handler; } };
  }
  const root = element();
  Object.defineProperty(root, 'innerHTML', {
    set(markup) {
      html = String(markup);
      renders++;
      for (const key of [...elements.keys()]) if (key !== '#admin-root') elements.delete(key);
      for (const match of html.matchAll(/id="([^"]+)"/g)) elements.set(`#${match[1]}`, element());
    },
  });
  elements.set('#admin-root', root);
  const toggle = element();
  const document = { documentElement: {},
    querySelector(selector) { return selector === '[data-lang-toggle]' ? toggle : elements.get(selector) || null; },
    addEventListener(name, handler) { if (name === 'click') click = handler; },
  };
  const context = {
    TextEncoder,
    document, localStorage: { getItem: (key) => storage.get(key) || null, setItem: (key, value) => storage.set(key, value) },
    crypto: { randomUUID: () => `00000000-0000-4000-8000-${String(calls.length + 1).padStart(12, '0')}` },
    window: { confirm() { confirmCalls++; return true; } }, AbortSignal: { timeout() { return undefined; } },
    setTimeout(fn) { const id = ++nextTimer; timers.set(id, fn); return id; },
    clearTimeout(id) { timers.delete(id); },
    async fetch(path, options) {
      calls.push({ path, options });
      let result;
      if (path === '/api/admin/status') {
        if (state.statusError) throw new Error('offline');
        result = { status: state.statusCode, data: structuredClone(state.status) };
      } else if (path === '/api/admin/test') {
        result = await state.submit(options);
        if (result.status === 202 && options?.body) {
          const submitted = JSON.parse(options.body);
          const attempt = { id: result.data.id, requestId: submitted.requestId, deviceUid: submitted.deviceUid,
            status: result.data.status, message: submitted.message, createdAt: new Date().toISOString() };
          state.status.attempts.push(attempt);
          state.status.job = { id: attempt.id, requestId: attempt.requestId, status: attempt.status };
          state.status.canSubmit = !['waiting_device', 'queued', 'broker_accepted'].includes(attempt.status);
          state.status.hasUnknownAttempts = state.status.attempts.some((item) => item.status === 'outcome_unknown');
        }
      } else if (path === '/api/admin/cancel') {
        state.status.job.status = 'cancelled';
        state.status.canSubmit = true;
        result = { status: 200, data: { status: 'cancelled' } };
      }
      else result = { status: 200, data: {} };
      return { status: result.status, ok: result.status >= 200 && result.status < 300,
        json: async () => result.data };
    },
  };
  runInNewContext(source, context);
  await settle();
  return {
    state, elements, calls, document, timers,
    get renders() { return renders; },
    get html() { return html; },
    get confirmCalls() { return confirmCalls; },
    async poll() {
      const entry = timers.entries().next().value;
      assert.ok(entry, 'a status poll must be scheduled even without an active SMS');
      timers.delete(entry[0]);
      entry[1]();
      await settle();
    },
    confirm() {
      const selector = elements.get('#admin-device-select');
      if (selector && !selector.value && state.status.testDevices?.length) {
        selector.value = state.status.testDevices[0].uid;
        selector.events.change({ currentTarget: selector });
      }
      elements.get('#admin-send-confirm').checked = true;
      elements.get('#admin-message').value = state.status.message;
      elements.get('#admin-recipient').value = state.status.testDestination;
      elements.get('#admin-send-confirm').events.change();
    },
    async toggleLanguage() { click({ target: { closest: () => toggle } }); await settle(); },
  };
}

test('admin polls idle broker changes without discarding its single checkbox; Persian and English direction is applied', async () => {
  const ui = await setup();
  assert.equal(ui.document.documentElement.dir, 'rtl');
  const button = ui.elements.get('#admin-send-test');
  ui.confirm();
  assert.equal(button.disabled, false, 'broker outage must still allow durable queueing');
  ui.state.status.brokerConnected = true;
  await ui.poll();
  assert.equal(button.disabled, false);
  assert.equal(ui.renders, 1);
  assert.equal(ui.elements.get('#admin-send-confirm').checked, true);
  assert.equal((ui.html.match(/id="admin-send-confirm" type="checkbox"/g) || []).length, 1);
  ui.state.status.brokerConnected = false;
  await ui.poll();
  assert.equal(button.disabled, false);
  await ui.toggleLanguage();
  assert.equal(ui.document.documentElement.lang, 'en');
  assert.equal(ui.document.documentElement.dir, 'ltr');
  assert.equal(ui.elements.get('#admin-message').value, 'تست');
});

test('status transport failure disables sending until a fresh successful check', async () => {
  const ui = await setup('en');
  ui.state.status.brokerConnected = true;
  await ui.poll();
  ui.confirm();
  const button = ui.elements.get('#admin-send-test');
  assert.equal(button.disabled, false);
  ui.state.statusError = true;
  await ui.poll();
  assert.equal(button.disabled, true);
  ui.state.statusError = false;
  await ui.poll();
  assert.equal(button.disabled, false);
  ui.state.statusCode = 401;
  await ui.poll();
  assert.equal(ui.elements.has('#admin-login-form'), true);
  assert.equal(ui.timers.size, 0);
});

test('polling keeps uncertain submissions locked and never repeats their POST', async () => {
  const ui = await setup('en');
  ui.state.status.brokerConnected = true;
  await ui.poll();
  ui.confirm();
  let rejectSubmit;
  ui.state.submit = () => new Promise((_, reject) => { rejectSubmit = reject; });
  const button = ui.elements.get('#admin-send-test');
  const pending = button.events.click();
  await settle();
  await ui.poll();
  assert.equal(button.disabled, true);
  rejectSubmit(new Error('response lost'));
  await pending;
  await ui.poll();
  assert.equal(button.disabled, true);
  await button.events.click();
  assert.equal(ui.calls.filter(({ path }) => path === '/api/admin/test').length, 1);
});

test('unknown outcome requires explicit acknowledgement before a distinct command', async () => {
  const ui = await setup('en');
  ui.state.status.brokerConnected = true;
  await ui.poll();
  ui.confirm();
  ui.state.status.hasUnknownAttempts = true;
  ui.state.status.attempts = [{ id: 'old', requestId: 'old-request', status: 'outcome_unknown',
    message: 'older test', createdAt: new Date().toISOString() }];
  await ui.poll();
  assert.equal(ui.elements.get('#admin-send-confirm').checked, false,
    'a newly discovered unknown result must require checking the updated warning');
  ui.confirm();
  const button = ui.elements.get('#admin-send-test');
  assert.equal(button.disabled, false);
  assert.equal((ui.html.match(/id="admin-send-confirm" type="checkbox"/g) || []).length, 1);
  let submitted;
  ui.state.submit = async (options) => {
    submitted = JSON.parse(options.body);
    return { status: 202, data: { id: 'new-attempt', status: 'broker_accepted' } };
  };
  await button.events.click();
  assert.equal(submitted.acknowledgeUnknown, true);
  assert.equal(submitted.confirm, true);
  assert.equal(Object.hasOwn(submitted, 'phrase'), false);
  assert.equal(ui.confirmCalls, 0);
  assert.notEqual(submitted.requestId, 'old-request');
  assert.equal(ui.calls.filter(({ path }) => path === '/api/admin/test').length, 1);
});

test('offline queue renders in Persian and English and exposes cancellation only before dispatch', async () => {
  const ui = await setup();
  ui.state.status.job = { id: 'queued-request', status: 'waiting_device', queueExpiresAt: new Date(Date.now() + 60_000).toISOString() };
  ui.state.status.canSubmit = false;
  await ui.poll();
  assert.match(ui.elements.get('#admin-job-status').textContent, /در صف/);
  assert.equal(ui.elements.get('#admin-cancel').hidden, false);
  assert.equal(ui.elements.get('#admin-queue-expiry').hidden, false);
  await ui.toggleLanguage();
  assert.match(ui.elements.get('#admin-job-status').textContent, /Queued/);
  await ui.elements.get('#admin-cancel').events.click();
  assert.equal(ui.calls.filter((call) => call.path === '/api/admin/cancel').length, 1);
  assert.equal(ui.elements.get('#admin-cancel').hidden, true);
  assert.match(ui.elements.get('#admin-job-status').textContent, /cancelled/);
  assert.equal(ui.calls.filter((call) => call.path === '/api/admin/test').length, 0);
  ui.state.status.job.status = 'outcome_unknown';
  await ui.poll();
  await ui.elements.get('#admin-cancel').events.click();
  assert.equal(ui.calls.filter((call) => call.path === '/api/admin/cancel').length, 1);
});

test('modem diagnostics use allowlisted Persian and English explanations and never imply delivery', async () => {
  const ui = await setup();
  ui.state.status.job = { id: 'unknown', status: 'outcome_unknown', resultErrorCode: 'MODEM_TIMEOUT_NO_CMGS' };
  await ui.poll();
  assert.equal(ui.elements.get('#admin-modem-detail').hidden, false);
  assert.match(ui.elements.get('#admin-modem-detail').textContent, /نتیجه نامشخص/);
  await ui.toggleLanguage();
  assert.match(ui.elements.get('#admin-modem-detail').textContent, /outcome is unknown/);
  ui.state.status.job.resultErrorCode = '<script>private modem text</script>';
  await ui.poll();
  assert.equal(ui.elements.get('#admin-modem-detail').hidden, true);
  assert.equal(ui.elements.get('#admin-modem-detail').textContent, '');
});

test('factory test selector targets the selected allowlisted device and explains an empty list', async () => {
  const ui = await setup();
  ui.state.status.brokerConnected = true;
  ui.state.status.testDevices = [
    { uid: 'esp32-ec94cb6d7380', reachability: 'offline' },
    { uid: 'esp32-0123456789ab', reachability: 'online' },
  ];
  await ui.poll();
  const selector = ui.elements.get('#admin-device-select');
  assert.equal(ui.elements.get('#admin-device-status-card').hidden, true);
  assert.equal(ui.elements.get('#admin-send-test').disabled, true);
  selector.value = 'esp32-0123456789ab';
  selector.events.change({ currentTarget: selector });
  assert.equal(ui.elements.get('#admin-device-status-card').hidden, false);
  ui.confirm();
  let submitted;
  ui.state.submit = async (options) => {
    submitted = JSON.parse(options.body);
    return { status: 202, data: { id: 'targeted', status: 'broker_accepted' } };
  };
  await ui.elements.get('#admin-send-test').events.click();
  assert.equal(submitted.deviceUid, 'esp32-0123456789ab');

  ui.state.status.canSubmit = true;
  ui.state.status.testDevices = [];
  await ui.poll();
  assert.equal(ui.elements.get('#admin-no-test-devices').hidden, false);
  assert.equal(ui.elements.get('#admin-send-test').disabled, true);
});

test('workspace navigation preserves drafts and history filters survive polling', async () => {
  const ui = await setup();
  const text = ui.elements.get('#admin-message');
  text.value = 'draft';
  ui.elements.get('#admin-nav-history').events.click();
  assert.equal(ui.elements.get('#admin-panel-send').hidden, true);
  assert.equal(ui.elements.get('#admin-panel-history').hidden, false);
  ui.state.status.attempts = [
    { id: 'one', message: 'find me', status: 'outcome_unknown', deviceUid: 'esp32-0123456789ab' },
    { id: 'two', message: 'another message', status: 'modem_accepted', deviceUid: 'esp32-0123456789ab' },
  ];
  ui.elements.get('#admin-history-search').events.input({ target: { value: 'find' } });
  ui.elements.get('#admin-history-filter').events.change({ target: { value: 'outcome_unknown' } });
  await ui.poll();
  const history = ui.elements.get('#admin-attempt-history').innerHTML;
  assert.match(history, /find me/);
  assert.doesNotMatch(history, /another message/);
  ui.elements.get('#admin-nav-send').events.click();
  assert.equal(text.value, 'draft');
  assert.equal(ui.elements.get('#admin-panel-send').hidden, false);
  assert.equal(ui.calls.filter(({ path }) => path === '/api/admin/test').length, 0);
});

test('editing the message clears confirmation and rejects oversized Persian text before submission', async () => {
  const ui = await setup();
  ui.confirm();
  assert.equal(ui.elements.get('#admin-send-test').disabled, false);
  const field = ui.elements.get('#admin-message');
  field.value = 'س'.repeat(257);
  field.events.input();
  assert.equal(ui.elements.get('#admin-send-confirm').checked, false);
  assert.equal(ui.elements.get('#admin-message-error').hidden, false);
  assert.equal(ui.elements.get('#admin-send-test').disabled, true);
  assert.equal(ui.calls.filter(({ path }) => path === '/api/admin/test').length, 0);
});

test('an unsaved site device choice survives polling', async () => {
  const ui = await setup();
  const selector = ui.elements.get('#admin-site-device-select');
  selector.value = '';
  selector.events.change({ target: { value: '' } });
  ui.state.status.siteDeviceUid = 'esp32-ec94cb6d7380';
  await ui.poll();
  assert.equal(selector.value, '');
  assert.equal(ui.elements.get('#admin-saved-site-device').textContent, 'esp32-ec94cb6d7380');
});
