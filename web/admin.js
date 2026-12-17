const translations = {
  fa: {
    title: 'پنل مدیریت و تست SMSRelay', login: 'ورود مدیر', username: 'نام کاربری', password: 'رمز عبور',
    signIn: 'ورود امن', loginFailed: 'ورود ناموفق بود. اطلاعات را بررسی کنید.',
    unavailable: 'سرویس پنل در دسترس نیست. کمی بعد دوباره تلاش کنید.',
    logout: 'خروج', testTitle: 'تست واقعی پیامک',
    adminOnly: 'این بخش فقط برای مدیر فنی است و پیامک واقعی از سیم‌کارت دستگاه ارسال می‌کند.',
    broker: 'اتصال MQTT/TLS', connected: 'متصل', disconnected: 'قطع',
    device: 'وضعیت دستگاه', unknown: 'هنوز پیامی از دستگاه نرسیده است.', deviceOnline: 'آنلاین و متصل به سرور', deviceOffline: 'آفلاین یا ارتباط قطع است',
    testDevice: 'دستگاه برای آزمون', noTestDevices: 'هنوز دستگاهی برای آزمون مجاز نشده است. شناسه را در بخش افزودن وارد کنید.', deviceContact: 'آخرین ارتباط', deviceNeverSeen: 'هنوز ارتباطی ثبت نشده', targetDevice: 'دستگاه انتخاب‌شده', deviceStatusNote: 'برای دیدن وضعیت و آزمون، یک دستگاه انتخاب کنید. پیامک از سیم‌کارت همان دستگاه فرستاده می‌شود.',
    manageDevices: 'مدیریت دستگاه‌های آزمون', factoryDeviceNote: 'دستگاه باید اعتبارنامه و دسترسی MQTT اختصاصی داشته باشد. برای دستگاه مشتری، اجازهٔ مالک را علامت بزنید. مالکیت دستگاه حفظ می‌شود.',
    deviceUidLabel: 'شناسهٔ دستگاه (UID)', deviceUidPlaceholder: 'esp32-0123456789ab', addDevice: 'افزودن دستگاه', removeDevice: 'حذف از آزمون',
    deviceAddSuccess: 'دستگاه اضافه شد. برای آزمون آن را از فهرست دستگاه‌ها انتخاب کنید.', deviceRemoveSuccess: 'دستگاه از دسترسی آزمون حذف شد.',
    selectDevice: 'یک دستگاه انتخاب کنید', customerTest: 'آزمون دستگاه مشتری',
    customerTestConsent: 'با اجازهٔ مالک، آزمون مدیریتی این دستگاه ثبت‌شده را فعال می‌کنم.',
    customerNotAvailable: 'دستگاه مشتری ثبت‌شده و فعال پیدا نشد.',
    deviceAuthorizationChanged: 'مجوز دستگاه تغییر کرده است. پیامک ارسال نشد.',
    deviceCredentialsNotReady: 'اعتبارنامهٔ اختصاصی این دستگاه هنوز روی سرور ثبت نشده است.',
    deviceAclNotReady: 'دسترسی MQTT این دستگاه کامل نیست. ابتدا دستگاه را برای اتصال به سرور آماده کنید.',
    customerDeviceProtected: 'دستگاه مشتری را نمی‌توان به فهرست آزمون کارخانه اضافه کرد.',
    deviceAlreadyAllowed: 'این دستگاه از قبل در فهرست آزمون است.', deviceNotAllowed: 'این دستگاه در فهرست آزمون نیست.',
    deviceListFull: 'ظرفیت فهرست آزمون پر شده است.', deviceChangeBusy: 'در حال به‌روزرسانی فهرست دستگاه‌هاست؛ کمی صبر کنید.',
    activeTestBlocksDeviceChange: 'تا پایان آزمون فعال، فهرست دستگاه‌ها تغییر نمی‌کند.', deviceManagerUnavailable: 'مدیریت دستگاه‌ها موقتاً در دسترس نیست. دوباره وضعیت را بررسی کنید.',
    invalidDeviceUid: 'شناسه باید به شکل esp32- و ۱۲ رقم کوچک انگلیسی باشد.', deviceOperationFailed: 'تغییر دستگاه انجام نشد. وضعیت فهرست را دوباره بررسی کنید.',
    confirmRemoveDevice: 'این دستگاه از فهرست آزمون حذف شود؟ حساب مشتری و مالکیت دستگاه تغییر نمی‌کند.',
    recipient: 'شماره مقصد تست', message: 'متن پیامک', invalidRecipient: 'شماره موبایل ایران را درست وارد کنید.',
    siteDeviceTitle: 'دستگاه پیامک‌های سایت', siteDeviceSave: 'ذخیره دستگاه', siteDeviceSaved: 'شناسه دستگاه ذخیره شد.',
    siteDeviceNote: 'دستگاه پیش‌فرض سایت را از دستگاه‌های مجاز انتخاب کنید. ارسال خودکار پیامک‌های سایت هنوز فعال نشده است.',
    siteDeviceError: 'ذخیره شناسه انجام نشد. وضعیت دستگاه را بررسی کنید.', noSiteDevice: 'انتخاب نشده',
    readiness: 'اگر دستگاه قطع باشد، درخواست تا ۲۴ ساعت در صف می‌ماند و پس از اتصال ارسال می‌شود. تا پیش از تحویل فرمان می‌توانید آن را لغو کنید.',
    attemptInfo: 'هر بار ارسال، فرمان تازه‌ای با شناسهٔ مستقل می‌سازد. پنل هیچ پیامکی را خودکار تکرار نمی‌کند.',
    unknownWarning: 'تلاش قبلی نتیجهٔ نامشخص دارد و ممکن است پیام آن دیرتر برسد. ارسال تازه می‌تواند پیامک دیگری ایجاد کند.',
    receipt: 'پذیرش مودم به‌معنی رسیدن SMS نیست؛ دریافت روی گوشی را جداگانه بررسی کنید.',
    confirmCheck: 'مقصد و متن را بررسی کردم و ارسال این پیامک واقعی هنگام اتصال دستگاه را تأیید می‌کنم.',
    confirmUnknownCheck: 'می‌دانم نتیجهٔ ارسال قبلی نامشخص است و ممکن است پیامش برسد؛ این ارسال تازه می‌تواند پیامک تکراری بسازد. مقصد و متن را بررسی کردم و ادامه می‌دهم.',
    send: 'ثبت و ارسال پیامک', disabled: 'برای ثبت درخواست، مقصد و متن را بررسی کنید و چک‌باکس را علامت بزنید.',
    waiting_device: 'در صف؛ منتظر اتصال و پاسخ زندهٔ دستگاه. پیامک هنوز به دستگاه فرستاده نشده است.',
    expired: 'مهلت انتظار تمام شد؛ پیامک به دستگاه فرستاده نشد.', cancelled: 'درخواست پیش از ارسال لغو شد.',
    cancel: 'لغو درخواست در صف', cancelFailed: 'لغو تأیید نشد؛ وضعیت را بررسی کنید. فرمانِ تحویل‌شده قابل لغو نیست.', queueExpiry: 'مهلت انتظار تا',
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
    testDevice: 'Device to test', noTestDevices: 'No device is approved for testing yet. Enter its UID in the add section.', deviceContact: 'Last contact', deviceNeverSeen: 'No contact recorded yet', targetDevice: 'Selected device', deviceStatusNote: 'Select a device to see its status and test it. Each SMS uses the selected device SIM.',
    manageDevices: 'Manage test devices', factoryDeviceNote: 'The device needs its own MQTT credential and access rules. For a customer device, confirm the owner’s permission. Ownership remains unchanged.',
    deviceUidLabel: 'Device ID (UID)', deviceUidPlaceholder: 'esp32-0123456789ab', addDevice: 'Add device', removeDevice: 'Remove from testing',
    deviceAddSuccess: 'Device added. Select it from the device list to test it.', deviceRemoveSuccess: 'Device removed from test access.',
    selectDevice: 'Select a device', customerTest: 'Customer device test',
    customerTestConsent: 'I have the owner’s permission to enable administrative testing for this registered device.',
    customerNotAvailable: 'An active registered customer device was not found.',
    deviceAuthorizationChanged: 'Device authorization changed. The SMS was not sent.',
    deviceCredentialsNotReady: 'This device does not yet have its own MQTT credential on the server.',
    deviceAclNotReady: 'This device’s MQTT access is incomplete. Prepare the device for server connection first.',
    customerDeviceProtected: 'A customer-owned device cannot be added to the factory-test list.',
    deviceAlreadyAllowed: 'This device is already on the test list.', deviceNotAllowed: 'This device is not on the test list.',
    deviceListFull: 'The factory-test list is full.', deviceChangeBusy: 'The device list is updating. Please wait.',
    activeTestBlocksDeviceChange: 'The device list cannot change while a test is active.', deviceManagerUnavailable: 'Device management is temporarily unavailable. Refresh and try again.',
    invalidDeviceUid: 'Use esp32- followed by 12 lowercase hexadecimal characters.', deviceOperationFailed: 'The device list could not be updated. Refresh and check its current state.',
    confirmRemoveDevice: 'Remove this device from admin testing? Its customer account and ownership will not change.',
    recipient: 'Test destination number', message: 'SMS message', invalidRecipient: 'Enter a valid Iranian mobile number.',
    siteDeviceTitle: 'Site SMS device', siteDeviceSave: 'Save device', siteDeviceSaved: 'Device saved.',
    siteDeviceNote: 'Select an authorized device as the site default. Automatic site SMS is not active yet.',
    siteDeviceError: 'The device could not be saved. Check its status.', noSiteDevice: 'Not selected',
    readiness: 'If the device is disconnected, the request waits for up to 24 hours and sends after reconnection. You can cancel it before dispatch.',
    attemptInfo: 'Each send creates a new command with its own identifier. The panel never retries an SMS automatically.',
    unknownWarning: 'A previous attempt has an unknown outcome and its message may arrive later. A new send can create another SMS.',
    receipt: 'Modem acceptance does not prove delivery; verify receipt on the phone separately.',
    confirmCheck: 'I reviewed the destination and message and confirm sending this real SMS when the device connects.',
    confirmUnknownCheck: 'The previous result is unknown and its SMS may still arrive; this new send could create a duplicate. I checked the destination and message and want to continue.',
    send: 'Queue and send SMS', disabled: 'Review the destination and message and check the confirmation box.',
    waiting_device: 'Queued; waiting for a live device response. The SMS command has not been dispatched.',
    expired: 'The waiting period expired; the SMS was not dispatched.', cancelled: 'The request was cancelled before dispatch.',
    cancel: 'Cancel queued request', cancelFailed: 'Cancellation was not confirmed. Check the status; a dispatched command cannot be cancelled.', queueExpiry: 'Waiting deadline',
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
    sendFailed: 'This attempt could not be confirmed. Check its status and do not repeat an uncertain request.',
    sessionExpired: 'Your session expired. Sign in again.',
  },
};

