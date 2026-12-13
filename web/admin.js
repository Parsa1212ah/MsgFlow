const translations = {
  fa: {
    title: 'پنل مدیریت و تست SMSRelay', login: 'ورود مدیر', username: 'نام کاربری', password: 'رمز عبور',
    signIn: 'ورود امن', loginFailed: 'ورود ناموفق بود. اطلاعات را بررسی کنید.',
    unavailable: 'سرویس پنل در دسترس نیست. کمی بعد دوباره تلاش کنید.',
    logout: 'خروج', testTitle: 'تست واقعی پیامک',
    adminOnly: 'این بخش فقط برای مدیر فنی است و پیامک واقعی از سیم‌کارت دستگاه ارسال می‌کند.',
    broker: 'اتصال MQTT/TLS', connected: 'متصل', disconnected: 'قطع',
    device: 'وضعیت دستگاه', unknown: 'هنوز پیامی از دستگاه نرسیده است.', deviceOnline: 'آنلاین و متصل به سرور', deviceOffline: 'آفلاین یا ارتباط قطع است',
    deviceContact: 'آخرین ارتباط', deviceNeverSeen: 'هنوز ارتباطی ثبت نشده', targetDevice: 'دستگاه تحت پایش', deviceStatusNote: 'آنلاین یعنی دستگاه در ۹۰ ثانیهٔ اخیر پیام وضعیت فرستاده است. آفلاین بودن می‌تواند ناشی از قطع Wi-Fi یا اینترنت باشد و خاموشی را به‌تنهایی ثابت نمی‌کند.',
    recipient: 'مقصد ثابت تست', message: 'متن پیامک',
    readiness: 'پیش از ارسال، ESP32 باید با firmware آزمایشی MQTT روشن و به broker متصل باشد. SAFE_BOOT فرمان SMS را اجرا نمی‌کند.',
    attemptInfo: 'هر بار ارسال، فرمان تازه‌ای با شناسهٔ مستقل می‌سازد. پنل هیچ پیامکی را خودکار تکرار نمی‌کند.',
    unknownWarning: 'تلاش قبلی نتیجهٔ نامشخص دارد و ممکن است پیام آن دیرتر برسد. ارسال تازه می‌تواند پیامک دیگری ایجاد کند.',
    acknowledgeUnknown: 'این خطر را می‌دانم و با ایجاد یک ارسال تازه موافقم.',
    receipt: 'پذیرش مودم به‌معنی رسیدن SMS نیست؛ دریافت روی گوشی را جداگانه بررسی کنید.',
    deviceCheck: 'با گزارش دستگاه تأیید کردم firmware پنل تست فعال است و MQTT subscription برقرار شده است.',
    confirmCheck: 'مقصد و متن بالا را بررسی کردم و ارسال یک پیامک واقعی را می‌پذیرم.',
    phraseLabel: 'برای تأیید عبارت SEND SMS را وارد کنید', phraseNewLabel: 'برای تأیید عبارت SEND NEW SMS را وارد کنید',
    send: 'ارسال پیامک آزمایشی', disabled: 'برای ارسال، broker باید متصل باشد و تأییدهای لازم کامل شوند.',
    queued: 'در صف ارسال به broker…', broker_accepted: 'Broker فرمان را پذیرفت؛ منتظر پاسخ دستگاه هستیم.',
    modem_accepted: 'مودم پیامک را پذیرفت. رسیدن آن به گوشی هنوز تأیید نشده است.',
    modem_rejected: 'مودم پیامک را نپذیرفت. برای جلوگیری از ارسال ناخواسته، خودکار دوباره تلاش نشد.',
    outcome_unknown: 'نتیجه نامشخص است. برای جلوگیری از پیامک تکراری، دوباره ارسال نکنید.',
    not_submitted: 'مودم پیامک را ارسال نکرد.', duplicate_refused: 'دستگاه فرمان تکراری را رد کرد و دوباره ارسال نکرد.',
    device_error: 'دستگاه خطا گزارش کرد؛ ارسال خودکار تکرار نمی‌شود.',
    consumed: 'هنوز تلاشی ثبت نشده است.', ready: 'آمادهٔ بررسی.',
    history: 'سابقهٔ ارسال‌ها', noHistory: 'هنوز پیامی از این پنل ارسال نشده است.',
    journalFull: 'حافظهٔ محافظت‌شدهٔ دستگاه برای نتیجه‌های تأییدنشده پر شده است؛ تا دریافت نتیجه یا بررسی دستگاه ارسال نکنید.',
    historyFull: 'ظرفیت سابقهٔ ارسال پر شده است؛ برای ادامه، سابقه باید به‌صورت امن بایگانی شود.',
    attemptPrompt: 'این کار یک پیامک واقعی با مقصد و متن نمایش‌داده‌شده می‌فرستد. ادامه می‌دهید؟',
    unknownPrompt: 'نتیجهٔ یک ارسال قبلی هنوز نامشخص است و پیام آن ممکن است برسد. این ارسال تازه می‌تواند پیامک دیگری ایجاد کند. مقصد و متن را بررسی کرده‌اید و ادامه می‌دهید؟',
    sendFailed: 'ثبت این تلاش قطعی نشد. وضعیت را بررسی کنید و درخواست نامشخص را تکرار نکنید.',
    sessionExpired: 'نشست پایان یافت؛ دوباره وارد شوید.',
  },
  en: {
    title: 'SMSRelay Admin and Test', login: 'Admin sign in', username: 'Username', password: 'Password',
    signIn: 'Sign in securely', loginFailed: 'Sign-in failed. Check your credentials.',
    unavailable: 'The panel service is unavailable. Try again shortly.',
    logout: 'Sign out', testTitle: 'Real SMS test',
    adminOnly: 'This area is for the technical administrator. It sends a real SMS through the device SIM.',
    broker: 'MQTT/TLS connection', connected: 'Connected', disconnected: 'Disconnected',
    device: 'Device status', unknown: 'No device event has been received yet.', deviceOnline: 'Online and connected', deviceOffline: 'Offline or connection lost',
    deviceContact: 'Last contact', deviceNeverSeen: 'No contact recorded yet', targetDevice: 'Monitored device', deviceStatusNote: 'Online means a device status event arrived in the last 90 seconds. Offline may mean Wi-Fi or internet loss; it does not prove the device is powered off.',
    recipient: 'Fixed test recipient', message: 'SMS message',
    readiness: 'Before sending, the ESP32 must be powered on with the MQTT test firmware and connected to the broker. SAFE_BOOT does not execute SMS commands.',
    attemptInfo: 'Each send creates a new command with its own identifier. The panel never retries an SMS automatically.',
    unknownWarning: 'A previous attempt has an unknown outcome and its message may arrive later. A new send can create another SMS.',
    acknowledgeUnknown: 'I understand this risk and approve creating a new send attempt.',
    receipt: 'Modem acceptance does not prove delivery; verify receipt on the phone separately.',
    deviceCheck: 'I verified from the device log that panel-test firmware is active and the MQTT subscription is acknowledged.',
    confirmCheck: 'I reviewed the recipient and message and accept sending one real SMS.',
    phraseLabel: 'Type SEND SMS to confirm', phraseNewLabel: 'Type SEND NEW SMS to confirm',
    send: 'Send test SMS', disabled: 'The broker must be connected and all confirmations must be complete.',
    queued: 'Submitting to broker…', broker_accepted: 'Broker accepted the command; waiting for the device.',
    modem_accepted: 'The modem accepted the SMS. Phone delivery is not verified.',
    modem_rejected: 'The modem rejected the SMS. No automatic retry was made.',
    outcome_unknown: 'The result is unknown. Do not retry to avoid a duplicate SMS.',
    not_submitted: 'The modem did not submit the SMS.', duplicate_refused: 'The device refused a duplicate command and did not resend.',
    device_error: 'The device reported an error; no automatic retry will occur.',
    consumed: 'No attempt has been recorded yet.', ready: 'Ready to check.',
    history: 'Send history', noHistory: 'No SMS has been sent from this panel yet.',
    journalFull: 'The device replay journal is full of unresolved results. Do not send until a result arrives or the device is inspected.',
    historyFull: 'The send-history limit has been reached. Archive the history safely before continuing.',
    attemptPrompt: 'This sends one real SMS to the displayed recipient with the displayed text. Continue?',
    unknownPrompt: 'A previous send still has an unknown outcome and may arrive later. This new send can create another SMS. Have you checked the destination and text and do you want to continue?',
    sendFailed: 'This attempt could not be confirmed. Check its status and do not repeat an uncertain request.',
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
let pendingRequestId = '';
let statusAvailable = false;
const root = document.querySelector('#admin-root');
const t = (key) => translations[language][key] || key;

document.addEventListener('click', (event) => {
  if (!event.target.closest('[data-lang-toggle]')) return;
  const draft = document.querySelector('#admin-message')?.value;
  language = language === 'fa' ? 'en' : 'fa';
  localStorage.setItem('smsrelay-admin-lang', language);
  document.documentElement.lang = language;
  document.documentElement.dir = language === 'fa' ? 'rtl' : 'ltr';
  void render().then(() => {
    const message = document.querySelector('#admin-message');
    if (message && draft !== undefined) message.value = draft;
    updateSendButton();
  });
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

function deviceText(status) {
  if (status === 'online') return t('deviceOnline');
  if (status === 'offline') return t('deviceOffline');
  return t('unknown');
}

function deviceContactText(timestamp) {
  const parsed = Date.parse(timestamp || '');
  if (!Number.isFinite(parsed)) return t('deviceNeverSeen');
  return `${t('deviceContact')}: ${new Intl.DateTimeFormat(language === 'fa' ? 'fa-IR' : 'en-US', {
    dateStyle: 'medium', timeStyle: 'short',
  }).format(new Date(parsed))}`;
}

function renderAttemptHistory(attempts = []) {
  if (!attempts.length) return `<p class="admin-empty">${t('noHistory')}</p>`;
  return `<ol class="admin-history">${[...attempts].reverse().map((attempt) => {
    const time = Number.isFinite(Date.parse(attempt.createdAt))
      ? new Intl.DateTimeFormat(language === 'fa' ? 'fa-IR' : 'en', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(attempt.createdAt))
      : '';
    return `<li><div><b>${escapeHtml(statusText(attempt.status))}</b><time>${escapeHtml(time)}</time></div><p dir="auto">${escapeHtml(attempt.message)}</p></li>`;
  }).join('')}</ol>`;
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
        <div class="admin-status-item"><span>${t('device')}</span><div class="admin-device-presence"><b id="admin-device-status" class="is-unknown">${deviceText(status.deviceReachability)}</b><small id="admin-device-last-seen">${escapeHtml(deviceContactText(status.deviceLastSeenAt))}</small><small>${t('targetDevice')}: <code dir="ltr">${escapeHtml(status.deviceUid || '')}</code></small></div></div>
      </div>
      <p class="admin-device-status-note">${t('deviceStatusNote')}</p>
      <div class="admin-test-info">
        <label>${t('recipient')}<input value="${escapeAttribute(status.destination)}" readonly></label>
        <label>${t('message')}<textarea id="admin-message" rows="4" maxlength="512" required>${escapeHtml(status.message)}</textarea></label>
      </div>
      <div class="admin-notice warning"><b>${t('readiness')}</b></div>
      <div class="admin-notice caution"><b>${t('attemptInfo')}</b></div>
      <div id="admin-unknown-warning" class="admin-notice caution" hidden><b>${t('unknownWarning')}</b></div>
      <div class="admin-notice info"><span>${t('receipt')}</span></div>
      <div class="admin-confirm">
        <label class="admin-check"><input id="admin-device-ready" type="checkbox"><span>${t('deviceCheck')}</span></label>
        <label id="admin-unknown-check-row" class="admin-check" hidden><input id="admin-unknown-check" type="checkbox"><span>${t('acknowledgeUnknown')}</span></label>
        <label class="admin-check"><input id="admin-confirm-check" type="checkbox"><span>${t('confirmCheck')}</span></label>
        <label><span id="admin-phrase-label">${status.hasUnknownAttempts ? t('phraseNewLabel') : t('phraseLabel')}</span><input id="admin-confirm-phrase" dir="ltr" autocomplete="off" spellcheck="false"></label>
        <button id="admin-send-test" class="btn" type="button">${t('send')}</button>
      </div>
      <p id="admin-action-status" class="admin-action-status" role="status" aria-live="polite"></p>
      <section class="admin-job" aria-live="polite">
        <h2>${t('testTitle')}</h2>
        <p id="admin-job-status">${status.job ? statusText(status.job.status) : t('consumed')}</p>
      </section>
      <section class="admin-history-section">
        <h2>${t('history')}</h2>
        <div id="admin-attempt-history">${renderAttemptHistory(status.attempts)}</div>
      </section>
    </section>`;
  document.querySelector('#admin-send-test').addEventListener('click', sendTest);
  document.querySelector('#admin-device-ready').addEventListener('change', updateSendButton);
  document.querySelector('#admin-unknown-check').addEventListener('change', updateSendButton);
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
  const device = document.querySelector('#admin-device-status');
  device.textContent = deviceText(status.deviceReachability);
  device.className = status.deviceReachability === 'online' ? 'is-online'
    : status.deviceReachability === 'offline' ? 'is-offline' : 'is-unknown';
  const lastSeen = document.querySelector('#admin-device-last-seen');
  if (lastSeen) lastSeen.textContent = deviceContactText(status.deviceLastSeenAt);
  document.querySelector('#admin-job-status').textContent = status.job
    ? statusText(status.job.status) : t('consumed');
  const hasUnknown = status.hasUnknownAttempts === true;
  document.querySelector('#admin-unknown-warning').hidden = !hasUnknown;
  document.querySelector('#admin-unknown-check-row').hidden = !hasUnknown;
  document.querySelector('#admin-phrase-label').textContent = hasUnknown ? t('phraseNewLabel') : t('phraseLabel');
  const history = document.querySelector('#admin-attempt-history');
  if (history) history.innerHTML = renderAttemptHistory(status.attempts);
  if (pendingRequestId && status.attempts?.some((attempt) => attempt.requestId === pendingRequestId)) {
    pendingRequestId = '';
    submissionUncertain = false;
  }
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
  const unknownChecked = document.querySelector('#admin-unknown-check')?.checked;
  const checked = document.querySelector('#admin-confirm-check')?.checked;
  const phrase = document.querySelector('#admin-confirm-phrase')?.value;
  const message = document.querySelector('#admin-message')?.value || '';
  const messageReady = message.trim().length > 0 && message.length <= 512 && ![...message].some((char) => char.codePointAt(0) > 0xFFFF);
  const hasUnknown = currentStatus.hasUnknownAttempts === true;
  const requiredPhrase = hasUnknown ? 'SEND NEW SMS' : 'SEND SMS';
  button.disabled = sending || submissionUncertain || !statusAvailable || !currentStatus.brokerConnected ||
    !currentStatus.canSubmit || !deviceReady || (hasUnknown && !unknownChecked) || !checked ||
    phrase !== requiredPhrase || !messageReady;
}

async function sendTest() {
  const hasUnknown = currentStatus?.hasUnknownAttempts === true;
  const requiredPhrase = hasUnknown ? 'SEND NEW SMS' : 'SEND SMS';
  if (sending || submissionUncertain || !statusAvailable || !currentStatus?.brokerConnected || !currentStatus.canSubmit ||
      !document.querySelector('#admin-device-ready')?.checked ||
      (hasUnknown && !document.querySelector('#admin-unknown-check')?.checked) ||
      !document.querySelector('#admin-confirm-check')?.checked ||
      document.querySelector('#admin-confirm-phrase')?.value !== requiredPhrase ||
      !(document.querySelector('#admin-message')?.value || '').trim()) return;
  const message = document.querySelector('#admin-message').value;
  const prompt = hasUnknown ? t('unknownPrompt') : t('attemptPrompt');
  if (!window.confirm(prompt)) return;
  sending = true;
  submissionUncertain = true;
  pendingRequestId = crypto.randomUUID();
  const button = document.querySelector('#admin-send-test');
  const action = document.querySelector('#admin-action-status');
  button.disabled = true;
  action.textContent = t('queued');
  try {
    const { response, data } = await request('/api/admin/test', {
      method: 'POST', body: JSON.stringify({ deviceReady: true, confirm: true, phrase: requiredPhrase,
        acknowledgeUnknown: hasUnknown, requestId: pendingRequestId, message }),
    });
    if (!response.ok) {
      // Only a definitive refusal before publication can unlock the control.
      if ([400, 401, 403, 409, 413, 415, 503].includes(response.status)) {
        submissionUncertain = false;
        pendingRequestId = '';
      }
      if (response.status === 401) { renderLogin('sessionExpired'); return; }
      action.textContent = response.status === 503 ? t('disconnected')
        : data.error === 'DEVICE_JOURNAL_CAPACITY_REACHED' ? t('journalFull')
          : data.error === 'ATTEMPT_HISTORY_FULL' ? t('historyFull') : t('sendFailed');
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
