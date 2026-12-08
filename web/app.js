const fa = {
  title: 'پنل SMSRelay', login: 'ورود به پنل', register: 'ساخت حساب', email: 'ایمیل',
  password: 'رمز عبور', name: 'نام و نام خانوادگی', submit: 'ادامه', local: 'نسخهٔ محلی',
  localText: 'این رابط به backend production وصل نیست. داده‌های نمایشی فقط در همین مرورگر هستند.',
  dashboard: 'داشبورد', devices: 'دستگاه‌ها', send: 'ارسال پیامک آزمایشی', history: 'تاریخچه',
  settings: 'تنظیمات', logout: 'خروج', connected: 'متصل', setup: 'نیازمند راه‌اندازی',
  to: 'شمارهٔ مقصد', message: 'متن پیامک', sendNow: 'ارسال یک پیامک واقعی آزمایشی',
  empty: 'هنوز داده‌ای ثبت نشده است.', testOnly: 'آزمون یک‌بارهٔ پیامک با دستگاه',
  testOnlyText: 'مقصد و متن پیام از قبل برای تست تعیین شده‌اند. این دکمه پیامک واقعی می‌فرستد؛ قبل از ارسال، شماره و متن را بررسی کنید.',
  confirmSend: 'مطمئنم؛ یک پیامک واقعی ارسال شود', brokerDown: 'اتصال آزمایشی به broker برقرار نیست.',
  backendMissing: 'سرویس ارسال این سایت در دسترس نیست؛ از این فرم پیامکی ارسال نشده است.',
  adminRequired: 'ارسال واقعی آزمایشی از پنل امن مدیر انجام می‌شود. حساب‌های این صفحه هنوز نمایشی هستند.',
  openAdmin: 'ورود به پنل ارسال واقعی',
  working: 'در حال انتظار برای دستگاه و مودم…', brokerAccepted: 'Broker فرمان را پذیرفت؛ منتظر گزارش ESP هستیم.',
  modemAccepted: 'مودم پیامک را پذیرفت. رسیدن پیامک به گوشی را جداگانه بررسی کنید.',
  outcomeUnknown: 'نتیجه نامشخص است. برای جلوگیری از پیامک تکراری، دوباره ارسال نکنید.',
  notSubmitted: 'مودم پیامک را ارسال نکرد؛ گزارش را بررسی کنید.',
  deviceError: 'دستگاه خطا گزارش کرد؛ ارسال دوباره خودکار انجام نمی‌شود.',
  duplicateRefused: 'دستگاه فرمان تکراری را رد کرد و دوباره ارسال نکرد.',
  sendError: 'ارسال فرمان آزمایشی ممکن نشد؛ وضعیت را بررسی کنید.',
};
const en = {
  title: 'SMSRelay dashboard', login: 'Sign in', register: 'Create account', email: 'Email',
  password: 'Password', name: 'Full name', submit: 'Continue', local: 'Local preview',
  localText: 'This interface is not connected to the production backend. Demo data stays in this browser.',
  dashboard: 'Dashboard', devices: 'Devices', send: 'Test SMS', history: 'History',
  settings: 'Settings', logout: 'Sign out', connected: 'Connected', setup: 'Needs setup',
  to: 'Recipient', message: 'Message', sendNow: 'Send one real test SMS', empty: 'No data yet.',
  testOnly: 'One-shot hardware SMS test',
  testOnlyText: 'The recipient and message are fixed for this test. This button sends a real SMS; review both before sending.',
  confirmSend: 'I understand; send one real SMS', brokerDown: 'Staging broker is not connected.',
  backendMissing: 'This site’s sending service is unavailable; this form has not sent an SMS.',
  adminRequired: 'Real diagnostic SMS sending requires the secure admin panel. Customer accounts here are still a preview.',
  openAdmin: 'Open real SMS test panel',
  working: 'Waiting for the device and modem…',
  brokerAccepted: 'Broker accepted the command; waiting for the ESP result.',
  modemAccepted: 'The modem accepted the SMS. Verify receipt on the phone separately.',
  outcomeUnknown: 'The result is unknown. Do not retry, to avoid a duplicate SMS.',
  notSubmitted: 'The modem did not submit the SMS; review the report.',
  deviceError: 'The device reported an error; no automatic retry was made.',
  duplicateRefused: 'The device refused a duplicate command and did not resend.',
  sendError: 'The staging command could not be submitted; check the status.',
};

