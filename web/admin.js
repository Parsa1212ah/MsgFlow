const translations = {
  fa: {
    navSend: 'ارسال پیامک', navDevices: 'دستگاه‌ها', navHistory: 'سابقه ارسال', navSettings: 'تنظیمات سایت', navOtp: 'پیامک ورود',
    workspace: 'مدیریت سامانه', overview: 'نمای کلی', composeTitle: 'پیامک جدید', composeNote: 'دستگاه، گیرنده و متن پیام را انتخاب کنید.',
    totalDevices: 'دستگاه‌های مجاز', onlineDevices: 'دستگاه‌های آنلاین', totalAttempts: 'درخواست‌های ثبت‌شده',
    latestResult: 'آخرین درخواست', details: 'جزئیات', allStatuses: 'همه وضعیت‌ها', searchHistory: 'جست‌وجو در متن یا شناسه دستگاه',
    noMatches: 'موردی با این جست‌وجو پیدا نشد.', previous: 'قبلی', next: 'بعدی', page: 'صفحه',
    recentHistory: 'آخرین ۵۰ درخواست این پنل', noSelection: 'دستگاهی انتخاب نشده', selectHint: 'با انتخاب دستگاه، وضعیت اتصال آن نمایش داده می‌شود.',
    characterCount: 'نویسه', invalidText: 'متن طولانی است یا نویسه پشتیبانی‌نشده دارد.',
    selectBeforeSend: 'ابتدا دستگاه را انتخاب کنید.', confirmBeforeSend: 'ارسال را با علامت‌زدن گزینه تأیید کنید.',
    messageRequired: 'متن پیامک را بنویسید.', currentRequest: 'یک درخواست در حال پردازش است.',
    settingsNote: 'دستگاه پیش‌فرض پیامک‌های سایت را تعیین کنید.', savedDevice: 'دستگاه ذخیره‌شده',
    automaticPending: 'ارسال خودکار سایت هنوز فعال نیست.', addDeviceNote: 'دستگاه باید قبلاً برای اتصال به سرور آماده شده باشد.',
    title: 'مدیریت سامانه', login: 'ورود مدیر', username: 'نام کاربری', password: 'رمز عبور',
    signIn: 'ورود امن', loginFailed: 'ورود ناموفق بود. اطلاعات را بررسی کنید.',
    unavailable: 'سرویس پنل در دسترس نیست. کمی بعد دوباره تلاش کنید.',
    logout: 'خروج', testTitle: 'تست واقعی پیامک',
    adminOnly: 'این بخش فقط برای مدیر فنی است و پیامک واقعی از سیم‌کارت دستگاه ارسال می‌کند.',
    broker: 'اتصال سرور', connected: 'متصل', disconnected: 'قطع',
    device: 'وضعیت دستگاه', unknown: 'وضعیت نامشخص', deviceOnline: 'آنلاین', deviceOffline: 'آفلاین',
    testDevice: 'دستگاه فرستنده', noTestDevices: 'هنوز دستگاهی برای آزمون مجاز نشده است. شناسه را در بخش افزودن وارد کنید.', deviceContact: 'آخرین ارتباط', deviceNeverSeen: 'هنوز ارتباطی ثبت نشده', targetDevice: 'دستگاه انتخاب‌شده', deviceStatusNote: 'برای دیدن وضعیت و آزمون، یک دستگاه انتخاب کنید. پیامک از سیم‌کارت همان دستگاه فرستاده می‌شود.',
    manageDevices: 'دستگاه‌های مجاز', factoryDeviceNote: 'دستگاه باید اعتبارنامه و دسترسی MQTT اختصاصی داشته باشد. برای دستگاه مشتری، اجازهٔ مالک را علامت بزنید. مالکیت دستگاه حفظ می‌شود.',
    deviceUidLabel: 'شناسهٔ دستگاه (UID)', deviceUidPlaceholder: 'esp32-0123456789ab', addDevice: 'افزودن دستگاه', removeDevice: 'حذف از آزمون',
    deviceName: 'نام دستگاه', deviceNamePlaceholder: 'مثلاً دستگاه دفتر', saveDeviceName: 'ذخیره نام', deviceNameSaved: 'نام دستگاه ذخیره شد.', invalidDeviceName: 'نام باید بین ۱ تا ۴۸ نویسه باشد و نویسهٔ کنترلی نداشته باشد.',
    unnamedDevice: 'دستگاه بدون نام',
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
    recipient: 'شماره گیرنده', message: 'متن پیامک', invalidRecipient: 'شماره موبایل ایران را درست وارد کنید.',
    siteDeviceTitle: 'دستگاه پیامک‌های سایت', siteDeviceSave: 'ذخیره دستگاه', siteDeviceSaved: 'شناسه دستگاه ذخیره شد.',
    siteDeviceNote: 'دستگاه پیش‌فرض سایت را از دستگاه‌های مجاز انتخاب کنید. ارسال خودکار پیامک‌های سایت هنوز فعال نشده است.',
    siteDeviceError: 'ذخیره شناسه انجام نشد. وضعیت دستگاه را بررسی کنید.', noSiteDevice: 'انتخاب نشده',
    readiness: 'اگر دستگاه قطع باشد، درخواست تا ۲۴ ساعت در صف می‌ماند و پس از اتصال ارسال می‌شود. تا پیش از تحویل فرمان می‌توانید آن را لغو کنید.',
    attemptInfo: 'هر بار ارسال، فرمان تازه‌ای با شناسهٔ مستقل می‌سازد. پنل هیچ پیامکی را خودکار تکرار نمی‌کند.',
    unknownWarning: 'نتیجه بعضی ارسال‌های قبلی نامشخص است. ممکن است پیام قبلی هنوز دریافت شود.',
    receipt: 'پذیرش مودم به‌معنی رسیدن SMS نیست؛ دریافت روی گوشی را جداگانه بررسی کنید.',
    confirmCheck: 'شماره و متن را بررسی کردم و ارسال را تأیید می‌کنم.',
    confirmUnknownCheck: 'با آگاهی از احتمال دریافت پیام قبلی، ارسال این پیام جدید را تأیید می‌کنم.',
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
    navSend: 'Send SMS', navDevices: 'Devices', navHistory: 'History', navSettings: 'Site settings', navOtp: 'Login SMS',
    workspace: 'Administration', overview: 'Overview', composeTitle: 'New message', composeNote: 'Choose a device, recipient and message.',
    totalDevices: 'Authorized devices', onlineDevices: 'Online devices', totalAttempts: 'Recorded requests',
    latestResult: 'Latest request', details: 'Details', allStatuses: 'All statuses', searchHistory: 'Search message or device ID',
    noMatches: 'No matching requests.', previous: 'Previous', next: 'Next', page: 'Page',
    recentHistory: 'Latest 50 requests from this panel', noSelection: 'No device selected', selectHint: 'Select a device to see its connection status.',
    characterCount: 'characters', invalidText: 'Message is too long or contains unsupported characters.',
    selectBeforeSend: 'Select a device first.', confirmBeforeSend: 'Check the confirmation to send.',
    messageRequired: 'Enter a message.', currentRequest: 'A request is in progress.',
    settingsNote: 'Choose the default device for site messages.', savedDevice: 'Saved device',
    automaticPending: 'Automatic site SMS is not active yet.', addDeviceNote: 'The device must already be prepared for server connectivity.',
    title: 'Administration', login: 'Admin sign in', username: 'Username', password: 'Password',
    signIn: 'Sign in securely', loginFailed: 'Sign-in failed. Check your credentials.',
    unavailable: 'The panel service is unavailable. Try again shortly.',
    logout: 'Sign out', testTitle: 'Real SMS test',
    adminOnly: 'This area is for the technical administrator. It sends a real SMS through the device SIM.',
    broker: 'Server connection', connected: 'Connected', disconnected: 'Disconnected',
    device: 'Device status', unknown: 'Status unknown', deviceOnline: 'Online', deviceOffline: 'Offline',
    testDevice: 'Sending device', noTestDevices: 'No device is approved for testing yet. Enter its UID in the add section.', deviceContact: 'Last contact', deviceNeverSeen: 'No contact recorded yet', targetDevice: 'Selected device', deviceStatusNote: 'Select a device to see its status and test it. Each SMS uses the selected device SIM.',
    manageDevices: 'Authorized devices', factoryDeviceNote: 'The device needs its own MQTT credential and access rules. For a customer device, confirm the owner’s permission. Ownership remains unchanged.',
    deviceUidLabel: 'Device ID (UID)', deviceUidPlaceholder: 'esp32-0123456789ab', addDevice: 'Add device', removeDevice: 'Remove from testing',
    deviceName: 'Device name', deviceNamePlaceholder: 'For example, Office device', saveDeviceName: 'Save name', deviceNameSaved: 'Device name saved.', invalidDeviceName: 'Use 1 to 48 characters without control characters.',
    unnamedDevice: 'Unnamed device',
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
    recipient: 'Recipient number', message: 'SMS message', invalidRecipient: 'Enter a valid Iranian mobile number.',
    siteDeviceTitle: 'Site SMS device', siteDeviceSave: 'Save device', siteDeviceSaved: 'Device saved.',
    siteDeviceNote: 'Select an authorized device as the site default. Automatic site SMS is not active yet.',
    siteDeviceError: 'The device could not be saved. Check its status.', noSiteDevice: 'Not selected',
    readiness: 'If the device is disconnected, the request waits for up to 24 hours and sends after reconnection. You can cancel it before dispatch.',
    attemptInfo: 'Each send creates a new command with its own identifier. The panel never retries an SMS automatically.',
    unknownWarning: 'A previous attempt has an unknown outcome and its message may arrive later. A new send can create another SMS.',
    receipt: 'Modem acceptance does not prove delivery; verify receipt on the phone separately.',
    confirmCheck: 'I checked the recipient and message and confirm sending.',
    confirmUnknownCheck: 'I understand an earlier SMS may still arrive and confirm this new send.',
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
let activePanel = 'send';
let historyQuery = '';
let historyFilter = '';
let historyPage = 1;
let historySignature = '';
let siteDeviceDraft = null;
const root = document.querySelector('#admin-root');
const t = (key) => translations[language][key] || key;

document.addEventListener('click', (event) => {
  if (!event.target.closest('[data-lang-toggle]')) return;
  const draft = document.querySelector('#admin-message')?.value;
  const recipientDraft = document.querySelector('#admin-recipient')?.value;
  const deviceUidDraft = document.querySelector('#admin-add-device-uid')?.value;
  const deviceNameDraft = document.querySelector('#admin-add-device-name')?.value;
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
    const deviceName = document.querySelector('#admin-add-device-name');
    if (deviceName && deviceNameDraft !== undefined) deviceName.value = deviceNameDraft;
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
    return `<li><div class="admin-history-top"><span class="admin-status-badge ${statusTone(attempt.status)}">${escapeHtml(shortStatus(attempt.status))}</span><time>${escapeHtml(time)}</time></div><p class="admin-message-preview" dir="auto">${escapeHtml(attempt.message)}</p><details><summary>${t('details')}</summary><code dir="ltr">${escapeHtml(attempt.deviceUid || '')}</code><p dir="auto">${escapeHtml(attempt.message)}</p><p class="admin-muted">${escapeHtml(statusText(attempt.status))}</p>${detail ? `<p class="admin-muted">${escapeHtml(detail)}</p>` : ''}</details></li>`;
  }).join('')}</ol>`;
}

function shortStatus(value) {
  const labels = {
    waiting_device: ['منتظر دستگاه', 'Waiting for device'], queued: ['در حال ارسال', 'Submitting'],
    broker_accepted: ['منتظر پاسخ', 'Awaiting result'], modem_accepted: ['پذیرفته‌شده توسط مودم', 'Modem accepted'],
    outcome_unknown: ['نتیجه نامشخص', 'Unknown outcome'], not_submitted: ['ارسال نشده', 'Not submitted'],
    modem_rejected: ['ردشده توسط مودم', 'Modem rejected'], cancelled: ['لغوشده', 'Cancelled'],
    expired: ['مهلت تمام‌شده', 'Expired'], device_error: ['خطای دستگاه', 'Device error'],
    duplicate_refused: ['فرمان تکراری', 'Duplicate refused'],
  };
  return labels[value]?.[language === 'fa' ? 0 : 1] || statusText(value);
}

function statusTone(value) {
  if (value === 'modem_accepted') return 'tone-success';
  if (['not_submitted', 'modem_rejected', 'device_error'].includes(value)) return 'tone-error';
  if (value === 'outcome_unknown') return 'tone-warning';
  return ['waiting_device', 'queued', 'broker_accepted'].includes(value) ? 'tone-info' : 'tone-neutral';
}

function showPanel(name) {
  activePanel = name;
  const labels = { send: 'navSend', devices: 'navDevices', history: 'navHistory', settings: 'navSettings', otp: 'navOtp' };
  for (const key of Object.keys(labels)) {
    document.querySelector(`#admin-panel-${key}`).hidden = key !== name;
    const button = document.querySelector(`#admin-nav-${key}`);
    button.className = `admin-nav-button${key === name ? ' active' : ''}`;
    button.ariaCurrent = key === name ? 'page' : null;
  }
  document.querySelector('#admin-page-heading').textContent = t(labels[name]);
}

