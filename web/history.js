//  Abdulkader Alrezej
(() => {
  'use strict';
  const daySeconds = 86400,
    hourSeconds = 3600;
  const startOf = (seconds, step) => Math.floor(seconds / step) * step;
  const seconds = (n) => Number.isSafeInteger(n) && n >= 0;
  const sum = (counters) => counters.reduce((acc, x) => acc + x, 0n);
  function values(list) {
    if (
      !Array.isArray(list) ||
      list.length !== 4 ||
      !list.every((v) => typeof v === 'string' && /^\d+$/.test(v))
    )
      throw Error('invalid_history');
    return list.map(BigInt);
  }
  function periodData(series, info, period) {
    if (!seconds(info.asOf) || !seconds(series.since) || !seconds(series.asOf) || series.since > series.asOf)
      throw Error('invalid_history');
    const all = period === 'all',
      hourly = period === '1' || period === '48h',
      step = hourly ? hourSeconds : daySeconds;
    const source = hourly ? series.hours : series.days;
    if (!Array.isArray(source)) throw Error('invalid_history');
    const recorded = new Map();
    for (const r of source) {
      if (!Array.isArray(r) || r.length < 7 || !seconds(r[0]) || !seconds(r[5]))
        throw Error('invalid_history');
      recorded.set(r[0], {
        start: r[0],
        counters: values(r.slice(1, 5)),
        coverage: r[5],
        partial: r[6] === true
      });
    }
    const today = startOf(info.asOf, daySeconds);
    const retention = Math.max(1, Number(hourly ? info.hourlyRetention : info.dailyRetention) || 1);
    let windowStart = today;
    if (all) windowStart = startOf(series.asOf, step) - (retention - 1) * step;
    else if (period === '48h') windowStart = startOf(info.asOf, step) - (Math.min(retention, 48) - 1) * step;
    else if (!hourly) windowStart = today - (Number(period) - 1) * daySeconds;
    const first = Math.max(startOf(series.since, step), windowStart);
    const last = startOf(Math.min(info.asOf, series.asOf), step);
    const rows = [];
    for (let start = first; start <= last; start += step) {
      const record = recorded.get(start);
      if (!record || !record.coverage) {
        rows.push({ start, missing: true });
        continue;
      }
      const observedLimit = Math.min(record.start + step, info.asOf);
      const inProgress = observedLimit < record.start + step;
      const partial = record.partial || record.coverage + 1 < observedLimit - record.start;
      rows.push({ ...record, partial, inProgress });
    }
    const measured = rows.filter((r) => !r.missing);
    const totals = all
      ? values(series.total)
      : measured.length
        ? [0, 1, 2, 3].map((i) => sum(measured.map((r) => r.counters[i])))
        : null;
    return { hourly, all, rows, totals };
  }
  const messages = {
    title: ['سجل الاستهلاك', 'Usage history'],
    close: ['إغلاق ×', 'Close ×'],
    closeLabel: ['إغلاق سجل الاستهلاك', 'Close usage history'],
    interface: ['الواجهة', 'Interface'],
    period: ['الفترة', 'Period'],
    today: ['اليوم', 'Today'],
    last48: ['آخر 48 ساعة', 'Last 48 hours'],
    last7: ['آخر 7 أيام', 'Last 7 days'],
    last30: ['آخر 30 يومًا', 'Last 30 days'],
    all: ['كامل السجل', 'All time'],
    retry: ['إعادة المحاولة', 'Retry'],
    receivedTotal: ['الاستقبال RX', 'Received (RX)'],
    sentTotal: ['الإرسال TX', 'Sent (TX)'],
    recordedTotal: ['إجمالي الاستهلاك المسجّل', 'Total recorded usage'],
    received: ['الاستقبال', 'Received'],
    sent: ['الإرسال', 'Sent'],
    rxLegend: ['استقبال', 'Receive'],
    txLegend: ['إرسال', 'Send'],
    details: ['تفاصيل القراءات', 'Usage details'],
    scrollDetails: ['تمرير تفاصيل الاستهلاك', 'Scroll usage details'],
    sum: ['المجموع', 'Total'],
    coverage: ['التغطية', 'Coverage'],
    archived: ['مؤرشف', 'Archived'],
    storage_error: ['تعذّر الحفظ على مساحة التخزين الدائمة. راجع مساحة الراوتر وآخر نقطة حفظ.',
      'Could not save to persistent storage. Check free space on the router and the last save time.'],
    clock_error: ['توقيت الراوتر غير صالح للتسجيل. تحقّق من الساعة.', 'Check the router clock before recording usage.'],
    capacity: ['بلغ سجل الاستهلاك سعة التخزين المتاحة. قد تكون بعض القراءات غير محفوظة.',
      'Usage history storage is full. Some readings may be missing.'],
    failed: ['تعذّرت قراءة سجل الاستهلاك من الراوتر.', 'Could not read usage history from the router.'],
    loadingIndex: ['جارٍ قراءة فهرس السجل…', 'Loading interface history…'],
    emptyIndex: ['لم تتوفر بيانات استهلاك محفوظة بعد.', 'No usage history has been saved yet.'],
    unknownInterface: ['لم يُسجّل استهلاك لهذه الواجهة بعد. يمكنك اختيار واجهة أخرى.',
      'There is no usage history for this interface yet. Select another interface.'],
    loading: ['جارٍ قراءة استهلاك الواجهة…', 'Loading usage for this interface…'],
    incompleteStatus: ['حالة التسجيل غير مكتملة.', 'Recording status is incomplete.'],
    lastReading: ['توقيت UTC · آخر قراءة', 'UTC · Last reading'],
    lastSave: ['آخر حفظ', 'Last saved'],
    firstSave: ['بانتظار أول حفظ دائم', 'Awaiting first save'],
    packet: ['حزمة', 'packet'],
    packets: ['حزمة', 'packets'],
    partialNote: ['فجوة أو تغطية جزئية في السجل. تُجمع القراءات المقاسة فقط.',
      'Some periods have gaps or partial coverage. Totals include recorded readings only.'],
    noReadings: ['لا توجد قراءات لهذه الواجهة في الفترة المختارة.', 'No readings for this interface in the selected period.'],
    hourly: ['الاستهلاك بالساعة', 'Hourly usage'],
    daily: ['الاستهلاك اليومي', 'Daily usage'],
    gap: ['فجوة في التسجيل', 'Gap in recording'],
    partial: ['تسجيل جزئي', 'Partial'],
    recording: ['جارٍ التسجيل', 'Recording'],
    complete: ['مكتمل', 'Complete']
  };
  const text = (key) => window.SyLanguage.t(...messages[key]);
  function statusKey(code, fallback) {
    return ['storage_error', 'clock_error', 'capacity'].includes(code) ? code : fallback;
  }
  function element(name, text, cls) {
    const el = document.createElement(name);
    if (text != null) el.textContent = text;
    if (cls) el.className = cls;
    return el;
  }
  if (typeof window === 'undefined' && typeof module === 'object') {
    module.exports = { periodData };
    return;
  }

  window.createConsumptionLedger = (source, formatBytes, unauthorized) => {
    const available = typeof source?.historyIndex === 'function' && typeof source?.history === 'function';
    let dlg = null,
      info = null,
      series = null,
      serial = 0,
      feedbackKey = '';
    let numbers, date, time;
    function setFormats() {
      const locale = window.SyLanguage.locale;
      numbers = new Intl.NumberFormat(locale, {numberingSystem: 'latn'});
      date = new Intl.DateTimeFormat(locale, {
        timeZone: 'UTC', year: 'numeric', month: 'short', day: 'numeric', calendar: 'gregory', numberingSystem: 'latn'
      });
      time = new Intl.DateTimeFormat(locale, {
        timeZone: 'UTC', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', numberingSystem: 'latn'
      });
    }
    function labelFor(r, hourly, includeDay = false) {
      const start = new Date(r.start * 1000);
      if (!hourly) return date.format(start);
      return (includeDay ? date.format(start) + ' · ' : '') +
        time.format(start) + ' – ' + time.format(new Date((r.start + hourSeconds) * 1000));
    }
    function setFeedback(key) {
      feedbackKey = key;
      ref('.hist-feedback').textContent = key ? text(key) : '';
    }
    function interfaceLabel(item) {
      const role = item.type === 'ether' ? 'Ethernet' : item.type === 'vlan' ? 'VLAN' : 'PPPoE';
      return item.name + ' · ' + role + (item.active === false ? ' · ' + text('archived') : '');
    }
    const ref = (s) => dlg.querySelector(s);
    function create() {
      dlg = element('dialog', null, 'hist-dialog');
      dlg.setAttribute('aria-labelledby', 'hist-title');
      dlg.innerHTML =
        '<div class="hist-head"><div><h2 id="hist-title" data-hist-text="title"></h2><span class="hist-asof"></span></div><button type="button" class="hist-close" data-hist-text="close"></button></div>' +
        '<div class="hist-body"><div class="hist-controls"><label for="hist-if"><span data-hist-text="interface"></span><select id="hist-if" dir="auto"></select></label><label for="hist-period"><span data-hist-text="period"></span><select id="hist-period"><option value="1" data-hist-text="today"></option><option value="48h" data-hist-text="last48"></option><option value="7" selected data-hist-text="last7"></option><option value="30" data-hist-text="last30"></option><option value="all" data-hist-text="all"></option></select></label></div>' +
        '<div class="hist-feedback" role="status"></div><button class="hist-retry" type="button" hidden data-hist-text="retry"></button>' +
        '<div class="hist-results" hidden><div class="hist-totals"><div class="hist-rx"><span data-hist-text="receivedTotal"></span><strong></strong><small></small></div><div class="hist-tx"><span data-hist-text="sentTotal"></span><strong></strong><small></small></div><div class="hist-sum"><span data-hist-text="recordedTotal"></span><strong></strong><small></small></div></div>' +
        '<section class="hist-chart"><div class="hist-chart-head"><h3></h3><div class="hist-legend"><span data-hist-text="rxLegend"></span><span data-hist-text="txLegend"></span></div></div><div class="hist-plot" aria-hidden="true"><div class="hist-yaxis"></div><div class="hist-bars"></div></div><div class="hist-xaxis"></div></section>' +
        '<section class="hist-details"><h3 data-hist-text="details"></h3><p class="hist-gap-note"></p><div class="hist-table-wrap" tabindex="0"><table><thead><tr><th data-hist-text="period"></th><th data-hist-text="received"></th><th data-hist-text="sent"></th><th data-hist-text="sum"></th><th data-hist-text="coverage"></th></tr></thead><tbody></tbody></table></div></section></div></div>';
      refreshLanguage();
      ref('.hist-close').onclick = () => dlg.close();
      dlg.addEventListener('close', () => {
        if (!dlg.open) reset();
      });
      ref('#hist-if').onchange = load;
      ref('#hist-period').onchange = () => {
        if (series) render();
      };
      ref('.hist-retry').onclick = () =>
        open(info?.interfaces.find((item) => item.key === ref('#hist-if').value)?.name);
      document.body.append(dlg);
    }
    function refreshLanguage() {
      if (!dlg) return;
      setFormats();
      for (const el of dlg.querySelectorAll('[data-hist-text]')) el.textContent = text(el.dataset.histText);
      ref('.hist-close').setAttribute('aria-label', text('closeLabel'));
      ref('.hist-table-wrap').setAttribute('aria-label', text('scrollDetails'));
      const items = new Map((info?.interfaces || []).map((item) => [String(item.key), item]));
      for (const option of ref('#hist-if').options) {
        const item = items.get(option.value);
        if (item) option.textContent = interfaceLabel(item);
      }
      if (series && dlg.open) render();
      else setFeedback(feedbackKey);
    }
    function reset() {
      ++serial;
      info = null;
      series = null;
      ref('.hist-asof').textContent = '';
      ref('#hist-if').replaceChildren();
      ref('.hist-results').hidden = true;
      setFeedback('');
      ref('.hist-retry').hidden = true;
      ref('.hist-details tbody').replaceChildren();
      ref('.hist-bars').replaceChildren();
      for (const el of dlg.querySelectorAll('.hist-totals strong, .hist-totals small')) el.textContent = '';
    }
    function fail(err, request) {
      if (!dlg.open || serial !== request) return;
      if (err.message === 'unauthorized') {
        dlg.close();
        unauthorized();
        return;
      }
      series = null;
      ref('.hist-results').hidden = true;
      setFeedback(statusKey(err.message, 'failed'));
      ref('.hist-retry').hidden = false;
    }
    async function open(name) {
      if (!available) return;
      if (!dlg) create();
      reset();
      if (!dlg.open) dlg.showModal();
      const request = serial;
      setFeedback('loadingIndex');
      try {
        const index = await source.historyIndex();
        if (serial !== request || !dlg.open) return;
        if (!Array.isArray(index?.interfaces)) throw Error('invalid_history');
        info = index;
        const select = ref('#hist-if');
        const sorted = [...info.interfaces].sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
        for (const item of sorted) {
          select.add(new Option(interfaceLabel(item), item.key));
        }
        if (!info.interfaces.length) {
          setFeedback(statusKey(index.status, 'emptyIndex'));
          ref('.hist-retry').hidden = false;
          return;
        }
        const match =
          info.interfaces.find((x) => x.name === name && x.active !== false) ||
          info.interfaces.find((x) => x.name === name);
        if (match) select.value = match.key;
        if (name && !match) {
          select.selectedIndex = -1;
          setFeedback('unknownInterface');
          ref('.hist-retry').hidden = false;
          return;
        }
        await load();
      } catch (err) {
        fail(err, request);
      }
    }
    async function load() {
      if (!info) return;
      const request = ++serial,
        key = ref('#hist-if').value;
      ref('.hist-results').hidden = true;
      ref('.hist-retry').hidden = true;
      setFeedback('loading');
      series = null;
      try {
        const item = await source.history(key);
        if (serial !== request || !dlg.open) return;
        if (String(item.key) !== String(key)) throw Error('invalid_history');
        series = item;
        render();
      } catch (err) {
        fail(err, request);
      }
    }
    function render() {
      const period = ref('#hist-period').value;
      const { rows, hourly, totals, all } = periodData(series, info, period);
      const valueLabel = (n) => (n === null ? '—' : formatBytes(n));
      ref('.hist-results').hidden = false;
      setFeedback(statusKey(info.status, info.status && info.status !== 'ok' ? 'incompleteStatus' : ''));
      ref('.hist-asof').textContent =
        text('lastReading') + ' ' +
        date.format(new Date(series.asOf * 1000)) +
        ' ' +
        time.format(new Date(series.asOf * 1000)) +
        (series.savedAt
          ? ' · ' + text('lastSave') + ' ' +
            date.format(new Date(series.savedAt * 1000)) +
            ' ' +
            time.format(new Date(series.savedAt * 1000))
          : ' · ' + text('firstSave'));
      const totalsToShow = totals ? [totals[0], totals[1], totals[0] + totals[1]] : [null, null, null];
      const packetsToShow = totals ? [totals[2], totals[3], totals[2] + totals[3]] : [];
      [...dlg.querySelectorAll('.hist-totals > div')].forEach((card, i) => {
        card.querySelector('strong').textContent = valueLabel(totalsToShow[i]);
        card.title = totals ? numbers.format(totalsToShow[i]) + ' B' : '';
        card.querySelector('small').textContent = totals ? numbers.format(packetsToShow[i]) + ' ' + text(packetsToShow[i] === 1n ? 'packet' : 'packets') : '';
      });
      const notes = [];
      if (all)
        notes.push(
          window.SyLanguage.t(
            'الإجمالي منذ بدء التسجيل، والتفاصيل اليومية المحفوظة حتى ' + numbers.format(info.dailyRetention) + ' يومًا.',
            'Totals cover all recorded usage. Daily details are retained for up to ' + numbers.format(info.dailyRetention) + ' days.'
          )
        );
      if (rows.some((r) => r.missing || r.partial) || (all && series.partial))
        notes.push(text('partialNote'));
      if (!rows.length) notes.push(text('noReadings'));
      ref('.hist-gap-note').textContent = notes.join(' ');
      ref('.hist-chart h3').textContent = text(hourly ? 'hourly' : 'daily');
      ref('.hist-chart').hidden = !rows.length;
      let peak = 1n;
      for (const row of rows)
        if (!row.missing && row.counters[0] + row.counters[1] > peak)
          peak = row.counters[0] + row.counters[1];
      ref('.hist-yaxis').replaceChildren(...[peak, peak / 2n, 0n].map((n) => element('span', valueLabel(n))));
      const bars = document.createDocumentFragment(),
        details = document.createDocumentFragment();
      for (const r of rows) {
        const label = labelFor(r, hourly, period === '48h'),
          column = element('div', null, 'hist-column' + (r.missing ? ' hist-gap' : ''));
        column.title =
          label +
          ' · ' +
          (r.missing
            ? text('gap')
            : 'RX ' + valueLabel(r.counters[0]) + ' · TX ' + valueLabel(r.counters[1]));
        if (!r.missing)
          for (const [i, tag] of ['i', 'em'].entries()) {
            const bar = element(tag);
            bar.style.height = Number((r.counters[i] * 10000n) / peak) / 100 + '%';
            column.append(bar);
          }
        bars.append(column);
        const tr = element('tr'),
          th = element('th'),
          labelEl = element('bdi', label);
        th.scope = 'row';
        th.append(labelEl);
        tr.append(th);
        if (r.missing || r.partial) tr.className = 'hist-partial';
        for (const i of [0, 1]) {
          const cell = element('td');
          cell.append(element('bdi', valueLabel(r.missing ? null : r.counters[i])));
          if (!r.missing) {
            const pkt = element('small', null, 'hist-packets');
            const packets = r.counters[i + 2];
            pkt.append(element('bdi', numbers.format(packets)), ' ' + text(packets === 1n ? 'packet' : 'packets'));
            cell.append(pkt);
            cell.title = numbers.format(r.counters[i]) + ' B';
          }
          tr.append(cell);
        }
        const both = element('td');
        both.append(element('bdi', valueLabel(r.missing ? null : r.counters[0] + r.counters[1])));
        tr.append(
          both,
          element(
            'td',
            text(r.missing ? 'gap' : r.partial ? 'partial' : r.inProgress ? 'recording' : 'complete')
          )
        );
        details.prepend(tr);
      }
      ref('.hist-bars').replaceChildren(bars);
      ref('.hist-xaxis').replaceChildren(
        ...(rows.length
          ? [rows[0], rows.at(-1)].map((r) =>
              element('span', hourly ? time.format(new Date(r.start * 1000)) : labelFor(r, false))
            )
          : [])
      );
      ref('.hist-details tbody').replaceChildren(details);
      ref('.hist-table-wrap').scrollTop = 0;
    }
    return {
      available,
      open,
      refreshLanguage,
      close() {
        if (dlg) {
          if (dlg.open) dlg.close();
          reset();
        }
      }
    };
  };
})();
