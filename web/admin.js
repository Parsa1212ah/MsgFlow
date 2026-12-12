const translations = {
  fa: {
    title: 'پنل مدیریت و تست SMSRelay', login: 'ورود مدیر', username: 'نام کاربری', password: 'رمز عبور',
    signIn: 'ورود امن', loginFailed: 'ورود ناموفق بود. اطلاعات را بررسی کنید.',
    unavailable: 'سرویس پنل در دسترس نیست. کمی بعد دوباره تلاش کنید.',
    logout: 'خروج', testTitle: 'تست واقعی پیامک',
    adminOnly: 'این بخش فقط برای مدیر فنی است و پیامک واقعی از سیم‌کارت دستگاه ارسال می‌کند.',
    broker: 'اتصال MQTT/TLS', connected: 'متصل', disconnected: 'قطع',
    device: 'وضعیت دستگاه', unknown: 'نامشخص؛ حضور دستگاه در این صفحه پایش نمی‌شود.',
    recipient: 'مقصد ثابت تست', message: 'متن پیامک',
    readiness: 'پیش از ارسال، ESP32 باید با firmware آزمایشی MQTT روشن و به broker متصل باشد. SAFE_BOOT فرمان SMS را اجرا نمی‌کند.',
    oneShot: 'این نصب فقط یک تلاش را می‌پذیرد. اگر نتیجه نامشخص شد، دوباره ارسال نکنید.',
    receipt: 'پذیرش مودم به‌معنی رسیدن SMS نیست؛ دریافت روی گوشی را جداگانه بررسی کنید.',
    deviceCheck: 'با گزارش دستگاه تأیید کردم firmware پنل تست فعال است و MQTT subscription برقرار شده است.',
    confirmCheck: 'مقصد و متن بالا را بررسی کردم و ارسال یک پیامک واقعی را می‌پذیرم.',
    phraseLabel: 'برای تأیید عبارت SEND TEST را وارد کنید',
    send: 'ارسال یک تست واقعی', disabled: 'برای ارسال، MQTT باید متصل باشد و تست قبلی مصرف نشده باشد.',
    queued: 'در صف ارسال به broker…', broker_accepted: 'Broker فرمان را پذیرفت؛ منتظر پاسخ دستگاه هستیم.',
    modem_accepted: 'مودم پیامک را پذیرفت. رسیدن آن به گوشی هنوز تأیید نشده است.',
    modem_rejected: 'مودم پیامک را نپذیرفت. برای جلوگیری از ارسال ناخواسته، خودکار دوباره تلاش نشد.',
    outcome_unknown: 'نتیجه نامشخص است. برای جلوگیری از پیامک تکراری، دوباره ارسال نکنید.',
    not_submitted: 'مودم پیامک را ارسال نکرد.', duplicate_refused: 'دستگاه فرمان تکراری را رد کرد و دوباره ارسال نکرد.',
    device_error: 'دستگاه خطا گزارش کرد؛ ارسال خودکار تکرار نمی‌شود.',
    consumed: 'تلاش یک‌باره مصرف شده است.', ready: 'آمادهٔ بررسی؛ آنلاین بودن خود دستگاه جداگانه تأیید شود.',
    sendFailed: 'ثبت تست ممکن نشد. اگر وضعیت نامشخص است، درخواست را تکرار نکنید.',
    sessionExpired: 'نشست پایان یافت؛ دوباره وارد شوید.',
  },
  en: {
    title: 'SMSRelay Admin and Test', login: 'Admin sign in', username: 'Username', password: 'Password',
    signIn: 'Sign in securely', loginFailed: 'Sign-in failed. Check your credentials.',
    unavailable: 'The panel service is unavailable. Try again shortly.',
    logout: 'Sign out', testTitle: 'Real SMS test',
    adminOnly: 'This area is for the technical administrator. It sends a real SMS through the device SIM.',
    broker: 'MQTT/TLS connection', connected: 'Connected', disconnected: 'Disconnected',
    device: 'Device status', unknown: 'Unknown; device presence is not monitored on this page.',
    recipient: 'Fixed test recipient', message: 'SMS message',
    readiness: 'Before sending, the ESP32 must be powered on with the MQTT test firmware and connected to the broker. SAFE_BOOT does not execute SMS commands.',
    oneShot: 'This installation accepts one attempt only. If the result is unknown, do not send again.',
    receipt: 'Modem acceptance does not prove delivery; verify receipt on the phone separately.',
    deviceCheck: 'I verified from the device log that panel-test firmware is active and the MQTT subscription is acknowledged.',
    confirmCheck: 'I reviewed the recipient and message and accept sending one real SMS.',
    phraseLabel: 'Type SEND TEST to confirm',
    send: 'Send one real test', disabled: 'MQTT must be connected and the one-shot test unused.',
    queued: 'Submitting to broker…', broker_accepted: 'Broker accepted the command; waiting for the device.',
    modem_accepted: 'The modem accepted the SMS. Phone delivery is not verified.',
    modem_rejected: 'The modem rejected the SMS. No automatic retry was made.',
    outcome_unknown: 'The result is unknown. Do not retry to avoid a duplicate SMS.',
    not_submitted: 'The modem did not submit the SMS.', duplicate_refused: 'The device refused a duplicate command and did not resend.',
    device_error: 'The device reported an error; no automatic retry will occur.',
    consumed: 'The one-shot attempt has been used.', ready: 'Ready to check; verify the device is online separately.',
    sendFailed: 'The test could not be submitted. Do not retry if its status is unknown.',
    sessionExpired: 'Your session expired. Sign in again.',
  },
};

