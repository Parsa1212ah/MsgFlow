const fa = {
  title: 'پنل SMSRelay', login: 'ورود به پنل', register: 'ساخت حساب', email: 'ایمیل', password: 'رمز عبور', production: 'نسخهٔ عملیاتی', productionText: 'به API حساب مشتری SMSRelay متصل است.',
  name: 'نام و نام خانوادگی', submit: 'ادامه', local: 'نسخهٔ محلی', localText: 'این نسخه به backend production وصل نیست؛ در حالت توسعه‌ای، داده‌ها در سرور محلی یا مرورگر ذخیره می‌شوند.',
  dashboard: 'داشبورد', devices: 'دستگاه‌ها', claim: 'ثبت دستگاه', send: 'ارسال پیامک', history: 'تاریخچه', api: 'API و کلیدها', settings: 'تنظیمات', logout: 'خروج',
  connected: 'متصل', waiting: 'در انتظار اتصال', setup: 'نیازمند راه‌اندازی', pending: 'در انتظار claim', to: 'شمارهٔ مقصد', message: 'متن پیامک',
  save: 'ذخیره', cancel: 'لغو', empty: 'هنوز داده‌ای ثبت نشده است.', edit: 'ویرایش', localOnly: 'فقط نمایشی در مرورگر',
  claimTitle: 'دستگاه خود را ثبت کنید', claimText: 'در نسخهٔ production، کد یک‌بارمصرف از روی دستگاه یا QR خوانده می‌شود. این فرم فقط وضعیت محلی را نشان می‌دهد.', claimCode: 'کد یک‌بارمصرف', claimButton: 'ثبت محلی دستگاه',
  sendTitle: 'ارسال پیامک', sendText: 'این فرم هنوز به صف production وصل نیست. ارسال واقعی فقط از پنل امن مدیر و با دستگاه تست مجاز انجام می‌شود.', sendNow: 'ثبت در تاریخچهٔ محلی',
  localSaved: 'در تاریخچهٔ محلی ذخیره شد؛ هیچ پیامک واقعی ارسال نشد.', adminRequired: 'ارسال واقعی آزمایشی از پنل امن مدیر انجام می‌شود.', openAdmin: 'ورود به پنل ارسال واقعی',
  recipientRequired: 'شماره مقصد را وارد کنید.', messageRequired: 'متن پیام را وارد کنید.', claimValid: 'کد باید حداقل ۶ حرف یا رقم باشد.', claimSaved: 'دستگاه به‌صورت محلی ثبت شد؛ تأیید cloud هنوز انجام نشده است.',
  apiTitle: 'کلیدهای API', apiText: 'کلید فقط یک‌بار نمایش داده می‌شود؛ آن را امن نگه دارید.', generate: 'ساخت کلید API', copy: 'کپی', copied: 'کپی شد',
  account: 'حساب کاربری', accountText: 'در حالت backend محلی، اطلاعات در فایل توسعه‌ای محلی نگهداری می‌شود؛ در حالت static فقط localStorage استفاده می‌شود.', deviceCount: 'دستگاه فعال', sentCount: 'پیامک ثبت‌شده', noDevice: 'هنوز دستگاهی ثبت نشده', quickStart: 'شروع سریع', authError: 'عملیات انجام نشد؛ اطلاعات را بررسی کنید.',
  stepPower: 'دستگاه را روشن کنید', stepWifi: 'Wi-Fi و claim را تکمیل کنید', stepSend: 'یک پیامک را در پنل بسازید', status: 'وضعیت', lastSeen: 'آخرین مشاهده', never: 'هنوز مشاهده نشده',
  type: 'نوع', date: 'تاریخ', recipient: 'مقصد', statusLocal: 'محلی',
};
const en = {
  title: 'SMSRelay dashboard', login: 'Sign in', register: 'Create account', email: 'Email', password: 'Password', name: 'Full name', submit: 'Continue', local: 'Local development', localText: 'Production API is unavailable; this is a local preview only.', production: 'Production', productionText: 'Connected to the SMSRelay customer API.',
  dashboard: 'Dashboard', devices: 'Devices', claim: 'Register device', send: 'Send SMS', history: 'History', api: 'API and keys', settings: 'Settings', logout: 'Sign out',
  connected: 'Connected', waiting: 'Waiting for connection', setup: 'Needs setup', pending: 'Claim pending', to: 'Recipient', message: 'Message', save: 'Save', cancel: 'Cancel', empty: 'No data yet.', edit: 'Edit', localOnly: 'Browser preview only',
  claimTitle: 'Register your device', claimText: 'In production, a one-time code comes from the device or QR. This form only demonstrates the local state.', claimCode: 'One-time code', claimButton: 'Register locally',
  sendTitle: 'Send an SMS', sendText: 'This form is not connected to the production queue. Real sending is restricted to the secure admin panel and an approved test device.', sendNow: 'Save to local history',
  localSaved: 'Saved to local history; no real SMS was sent.', adminRequired: 'Real diagnostic sending is available from the secure admin panel.', openAdmin: 'Open real SMS test panel', recipientRequired: 'Enter a recipient.', messageRequired: 'Enter a message.', claimValid: 'Use at least 6 letters or digits.', claimSaved: 'Device registered locally; cloud ownership is not confirmed.',
  apiTitle: 'API keys', apiText: 'The key is shown once. Store it securely.', generate: 'Create API key', copy: 'Copy', copied: 'Copied',
  account: 'Account', accountText: 'With the local backend, values are stored in the ignored development state file; static mode uses browser localStorage.', deviceCount: 'Active devices', sentCount: 'Saved messages', noDevice: 'No device registered yet', quickStart: 'Quick start', authError: 'The operation failed; check the entered information.', stepPower: 'Power on the device', stepWifi: 'Complete Wi-Fi and claim', stepSend: 'Create a message in the dashboard', status: 'Status', lastSeen: 'Last seen', never: 'Not seen yet', type: 'Type', date: 'Date', recipient: 'Recipient', statusLocal: 'Local',
};