let lang = localStorage.getItem('smsrelay-lang') || 'fa';
const t = (key) => (lang === 'fa' ? fa : en)[key] || key;

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

function setLang() {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'fa' ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-lang-toggle]').forEach((button) => {
    button.textContent = lang === 'fa' ? 'EN' : 'FA';
  });
}

document.addEventListener('click', (event) => {
  if (event.target.closest('[data-lang-toggle]')) {
    lang = lang === 'fa' ? 'en' : 'fa';
    localStorage.setItem('smsrelay-lang', lang);
    app();
  }
});

function renderAuth(root, route) {
  root.innerHTML = `<section class="auth"><div class="auth-card">
    <a class="brand" href="index.html"><span class="brand-mark">↗</span><span>SMSRelay</span></a>
    <span class="local-badge">${t('local')}</span><h1>${t(route)}</h1>
    <p class="muted-text">${t('localText')}</p>
    <form id="auth-form">${route === 'register' ? `<label>${t('name')}<input required name="name"></label>` : ''}
      <label>${t('email')}<input required type="email" name="email"></label>
      <label>${t('password')}<input required type="password" name="password" minlength="8"></label>
      <button class="btn" type="submit">${t('submit')}</button>
    </form><p class="switch">${route === 'login' ? `${t('register')}؟ <a href="#register">${t('register')}</a>` : `${t('login')}؟ <a href="#login">${t('login')}</a>`}</p>
  </div></section>`;
  document.querySelector('#auth-form').onsubmit = (event) => {
    event.preventDefault();
    location.hash = 'dashboard';
  };
}

function renderSend() {
  return `<div class="panel test-sms-panel">
    <div class="local-banner"><b>${t('testOnly')}</b><span>${t('testOnlyText')}</span></div>
    <h2>${t('send')}</h2>
    <p class="muted-text" id="test-connection">${t('working')}</p>
    <form id="test-sms-form" class="send-form">
      <label>${t('to')}<input id="test-destination" readonly aria-readonly="true" value="…"></label>
      <label>${t('message')}<textarea id="test-message" readonly aria-readonly="true" rows="4">…</textarea></label>
      <label class="confirm-label"><input id="confirm-real-sms" type="checkbox"> ${t('confirmSend')}</label>
      <button id="send-test-sms" class="btn" type="submit" disabled>${t('sendNow')}</button>
      <p class="muted-text" id="test-result" role="status" aria-live="polite"></p>
    </form>
  </div>`;
}

function renderView(route) {
  if (route === 'send') return renderSend();
  if (route === 'devices') return `<div class="panel"><div class="panel-title"><h2>${t('devices')}</h2><button class="btn btn-small" disabled>+ ${lang === 'fa' ? 'افزودن دستگاه' : 'Add device'}</button></div><div class="device-row"><span class="device-icon">⌁</span><div><b>MsgFlow prototype</b><small>ESP32 · SIM800C</small></div><span class="status amber">${t('setup')}</span></div></div>`;
  if (route === 'history') return `<div class="panel"><h2>${t('history')}</h2><div class="empty">${t('empty')}</div></div>`;
  if (route === 'settings') return `<div class="panel"><h2>${t('settings')}</h2><div class="empty">${t('empty')}</div></div>`;
  return `<div class="stat-grid"><div class="stat"><span>${t('devices')}</span><b>۰</b><small>${lang === 'fa' ? 'دستگاه فعال' : 'active devices'}</small></div><div class="stat"><span>${t('send')}</span><b>۰</b><small>${lang === 'fa' ? 'این ماه' : 'this month'}</small></div><div class="stat"><span>${lang === 'fa' ? 'وضعیت حساب' : 'account'}</span><b>✓</b><small>${t('connected')}</small></div></div><div class="panel"><h2>${lang === 'fa' ? 'شروع سریع' : 'Quick start'}</h2><div class="checklist"><p>① ${lang === 'fa' ? 'دستگاه خود را روشن کنید' : 'Power on your device'}</p><p>② ${lang === 'fa' ? 'به Wi-Fi وصل و claim کنید' : 'Connect Wi-Fi and claim it'}</p><p>③ ${lang === 'fa' ? 'اولین پیامک را ارسال کنید' : 'Send your first SMS'}</p></div></div>`;
}