let language = localStorage.getItem('smsrelay-admin-lang') === 'en' ? 'en' : 'fa';
let csrfToken = '';
let currentStatus = null;
let pollTimer = null;
let refreshInFlight = false;
let sessionGeneration = 0;
let sending = false;
let submissionUncertain = false;
let statusAvailable = false;
const root = document.querySelector('#admin-root');
const t = (key) => translations[language][key] || key;

document.addEventListener('click', (event) => {
  if (!event.target.closest('[data-lang-toggle]')) return;
  language = language === 'fa' ? 'en' : 'fa';
  localStorage.setItem('smsrelay-admin-lang', language);
  document.documentElement.lang = language;
  document.documentElement.dir = language === 'fa' ? 'rtl' : 'ltr';
  render();
});

async function request(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.body) headers['content-type'] = 'application/json';
  if (csrfToken && options.method === 'POST' && path !== '/api/admin/login') {
    headers['x-csrf-token'] = csrfToken;
  }
  const response = await fetch(path, { cache: 'no-store', credentials: 'same-origin',
    signal: AbortSignal.timeout(8000), ...options, headers });
  let data = {};
  try { data = await response.json(); } catch { /* use the status code */ }
  return { response, data };
}

function renderLogin(error = '') {
  clearTimeout(pollTimer);
  currentStatus = null;
  csrfToken = '';
  statusAvailable = false;
  sessionGeneration++;
  root.innerHTML = `
    <section class="admin-card admin-login">
      <div class="admin-heading"><span class="admin-mark">↗</span><p class="eyebrow">SMSRelay</p></div>
      <h1>${t('login')}</h1>
      <p class="admin-muted">${t('adminOnly')}</p>
      ${error ? `<p class="admin-error" role="alert">${t(error)}</p>` : ''}
      <form id="admin-login-form" autocomplete="on">
        <label>${t('username')}<input name="username" autocomplete="username" required maxlength="64"></label>
        <label>${t('password')}<input name="password" type="password" autocomplete="current-password" required maxlength="256"></label>
        <button class="btn" type="submit">${t('signIn')}</button>
      </form>
    </section>`;
  document.querySelector('#admin-login-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const submit = form.querySelector('button');
    submit.disabled = true;
    try {
      const { response } = await request('/api/admin/login', {
        method: 'POST', body: JSON.stringify({
          username: form.elements.username.value,
          password: form.elements.password.value,
        }),
      });
      form.elements.password.value = '';
      if (!response.ok) { renderLogin(response.status === 429 ? 'loginFailed' : 'loginFailed'); return; }
      await refreshStatus();
    } catch { renderLogin('unavailable'); }
  });
}