let lang = localStorage.getItem('smsrelay-lang') || 'fa';
const t = (key) => (lang === 'fa' ? fa : en)[key] || key;
const storeKey = 'smsrelay-local-preview-v2';
let backendMode = 'local';

function readState() {
  try {
    const state = JSON.parse(localStorage.getItem(storeKey) || '{}');
    return { user: state.user || null, device: state.device || null, history: Array.isArray(state.history) ? state.history : [], apiKey: state.apiKey || '' };
  } catch { return { user: null, device: null, history: [], apiKey: '' }; }
}
function saveState(state) { localStorage.setItem(storeKey, JSON.stringify(state)); }
async function localApi(path, options = {}) {
  try {
    const response = await fetch(path, { credentials: 'same-origin', ...options, headers: { 'content-type': 'application/json', ...(options.headers || {}) } });
    let data = {};
    try { data = await response.json(); } catch { /* static preview returns an HTML 404 */ }
    return { available: response.status !== 404, ok: response.ok, status: response.status, data };
  } catch { return { available: false, ok: false, status: 0, data: {} }; }
}
function apiUnavailable(result) { return !result || result.status === 0 || result.status === 404 || result.status === 502; }
async function customerApi(productionPath, localPath, options = {}) {
  const production = await localApi(productionPath, options);
  if (!apiUnavailable(production)) { backendMode = 'production'; return { ...production, mode: 'production' }; }
  const local = await localApi(localPath, options);
  if (local.available) backendMode = 'local';
  return { ...local, mode: 'local' };
}
function modeLabel() { return backendMode === 'production' ? t('production') : t('local'); }
function modeText() { return backendMode === 'production' ? t('productionText') : t('localText'); }
async function syncRemoteState() {
  const me = await customerApi('/api/v1/auth/me', '/api/local/me');
  if (!me.available || !me.ok) return false;
  const state = readState(); state.user = me.data.user || state.user;
  const [devices, messages] = await Promise.all([customerApi('/api/v1/devices', '/api/local/devices'), customerApi('/api/v1/messages', '/api/local/messages')]);
  if (devices.ok) state.device = devices.data.devices?.[0] || null;
  if (messages.ok) state.history = (messages.data.messages || []).map((item) => ({ at: item.created_at || item.createdAt, to: item.recipient_e164 || item.to, text: item.body || item.text, status: item.status }));
  saveState(state); return true;
}
function escapeHtml(value) { return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]); }
function applyPublicLanguage() {
  document.querySelectorAll('[data-fa][data-en]').forEach((element) => { element.textContent = element.dataset[lang]; });
}
function setLang() {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'fa' ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-lang-toggle]').forEach((button) => { button.textContent = lang === 'fa' ? 'EN' : 'FA'; });
  applyPublicLanguage();
}

