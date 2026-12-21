const fa = {
  title: 'پنل SMSRelay', login: 'ورود به پنل', register: 'ساخت حساب', email: 'ایمیل', password: 'رمز عبور', production: 'نسخهٔ عملیاتی', productionText: 'به API حساب مشتری SMSRelay متصل است.',
  name: 'نام و نام خانوادگی', submit: 'ادامه', local: 'نسخهٔ محلی', localText: 'این نسخه به backend production وصل نیست؛ در حالت توسعه‌ای، داده‌ها در سرور محلی یا مرورگر ذخیره می‌شوند.',
  dashboard: 'داشبورد', devices: 'دستگاه‌ها', claim: 'ثبت دستگاه', send: 'ارسال پیامک', history: 'تاریخچه', api: 'API و کلیدها', settings: 'تنظیمات', logout: 'خروج',
  connected: 'متصل', waiting: 'در انتظار اتصال', setup: 'نیازمند راه‌اندازی', pending: 'در انتظار claim', to: 'شمارهٔ مقصد', message: 'متن پیامک',
  save: 'ذخیره', cancel: 'لغو', empty: 'هنوز داده‌ای ثبت نشده است.', edit: 'ویرایش', localOnly: 'فقط نمایشی در مرورگر',
  claimTitle: 'دستگاه خود را ثبت کنید', claimText: 'در نسخهٔ production، کد یک‌بارمصرف از روی دستگاه یا QR خوانده می‌شود. این فرم فقط وضعیت محلی را نشان می‌دهد.', claimCode: 'کد یک‌بارمصرف', claimButton: 'ثبت محلی دستگاه',
  sendTitle: 'ارسال پیامک', sendText: 'درخواست از طریق backend ثبت می‌شود؛ تا آماده‌شدن firmware و worker، تحویل به دستگاه فعال نیست.', sendNow: 'ثبت درخواست',
  queuedServer: 'در صف backend ثبت شد؛ هنوز به دستگاه تحویل نشده و دریافت پیامک روی گوشی تأیید نیست.', requestUnknown: 'نتیجهٔ درخواست نامشخص است؛ آن را با متن یا شناسهٔ جدید دوباره نفرستید. تاریخچه را بررسی کنید.',
  pingButton: 'بررسی اتصال دستگاه', pingQueued: 'درخواست بررسی در صف backend است؛ هنوز پاسخ دستگاه دریافت نشده است.', pingUnsupported: 'نسخهٔ محلی هنوز بررسی واقعی دستگاه را پشتیبانی نمی‌کند.',
  pingWaiting: 'هنوز پاسخ دستگاه نرسیده؛ دوباره کلیک نکنید و چند لحظه بعد وضعیت را بررسی کنید.', pingReceived: 'پاسخ PONG از دستگاه رسید؛ این فقط بررسی اتصال است و پیامکی ارسال نشده است.', pingUnknown: 'نتیجهٔ بررسی نامشخص است؛ درخواست را خودکار تکرار نمی‌کنیم.',
  localSaved: 'در تاریخچهٔ محلی ذخیره شد؛ هیچ پیامک واقعی ارسال نشد.', adminRequired: 'ارسال واقعی آزمایشی از پنل امن مدیر انجام می‌شود.', openAdmin: 'ورود به پنل ارسال واقعی',
  recipientRequired: 'شماره مقصد را وارد کنید.', messageRequired: 'متن پیام را وارد کنید.', claimValid: 'کد باید حداقل ۶ حرف یا رقم باشد.', claimSaved: 'دستگاه به‌صورت محلی ثبت شد؛ تأیید cloud هنوز انجام نشده است.',
  apiTitle: 'کلیدهای API', apiText: 'کلید فقط یک‌بار نمایش داده می‌شود؛ آن را امن نگه دارید.', generate: 'ساخت کلید API', copy: 'کپی', copied: 'کپی شد',
  account: 'حساب کاربری', accountText: 'در حالت backend محلی، اطلاعات در فایل توسعه‌ای محلی نگهداری می‌شود؛ در حالت static فقط localStorage استفاده می‌شود.', deviceCount: 'دستگاه فعال', sentCount: 'پیامک ثبت‌شده', noDevice: 'هنوز دستگاهی ثبت نشده', quickStart: 'شروع سریع', authError: 'عملیات انجام نشد؛ اطلاعات را بررسی کنید.',
  stepPower: 'دستگاه را روشن کنید', stepWifi: 'Wi-Fi و claim را تکمیل کنید', stepSend: 'یک پیامک را در پنل بسازید', status: 'وضعیت', lastSeen: 'آخرین مشاهده', never: 'هنوز مشاهده نشده',
  deviceOnline: 'آنلاین و متصل به سرور', deviceOffline: 'آفلاین یا ارتباط قطع است', devicePending: 'در انتظار اولین اتصال', deviceUnknown: 'وضعیت اتصال نامشخص', deviceLocal: 'وضعیت واقعی در نسخهٔ محلی در دسترس نیست', lastSeenAt: 'آخرین ارتباط', powerClarification: 'وضعیت آنلاین یعنی دستگاه در ۹۰ ثانیهٔ اخیر با سرور ارتباط داشته است. آفلاین بودن لزوماً به معنی خاموشی نیست؛ ممکن است Wi-Fi یا اینترنت قطع باشد.', statusUnavailable: 'بررسی وضعیت فعلاً ممکن نیست',
  type: 'نوع', date: 'تاریخ', recipient: 'مقصد', statusLocal: 'محلی',
};
const en = {
  title: 'SMSRelay dashboard', login: 'Sign in', register: 'Create account', email: 'Email', password: 'Password', name: 'Full name', submit: 'Continue', local: 'Local development', localText: 'Production API is unavailable; this is a local preview only.', production: 'Production', productionText: 'Connected to the SMSRelay customer API.',
  dashboard: 'Dashboard', devices: 'Devices', claim: 'Register device', send: 'Send SMS', history: 'History', api: 'API and keys', settings: 'Settings', logout: 'Sign out',
  connected: 'Connected', waiting: 'Waiting for connection', setup: 'Needs setup', pending: 'Claim pending', to: 'Recipient', message: 'Message', save: 'Save', cancel: 'Cancel', empty: 'No data yet.', edit: 'Edit', localOnly: 'Browser preview only',
  claimTitle: 'Register your device', claimText: 'In production, a one-time code comes from the device or QR. This form only demonstrates the local state.', claimCode: 'One-time code', claimButton: 'Register locally',
  sendTitle: 'Send an SMS', sendText: 'The backend can record requests; device delivery is not active until the firmware and worker are ready.', sendNow: 'Submit request',
  queuedServer: 'Recorded in the backend queue. It has not been delivered to the device; handset receipt is unconfirmed.', requestUnknown: 'The request result is unknown. Do not retry with a new message or request ID; check message history first.',
  pingButton: 'Check device connection', pingQueued: 'The check is in the backend queue; the device has not replied yet.', pingUnsupported: 'The local preview cannot check a real device yet.',
  pingWaiting: 'The device has not replied yet. Do not click again; check again shortly.', pingReceived: 'PONG received from the device. This checks connectivity only and sends no SMS.', pingUnknown: 'The check result is unknown. The request will not be automatically repeated.',
  localSaved: 'Saved to local history; no real SMS was sent.', adminRequired: 'Real diagnostic sending is available from the secure admin panel.', openAdmin: 'Open real SMS test panel', recipientRequired: 'Enter a recipient.', messageRequired: 'Enter a message.', claimValid: 'Use at least 6 letters or digits.', claimSaved: 'Device registered locally; cloud ownership is not confirmed.',
  apiTitle: 'API keys', apiText: 'The key is shown once. Store it securely.', generate: 'Create API key', copy: 'Copy', copied: 'Copied',
  account: 'Account', accountText: 'With the local backend, values are stored in the ignored development state file; static mode uses browser localStorage.', deviceCount: 'Active devices', sentCount: 'Saved messages', noDevice: 'No device registered yet', quickStart: 'Quick start', authError: 'The operation failed; check the entered information.', stepPower: 'Power on the device', stepWifi: 'Complete Wi-Fi and claim', stepSend: 'Create a message in the dashboard', status: 'Status', lastSeen: 'Last seen', never: 'Not seen yet', type: 'Type', date: 'Date', recipient: 'Recipient', statusLocal: 'Local',
  deviceOnline: 'Online and connected to the server', deviceOffline: 'Offline or connection lost', devicePending: 'Waiting for first connection', deviceUnknown: 'Connection status unknown', deviceLocal: 'Live status is unavailable in local mode', lastSeenAt: 'Last contact', powerClarification: 'Online means the device contacted the server within the last 90 seconds. Offline does not prove it is powered off; Wi-Fi or internet may be interrupted.', statusUnavailable: 'Unable to check status right now',
};

