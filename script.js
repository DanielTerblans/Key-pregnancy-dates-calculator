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