// Render only fixed explanations, never raw modem responses or untrusted codes.
const modemFailureText = {
  DEVICE_AUTHORIZATION_CHANGED: ['مجوز آزمون دستگاه تغییر کرده است. پیامک ارسال نشد.', 'Device test authorization changed. The SMS was not sent.'],
  MODEM_OUTCOME_UNKNOWN: ['دستگاه به مرحلهٔ ارسال رسید، اما نتیجهٔ قطعی مودم ثبت نشد. گزارش قدیمی جزئیات بیشتری ندارد.', 'The device reached submission, but no definite modem result was recorded. This older report has no further detail.'],
  MODEM_TIMEOUT_NO_CMGS: ['در مهلت مقرر، تأیید ارسال از مودم دریافت نشد؛ نتیجه نامشخص است.', 'No modem submission acknowledgement arrived within the timeout; the outcome is unknown.'],
  MODEM_TIMEOUT_FINAL_OK: ['شناسهٔ ارسال از مودم دریافت شد، ولی پایان پاسخ نرسید؛ نتیجه هنوز قطعی نیست.', 'The modem returned a submission reference, but its final response did not arrive; the outcome remains uncertain.'],
  MODEM_OK_WITHOUT_CMGS: ['پاسخ مودم ناقص بود؛ شناسهٔ تأیید ارسال دریافت نشد.', 'The modem response was incomplete: no submission reference was received.'],
  MODEM_RX_OVERFLOW: ['پاسخ مودم از ظرفیت پردازش بیشتر بود؛ نتیجهٔ ارسال مشخص نیست.', 'The modem response exceeded the parser capacity; the submission outcome is unknown.'],
  MODEM_INVALID_RESPONSE: ['پاسخ مودم با قالب مورد انتظار مطابقت نداشت.', 'The modem response did not match the expected format.'],
  MODEM_IO_FAILURE: ['ارتباط با مودم پس از شروع ارسال خطا داد؛ نتیجه مشخص نیست.', 'Communication with the modem failed after submission began; the outcome is unknown.'],
  MODEM_SEND_INTERRUPTED: ['پردازش پس از شروع ارسال قطع شد؛ نتیجه از سابقهٔ دستگاه بازیابی شده و پیام تکرار نشده است.', 'Processing was interrupted after submission began. The device recovered this result from its journal without resending.'],
  MODEM_PARTIAL_UNKNOWN: ['بخشی از پیام توسط مودم پذیرفته شد، اما نتیجهٔ همهٔ بخش‌ها مشخص نیست.', 'The modem accepted part of the message, but not all segment outcomes are known.'],
  MODEM_CLEANUP_FAILED: ['تأیید بخش‌ها دریافت شد، ولی بستن ارتباط مودم خطا داد؛ تحویل به گوشی تأیید نشده است.', 'Segment acknowledgements arrived, but modem cleanup failed. Handset delivery is not verified.'],
  AT_PREFLIGHT_FAILED: ['بررسی آماده‌بودن مودم پیش از ارسال ناموفق بود.', 'The modem readiness check failed before submission.'],
};