function statusText(status) {
  if (!status) return t('ready');
  return t(status);
}

function renderDashboard(status) {
  currentStatus = status;
  csrfToken = status.csrfToken;
  root.innerHTML = `
    <section class="admin-card admin-dashboard">
      <div class="admin-page-title">
        <div><p class="eyebrow">SMSRelay · ADMIN</p><h1>${t('title')}</h1></div>
        <button id="admin-logout" class="btn btn-small btn-ghost" type="button">${t('logout')}</button>
      </div>
      <p class="admin-muted">${t('adminOnly')}</p>
      <div class="admin-status-grid">
        <div class="admin-status-item"><span>${t('broker')}</span><b id="admin-broker-status"></b></div>
        <div class="admin-status-item"><span>${t('device')}</span><b class="is-unknown">${t('unknown')}</b></div>
      </div>
      <div class="admin-test-info">
        <label>${t('recipient')}<input value="${escapeAttribute(status.destination)}" readonly></label>
        <label>${t('message')}<textarea id="admin-message" rows="4" maxlength="512" required>${escapeHtml(status.message)}</textarea></label>
      </div>
      <div class="admin-notice warning"><b>${t('readiness')}</b></div>
      <div class="admin-notice caution"><b>${t('oneShot')}</b></div>
      <div class="admin-notice info"><span>${t('receipt')}</span></div>
      <div class="admin-confirm">
        <label class="admin-check"><input id="admin-device-ready" type="checkbox"><span>${t('deviceCheck')}</span></label>
        <label class="admin-check"><input id="admin-confirm-check" type="checkbox"><span>${t('confirmCheck')}</span></label>
        <label>${t('phraseLabel')}<input id="admin-confirm-phrase" dir="ltr" autocomplete="off" spellcheck="false"></label>
        <button id="admin-send-test" class="btn" type="button">${t('send')}</button>
      </div>
      <p id="admin-action-status" class="admin-action-status" role="status" aria-live="polite"></p>
      <section class="admin-job" aria-live="polite">
        <h2>${t('testTitle')}</h2>
        <p id="admin-job-status">${status.job ? statusText(status.job.status) : status.oneShotUsed ? t('consumed') : t('disabled')}</p>
      </section>
    </section>`;
  document.querySelector('#admin-send-test').addEventListener('click', sendTest);
  document.querySelector('#admin-device-ready').addEventListener('change', updateSendButton);
  document.querySelector('#admin-confirm-check').addEventListener('change', updateSendButton);
  document.querySelector('#admin-confirm-phrase').addEventListener('input', updateSendButton);
  document.querySelector('#admin-message').addEventListener('input', updateSendButton);
  document.querySelector('#admin-logout').addEventListener('click', logout);
  updateDashboardStatus(status);
}

function updateDashboardStatus(status) {
  currentStatus = status;
  csrfToken = status.csrfToken;
  statusAvailable = true;
  const broker = document.querySelector('#admin-broker-status');
  broker.textContent = status.brokerConnected ? t('connected') : t('disconnected');
  broker.className = status.brokerConnected ? 'is-online' : 'is-offline';
  document.querySelector('#admin-job-status').textContent = status.job
    ? statusText(status.job.status) : status.oneShotUsed ? t('consumed') : t('disabled');
  updateSendButton();
}