function updateHistory() {
  const attempts = (currentStatus?.attempts || []).filter((attempt) =>
    (!historyFilter || attempt.status === historyFilter) &&
    (!historyQuery || `${attempt.message} ${attempt.deviceUid}`.toLocaleLowerCase().includes(historyQuery.trim().toLocaleLowerCase())));
  const pages = Math.max(1, Math.ceil(attempts.length / 10));
  historyPage = Math.max(1, Math.min(historyPage, pages));
  const end = Math.max(0, attempts.length - (historyPage - 1) * 10);
  const visible = attempts.slice(Math.max(0, end - 10), end);
  const signature = JSON.stringify([visible, historyQuery, historyFilter, language]);
  if (signature !== historySignature) {
    document.querySelector('#admin-attempt-history').innerHTML = attempts.length
      ? renderAttemptHistory(visible) : `<p class="admin-empty">${t(historyQuery || historyFilter ? 'noMatches' : 'noHistory')}</p>`;
    historySignature = signature;
  }
  document.querySelector('#admin-history-page').textContent = `${t('page')} ${historyPage} / ${pages}`;
  document.querySelector('#admin-history-prev').disabled = historyPage <= 1;
  document.querySelector('#admin-history-next').disabled = historyPage >= pages;
}

function renderDashboard(status) {
  currentStatus = status;
  csrfToken = status.csrfToken;
  historySignature = '';
  root.innerHTML = `
    <div class="admin-workspace">
      <aside class="admin-sidebar">
        <p class="admin-sidebar-label">${t('workspace')}</p>
        <nav class="admin-nav" aria-label="${t('workspace')}">
          ${['send', 'devices', 'history', 'otp', 'settings'].map((name, i) => `<button id="admin-nav-${name}" type="button" class="admin-nav-button"><span class="admin-nav-icon" aria-hidden="true">${['↗', '▣', '≡', '✉', '⚙'][i]}</span>${t({ send: 'navSend', devices: 'navDevices', history: 'navHistory', settings: 'navSettings', otp: 'navOtp' }[name])}</button>`).join('')}
        </nav>
        <div class="admin-sidebar-footer"><span class="admin-avatar" aria-hidden="true">A</span><span>${t('workspace')}<small>SMSRelay</small></span></div>
      </aside>
      <div class="admin-content">
        <header class="admin-page-title"><div><p class="eyebrow">SMSRelay / ${t('workspace')}</p><h1 id="admin-page-heading">${t('navSend')}</h1></div><div class="admin-header-actions"><div class="admin-connection"><span class="admin-live-dot" aria-hidden="true"></span><span>${t('broker')}</span><b id="admin-broker-status"></b></div><button id="admin-logout" class="btn btn-small btn-ghost" type="button">${t('logout')}</button></div></header>
        <div class="admin-metrics" aria-label="${t('overview')}">
          <div><span>${t('totalDevices')}</span><strong id="admin-metric-devices">—</strong></div>
          <div><span>${t('onlineDevices')}</span><strong id="admin-metric-online">—</strong></div>
          <div><span>${t('totalAttempts')}</span><strong id="admin-metric-attempts">—</strong></div>
        </div>
        <section id="admin-panel-send" aria-labelledby="admin-nav-send">
          <div class="admin-compose-layout">
            <section class="admin-card admin-compose">
              <div class="admin-section-heading"><span class="admin-section-icon" aria-hidden="true">↗</span><div><h2>${t('composeTitle')}</h2><p>${t('composeNote')}</p></div></div>
              <div class="admin-test-info">
                <label>${t('testDevice')}<select id="admin-device-select"><option value="">${t('selectDevice')}</option></select></label>
                <p id="admin-no-test-devices" class="admin-muted" role="status" hidden>${t('noTestDevices')}</p>
                <label>${t('recipient')}<input id="admin-recipient" type="tel" dir="ltr" inputmode="tel" autocomplete="off" required aria-describedby="admin-recipient-error" value="${escapeAttribute(status.testDestination || '')}"></label>
                <p id="admin-recipient-error" class="admin-field-error" hidden></p>
                <label>${t('message')}<textarea id="admin-message" dir="auto" rows="6" maxlength="512" required aria-describedby="admin-message-count admin-message-error">${escapeHtml(status.message)}</textarea></label>
                <div class="admin-field-meta"><small id="admin-message-count"></small><small id="admin-message-error" class="admin-field-error" hidden></small></div>
              </div>
              <div id="admin-unknown-warning" class="admin-notice caution" hidden>${t('unknownWarning')}</div>
              <div class="admin-confirm"><label class="admin-check"><input id="admin-send-confirm" type="checkbox"><span id="admin-confirm-label">${status.hasUnknownAttempts ? t('confirmUnknownCheck') : t('confirmCheck')}</span></label><button id="admin-send-test" class="btn" type="button">${t('send')}</button><small id="admin-send-hint" class="admin-muted"></small></div>
              <p id="admin-action-status" class="admin-action-status" role="status" aria-live="polite"></p>
            </section>
            <aside class="admin-context">
              <div id="admin-device-placeholder" class="admin-card admin-placeholder"><span aria-hidden="true">▣</span><h2>${t('noSelection')}</h2><p>${t('selectHint')}</p></div>
              <section id="admin-device-status-card" class="admin-card" hidden><h2>${t('device')}</h2><b id="admin-device-status" class="is-unknown"></b><code id="admin-device-uid" dir="ltr"></code><small id="admin-device-last-seen"></small></section>
              <section class="admin-card admin-job" aria-live="polite"><h2>${t('latestResult')}</h2><p id="admin-job-status"></p><p id="admin-modem-detail" class="admin-muted" hidden></p><p id="admin-queue-expiry" class="admin-muted" hidden></p><button id="admin-cancel" class="btn btn-small btn-ghost" type="button" hidden>${t('cancel')}</button></section>
            </aside>
          </div>
        </section>
        <section id="admin-panel-devices" hidden aria-labelledby="admin-nav-devices">
          <div class="admin-card admin-device-management"><h2>${t('manageDevices')}</h2><ul id="admin-factory-device-list" class="admin-factory-device-list"></ul></div>
          <section class="admin-card admin-device-management" aria-labelledby="admin-device-management-title"><h2 id="admin-device-management-title">${t('addDevice')}</h2><p class="admin-muted">${t('addDeviceNote')}</p><form id="admin-add-device-form" class="admin-device-add-form"><label>${t('deviceUidLabel')}<input id="admin-add-device-uid" name="deviceUid" type="text" dir="ltr" placeholder="${t('deviceUidPlaceholder')}" pattern="esp32-[0-9a-f]{12}" minlength="18" maxlength="18" autocomplete="off" autocapitalize="none" spellcheck="false" required></label><label>${t('deviceName')}<input id="admin-add-device-name" name="deviceName" type="text" maxlength="48" placeholder="${t('deviceNamePlaceholder')}" autocomplete="off"></label><label class="admin-check admin-customer-consent"><input name="customerTest" type="checkbox"><span>${t('customerTestConsent')}</span></label><button id="admin-add-device" class="btn" type="submit">${t('addDevice')}</button></form><p id="admin-device-management-status" class="admin-action-status" role="status" aria-live="polite"></p></section>
        </section>
        <section id="admin-panel-otp" hidden aria-labelledby="admin-nav-otp">
          <section class="admin-card admin-device-management">
            <h2>${language === 'fa' ? 'قالب پیامک ورود' : 'Login SMS template'}</h2>
            <p class="admin-muted">${language === 'fa' ? 'جای کد شش‌رقمی از عبارت {code} استفاده کنید.' : 'Use {code} for the six-digit code.'}</p>
            <form id="admin-otp-form" class="admin-otp-form">
              <label>${language === 'fa' ? 'متن پیامک' : 'SMS text'}<textarea id="admin-otp-template" rows="4" maxlength="160" required>${escapeHtml(status.otpTemplate || '')}</textarea></label>
              <p class="admin-muted">${language === 'fa' ? 'پیش‌نمایش' : 'Preview'}</p><pre id="admin-otp-preview" dir="auto"></pre>
              <button class="btn" type="submit">${language === 'fa' ? 'ذخیره قالب' : 'Save template'}</button>
              <p id="admin-otp-result" role="status" aria-live="polite"></p>
            </form>
          </section>
          <section class="admin-card admin-device-management">
            <h2>${language === 'fa' ? 'مهلت ارسال و اعتبار کد' : 'Code delivery and validity'}</h2>
            <p class="admin-muted">${language === 'fa' ? 'پس از پایان مهلت، کد ارسال یا پذیرفته نمی‌شود. تغییر برای درخواست‌های جدید اعمال می‌شود.' : 'Expired codes cannot be sent or used. Changes apply to new requests.'}</p>
            <form id="admin-otp-policy-form" class="admin-otp-form">
              <label>${language === 'fa' ? 'مدت به دقیقه' : 'Minutes'}<input id="admin-otp-minutes" type="number" min="1" max="5" step="1" required value="${Number(status.otpMinutes) || 5}"></label>
              <button class="btn" type="submit">${language === 'fa' ? 'ذخیره زمان' : 'Save duration'}</button>
              <p id="admin-otp-policy-result" role="status" aria-live="polite"></p>
            </form>
          </section>
        </section>
        <section id="admin-panel-settings" hidden aria-labelledby="admin-nav-settings">
          <section class="admin-card admin-device-management">
            <h2>${language === 'fa' ? 'اشتراک دستگاه سایت' : 'Share site device'}</h2>
            <p class="admin-muted">${language === 'fa' ? 'به حساب ثبت‌شده اجازه ارسال با دستگاه سایت بدهید. مالکیت دستگاه تغییر نمی‌کند.' : 'Allow a registered account to send using the site device. Ownership stays unchanged.'}</p>
            <form id="admin-share-form" class="admin-device-add-form">
              <label>${language === 'fa' ? 'شماره موبایل مشتری' : 'Customer mobile'}<input id="admin-share-phone" type="tel" dir="ltr" required placeholder="09123456789" autocomplete="off"></label>
              <button class="btn" type="submit" value="grant">${language === 'fa' ? 'دادن دسترسی' : 'Grant access'}</button>
            </form>
            <p id="admin-share-status" role="status" aria-live="polite"></p>
            <h3>${language === 'fa' ? 'حساب‌های دارای دسترسی به دستگاه اصلی' : 'Accounts with main device access'}</h3>
            <div id="admin-share-list" aria-live="polite"></div>
          </section>
          <section class="admin-card admin-device-management" aria-labelledby="admin-site-device-title"><h2 id="admin-site-device-title">${t('siteDeviceTitle')}</h2><p class="admin-muted">${t('settingsNote')}</p><form id="admin-site-device-form" class="admin-device-add-form"><label>${t('deviceUidLabel')}<select id="admin-site-device-select"><option value="">${t('noSiteDevice')}</option></select></label><button class="btn" type="submit">${t('siteDeviceSave')}</button></form><p id="admin-site-device-status" class="admin-action-status" role="status" aria-live="polite"></p><div class="admin-settings-note"><span>${t('savedDevice')}</span><code id="admin-saved-site-device" dir="ltr"></code><small>${t('automaticPending')}</small></div></section>
        </section>
        <section id="admin-panel-history" hidden aria-labelledby="admin-nav-history">
          <section class="admin-card admin-history-section"><div class="admin-section-heading"><div><h2>${t('history')}</h2><p>${t('recentHistory')}</p></div></div><div class="admin-history-filters"><label class="admin-search"><span>${t('searchHistory')}</span><input id="admin-history-search" type="search" value="${escapeAttribute(historyQuery)}" placeholder="${t('searchHistory')}"></label><label><span>${t('allStatuses')}</span><select id="admin-history-filter"><option value="">${t('allStatuses')}</option>${['waiting_device','modem_accepted','outcome_unknown','not_submitted','modem_rejected','cancelled','expired','device_error','duplicate_refused','queued','broker_accepted'].map((value) => `<option value="${value}" ${historyFilter === value ? 'selected' : ''}>${escapeHtml(shortStatus(value))}</option>`).join('')}</select></label></div><div id="admin-attempt-history"></div><div class="admin-pagination"><button id="admin-history-prev" class="btn btn-small btn-ghost" type="button">${t('previous')}</button><span id="admin-history-page"></span><button id="admin-history-next" class="btn btn-small btn-ghost" type="button">${t('next')}</button></div></section>
        </section>
      </div>
    </div>`;
  for (const name of ['send', 'devices', 'history', 'otp', 'settings']) document.querySelector(`#admin-nav-${name}`).addEventListener('click', () => showPanel(name));
  document.querySelector('#admin-history-search').addEventListener('input', (event) => { historyQuery = event.target.value; historyPage = 1; updateHistory(); });
  document.querySelector('#admin-history-filter').addEventListener('change', (event) => { historyFilter = event.target.value; historyPage = 1; updateHistory(); });
  document.querySelector('#admin-history-prev').addEventListener('click', () => { historyPage--; updateHistory(); });
  document.querySelector('#admin-history-next').addEventListener('click', () => { historyPage++; updateHistory(); });
  document.querySelector('#admin-site-device-select').addEventListener('change', (event) => { siteDeviceDraft = event.target.value; });
  showPanel(activePanel);
  document.querySelector('#admin-send-test').addEventListener('click', sendTest);
  document.querySelector('#admin-cancel').addEventListener('click', cancelQueued);
  document.querySelector('#admin-send-confirm').addEventListener('change', updateSendButton);
  document.querySelector('#admin-device-select').addEventListener('change', (event) => {
    selectedTestDeviceUid = event.currentTarget.value;
    document.querySelector('#admin-send-confirm').checked = false;
    updateDashboardStatus(currentStatus);
  });
  document.querySelector('#admin-add-device-form').addEventListener('submit', addFactoryDevice);
  const otpInput = document.querySelector('#admin-otp-template');
  document.querySelector('#admin-otp-policy-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const output = document.querySelector('#admin-otp-policy-result');
    const minutes = Number(document.querySelector('#admin-otp-minutes').value);
    try {
      const { response } = await request('/api/admin/otp-policy', { method:'POST', body:JSON.stringify({ minutes }) });
      output.textContent = response.ok ? (language === 'fa' ? 'زمان ذخیره شد.' : 'Duration saved.')
        : (language === 'fa' ? 'ذخیره نشد. عددی بین ۱ تا ۵ وارد کنید.' : 'Save failed. Enter 1 to 5 minutes.');
    } catch { output.textContent = language === 'fa' ? 'خطا در ذخیره زمان.' : 'Unable to save duration.'; }
  });
  const duration = document.querySelector('#admin-otp-minutes');
  otpInput.value = otpInput.value.replace('اعتبار کد ۵ دقیقه است.', 'اعتبار کد {minutes} دقیقه است.');
  const updateOtpPreview = () => { document.querySelector('#admin-otp-preview').textContent = otpInput.value.replace('{code}', '123456').replace('{minutes}', Number(duration.value).toLocaleString('fa-IR')); };
  duration.addEventListener('input', updateOtpPreview);
  otpInput.addEventListener('input', updateOtpPreview);
  updateOtpPreview();
  document.querySelector('#admin-otp-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const output = document.querySelector('#admin-otp-result');
    try {
      const { response } = await request('/api/admin/otp-template', { method: 'POST', body: JSON.stringify({ template: otpInput.value }) });
      output.textContent = response.ok ? (language === 'fa' ? 'قالب ذخیره شد.' : 'Template saved.') : (language === 'fa' ? 'قالب ذخیره نشد. عبارت {code} را یک بار وارد کنید.' : 'Save failed. Include {code} once.');
    } catch { output.textContent = language === 'fa' ? 'خطا در ذخیره قالب.' : 'Unable to save template.'; }
  });
  document.querySelector('#admin-site-device-form').addEventListener('submit', saveSiteDevice);
  async function refreshShares() {
    const list = document.querySelector('#admin-share-list');
    const tr = (fa,en) => language === 'fa' ? fa : en;
    try {
      const {response,data} = await request('/api/admin/site-device-grants');
      if (!response.ok) throw new Error();
      list.replaceChildren();
      if (!data.grants.length) { list.textContent = tr('هنوز دسترسی داده نشده است.','No accounts have access yet.'); return; }
      for (const grant of data.grants) {
        const row = document.createElement('p');
        const button = document.createElement('button');
        button.type = 'button'; button.className = 'btn btn-small btn-ghost admin-danger';
        button.textContent = tr('حذف دسترسی','Remove access');
        row.append(document.createTextNode((grant.organization_name || '') + ' · ' + (grant.phone || '') + ' '),button);
        button.onclick = async () => {
          if (!confirm(tr('دسترسی این حساب لغو شود؟','Remove this account’s access?'))) return;
          button.disabled = true;
          try {
            const {response} = await request('/api/admin/device-share',{method:'POST',
              body:JSON.stringify({action:'revoke',organizationId:grant.organization_id})});
            document.querySelector('#admin-share-status').textContent = response.ok
              ? tr('دسترسی لغو شد.','Access removed.') : tr('لغو دسترسی ناموفق بود.','Removal failed.');
            await refreshShares();
          } catch { button.disabled = false; }
        };
        list.append(row);
      }
    } catch { list.textContent = tr('دریافت فهرست دسترسی‌ها ناموفق بود.','Unable to load access list.'); }
  }
  void refreshShares();
  document.querySelector('#admin-share-form').addEventListener('submit', async event => {
    event.preventDefault();
    const output = document.querySelector('#admin-share-status');
    const tr = (fa,en) => language === 'fa' ? fa : en;
    let phone = document.querySelector('#admin-share-phone').value.trim()
      .replace(/[۰-۹]/g, c => String(c.charCodeAt(0)-1776))
      .replace(/[٠-٩]/g, c => String(c.charCodeAt(0)-1632)).replace(/[\s-]/g,'');
    if (/^09\d{9}$/.test(phone)) phone = '+98'+phone.slice(1);
    else if (/^00989\d{9}$/.test(phone)) phone = '+'+phone.slice(2);
    else if (/^989\d{9}$/.test(phone)) phone = '+'+phone;
    if (!/^\+989\d{9}$/.test(phone) || !currentStatus?.siteDeviceUid) {
      output.textContent = tr('شماره معتبر و دستگاه سایت را بررسی کنید.','Check the mobile number and site device.');
      return;
    }
    const action = 'grant';
    const buttons = [...event.currentTarget.querySelectorAll('button')];
    buttons.forEach(b => b.disabled = true);
    try {
      const {response,data} = await request('/api/admin/device-share', {method:'POST',
        body:JSON.stringify({action,phone,deviceUid:currentStatus.siteDeviceUid})});
      output.textContent = response.ok ? (action === 'grant' ? tr('دسترسی داده شد.','Access granted.') : tr('دسترسی لغو شد.','Access revoked.'))
        : data.error === 'ACCOUNT_OR_DEVICE_NOT_FOUND' ? tr('حساب تکمیل‌شده یا دستگاه پیدا نشد.','Completed account or device not found.')
        : tr('عملیات انجام نشد. وضعیت دستگاه و حساب را بررسی کنید.','Operation failed. Check the device and account.');
      if (response.ok) await refreshShares();
    } catch { output.textContent = tr('ارتباط برقرار نشد.','Connection failed.'); }
    finally { buttons.forEach(b => b.disabled = false); }
  });
  document.querySelector('#admin-factory-device-list').addEventListener('click', (event) => {
    const handoffButton = event.target.closest('[data-handoff]');
    if (handoffButton) { void openHandoff(handoffButton.dataset.handoff); return; }
    const save = event.target.closest('[data-save-device-name]');
    if (save) { void saveDeviceName(save.dataset.saveDeviceName); return; }
    const button = event.target.closest('[data-remove-device]');
    if (button) void removeFactoryDevice(button.dataset.removeDevice);
  });
  for (const id of ['#admin-message', '#admin-recipient']) document.querySelector(id).addEventListener('input', () => {
    document.querySelector('#admin-send-confirm').checked = false;
    updateSendButton();
  });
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
  const displayName = (item) => item.name ? `${item.name} · ${item.uid}` : item.uid;
  document.querySelector('#admin-metric-devices').textContent = new Intl.NumberFormat(language).format(devices.length);
  document.querySelector('#admin-metric-online').textContent = new Intl.NumberFormat(language).format(devices.filter((item) => item.reachability === 'online').length);
  document.querySelector('#admin-metric-attempts').textContent = new Intl.NumberFormat(language).format(status.attemptCount ?? status.attempts?.length ?? 0);
  document.querySelector('#admin-saved-site-device').textContent = status.siteDeviceUid || t('noSiteDevice');
  const siteSelector = document.querySelector('#admin-site-device-select');
  if (siteSelector) {
    const options = `<option value="">${escapeHtml(t('noSiteDevice'))}</option>` +
      devices.map((item) => `<option value="${escapeAttribute(item.uid)}">${escapeHtml(displayName(item))}</option>`).join('');
    if (siteSelector.innerHTML !== options) siteSelector.innerHTML = options;
    siteSelector.value = siteDeviceDraft ?? status.siteDeviceUid ?? '';
  }
  if (!devices.some((item) => item.uid === selectedTestDeviceUid)) selectedTestDeviceUid = '';
  if (selector) {
    const options = `<option value="">${escapeHtml(t('selectDevice'))}</option>` + devices.map((item) => `<option value="${escapeAttribute(item.uid)}">${escapeHtml(displayName(item))}${item.customerTest ? ' · ' + escapeHtml(t('customerTest')) : ''}</option>`).join('');
    if (selector.innerHTML !== options) selector.innerHTML = options;
    selector.value = selectedTestDeviceUid;
    selector.disabled = devices.length === 0;
  }
  const factoryList = document.querySelector('#admin-factory-device-list');
  if (factoryList && !(document.activeElement && factoryList.contains?.(document.activeElement))) {
    factoryList.innerHTML = devices.length
      ? devices.map((item) => `<li><div class="admin-device-identity"><strong>${escapeHtml(item.name || t('unnamedDevice'))}</strong><code dir="ltr">${escapeHtml(item.uid)}</code><small>${escapeHtml(deviceContactText(item.lastSeenAt))}</small>${item.customerTest ? `<span>${escapeHtml(t('customerTest'))}</span>` : ''}</div><label class="admin-device-name-edit"><span>${t('deviceName')}</span><input data-device-name="${escapeAttribute(item.uid)}" value="${escapeAttribute(item.name || '')}" maxlength="48" placeholder="${escapeAttribute(t('deviceNamePlaceholder'))}"></label><span class="admin-status-badge ${item.reachability === 'online' ? 'tone-success' : 'tone-neutral'}">${escapeHtml(deviceText(item.reachability))}</span><div class="admin-device-actions">${item.uid === status.siteDeviceUid ? '<span>'+ (language === 'fa' ? 'دستگاه سایت' : 'Site device') +'</span>' : '<button type="button" class="btn btn-small btn-ghost" data-handoff="'+escapeAttribute(item.uid)+'">'+(language === 'fa' ? 'کد مالکیت' : 'Ownership')+'</button>'}<button class="btn btn-small btn-ghost" type="button" data-save-device-name="${escapeAttribute(item.uid)}">${t('saveDeviceName')}</button><button class="btn btn-small btn-ghost admin-danger" type="button" data-remove-device="${escapeAttribute(item.uid)}">${t('removeDevice')}</button></div></li>`).join('')
      : `<li class="admin-empty">${t('noTestDevices')}</li>`;
  }
  const noTestDevices = document.querySelector('#admin-no-test-devices');
  if (noTestDevices) noTestDevices.hidden = devices.length > 0;
  const selectedUid = selectedTestDeviceUid;
  const selectedDevice = devices.find((item) => item.uid === selectedUid);
  const deviceCard = document.querySelector('#admin-device-status-card');
  if (deviceCard) deviceCard.hidden = !selectedDevice;
  document.querySelector('#admin-device-placeholder').hidden = !!selectedDevice;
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
  updateHistory();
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
  if (code === 'SITE_DEVICE_IN_USE') return language === 'fa'
    ? 'ابتدا دستگاه سایت را تغییر دهید یا از تنظیمات سایت حذف کنید.'
    : 'Change or unset the site device before removing it.';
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
    if (response.ok) { siteDeviceDraft = null; await refreshStatus(); }
  } catch { output.textContent = t('siteDeviceError'); }
  finally { button.disabled = false; }
}