function modemFailureDescription(code) {
  return Object.hasOwn(modemFailureText, code || '') ? modemFailureText[code][language === 'fa' ? 0 : 1] : '';
}

let language = localStorage.getItem('smsrelay-admin-lang') === 'en' ? 'en' : 'fa';
let csrfToken = '';
let currentStatus = null;
let pollTimer = null;
let refreshInFlight = false;
let sessionGeneration = 0;
let sending = false;
let cancelling = false;
let submissionUncertain = false;
let pendingRequestId = '';
let statusAvailable = false;
let selectedTestDeviceUid = '';
const root = document.querySelector('#admin-root');
const t = (key) => translations[language][key] || key;

document.addEventListener('click', (event) => {
  if (!event.target.closest('[data-lang-toggle]')) return;
  const draft = document.querySelector('#admin-message')?.value;
  const recipientDraft = document.querySelector('#admin-recipient')?.value;
  const deviceUidDraft = document.querySelector('#admin-add-device-uid')?.value;
  language = language === 'fa' ? 'en' : 'fa';
  localStorage.setItem('smsrelay-admin-lang', language);
  document.documentElement.lang = language;
  document.documentElement.dir = language === 'fa' ? 'rtl' : 'ltr';
  void render().then(() => {
    const message = document.querySelector('#admin-message');
    if (message && draft !== undefined) message.value = draft;
    const recipient = document.querySelector('#admin-recipient');
    if (recipient && recipientDraft !== undefined) recipient.value = recipientDraft;
    const deviceUid = document.querySelector('#admin-add-device-uid');
    if (deviceUid && deviceUidDraft !== undefined) deviceUid.value = deviceUidDraft;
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
  selectedTestDeviceUid = '';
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
    const detail = modemFailureDescription(attempt.resultErrorCode);
    return `<li><div><b>${escapeHtml(statusText(attempt.status))}</b><time>${escapeHtml(time)}</time></div><small dir="ltr">${escapeHtml(attempt.deviceUid || '')}</small><p dir="auto">${escapeHtml(attempt.message)}</p>${detail ? `<p class="admin-muted">${escapeHtml(detail)}</p>` : ''}</li>`;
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
      <div class="admin-status-grid">
        <div class="admin-status-item"><span>${t('broker')}</span><b id="admin-broker-status"></b></div>
        <div id="admin-device-status-card" class="admin-status-item" hidden><span>${t('device')}</span><div class="admin-device-presence"><b id="admin-device-status" class="is-unknown"></b><small id="admin-device-last-seen"></small><small>${t('targetDevice')}: <code id="admin-device-uid" dir="ltr"></code></small></div></div>
      </div>
      <div class="admin-test-info">
        <label>${t('testDevice')}<select id="admin-device-select"><option value="">${t('selectDevice')}</option></select></label>
        <p id="admin-no-test-devices" class="admin-muted" role="status" hidden>${t('noTestDevices')}</p>
        <label>${t('recipient')}<input id="admin-recipient" type="tel" dir="ltr" inputmode="tel" autocomplete="off" required value="${escapeAttribute(status.testDestination || '')}"></label>
        <label>${t('message')}<textarea id="admin-message" rows="4" maxlength="512" required>${escapeHtml(status.message)}</textarea></label>
      </div>
      <section class="admin-device-management" aria-labelledby="admin-site-device-title">
        <h2 id="admin-site-device-title">${t('siteDeviceTitle')}</h2>
        <p class="admin-muted">${t('siteDeviceNote')}</p>
        <form id="admin-site-device-form" class="admin-device-add-form">
          <label>${t('deviceUidLabel')}<select id="admin-site-device-select"><option value="">${t('noSiteDevice')}</option></select></label>
          <button class="btn" type="submit">${t('siteDeviceSave')}</button>
        </form>
        <p id="admin-site-device-status" class="admin-action-status" role="status" aria-live="polite"></p>
      </section>
      <section class="admin-device-management" aria-labelledby="admin-device-management-title">
        <h2 id="admin-device-management-title">${t('manageDevices')}</h2>
        <ul id="admin-factory-device-list" class="admin-factory-device-list"></ul>
        <form id="admin-add-device-form" class="admin-device-add-form">
          <label>${t('deviceUidLabel')}<input id="admin-add-device-uid" name="deviceUid" type="text" dir="ltr" placeholder="${t('deviceUidPlaceholder')}" pattern="esp32-[0-9a-f]{12}" minlength="18" maxlength="18" autocomplete="off" autocapitalize="none" spellcheck="false" required></label>
          <label class="admin-check admin-customer-consent"><input name="customerTest" type="checkbox"><span>${t('customerTestConsent')}</span></label>
          <button id="admin-add-device" class="btn" type="submit">${t('addDevice')}</button>
        </form>
        <p id="admin-device-management-status" class="admin-action-status" role="status" aria-live="polite"></p>
      </section>
      <div id="admin-unknown-warning" class="admin-notice caution" hidden><b>${t('unknownWarning')}</b></div>
      <div class="admin-confirm">
        <label class="admin-check"><input id="admin-send-confirm" type="checkbox"><span id="admin-confirm-label">${status.hasUnknownAttempts ? t('confirmUnknownCheck') : t('confirmCheck')}</span></label>
        <button id="admin-send-test" class="btn" type="button">${t('send')}</button>
      </div>
      <p id="admin-action-status" class="admin-action-status" role="status" aria-live="polite"></p>
      <section class="admin-job" aria-live="polite">
        <h2>${t('testTitle')}</h2>
        <p id="admin-job-status">${status.job ? statusText(status.job.status) : t('consumed')}</p>
        <p id="admin-modem-detail" class="admin-muted" hidden></p>
        <p id="admin-queue-expiry" class="admin-muted" hidden></p>
        <button id="admin-cancel" class="btn btn-small btn-ghost" type="button" hidden>${t('cancel')}</button>
      </section>
      <section class="admin-history-section">
        <h2>${t('history')}</h2>
        <div id="admin-attempt-history">${renderAttemptHistory(status.attempts)}</div>
      </section>
    </section>`;
  document.querySelector('#admin-send-test').addEventListener('click', sendTest);
  document.querySelector('#admin-cancel').addEventListener('click', cancelQueued);
  document.querySelector('#admin-send-confirm').addEventListener('change', updateSendButton);
  document.querySelector('#admin-device-select').addEventListener('change', (event) => {
    selectedTestDeviceUid = event.currentTarget.value;
    document.querySelector('#admin-send-confirm').checked = false;
    updateDashboardStatus(currentStatus);
  });
  document.querySelector('#admin-add-device-form').addEventListener('submit', addFactoryDevice);
  document.querySelector('#admin-site-device-form').addEventListener('submit', saveSiteDevice);
  document.querySelector('#admin-factory-device-list').addEventListener('click', (event) => {
    const button = event.target.closest('[data-remove-device]');
    if (button) void removeFactoryDevice(button.dataset.removeDevice);
  });
  document.querySelector('#admin-message').addEventListener('input', updateSendButton);
  document.querySelector('#admin-recipient').addEventListener('input', updateSendButton);
  document.querySelector('#admin-logout').addEventListener('click', logout);
  updateDashboardStatus(status);
}

function updateDashboardStatus(status) {
  const previousHasUnknown = currentStatus?.hasUnknownAttempts === true;
  const hasUnknown = status.hasUnknownAttempts === true;
  const confirmation = document.querySelector('#admin-send-confirm');
  if (currentStatus && previousHasUnknown !== hasUnknown && confirmation) confirmation.checked = false;
  currentStatus = status;
  csrfToken = status.csrfToken;
  statusAvailable = true;
  const broker = document.querySelector('#admin-broker-status');
  broker.textContent = status.brokerConnected ? t('connected') : t('disconnected');
  broker.className = status.brokerConnected ? 'is-online' : 'is-offline';
  const device = document.querySelector('#admin-device-status');
  const lastSeen = document.querySelector('#admin-device-last-seen');
  const selector = document.querySelector('#admin-device-select');
  const devices = status.testDevices || [];
  const siteSelector = document.querySelector('#admin-site-device-select');
  if (siteSelector) {
    siteSelector.innerHTML = `<option value="">${escapeHtml(t('noSiteDevice'))}</option>` +
      devices.map((item) => `<option value="${escapeAttribute(item.uid)}">${escapeHtml(item.uid)}</option>`).join('');
    if (document.activeElement !== siteSelector) siteSelector.value = status.siteDeviceUid || '';
  }
  if (!devices.some((item) => item.uid === selectedTestDeviceUid)) selectedTestDeviceUid = '';
  if (selector) {
    selector.innerHTML = `<option value="">${escapeHtml(t('selectDevice'))}</option>` + devices.map((item) => `<option value="${escapeAttribute(item.uid)}">${escapeHtml(item.uid)}${item.customerTest ? ' · ' + escapeHtml(t('customerTest')) : ''}</option>`).join('');
    selector.value = selectedTestDeviceUid;
    selector.disabled = devices.length === 0;
  }
  const factoryList = document.querySelector('#admin-factory-device-list');
  if (factoryList) {
    factoryList.innerHTML = devices.length
      ? devices.map((item) => `<li><div><code dir="ltr">${escapeHtml(item.uid)}</code>${item.customerTest ? `<span>${escapeHtml(t('customerTest'))}</span>` : ''}</div><button class="btn btn-small btn-ghost" type="button" data-remove-device="${escapeAttribute(item.uid)}">${t('removeDevice')}</button></li>`).join('')
      : `<li class="admin-empty">${t('noTestDevices')}</li>`;
  }
  const noTestDevices = document.querySelector('#admin-no-test-devices');
  if (noTestDevices) noTestDevices.hidden = devices.length > 0;
  const selectedUid = selectedTestDeviceUid;
  const selectedDevice = devices.find((item) => item.uid === selectedUid);
  const deviceCard = document.querySelector('#admin-device-status-card');
  if (deviceCard) deviceCard.hidden = !selectedDevice;
  const currentDeviceStatus = selectedDevice?.reachability || 'unknown';
  device.textContent = selectedDevice ? deviceText(currentDeviceStatus) : '';
  device.className = currentDeviceStatus === 'online' ? 'is-online'
    : currentDeviceStatus === 'offline' ? 'is-offline' : 'is-unknown';
  if (lastSeen) lastSeen.textContent = selectedDevice ? deviceContactText(selectedDevice.lastSeenAt) : '';
  const selectedUidNode = document.querySelector('#admin-device-uid');
  if (selectedUidNode) selectedUidNode.textContent = selectedUid || '';
  document.querySelector('#admin-job-status').textContent = status.job
    ? statusText(status.job.status) : t('consumed');
  const modemDetail = document.querySelector('#admin-modem-detail');
  modemDetail.textContent = modemFailureDescription(status.job?.resultErrorCode);
  modemDetail.hidden = !modemDetail.textContent;
  const waiting = status.job?.status === 'waiting_device';
  const cancel = document.querySelector('#admin-cancel');
  cancel.hidden = !waiting;
  cancel.disabled = cancelling || !statusAvailable;
  const expiry = document.querySelector('#admin-queue-expiry');
  const deadline = Date.parse(status.job?.queueExpiresAt || '');
  expiry.hidden = !waiting || !Number.isFinite(deadline);
  if (!expiry.hidden) expiry.textContent = `${t('queueExpiry')}: ${new Intl.DateTimeFormat(language === 'fa' ? 'fa-IR' : 'en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(deadline))}`;
  document.querySelector('#admin-unknown-warning').hidden = !hasUnknown;
  document.querySelector('#admin-confirm-label').textContent = hasUnknown ? t('confirmUnknownCheck') : t('confirmCheck');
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

function deviceManagementDescription(code) {
  const keys = {
    DEVICE_CREDENTIALS_NOT_READY: 'deviceCredentialsNotReady',
    DEVICE_ACL_NOT_READY: 'deviceAclNotReady',
    CUSTOMER_DEVICE_CANNOT_BE_FACTORY_TESTED: 'customerDeviceProtected',
    DEVICE_ALREADY_ALLOWED: 'deviceAlreadyAllowed',
    DEVICE_NOT_ALLOWED: 'deviceNotAllowed',
    DEVICE_ALLOWLIST_FULL: 'deviceListFull',
    DEVICE_CHANGE_IN_PROGRESS: 'deviceChangeBusy',
    ACTIVE_TEST_IN_PROGRESS: 'activeTestBlocksDeviceChange',
    DEVICE_MANAGER_UNAVAILABLE: 'deviceManagerUnavailable',
    DEVICE_OWNERSHIP_CHECK_UNAVAILABLE: 'deviceManagerUnavailable',
    CUSTOMER_DEVICE_NOT_AVAILABLE: 'customerNotAvailable',
    DEVICE_AUTHORIZATION_CHANGED: 'deviceAuthorizationChanged',
    INVALID_DEVICE_UID: 'invalidDeviceUid',
    DEVICE_UID_INVALID: 'invalidDeviceUid',
  };
  return t(keys[code] || 'deviceOperationFailed');
}

async function saveSiteDevice(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button');
  const output = document.querySelector('#admin-site-device-status');
  button.disabled = true;
  try {
    const { response, data } = await request('/api/admin/site-device', {
      method: 'POST', body: JSON.stringify({ deviceUid: form.querySelector('select').value }),
    });
    output.textContent = response.ok ? t('siteDeviceSaved') :
      data.error === 'DEVICE_AUTHORIZATION_CHANGED' ? t('deviceAuthorizationChanged') : t('siteDeviceError');
    if (response.ok) await refreshStatus();
  } catch { output.textContent = t('siteDeviceError'); }
  finally { button.disabled = false; }
}

async function changeFactoryDevice(action, deviceUid) {
  const status = document.querySelector('#admin-device-management-status');
  const form = document.querySelector('#admin-add-device-form');
  const addButton = document.querySelector('#admin-add-device');
  if (!deviceUid || addButton?.disabled) return;
  if (action === 'remove' && !window.confirm(t('confirmRemoveDevice'))) return;
  addButton.disabled = true;
  status.textContent = t('ready');
  try {
    const { response, data } = await request('/api/admin/test-devices', {
      method: 'POST', body: JSON.stringify({ action, deviceUid }),
    });
    if (response.status === 401) { renderLogin('sessionExpired'); return; }
    if (!response.ok) {
      status.textContent = deviceManagementDescription(data.error);
      return;
    }
    status.textContent = t(action === 'remove' ? 'deviceRemoveSuccess' : 'deviceAddSuccess');
    if (action !== 'remove') {
      form.elements.deviceUid.value = '';
      form.elements.customerTest.checked = false;
    }
    await refreshStatus();
  } catch {
    status.textContent = t('deviceManagerUnavailable');
    await refreshStatus();
  } finally {
    if (addButton.isConnected) addButton.disabled = false;
  }
}

async function addFactoryDevice(event) {
  event.preventDefault();
  const input = document.querySelector('#admin-add-device-uid');
  if (!input.reportValidity()) return;
  const consent = document.querySelector('#admin-add-device-form').elements.customerTest.checked;
  await changeFactoryDevice(consent ? 'add_customer' : 'add', input.value.trim());
}

async function removeFactoryDevice(deviceUid) {
  await changeFactoryDevice('remove', deviceUid);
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
  const checked = document.querySelector('#admin-send-confirm')?.checked;
  const message = document.querySelector('#admin-message')?.value || '';
  const messageReady = message.trim().length > 0 && message.length <= 512 && ![...message].some((char) => char.codePointAt(0) > 0xFFFF);
  const recipientReady = /^(09\d{9}|989\d{9}|\+989\d{9}|00989\d{9})$/.test(
    (document.querySelector('#admin-recipient')?.value || '').trim().replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit))).replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit))));
  const hasUnknown = currentStatus.hasUnknownAttempts === true;
  const devices = currentStatus.testDevices;
  const selectedUid = selectedTestDeviceUid;
  button.disabled = sending || cancelling || submissionUncertain || !statusAvailable ||
    !currentStatus.canSubmit || (devices && !devices.some((device) => device.uid === selectedUid)) ||
    !checked || !messageReady || !recipientReady;
}

