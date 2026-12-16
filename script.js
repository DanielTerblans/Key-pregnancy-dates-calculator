/* Ultrasound Booking Calculator
 * All dates are counted back from the EDD (40w0d = 280 days of gestation).
 * Days before EDD for a gestational age of Ww Dd = 280 - (W * 7 + D).
 * Nothing is stored: no cookies, localStorage or URL parameters.
 */
(function () {
  'use strict';

  /* Gestational age -> days before EDD */
  function ga(w, d) { return 280 - (w * 7 + d); }

  /* Scan definitions, in date order.
   * window: [startOffset, endOffset] (days before EDD), inclusive
   * ideal:  optional sub-window shown solid on the calendar
   * openFrom: open-ended window starting at this offset
   */
  var SCANS = [
    {
      id: 'dating', title: 'Dating scan', band: 'dating',
      window: [ga(7, 0), ga(7, 6)],
      rows: [
        { ga: '7w0d', word: 'First day', off: ga(7, 0) },
        { ga: '7w6d', word: 'Last day', off: ga(7, 6) }
      ]
    },
    {
      id: 'nt', title: '13-week booking window', band: 'nt',
      window: [ga(13, 0), ga(13, 6)],
      rows: [
        { ga: '13w0d', word: 'First day', off: ga(13, 0) },
        { ga: '13w6d', word: 'Last day', off: ga(13, 6) }
      ]
    },
    {
      id: 'morph', title: 'Morphology scan', band: 'morph',
      window: [ga(17, 0), ga(22, 6)],
      ideal: [ga(20, 0), ga(22, 6)],
      rows: [
        { ga: '17w0d', word: 'Earliest', off: ga(17, 0) },
        { ga: '20w0d', word: 'Ideal from', off: ga(20, 0), strong: true },
        { ga: '22w6d', word: 'Latest', off: ga(22, 6) }
      ]
    },
    {
      id: 'growth', title: 'Growth scan', band: 'growth',
      openFrom: ga(23, 0),
      rows: [
        { ga: '23w0d', word: 'From', off: ga(23, 0) }
      ]
    }
  ];

  var DOW_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var DOW_HEAD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
    'August', 'September', 'October', 'November', 'December'];

  /* ---------- Date helpers (local dates, no time component) ---------- */

  function makeDate(y, m, d) { return new Date(y, m, d); }

  function addDays(date, n) {
    return makeDate(date.getFullYear(), date.getMonth(), date.getDate() + n);
  }

  function diffDays(a, b) {
    var ua = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
    var ub = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
    return Math.round((ub - ua) / 86400000);
  }

  function sameDay(a, b) { return diffDays(a, b) === 0; }

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function fmt(date) {
    return pad(date.getDate()) + '/' + pad(date.getMonth() + 1) + '/' + date.getFullYear();
  }

  function fmtIso(date) {
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
  }

  function dow(date) { return DOW_LONG[date.getDay()]; }

  function today() {
    var n = new Date();
    return makeDate(n.getFullYear(), n.getMonth(), n.getDate());
  }

  /* Parse DD/MM/YYYY (also accepts D/M/YYYY and -, . separators). */
  function parseDMY(str) {
    var m = /^\s*(\d{1,2})[\/\-. ](\d{1,2})[\/\-. ](\d{4})\s*$/.exec(str || '');
    if (!m) return null;
    var d = +m[1], mo = +m[2], y = +m[3];
    if (mo < 1 || mo > 12 || d < 1) return null;
    var date = makeDate(y, mo - 1, d);
    if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d) return null;
    return date;
  }

  /* Returns { edd, dates: { '7w0d': Date, ... } } */
  function calculate(edd) {
    var dates = {};
    SCANS.forEach(function (s) {
      s.rows.forEach(function (r) { dates[r.ga] = addDays(edd, -r.off); });
    });
    return { edd: edd, dates: dates };
  }

  var api = { parseDMY: parseDMY, calculate: calculate, fmt: fmt, dow: dow, SCANS: SCANS };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
    return;
  }

  /* ---------- UI ---------- */

  var els = {
    text: document.getElementById('edd-text'),
    picker: document.getElementById('edd-picker'),
    pickerBtn: document.getElementById('picker-btn'),
    clear: document.getElementById('clear-btn'),
    copy: document.getElementById('copy-btn'),
    msg: document.getElementById('edd-msg'),
    results: document.getElementById('result-list'),
    calendar: document.getElementById('calendar')
  };

  var current = null;
  var renderedDay = null;

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function relative(date, t) {
    var n = diffDays(t, date);
    if (n === 0) return 'today';
    if (n === 1) return 'tomorrow';
    if (n === -1) return 'yesterday';
    if (n > 0) return 'in ' + n + ' days';
    return Math.abs(n) + ' days ago';
  }

  function setMessage(text, kind) {
    els.msg.textContent = text || '';
    els.msg.className = 'msg' + (kind ? ' is-' + kind : '');
  }

  /* Builds the result rows. With r = null, shows dashes. */
  function renderResults(r, t) {
    var list = els.results;
    list.textContent = '';

    SCANS.forEach(function (s) {
      var block = el('div', 'result band-' + s.band);
      var label = el('div', 'result-label');
      label.appendChild(el('span', 'key', null));
      label.appendChild(document.createTextNode(s.title));
      block.appendChild(label);

      var dl = el('dl', 'window-rows');
      s.rows.forEach(function (row) {
        var line = el('div', 'window-row' + (row.strong ? ' is-strong' : ''));
        var dt = el('dt');
        dt.appendChild(el('span', 'ga', row.ga));
        dt.appendChild(el('span', 'ga-word', row.word));
        var dd = el('dd');
        if (r) {
          var date = r.dates[row.ga];
          dd.appendChild(el('span', 'dow', dow(date)));
          dd.appendChild(el('span', 'dmy', fmt(date)));
        } else {
          dd.appendChild(el('span', 'placeholder', '–'));
        }
        line.appendChild(dt);
        line.appendChild(dd);
        dl.appendChild(line);
      });
      block.appendChild(dl);

      if (r) {
        var status = statusFor(s, r.edd, t);
        block.appendChild(el('div', 'result-meta' + (status.past ? ' is-past' : ''), status.text));
      }
      list.appendChild(block);
    });

    var eddBlock = el('div', 'result band-edd');
    var dl = el('dl', 'window-rows');
    var line = el('div', 'window-row');
    var dt = el('dt');
    dt.appendChild(el('span', 'ga', 'EDD'));
    dt.appendChild(el('span', 'ga-word', '40w0d'));
    var dd = el('dd');
    if (r) {
      dd.appendChild(el('span', 'dow', dow(r.edd)));
      dd.appendChild(el('span', 'dmy', fmt(r.edd)));
    } else {
      dd.appendChild(el('span', 'placeholder', '–'));
    }
    line.appendChild(dt);
    line.appendChild(dd);
    dl.appendChild(line);
    eddBlock.appendChild(dl);
    list.appendChild(eddBlock);
  }

  function capital(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  function statusFor(s, edd, t) {
    if (s.openFrom != null) {
      var from = addDays(edd, -s.openFrom);
      return diffDays(t, from) <= 0
        ? { text: 'Available now', past: false }
        : { text: 'Available ' + relative(from, t), past: false };
    }
    var start = addDays(edd, -s.window[0]);
    var end = addDays(edd, -s.window[1]);
    if (diffDays(t, end) < 0) return { text: 'Window has passed (ended ' + relative(end, t) + ')', past: true };
    if (diffDays(t, start) <= 0) {
      var txt = 'Window is open now – closes ' + relative(end, t);
      if (s.ideal) {
        var idealStart = addDays(edd, -s.ideal[0]);
        if (diffDays(t, idealStart) > 0) txt += ' (ideal period starts ' + relative(idealStart, t) + ')';
      }
      return { text: txt, past: false };
    }
    return { text: capital('opens ' + relative(start, t)), past: false };
  }

  /* Which band a day belongs to (offset = days before EDD). */
  function bandFor(off) {
    for (var i = 0; i < SCANS.length; i++) {
      var s = SCANS[i];
      if (s.window && off <= s.window[0] && off >= s.window[1]) {
        var ideal = s.ideal && off <= s.ideal[0] && off >= s.ideal[1];
        return s.band + (ideal ? '-ideal' : '');
      }
      if (s.openFrom != null && off <= s.openFrom) return s.band;
    }
    return null;
  }

  /* Day labels shown inside calendar cells. */
  function tagFor(off) {
    for (var i = 0; i < SCANS.length; i++) {
      var rows = SCANS[i].rows;
      for (var j = 0; j < rows.length; j++) {
        if (rows[j].off === off) return { ga: rows[j].ga, title: SCANS[i].title + ' – ' + rows[j].word };
      }
    }
    return null;
  }

  function renderEmpty() {
    current = null;
    renderResults(null);
    els.copy.disabled = true;
    els.calendar.textContent = '';
    els.calendar.appendChild(el('p', 'cal-empty', 'Enter an EDD to show the calendar.'));
  }

  function render(r) {
    current = r;
    var t = today();
    renderedDay = t;
    renderResults(r, t);
    els.copy.disabled = false;
    renderCalendar(r, t);
  }

  function renderCalendar(r, t) {
    var cal = els.calendar;
    cal.textContent = '';

    var first = r.dates[SCANS[0].rows[0].ga];
    var growthFrom = r.dates['23w0d'];
    var start = makeDate(first.getFullYear(), first.getMonth(), 1);
    var end = makeDate(growthFrom.getFullYear(), growthFrom.getMonth(), 1);

    for (var m = start; m <= end; m = makeDate(m.getFullYear(), m.getMonth() + 1, 1)) {
      var month = el('section', 'month');
      month.appendChild(el('h3', null, MONTHS[m.getMonth()] + ' ' + m.getFullYear()));

      var grid = el('div', 'days');
      DOW_HEAD.forEach(function (d) { grid.appendChild(el('div', 'dow-head', d)); });

      var lead = (m.getDay() + 6) % 7; // Monday-first
      for (var i = 0; i < lead; i++) grid.appendChild(el('div'));

      var daysInMonth = makeDate(m.getFullYear(), m.getMonth() + 1, 0).getDate();
      for (var d = 1; d <= daysInMonth; d++) {
        var date = makeDate(m.getFullYear(), m.getMonth(), d);
        var off = diffDays(date, r.edd);
        var col = ((lead + d - 1) % 7) + 1;
        var band = bandFor(off);
        var cls = ['day'];
        var title = dow(date) + ' ' + fmt(date);

        if (band) {
          cls.push('b-' + band);
          // Round the ends of each continuous block (and at row/month edges).
          if (col === 1 || d === 1 || bandFor(off + 1) !== band) cls.push('round-l');
          if (col === 7 || d === daysInMonth || bandFor(off - 1) !== band) cls.push('round-r');
        }

        var tag = tagFor(off);
        if (tag) {
          cls.push('has-tag');
          title += ' – ' + tag.ga + ' (' + tag.title + ')';
        }
        if (sameDay(date, t)) {
          cls.push('is-today');
          title += ' – today';
        }

        var cell = el('div', cls.join(' '));
        cell.title = title;
        cell.appendChild(el('span', 'num', String(d)));
        if (tag) cell.appendChild(el('span', 'cell-tag', tag.ga));
        grid.appendChild(cell);
      }

      month.appendChild(grid);
      cal.appendChild(month);
    }
  }

  function update() {
    var raw = els.text.value.trim();
    els.text.classList.remove('is-invalid');

    if (!raw) {
      setMessage('');
      renderEmpty();
      return;
    }

    var complete = /^\d{1,2}[\/\-. ]\d{1,2}[\/\-. ]\d{4}$/.test(raw);
    var edd = parseDMY(raw);
    if (!edd) {
      if (complete || raw.length >= 10) {
        els.text.classList.add('is-invalid');
        setMessage('Not a valid date. Use DD/MM/YYYY.', 'error');
      } else {
        setMessage('');
      }
      renderEmpty();
      return;
    }

    els.picker.value = fmtIso(edd);

    var ahead = diffDays(today(), edd);
    if (ahead < 0) {
      setMessage('This EDD is in the past. Check the date.', 'warn');
    } else if (ahead > 294) {
      setMessage('This EDD is more than 42 weeks away. Check the date.', 'warn');
    } else {
      setMessage('');
    }

    render(calculate(edd));
  }

  /* Insert slashes while typing digits: 30062027 -> 30/06/2027 */
  function autoFormat(e) {
    var v = els.text.value.replace(/\/{2,}/g, '/');
    if (v !== els.text.value) els.text.value = v;
    if (/^\d{8}$/.test(v)) {
      els.text.value = v.slice(0, 2) + '/' + v.slice(2, 4) + '/' + v.slice(4);
      return;
    }
    if (e.inputType && e.inputType.indexOf('insert') === 0 && e.inputType !== 'insertFromPaste') {
      if (/^\d{2}$/.test(v) || /^\d{1,2}\/\d{2}$/.test(v)) {
        els.text.value = v + '/';
      }
    }
  }

  function clearAll() {
    els.text.value = '';
    els.picker.value = '';
    els.text.classList.remove('is-invalid');
    setMessage('');
    renderEmpty();
    els.text.focus();
  }

  function copyResults() {
    if (!current) return;
    var r = current;
    var lines = ['EDD (40w0d):  ' + dow(r.edd) + ' ' + fmt(r.edd)];
    SCANS.forEach(function (s) {
      lines.push('');
      lines.push(s.title);
      s.rows.forEach(function (row) {
        var date = r.dates[row.ga];
        lines.push('  ' + row.ga + ' (' + row.word.toLowerCase() + '):  ' + dow(date) + ' ' + fmt(date));
      });
    });
    var text = lines.join('\n');

    var flash = function (msg) {
      els.copy.textContent = msg;
      clearTimeout(flash.timer);
      flash.timer = setTimeout(function () { els.copy.textContent = 'Copy'; }, 1800);
    };
    var fallback = function () {
      flash(fallbackCopy(text) ? 'Copied' : 'Copy failed');
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { flash('Copied'); }, fallback);
    } else {
      fallback();
    }
  }

  /* Returns true only if the browser reports the copy succeeded. */
  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.className = 'offscreen';
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }

  els.text.addEventListener('input', function (e) {
    autoFormat(e);
    update();
  });

  els.picker.addEventListener('change', function () {
    if (!els.picker.value) return;
    var p = els.picker.value.split('-');
    els.text.value = p[2] + '/' + p[1] + '/' + p[0];
    update();
    els.text.focus();
  });

  els.pickerBtn.addEventListener('click', function () {
    try {
      if (typeof els.picker.showPicker === 'function') {
        els.picker.showPicker();
        return;
      }
    } catch (err) { /* fall through */ }
    // Older browsers: briefly let the hidden date input take the click, then disable it again.
    els.picker.classList.add('is-active');
    els.picker.focus();
    els.picker.click();
  });

  els.picker.addEventListener('blur', function () {
    els.picker.classList.remove('is-active');
  });

  // Keep "today" and the "in X days" notes correct if the page is left open past midnight.
  function refreshIfDayChanged() {
    if (current && renderedDay && !sameDay(renderedDay, today())) update();
  }
  document.addEventListener('visibilitychange', refreshIfDayChanged);
  window.addEventListener('focus', refreshIfDayChanged);
  setInterval(refreshIfDayChanged, 60000);

  els.clear.addEventListener('click', clearAll);
  els.copy.addEventListener('click', copyResults);

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') clearAll();
  });

  renderEmpty();
})();
/* Ultrasound Booking Calculator
 * EDD = 40w0d. 13w0d = EDD - 189, 13w6d = EDD - 183, 20w0d = EDD - 140.
 * Nothing is stored: no cookies, localStorage or URL parameters.
 */