async function changeFactoryDevice(action, deviceUid, name = '') {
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
      form.elements.deviceName.value = '';
      if (name) {
        const { response: nameResponse } = await request('/api/admin/device-name', {
          method: 'POST', body: JSON.stringify({ deviceUid, name }),
        });
        if (!nameResponse.ok) status.textContent = t('deviceOperationFailed');
      }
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
  const name = document.querySelector('#admin-add-device-name').value.trim();
  if (!validDeviceName(name)) {
    document.querySelector('#admin-device-management-status').textContent = t('invalidDeviceName');
    return;
  }
  const consent = document.querySelector('#admin-add-device-form').elements.customerTest.checked;
  await changeFactoryDevice(consent ? 'add_customer' : 'add', input.value.trim(), name);
}

function validDeviceName(name) {
  return [...name].length <= 48 && !/[\u0000-\u001f\u007f<>]/u.test(name);
}

async function saveDeviceName(deviceUid) {
  const input = [...document.querySelectorAll('[data-device-name]')].find((item) => item.dataset.deviceName === deviceUid);
  const output = document.querySelector('#admin-device-management-status');
  if (!input) return;
  const name = input.value.trim();
  if (!validDeviceName(name)) { output.textContent = t('invalidDeviceName'); return; }
  try {
    const { response, data } = await request('/api/admin/device-name', {
      method: 'POST', body: JSON.stringify({ deviceUid, name }),
    });
    if (response.status === 401) { renderLogin('sessionExpired'); return; }
    output.textContent = response.ok ? t('deviceNameSaved') : deviceManagementDescription(data.error);
    if (response.ok) { input.blur(); await refreshStatus(); }
  } catch { output.textContent = t('deviceManagerUnavailable'); }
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
  const messageReady = message.trim().length > 0 && new TextEncoder().encode(message).length <= 512 &&
    !message.includes('\u0000') && ![...message].some((char) => char.codePointAt(0) > 0xFFFF);
  const recipientReady = /^(09\d{9}|989\d{9}|\+989\d{9}|00989\d{9})$/.test(
    (document.querySelector('#admin-recipient')?.value || '').trim().replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit))).replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit))));
  const hasUnknown = currentStatus.hasUnknownAttempts === true;
  const devices = currentStatus.testDevices;
  const selectedUid = selectedTestDeviceUid;
  button.disabled = sending || cancelling || submissionUncertain || !statusAvailable ||
    !currentStatus.canSubmit || (devices && !devices.some((device) => device.uid === selectedUid)) ||
    !checked || !messageReady || !recipientReady;
  document.querySelector('#admin-message-count').textContent = `${[...message].length} ${t('characterCount')}`;
  const recipientError = document.querySelector('#admin-recipient-error');
  recipientError.hidden = recipientReady || !document.querySelector('#admin-recipient').value;
  recipientError.textContent = t('invalidRecipient');
  const messageError = document.querySelector('#admin-message-error');
  messageError.hidden = messageReady || !message.trim();
  messageError.textContent = t('invalidText');
  document.querySelector('#admin-recipient').ariaInvalid = !recipientError.hidden;
  document.querySelector('#admin-message').ariaInvalid = !messageError.hidden;
  document.querySelector('#admin-send-hint').textContent = !statusAvailable ? t('unavailable')
    : submissionUncertain ? t('sendFailed') : !currentStatus.canSubmit ? t('currentRequest')
      : !selectedUid ? t('selectBeforeSend') : !recipientReady ? t('invalidRecipient')
        : !message.trim() ? t('messageRequired') : !messageReady ? t('invalidText')
          : !checked ? t('confirmBeforeSend') : '';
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