async function sendTest() {
  const hasUnknown = currentStatus?.hasUnknownAttempts === true;
  const selectedUid = selectedTestDeviceUid;
  if (sending || cancelling || submissionUncertain || !statusAvailable || !currentStatus?.canSubmit ||
      (currentStatus.testDevices && !currentStatus.testDevices.some((device) => device.uid === selectedUid)) ||
      !document.querySelector('#admin-send-confirm')?.checked ||
      document.querySelector('#admin-send-test')?.disabled ||
      !(document.querySelector('#admin-message')?.value || '').trim()) return;
  const message = document.querySelector('#admin-message').value;
  const to = document.querySelector('#admin-recipient').value.trim();
  sending = true;
  submissionUncertain = true;
  pendingRequestId = crypto.randomUUID();
  const button = document.querySelector('#admin-send-test');
  const action = document.querySelector('#admin-action-status');
  button.disabled = true;
  action.textContent = t('queued');
  try {
    const { response, data } = await request('/api/admin/test', {
      method: 'POST', body: JSON.stringify({ confirm: true, acknowledgeUnknown: hasUnknown,
        requestId: pendingRequestId, deviceUid: selectedUid, to, message }),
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

async function cancelQueued() {
  if (cancelling || !statusAvailable || currentStatus?.job?.status !== 'waiting_device') return;
  cancelling = true;
  document.querySelector('#admin-cancel').disabled = true;
  try {
    const { response } = await request('/api/admin/cancel', {
      method: 'POST', body: JSON.stringify({ id: currentStatus.job.id }),
    });
    if (response.status === 401) { renderLogin('sessionExpired'); return; }
    if (!response.ok) document.querySelector('#admin-action-status').textContent = t('cancelFailed');
    await refreshStatus();
  } catch {
    document.querySelector('#admin-action-status').textContent = t('cancelFailed');
    await refreshStatus();
  } finally {
    cancelling = false;
    const cancel = document.querySelector('#admin-cancel');
    if (cancel) cancel.disabled = !statusAvailable;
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