function scheduleStatusRefresh() {
  clearTimeout(pollTimer);
  if (currentStatus) pollTimer = setTimeout(() => { void refreshStatus(); }, 2500);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

function escapeAttribute(value) { return escapeHtml(value); }

function updateSendButton() {
  const button = document.querySelector('#admin-send-test');
  if (!button || !currentStatus) return;
  const deviceReady = document.querySelector('#admin-device-ready')?.checked;
  const checked = document.querySelector('#admin-confirm-check')?.checked;
  const phrase = document.querySelector('#admin-confirm-phrase')?.value;
  const message = document.querySelector('#admin-message')?.value || '';
  const messageReady = message.trim().length > 0 && message.length <= 512 && ![...message].some((char) => char.codePointAt(0) > 0xFFFF);
  button.disabled = sending || submissionUncertain || !statusAvailable || !currentStatus.brokerConnected || currentStatus.oneShotUsed || !deviceReady || !checked || phrase !== 'SEND TEST' || !messageReady;
}

async function sendTest() {
  if (sending || submissionUncertain || !statusAvailable || !currentStatus?.brokerConnected || currentStatus.oneShotUsed ||
      !document.querySelector('#admin-device-ready')?.checked ||
      !document.querySelector('#admin-confirm-check')?.checked ||
      document.querySelector('#admin-confirm-phrase')?.value !== 'SEND TEST' ||
      !(document.querySelector('#admin-message')?.value || '').trim()) return;
  const message = document.querySelector('#admin-message').value;
  const prompt = language === 'fa'
    ? 'این کار یک پیامک واقعی با مقصد و متن نمایش‌داده‌شده می‌فرستد و فقط یک بار مجاز است. ادامه می‌دهید؟'
    : 'This sends one real SMS to the displayed recipient and can be attempted only once. Continue?';
  if (!window.confirm(prompt)) return;
  sending = true;
  submissionUncertain = true;
  const button = document.querySelector('#admin-send-test');
  const action = document.querySelector('#admin-action-status');
  button.disabled = true;
  action.textContent = t('queued');
  try {
    const { response, data } = await request('/api/admin/test', {
      method: 'POST', body: JSON.stringify({ deviceReady: true, confirm: true, phrase: 'SEND TEST', message }),
    });
    if (!response.ok) {
      // Only a definitive refusal before publication can unlock the control.
      if ([400, 401, 403, 409, 413, 415, 503].includes(response.status)) submissionUncertain = false;
      if (response.status === 401) { renderLogin('sessionExpired'); return; }
      action.textContent = response.status === 503 ? t('disconnected') : t('sendFailed');
      await refreshStatus();
      return;
    }
    action.textContent = statusText(data.status);
    await refreshStatus();
  } catch {
    // A lost HTTP response may follow a real publish. Resolve status with GET;
    // never repeat the POST automatically or re-enable sending on stale data.
    statusAvailable = false;
    action.textContent = t('outcome_unknown');
    await refreshStatus();
  } finally {
    sending = false;
    updateSendButton();
  }
}

async function logout() {
  sessionGeneration++;
  clearTimeout(pollTimer);
  statusAvailable = false;
  updateSendButton();
  try { await request('/api/admin/logout', { method: 'POST', body: '{}' }); } catch { /* local session will expire */ }
  csrfToken = '';
  currentStatus = null;
  renderLogin();
}

async function refreshStatus(forceRender = false) {
  if (refreshInFlight) return;
  refreshInFlight = true;
  const generation = sessionGeneration;
  try {
    const { response, data } = await request('/api/admin/status');
    if (generation !== sessionGeneration) return;
    if (response.status === 401) { renderLogin(); return; }
    if (!response.ok) throw new Error('STATUS_UNAVAILABLE');
    const previous = currentStatus?.job?.status;
    if (forceRender || !document.querySelector('#admin-send-test')) renderDashboard(data);
    else updateDashboardStatus(data);
    if (data.job && data.job.status !== previous) {
      const action = document.querySelector('#admin-action-status');
      if (action) action.textContent = statusText(data.job.status);
    }
  } catch {
    if (generation !== sessionGeneration) return;
    statusAvailable = false;
    const broker = document.querySelector('#admin-broker-status');
    if (broker) {
      broker.textContent = t('unavailable');
      broker.className = 'is-unknown';
      updateSendButton();
    } else renderLogin('unavailable');
  } finally {
    refreshInFlight = false;
    scheduleStatusRefresh();
  }
}

async function render() {
  document.documentElement.lang = language;
  document.documentElement.dir = language === 'fa' ? 'rtl' : 'ltr';
  document.querySelector('[data-lang-toggle]').textContent = language === 'fa' ? 'EN' : 'FA';
  await refreshStatus(true);
}

void render();
