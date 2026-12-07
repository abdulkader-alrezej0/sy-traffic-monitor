//  Abdulkader Alrezej
(() => {
  'use strict';
  const key = 'sytm.language';
  const arabic = {
    'Language': 'اللغة',
    'Loading dashboard…': 'جارٍ تحميل لوحة المراقبة…',
    'MikroTik Traffic Monitor': 'مراقبة ترافيك المايكروتك',
    'Administrator sign-in': 'تسجيل دخول المدير',
    'Username': 'اسم المستخدم',
    'Password': 'كلمة المرور',
    'Sign in': 'دخول',
    'Monitoring pages': 'صفحات المراقبة',
    'Interface traffic': 'حركة الواجهات',
    'Alerts': 'التنبيهات',
    'Version': 'الإصدار',
    'Sign out': 'تسجيل الخروج',
    'Connection tree': 'شجرة الاتصالات',
    'Interface paths and usage history are available in the standalone edition installed on the router.':
      'تتوفر تفاصيل المسار وسجل الاستهلاك في النسخة المستقلة المثبّتة على الراوتر.',
    'Router alerts': 'تنبيهات الراوتر',
    'Severity': 'الدرجة',
    'All severities': 'كل الدرجات',
    'Critical': 'حرج',
    'Error': 'خطأ',
    'Warning': 'تحذير',
    'Source': 'المصدر',
    'All sources': 'كل المصادر',
    'Recorded alerts': 'التنبيهات المسجّلة',
    'Alert': 'التنبيه',
    'Count': 'التكرار',
    'Last seen': 'آخر ظهور'
  };
  let lang = 'en';
  try { if (localStorage.getItem(key) === 'ar') lang = 'ar'; } catch {}
  const t = (ar, en) => lang === 'ar' ? ar : en;
  window.SyLanguage = {
    get lang() { return lang; },
    get locale() { return t('ar', 'en-US'); },
    t
  };

  const staticText = [];
  for (const root of document.querySelectorAll('#login, #dashboard')) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const english = node.data.trim();
      if (Object.hasOwn(arabic, english)) {
        staticText.push([node, node.data, node.data.replace(english, arabic[english])]);
      }
    }
  }
  const labels = [...document.querySelectorAll('[aria-label]')]
    .map(el => [el, el.getAttribute('aria-label')]).filter(([,en]) => Object.hasOwn(arabic, en));
  const selectors = document.querySelectorAll('.language-select');
  const password = document.getElementById('password');
  function apply() {
    document.documentElement.lang = lang;
    document.documentElement.dir = t('rtl', 'ltr');
    document.querySelector('.loading-note').textContent = t(arabic['Loading dashboard…'], 'Loading dashboard…');
    if (password.validity.customError) password.setCustomValidity(t('أدخل كلمة المرور.', 'Enter your password.'));
    for (const [node, en, ar] of staticText) node.data = t(ar, en);
    for (const [el, en] of labels) el.setAttribute('aria-label', t(arabic[en], en));
    for (const selector of selectors) selector.value = lang;
  }
  function select(value) {
    const next = value === 'ar' ? 'ar' : 'en';
    if (next === lang) return;
    lang = next;
    apply();
    window.dispatchEvent(new Event('sytm:language'));
  }
  for (const selector of selectors) {
    selector.addEventListener('change', () => {
      select(selector.value);
      try { localStorage.setItem(key, lang); } catch {}
    });
  }
  password.addEventListener('invalid', () => {
    if (password.validity.valueMissing) password.setCustomValidity(t('أدخل كلمة المرور.', 'Enter your password.'));
  });
  password.addEventListener('input', () => password.setCustomValidity(''));
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) select(event.newValue);
  });
  apply();
})();