Object.assign(fa, {
  claimTextProduction: 'شناسهٔ دستگاه و کد یک‌بارمصرف مالکیت را از برچسب دستگاه وارد کنید. ثبت نهایی پس از تأیید سرور انجام می‌شود.',
  claimButtonProduction: 'اتصال دستگاه به حساب',
  queuedServer: 'درخواست در صف سرور ثبت شد. وضعیت دستگاه و مودم را در تاریخچه بررسی کنید؛ دریافت روی گوشی جداگانه تأیید می‌شود.',
});
Object.assign(en, {
  claimTextProduction: 'Enter the device ID and one-time ownership code from its label. The server verifies the claim.',
  claimButtonProduction: 'Claim device',
  queuedServer: 'The server queued this request. Check history for the device and modem outcome; handset receipt is verified separately.',
});

let lang = localStorage.getItem('smsrelay-lang') || 'fa';
const t = (key) => (lang === 'fa' ? fa : en)[key] || key;
const storeKey = 'smsrelay-local-preview-v2';
const pendingSendKey = 'smsrelay-pending-send-v1';
let backendMode = 'local';
let productionApiConfirmed = false;
let productionState = null;
let presenceTimer = null;
let presenceRefreshInFlight = false;
let phoneChallenge = null;
let altchaScript = null;
function setupHumanCheck(form) {
  const widget = document.createElement('altcha-widget');
  widget.setAttribute('challenge','/api/v1/auth/altcha-challenge');
  widget.setAttribute('language',lang);
  widget.setAttribute('name','altcha');
  form.querySelector('button').before(widget);
  altchaScript ||= new Promise((resolve,reject) => {
    if (customElements.get('altcha-widget')) return resolve();
    const script = document.createElement('script');
    script.type = 'module';
    script.src='/altcha.min.js'; script.onload=resolve; script.onerror=reject; document.head.append(script);
  });
  altchaScript.catch(() => { widget.textContent = lang === 'fa' ? 'تأیید امنیتی در دسترس نیست. صفحه را تازه‌سازی کنید.' : 'Security check unavailable. Refresh the page.'; });
}

function emptyState() { return { user: null, device: null, devices: [], history: [], apiKey: '' }; }