document.addEventListener('click', (event) => {
  if (event.target.closest('[data-lang-toggle]')) {
    lang = lang === 'fa' ? 'en' : 'fa';
    localStorage.setItem('smsrelay-lang', lang);
    app();
  }
  const logout = event.target.closest('.logout');
  if (logout) {
    event.preventDefault();
    void customerApi('/api/v1/auth/logout', '/api/local/logout', { method: 'POST', body: '{}' }).finally(() => {
      const state = readState(); state.user = null; state.device = null; state.history = []; state.apiKey = ''; saveState(state); location.hash = 'login';
    });
  }
});

function renderAuth(root, route) {
  const passwordMin = route === 'register' ? 12 : 1;
  root.innerHTML = `<section class="auth"><div class="auth-card"><a class="brand" href="index.html"><span class="brand-mark">↗</span><span>SMSRelay</span></a><span class="local-badge">${modeLabel()}</span><h1>${t(route)}</h1><p class="muted-text">${modeText()}</p><form id="auth-form">${route === 'register' ? `<label>${t('name')}<input required name="name" autocomplete="name"></label>` : ''}<label>${t('email')}<input required type="email" name="email" autocomplete="email"></label><label>${t('password')}<input required type="password" name="password" minlength="${passwordMin}" autocomplete="current-password"></label><button class="btn" type="submit">${t('submit')}</button><p class="muted-text" id="auth-result" role="status" aria-live="polite"></p></form><p class="switch">${route === 'login' ? `${t('register')}؟ <a href="#register">${t('register')}</a>` : `${t('login')}؟ <a href="#login">${t('login')}</a>`}</p></div></section>`;
  document.querySelector('#auth-form').onsubmit = async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const result = document.querySelector('#auth-result');
    const endpoint = route === 'register' ? ['register', 'register'] : ['login', 'login'];
    const remote = await customerApi(`/api/v1/auth/${endpoint[0]}`, `/api/local/${endpoint[1]}`, { method: 'POST', body: JSON.stringify({ name: form.get('name'), email: form.get('email'), password: form.get('password') }) });
    if (remote.available && !remote.ok) { result.textContent = t('authError'); return; }
    const state = readState();
    state.user = remote.ok ? remote.data.user : { name: form.get('name') || String(form.get('email')).split('@')[0], email: form.get('email') };
    saveState(state);
    location.hash = 'dashboard';
  };
}

function renderOverview(state) {
  const count = state.device ? 1 : 0;
  return `<div class="stat-grid"><div class="stat"><span>${t('devices')}</span><b>${count}</b><small>${t('deviceCount')}</small></div><div class="stat"><span>${t('send')}</span><b>${state.history.length}</b><small>${t('sentCount')}</small></div><div class="stat"><span>${t('status')}</span><b>${state.device ? '◌' : '—'}</b><small>${state.device ? t('waiting') : t('noDevice')}</small></div></div><div class="panel"><div class="panel-title"><h2>${t('quickStart')}</h2><a class="btn btn-small" href="#devices">${t('claim')}</a></div><div class="checklist"><p>① ${t('stepPower')}</p><p>② ${t('stepWifi')}</p><p>③ ${t('stepSend')}</p></div></div>`;
}

function renderDevices(state) {
  if (!state.device) return `<div class="panel"><h2>${t('claimTitle')}</h2><p class="muted-text">${t('claimText')}</p><form id="claim-form" class="send-form"><label>Device ID<input name="deviceUid" minlength="8" maxlength="128" autocomplete="off" required></label><label>${t('claimCode')}<input name="claimCode" minlength="6" maxlength="64" autocomplete="one-time-code" required></label><button class="btn" type="submit">${t('claimButton')}</button><p class="muted-text" id="claim-result" role="status" aria-live="polite"></p></form></div>`;
  return `<div class="panel"><div class="panel-title"><h2>${t('devices')}</h2><span class="status amber">${escapeHtml(state.device.status || t('pending'))}</span></div><div class="device-row"><span class="device-icon">⌁</span><div><b>${escapeHtml(state.device.name)}</b><small>ESP32 · SIM800C · ${escapeHtml(state.device.device_uid || state.device.code || state.device.id || '')}</small></div><span class="status amber">${escapeHtml(state.device.status || t('waiting'))}</span></div><p class="muted-text">${backendMode === 'production' ? t('productionText') : t('claimSaved')}</p></div>`;
}