async function openHandoff(deviceUid) {
  const tr = (fa,en) => language === 'fa' ? fa : en;
  const box = document.createElement('dialog');
  box.className = 'admin-card';
  box.innerHTML = `<h2>${tr('مالکیت دستگاه','Device ownership')}</h2>
    <code dir="ltr">${escapeHtml(deviceUid)}</code>
    <p role="status"></p><form hidden>
      <label>${tr('اعتبار به روز (۱ تا ۳۰)','Validity in days (1–30)')}
      <input type="number" min="1" max="30" value="7" required></label>
      <button class="btn" type="submit"></button>
      <button class="btn btn-ghost" type="button" name="revoke">${tr('ابطال کد','Revoke')}</button>
    </form>
    <input readonly hidden dir="ltr" aria-label="${tr('کد مالکیت','Claim code')}">
    <button class="btn btn-ghost" type="button" name="close">${tr('بستن','Close')}</button>`;
  document.body.append(box);
  const form = box.querySelector('form');
  const result = box.querySelector('p');
  const secret = box.querySelector('[readonly]');
  const issue = form.querySelector('[type=submit]');
  const revoke = form.elements.revoke;
  const close = box.querySelector('[name=close]');
  close.onclick = () => box.close();
  box.onclose = () => { secret.value=''; box.remove(); };
  box.showModal();
  async function run(action) {
    form.hidden = true;
    secret.hidden = true;
    secret.value = '';
    result.textContent = tr('در حال بررسی…','Checking…');
    try {
      const {response,data} = await request('/api/admin/handoff', {method:'POST',
        body:JSON.stringify({action,deviceUid,days: action === 'issue' ? form.querySelector('input').valueAsNumber : 7})});
      if (!response.ok) throw new Error();
      if (data.state !== 'free') {
        result.textContent = data.state === 'owned' ? tr('واگذارشده به ','Assigned to ') + (data.owner || '—')
          : tr('واگذاری این دستگاه مجاز نیست.','Device unavailable.');
        return;
      }
      result.textContent = data.expiry ? tr('معتبر تا ','Valid until ') +
        new Date(data.expiry).toLocaleString(language === 'fa' ? 'fa-IR' : 'en-US')
        : tr('بدون مالک و بدون کد فعال','Unassigned, no active code');
      issue.textContent = data.expiry ? tr('ابطال و تولید کد جدید','Replace code') : tr('تولید کد مالکیت','Generate code');
      revoke.hidden = !data.expiry;
      form.hidden = false;
      if (data.code) {
        result.textContent += tr(' — کد فقط همین بار نمایش داده می‌شود.',' — Copy now. Shown once.');
        secret.value = data.code;
        secret.size = 34;
        secret.hidden = false;
        secret.select();
      }
    } catch { result.textContent = tr('وضعیت مالکیت را دوباره بررسی کنید.','Recheck device ownership.'); }
  }
  form.onsubmit = event => { event.preventDefault(); void run('issue'); };
  revoke.onclick = () => void run('revoke');
  await run('inspect');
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
    if (data.job && data.job.status !== previous && sending) {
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
  const siteLink = document.querySelector('#admin-website-link');
  if (siteLink) siteLink.textContent = language === 'fa' ? 'وب‌سایت' : 'Website';
  await refreshStatus(true);
}

void render();