function readState() {
  if (backendMode === 'production') return productionState || emptyState();
  try {
    const state = JSON.parse(localStorage.getItem(storeKey) || '{}');
    return { user: state.user || null, device: state.device || null, devices: Array.isArray(state.devices) ? state.devices : (state.device ? [state.device] : []), history: Array.isArray(state.history) ? state.history : [], apiKey: state.apiKey || '' };
  } catch { return emptyState(); }
}
function saveState(state) {
  if (backendMode === 'production') { productionState = state; return; }
  localStorage.setItem(storeKey, JSON.stringify(state));
}
function enterProductionMode() {
  if (backendMode !== 'production') localStorage.removeItem(storeKey);
  backendMode = 'production';
}
async function localApi(path, options = {}) {
  try {
    const response = await fetch(path, { credentials: 'same-origin', ...options, headers: { 'content-type': 'application/json', ...(options.headers || {}) } });
    let data = {};
    try { data = await response.json(); } catch { /* static preview returns an HTML 404 */ }
    return { available: response.status !== 404, ok: response.ok, status: response.status, data };
  } catch { return { available: false, ok: false, status: 0, data: {} }; }
}
async function customerApi(productionPath, localPath, options = {}) {
  const production = await localApi(productionPath, options);
  if (production.status !== 404 || productionApiConfirmed) {
    if (production.status !== 404) productionApiConfirmed = true;
    enterProductionMode();
    return { ...production, available: true, mode: 'production', uncertain: production.status === 0 || production.status >= 500 };
  }
  const local = await localApi(localPath, options);
  if (local.available) backendMode = 'local';
  return { ...local, mode: 'local' };
}
function modeLabel() { return backendMode === 'production' ? t('production') : t('local'); }
function modeText() { return backendMode === 'production' ? t('productionText') : t('localText'); }
async function syncRemoteState() {
  const me = await customerApi('/api/v1/auth/me', '/api/local/me');
  if (!me.available || !me.ok) {
    if (me.available && me.status === 401) {
      saveState(emptyState());
      location.hash = 'login';
    }
    return false;
  }
  const state = readState(); state.user = me.data.user || state.user;
  if (state.user?.profile_complete === false) {
    saveState(state);
    if (location.hash !== '#complete-profile') location.hash = 'complete-profile';
    return true;
  }
  const [devices, messages] = await Promise.all([customerApi('/api/v1/devices', '/api/local/devices'), customerApi('/api/v1/messages', '/api/local/messages')]);
  if (devices.ok) {
    state.devices = Array.isArray(devices.data.devices) ? devices.data.devices : [];
    state.device = state.devices[0] || null;
  }
  if (messages.ok) state.history = (messages.data.messages || []).map((item) => ({ at: item.created_at || item.createdAt, to: item.recipient_e164 || item.to, text: item.body || item.text, status: item.status }));
  saveState(state); return true;
}

function devicePresence(device) {
  if (!device) return 'unknown';
  if (backendMode !== 'production') return 'local';
  if (device.status === 'claim_pending') return 'pending';
  if (['revoked', 'quarantined'].includes(device.status)) return 'offline';
  const lastSeen = Date.parse(device.last_seen_at || device.lastSeenAt || '');
  if (!Number.isFinite(lastSeen)) return 'unknown';
  return device.status === 'online' && Date.now() - lastSeen <= 90_000 ? 'online' : 'offline';
}

function devicePresenceText(device) {
  return t(({ online: 'deviceOnline', offline: 'deviceOffline', pending: 'devicePending', local: 'deviceLocal' })[devicePresence(device)] || 'deviceUnknown');
}

function deviceLastSeenText(device) {
  if (backendMode !== 'production') return t('deviceLocal');
  const value = Date.parse(device?.last_seen_at || device?.lastSeenAt || '');
  if (!Number.isFinite(value)) return t('never');
  const locale = lang === 'fa' ? 'fa-IR' : 'en-US';
  return `${t('lastSeenAt')}: ${new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))}`;
}

function presenceMarkup(device, compact = false) {
  const reachability = devicePresence(device);
  const tone = reachability === 'online' ? 'online' : reachability === 'offline' ? 'offline' : 'unknown';
  return `<span class="device-presence presence-${tone}" data-device-presence>${escapeHtml(devicePresenceText(device))}</span>${compact ? '' : `<small data-device-last-seen>${escapeHtml(deviceLastSeenText(device))}</small>`}`;
}

async function refreshDevicePresence() {
  if (presenceRefreshInFlight || backendMode !== 'production') return;
  presenceRefreshInFlight = true;
  try {
    const remote = await customerApi('/api/v1/devices', '/api/local/devices');
    if (!remote.ok || !Array.isArray(remote.data.devices)) {
      if (remote.status === 401) { productionState = emptyState(); location.hash = 'login'; return; }
      document.querySelectorAll('[data-device-presence]').forEach((badge) => {
        badge.className = 'device-presence presence-unknown';
        badge.textContent = t('statusUnavailable');
      });
      const overview = document.querySelector('[data-overview-presence]');
      if (overview) overview.textContent = t('statusUnavailable');
      return;
    }
    const state = readState();
    state.devices = remote.data.devices;
    state.device = state.devices[0] || null;
    saveState(state);
    document.querySelectorAll('[data-device-presence-card]').forEach((card) => {
      const id = card.dataset.devicePresenceCard;
      const device = state.devices.find((item) => item.id === id);
      if (!device) return;
      const badge = card.querySelector('[data-device-presence]');
      const lastSeen = card.querySelector('[data-device-last-seen]');
      if (badge) {
        badge.className = `device-presence presence-${devicePresence(device) === 'online' ? 'online' : devicePresence(device) === 'offline' ? 'offline' : 'unknown'}`;
        badge.textContent = devicePresenceText(device);
      }
      if (lastSeen) lastSeen.textContent = deviceLastSeenText(device);
    });
    const overview = document.querySelector('[data-overview-presence]');
    if (overview) overview.textContent = state.device ? devicePresenceText(state.device) : t('noDevice');
    const overviewLastSeen = document.querySelector('[data-overview-last-seen]');
    if (overviewLastSeen) overviewLastSeen.textContent = state.device ? deviceLastSeenText(state.device) : t('noDevice');
  } finally { presenceRefreshInFlight = false; }
}