function renderSend(state) {
  return `<div class="panel"><div class="local-banner"><b>${modeLabel()}</b><span>${backendMode === 'production' ? t('productionText') : t('sendText')}</span></div><div class="panel-title"><h2>${t('sendTitle')}</h2><a class="btn btn-small btn-ghost" href="/admin">${t('openAdmin')}</a></div><form id="local-send-form" class="send-form"><label>${t('to')}<input id="local-recipient" inputmode="tel" placeholder="+989..." required></label><label>${t('message')}<textarea id="local-message" rows="5" maxlength="512" required></textarea></label><button class="btn" type="submit">${backendMode === 'production' ? t('sendNow') : t('sendNow')}</button><p class="muted-text" id="local-send-result" role="status" aria-live="polite"></p></form></div>`;
}

function renderHistory(state) {
  if (!state.history.length) return `<div class="panel"><h2>${t('history')}</h2><div class="empty">${t('empty')}</div></div>`;
  const rows = state.history.slice().reverse().map((entry) => `<tr><td>${escapeHtml(new Date(entry.at).toLocaleString(lang === 'fa' ? 'fa-IR' : 'en-US'))}</td><td dir="ltr">${escapeHtml(entry.to)}</td><td>${escapeHtml(entry.text)}</td><td><span class="status amber">${t('statusLocal')}</span></td></tr>`).join('');
  return `<div class="panel"><div class="panel-title"><h2>${t('history')}</h2><span class="muted-text">${t('localOnly')}</span></div><div class="table-wrap"><table><thead><tr><th>${t('date')}</th><th>${t('recipient')}</th><th>${t('message')}</th><th>${t('status')}</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
}

function createPreviewKey() { const bytes = crypto.getRandomValues(new Uint8Array(12)); return `local_${Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')}`; }
function renderApi(state) {
  const key = state.apiKey || '—';
  return `<div class="panel"><h2>${t('apiTitle')}</h2><p class="muted-text">${t('apiText')}</p><div class="api-key"><code id="local-api-key">${escapeHtml(key)}</code><button class="btn btn-small btn-ghost" data-generate-key>${t('generate')}</button>${key !== '—' ? `<button class="btn btn-small btn-ghost" data-copy-key>${t('copy')}</button>` : ''}</div><p class="muted-text" id="api-result" role="status" aria-live="polite"></p></div>`;
}

function renderSettings(state) {
  return `<div class="panel"><h2>${t('account')}</h2><p class="muted-text">${t('accountText')}</p><form id="settings-form" class="send-form"><label>${t('name')}<input name="name" value="${escapeHtml(state.user?.name || '')}" required></label><label>${t('email')}<input name="email" type="email" value="${escapeHtml(state.user?.email || '')}" required></label><button class="btn" type="submit">${t('save')}</button><p class="muted-text" id="settings-result" role="status" aria-live="polite"></p></form></div>`;
}

function renderView(route, state) {
  if (route === 'devices') return renderDevices(state);
  if (route === 'send') return renderSend(state);
  if (route === 'history') return renderHistory(state);
  if (route === 'api') return renderApi(state);
  if (route === 'settings') return renderSettings(state);
  return renderOverview(state);
}

function renderDashboard(root, route) {
  const state = readState();
  const userName = state.user?.name || (lang === 'fa' ? 'کاربر محلی' : 'Local user');
  const items = [['dashboard', '⌂'], ['devices', '◈'], ['send', '✦'], ['history', '◷'], ['api', '⌘'], ['settings', '⚙']];
  const nav = items.map(([name, icon]) => `<a class="${route === name ? 'active' : ''}" href="#${name}">${icon} ${t(name)}</a>`).join('');
  root.innerHTML = `<div class="dashboard"><aside><a class="brand" href="index.html"><span class="brand-mark">↗</span><span>SMSRelay</span></a><nav>${nav}</nav><a class="logout" href="#login">↪ ${t('logout')}</a></aside><section class="dash-main"><div class="local-banner"><b>${modeLabel()}</b><span>${modeText()}</span></div><header class="dash-header"><div><p class="eyebrow">SMSRelay</p><h1>${t(route)}</h1></div><div class="avatar" title="${escapeHtml(userName)}">${escapeHtml(userName.slice(0, 1).toUpperCase())}</div></header>${renderView(route, state)}</section></div>`;
  bindDashboardActions(route);
}

function bindDashboardActions(route) {
  const state = readState();
  const claimForm = document.querySelector('#claim-form');
  if (claimForm) claimForm.onsubmit = async (event) => {
    event.preventDefault();
    const values = new FormData(claimForm);
    const code = String(values.get('claimCode') || '').trim();
    const deviceUid = String(values.get('deviceUid') || '').trim();
    const result = document.querySelector('#claim-result');
    if (code.length < 6) { result.textContent = t('claimValid'); return; }
    const remote = await customerApi('/api/v1/devices/claim', '/api/local/devices/claim', { method: 'POST', body: JSON.stringify({ device_uid: deviceUid, claim_code: code, code, name: 'SMSRelay prototype' }) });
    if (remote.available && !remote.ok) { result.textContent = t('claimValid'); return; }
    state.device = remote.ok ? remote.data.device : { name: 'SMSRelay prototype', code: code.slice(0, 16), device_uid: deviceUid, claimedAt: new Date().toISOString() };
    saveState(state); result.textContent = t('claimSaved');
    setTimeout(() => app(), 500);
  };
  const sendForm = document.querySelector('#local-send-form');
  if (sendForm) sendForm.onsubmit = async (event) => {
    event.preventDefault();
    const to = document.querySelector('#local-recipient').value.trim();
    const text = document.querySelector('#local-message').value.trim();
    const result = document.querySelector('#local-send-result');
    if (!to) { result.textContent = t('recipientRequired'); return; }
    if (!text) { result.textContent = t('messageRequired'); return; }
    const idempotencyKey = `web-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const remote = await customerApi('/api/v1/messages', '/api/local/messages', { method: 'POST', body: JSON.stringify({ to, text, device_id: state.device?.id, idempotency_key: idempotencyKey }) });
    if (remote.available && !remote.ok) { result.textContent = t('authError'); return; }
    state.history.push({ at: new Date().toISOString(), to, text, status: remote.data.message?.status || 'queued' });
    saveState(state); result.textContent = t('localSaved'); sendForm.reset();
  };
  const settingsForm = document.querySelector('#settings-form');
  if (settingsForm) settingsForm.onsubmit = async (event) => {
    event.preventDefault(); const values = new FormData(settingsForm); const remote = await customerApi('/api/v1/profile', '/api/local/profile', { method: 'PUT', body: JSON.stringify({ name: values.get('name'), email: values.get('email') }) });
    if (remote.available && !remote.ok) { document.querySelector('#settings-result').textContent = t('authError'); return; }
    state.user = remote.ok ? remote.data.user : { name: values.get('name'), email: values.get('email') }; saveState(state);
    document.querySelector('#settings-result').textContent = t('localSaved');
  };
  const generate = document.querySelector('[data-generate-key]');
  if (generate) generate.onclick = async () => { const remote = await customerApi('/api/v1/api-keys', '/api/local/api-keys', { method: 'POST', body: JSON.stringify({ name: 'Web dashboard key' }) }); state.apiKey = remote.ok ? remote.data.key : createPreviewKey(); saveState(state); app(); };
  const copy = document.querySelector('[data-copy-key]');
  if (copy) copy.onclick = async () => { await navigator.clipboard?.writeText(state.apiKey); document.querySelector('#api-result').textContent = t('copied'); };
  if (route === 'login' || route === 'register') return;
}

function app() {
  const root = document.querySelector('#app-root');
  if (root) {
    const route = location.hash.slice(1) || 'login';
    if (['login', 'register'].includes(route)) renderAuth(root, route);
    else renderDashboard(root, route);
    if (!['login', 'register'].includes(route)) syncRemoteState().then((synced) => { if (synced && root.isConnected) { renderDashboard(root, route); setLang(); } });
  }
  setLang();
}

async function detectBackend() {
  const health = await localApi('/api/v1/health');
  const nextMode = health.ok ? 'production' : 'local';
  if (nextMode !== backendMode) { backendMode = nextMode; app(); }
}

window.addEventListener('hashchange', app);
app();
void detectBackend();
