/* Esami — Piano universitario (PWA statica, nessuna dipendenza) */
(function () {
  'use strict';

  var STORAGE_KEY = 'esami_app_v1';
  var COLORS = [
    '#3b82f6', '#8b5cf6', '#ec4899', '#ef4444', '#f97316', '#eab308',
    '#22c55e', '#14b8a6', '#06b6d4', '#6366f1', '#a855f7', '#64748b'
  ];
  var PRIORITIES = {
    green: { color: '#2b9b63', label: 'Bassa' },
    yellow: { color: '#d99a1e', label: 'Media' },
    red: { color: '#d05048', label: 'Alta' }
  };
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /* ============ UTILITY ============ */
  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function uid(prefix) {
    return (prefix || 'id') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  }
  function pad(n) { return n < 10 ? '0' + n : String(n); }
  function toISO(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function todayISO() { return toISO(new Date()); }
  function parseISO(iso) {
    var p = String(iso || '').split('-').map(Number);
    if (p.length !== 3 || p.some(isNaN)) return new Date();
    return new Date(p[0], p[1] - 1, p[2], 12, 0, 0);
  }
  function shiftISO(iso, days) {
    var d = parseISO(iso);
    d.setDate(d.getDate() + days);
    return toISO(d);
  }
  function monthOf(iso) { return String(iso || '').slice(0, 7); }
  function fmtDate(iso, opts) {
    try { return new Intl.DateTimeFormat('it-IT', opts).format(parseISO(iso)); }
    catch (e) { return iso; }
  }
  function fmtShort(iso) { return fmtDate(iso, { day: 'numeric', month: 'short' }); }
  function fmtLong(iso) {
    var s = fmtDate(iso, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
  function fmtMonth(ym) {
    var p = String(ym).split('-').map(Number);
    var d = new Date(p[0], (p[1] || 1) - 1, 1, 12);
    var s = new Intl.DateTimeFormat('it-IT', { month: 'long', year: 'numeric' }).format(d);
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
  function fmtNum(n, digits) {
    var max = digits == null ? 2 : digits;
    return new Intl.NumberFormat('it-IT', { minimumFractionDigits: 0, maximumFractionDigits: max }).format(n);
  }
  function parseNum(raw) {
    if (raw == null || String(raw).trim() === '') return null;
    var n = parseFloat(String(raw).replace(',', '.'));
    return isNaN(n) ? null : n;
  }
  function gradeOut30(raw, lode) {
    var v = parseNum(raw);
    if (v == null || v <= 0) return null;
    if (v > 30) return Math.min(110, v) * 30 / 110;
    return lode && v === 30 ? 30 : v;
  }
  function fmtGradeValue(raw, lode) {
    var v = parseNum(raw);
    if (v == null) return '—';
    if (lode && v === 30) return '30 e lode';
    return fmtNum(v, 1) + (v > 30 ? '/110' : '/30');
  }
  function yearLabel(year) {
    var y = String(year || '1').trim();
    return /^\d+$/.test(y) ? y + '° anno' : y;
  }
  function yearSortKey(year) {
    var y = String(year || '').trim();
    return /^\d+$/.test(y) ? { num: parseInt(y, 10), text: '' } : { num: 999, text: y.toLowerCase() };
  }
  function isDone(exam) { return gradeOut30(exam.grade, exam.lode) != null; }
  function deepClone(obj) { return JSON.parse(JSON.stringify(obj)); }

  /* ============ STATO ============ */
  function defaultState() {
    return {
      v: 1,
      exams: [],
      todos: [],
      links: [],
      sim: [],
      events: [],
      calOpts: {
        hidden: {},
        labelMode: 'both',
        showPast: true,
        showLabels: true,
        legend: true,
        compact: false,
        today: true,
        showEvents: true
      }
    };
  }
  function normalize(raw) {
    var s = defaultState();
    if (!raw || typeof raw !== 'object') return s;
    if (Array.isArray(raw.exams)) {
      s.exams = raw.exams.map(function (e, i) {
        return {
          id: e.id || uid('ex'),
          name: String(e.name || 'Esame senza nome'),
          year: String(e.year || '1'),
          university: String(e.university || ''),
          cfu: parseNum(e.cfu) || 0,
          desired: parseNum(e.desired),
          grade: parseNum(e.grade),
          lode: !!e.lode,
          dates: Array.isArray(e.dates) ? e.dates.map(function (d) {
            return { id: d.id || uid('dt'), date: String(d.date || ''), label: String(d.label || '') };
          }).filter(function (d) { return /^\d{4}-\d{2}-\d{2}$/.test(d.date); }) : [],
          notes: String(e.notes || ''),
          color: /^#[0-9a-f]{6}$/i.test(e.color || '') ? e.color : COLORS[0],
          order: typeof e.order === 'number' ? e.order : i * 10,
          createdAt: e.createdAt || Date.now()
        };
      });
    }
    if (Array.isArray(raw.todos)) {
      s.todos = raw.todos.map(function (t) {
        return {
          id: t.id || uid('td'),
          text: String(t.text || ''),
          note: String(t.note || ''),
          priority: PRIORITIES[t.priority] ? t.priority : 'green',
          done: !!t.done,
          createdAt: t.createdAt || Date.now()
        };
      });
    }
    if (Array.isArray(raw.links)) {
      s.links = raw.links.map(function (l) {
        return {
          id: l.id || uid('lk'),
          title: String(l.title || ''),
          url: String(l.url || ''),
          info: String(l.info || ''),
          createdAt: l.createdAt || Date.now()
        };
      });
    }
    if (Array.isArray(raw.sim)) {
      s.sim = raw.sim.map(function (r) {
        return { id: r.id || uid('sm'), grade: parseNum(r.grade), cfu: parseNum(r.cfu), name: String(r.name || '') };
      });
    }
    if (Array.isArray(raw.events)) {
      s.events = raw.events.map(function (ev) {
        return {
          id: ev.id || uid('ev'),
          title: String(ev.title || 'Evento'),
          date: String(ev.date || ''),
          time: String(ev.time || ''),
          color: /^#[0-9a-f]{6}$/i.test(ev.color || '') ? ev.color : '#eab308',
          notes: String(ev.notes || ''),
          createdAt: ev.createdAt || Date.now()
        };
      }).filter(function (ev) { return /^\d{4}-\d{2}-\d{2}$/.test(ev.date); });
    }
    if (raw.calOpts && typeof raw.calOpts === 'object') {
      var o = raw.calOpts;
      s.calOpts.hidden = (o.hidden && typeof o.hidden === 'object') ? o.hidden : {};
      if (o.labelMode === 'both' || o.labelMode === 'color' || o.labelMode === 'name') s.calOpts.labelMode = o.labelMode;
      ['showPast', 'showLabels', 'legend', 'compact', 'today', 'showEvents'].forEach(function (k) {
        if (typeof o[k] === 'boolean') s.calOpts[k] = o[k];
      });
    }
    return s;
  }
  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      return raw ? normalize(JSON.parse(raw)) : defaultState();
    } catch (e) { return defaultState(); }
  }
  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
    catch (e) { toast('Spazio di salvataggio insufficiente'); }
  }

  var state = load();
  var ui = {
    pane: 'exams',
    calMonth: null,
    expanded: {},
    todoFilter: 'all',
    todoPrio: 'green',
    editingExamId: null,
    selectedColor: COLORS[0],
    dateRows: [],
    editingEventId: null,
    evColor: COLORS[5],
    editingTodoId: null,
    editingLinkId: null,
    confirmCb: null,
    drag: null,
    toastTimer: null
  };

  function toast(msg) {
    var el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(ui.toastTimer);
    ui.toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2300);
  }
  function askConfirm(text, cb) {
    $('#confirmText').textContent = text;
    ui.confirmCb = cb;
    $('#confirmOverlay').classList.remove('hidden');
  }
  function closeConfirm() {
    $('#confirmOverlay').classList.add('hidden');
    ui.confirmCb = null;
  }

  /* ============ ORDINAMENTO / GRUPPI ============ */
  function sortedExams() {
    return state.exams.slice().sort(function (a, b) {
      var ka = yearSortKey(a.year), kb = yearSortKey(b.year);
      if (ka.num !== kb.num) return ka.num - kb.num;
      if (ka.text !== kb.text) return ka.text < kb.text ? -1 : 1;
      if (a.order !== b.order) return a.order - b.order;
      return a.createdAt - b.createdAt;
    });
  }
  function yearGroups() {
    var map = {};
    sortedExams().forEach(function (e) {
      var key = String(e.year || '1');
      if (!map[key]) map[key] = [];
      map[key].push(e);
    });
    return Object.keys(map).sort(function (a, b) {
      var ka = yearSortKey(a), kb = yearSortKey(b);
      if (ka.num !== kb.num) return ka.num - kb.num;
      return ka.text < kb.text ? -1 : (ka.text > kb.text ? 1 : 0);
    }).map(function (key) { return { key: key, label: yearLabel(key), exams: map[key] }; });
  }
  function commitOrderFromDOM() {
    var idx = 0;
    $$('#examGroups .exam-list').forEach(function (list) {
      $$('.exam-card', list).forEach(function (card) {
        var ex = state.exams.find(function (e) { return e.id === card.dataset.id; });
        if (ex) { ex.order = idx * 10; idx++; }
      });
    });
    save();
  }
  function moveExam(id, dir) {
    var groups = yearGroups();
    for (var g = 0; g < groups.length; g++) {
      var arr = groups[g].exams;
      var i = arr.findIndex(function (e) { return e.id === id; });
      if (i < 0) continue;
      var j = i + dir;
      if (j < 0 || j >= arr.length) return;
      var a = arr[i], b = arr[j];
      var tmp = a.order;
      a.order = b.order;
      b.order = tmp;
      if (a.order === b.order) {
        sortedExams().forEach(function (e, k) { e.order = k * 10; });
      }
      save();
      renderExams();
      return;
    }
  }

  /* ============ MEDIA PONDERATA ============ */
  function averageStats(extraRows) {
    var w = 0, c = 0;
    state.exams.forEach(function (e) {
      var g = gradeOut30(e.grade, e.lode);
      if (g != null && e.cfu > 0) { w += g * e.cfu; c += e.cfu; }
    });
    var base = { sumW: w, sumC: c, avg30: c > 0 ? w / c : null };
    (extraRows || []).forEach(function (r) {
      var g = gradeOut30(r.grade, false);
      if (g != null && r.cfu > 0) { w += g * r.cfu; c += r.cfu; }
    });
    return { base: base, sumW: w, sumC: c, avg30: c > 0 ? w / c : null };
  }

  /* ============ RENDER HEADER ============ */
  function renderHeader() {
    var done = state.exams.filter(isDone).length;
    var pending = state.exams.length - done;
    $('#headerBadge').textContent = state.exams.length
      ? pending + ' da sostenere · ' + done + ' conclusi'
      : '';
    var unis = [];
    state.exams.forEach(function (e) {
      if (e.university && unis.indexOf(e.university) < 0) unis.push(e.university);
    });
    $('#headerSub').textContent = unis.length
      ? unis.slice(0, 2).join(' · ') + (unis.length > 2 ? ' +' + (unis.length - 2) : '')
      : 'Organizza il tuo percorso';
    $('#examCount').textContent = String(state.exams.length);
    $('#todoCount').textContent = String(state.todos.filter(function (t) { return !t.done; }).length);
    $('#linkCount').textContent = String(state.links.length);
    $('#orderHint').classList.toggle('hidden', state.exams.length < 2);
  }

  /* ============ RENDER ESAMI ============ */
  function renderExams() {
    var host = $('#examGroups');
    var groups = yearGroups();
    if (!state.exams.length) {
      host.innerHTML =
        '<div class="empty-state card">' +
          '<div class="empty-icon" aria-hidden="true"><svg width="26" height="26" viewBox="0 0 24 24" fill="none"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22V5.5Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M4 17.5A2.5 2.5 0 0 1 6.5 15H20M9 8h7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></div>' +
          '<h3>Nessun esame ancora</h3>' +
          '<p>Premi «Aggiungi un esame» in alto per inserire il primo e pianificare i tuoi appelli.</p>' +
        '</div>';
      return;
    }
    host.innerHTML = groups.map(function (g) {
      return '<div class="year-group">' +
        '<div class="year-title">' + esc(g.label) + '<span class="year-count">' + g.exams.length + '</span></div>' +
        '<div class="exam-list" data-year="' + esc(g.key) + '">' +
          g.exams.map(renderExamCard).join('') +
        '</div></div>';
    }).join('');
  }
  function renderExamCard(exam) {
    var done = isDone(exam);
    var open = !!ui.expanded[exam.id];
    var dateCount = exam.dates.length;
    var meta = [];
    if (exam.university) meta.push(esc(exam.university));
    if (exam.desired != null) meta.push('Obiettivo ' + fmtGradeValue(exam.desired, false));
    if (done) meta.push('<span class="done-tag">Concluso ' + fmtGradeValue(exam.grade, exam.lode) + '</span>');
    else if (dateCount) meta.push(dateCount + (dateCount === 1 ? ' appello' : ' appelli'));

    var details = '';
    if (open) {
      var items = [];
      items.push('<div class="detail-item"><span>Anno</span><strong>' + esc(yearLabel(exam.year)) + '</strong></div>');
      items.push('<div class="detail-item"><span>Università</span><strong>' + (exam.university ? esc(exam.university) : '—') + '</strong></div>');
      items.push('<div class="detail-item"><span>Voto desiderato</span><strong>' + fmtGradeValue(exam.desired, false) + '</strong></div>');
      items.push('<div class="detail-item"><span>Voto ottenuto</span><strong>' + (done ? fmtGradeValue(exam.grade, exam.lode) : 'Non ancora sostenuto') + '</strong></div>');
      if (exam.dates.length) {
        items.push('<div class="detail-block full detail-item"><span>Appelli</span><div class="detail-dates">' +
          exam.dates.map(function (d) {
            return '<span class="date-pill">' + esc(fmtShort(d.date)) + (d.label ? ' · ' + esc(d.label) : '') + '</span>';
          }).join('') + '</div></div>');
      }
      if (exam.notes) {
        items.push('<div class="detail-block full detail-item"><span>Note</span><div class="detail-note">' + esc(exam.notes) + '</div></div>');
      }
      items.push('<div class="detail-block full detail-move">' +
        '<button type="button" class="btn-ghost small" data-move="-1" data-id="' + esc(exam.id) + '">↑ Su</button>' +
        '<button type="button" class="btn-ghost small" data-move="1" data-id="' + esc(exam.id) + '">↓ Giù</button>' +
      '</div>');
      details = '<div class="exam-details"><div class="detail-grid">' + items.join('') + '</div></div>';
    }

    return '<div class="exam-card' + (done ? ' done' : '') + '" data-id="' + esc(exam.id) + '" style="--exam-color:' + esc(exam.color) + '">' +
      '<div class="exam-main">' +
        '<span class="drag-handle" draggable="false" data-drag="' + esc(exam.id) + '" title="Trascina per riordinare" aria-label="Trascina per riordinare">⋮⋮</span>' +
        '<div class="exam-info">' +
          '<div class="exam-name">' + esc(exam.name) + '</div>' +
          '<div class="exam-meta">' + meta.join('<span class="dot-sep">·</span>') + '</div>' +
        '</div>' +
        '<div class="cfu-box"><strong>' + fmtNum(exam.cfu, 1) + '</strong><small>CFU</small></div>' +
        '<div class="exam-actions">' +
          '<button type="button" class="exam-btn' + (open ? ' open' : '') + '" data-expand="' + esc(exam.id) + '" aria-label="Espandi dettagli" aria-expanded="' + open + '">' +
            '<svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M6 9l6 6 6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
          '</button>' +
          '<button type="button" class="exam-btn" data-edit="' + esc(exam.id) + '" aria-label="Modifica esame">' +
            '<svg width="15" height="15" viewBox="0 0 24 24" fill="none"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><path d="M13.5 6.5l4 4" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>' +
          '</button>' +
        '</div>' +
      '</div>' + details +
    '</div>';
  }

  /* ============ CALENDARIO ============ */
  function plural(n, sing, plur) { return n + ' ' + (n === 1 ? sing : plur); }
  function compareItems(a, b) {
    if (a.iso !== b.iso) return a.iso < b.iso ? -1 : 1;
    var ta = a.time || '', tb = b.time || '';
    if (ta !== tb) return ta < tb ? -1 : 1;
    if (a.kind !== b.kind) return a.kind === 'exam' ? -1 : 1;
    return a.title.localeCompare(b.title, 'it');
  }
  function visibleCalendarItems(override) {
    var opts = Object.assign({}, state.calOpts, override || {});
    var today = todayISO();
    var out = [];
    state.exams.forEach(function (exam) {
      if (isDone(exam)) return;
      if (!opts.includeHidden && opts.hidden[exam.id]) return;
      exam.dates.forEach(function (d) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) return;
        if (!opts.showPast && d.date < today) return;
        out.push({
          key: 'a:' + d.id,
          kind: 'exam',
          exam: exam,
          title: exam.name,
          color: exam.color,
          iso: d.date,
          label: d.label,
          time: '',
          notes: exam.notes,
          cfu: exam.cfu,
          university: exam.university
        });
      });
    });
    if (opts.showEvents || opts.includeCustomAll) {
      state.events.forEach(function (ev) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(ev.date)) return;
        if (!opts.showPast && ev.date < today) return;
        out.push({
          key: 'v:' + ev.id,
          kind: 'event',
          event: ev,
          title: ev.title,
          color: ev.color,
          iso: ev.date,
          label: '',
          time: ev.time || '',
          notes: ev.notes,
          cfu: null,
          university: ''
        });
      });
    }
    return out.sort(compareItems);
  }
  function findCalendarItemByKey(key) {
    var all = visibleCalendarItems({ showPast: true, includeHidden: true, includeCustomAll: true });
    return all.find(function (x) { return x.key === key; }) || null;
  }
  function defaultCalendarMonth() {
    var today = todayISO();
    var events = visibleCalendarItems({ showPast: true });
    var next = events.find(function (ev) { return ev.iso >= today; });
    return monthOf(next ? next.iso : today);
  }
  function shiftMonth(ym, delta) {
    var p = String(ym).split('-').map(Number);
    var d = new Date(p[0], (p[1] || 1) - 1 + delta, 1, 12);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1);
  }
  function renderCalendar() {
    var opts = state.calOpts;
    if (!ui.calMonth) ui.calMonth = defaultCalendarMonth();
    $('#calMonthLabel').textContent = fmtMonth(ui.calMonth);
    var events = visibleCalendarItems();
    var monthEvents = events.filter(function (ev) { return monthOf(ev.iso) === ui.calMonth; });
    var today = todayISO();
    var upcoming = events.filter(function (ev) { return ev.iso >= today; }).length;
    $('#calSub').textContent = monthEvents.length
      ? plural(monthEvents.length, 'voce', 'voci') + ' questo mese · ' + plural(upcoming, 'data futura', 'date future') + ' in totale'
      : 'Nessuna data questo mese · ' + plural(upcoming, 'data futura', 'date future') + ' in totale';

    var byDay = {};
    monthEvents.forEach(function (ev) {
      if (!byDay[ev.iso]) byDay[ev.iso] = [];
      byDay[ev.iso].push(ev);
    });

    var p = ui.calMonth.split('-').map(Number);
    var year = p[0], month = p[1];
    var first = new Date(year, month - 1, 1, 12);
    var offset = (first.getDay() + 6) % 7;
    var days = new Date(year, month, 0).getDate();
    var cells = '';
    for (var i = 0; i < offset; i++) cells += '<div class="cal-cell empty"></div>';
    for (var day = 1; day <= days; day++) {
      var iso = year + '-' + pad(month) + '-' + pad(day);
      var list = byDay[iso] || [];
      var classes = ['cal-cell'];
      if (list.length) classes.push('has-events');
      if (iso === today && opts.today) classes.push('today');
      if (iso < today) classes.push('past');
      var content = '';
      if (list.length) {
        if (opts.compact) {
          content = '<div class="cal-dots">' + list.map(function (ev) {
            return '<span class="cal-dot' + (ev.iso < today ? ' past' : '') + '" style="--ev-color:' + esc(ev.color) + '"></span>';
          }).join('') + '</div>';
        } else {
          content = '<div class="cal-events">' + list.map(function (ev) {
            var label = ev.title;
            if (ev.kind === 'exam' && opts.showLabels && ev.label) {
              label += (opts.labelMode !== 'color' ? ' · ' : '') + ev.label;
            } else if (ev.kind === 'event' && ev.time) {
              label = ev.time + ' ' + label;
            }
            var cls = 'cal-event';
            if (opts.labelMode === 'color') cls += ' color-only';
            else if (opts.labelMode === 'name') cls += ' name-only';
            if (ev.iso < today) cls += ' past';
            return '<div class="' + cls + '" style="--ev-color:' + esc(ev.color) + '" title="' + esc(ev.title + ' — ' + fmtDate(ev.iso, { day: 'numeric', month: 'long' })) + '">' +
              (opts.labelMode === 'color' ? '' : esc(label)) + '</div>';
          }).join('') + '</div>';
        }
      }
      cells += '<div class="cal-cell ' + classes.join(' ') + '" data-day="' + iso + '">' +
        '<span class="cal-daynum">' + day + '</span>' + content + '</div>';
    }
    $('#calGrid').innerHTML = cells;

    renderMonthList(monthEvents, today);

    var legendHost = $('#calLegend');
    var examEvents = events.filter(function (ev) { return ev.kind === 'exam'; });
    if (!opts.legend || !examEvents.length) { legendHost.innerHTML = ''; return; }
    var seen = {};
    var items = [];
    examEvents.forEach(function (ev) {
      if (seen[ev.exam.id]) return;
      seen[ev.exam.id] = true;
      items.push('<span class="legend-item"><i class="legend-dot" style="background:' + esc(ev.color) + '"></i>' + esc(ev.title) + '</span>');
    });
    legendHost.innerHTML = items.join('');
  }

  var ICON_CAL_PLUS = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2" stroke="currentColor" stroke-width="1.8"/><path d="M3 10h18M8 3v4M16 3v4M12 13v5M9.5 15.5h5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  var ICON_PENCIL = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M13.5 6.5l4 4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';

  function renderMonthList(monthEvents, today) {
    var list = monthEvents.slice().sort(compareItems);
    $('#monthListCount').textContent = String(list.length);
    var host = $('#monthList');
    if (!list.length) {
      host.innerHTML = '<p class="field-help" style="padding:4px 2px 12px;margin-top:0">Nessun appello o evento in ' + esc(fmtMonth(ui.calMonth).toLowerCase()) + '. Tocca «+ Aggiungi evento» per inserire una data.</p>';
      return;
    }
    host.innerHTML = '<div class="month-list">' + list.map(function (ev) {
      var isExam = ev.kind === 'exam';
      var metaParts = [];
      if (isExam) {
        metaParts.push('Appello');
        if (ev.label) metaParts.push(ev.label);
        metaParts.push(fmtNum(ev.cfu, 1) + ' CFU');
        if (ev.university) metaParts.push(ev.university);
      } else {
        metaParts.push('Evento');
        if (ev.time) metaParts.push('ore ' + ev.time);
        if (ev.notes) metaParts.push(ev.notes);
      }
      var dayNum = Number(ev.iso.slice(8, 10));
      var weekday = fmtDate(ev.iso, { weekday: 'short' }).replace('.', '');
      var titleFull = ev.title + (isExam && ev.label ? ' · ' + ev.label : '');
      return '<div class="month-item' + (ev.iso < today ? ' past' : '') + '" style="--item-color:' + esc(ev.color) + '">' +
        '<button type="button" class="ml-click" data-ml-day="' + esc(ev.iso) + '">' +
          '<span class="ml-date"><strong>' + dayNum + '</strong><small>' + esc(weekday) + '</small></span>' +
          '<span class="ml-info">' +
            '<span class="ml-title">' + esc(titleFull) + '</span>' +
            '<span class="ml-meta">' + esc(metaParts.join(' · ')) + '</span>' +
          '</span>' +
        '</button>' +
        '<div class="ml-actions">' +
          '<button type="button" class="mini-icon-btn" data-ics-key="' + esc(ev.key) + '" title="Aggiungi al Calendario Apple" aria-label="Aggiungi al Calendario Apple">' + ICON_CAL_PLUS + '</button>' +
          '<button type="button" class="mini-icon-btn" data-ml-edit="' + esc(ev.key) + '" title="Modifica" aria-label="Modifica">' + ICON_PENCIL + '</button>' +
        '</div>' +
      '</div>';
    }).join('') + '</div>';
  }

  function openDay(iso) {
    var items = visibleCalendarItems().filter(function (ev) { return ev.iso === iso; }).sort(compareItems);
    $('#dayTitle').textContent = fmtLong(iso);
    var html = items.map(function (ev) {
      var isExam = ev.kind === 'exam';
      var sub = isExam
        ? (fmtNum(ev.cfu, 1) + ' CFU' + (ev.university ? ' · ' + esc(ev.university) : ''))
        : ('Evento personale' + (ev.time ? ' · ore ' + esc(ev.time) : ''));
      var actions = isExam
        ? '<button type="button" class="btn-ghost small" data-open-exam="' + esc(ev.exam.id) + '">Apri esame</button>' +
          '<button type="button" class="btn-ghost small" data-ics-key="' + esc(ev.key) + '">Calendario Apple</button>'
        : '<button type="button" class="btn-ghost small" data-day-edit-ev="' + esc(ev.event.id) + '">Modifica</button>' +
          '<button type="button" class="btn-ghost small" data-ics-key="' + esc(ev.key) + '">Calendario Apple</button>' +
          '<button type="button" class="btn-ghost small danger-text" data-day-del-ev="' + esc(ev.event.id) + '">Elimina</button>';
      return '<div class="day-event-card" style="--ev-color:' + esc(ev.color) + '">' +
        '<div class="day-event-body">' +
          '<strong>' + esc(ev.title) + (isExam && ev.label ? ' · ' + esc(ev.label) : '') + '</strong>' +
          '<p>' + sub + '</p>' +
          (ev.notes ? '<p>' + esc(ev.notes) + '</p>' : '') +
          '<div class="day-item-actions">' + actions + '</div>' +
        '</div></div>';
    }).join('');
    html += '<button type="button" class="btn-primary full compact-btn" data-day-new-ev="' + esc(iso) + '">+ Aggiungi evento in questo giorno</button>';
    $('#dayContent').innerHTML = html;
    $('#dayOverlay').classList.remove('hidden');
  }
  function renderOptions() {
    var opts = state.calOpts;
    $$('#optLabelMode input').forEach(function (r) { r.checked = r.value === opts.labelMode; });
    $('#optPast').checked = opts.showPast;
    $('#optShowEvents').checked = opts.showEvents;
    $('#optShowLabels').checked = opts.showLabels;
    $('#optLegend').checked = opts.legend;
    $('#optCompact').checked = opts.compact;
    $('#optToday').checked = opts.today;
    var list = state.exams.slice().sort(function (a, b) { return a.name.localeCompare(b.name, 'it'); });
    $('#optExamList').innerHTML = list.length ? list.map(function (e) {
      var done = isDone(e);
      return '<label class="opt-exam-row' + (done ? ' disabled' : '') + '">' +
        '<input type="checkbox" data-opt-exam="' + esc(e.id) + '"' + (done ? ' disabled' : (!opts.hidden[e.id] ? ' checked' : '')) + ' />' +
        '<i class="legend-dot" style="background:' + esc(e.color) + '"></i>' +
        '<span class="opt-name">' + esc(e.name) + '</span>' +
        (done ? '<span class="opt-badge">concluso</span>' : '') +
      '</label>';
    }).join('') : '<p class="field-help">Nessun esame inserito.</p>';
  }

  /* ============ EVENTI PERSONALI ============ */
  function renderEvSwatches() {
    $('#evColors').innerHTML = COLORS.map(function (c) {
      return '<button type="button" class="swatch' + (ui.evColor.toLowerCase() === c.toLowerCase() ? ' selected' : '') +
        '" data-ev-color="' + c + '" style="background:' + c + '" aria-label="Colore ' + c + '"></button>';
    }).join('');
  }
  function defaultEventDate() {
    var today = todayISO();
    return monthOf(today) === ui.calMonth ? today : (ui.calMonth || monthOf(today)) + '-01';
  }
  function openEvent(id, presetDate) {
    var ev = id ? state.events.find(function (x) { return x.id === id; }) : null;
    ui.editingEventId = ev ? ev.id : null;
    $('#eventSheetTitle').textContent = ev ? 'Modifica evento' : 'Nuovo evento';
    $('#btnDeleteEvent').classList.toggle('hidden', !ev);
    $('#eventForm').reset();
    if (ev) {
      $('#evTitle').value = ev.title;
      $('#evDate').value = ev.date;
      $('#evTime').value = ev.time || '';
      $('#evNotes').value = ev.notes || '';
      ui.evColor = ev.color;
      $('#evCustomColor').value = ev.color;
    } else {
      $('#evDate').value = presetDate || defaultEventDate();
      ui.evColor = COLORS[5];
      $('#evCustomColor').value = ui.evColor;
    }
    renderEvSwatches();
    $('#eventOverlay').classList.remove('hidden');
  }
  function closeEvent() { $('#eventOverlay').classList.add('hidden'); ui.editingEventId = null; }
  function saveEvent(e) {
    e.preventDefault();
    var title = $('#evTitle').value.trim();
    var date = $('#evDate').value;
    if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(date)) { toast('Inserisci titolo e data'); return; }
    var payload = {
      title: title,
      date: date,
      time: $('#evTime').value || '',
      notes: $('#evNotes').value.trim(),
      color: ui.evColor
    };
    if (ui.editingEventId) {
      var ev = state.events.find(function (x) { return x.id === ui.editingEventId; });
      if (ev) Object.assign(ev, payload);
      toast('Evento aggiornato');
    } else {
      state.events.push(Object.assign({ id: uid('ev'), createdAt: Date.now() }, payload));
      toast('Evento aggiunto');
    }
    ui.calMonth = monthOf(date);
    save();
    closeEvent();
    renderCalendar();
  }

  /* ============ ESPORTAZIONE CALENDARIO APPLE (.ICS) ============ */
  function icsEscape(text) {
    return String(text == null ? '' : text)
      .replace(/\\/g, '\\\\')
      .replace(/\r?\n/g, '\\n')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,');
  }
  function icsFold(content) {
    return content.split('\r\n').map(function (line) {
      var parts = [];
      var cur = line;
      while (cur.length > 72) {
        parts.push(cur.slice(0, 72));
        cur = ' ' + cur.slice(72);
      }
      parts.push(cur);
      return parts.join('\r\n');
    }).join('\r\n');
  }
  function formatUTCStamp(d) {
    return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + 'T' +
      pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + pad(d.getUTCSeconds()) + 'Z';
  }
  function buildICS(items, reminder) {
    var stamp = formatUTCStamp(new Date());
    var lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Piano Esami//Calendario Universita//IT',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH'
    ];
    items.forEach(function (ev, idx) {
      var isExam = ev.kind === 'exam';
      var summary = ev.title + (isExam && ev.label ? ' — ' + ev.label : '');
      var location = isExam && ev.university ? ev.university : '';
      var descParts = [];
      if (isExam) {
        descParts.push('Appello d\'esame');
        if (ev.cfu != null) descParts.push('CFU: ' + fmtNum(ev.cfu, 1));
      }
      if (ev.notes) descParts.push(ev.notes);
      lines.push('BEGIN:VEVENT');
      lines.push('UID:' + (ev.key || 'ev-' + idx) + '@piano-esami');
      lines.push('DTSTAMP:' + stamp);
      if (ev.time) {
        var tp = ev.time.split(':').map(Number);
        var start = parseISO(ev.iso);
        start.setHours(tp[0] || 0, tp[1] || 0, 0, 0);
        var end = new Date(start.getTime() + 60 * 60000);
        lines.push('DTSTART:' + formatUTCStamp(start));
        lines.push('DTEND:' + formatUTCStamp(end));
      } else {
        lines.push('DTSTART;VALUE=DATE:' + ev.iso.replace(/-/g, ''));
        lines.push('DTEND;VALUE=DATE:' + shiftISO(ev.iso, 1).replace(/-/g, ''));
      }
      lines.push('SUMMARY:' + icsEscape(summary));
      if (location) lines.push('LOCATION:' + icsEscape(location));
      if (descParts.length) lines.push('DESCRIPTION:' + icsEscape(descParts.join(' · ')));
      if (reminder) {
        lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEscape('Promemoria: ' + summary), 'TRIGGER:-P1D', 'END:VALARM');
      }
      lines.push('END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    return icsFold(lines.join('\r\n')) + '\r\n';
  }
  function deliverICS(items, filename, mode, reminder) {
    if (!items.length) { toast('Nessuna data da esportare'); return; }
    var ics = buildICS(items, !!reminder);
    var blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.rel = 'noopener';
    if (mode === 'download') a.download = filename;
    else a.target = '_blank';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
    toast(items.length === 1
      ? 'Apri il file per aggiungerlo al Calendario Apple'
      : plural(items.length, 'data esportata', 'date esportate') + ' in formato .ics');
  }
  function openIcsDialog() {
    if (!ui.calMonth) ui.calMonth = defaultCalendarMonth();
    $('#icsScopeMonth').textContent = 'Mese visualizzato (' + fmtMonth(ui.calMonth) + ')';
    var checked = $('#icsScope input[value="month"]');
    if (checked) checked.checked = true;
    updateIcsCount();
    $('#icsOverlay').classList.remove('hidden');
  }
  function selectedIcsItems() {
    var scopeEl = $('#icsScope input:checked');
    var scope = scopeEl ? scopeEl.value : 'month';
    var incEx = $('#icsIncludeExams').checked;
    var incEv = $('#icsIncludeCustom').checked;
    var today = todayISO();
    // Rispetta gli esami nascosti dalle opzioni del calendario, ma non il filtro «passate»
    // né l'eventuale disattivazione grafica degli eventi personali.
    var base = visibleCalendarItems({ showPast: true, includeCustomAll: true });
    return base.filter(function (ev) {
      if (ev.kind === 'exam' && !incEx) return false;
      if (ev.kind === 'event' && !incEv) return false;
      if (scope === 'month') return monthOf(ev.iso) === ui.calMonth;
      if (scope === 'upcoming') return ev.iso >= today;
      return true;
    });
  }
  function updateIcsCount() {
    var n = selectedIcsItems().length;
    $('#icsCount').textContent = n
      ? plural(n, 'evento verrà aggiunto', 'eventi verranno aggiunti') + ' al file del calendario.'
      : 'Nessuna data da esportare con queste impostazioni.';
  }

  /* ============ RENDER MEDIA ============ */
  function renderAvg() {
    var stats = averageStats().base;
    var host = $('#avgCard');
    if (stats.avg30 == null) {
      host.innerHTML = '<div class="empty-state" style="padding:20px 12px">' +
        '<h3>Media non ancora calcolabile</h3>' +
        '<p>Inserisci il «Voto ottenuto» in almeno un esame per calcolare la media ponderata.</p></div>';
      return;
    }
    var graded = state.exams.filter(function (e) { return gradeOut30(e.grade, e.lode) != null; });
    var totalCfu = state.exams.reduce(function (a, e) { return a + (e.cfu || 0); }, 0);
    var pending = state.exams.filter(function (e) { return !isDone(e); });
    var pendingCfu = pending.reduce(function (a, e) { return a + (e.cfu || 0); }, 0);
    var desiredW = 0, desiredC = 0;
    pending.forEach(function (e) {
      var d = gradeOut30(e.desired, false);
      if (d != null && e.cfu > 0) { desiredW += d * e.cfu; desiredC += e.cfu; }
    });
    var pct = totalCfu > 0 ? Math.min(100, stats.sumC / totalCfu * 100) : 0;
    host.innerHTML =
      '<div class="avg-hero">' +
        '<div class="avg-big">' + fmtNum(stats.avg30, 2) + '<small> /30</small></div>' +
        '<div class="avg-hero-copy"><strong>Media attuale</strong><span>' +
          (desiredC > 0 ? 'Obiettivo pesato sui rimanenti: ' + fmtNum(desiredW / desiredC, 2) + '/30' : 'Calcolata sugli esami con voto') +
        '</span></div>' +
        '<div class="avg-scale"><strong>' + fmtNum(stats.avg30 * 110 / 30, 2) + '</strong><small>equivalente /110</small></div>' +
      '</div>' +
      '<div class="progress-wrap">' +
        '<div class="progress-label"><span>Crediti consegnati</span><span>' + fmtNum(stats.sumC, 1) + ' / ' + fmtNum(totalCfu, 1) + ' CFU</span></div>' +
        '<div class="progress-track"><div class="progress-fill" style="width:' + pct.toFixed(1) + '%"></div></div>' +
      '</div>' +
      '<div class="kpi-grid">' +
        '<div class="kpi"><strong>' + graded.length + '</strong><small>Esami fatti</small></div>' +
        '<div class="kpi"><strong>' + fmtNum(stats.sumC, 1) + '</strong><small>CFU consegnati</small></div>' +
        '<div class="kpi"><strong>' + fmtNum(pendingCfu, 1) + '</strong><small>CFU mancanti</small></div>' +
        '<div class="kpi"><strong>' + pending.length + '</strong><small>Esami da fare</small></div>' +
      '</div>' +
      '<div class="breakdown"><div class="breakdown-title">Dettaglio esami conteggiati</div>' +
        graded.sort(function (a, b) { return a.order - b.order; }).map(function (e) {
          return '<div class="breakdown-row">' +
            '<i class="legend-dot" style="background:' + esc(e.color) + '"></i>' +
            '<span class="bd-name">' + esc(e.name) + '</span>' +
            '<span class="bd-cfu">' + fmtNum(e.cfu, 1) + ' CFU</span>' +
            '<span class="bd-grade">' + fmtGradeValue(e.grade, e.lode) + '</span>' +
          '</div>';
        }).join('') +
      '</div>';
  }

  /* ============ SIMULATORE ============ */
  function renderSim() {
    var host = $('#simRows');
    if (!state.sim.length) {
      host.innerHTML = '<p class="date-empty">Nessuna riga inserita — aggiungi un voto fittizio oppure usa i voti desiderati.</p>';
    } else {
      host.innerHTML = state.sim.map(function (r) {
        return '<div class="sim-row" data-sim-row="' + esc(r.id) + '">' +
          '<input type="number" min="0" max="110" step="0.5" placeholder="Voto" inputmode="decimal" data-sim-field="grade" value="' + (r.grade == null ? '' : esc(r.grade)) + '" aria-label="Voto fittizio" />' +
          '<input type="number" min="0" max="36" step="0.5" placeholder="CFU" inputmode="decimal" data-sim-field="cfu" value="' + (r.cfu == null ? '' : esc(r.cfu)) + '" aria-label="CFU fittizi" />' +
          '<input type="text" maxlength="100" placeholder="Materia (fac.)" data-sim-field="name" value="' + esc(r.name) + '" aria-label="Nome materia" />' +
          '<button type="button" class="sim-del" data-sim-del="' + esc(r.id) + '" aria-label="Rimuovi riga">×</button>' +
        '</div>';
      }).join('');
    }
    renderSimResult();
  }
  function renderSimResult() {
    var valid = state.sim.filter(function (r) {
      return gradeOut30(r.grade, false) != null && (parseNum(r.cfu) || 0) > 0;
    });
    var res = $('#simResult');
    if (!valid.length) { res.innerHTML = ''; return; }
    var stats = averageStats(state.sim);
    var base = stats.base.avg30;
    var delta = base == null ? null : stats.avg30 - base;
    var cls = delta == null ? 'same' : (delta > 0.004 ? 'up' : (delta < -0.004 ? 'down' : 'same'));
    var deltaTxt = delta == null ? 'Prima simulazione' : (delta > 0 ? '+' : '') + fmtNum(delta, 2) + ' punti';
    res.innerHTML =
      '<div class="sim-result-line">' +
        '<div class="sim-result-main">' + fmtNum(stats.avg30, 2) + '<small> /30 simulata</small></div>' +
        '<span class="delta-pill ' + cls + '">' + deltaTxt + '</span>' +
      '</div>' +
      '<div class="sim-result-sub">' +
        (base != null ? 'Media attuale ' + fmtNum(base, 2) + '/30 → ' : '') +
        'equivalente ' + fmtNum(stats.avg30 * 110 / 30, 2) + '/110 · ' +
        fmtNum(stats.sumC, 1) + ' CFU totali · ' + valid.length + (valid.length === 1 ? ' voto simulato' : ' voti simulati') +
      '</div>';
  }

  /* ============ TO-DO ============ */
  function renderTodos() {
    var host = $('#todoList');
    $$('#todoFilters .chip').forEach(function (c) { c.classList.toggle('active', c.dataset.filter === ui.todoFilter); });
    $$('#todoPriorityPick .prio-btn').forEach(function (b) {
      var sel = b.dataset.prio === ui.todoPrio;
      b.classList.toggle('selected', sel);
      b.setAttribute('aria-checked', String(sel));
    });
    var list = state.todos.filter(function (t) {
      if (ui.todoFilter === 'open') return !t.done;
      if (ui.todoFilter === 'done') return t.done;
      return true;
    }).sort(function (a, b) {
      if (a.done !== b.done) return a.done ? 1 : -1;
      var order = { red: 0, yellow: 1, green: 2 };
      if (order[a.priority] !== order[b.priority]) return order[a.priority] - order[b.priority];
      return b.createdAt - a.createdAt;
    });
    if (!list.length) {
      host.innerHTML = '<div class="empty-state card" style="padding:20px"><p>Nessuna attività in questa vista.</p></div>';
      return;
    }
    host.innerHTML = '<div class="todo-list">' + list.map(function (t) {
      var p = PRIORITIES[t.priority] || PRIORITIES.green;
      if (ui.editingTodoId === t.id) {
        return '<div class="todo-item" style="--prio-color:' + p.color + '">' +
          '<div class="todo-body">' +
            '<input type="text" class="todo-edit-text" data-todo-edit="' + esc(t.id) + '" value="' + esc(t.text) + '" maxlength="240" />' +
            '<input type="text" class="todo-note-input todo-edit-note" data-todo-edit-note="' + esc(t.id) + '" value="' + esc(t.note) + '" placeholder="Nota" maxlength="300" style="margin-top:6px;width:100%" />' +
          '</div>' +
          '<div class="todo-item-actions">' +
            '<button type="button" class="mini-btn" data-todo-save="' + esc(t.id) + '" title="Salva">✓</button>' +
            '<button type="button" class="mini-btn" data-todo-cancel="1" title="Annulla">✕</button>' +
          '</div></div>';
      }
      return '<div class="todo-item' + (t.done ? ' done' : '') + '" style="--prio-color:' + p.color + '">' +
        '<button type="button" class="todo-check" data-todo-toggle="' + esc(t.id) + '" aria-label="Segna come completata">' + (t.done ? '✓' : '') + '</button>' +
        '<div class="todo-body"><div class="todo-text">' + esc(t.text) + '</div>' +
          (t.note ? '<div class="todo-sub">' + esc(t.note) + '</div>' : '') +
          '<span class="opt-badge" style="margin-top:5px;display:inline-block;color:' + p.color + '">' + p.label + '</span>' +
        '</div>' +
        '<div class="todo-item-actions">' +
          '<button type="button" class="mini-btn" data-todo-edit="' + esc(t.id) + '" title="Modifica">✎</button>' +
          '<button type="button" class="mini-btn" data-todo-del="' + esc(t.id) + '" title="Elimina">×</button>' +
        '</div></div>';
    }).join('') + '</div>';
  }

  /* ============ LINK ============ */
  function renderLinks() {
    var host = $('#linkList');
    if (!state.links.length) {
      host.innerHTML = '<div class="empty-state card" style="padding:20px"><p>Nessun link o informazione salvata.</p></div>';
      return;
    }
    host.innerHTML = '<div class="link-list">' + state.links.map(function (l) {
      if (ui.editingLinkId === l.id) {
        return '<div class="link-item">' +
          '<div class="link-body" style="display:grid;gap:7px">' +
            '<input type="text" data-link-edit-title="' + esc(l.id) + '" value="' + esc(l.title) + '" placeholder="Titolo" />' +
            '<input type="url" data-link-edit-url="' + esc(l.id) + '" value="' + esc(l.url) + '" placeholder="https://..." />' +
            '<textarea rows="2" data-link-edit-info="' + esc(l.id) + '" placeholder="Informazioni">' + esc(l.info) + '</textarea>' +
            '<div style="display:flex;gap:7px">' +
              '<button type="button" class="btn-ghost small" data-link-save="' + esc(l.id) + '">Salva</button>' +
              '<button type="button" class="btn-ghost small" data-link-cancel="1">Annulla</button>' +
            '</div>' +
          '</div></div>';
      }
      var safeUrl = /^https?:\/\//i.test(l.url) ? l.url : '';
      return '<div class="link-item">' +
        '<div class="link-icon" aria-hidden="true"><svg width="17" height="17" viewBox="0 0 24 24" fill="none"><path d="M10 13a5 5 0 0 0 7.1 0l2.1-2.1a5 5 0 0 0-7.1-7.1L10.7 5.2" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><path d="M14 11a5 5 0 0 0-7.1 0l-2.1 2.1a5 5 0 0 0 7.1 7.1l1.4-1.4" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg></div>' +
        '<div class="link-body">' +
          '<div class="link-title">' + esc(l.title) + '</div>' +
          (safeUrl ? '<a class="link-url" href="' + esc(safeUrl) + '" target="_blank" rel="noopener noreferrer">' + esc(l.url) + ' ↗</a>' : '') +
          (l.info ? '<div class="link-info">' + esc(l.info) + '</div>' : '') +
        '</div>' +
        '<div class="todo-item-actions">' +
          '<button type="button" class="mini-btn" data-link-edit="' + esc(l.id) + '" title="Modifica">✎</button>' +
          '<button type="button" class="mini-btn" data-link-del="' + esc(l.id) + '" title="Elimina">×</button>' +
        '</div></div>';
    }).join('') + '</div>';
  }

  function renderAll() {
    renderHeader();
    renderExams();
    renderCalendar();
    renderAvg();
    renderSim();
    renderTodos();
    renderLinks();
    renderOptions();
  }

  /* ============ VISTE / SWIPE ============ */
  function setPane(name) {
    ui.pane = name;
    $$('#paneTabs .seg-btn').forEach(function (b) {
      var on = b.dataset.pane === name;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', String(on));
    });
    $('#pane-exams').classList.toggle('active', name === 'exams');
    $('#pane-calendar').classList.toggle('active', name === 'calendar');
    $('#btnCalOptions').classList.toggle('hidden', name !== 'calendar');
    $('#swipeHint').innerHTML = name === 'exams'
      ? 'Scorri verso sinistra per il calendario <span aria-hidden="true">→</span>'
      : '<span aria-hidden="true">←</span> Scorri verso destra per tornare agli esami';
    if (name === 'calendar') renderCalendar();
  }

  /* ============ EDITOR ESAME ============ */
  function renderUniList() {
    var unis = [];
    state.exams.forEach(function (e) { if (e.university && unis.indexOf(e.university) < 0) unis.push(e.university); });
    $('#uniList').innerHTML = unis.map(function (u) { return '<option value="' + esc(u) + '"></option>'; }).join('');
  }
  function renderSwatches() {
    $('#fColors').innerHTML = COLORS.map(function (c) {
      return '<button type="button" class="swatch' + (ui.selectedColor.toLowerCase() === c.toLowerCase() ? ' selected' : '') +
        '" data-color="' + c + '" style="background:' + c + '" aria-label="Colore ' + c + '"></button>';
    }).join('');
  }
  function renderDateRows() {
    if (!ui.dateRows.length) {
      $('#fDates').innerHTML = '<p class="date-empty">Nessun appello inserito. Puoi aggiungerne uno o più.</p>';
      return;
    }
    $('#fDates').innerHTML = ui.dateRows.map(function (r, i) {
      return '<div class="date-row" data-didx="' + i + '">' +
        '<input type="date" data-dfield="date" value="' + esc(r.date) + '" aria-label="Data appello" />' +
        '<input type="text" data-dfield="label" value="' + esc(r.label) + '" placeholder="Es. Estivo" maxlength="80" aria-label="Nome appello" />' +
        '<button type="button" class="date-del" data-ddel="' + i + '" aria-label="Rimuovi appello">×</button>' +
      '</div>';
    }).join('');
  }
  function updateLodeRow() {
    var v = parseNum($('#fGrade').value);
    var show = (v === 30) || $('#fLode').checked;
    $('#lodeRow').classList.toggle('hidden', !show);
    if (!show) $('#fLode').checked = false;
  }
  function openExam(id) {
    var ex = id ? state.exams.find(function (e) { return e.id === id; }) : null;
    ui.editingExamId = ex ? ex.id : null;
    $('#examSheetTitle').textContent = ex ? 'Modifica esame' : 'Nuovo esame';
    $('#btnDeleteExam').classList.toggle('hidden', !ex);
    $('#examForm').reset();
    renderUniList();

    if (ex) {
      $('#fName').value = ex.name;
      var isNumericYear = /^\d+$/.test(ex.year);
      $('#fYear').value = isNumericYear ? ex.year : 'custom';
      $('#fYearCustom').value = isNumericYear ? '' : ex.year;
      $('#fYearCustom').closest('.field').classList.toggle('hidden', isNumericYear);
      $('#fCfu').value = ex.cfu;
      $('#fUniversity').value = ex.university;
      $('#fDesired').value = ex.desired == null ? '' : ex.desired;
      $('#fGrade').value = ex.grade == null ? '' : ex.grade;
      $('#fLode').checked = !!ex.lode;
      $('#fNotes').value = ex.notes;
      ui.dateRows = ex.dates.map(function (d) { return { date: d.date, label: d.label }; });
      ui.selectedColor = ex.color;
      $('#fCustomColor').value = /^#[0-9a-f]{6}$/i.test(ex.color) ? ex.color : COLORS[0];
    } else {
      $('#fYear').value = '1';
      $('#fYearCustom').value = '';
      $('#fYearCustom').closest('.field').classList.toggle('hidden', true);
      ui.dateRows = [];
      ui.selectedColor = COLORS[state.exams.length % COLORS.length];
      $('#fCustomColor').value = ui.selectedColor;
    }
    renderSwatches();
    renderDateRows();
    updateLodeRow();
    $('#examOverlay').classList.remove('hidden');
    setTimeout(function () { $('#fName').focus(); }, 80);
  }
  function closeExam() { $('#examOverlay').classList.add('hidden'); ui.editingExamId = null; }
  function saveExam(e) {
    e.preventDefault();
    var name = $('#fName').value.trim();
    var cfu = parseNum($('#fCfu').value);
    if (!name || cfu == null || cfu <= 0) { toast('Inserisci nome e CFU'); return; }
    var year = $('#fYear').value === 'custom'
      ? ($('#fYearCustom').value.trim() || 'Altro')
      : $('#fYear').value;
    var grade = parseNum($('#fGrade').value);
    var lode = grade === 30 && $('#fLode').checked;
    var dates = ui.dateRows.map(function (r) { return { id: uid('dt'), date: r.date, label: r.label.trim() }; })
      .filter(function (r) { return /^\d{4}-\d{2}-\d{2}$/.test(r.date); });
    var payload = {
      name: name,
      year: year,
      university: $('#fUniversity').value.trim(),
      cfu: cfu,
      desired: parseNum($('#fDesired').value),
      grade: grade,
      lode: lode,
      dates: dates,
      notes: $('#fNotes').value.trim(),
      color: ui.selectedColor
    };
    if (ui.editingExamId) {
      var ex = state.exams.find(function (x) { return x.id === ui.editingExamId; });
      if (ex) Object.assign(ex, payload);
      toast('Esame aggiornato');
    } else {
      var maxOrder = state.exams.reduce(function (a, x) { return Math.max(a, x.order || 0); }, -10);
      state.exams.push(Object.assign({ id: uid('ex'), order: maxOrder + 10, createdAt: Date.now() }, payload));
      toast('Esame aggiunto');
    }
    save();
    closeExam();
    renderAll();
  }

  /* ============ EVENTI ============ */
  function bindEvents() {
    // Tabs e swipe
    $('#paneTabs').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-pane]');
      if (btn) setPane(btn.dataset.pane);
    });
    $('#btnCalOptions').addEventListener('click', function () { renderOptions(); $('#optOverlay').classList.remove('hidden'); });
    var touchStart = null;
    ui.suppressCellClick = false;
    $('#paneStage').addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1) return;
      if (e.target.closest('button, input, select, textarea, [data-drag], .exam-details')) return;
      touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }, { passive: true });
    $('#paneStage').addEventListener('touchend', function (e) {
      if (!touchStart) return;
      var t = e.changedTouches[0];
      var dx = t.clientX - touchStart.x, dy = t.clientY - touchStart.y;
      touchStart = null;
      if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        ui.suppressCellClick = true;
        setTimeout(function () { ui.suppressCellClick = false; }, 300);
        setPane(dx < 0 ? 'calendar' : 'exams');
      }
    }, { passive: true });
    document.addEventListener('keydown', function (e) {
      if ($('#examOverlay').classList.contains('hidden') === false) {
        if (e.key === 'Escape') closeExam();
        return;
      }
      if (!$('#optOverlay').classList.contains('hidden')) {
        if (e.key === 'Escape') $('#optOverlay').classList.add('hidden');
        return;
      }
      if (!$('#dayOverlay').classList.contains('hidden')) {
        if (e.key === 'Escape') $('#dayOverlay').classList.add('hidden');
        return;
      }
      if (!$('#eventOverlay').classList.contains('hidden')) {
        if (e.key === 'Escape') closeEvent();
        return;
      }
      if (!$('#icsOverlay').classList.contains('hidden')) {
        if (e.key === 'Escape') $('#icsOverlay').classList.add('hidden');
        return;
      }
      if (!$('#confirmOverlay').classList.contains('hidden')) {
        if (e.key === 'Escape') closeConfirm();
        return;
      }
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) return;
      if (e.key === 'ArrowLeft' && ui.pane === 'exams') setPane('calendar');
      if (e.key === 'ArrowRight' && ui.pane === 'calendar') setPane('exams');
    });

    // Esami: espandi / modifica / riordino con bottoni
    $('#examGroups').addEventListener('click', function (e) {
      var exp = e.target.closest('[data-expand]');
      if (exp) {
        var id = exp.dataset.expand;
        ui.expanded[id] = !ui.expanded[id];
        renderExams();
        return;
      }
      var edit = e.target.closest('[data-edit]');
      if (edit) { openExam(edit.dataset.edit); return; }
      var move = e.target.closest('[data-move]');
      if (move) moveExam(move.dataset.id, parseInt(move.dataset.move, 10));
    });

    // Riordino tramite trascinamento (mouse + touch)
    $('#examGroups').addEventListener('pointerdown', function (e) {
      var handle = e.target.closest('[data-drag]');
      if (!handle) return;
      e.preventDefault();
      var card = handle.closest('.exam-card');
      var list = card.parentElement;
      var rect = card.getBoundingClientRect();
      var clone = card.cloneNode(true);
      clone.classList.add('drag-clone');
      clone.style.width = rect.width + 'px';
      clone.style.left = rect.left + 'px';
      clone.style.top = rect.top + 'px';
      document.body.appendChild(clone);
      card.classList.add('drag-placeholder');
      ui.drag = { card: card, clone: clone, list: list, startY: e.clientY, top: rect.top };
      document.body.style.userSelect = 'none';
    });
    window.addEventListener('pointermove', function (e) {
      var d = ui.drag;
      if (!d) return;
      d.clone.style.top = (d.top + e.clientY - d.startY) + 'px';
      var rows = $$('.exam-card:not(.drag-placeholder)', d.list);
      var target = null;
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i].getBoundingClientRect();
        if (e.clientY < r.top + r.height / 2) { target = rows[i]; break; }
      }
      if (target) d.list.insertBefore(d.card, target);
      else d.list.appendChild(d.card);
    });
    function endDrag() {
      if (!ui.drag) return;
      ui.drag.clone.remove();
      ui.drag.card.classList.remove('drag-placeholder');
      ui.drag = null;
      document.body.style.userSelect = '';
      commitOrderFromDOM();
      renderExams();
    }
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);

    // Editor esame
    $('#btnAddExam').addEventListener('click', function () { openExam(null); });
    $('#btnCloseExam').addEventListener('click', closeExam);
    $('#btnCancelExam').addEventListener('click', closeExam);
    $('#examForm').addEventListener('submit', saveExam);
    $('#fYear').addEventListener('change', function () {
      var custom = this.value === 'custom';
      $('#fYearCustom').closest('.field').classList.toggle('hidden', !custom);
      if (custom) $('#fYearCustom').focus();
    });
    $('#fGrade').addEventListener('input', updateLodeRow);
    $('#fLode').addEventListener('change', updateLodeRow);
    $('#fColors').addEventListener('click', function (e) {
      var sw = e.target.closest('[data-color]');
      if (!sw) return;
      ui.selectedColor = sw.dataset.color;
      $('#fCustomColor').value = ui.selectedColor;
      renderSwatches();
    });
    $('#fCustomColor').addEventListener('input', function () {
      ui.selectedColor = this.value;
      renderSwatches();
    });
    $('#btnAddDate').addEventListener('click', function () {
      ui.dateRows.push({ date: '', label: '' });
      renderDateRows();
      var inputs = $$('#fDates input[type="date"]');
      if (inputs.length) inputs[inputs.length - 1].focus();
    });
    $('#fDates').addEventListener('input', function (e) {
      var row = e.target.closest('[data-didx]');
      if (!row) return;
      var idx = parseInt(row.dataset.didx, 10);
      if (ui.dateRows[idx]) ui.dateRows[idx][e.target.dataset.dfield] = e.target.value;
    });
    $('#fDates').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-ddel]');
      if (!btn) return;
      ui.dateRows.splice(parseInt(btn.dataset.ddel, 10), 1);
      renderDateRows();
    });
    $('#btnDeleteExam').addEventListener('click', function () {
      var id = ui.editingExamId;
      if (!id) return;
      var ex = state.exams.find(function (x) { return x.id === id; });
      askConfirm('Eliminare l\'esame «' + (ex ? ex.name : '') + '»?', function () {
        state.exams = state.exams.filter(function (x) { return x.id !== id; });
        delete state.calOpts.hidden[id];
        delete ui.expanded[id];
        save();
        closeExam();
        renderAll();
        toast('Esame eliminato');
      });
    });

    // Calendario
    $('#btnCalPrev').addEventListener('click', function () { ui.calMonth = shiftMonth(ui.calMonth, -1); renderCalendar(); });
    $('#btnCalNext').addEventListener('click', function () { ui.calMonth = shiftMonth(ui.calMonth, 1); renderCalendar(); });
    $('#btnCalToday').addEventListener('click', function () { ui.calMonth = monthOf(todayISO()); renderCalendar(); });
    $('#calGrid').addEventListener('click', function (e) {
      if (ui.suppressCellClick) return;
      var cell = e.target.closest('[data-day]');
      if (cell) openDay(cell.dataset.day);
    });
    $('#btnCloseDay').addEventListener('click', function () { $('#dayOverlay').classList.add('hidden'); });
    $('#dayContent').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-open-exam]');
      if (btn) { $('#dayOverlay').classList.add('hidden'); openExam(btn.dataset.openExam); return; }
      var icsBtn = e.target.closest('[data-ics-key]');
      if (icsBtn) {
        var item = findCalendarItemByKey(icsBtn.dataset.icsKey);
        if (item) deliverICS([item], 'data-' + item.iso + '.ics', 'open', true);
        return;
      }
      var editEv = e.target.closest('[data-day-edit-ev]');
      if (editEv) { $('#dayOverlay').classList.add('hidden'); openEvent(editEv.dataset.dayEditEv); return; }
      var delEv = e.target.closest('[data-day-del-ev]');
      if (delEv) {
        var evId = delEv.dataset.dayDelEv;
        askConfirm('Eliminare questo evento?', function () {
          state.events = state.events.filter(function (x) { return x.id !== evId; });
          save();
          renderCalendar();
          $('#dayOverlay').classList.add('hidden');
          toast('Evento eliminato');
        });
        return;
      }
      var newEv = e.target.closest('[data-day-new-ev]');
      if (newEv) { $('#dayOverlay').classList.add('hidden'); openEvent(null, newEv.dataset.dayNewEv); }
    });

    // Lista mensile degli appelli/eventi
    $('#monthList').addEventListener('click', function (e) {
      var icsBtn = e.target.closest('[data-ics-key]');
      if (icsBtn) {
        var item = findCalendarItemByKey(icsBtn.dataset.icsKey);
        if (item) deliverICS([item], 'data-' + item.iso + '.ics', 'open', true);
        return;
      }
      var editBtn = e.target.closest('[data-ml-edit]');
      if (editBtn) {
        var it = findCalendarItemByKey(editBtn.dataset.mlEdit);
        if (!it) return;
        if (it.kind === 'exam') openExam(it.exam.id);
        else openEvent(it.event.id);
        return;
      }
      var clickEl = e.target.closest('[data-ml-day]');
      if (clickEl) openDay(clickEl.dataset.mlDay);
    });

    // Editor eventi personali
    $('#btnAddCalEvent').addEventListener('click', function () { openEvent(null, defaultEventDate()); });
    $('#btnCloseEvent').addEventListener('click', closeEvent);
    $('#btnCancelEvent').addEventListener('click', closeEvent);
    $('#eventForm').addEventListener('submit', saveEvent);
    $('#evColors').addEventListener('click', function (e) {
      var sw = e.target.closest('[data-ev-color]');
      if (!sw) return;
      ui.evColor = sw.dataset.evColor;
      $('#evCustomColor').value = ui.evColor;
      renderEvSwatches();
    });
    $('#evCustomColor').addEventListener('input', function () {
      ui.evColor = this.value;
      renderEvSwatches();
    });
    $('#btnDeleteEvent').addEventListener('click', function () {
      var id = ui.editingEventId;
      if (!id) return;
      askConfirm('Eliminare questo evento?', function () {
        state.events = state.events.filter(function (x) { return x.id !== id; });
        save();
        closeEvent();
        renderCalendar();
        toast('Evento eliminato');
      });
    });

    // Esportazione al Calendario Apple
    $('#btnCalExport').addEventListener('click', openIcsDialog);
    $('#btnCloseIcs').addEventListener('click', function () { $('#icsOverlay').classList.add('hidden'); });
    $('#icsOverlay').addEventListener('change', updateIcsCount);
    $('#btnIcsOpen').addEventListener('click', function () {
      deliverICS(selectedIcsItems(), 'piano-esami.ics', 'open', $('#icsReminder').checked);
    });
    $('#btnIcsDownload').addEventListener('click', function () {
      deliverICS(selectedIcsItems(), 'piano-esami.ics', 'download', $('#icsReminder').checked);
    });

    // Opzioni calendario
    $('#btnCloseOpt').addEventListener('click', function () { $('#optOverlay').classList.add('hidden'); });
    $('#btnDoneOpt').addEventListener('click', function () { $('#optOverlay').classList.add('hidden'); renderCalendar(); });
    $('#btnCalShowAll').addEventListener('click', function () {
      state.calOpts.hidden = {};
      save();
      renderOptions();
      renderCalendar();
      toast('Tutti gli esami visibili');
    });
    $('#optExamList').addEventListener('change', function (e) {
      var cb = e.target.closest('[data-opt-exam]');
      if (!cb) return;
      if (cb.checked) delete state.calOpts.hidden[cb.dataset.optExam];
      else state.calOpts.hidden[cb.dataset.optExam] = true;
      save();
      renderCalendar();
    });
    $('#optLabelMode').addEventListener('change', function (e) {
      if (e.target.name !== 'labelMode') return;
      state.calOpts.labelMode = e.target.value;
      save();
      renderCalendar();
    });
    [['optPast', 'showPast'], ['optShowEvents', 'showEvents'], ['optShowLabels', 'showLabels'], ['optLegend', 'legend'], ['optCompact', 'compact'], ['optToday', 'today']].forEach(function (pair) {
      $('#' + pair[0]).addEventListener('change', function () {
        state.calOpts[pair[1]] = this.checked;
        save();
        renderCalendar();
      });
    });

    // Simulatore
    $('#btnSimAdd').addEventListener('click', function () {
      state.sim.push({ id: uid('sm'), grade: null, cfu: null, name: '' });
      save();
      renderSim();
      var inputs = $$('#simRows input[data-sim-field="grade"]');
      if (inputs.length) inputs[inputs.length - 1].focus();
    });
    $('#btnSimReset').addEventListener('click', function () {
      state.sim = [];
      save();
      renderSim();
      toast('Simulazione azzerata');
    });
    $('#btnSimFromDesired').addEventListener('click', function () {
      var rows = state.exams.filter(function (e) {
        return !isDone(e) && gradeOut30(e.desired, false) != null && e.cfu > 0;
      }).map(function (e) {
        return { id: uid('sm'), grade: e.desired, cfu: e.cfu, name: e.name };
      });
      if (!rows.length) { toast('Nessun esame con voto desiderato'); return; }
      state.sim = rows;
      save();
      renderSim();
      toast(rows.length + ' voti desiderati simulati');
    });
    $('#simRows').addEventListener('input', function (e) {
      var input = e.target.closest('[data-sim-field]');
      if (!input) return;
      var rowEl = input.closest('[data-sim-row]');
      var row = state.sim.find(function (r) { return r.id === rowEl.dataset.simRow; });
      if (!row) return;
      var field = input.dataset.simField;
      row[field] = field === 'name' ? input.value : parseNum(input.value);
      save();
      renderSimResult();
    });
    $('#simRows').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-sim-del]');
      if (!btn) return;
      state.sim = state.sim.filter(function (r) { return r.id !== btn.dataset.simDel; });
      save();
      renderSim();
    });

    // To-do
    $('#todoPriorityPick').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-prio]');
      if (!btn) return;
      ui.todoPrio = btn.dataset.prio;
      renderTodos();
    });
    $('#todoForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var text = $('#todoText').value.trim();
      if (!text) return;
      state.todos.push({ id: uid('td'), text: text, note: $('#todoNote').value.trim(), priority: ui.todoPrio, done: false, createdAt: Date.now() });
      $('#todoText').value = '';
      $('#todoNote').value = '';
      ui.todoFilter = 'all';
      save();
      renderTodos();
      renderHeader();
    });
    $('#todoFilters').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-filter]');
      if (!btn) return;
      ui.todoFilter = btn.dataset.filter;
      renderTodos();
    });
    $('#todoList').addEventListener('click', function (e) {
      var toggle = e.target.closest('[data-todo-toggle]');
      if (toggle) {
        var t = state.todos.find(function (x) { return x.id === toggle.dataset.todoToggle; });
        if (t) { t.done = !t.done; save(); renderTodos(); renderHeader(); }
        return;
      }
      var del = e.target.closest('[data-todo-del]');
      if (del) {
        state.todos = state.todos.filter(function (x) { return x.id !== del.dataset.todoDel; });
        save(); renderTodos(); renderHeader(); return;
      }
      var edit = e.target.closest('[data-todo-edit]');
      if (edit && !edit.classList.contains('todo-edit-text')) {
        ui.editingTodoId = edit.dataset.todoEdit;
        renderTodos();
        var inp = $('.todo-edit-text');
        if (inp) inp.focus();
        return;
      }
      var cancel = e.target.closest('[data-todo-cancel]');
      if (cancel) { ui.editingTodoId = null; renderTodos(); return; }
      var sav = e.target.closest('[data-todo-save]');
      if (sav) {
        var item = state.todos.find(function (x) { return x.id === sav.dataset.todoSave; });
        var txt = $('[data-todo-edit="' + sav.dataset.todoSave + '"]');
        var note = $('[data-todo-edit-note="' + sav.dataset.todoSave + '"]');
        if (item && txt && txt.value.trim()) {
          item.text = txt.value.trim();
          item.note = note ? note.value.trim() : '';
          save();
        }
        ui.editingTodoId = null;
        renderTodos();
      }
    });
    $('#todoList').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target.classList.contains('todo-edit-text')) {
        e.preventDefault();
        var btn = $('[data-todo-save="' + ui.editingTodoId + '"]');
        if (btn) btn.click();
      }
    });

    // Link
    $('#linkForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var title = $('#linkTitle').value.trim();
      var url = $('#linkUrl').value.trim();
      if (url && !/^https?:\/\//i.test(url)) url = 'https://' + url;
      if (!title && !url) return;
      state.links.push({ id: uid('lk'), title: title || url, url: url, info: $('#linkInfo').value.trim(), createdAt: Date.now() });
      $('#linkForm').reset();
      save();
      renderLinks();
      renderHeader();
    });
    $('#linkList').addEventListener('click', function (e) {
      var del = e.target.closest('[data-link-del]');
      if (del) {
        state.links = state.links.filter(function (x) { return x.id !== del.dataset.linkDel; });
        save(); renderLinks(); renderHeader(); return;
      }
      var edit = e.target.closest('[data-link-edit]');
      if (edit && !edit.hasAttribute('data-link-edit-title')) {
        ui.editingLinkId = edit.dataset.linkEdit;
        renderLinks(); return;
      }
      var cancel = e.target.closest('[data-link-cancel]');
      if (cancel) { ui.editingLinkId = null; renderLinks(); return; }
      var sav = e.target.closest('[data-link-save]');
      if (sav) {
        var id = sav.dataset.linkSave;
        var item = state.links.find(function (x) { return x.id === id; });
        var t = $('[data-link-edit-title="' + id + '"]');
        var u = $('[data-link-edit-url="' + id + '"]');
        var info = $('[data-link-edit-info="' + id + '"]');
        if (item && t) {
          var url = u ? u.value.trim() : '';
          if (url && !/^https?:\/\//i.test(url)) url = 'https://' + url;
          item.title = t.value.trim() || url;
          item.url = url;
          item.info = info ? info.value.trim() : '';
          save();
        }
        ui.editingLinkId = null;
        renderLinks();
      }
    });

    // Conferma
    $('#btnConfirmNo').addEventListener('click', closeConfirm);
    $('#btnConfirmYes').addEventListener('click', function () {
      var cb = ui.confirmCb;
      closeConfirm();
      if (cb) cb();
    });

    // Backup
    $('#btnExport').addEventListener('click', function () {
      var blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'esami-backup-' + todayISO() + '.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
      toast('Backup esportato');
    });
    $('#btnImport').addEventListener('click', function () { $('#importFile').click(); });
    $('#importFile').addEventListener('change', function () {
      var file = this.files && this.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var parsed = JSON.parse(String(reader.result));
          if (!parsed || !Array.isArray(parsed.exams)) throw new Error('Formato non valido');
          askConfirm('Importare il backup? I dati attuali su questo dispositivo verranno sostituiti.', function () {
            state = normalize(parsed);
            ui.calMonth = null;
            ui.expanded = {};
            save();
            renderAll();
            toast('Backup importato');
          });
        } catch (err) { toast('File JSON non valido'); }
      };
      reader.readAsText(file);
      this.value = '';
    });

    // Chiusura overlay cliccando sullo sfondo
    [['examOverlay', closeExam], ['optOverlay', function () { $('#optOverlay').classList.add('hidden'); }],
     ['dayOverlay', function () { $('#dayOverlay').classList.add('hidden'); }],
     ['eventOverlay', closeEvent], ['icsOverlay', function () { $('#icsOverlay').classList.add('hidden'); }],
     ['confirmOverlay', closeConfirm]].forEach(function (pair) {
      $('#' + pair[0]).addEventListener('click', function (e) { if (e.target === this) pair[1](); });
    });
  }

  /* ============ INIT ============ */
  bindEvents();
  renderAll();
})();