function renderDashboard(root, route) {
  root.innerHTML = `<div class="dashboard"><aside><a class="brand" href="index.html"><span class="brand-mark">↗</span><span>SMSRelay</span></a><nav>
    <a href="#dashboard">⌂ ${t('dashboard')}</a><a href="#devices">◈ ${t('devices')}</a><a class="active" href="#send">✦ ${t('send')}</a><a href="#history">◷ ${t('history')}</a><a href="#settings">⚙ ${t('settings')}</a>
  </nav><a class="logout" href="#login">↪ ${t('logout')}</a></aside><section class="dash-main">
    <div class="local-banner"><b>${t('local')}</b><span>${t('localText')}</span></div>
    <header class="dash-header"><div><p class="eyebrow">SMSRelay</p><h1>${t(route === 'dashboard' ? 'dashboard' : route)}</h1></div><div class="avatar">پ</div></header>
    ${renderView(route)}</section></div>`;
}

async function initializeTestForm() {
  const form = document.querySelector('#test-sms-form');
  if (!form) return;
  const destination = document.querySelector('#test-destination');
  const message = document.querySelector('#test-message');
  const connection = document.querySelector('#test-connection');
  const result = document.querySelector('#test-result');
  const checkbox = document.querySelector('#confirm-real-sms');
  const button = document.querySelector('#send-test-sms');
  let commandId = null;
  let submitted = false;

  try {
    const response = await fetch('/api/test-config', { cache: 'no-store' });
    if (!response.ok) throw new Error('test config unavailable');
    const config = await response.json();
    if (!form.isConnected) return;
    if (config.mode === 'admin-auth-required') {
      connection.textContent = t('adminRequired');
      form.innerHTML = `<a class="btn" href="/admin">${t('openAdmin')}</a>`;
      return;
    }
    if (config.mode !== 'one-shot-staging-test') throw new Error('test mode unsupported');
    destination.value = config.destination;
    message.value = config.message;
    connection.textContent = config.brokerConnected ? (lang === 'fa' ? 'اتصال staging برقرار است.' : 'Staging broker connected.') : t('brokerDown');
    button.disabled = !config.sendAvailable;
  } catch {
    connection.textContent = t('backendMissing');
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submitted || !checkbox.checked) return;
    const prompt = lang === 'fa'
      ? 'یک پیامک واقعی آزمایشی به شماره نمایش‌داده‌شده ارسال می‌شود. ادامه می‌دهید؟'
      : 'One real test SMS will be sent to the displayed number. Continue?';
    if (!window.confirm(prompt)) return;
    submitted = true;
    button.disabled = true;
    checkbox.disabled = true;
    result.textContent = t('working');
    try {
      const response = await fetch('/api/test-sms', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ confirm: true }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'send failed');
      commandId = data.id;
      while (commandId) {
        await new Promise((resolve) => setTimeout(resolve, 1200));
        const statusResponse = await fetch(`/api/test-sms/${encodeURIComponent(commandId)}`, { cache: 'no-store' });
        if (!statusResponse.ok) throw new Error('status unavailable');
        const status = await statusResponse.json();
        const statusLabels = {
          queued: t('working'), broker_accepted: t('brokerAccepted'), waiting_device: t('working'),
          modem_accepted: t('modemAccepted'), outcome_unknown: t('outcomeUnknown'),
          not_submitted: t('notSubmitted'), duplicate_refused: t('duplicateRefused'), device_error: t('deviceError'),
        };
        result.textContent = statusLabels[status.status] || t('working');
        if (!['queued', 'broker_accepted', 'waiting_device'].includes(status.status)) commandId = null;
      }
    } catch {
      result.textContent = t('sendError');
    }
  });
}

function app() {
  const root = document.querySelector('#app-root');
  if (!root) return;
  const route = location.hash.slice(1) || 'login';
  if (['login', 'register'].includes(route)) renderAuth(root, route);
  else renderDashboard(root, route);
  setLang();
  if (route === 'send') initializeTestForm();
}

window.addEventListener('hashchange', app);
app();
