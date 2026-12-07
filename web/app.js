//  Abdulkader Alrezej
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const source = window.TrafficSource;
  const language = window.SyLanguage;
  const t = (ar, en) => language.t(ar, en);
  const directions = ['rx', 'tx'];
  const directionName = d => d === 'rx' ? t('RX، الاستقبال', 'RX, receive') : t('TX، الإرسال', 'TX, transmit');
  let integer = new Intl.NumberFormat(language.locale);
  const cards = new Map();
  const notices = new Map();
  const tree = window.createTrafficTree(byId('topology'), {
    bytes: readableBytes, speed: value => readableRate(value).join(' ').trim(),
    packets: value => value == null ? '—' : integer.format(value),
    history: name => ledger.open(name)
  });
  const ledger = window.createConsumptionLedger(source, readableBytes, () => showLogin('session_expired'));
  const alerts = window.createAlertView();
  let previous = new Map();
  let previousAt = null;
  let previousUptime = null;
  let lastArrival = null;
  let receivedSample = false;
  let signedIn = false;
  let generation = 0;
  let timer = 0;
  let activeRequest = null;
  let page = 'traffic';

  function selectPage(next) {
    page = next;
    for (const name of ['traffic', 'alerts']) {
      const tab = byId(name + 'Tab'), active = name === next;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      byId(name + 'Page').hidden = !active;
    }
  }

  function interruptPoll() {
    generation++;
    clearTimeout(timer);
    activeRequest?.controller?.abort();
  }

  for (const name of ['traffic', 'alerts']) {
    const tab = byId(name + 'Tab');
    tab.addEventListener('click', () => {
      if (!signedIn || page === name) return;
      interruptPoll();
      selectPage(name);
      discardRates();
      schedule(0);
    });
    tab.addEventListener('keydown', event => {
      let next;
      switch (event.key) {
        case 'Home': next = 'traffic'; break;
        case 'End': next = 'alerts'; break;
        case 'ArrowLeft': case 'ArrowRight': next = name === 'traffic' ? 'alerts' : 'traffic'; break;
        default: return;
      }
      event.preventDefault();
      const target = byId(next + 'Tab');
      target.focus();
      target.click();
    });
  }

  const messages = {
    router_permission: ['رفض الراوتر قراءة بيانات الواجهات. تحقّق من صلاحيّتَي read وrest-api لحساب RouterOS.', 'The router denied access to interface data. Check the read and rest-api permissions for the RouterOS account.'],
    router_certificate: ['تعذّر التحقق من شهادة الراوتر. راجع اسم المضيف وشهادة الجهة المصدّرة في إعدادات الاتصال.', 'The router certificate could not be verified. Check the hostname and the certificate authority in the connection settings.'],
    router_unavailable: ['تعذّر الاتصال بالراوتر. تحقّق من عنوانه ومنفذ خدمة REST ثم أعد المحاولة.', 'Could not reach the router. Check its address and REST service port, then try again.'],
    router_response: ['وصل ردّ غير متوقّع من الراوتر. تحقّق من عنوان خدمة RouterOS REST وإصدار النظام.', 'The router returned an unexpected response. Check the RouterOS version and REST service address.'],
    session_expired: ['انتهت الجلسة. سجّل الدخول مجددًا.', 'Your session has expired. Sign in again.'],
    no_interfaces: ['لم يُرجع الراوتر أي واجهات.', 'The router returned no interfaces.'],
    stale: ['نعرض آخر عدّادات وصلت من الراوتر. يجري استئناف التحديث تلقائيًا.', 'Showing the last counters received from the router. Reconnecting automatically.'],
    reconnecting: ['لم تصل بيانات الواجهات. يجري إعادة الاتصال بالراوتر.', 'No interface data received. Reconnecting to the router.'],
    alerts_not_configured: ['سجل التنبيهات غير مُعدّ على الراوتر.', 'The alert log is not configured on this router.'],
    loading_interfaces: ['جارٍ قراءة الواجهات…', 'Reading interfaces…'],
    invalid_login: ['بيانات الدخول غير صحيحة.', 'Incorrect username or password.'],
    login_failed: ['تعذّر تسجيل الدخول. تحقّق من الاتصال وأعد المحاولة.', 'Could not sign in. Check the connection and try again.'],
    logout_failed: ['تعذّر تأكيد تسجيل الخروج. أعد المحاولة.', 'Could not confirm sign-out. Try again.'],
    dashboard_unavailable: ['تعذّر الوصول إلى لوحة المراقبة. تحقّق من الاتصال وأعد المحاولة.', 'Could not reach the dashboard. Check the connection and try again.']
  };

  function messageText(key) {
    return Object.hasOwn(messages, key) ? t(...messages[key]) : '';
  }

  function renderNotice(id, {key, prefix, error}) {
    const message = [messageText(prefix), messageText(key)].filter(Boolean).join(' ');
    const element = byId(id);
    element.hidden = !message;
    element.textContent = message;
    element.classList.toggle('error', error);
  }

  function notice(id, key, error = false, prefix = '') {
    const last = notices.get(id);
    if (last && last.key === key && last.prefix === prefix && last.error === error) return;
    const state = {key, prefix, error};
    notices.set(id, state);
    renderNotice(id, state);
  }

  function fieldCount(value) {
    if (typeof value === 'number' && !Number.isSafeInteger(value)) return null;
    return /^\d+$/.test(String(value)) ? BigInt(value) : null;
  }

  function secondsOfUptime(value) {
    const text = String(value ?? '').trim();
    if (/^\d+(\.\d+)?$/.test(text)) return Number(text);
    if (!text) return null;
    const units = {w: 604800, d: 86400, h: 3600, m: 60, s: 1, ms: .001, us: .000001, ns: 1e-9};
    let total = 0;
    const rest = text.replace(/(\d+(?:\.\d+)?)(ms|us|ns|[wdhms])/g, (_, n, u) => {
      total += Number(n) * units[u];
      return '';
    });
    if (!rest) return total;
    const time = /^(\d+):(\d{2}):(\d{2}(?:\.\d+)?)$/.exec(rest);
    return time ? total + Number(time[1]) * 3600 + Number(time[2]) * 60 + Number(time[3]) : null;
  }

  function flag(value) {
    if (value === true || value === 'true' || value === 'yes') return true;
    if (value === false || value === 'false' || value === 'no') return false;
    return null;
  }

  function counters(row) {
    const result = {};
    for (const d of directions) {
      result[d] = {bytes: fieldCount(row[d + '-byte']), packets: fieldCount(row[d + '-packet'])};
    }
    return result;
  }

  function rate(current, earlier, elapsed) {
    if (current == null || earlier == null || current < earlier || !(elapsed > 0)) return null;
    return Number(current - earlier) / elapsed;
  }

  function readableRate(value) {
    if (value == null) return ['—', ''];
    const units = ['bps', 'Kbps', 'Mbps', 'Gbps', 'Tbps', 'Pbps'];
    let index = 0;
    while (value >= 1000 && index < units.length - 1) { value /= 1000; index++; }
    return [value.toFixed(index === 0 || value >= 100 ? 0 : 1), units[index]];
  }

  function readableBytes(bytes) {
    if (bytes == null) return '—';
    const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB'];
    let divisor = 1n, index = 0;
    while (bytes >= divisor * 1000n && index < units.length - 1) { divisor *= 1000n; index++; }
    if (!index) return String(bytes) + ' B';
    const hundredths = (bytes * 100n + divisor / 2n) / divisor;
    return (hundredths / 100n) + '.' + String(hundredths % 100n).padStart(2, '0') + ' ' + units[index];
  }

  function gaugeCeiling(bps) {
    const power = 10 ** Math.floor(Math.log10(Math.max(1000, bps)));
    return [1, 2, 5, 10].find(n => n * power >= bps) * power;
  }

  function point(f, radius) {
    const a = (135 + 270 * f) * Math.PI / 180;
    return [(79 + radius * Math.cos(a)).toFixed(2), (60 + radius * Math.sin(a)).toFixed(2)];
  }
  const arc = 'M' + point(0, 43) + 'A43,43 0 1 1 ' + point(1, 43);
  let ticks = '';
  for (let i = 0; i <= 20; i++) {
    ticks += 'M' + point(i / 20, 49) + 'L' + point(i / 20, i % 5 ? 51 : 54);
  }

  const portShapes = {
    ether: '<path d="M3 5h18v12h-5v3H8v-3H3zM7 6v4m3-4v4m4-4v4m3-4v4"/>',
    bridge: '<path d="M2 15h20M5 19V5m14 14V5M5 7q7 12 14 0M9 12v3m6-3v3"/>',
    vlan: '<path d="m2 8 10-5 10 5-10 5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
    pppoe: '<path d="m10 8 3-3a4 4 0 0 1 6 6l-3 3M14 16l-3 3a4 4 0 0 1-6-6l3-3m1 5 6-6"/>',
    generic: '<path d="M8 3h8v6H8zM3 16h7v5H3zm11 0h7v5h-7zM12 9v4m-6 3v-3h12v3"/>'
  };
  const brokenLink = '<path d="m7 10-2 2a4 4 0 0 0 6 6l2-2m4-2 2-2a4 4 0 0 0-6-6l-2 2M3 5l3 2m2-5 1 3m12 14-3-2m-2 5-1-3"/>';
  const unknownLink = '<path d="M5 12h14"/>';
  const linkStates = {
    up: ['نشطة', 'Active', portShapes.pppoe],
    down: ['غير نشطة', 'Inactive', brokenLink],
    disabled: ['معطّلة', 'Disabled', brokenLink],
    unknown: ['حالة غير متاحة', 'Status unavailable', unknownLink],
    stale: ['حالة غير متاحة', 'Status unavailable', unknownLink]
  };
  const counterHeaders = [
    ['الاتجاه', 'Direction'], ['إجمالي البايتات', 'Total bytes'], ['إجمالي الحزم', 'Total packets'], ['حزمة / ثانية', 'Packets/s']
  ];

  function dial(d) {
    return '<div class="gauge ' + d + '"><svg class="gauge-svg" viewBox="17 0 124 110" role="img"><path class="markings" d="' + ticks + '"/>' +
      '<path class="track" d="' + arc + '" stroke-linecap="round"/><path class="fill" d="' + arc + '" pathLength="100" stroke-linecap="round"/>' +
      '<text class="dial-direction" x="79" y="42" text-anchor="middle">' + d.toUpperCase() + '</text>' +
      '<text class="reading" x="79" y="67" text-anchor="middle"></text><text class="unit" x="79" y="81" text-anchor="middle"></text>' +
      '<text class="scale" x="44" y="105" text-anchor="middle">0</text><text class="scale limit" x="137" y="105" text-anchor="end"></text></svg></div>';
  }

  function createCard() {
    const node = document.createElement('article');
    node.className = 'interface-card';
    node.innerHTML = '<div class="card-heading"><div class="name-wrap"><svg class="icon port-icon" viewBox="0 0 24 24" aria-hidden="true"></svg>' +
      '<div><h2><bdi></bdi></h2><small></small></div></div><span class="card-status">' +
      '<svg class="icon link-state-icon" viewBox="0 0 24 24" aria-hidden="true"></svg><span class="state-label"></span></span></div>' +
      '<div class="gauges">' + dial('rx') + '<span class="card-link-speed" role="img"><bdi dir="ltr"></bdi></span>' + dial('tx') + '</div>' +
      '<table class="readings"><thead><tr>' + counterHeaders.map(() => '<th scope="col"></th>').join('') + '</tr></thead><tbody>' +
      directions.map(d => '<tr class="' + d + '"><th scope="row">' +
        (d === 'rx' ? '↓' : '↑') + '</th><td></td><td></td><td></td></tr>').join('') + '</tbody></table>';
    const gauges = {};
    for (const d of directions) {
      const svg = node.querySelector('.gauge.' + d + ' svg');
      gauges[d] = {svg, rowHeader: node.querySelector('tr.' + d + ' th'), fill: svg.querySelector('.fill'),
        reading: svg.querySelector('.reading'), unit: svg.querySelector('.unit'), limit: svg.querySelector('.limit'),
        cells: node.querySelectorAll('tr.' + d + ' td')};
    }
    const card = {node, gauges, name: node.querySelector('h2 bdi'), type: node.querySelector('small'),
      icon: node.querySelector('.port-icon'), state: node.querySelector('.card-status'), stateIcon: node.querySelector('.link-state-icon'),
      stateLabel: node.querySelector('.state-label'), linkSpeed: node.querySelector('.card-link-speed'), max: null, identity: ''};
    localizeCard(card);
    return card;
  }

  function localizeCard(card) {
    card.node.querySelectorAll('.readings thead th').forEach((th, i) => { th.textContent = t(...counterHeaders[i]); });
    card.linkSpeed.title = t('سرعة ارتباط المنفذ', 'Port link speed');
    for (const d of directions) {
      const gauge = card.gauges[d];
      gauge.direction = directionName(d);
      gauge.rowHeader.title = gauge.direction;
      gauge.rowHeader.setAttribute('aria-label', gauge.direction);
    }
  }

  function renderRate(gauge, bps, ceiling) {
    const [number, unit] = readableRate(bps);
    gauge.reading.textContent = number;
    gauge.unit.textContent = unit;
    gauge.svg.setAttribute('aria-label', gauge.direction + t('، ', ', ') + (bps == null ? t('السرعة غير متاحة', 'rate unavailable') : number + ' ' + unit));
    gauge.limit.textContent = ceiling ? readableRate(ceiling).join(' ').replace('.0 ', ' ') : '—';
    gauge.fill.style.display = bps > 0 ? '' : 'none';
    gauge.fill.setAttribute('stroke-dasharray', (ceiling ? 100 * (bps || 0) / ceiling : 0) + ' 100');
  }

  function updateLink(card, state, rate) {
    const languageChanged = card.lang !== language.lang;
    if (card.state.dataset.state !== state || languageChanged) {
      const [arabic, english, icon] = linkStates[state];
      card.state.dataset.state = state;
      card.stateIcon.innerHTML = icon;
      card.stateLabel.textContent = t(arabic, english);
    }
    const speed = state === 'up' && rate ? String(rate).replace(/^(\d+(?:\.\d+)?)\s*([kmgt]?bps)$/i, '$1 $2') : '—';
    if (card.linkSpeed.textContent !== speed || languageChanged) {
      card.linkSpeed.firstElementChild.textContent = speed;
      card.linkSpeed.setAttribute('aria-label', card.linkSpeed.title + ' ' + (speed === '—' ? t('غير متاحة', 'unavailable') : speed));
    }
    card.lang = language.lang;
  }

  function clearRateDisplay() {
    tree.stale();
    for (const card of cards.values()) {
      updateLink(card, 'stale', null);
      for (const d of directions) {
        renderRate(card.gauges[d], null, card.max);
        card.gauges[d].cells[2].textContent = '—';
      }
    }
  }

  function discardRates() {
    previous.clear();
    previousAt = previousUptime = lastArrival = null;
    clearRateDisplay();
  }

  function measure(row, earlier, elapsed) {
    const current = counters(row);
    const running = flag(row.running);
    const state = flag(row.disabled) === true ? 'disabled' : running === true ? 'up' : running === false ? 'down' : 'unknown';
    const identity = JSON.stringify([row.type, row.name, row.user || '']);
    const comparable = earlier && earlier.identity === identity && earlier.state === state;
    const speeds = {}, pps = {};
    for (const d of directions) {
      const base = comparable ? earlier.counts[d] : {};
      const bytes = rate(current[d].bytes, base.bytes, elapsed);
      speeds[d] = bytes == null ? null : bytes * 8;
      pps[d] = rate(current[d].packets, base.packets, elapsed);
    }
    return {row, counts: current, identity, speeds, pps, state};
  }

  function updateCard(card, sample, stale = false) {
    const {row, counts: current, identity, speeds, pps, state} = sample;
    card.sample = sample;
    const name = String(row.name), type = String(row.type || '—');
    const diagram = type.toLowerCase().startsWith('pppoe') ? 'pppoe' : type.toLowerCase();
    if (identity !== card.identity) {
      card.name.textContent = name;
      card.icon.innerHTML = Object.hasOwn(portShapes, diagram) ? portShapes[diagram] : portShapes.generic;
      card.identity = identity;
      card.max = null;
    }
    card.type.textContent = type + (flag(row.dynamic) === true ? t(' · ديناميكية', ' · Dynamic') : '');
    updateLink(card, stale ? 'stale' : state, row.linkRate);
    for (const d of directions) {
      if (speeds[d] != null) card.max = Math.max(card.max || 0, gaugeCeiling(speeds[d]));
    }
    for (const d of directions) {
      const gauge = card.gauges[d], counts = current[d];
      renderRate(gauge, stale ? null : speeds[d], card.max);
      const [bytes, packets, packetRate] = gauge.cells;
      bytes.textContent = readableBytes(counts.bytes);
      bytes.title = counts.bytes == null ? '' : integer.format(counts.bytes) + ' B';
      packets.textContent = counts.packets == null ? '—' : integer.format(counts.packets);
      packetRate.textContent = stale || pps[d] == null ? '—' : integer.format(Math.round(pps[d]));
    }
  }

  function display(snapshot, receivedAt) {
    if (!snapshot || !Array.isArray(snapshot.interfaces)) throw new Error('invalid_sample');
    const uptime = secondsOfUptime(snapshot.uptime);
    const reboot = uptime != null && previousUptime != null && uptime < previousUptime;
    const at = Number.isFinite(snapshot.sampleTimeMs) ? snapshot.sampleTimeMs : receivedAt;
    const arrival = performance.now();
    const clockJump = previousAt != null && lastArrival != null &&
      Math.abs((at - previousAt) - (arrival - lastArrival)) > Math.max(3000, source.snapshotIdleMs || 4500);
    if (reboot || clockJump || (previousAt != null && at < previousAt)) {
      discardRates();
      for (const card of cards.values()) card.max = null;
    }
    if (at === previousAt) {
      if (performance.now() - lastArrival >= 4500) stale(null, true);
      return;
    }
    const elapsed = previousAt == null ? 0 : (at - previousAt) / 1000;
    const next = new Map();
    const physical = new Set();
    for (const row of snapshot.interfaces) {
      if (!row || typeof row.name !== 'string') continue;
      const key = row['.id'] || row.name;
      const sample = measure(row, previous.get(key), elapsed);
      next.set(key, sample);
      if (row.type !== 'ether') continue;
      physical.add(key);
      let card = cards.get(key);
      if (!card) {
        card = createCard();
        cards.set(key, card);
        byId('interfaces').append(card.node);
      }
      updateCard(card, sample);
    }
    for (const [key, card] of cards) {
      if (!physical.has(key)) { card.node.remove(); cards.delete(key); }
    }
    previous = next;
    previousAt = at;
    previousUptime = uptime;
    lastArrival = arrival;
    receivedSample = true;
    byId('interfaces').dataset.stale = 'false';
    tree.update([...next.values()], ledger.available);
    notice('notice', next.size ? '' : 'no_interfaces');
  }

  function stale(code, pending = false) {
    if (pending) clearRateDisplay();
    else discardRates();
    byId('interfaces').dataset.stale = 'true';
    notice('notice', receivedSample ? 'stale' : 'reconnecting', true, code);
  }

  function schedule(delay) {
    clearTimeout(timer);
    if (signedIn && !document.hidden) timer = setTimeout(poll, delay);
  }

  async function poll() {
    if (activeRequest || !signedIn || document.hidden) return;
    const readingAlerts = page === 'alerts';
    const request = {generation, start: performance.now(), controller: readingAlerts ? new AbortController() : null};
    activeRequest = request;
    const current = () => signedIn && !document.hidden && generation === request.generation;
    const idleLimit = source.snapshotIdleMs || 4500;
    let watchdog = readingAlerts ? 0 : setTimeout(checkProgress, idleLimit);
    function checkProgress() {
      if (!current()) return;
      const lastProgress = Math.max(request.start, source.lastReadProgressAt || 0);
      const remaining = idleLimit - (performance.now() - lastProgress);
      if (remaining > 0) watchdog = setTimeout(checkProgress, remaining);
      else stale(null, true);
    }
    let failed = false;
    let nextTrafficInterval = source.trafficIntervalMs || 1000;
    try {
      if (readingAlerts) {
        const result = await source.alerts({signal: request.controller.signal});
        if (current()) alerts.display(result);
      } else {
        const sample = await source.snapshot();
        if (Number.isSafeInteger(sample.phaseEdgeMs) && Number.isSafeInteger(sample.sampleTimeMs)) {
          const phase = (sample.sampleTimeMs - sample.phaseEdgeMs) % 1000;
          nextTrafficInterval = (1065 - phase) % 1000;
          if (nextTrafficInterval < 450) nextTrafficInterval += 1000;
        }
        if (current()) display(sample, (request.start + performance.now()) / 2);
      }
    } catch (err) {
      if (current()) {
        if (err.message === 'unauthorized') showLogin('session_expired');
        else if (readingAlerts) alerts.failed(() => messageText(err.message));
        else { failed = true; stale(err.message); }
      }
    } finally {
      clearTimeout(watchdog);
      activeRequest = null;
      const elapsed = performance.now() - request.start;
      const interval = readingAlerts ? 10000 : nextTrafficInterval;
      const cooldown = !source.trafficIntervalMs ? 0 : readingAlerts
        ? Math.min(6000, Math.max(1200, elapsed * 2))
        : Math.min(6000, Math.max(150, elapsed * 0.5));
      const delay = Math.max(cooldown, failed ? 2000 : interval - elapsed);
      schedule(request.generation === generation ? delay : 0);
    }
  }

  function showLogin(message = '') {
    interruptPoll();
    signedIn = false;
    byId('dashboard').hidden = true;
    byId('login').hidden = false;
    byId('authPending').hidden = true;
    byId('password').value = '';
    ledger.close();
    alerts.reset();
    tree.clear();
    byId('interfaces').replaceChildren();
    cards.clear();
    discardRates();
    notice('loginMessage', message, true);
  }
  function showDashboard() {
    generation++;
    signedIn = true;
    selectPage('traffic');
    alerts.reset();
    byId('login').hidden = true;
    byId('dashboard').hidden = false;
    byId('authPending').hidden = true;
    byId('modeHint').hidden = source.topology === true;
    receivedSample = false;
    notice('notice', 'loading_interfaces');
    schedule(0);
  }
  byId('loginForm').addEventListener('submit', async event => {
    event.preventDefault();
    const submit = event.currentTarget.querySelector('button');
    if (submit.disabled) return;
    submit.disabled = true;
    notice('loginMessage', '');
    try {
      await source.login(byId('password').value);
      byId('password').value = '';
      showDashboard();
    } catch (err) {
      const rejected = err.message === 'unauthorized';
      const code = rejected ? 'invalid_login' : Object.hasOwn(messages, err.message) ? err.message : 'login_failed';
      notice('loginMessage', code, true);
    } finally { submit.disabled = false; }
  });
  byId('logout').addEventListener('click', async event => {
    const button = event.currentTarget;
    button.disabled = true;
    signedIn = false;
    interruptPoll();
    try {
      await source.logout();
      showLogin();
    } catch (err) {
      if (err.message === 'unauthorized') showLogin();
      else {
        signedIn = true;
        if (page === 'alerts') alerts.failed(() => messageText('logout_failed'));
        else notice('notice', 'logout_failed', true);
        schedule(1000);
      }
    } finally { button.disabled = false; }
  });
  document.addEventListener('visibilitychange', () => {
    if (!signedIn) return;
    interruptPoll();
    discardRates();
    if (!document.hidden) {
      byId('interfaces').dataset.stale = 'true';
      schedule(0);
    }
  });
  window.addEventListener('sytm:language', () => {
    integer = new Intl.NumberFormat(language.locale);
    for (const [id, state] of notices) renderNotice(id, state);
    for (const card of cards.values()) {
      localizeCard(card);
      updateCard(card, card.sample, card.state.dataset.state === 'stale');
    }
    tree.refreshLanguage();
    alerts.refreshLanguage();
    ledger.refreshLanguage();
  });
  async function start() {
    try {
      if (await source.resume()) showDashboard();
      else showLogin();
    } catch (err) {
      showLogin(err.message === 'unauthorized' ? '' : 'dashboard_unavailable');
    }
  }
  start();
})();
