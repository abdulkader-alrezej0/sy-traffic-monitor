//  Abdulkader Alrezej
(() => {
  'use strict';
  const t = typeof window === 'undefined' ? (ar) => ar : window.SyLanguage.t;
  const levels = {
    warning: {label: ['تحذير', 'Warning'], rank: 1}, error: {label: ['خطأ', 'Error'], rank: 2},
    critical: {label: ['حرج', 'Critical'], rank: 3}
  };

  function groupAlerts(events) {
    const recent = new Map();
    const groups = [];
    for (const event of [...events].sort((a, b) => a.time - b.time)) {
      if (!Object.hasOwn(levels, event.severity) || !Number.isFinite(event.time) ||
          typeof event.source !== 'string' || typeof event.message !== 'string') continue;
      const signature = JSON.stringify([event.source, event.kind, event.kind === 'pppoe_auth' ? '' : event.message]);
      let group = recent.get(signature);
      if (!group || event.time - group.first > 60) {
        group = {...event, first: event.time, count: 0, key: JSON.stringify([signature, event.id || event.time])};
        recent.set(signature, group);
        groups.push(group);
      }
      group.time = event.time;
      group.message = event.message;
      group.count++;
      if (levels[event.severity].rank > levels[group.severity].rank) group.severity = event.severity;
    }
    return groups.sort((a, b) => b.time - a.time);
  }

  function titleFor(event) {
    if (event.kind === 'pppoe_auth') return t('فشلت مصادقة مشترك PPPoE', 'PPPoE subscriber authentication failed');
    if (event.kind === 'link_down') return t('انقطع رابط منفذ Ethernet', 'Ethernet link went down');
    if (event.kind === 'uplink_down') return t('انقطع اتصال الإنترنت عبر PPPoE', 'PPPoE internet uplink disconnected');
    const msg = event.message;
    if (/rebooted without proper shutdown/i.test(msg)) return t('أُعيد تشغيل الراوتر بعد إيقاف غير سليم', 'Router restarted after an improper shutdown');
    if (/login failure|failed (?:to log in|login)|authentication fail/i.test(msg)) return t('فشلت محاولة تسجيل الدخول', 'Login attempt failed');
    if (/out of memory|not enough memory/i.test(msg)) return t('ذاكرة الراوتر المتاحة غير كافية', 'Insufficient router memory');
    if (/address conflict|duplicate (?:IP )?address/i.test(msg)) return t('تعارض في عناوين الشبكة', 'Network address conflict');
    if (/no space left|disk (?:is )?full/i.test(msg)) return t('امتلأت مساحة التخزين', 'Storage is full');
    return '';
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = {groupAlerts, titleFor};
  if (typeof window === 'undefined') return;

  window.createAlertView = () => {
    const byId = id => document.getElementById(id);
    const severity = byId('alertLevel'), source = byId('alertSource'), rows = byId('alertRows');
    const notice = byId('alertsNotice'), table = byId('alertsTable'), updated = byId('alertsUpdated');
    let clock, timestamp, fullTimestamp, compare;
    function updateLocale() {
      const locale = window.SyLanguage.locale;
      clock = new Intl.DateTimeFormat(locale, {hour: '2-digit', minute: '2-digit', second: '2-digit'});
      timestamp = new Intl.DateTimeFormat(locale, {day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'});
      fullTimestamp = new Intl.DateTimeFormat(locale, {dateStyle: 'long', timeStyle: 'medium'});
      compare = new Intl.Collator(locale, {numeric: true}).compare;
    }
    updateLocale();
    let groups = [], state = 'loading', error = '', lastData = '', sourceNames = '';
    let detailDialog, detailGroup, updatedAt;

    function element(tag, text, style) {
      const node = document.createElement(tag);
      if (text != null) node.textContent = text;
      if (style) node.className = style;
      return node;
    }

    function openDetail(group) {
      if (!detailDialog) {
        detailDialog = element('dialog', null, 'alert-dialog');
        detailDialog.setAttribute('aria-labelledby', 'alertDetailTitle');
        document.body.append(detailDialog);
        detailDialog.addEventListener('close', () => {
          if (detailDialog.open) return;
          const trigger = [...rows.querySelectorAll('.alert-open')].find(button => button.dataset.key === detailGroup?.key);
          if (!severity.closest('[hidden]')) (trigger || severity).focus({preventScroll: true});
          detailDialog.replaceChildren();
          detailGroup = null;
        });
      }
      detailGroup = group;
      const header = element('header');
      const title = element('h2', t('رسالة MikroTik الأصلية', 'Original MikroTik message'));
      title.id = 'alertDetailTitle';
      const close = element('button', t('إغلاق', 'Close'));
      close.type = 'button';
      close.addEventListener('click', () => detailDialog.close());
      header.append(title, close);
      const metadata = element('p', null, 'alert-metadata');
      metadata.append(element('bdi', group.source), ' · ', t(...levels[group.severity].label), ' · ',
        fullTimestamp.format(new Date(group.time * 1000)));
      const original = element('p', null, 'alert-original');
      original.append(element('bdi', group.message));
      detailDialog.replaceChildren(header, metadata, original);
      if (detailDialog.open) close.focus({preventScroll: true});
      else detailDialog.showModal();
    }

    function rowFor(group) {
      const row = element('tr');
      const levelCell = row.insertCell();
      const level = element('span', t(...levels[group.severity].label), 'alert-level');
      level.dataset.level = group.severity;
      levelCell.append(level);

      const label = titleFor(group) || group.message;
      const trigger = element('button', null, 'alert-open');
      trigger.type = 'button';
      trigger.dataset.key = group.key;
      trigger.title = label;
      trigger.setAttribute('aria-haspopup', 'dialog');
      trigger.append(element('bdi', label));
      trigger.addEventListener('click', () => openDetail(group));
      row.insertCell().append(trigger);
      const sourceName = element('bdi', group.source, 'alert-source');
      sourceName.title = group.source;
      row.insertCell().append(sourceName);
      row.insertCell().textContent = String(group.count);
      const when = new Date(group.time * 1000);
      const time = element('time', timestamp.format(when));
      time.dateTime = when.toISOString();
      time.title = fullTimestamp.format(when);
      row.insertCell().append(time);
      return row;
    }

    function render() {
      const visible = groups.filter(g => (!severity.value || g.severity === severity.value) &&
        (!source.value || g.source === source.value));
      const focus = rows.contains(document.activeElement) ? document.activeElement.dataset.key : null;
      const batch = document.createDocumentFragment();
      let restoreFocus;
      for (const group of visible) {
        const row = rowFor(group);
        if (group.key === focus) restoreFocus = row.querySelector('.alert-open');
        batch.append(row);
      }
      rows.replaceChildren(batch);
      table.hidden = !visible.length;
      if (restoreFocus && !table.hidden) restoreFocus.focus({preventScroll: true});
      let text = '';
      if (state === 'error') {
        const reason = typeof error === 'function' ? error() : error;
        text = reason || t('تعذّر تحديث التنبيهات. ستُعاد المحاولة تلقائيًا.', 'Could not refresh alerts. Retrying automatically.');
      } else if (state === 'loading') text = t('جارٍ قراءة تنبيهات الراوتر…', 'Loading router alerts…');
      else if (!visible.length) text = groups.length ?
        t('لا توجد تنبيهات تطابق الدرجة والمصدر المحدّدين.', 'No alerts match the selected severity and source.') :
        t('لا توجد تنبيهات مسجّلة.', 'No alerts recorded.');
      if (notice.textContent !== text) notice.textContent = text;
      notice.hidden = !text;
      notice.classList.toggle('is-error', state === 'error');
    }

    function updateSources() {
      const selected = source.value;
      const names = new Set(groups.map(g => g.source));
      if (selected) names.add(selected);
      const sorted = [...names].sort(compare), key = JSON.stringify(sorted);
      if (key === sourceNames) return;
      sourceNames = key;
      source.replaceChildren(new Option(t('كل المصادر', 'All sources'), ''), ...sorted.map(name => new Option(name, name)));
      source.value = selected;
    }
    severity.addEventListener('change', render);
    source.addEventListener('change', render);
    function showUpdatedTime() {
      updated.textContent = updatedAt ? t('آخر تحديث ', 'Last updated ') + clock.format(updatedAt) : '';
    }
    return {
      refreshLanguage() {
        updateLocale();
        sourceNames = '';
        updateSources();
        showUpdatedTime();
        render();
        if (detailDialog?.open && detailGroup) openDetail(detailGroup);
      },
      display(snapshot) {
        if (!Array.isArray(snapshot?.events)) throw Error('router_response');
        const key = JSON.stringify(snapshot.events);
        const redraw = key !== lastData || state !== 'ready';
        state = 'ready';
        updatedAt = new Date();
        showUpdatedTime();
        if (!redraw) return;
        lastData = key;
        groups = groupAlerts(snapshot.events);
        updateSources();
        render();
      },
      failed(text) {
        state = 'error';
        error = text;
        render();
      },
      reset() {
        if (detailDialog?.open) detailDialog.close();
        lastData = sourceNames = '';
        groups = [];
        state = 'loading';
        updatedAt = null;
        updated.textContent = severity.value = source.value = '';
        updateSources();
        render();
      }
    };
  };
})();