function scheduleDevicePresenceRefresh() {
  clearInterval(presenceTimer);
  if (backendMode === 'production' && location.hash !== '#login' && location.hash !== '#register') {
    presenceTimer = setInterval(() => { void refreshDevicePresence(); }, 15_000);
  }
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

function otpCooldownKey(phone) {
  const digits = String(phone).replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[^0-9]/g, '');
  const local = digits.startsWith('0098') ? digits.slice(4) : digits.startsWith('98') ? digits.slice(2) : digits.startsWith('0') ? digits.slice(1) : digits;
  return 'smsrelay-otp-until:' + local;
}

function renderAuth(root, route) {
  const isFa = lang === 'fa';
  root.innerHTML = `<section class="auth"><div class="auth-card"><a class="brand" href="index.html"><span class="brand-mark">↗</span><span>SMSRelay</span></a><span class="local-badge">${modeLabel()}</span><h1>${isFa ? 'ورود و ثبت‌نام' : 'Sign in or register'}</h1><p class="muted-text">${isFa ? 'شمارهٔ موبایل خود را وارد کنید تا کد تأیید برایتان پیامک شود.' : 'Enter your mobile number to receive a verification code by SMS.'}</p><form id="auth-form"><label>${isFa ? 'شمارهٔ موبایل' : 'Mobile number'}<input required name="phone" inputmode="tel" autocomplete="tel" placeholder="09xxxxxxxxx" dir="ltr" value="${escapeHtml(phoneChallenge?.phone || '')}"></label><button class="btn" type="submit">${isFa ? 'دریافت کد تأیید' : 'Send code'}</button><p class="muted-text" id="auth-result" role="status" aria-live="polite"></p></form><form id="verify-form" ${phoneChallenge ? '' : 'hidden'}><label>${isFa ? 'کد شش‌رقمی' : 'Six-digit code'}<input required name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" dir="ltr"></label><button class="btn" type="submit">${isFa ? 'تأیید و ورود' : 'Verify and continue'}</button><p class="muted-text" id="verify-result" role="status" aria-live="polite"></p></form></div></section>`;
  const authForm = document.querySelector('#auth-form');
  setupHumanCheck(authForm);
  const phoneInput = authForm.elements.phone;
  const sendButton = authForm.querySelector('button');
  let busy = false;
  let until = 0;
  const readUntil = () => {
    try { return Number(sessionStorage.getItem(otpCooldownKey(phoneInput.value))) || 0; } catch { return 0; }
  };
  function startCooldown(seconds, phone) {
    const deadline = Date.now() + Math.max(1, seconds) * 1000;
    try { sessionStorage.setItem(otpCooldownKey(phone), String(deadline)); } catch {}
    if (otpCooldownKey(phone) === otpCooldownKey(phoneInput.value)) until = deadline;
  }
  const clockDigits = new Intl.NumberFormat(isFa ? 'fa-IR' : 'en-US', { useGrouping:false, minimumIntegerDigits:2 });
  function updateCooldown() {
    const remaining = Math.max(0, Math.ceil((until - Date.now()) / 1000));
    sendButton.disabled = busy || remaining > 0;
    sendButton.textContent = remaining
      ? (isFa ? 'درخواست بعدی تا ' : 'Request again in ') + clockDigits.format(Math.floor(remaining / 60)) + ':' + clockDigits.format(remaining % 60)
      : (isFa ? 'دریافت کد تأیید' : 'Send code');
  }
  until = readUntil();
  phoneInput.addEventListener('input', () => { until = readUntil(); updateCooldown(); });
  updateCooldown();
  const cooldownTimer = setInterval(() => {
    if (!authForm.isConnected) { clearInterval(cooldownTimer); return; }
    updateCooldown();
  }, 250);
  authForm.onsubmit = async (event) => {
    event.preventDefault();
    if (busy || Date.now() < until) return;
    const form = new FormData(event.currentTarget);
    const result = document.querySelector('#auth-result');
    busy = true; updateCooldown();
    try {
      const phone = String(form.get('phone') || '').trim();
      const remote = await customerApi('/api/v1/auth/phone/start', '/api/local/auth/phone/start', { method: 'POST', body: JSON.stringify({ phone, altcha:form.get('altcha') }) });
      authForm.querySelector('altcha-widget')?.reset?.();
      if (remote.data.error === 'OTP_RATE_LIMITED') {
        startCooldown(Number(remote.data.retry_after) || 60, phone);
        result.textContent = remote.data.scope === 'global'
          ? (isFa ? 'سقف درخواست‌های سامانه پر شده است.' : 'The service request limit has been reached.')
          : (isFa ? 'برای درخواست کد جدید صبر کنید.' : 'Please wait before requesting another code.');
        return;
      }
      if (remote.data.error === 'OTP_DELIVERY_UNCONFIRMED' && remote.data.challenge_id) {
        startCooldown(60, phone);
        phoneChallenge = { phone, id: remote.data.challenge_id };
        document.querySelector('#verify-form').hidden = false;
        result.textContent = isFa ? 'نتیجهٔ ارسال کد نامشخص است. اگر کد را دریافت کردید وارد کنید؛ درخواست را تکرار نکنید.' : 'Code delivery is uncertain. Enter it if received; do not request it again.';
        return;
      }
      if (!remote.ok) {
        if (remote.status === 0 || remote.status >= 500) startCooldown(60, phone);
        result.textContent = remote.data.error === 'HUMAN_CHECK_FAILED'
          ? (isFa ? 'تأیید امنیتی را دوباره انجام دهید.' : 'Please complete the security check again.')
          : (isFa ? 'ارسال کد تأیید نشد. دستگاه منتخب و ارتباط آن را بررسی کنید.' : 'Code delivery was not confirmed. Check the selected device.');
        return;
      }
      startCooldown(60, phone);
      phoneChallenge = { phone, id: remote.data.challenge_id };
      document.querySelector('#verify-form').hidden = false;
      result.textContent = isFa ? 'درخواست کد ثبت شد. کد دریافتی را وارد کنید.' : 'Code requested. Enter the code you receive.';
    } finally { busy = false; updateCooldown(); }
  };
  document.querySelector('#verify-form').onsubmit = async (event) => {
    event.preventDefault();
    if (!phoneChallenge) return;
    const result = document.querySelector('#verify-result');
    const code = String(new FormData(event.currentTarget).get('code') || '');
    const remote = await customerApi('/api/v1/auth/phone/verify', '/api/local/auth/phone/verify', { method: 'POST', body: JSON.stringify({ phone: phoneChallenge.phone, challenge_id: phoneChallenge.id, code }) });
    if (!remote.ok) { result.textContent = isFa ? 'کد نادرست یا منقضی شده است.' : 'Invalid or expired code.'; return; }
    phoneChallenge = null;
    const state = readState(); state.user = remote.data.user; saveState(state);
    location.hash = remote.data.next === 'complete-profile' ? 'complete-profile' : 'dashboard';
  };
}