(function () {
  'use strict';

  var OFFSETS = { w13start: 189, w13end: 183, w20: 140 };
  var DOW_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var DOW_HEAD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
    'August', 'September', 'October', 'November', 'December'];

  /* ---------- Date helpers (local dates, no time component) ---------- */

  function makeDate(y, m, d) { return new Date(y, m, d); }

  function addDays(date, n) {
    return makeDate(date.getFullYear(), date.getMonth(), date.getDate() + n);
  }

  function diffDays(a, b) {
    var ua = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
    var ub = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
    return Math.round((ub - ua) / 86400000);
  }

  function sameDay(a, b) { return diffDays(a, b) === 0; }

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function fmt(date) {
    return pad(date.getDate()) + '/' + pad(date.getMonth() + 1) + '/' + date.getFullYear();
  }

  function fmtIso(date) {
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
  }

  function dow(date) { return DOW_LONG[date.getDay()]; }

  function today() {
    var n = new Date();
    return makeDate(n.getFullYear(), n.getMonth(), n.getDate());
  }

  /* Parse DD/MM/YYYY (also accepts D/M/YYYY and -, . separators). */
  function parseDMY(str) {
    var m = /^\s*(\d{1,2})[\/\-. ](\d{1,2})[\/\-. ](\d{4})\s*$/.exec(str || '');
    if (!m) return null;
    var d = +m[1], mo = +m[2], y = +m[3];
    if (mo < 1 || mo > 12 || d < 1) return null;
    var date = makeDate(y, mo - 1, d);
    if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d) return null;
    return date;
  }

  function calculate(edd) {
    return {
      edd: edd,
      w13start: addDays(edd, -OFFSETS.w13start),
      w13end: addDays(edd, -OFFSETS.w13end),
      w20: addDays(edd, -OFFSETS.w20)
    };
  }

  var api = { parseDMY: parseDMY, calculate: calculate, fmt: fmt, dow: dow };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
    return;
  }

  /* ---------- UI ---------- */

  var els = {
    text: document.getElementById('edd-text'),
    picker: document.getElementById('edd-picker'),
    pickerBtn: document.getElementById('picker-btn'),
    clear: document.getElementById('clear-btn'),
    copy: document.getElementById('copy-btn'),
    msg: document.getElementById('edd-msg'),
    outW13start: document.getElementById('out-w13start'),
    outW13end: document.getElementById('out-w13end'),
    outWindowMeta: document.getElementById('out-window-meta'),
    outTwenty: document.getElementById('out-twenty'),
    outTwentyMeta: document.getElementById('out-twenty-meta'),
    outEdd: document.getElementById('out-edd'),
    calendar: document.getElementById('calendar')
  };

  var current = null;
  var renderedDay = null;

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  /* Writes "Wednesday 23/12/2026" using text nodes only (no innerHTML). */
  function showDate(target, date) {
    target.textContent = '';
    target.appendChild(el('span', 'dow', dow(date)));
    target.appendChild(document.createTextNode(' '));
    target.appendChild(el('span', 'dmy', fmt(date)));
  }

  function showPlaceholder(target) {
    target.textContent = '';
    target.appendChild(el('span', 'placeholder', '–'));
  }

  function relative(date, t) {
    var n = diffDays(t, date);
    if (n === 0) return 'today';
    if (n === 1) return 'tomorrow';
    if (n === -1) return 'yesterday';
    if (n > 0) return 'in ' + n + ' days';
    return Math.abs(n) + ' days ago';
  }

  function setMessage(text, kind) {
    els.msg.textContent = text || '';
    els.msg.className = 'msg' + (kind ? ' is-' + kind : '');
  }

  function renderEmpty() {
    current = null;
    [els.outW13start, els.outW13end, els.outTwenty, els.outEdd].forEach(showPlaceholder);
    els.outWindowMeta.textContent = '';
    els.outTwentyMeta.textContent = '';
    els.outWindowMeta.className = 'result-meta';
    els.outTwentyMeta.className = 'result-meta';
    els.copy.disabled = true;
    els.calendar.textContent = '';
    els.calendar.appendChild(el('p', 'cal-empty', 'Enter an EDD to show the calendar.'));
  }

  function render(r) {
    current = r;
    var t = today();
    renderedDay = t;

    showDate(els.outW13start, r.w13start);
    showDate(els.outW13end, r.w13end);
    showDate(els.outTwenty, r.w20);
    showDate(els.outEdd, r.edd);

    var winPast = diffDays(t, r.w13end) < 0;
    var winNow = !winPast && diffDays(t, r.w13start) <= 0;
    els.outWindowMeta.textContent = winPast
      ? 'Window has passed (ended ' + relative(r.w13end, t) + ')'
      : winNow ? 'Window is open now – closes ' + relative(r.w13end, t)
        : 'Opens ' + relative(r.w13start, t);
    els.outWindowMeta.className = 'result-meta' + (winPast ? ' is-past' : '');

    var twentyPast = diffDays(t, r.w20) < 0;
    els.outTwentyMeta.textContent = twentyPast
      ? 'Date has passed (' + relative(r.w20, t) + ')'
      : relative(r.w20, t).replace(/^./, function (c) { return c.toUpperCase(); });
    els.outTwentyMeta.className = 'result-meta' + (twentyPast ? ' is-past' : '');

    els.copy.disabled = false;
    renderCalendar(r, t);
  }

  function renderCalendar(r, t) {
    var cal = els.calendar;
    cal.textContent = '';

    var start = makeDate(r.w13start.getFullYear(), r.w13start.getMonth(), 1);
    var end = makeDate(r.w20.getFullYear(), r.w20.getMonth(), 1);

    for (var m = start; m <= end; m = makeDate(m.getFullYear(), m.getMonth() + 1, 1)) {
      var month = document.createElement('section');
      month.className = 'month';

      var h = document.createElement('h3');
      h.textContent = MONTHS[m.getMonth()] + ' ' + m.getFullYear();
      month.appendChild(h);

      var grid = document.createElement('div');
      grid.className = 'days';

      DOW_HEAD.forEach(function (d) {
        var el = document.createElement('div');
        el.className = 'dow-head';
        el.textContent = d;
        grid.appendChild(el);
      });

      var lead = (m.getDay() + 6) % 7; // Monday-first
      for (var i = 0; i < lead; i++) grid.appendChild(document.createElement('div'));

      var daysInMonth = makeDate(m.getFullYear(), m.getMonth() + 1, 0).getDate();
      for (var d = 1; d <= daysInMonth; d++) {
        var date = makeDate(m.getFullYear(), m.getMonth(), d);
        var cell = document.createElement('div');
        var col = ((lead + d - 1) % 7) + 1;
        var cls = ['day', 'col-' + col];
        var label = dow(date) + ' ' + fmt(date);

        if (diffDays(r.w13start, date) >= 0 && diffDays(date, r.w13end) >= 0) {
          cls.push('in-window');
          if (sameDay(date, r.w13start)) cls.push('win-start');
          if (sameDay(date, r.w13end)) cls.push('win-end');
          var gd = 13 * 7 + diffDays(r.w13start, date);
          label += ' – 13 weeks ' + (gd - 91) + ' days';
        }
        if (sameDay(date, r.w20)) {
          cls.push('is-twenty');
          label += ' – 20 weeks 0 days';
        }
        if (sameDay(date, t)) {
          cls.push('is-today');
          label += ' (today)';
        }

        cell.className = cls.join(' ');
        cell.title = label;
        cell.appendChild(el('span', 'num', String(d)));

        var tag = sameDay(date, r.w13start) ? '13w0d'
          : sameDay(date, r.w13end) ? '13w6d'
            : sameDay(date, r.w20) ? '20w0d' : null;
        if (tag) cell.appendChild(el('span', 'cell-tag', tag));

        grid.appendChild(cell);
      }

      month.appendChild(grid);
      cal.appendChild(month);
    }
  }

  function update() {
    var raw = els.text.value.trim();
    els.text.classList.remove('is-invalid');

    if (!raw) {
      setMessage('');
      renderEmpty();
      return;
    }

    // Only judge the entry once it looks complete.
    var complete = /^\d{1,2}[\/\-. ]\d{1,2}[\/\-. ]\d{4}$/.test(raw);

    var edd = parseDMY(raw);
    if (!edd) {
      if (complete || raw.length >= 10) {
        els.text.classList.add('is-invalid');
        setMessage('Not a valid date. Use DD/MM/YYYY.', 'error');
      } else {
        setMessage('');
      }
      renderEmpty();
      return;
    }

    els.picker.value = fmtIso(edd);

    var ahead = diffDays(today(), edd);
    if (ahead < 0) {
      setMessage('This EDD is in the past. Check the date.', 'warn');
    } else if (ahead > 294) {
      setMessage('This EDD is more than 42 weeks away. Check the date.', 'warn');
    } else {
      setMessage('');
    }

    render(calculate(edd));
  }

  /* Insert slashes while typing digits: 30062027 -> 30/06/2027 */
  function autoFormat(e) {
    var v = els.text.value.replace(/\/{2,}/g, '/');
    if (v !== els.text.value) els.text.value = v;
    if (/^\d{8}$/.test(v)) {
      els.text.value = v.slice(0, 2) + '/' + v.slice(2, 4) + '/' + v.slice(4);
      return;
    }
    if (e.inputType && e.inputType.indexOf('insert') === 0 && e.inputType !== 'insertFromPaste') {
      if (/^\d{2}$/.test(v) || /^\d{1,2}\/\d{2}$/.test(v)) {
        els.text.value = v + '/';
      }
    }
  }

  function clearAll() {
    els.text.value = '';
    els.picker.value = '';
    els.text.classList.remove('is-invalid');
    setMessage('');
    renderEmpty();
    els.text.focus();
  }

  function copyResults() {
    if (!current) return;
    var r = current;
    var text =
      'EDD (40w0d):  ' + dow(r.edd) + ' ' + fmt(r.edd) + '\n' +
      '13w0d (first day of window):  ' + dow(r.w13start) + ' ' + fmt(r.w13start) + '\n' +
      '13w6d (last day of window):  ' + dow(r.w13end) + ' ' + fmt(r.w13end) + '\n' +
      '20w0d:  ' + dow(r.w20) + ' ' + fmt(r.w20);

    var flash = function (msg) {
      els.copy.textContent = msg;
      clearTimeout(flash.timer);
      flash.timer = setTimeout(function () { els.copy.textContent = 'Copy'; }, 1800);
    };
    var fallback = function () {
      flash(fallbackCopy(text) ? 'Copied' : 'Copy failed');
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { flash('Copied'); }, fallback);
    } else {
      fallback();
    }
  }

  /* Returns true only if the browser reports the copy succeeded. */
  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.className = 'offscreen';
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }

  els.text.addEventListener('input', function (e) {
    autoFormat(e);
    update();
  });

  els.picker.addEventListener('change', function () {
    if (!els.picker.value) return;
    var p = els.picker.value.split('-');
    els.text.value = p[2] + '/' + p[1] + '/' + p[0];
    update();
    els.text.focus();
  });

  els.pickerBtn.addEventListener('click', function () {
    try {
      if (typeof els.picker.showPicker === 'function') {
        els.picker.showPicker();
        return;
      }
    } catch (err) { /* fall through */ }
    // Older browsers: briefly let the hidden date input take the click, then disable it again.
    els.picker.classList.add('is-active');
    els.picker.focus();
    els.picker.click();
  });

  els.picker.addEventListener('blur', function () {
    els.picker.classList.remove('is-active');
  });

  // Keep "today" and the "in X days" notes correct if the page is left open past midnight.
  function refreshIfDayChanged() {
    if (current && renderedDay && !sameDay(renderedDay, today())) update();
  }
  document.addEventListener('visibilitychange', refreshIfDayChanged);
  window.addEventListener('focus', refreshIfDayChanged);
  setInterval(refreshIfDayChanged, 60000);

  els.clear.addEventListener('click', clearAll);
  els.copy.addEventListener('click', copyResults);

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') clearAll();
  });

  renderEmpty();
})();
