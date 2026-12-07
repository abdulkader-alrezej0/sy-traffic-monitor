//  Abdulkader Alrezej
(() => {
  'use strict';
  const t = typeof window === 'undefined' ? (ar) => ar : window.SyLanguage.t;
  const compare = new Intl.Collator('en', { numeric: true }).compare;
  const labels = {
    port: ['منفذ Ethernet', 'Ethernet port'],
    bridge: ['جسر', 'Bridge'],
    vlan: ['VLAN', 'VLAN'],
    customer: ['مشترك PPPoE', 'PPPoE subscriber'],
    wan: ['اتصال الإنترنت PPPoE', 'PPPoE internet uplink'],
    outbound: ['اتصال PPPoE صادر', 'Outgoing PPPoE connection'],
    other: ['واجهة', 'Interface'],
    path: ['مسار عبر واجهة مشتركة', 'Path through a shared interface']
  };
  const glyphs = {
    port: '<path d="M3 5h18v12h-5v3H8v-3H3zM7 6v4m3-4v4m4-4v4m3-4v4"/>',
    bridge: '<path d="M3 15h18M5 19V6m14 13V6M5 7q7 12 14 0M9 12v3m6-3v3"/>',
    vlan: '<path d="m2 8 10-5 10 5-10 5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
    customer: '<circle cx="12" cy="7" r="3"/><path d="M5 20v-2a7 7 0 0 1 14 0v2z"/>',
    wan: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3q8 9 0 18q-8-9 0-18Z"/>',
    other: '<path d="M4 6h16v12H4zM7 9h3m2 5h5"/>',
    history: '<path d="M4 9a8.5 8.5 0 1 1 0 6M4 4v5h5m3-2v6l4 2"/>',
    caret: '<path d="m9 5 7 7-7 7"/>'
  };
  function icon(name) {
    return (
      '<svg class="tm-icon" viewBox="0 0 24 24" aria-hidden="true">' +
      (glyphs[name] || glyphs.other) +
      '</svg>'
    );
  }
  function kind(row) {
    if (row.type === 'ether') return 'port';
    if (row.type === 'bridge' || row.type === 'vlan') return row.type;
    if (row.type === 'pppoe-in' || row.role === 'subscriber') return 'customer';
    if (row.role === 'internet') return 'wan';
    if (row.type === 'pppoe-out' || row.role === 'outbound') return 'outbound';
    return 'other';
  }

  function buildTree(rows) {
    const byName = new Map(
      rows.map((row) => [
        row.name,
        {
          id: JSON.stringify([row.name]),
          name: row.name,
          row,
          kind: kind(row),
          parent: null,
          children: []
        }
      ])
    );
    function logicalParent(node) {
      const row = node.row;
      const parent = row.parent || (node.kind === 'bridge' ? row.physical : '');
      return byName.get(parent);
    }
    const paths = new Map();
    const bridgeMembers = new Map();
    for (const n of byName.values()) {
      if (!n.row.bridgeParent) continue;
      const group = bridgeMembers.get(n.row.bridgeParent) || [];
      group.push(n.name);
      bridgeMembers.set(n.row.bridgeParent, group);
    }
    for (const node of byName.values()) {
      if (node.kind === 'bridge')
        node.members = Array.isArray(node.row.members)
          ? node.row.members
          : bridgeMembers.get(node.name) || [];
      const chain = [],
        seen = new Set([node.name]);
      let next = logicalParent(node),
        cycle = false;
      while (next) {
        if (seen.has(next.name)) {
          cycle = true;
          break;
        }
        chain.push(next);
        seen.add(next.name);
        next = logicalParent(next);
      }
      if (cycle) continue;
      node.parent = chain[0] || null;
      const physical = byName.get(node.row.physical);
      if (
        !['customer', 'wan', 'outbound'].includes(node.kind) ||
        physical?.kind !== 'port' ||
        chain.includes(physical)
      )
        continue;
      let parent = physical;
      for (const via of chain.reverse()) {
        if (via.kind === 'port') continue;
        const key = JSON.stringify([physical.name, via.name]);
        if (!paths.has(key)) {
          paths.set(key, { id: key, name: via.name, row: via.row, kind: 'path', parent, children: [] });
        }
        parent = paths.get(key);
      }
      node.parent = parent;
    }
    const all = [...byName.values(), ...paths.values()];
    for (const n of all) if (n.parent) n.parent.children.push(n);
    for (const n of all) n.children.sort((a, b) => compare(a.name, b.name));
    const roots = all
      .filter((n) => !n.parent)
      .sort((a, b) => Number(b.kind === 'port') - Number(a.kind === 'port') || compare(a.name, b.name));
    function count(n) {
      n.subscribers = n.kind === 'customer' ? 1 : 0;
      n.uplinks = ['wan', 'outbound'].includes(n.kind) ? 1 : 0;
      for (const child of n.children) {
        count(child);
        n.subscribers += child.subscribers;
        n.uplinks += child.uplinks;
      }
    }
    roots.forEach(count);
    return roots;
  }

  function description(node) {
    const { row, kind } = node;
    if (kind === 'path') return t('مسار الاتصال · العدّادات في صف الواجهة', 'Counters are shown on the shared interface row');
    const parts = [];
    if (kind === 'bridge' && node.members.length) {
      parts.push(
        t('منافذ الجسر ', 'Bridge ports ') +
          node.members.slice(0, 5).join(' / ') +
          (node.members.length > 5 ? ' · ' + t('عدد الأعضاء ' + node.members.length, node.members.length + ' members') : '')
      );
    }
    if (kind === 'vlan' && row.vlanId != null) parts.push(t('وسم ', 'Tag ') + row.vlanId);
    if (kind === 'customer' && row.user && row.user !== row.name) parts.push(row.user);
    if (['customer', 'outbound', 'wan'].includes(kind)) {
      parts.push(row.physical || t('المنفذ الفيزيائي غير محدد', 'Unknown physical port'));
      if (row.ingressVlanId != null) parts.push(t('وسم ', 'Tag ') + row.ingressVlanId);
      if (!node.parent && row.parent) parts.push(t('عبر ', 'via ') + row.parent);
    }
    if (node.subscribers && kind !== 'customer') parts.push(t('المشتركون في الفرع ' + node.subscribers,
      node.subscribers === 1 ? '1 subscriber' : node.subscribers + ' subscribers'));
    if (kind === 'other') parts.push(row.type);
    if (row.disabled === true || row.disabled === 'true') parts.push(t('معطّلة', 'Disabled'));
    else if (row.running === false || row.running === 'false') parts.push(t('غير نشطة', 'Inactive'));
    return parts.join(' · ');
  }
  function lineage(trail) {
    return trail
      .map(
        (end, i) =>
          '<span aria-hidden="true" class="tm-stem ' +
          (i === trail.length - 1 ? (end ? 'tm-elbow' : 'tm-tee') : end ? '' : 'tm-continuation') +
          '"></span>'
      )
      .join('');
  }
  function rateCell(dir) {
    return (
      '<td class="tm-traffic tm-' +
      dir +
      '"><bdi dir="ltr" class="tm-rate"></bdi><span class="tm-track" aria-hidden="true"><i></i></span></td>'
    );
  }
  function countCell(cls) {
    return (
      '<td class="tm-totals ' +
      cls +
      '"><div dir="ltr"><span class="tm-rx">↓</span> <bdi></bdi></div><div dir="ltr"><span class="tm-tx">↑</span> <bdi></bdi></div></td>'
    );
  }

  function ethernetLink(row, state, stale) {
    let rate = '—';
    if (!stale) {
      if (state === 'down' || state === 'disabled') rate = t('غير متصل', 'Disconnected');
      else if (row.linkRate) rate = String(row.linkRate).replace(/^(\d+(?:\.\d+)?)\s*([kmgt]?bps)$/i, '$1 $2');
    }
    const counts = t('فصل ', 'Drops ') + (row.linkDowns ?? '—') + t(' · إعادة الوصل ', ' · Reconnects ') + (row.linkReconnects ?? '—');
    return { rate, counts };
  }

  if (typeof window === 'undefined' && typeof module === 'object') {
    module.exports = { buildTree, ethernetLink };
    return;
  }
  window.createTrafficTree = (host, format) => {
    host.innerHTML =
      '<section class="tm-panel" aria-labelledby="tm-title"><header class="tm-header"><h2 id="tm-title"></h2><div class="tm-filter" role="group"></div></header><div class="tm-scroll" role="region" tabindex="0"><table class="tm-table"><thead><tr></tr></thead><tbody></tbody></table></div></section>';
    const body = host.querySelector('tbody'),
      tabs = host.querySelector('.tm-filter');
    const collapsed = new Set(),
      expandedLists = new Set(),
      measured = [];
    let roots = [],
      samples = new Map(),
      filter = 'all',
      signature = '',
      hasHistory = false,
      ceiling = 0,
      stale = false;
    const filters = {
      all: ['الكل', 'All'],
      customer: ['مشتركو PPPoE', 'PPPoE subscribers'],
      wan: ['اتصالات الراوتر PPPoE', 'Router PPPoE connections']
    };
    for (const key of Object.keys(filters)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.filter = key;
      tabs.append(btn);
    }
    function translateHeader() {
      host.querySelector('#tm-title').textContent = t('شجرة الواجهات والاتصالات', 'Interface and connection tree');
      tabs.setAttribute('aria-label', t('تصفية الاتصالات', 'Filter connections'));
      for (const btn of tabs.children) btn.textContent = t(...filters[btn.dataset.filter]);
      host.querySelector('.tm-scroll').setAttribute('aria-label', t('جدول حركة الواجهات', 'Interface traffic table'));
      const linkTip = t('سرعة ارتباط المنفذ ومرات الفصل وإعادة الوصل منذ آخر تصفير للعدّاد. يُحسب الوصل بعد فصل سابق.',
        'Negotiated link speed and link drops since the port counter was reset. A reconnect is counted when a dropped link returns.');
      const headings = [
        t('مسار الواجهة', 'Interface path'), t('نوع الاتصال', 'Connection type'), t('ارتباط Ethernet', 'Ethernet link'),
        '<bdi class="tm-rx">↓ RX</bdi> ' + t('الاستقبال', 'Receive'), '<bdi class="tm-tx">↑ TX</bdi> ' + t('الإرسال', 'Transmit'),
        t('إجمالي البايتات', 'Total bytes'), t('إجمالي الحزم', 'Total packets'), t('السجل', 'History')
      ];
      const tr = host.querySelector('thead tr');
      tr.innerHTML = headings.map(label => '<th scope="col">' + label + '</th>').join('');
      tr.cells[2].title = linkTip;
    }
    translateHeader();
    function visible(n) {
      return filter === 'all' || (filter === 'customer' ? n.subscribers : n.uplinks) > 0;
    }
    function append(node, trail, output) {
      const kids = node.children.filter(visible);
      const open = !collapsed.has(node.id);
      const row = document.createElement('tr');
      row.dataset.kind = node.kind;
      const expander = kids.length
        ? '<button type="button" class="tm-toggle">' + icon('caret') + '</button>'
        : '<span class="tm-spacer"></span>';
      const history =
        node.kind !== 'path' &&
        (node.row.history === true || ['port', 'vlan', 'wan'].includes(node.kind)) &&
        hasHistory;
      row.innerHTML =
        '<th scope="row"><div class="tm-level">' +
        lineage(trail) +
        expander +
        '<span class="tm-node-icon tm-type-' +
        node.kind +
        '">' +
        icon(node.kind === 'outbound' ? 'wan' : node.kind) +
        '</span><span class="tm-nodetext"><bdi dir="auto" class="tm-name"></bdi><small></small></span></div></th><td><span class="tm-kind tm-type-' +
        node.kind +
        '"></span><small class="tm-code"></small></td>' +
        (node.kind === 'port'
          ? '<td class="tm-link"><bdi class="tm-link-rate" dir="auto"></bdi><small class="tm-link-counts"></small></td>'
          : '<td class="tm-link">—</td>') +
        rateCell('rx') +
        rateCell('tx') +
        countCell('tm-bytes') +
        countCell('tm-packets') +
        '<td class="tm-history">' +
        (history ? '<button type="button" class="tm-hist-button">' + icon('history') + '</button>' : '—') +
        '</td>';
      row.querySelector('.tm-name').textContent = node.name;
      row.querySelector('.tm-nodetext small').textContent = description(node);
      row.querySelector('.tm-kind').textContent = t(...labels[node.kind]);
      row.querySelector('.tm-code').textContent =
        node.kind === 'customer' ? 'PPPoE IN' : ['wan', 'outbound'].includes(node.kind) ? 'PPPoE OUT' : '';
      if (kids.length) {
        const button = row.querySelector('.tm-toggle');
        button.dataset.node = node.id;
        button.setAttribute('aria-expanded', open);
        button.setAttribute('aria-label', (open ? t('طي ', 'Collapse ') : t('توسيع ', 'Expand ')) + node.name);
      }
      if (history) {
        const b = row.querySelector('.tm-hist-button');
        b.dataset.history = node.name;
        b.title = t('سجل استهلاك ', 'Usage history for ') + node.name;
        b.setAttribute('aria-label', b.title);
      }
      output.append(row);
      if (node.kind === 'path') {
        for (const td of row.querySelectorAll('.tm-traffic, .tm-totals')) td.textContent = '—';
      } else {
        measured.push({
          name: node.name,
          linkRate: row.querySelector('.tm-link-rate'),
          linkCounts: row.querySelector('.tm-link-counts'),
          rates: row.querySelectorAll('.tm-rate'),
          bars: row.querySelectorAll('.tm-track i'),
          bytes: row.querySelectorAll('.tm-bytes bdi'),
          packets: row.querySelectorAll('.tm-packets bdi')
        });
      }
      if (!open) return;
      const leaves = kids.filter((n) => n.kind === 'customer' && !n.children.length);
      const more = leaves.length > 3,
        showAll = expandedLists.has(node.id);
      const hidden = new Set(more && !showAll ? leaves.slice(3) : []);
      const shown = kids.filter((n) => !hidden.has(n));
      shown.forEach((child, i) => append(child, trail.concat(!more && i === shown.length - 1), output));
      if (more) {
        const extra = document.createElement('tr');
        extra.className = 'tm-extra';
        extra.innerHTML =
          '<td colspan="8"><div class="tm-level">' +
          lineage(trail.concat(true)) +
          '<button type="button"></button></div></td>';
        const btn = extra.querySelector('button');
        btn.dataset.more = node.id;
        btn.setAttribute('aria-expanded', showAll);
        btn.textContent = showAll ? t('عرض أول 3 مشتركين', 'Show first 3 subscribers') :
          t('عرض بقية المشتركين (', 'Show remaining subscribers (') + (leaves.length - 3) + ')';
        output.append(extra);
      }
    }
    function paint() {
      for (const view of measured) {
        const s = samples.get(view.name);
        if (!s) continue;
        if (view.linkRate) {
          const { rate, counts } = ethernetLink(s.row, s.state, stale);
          if (view.linkRate.textContent !== rate) view.linkRate.textContent = rate;
          if (view.linkCounts.textContent !== counts) view.linkCounts.textContent = counts;
        }
        ['rx', 'tx'].forEach((d, i) => {
          const speed = stale ? null : s.speeds[d];
          view.rates[i].textContent = format.speed(speed);
          view.bars[i].style.width =
            (speed != null && ceiling ? Math.min(100, (100 * speed) / ceiling) : 0) + '%';
          const bytes = s.counts[d].bytes;
          view.bytes[i].textContent = format.bytes(bytes);
          view.bytes[i].title = bytes == null ? '' : format.packets(bytes) + ' B';
          view.packets[i].textContent = format.packets(s.counts[d].packets);
        });
      }
    }
    function render() {
      const focused = host.contains(document.activeElement) ? document.activeElement : null;
      const focusKey = focused && Object.entries(focused.dataset)[0];
      const output = document.createDocumentFragment();
      measured.length = 0;
      for (const n of roots.filter(visible)) append(n, [], output);
      if (!output.childNodes.length) {
        const tr = document.createElement('tr'),
          cell = document.createElement('td');
        cell.colSpan = 8;
        cell.textContent =
          filter === 'all' ? t('لا توجد واجهات في آخر عيّنة.', 'No interfaces in the latest sample.') :
            t('لا توجد اتصالات مطابقة في آخر عيّنة.', 'No matching connections in the latest sample.');
        tr.append(cell);
        output.append(tr);
      }
      body.replaceChildren(output);
      for (const b of tabs.children) b.setAttribute('aria-pressed', b.dataset.filter === filter);
      if (focusKey && !focused.isConnected) {
        const target = [...body.querySelectorAll('button')].find(
          (b) => b.dataset[focusKey[0]] === focusKey[1]
        );
        target?.focus({ preventScroll: true });
      }
      paint();
    }
    host.addEventListener('click', (event) => {
      const btn = event.target.closest('button');
      if (!btn) return;
      if (btn.dataset.history) return format.history(btn.dataset.history);
      if (btn.dataset.filter) {
        filter = btn.dataset.filter;
        collapsed.clear();
      }
      if (btn.dataset.node) {
        const key = btn.dataset.node;
        if (collapsed.has(key)) collapsed.delete(key);
        else collapsed.add(key);
      }
      if (btn.dataset.more) {
        const key = btn.dataset.more;
        if (expandedLists.has(key)) expandedLists.delete(key);
        else expandedLists.add(key);
      }
      render();
    });
    return {
      refreshLanguage() {
        translateHeader();
        if (signature) render();
      },
      update(readings, historyAvailable) {
        samples = new Map(readings.map((s) => [s.row.name, s]));
        stale = false;
        hasHistory = historyAvailable;
        let peak = 0;
        for (const s of readings) peak = Math.max(peak, s.speeds.rx || 0, s.speeds.tx || 0);
        if (peak > ceiling) {
          const step = 10 ** Math.floor(Math.log10(peak));
          ceiling = [1, 2, 5, 10].find((v) => v * step >= peak) * step;
        }
        const topology = JSON.stringify([
          hasHistory,
          readings.map(({ row: r, state }) => [
            r.name,
            r.type,
            r.role,
            r.user,
            r.parent,
            r.physical,
            r.members,
            r.bridgeParent,
            r.ingressVlanId,
            r.vlanId,
            r.history,
            state
          ])
        ]);
        if (signature !== topology) {
          signature = topology;
          roots = buildTree(readings.map((s) => s.row));
          render();
          const ids = new Set([...samples.keys()].map((name) => JSON.stringify([name])));
          for (const key of expandedLists) if (!ids.has(key)) expandedLists.delete(key);
        } else paint();
      },
      stale() {
        stale = true;
        paint();
      },
      clear() {
        samples.clear();
        roots = [];
        measured.length = 0;
        collapsed.clear();
        expandedLists.clear();
        signature = '';
        filter = 'all';
        ceiling = 0;
        body.replaceChildren();
      }
    };
  };
})();