function setupJalaliPicker(root) {
  const form = root.querySelector('#profile-form');
  const year = form.elements.birth_year, month = form.elements.birth_month, day = form.elements.birth_day;
  const calendar = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', { timeZone:'UTC', year:'numeric', month:'numeric', day:'numeric' });
  const parts = date => Object.fromEntries(calendar.formatToParts(date).map(p => [p.type, Number(p.value)]));
  const currentYear = parts(new Date()).year;
  const number = new Intl.NumberFormat('fa-IR', { useGrouping:false });
  const months = ['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];
  const option = (value, label) => new Option(label, String(value));
  for (let y = currentYear; y >= 1279; y--) year.add(option(y, number.format(y)));
  months.forEach((name, i) => month.add(option(i+1, name)));
  function yearStart(y) {
    for (let d=18; d<=24; d++) {
      const date = new Date(Date.UTC(y+621, 2, d));
      const p = parts(date);
      if (p.year === y && p.month === 1 && p.day === 1) return date.getTime();
    }
    return NaN;
  }
  function updateDays() {
    const previous = day.value, m = Number(month.value), y = Number(year.value);
    const leap = y && (yearStart(y+1)-yearStart(y))/86400000 === 366;
    const count = !m ? 31 : m <= 6 ? 31 : m <= 11 ? 30 : !y || leap ? 30 : 29;
    day.replaceChildren(new Option('روز',''));
    for (let d=1; d<=count; d++) day.add(option(d, number.format(d)));
    if (Number(previous) <= count) day.value = previous;
  }
  year.addEventListener('change', updateDays);
  month.addEventListener('change', updateDays);
  updateDays();
}

function renderCompleteProfile(root) {
  const isFa = lang === 'fa';
  root.innerHTML = `<section class="auth"><div class="auth-card profile-card"><a class="brand" href="index.html"><span class="brand-mark">↗</span><span>SMSRelay</span></a><h1>${isFa ? 'تکمیل اطلاعات حساب' : 'Complete your profile'}</h1><p class="muted-text">${isFa ? 'برای فعال‌سازی حساب، مشخصات خود را تکمیل و ثبت کنید.' : 'Complete your details to activate your account.'}</p><form id="profile-form"><div class="profile-grid"><label>${isFa ? 'نام' : 'First name'}<input name="first_name" required maxlength="80" autocomplete="given-name"></label><label>${isFa ? 'نام خانوادگی' : 'Last name'}<input name="last_name" required maxlength="80" autocomplete="family-name"></label><label>${isFa ? 'نام پدر' : "Father's name"}<input name="father_name" required maxlength="80"></label>${isFa ? `<fieldset class="profile-wide jalali-picker"><legend>تاریخ تولد شمسی</legend><div class="jalali-fields"><label>روز<select name="birth_day" required><option value="">روز</option></select></label><label>ماه<select name="birth_month" required><option value="">ماه</option></select></label><label>سال<select name="birth_year" required><option value="">سال</option></select></label></div></fieldset>` : '<label>Date of birth<input name="birth_date" type="date" required></label>'}<label class="profile-wide">${isFa ? 'حوزهٔ فعالیت' : 'Area of work'}<input name="activity" required maxlength="160"></label></div><button class="btn" type="submit">${isFa ? 'ثبت اطلاعات و ورود به پنل' : 'Save and open dashboard'}</button><p class="muted-text" id="profile-result" role="status" aria-live="polite"></p></form><a class="logout" href="#login">${isFa ? 'خروج' : 'Sign out'}</a></div></section>`;
  if (isFa) setupJalaliPicker(root);
  document.querySelector('#profile-form').onsubmit = async (event) => {
    event.preventDefault();
    const form = event.currentTarget; const values = new FormData(form);
    const result = document.querySelector('#profile-result');
    const button = form.querySelector('button'); button.disabled = true;
    try {
      const profile = Object.fromEntries(['first_name', 'last_name', 'father_name', 'birth_date', 'activity'].map((key) => [key, values.get(key)]));
      if (isFa) profile.birth_date = ['birth_year','birth_month','birth_day'].map(key => String(values.get(key)).padStart(2,'0')).join('/');
      const saved = await customerApi('/api/v1/onboarding/profile', '/api/local/onboarding/profile', { method: 'PUT', body: JSON.stringify(profile) });
      if (!saved.ok) { result.textContent = isFa ? 'ثبت اطلاعات انجام نشد.' : 'Could not save your details.'; return; }
      const payload = saved.data;
      if (!payload.user?.profile_complete) { result.textContent = isFa ? 'اطلاعات هنوز کامل نیست.' : 'Your profile is still incomplete.'; return; }
      const state = readState(); state.user = payload.user; saveState(state); location.hash = 'dashboard';
    } finally { button.disabled = false; }
  };
}

function renderOverview(state) {
  const devices = state.devices?.length ? state.devices : (state.device ? [state.device] : []);
  return `<div class="stat-grid"><div class="stat"><span>${t('devices')}</span><b>${devices.length}</b><small>${t('deviceCount')}</small></div><div class="stat"><span>${t('send')}</span><b>${state.history.length}</b><small>${t('sentCount')}</small></div><div class="stat"><span>${t('status')}</span><b data-overview-presence>${escapeHtml(state.device ? devicePresenceText(state.device) : t('noDevice'))}</b><small data-overview-last-seen>${state.device ? escapeHtml(deviceLastSeenText(state.device)) : t('noDevice')}</small></div></div><div class="panel"><div class="panel-title"><h2>${t('quickStart')}</h2><a class="btn btn-small" href="#devices">${t('claim')}</a></div><div class="checklist"><p>① ${t('stepPower')}</p><p>② ${t('stepWifi')}</p><p>③ ${t('stepSend')}</p></div></div>`;
}

function renderDevices(state) {
  const devices = state.devices?.length ? state.devices : (state.device ? [state.device] : []);
  const claimPanel = `<div class="panel"><h2>${t('claimTitle')}</h2><p class="muted-text">${t(backendMode === 'production' ? 'claimTextProduction' : 'claimText')}</p><form id="claim-form" class="send-form"><label>Device ID<input name="deviceUid" minlength="8" maxlength="128" autocomplete="off" required></label><label>${t('claimCode')}<input name="claimCode" minlength="6" maxlength="64" autocomplete="one-time-code" required></label><button class="btn" type="submit">${t(backendMode === 'production' ? 'claimButtonProduction' : 'claimButton')}</button><p class="muted-text" id="claim-result" role="status" aria-live="polite"></p></form></div>`;
  if (!devices.length) return claimPanel; const rows = devices.map((device) => `<article class="device-card" data-device-presence-card="${escapeHtml(device.id || '')}"><div class="device-row"><span class="device-icon">⌁</span><div class="device-identity"><b>${escapeHtml(device.name)}</b><small>ESP32 · SIM800C · ${escapeHtml(device.device_uid || device.code || device.id || '')}</small>${presenceMarkup(device)}</div><button class="btn btn-small" type="button" data-device-ping data-device-id="${escapeHtml(device.id || '')}">${t('pingButton')}</button></div><p class="muted-text" data-device-ping-result role="status" aria-live="polite"></p></article>`).join('');
  return `<div class="panel"><div class="panel-title"><h2>${t('devices')}</h2></div><div class="device-list">${rows}</div><p class="muted-text">${backendMode === 'production' ? t('powerClarification') : t('claimSaved')}</p></div>${claimPanel}`;
}

function renderSend(state) {
  return `<div class="panel"><div class="local-banner"><b>${modeLabel()}</b><span>${backendMode === 'production' ? t('productionText') : t('sendText')}</span></div><div class="panel-title"><h2>${t('sendTitle')}</h2><a class="btn btn-small btn-ghost" href="/admin">${t('openAdmin')}</a></div><form id="local-send-form" class="send-form"><label>${t('to')}<input id="local-recipient" inputmode="tel" placeholder="+989..." required></label><label>${t('message')}<textarea id="local-message" rows="5" maxlength="512" required></textarea></label><button class="btn" type="submit">${backendMode === 'production' ? t('sendNow') : t('sendNow')}</button><p class="muted-text" id="local-send-result" role="status" aria-live="polite"></p></form></div>`;
}

function renderHistory(state) {
  if (!state.history.length) return `<div class="panel"><h2>${t('history')}</h2><div class="empty">${t('empty')}</div></div>`;
  const statusLabels = lang === 'fa'
    ? { queued: 'در صف backend', dispatched: 'پذیرش broker', submitted: 'ارسال به مودم', accepted: 'پذیرش مودم', delivered: 'تحویل تأییدشده', failed: 'ناموفق', unknown: 'نامشخص', local_queued: 'محلی' }
    : { queued: 'Backend queue', dispatched: 'Broker accepted', submitted: 'Submitted to modem', accepted: 'Modem accepted', delivered: 'Delivery confirmed', failed: 'Failed', unknown: 'Unknown', local_queued: 'Local' };
  const rows = state.history.slice().reverse().map((entry) => `<tr><td>${escapeHtml(new Date(entry.at).toLocaleString(lang === 'fa' ? 'fa-IR' : 'en-US'))}</td><td dir="ltr">${escapeHtml(entry.to)}</td><td>${escapeHtml(entry.text)}</td><td><span class="status amber">${escapeHtml(statusLabels[entry.status] || statusLabels.unknown)}</span></td></tr>`).join('');
  return `<div class="panel"><div class="panel-title"><h2>${t('history')}</h2></div><div class="table-wrap"><table><thead><tr><th>${t('date')}</th><th>${t('recipient')}</th><th>${t('message')}</th><th>${t('status')}</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
}

function createPreviewKey() { const bytes = crypto.getRandomValues(new Uint8Array(12)); return `local_${Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')}`; }
function readPendingSend() { try { return JSON.parse(sessionStorage.getItem(pendingSendKey) || 'null'); } catch { return null; } }
function writePendingSend(value) { try { sessionStorage.setItem(pendingSendKey, JSON.stringify(value)); } catch { /* the request still uses its in-memory idempotency key */ } }
function clearPendingSend() { try { sessionStorage.removeItem(pendingSendKey); } catch { /* ignore unavailable browser storage */ } }
async function sendFingerprint(payload) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(payload)));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
function renderApi(state) {
  if (backendMode === 'production') {
    const fa = lang === 'fa';
    const devices = (state.devices || []).filter(d=>['online','offline'].includes(d.status));
    return `<div class="panel"><h2>${fa ? 'کلیدهای سایت‌ها' : 'Website API keys'}</h2>
      <p>${fa ? 'برای هر سایت یک کلید با دسترسی به یک دستگاه بسازید.' : 'Create one device-scoped key per website.'}</p>
      <form id="site-key-form" class="send-form">
        <label>${fa ? 'نام سایت' : 'Website name'}<input name="name" required maxlength="120"></label>
        <label>${fa ? 'دستگاه' : 'Device'}<select name="device_id" required><option value="">—</option>
        ${devices.map(d=>`<option value="${escapeHtml(d.id)}">${escapeHtml(d.name)}</option>`).join('')}</select></label>
        <button class="btn" type="submit">${fa ? 'ساخت کلید' : 'Create key'}</button>
      </form><p id="site-key-result" role="status"></p><code id="new-site-key" dir="ltr"></code>
      <button type="button" class="btn btn-small" id="copy-site-key" hidden>${fa ? 'کپی کلید' : 'Copy key'}</button>
      <div id="site-key-list"></div></div>`;
  }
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
  for (const pingButton of document.querySelectorAll('[data-device-ping]')) pingButton.onclick = async () => {
    const result = pingButton.closest('.device-card')?.querySelector('[data-device-ping-result]');
    const deviceId = pingButton.dataset.deviceId;
    if (!result) return;
    if (!deviceId) { result.textContent = t('pingUnsupported'); return; }
    pingButton.disabled = true;
    try {
      const remote = await customerApi('/api/v1/devices/ping', '/api/local/devices/ping', {
        method: 'POST', body: JSON.stringify({ device_id: deviceId }),
      });
      if (remote.mode !== 'production') { result.textContent = t('pingUnsupported'); return; }
      if (!remote.ok) { result.textContent = remote.uncertain ? t('pingUnknown') : t('authError'); return; }
      result.textContent = t('pingQueued');
      const commandId = encodeURIComponent(remote.data.command_id);
      const encodedDeviceId = encodeURIComponent(deviceId);
      for (let attempt = 0; attempt < 10; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        const status = await customerApi(`/api/v1/devices/ping-status?command_id=${commandId}&device_id=${encodedDeviceId}`, '/api/local/devices/ping-status');
        if (!status.ok) { result.textContent = status.uncertain ? t('pingUnknown') : t('pingWaiting'); return; }
        if (status.data.device_received) {
          result.textContent = t('pingReceived');
          await refreshDevicePresence();
          return;
        }
        if (status.data.status === 'unknown') { result.textContent = t('pingUnknown'); return; }
      }
      result.textContent = t('pingWaiting');
    } finally { pingButton.disabled = false; }
  };
  const claimForm = document.querySelector('#claim-form');
  if (claimForm) claimForm.onsubmit = async (event) => {
    event.preventDefault();
    const values = new FormData(claimForm);
    const code = String(values.get('claimCode') || '').trim();
    const deviceUid = String(values.get('deviceUid') || '').trim();
    const result = document.querySelector('#claim-result');
    if (code.length < 6) { result.textContent = t('claimValid'); return; }
    const remote = await customerApi('/api/v1/devices/claim', '/api/local/devices/claim', { method: 'POST', body: JSON.stringify({ device_uid: deviceUid, claim_code: code, code, name: 'SMSRelay prototype' }) });
    if (remote.available && !remote.ok) { result.textContent = lang === 'fa' ? 'ثبت انجام نشد. شناسه، کد و اعتبار آن را بررسی کنید.' : 'Check device ID and code validity.'; return; }
    state.device = remote.ok ? remote.data.device : { name: 'SMSRelay prototype', code: code.slice(0, 16), device_uid: deviceUid, claimedAt: new Date().toISOString() };
    state.devices = [state.device, ...(state.devices || []).filter(d => d.id !== state.device.id)];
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
    const button = sendForm.querySelector('button[type="submit"]');
    const deviceId = state.device?.id || '';
    const requestBody = { to, text, device_id: deviceId };
    const fingerprint = await sendFingerprint(requestBody);
    const pending = readPendingSend();
    if (pending && pending.fingerprint !== fingerprint) {
      result.textContent = t('requestUnknown');
      return;
    }
    const idempotencyKey = pending?.idempotencyKey || `web-${crypto.randomUUID()}`;
    writePendingSend({ idempotencyKey, fingerprint });
    sendForm.dataset.idempotencyKey = idempotencyKey;
    if (button) button.disabled = true;
    let remote;
    try {
      remote = await customerApi('/api/v1/messages', '/api/local/messages', {
        method: 'POST',
        body: JSON.stringify({ ...requestBody, idempotency_key: idempotencyKey }),
      });
    } finally { if (button) button.disabled = false; }
    if (remote.mode === 'production' && !remote.ok) {
      if (remote.uncertain) result.textContent = t('requestUnknown');
      else { clearPendingSend(); delete sendForm.dataset.idempotencyKey; result.textContent = t('authError'); }
      return;
    }
    if (remote.mode === 'production' && remote.ok) {
      clearPendingSend();
      state.history.unshift({ at: remote.data.message?.created_at || new Date().toISOString(), to, text, status: remote.data.message?.status || 'queued' });
      saveState(state);
      sendForm.reset();
      delete sendForm.dataset.idempotencyKey;
      result.textContent = t('queuedServer');
      await syncRemoteState();
      return;
    }
    clearPendingSend();
    state.history.push({ at: new Date().toISOString(), to, text, status: remote.data.message?.status || 'local_queued' });
    saveState(state); result.textContent = t('localSaved'); sendForm.reset(); delete sendForm.dataset.idempotencyKey;
  };
  const settingsForm = document.querySelector('#settings-form');
  if (settingsForm) settingsForm.onsubmit = async (event) => {
    event.preventDefault(); const values = new FormData(settingsForm); const remote = await customerApi('/api/v1/profile', '/api/local/profile', { method: 'PUT', body: JSON.stringify({ name: values.get('name'), email: values.get('email') }) });
    if (remote.available && !remote.ok) { document.querySelector('#settings-result').textContent = t('authError'); return; }
    state.user = remote.ok ? remote.data.user : { name: values.get('name'), email: values.get('email') }; saveState(state);
    document.querySelector('#settings-result').textContent = t('localSaved');
  };
  const siteKeyForm = document.querySelector('#site-key-form');
  if (siteKeyForm) {
    const fa = lang === 'fa';
    const output = document.querySelector('#site-key-result');
    const secret = document.querySelector('#new-site-key');
    const copyKey = document.querySelector('#copy-site-key');
    async function refreshKeys() {
      const {ok,data} = await customerApi('/api/v1/api-keys','/api/local/api-keys');
      const list = document.querySelector('#site-key-list');
      if (!list) return;
      if (!ok) { list.textContent = fa ? 'دریافت کلیدها ناموفق بود.' : 'Unable to load keys.'; return; }
      list.replaceChildren();
      for (const key of data.keys) {
        const row = document.createElement('p');
        row.textContent = key.name + ' · ' + key.key_prefix + ' · ' + (key.revoked_at ? (fa?'لغوشده':'Revoked') : (fa?'فعال':'Active'));
        if (!key.revoked_at) {
          const button = document.createElement('button');
          button.className = 'btn btn-small btn-ghost';
          button.textContent = fa?'لغو دسترسی':'Revoke';
          button.onclick = async () => {
            if (!confirm(fa?'دسترسی این سایت لغو شود؟':'Revoke this website key?')) return;
            const result = await customerApi('/api/v1/api-keys/revoke','/api/local/api-keys', {method:'POST',body:JSON.stringify({id:key.id})});
            output.textContent = result.ok ? (fa?'دسترسی لغو شد.':'Key revoked.') : (fa?'لغو ناموفق بود.':'Revocation failed.');
            await refreshKeys();
          };
          row.append(' ',button);
        }
        list.append(row);
      }
    }
    void refreshKeys();
    siteKeyForm.onsubmit = async event => {
      event.preventDefault();
      const button = siteKeyForm.querySelector('button');
      if (button.disabled) return;
      button.disabled = true; secret.textContent = ''; copyKey.hidden = true;
      try {
        const values = new FormData(siteKeyForm);
        const result = await customerApi('/api/v1/api-keys','/api/local/api-keys', {method:'POST',
          body:JSON.stringify({name:values.get('name'),device_id:values.get('device_id')})});
        if (!result.ok || !result.data.key) { output.textContent = fa?'ساخت کلید ناموفق بود.':'Key creation failed.'; return; }
        secret.textContent = result.data.key;
        copyKey.hidden = false;
        output.textContent = fa?'کلید را اکنون کپی و امن نگهداری کنید. فقط یک بار نمایش داده می‌شود.':'Copy and securely store this key now. It is shown once.';
        await refreshKeys();
      } finally { button.disabled = false; }
    };
    copyKey.onclick = async () => {
      try {
        await navigator.clipboard.writeText(secret.textContent);
        copyKey.textContent = fa ? 'کپی شد ✓' : 'Copied ✓';
      } catch {
        copyKey.textContent = fa ? 'کپی ناموفق بود' : 'Copy failed';
      }
      clearTimeout(copyKey.copyTimer);
      copyKey.copyTimer = setTimeout(() => { copyKey.textContent = fa ? 'کپی کلید' : 'Copy key'; }, 2500);
    };
  }
  const generate = document.querySelector('[data-generate-key]');
  if (generate) generate.onclick = async () => {
    const remote = await customerApi('/api/v1/api-keys', '/api/local/api-keys', { method: 'POST', body: JSON.stringify({ name: 'Web dashboard key' }) });
    if (remote.mode === 'production' && !remote.ok) { document.querySelector('#api-result').textContent = t('authError'); return; }
    state.apiKey = remote.ok ? remote.data.key : createPreviewKey(); saveState(state); app();
  };
  const copy = document.querySelector('[data-copy-key]');
  if (copy) copy.onclick = async () => { await navigator.clipboard?.writeText(state.apiKey); document.querySelector('#api-result').textContent = t('copied'); };
  if (route === 'login' || route === 'register') return;
}

function app() {
  clearInterval(presenceTimer);
  const root = document.querySelector('#app-root');
  if (root) {
    const route = location.hash.slice(1) || 'login';
    const state = readState();
    if (state.user?.profile_complete === false && !['login', 'register', 'complete-profile'].includes(route)) { location.hash = 'complete-profile'; return; }
    if (['login', 'register'].includes(route)) renderAuth(root, route);
    else if (route === 'complete-profile') renderCompleteProfile(root);
    else renderDashboard(root, route);
    if (!['login', 'register'].includes(route)) syncRemoteState().then((synced) => {
      if (!synced || !root.isConnected) return;
      const current = location.hash.slice(1);
      if (current === 'complete-profile') renderCompleteProfile(root);
      else if (readState().user?.profile_complete !== false) renderDashboard(root, current);
      setLang(); scheduleDevicePresenceRefresh();
    });
  }
  setLang();
}

async function detectBackend() {
  const health = await localApi('/api/v1/health');
  if (health.status !== 404) productionApiConfirmed = true;
  const nextMode = productionApiConfirmed ? 'production' : 'local';
  if (nextMode !== backendMode) {
    if (nextMode === 'production') enterProductionMode();
    else backendMode = nextMode;
    app();
  }
}

window.addEventListener('hashchange', app);
app();
void detectBackend();
