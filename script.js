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
      id: 'nipt', title: 'NIPT', band: 'nipt', overlay: true,
      window: [ga(10, 0), ga(14, 6)],
      rows: [
        { ga: '10w0d', word: 'First day', off: ga(10, 0) },
        { ga: '14w6d', word: 'Last day', off: ga(14, 6) }
      ]
    },
    {
      id: 'bloods', title: 'First trimester bloodwork', band: 'bloods',
      window: [ga(12, 0), ga(12, 6)],
      rows: [
        { ga: '12w0d', word: 'First day', off: ga(12, 0) },
        { ga: '12w6d', word: 'Last day', off: ga(12, 6) }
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

  /* Days of gestation on date t (EDD = 280 days). */
  function gestationDays(edd, t) { return 280 - diffDays(t, edd); }

  var api = { parseDMY: parseDMY, calculate: calculate, fmt: fmt, dow: dow, SCANS: SCANS,
    gestationDays: gestationDays, addDays: addDays };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
    return;
  }

  /* ---------- UI ---------- */

  var els = {
    clear: document.getElementById('clear-btn'),
    copy: document.getElementById('copy-btn'),
    msg: document.getElementById('date-msg'),
    gaNow: document.getElementById('ga-now'),
    gaNowValue: document.getElementById('ga-now-value'),
    gaNowSub: document.getElementById('ga-now-sub'),
    results: document.getElementById('result-list'),
    calendar: document.getElementById('calendar'),
    focusClear: document.getElementById('focus-clear'),
    dayDetail: document.getElementById('day-detail'),
    calSide: document.getElementById('cal-side')
  };

  /* The two date fields. Whichever one staff type in is the "source";
   * the other is filled in from it (EDD = LMP + 280 days). */
  function field(key, name) {
    return {
      key: key,
      name: name,
      text: document.getElementById(key + '-text'),
      picker: document.getElementById(key + '-picker'),
      btn: document.getElementById(key + '-picker-btn'),
      note: document.getElementById(key + '-note')
    };
  }
  var fields = { edd: field('edd', 'EDD'), lmp: field('lmp', 'LMP') };
  var source = null;

  var current = null;
  var renderedDay = null;
  var focusId = null;      // scan id highlighted on the calendar (or null)
  var selectedDay = null;  // Date clicked on the calendar (or null)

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
      var label = el('button', 'result-label focus-btn');
      label.type = 'button';
      label.setAttribute('data-focus', s.id);
      label.setAttribute('aria-pressed', focusId === s.id ? 'true' : 'false');
      label.title = 'Highlight on calendar';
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
    if (off === 280) return 'lmp';
    if (off === 0) return 'edd';
    for (var i = 0; i < SCANS.length; i++) {
      var s = SCANS[i];
      if (s.overlay) continue;
      if (s.window && off <= s.window[0] && off >= s.window[1]) {
        var ideal = s.ideal && off <= s.ideal[0] && off >= s.ideal[1];
        return s.band + (ideal ? '-ideal' : '');
      }
      // Open-ended windows: full block for the first week only (see START_WEEK).
      if (s.openFrom != null && off <= s.openFrom && off > s.openFrom - START_WEEK && off > 0) return s.band;
    }
    return null;
  }

  /* Open-ended windows (NIPT, growth) are drawn in full for their first week,
   * then as a thin line through to the EDD so the calendar doesn't fill up. */
  var START_WEEK = 7;
  var NIPT_FROM = ga(10, 0);
  var NIPT_TO = ga(14, 6);
  var GROWTH_FROM = ga(23, 0);
  function inNipt(off) { return off <= NIPT_FROM && off >= NIPT_TO; }
  function niptStartWeek(off) { return off <= NIPT_FROM && off > NIPT_FROM - START_WEEK; }
  function growthLater(off) { return off <= GROWTH_FROM - START_WEEK && off > 0; }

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

  /* Which scan windows a day (offset = days before EDD) falls in. */
  function scansOn(off) {
    var out = [];
    SCANS.forEach(function (sc) {
      if (sc.window && off <= sc.window[0] && off >= sc.window[1]) {
        out.push({ scan: sc, ideal: !!(sc.ideal && off <= sc.ideal[0] && off >= sc.ideal[1]) });
      } else if (sc.openFrom != null && off <= sc.openFrom && off > 0) {
        out.push({ scan: sc, ideal: false });
      }
    });
    return out;
  }

  function gaText(days) { return Math.floor(days / 7) + 'w' + (days % 7) + 'd'; }

  function renderEmpty() {
    current = null;
    selectedDay = null;
    els.calSide.hidden = true;
    els.focusClear.hidden = true;
    els.gaNow.hidden = true;
    renderResults(null);
    els.copy.disabled = true;
    els.calendar.textContent = '';
    els.calendar.appendChild(el('p', 'cal-empty', 'Enter an EDD to show the calendar.'));
  }

  function render(r) {
    current = r;
    var t = today();
    renderedDay = t;
    renderGaNow(r, t);
    renderResults(r, t);
    els.copy.disabled = false;
    renderCalendar(r, t);
    els.calSide.hidden = false;
    renderDayDetail();
  }

  function renderCalendar(r, t) {
    var cal = els.calendar;
    cal.textContent = '';

    var lmp = addDays(r.edd, -280);
    var start = makeDate(lmp.getFullYear(), lmp.getMonth(), 1);
    var end = makeDate(r.edd.getFullYear(), r.edd.getMonth(), 1);

    // Runs of same-band days within one calendar row, used to place window names.
    var segments = [];
    var seg = null;
    var niptSegs = [];
    var niptSeg = null;

    for (var m = start; m <= end; m = makeDate(m.getFullYear(), m.getMonth() + 1, 1)) {
      var month = el('section', 'month');
      month.appendChild(el('h3', null, MONTHS[m.getMonth()] + ' ' + m.getFullYear()));

      var grid = el('div', 'days');
      var gaHead = el('div', 'dow-head ga-head', 'GA');
      gaHead.title = 'Gestational age on the Monday of each row';
      grid.appendChild(gaHead);
      DOW_HEAD.forEach(function (d) { grid.appendChild(el('div', 'dow-head', d)); });

      var lead = (m.getDay() + 6) % 7; // Monday-first
      grid.appendChild(gaCell(280 - diffDays(m, r.edd) - lead)); // GA on that row's Monday
      for (var i = 0; i < lead; i++) grid.appendChild(el('div'));

      var daysInMonth = makeDate(m.getFullYear(), m.getMonth() + 1, 0).getDate();
      var contCells = {}; // day -> cell, for the "still available" days in this month
      for (var d = 1; d <= daysInMonth; d++) {
        var date = makeDate(m.getFullYear(), m.getMonth(), d);
        var off = diffDays(date, r.edd);
        var col = ((lead + d - 1) % 7) + 1;
        if (col === 1 && d !== 1) grid.appendChild(gaCell(280 - off));
        var band = bandFor(off);
        var cls = ['day'];
        if (diffDays(date, t) > 0) cls.push('is-past');
        var title = dow(date) + ' ' + fmt(date);

        if (band) {
          cls.push('b-' + band);
          // Round the ends of each continuous block (and at row/month edges).
          if (col === 1 || d === 1 || bandFor(off + 1) !== band) cls.push('round-l');
          if (col === 7 || d === daysInMonth || bandFor(off - 1) !== band) cls.push('round-r');
        }

        // NIPT sits behind other windows: only drawn on days no other window covers.
        // Its outline is left open where it meets another window, so it reads as
        // continuing underneath rather than drawing a line over it.
        var nipt = inNipt(off);
        // NIPT's first week gets a light cyan fill (with its label); later days
        // get fainter shading. All NIPT-available days in a month, including any
        // other windows on those days, share one pink outline (see outlineRegion).
        var niptShown = niptStartWeek(off) && !band;
        if (niptShown) cls.push('ov-nipt');
        if (nipt && !band && !niptShown) cls.push('line-nipt');
        if (growthLater(off)) cls.push('line-growth', 'cont');
        if (nipt && band) cls.push('cont-band');

        var tag = tagFor(off);
        if (tag) title += ' – ' + tag.ga + ' (' + tag.title + ')';
        if (off === 280) title += ' – LMP (0w0d)';
        if (off === 0) title += ' – EDD (40w0d)';
        if (nipt && !tag) title += ' – NIPT available';
        if (growthLater(off)) title += ' – growth scan available';
        if (sameDay(date, t)) {
          cls.push('is-today');
          title += ' – today';
        }

        var cell = el('div', cls.join(' '));
        cell.title = title;
        cell.setAttribute('data-date', fmtIso(date));
        var on = scansOn(off).map(function (x) { return x.scan.id; });
        if (on.length) cell.setAttribute('data-scans', on.join(' '));
        cell.appendChild(el('span', 'num', String(d)));
        grid.appendChild(cell);
        if (nipt) contCells[d] = { cell: cell, col: col };

        if (band) {
          if (!seg || seg.band !== band || col === 1 || d === 1) {
            seg = { band: band, cells: [] };
            segments.push(seg);
          }
          seg.cells.push(cell);
        } else {
          seg = null;
        }

        if (niptShown) {
          if (!niptSeg || col === 1 || d === 1) {
            niptSeg = { band: 'nipt', cells: [] };
            niptSegs.push(niptSeg);
          }
          niptSeg.cells.push(cell);
        } else {
          niptSeg = null;
        }
      }

      outlineRegion(contCells);
      month.appendChild(grid);
      cal.appendChild(month);
    }

    labelSegments(segments);
    labelSegments(niptSegs);
    applyFocus(false);
  }

  /* GA cell at the start of each calendar row (blank outside the pregnancy). */
  function gaCell(days) {
    var c = el('div', 'ga-cell', days >= 0 && days <= 294 ? gaText(days) : '');
    return c;
  }

  /* ---------- Focus a scan window ---------- */

  function setFocus(id) {
    focusId = focusId === id ? null : id;
    applyFocus(true);
  }

  function applyFocus(scroll) {
    var cal = els.calendar;
    var cells = cal.querySelectorAll('.day');
    var first = null;
    for (var i = 0; i < cells.length; i++) {
      var ids = (cells[i].getAttribute('data-scans') || '').split(' ');
      var hit = focusId && ids.indexOf(focusId) !== -1;
      cells[i].classList.toggle('is-focus', !!hit);
      if (hit && !first) first = cells[i];
    }
    cal.classList.toggle('has-focus', !!focusId);
    els.focusClear.hidden = !focusId;
    var btns = document.querySelectorAll('[data-focus]');
    for (var j = 0; j < btns.length; j++) {
      btns[j].setAttribute('aria-pressed', btns[j].getAttribute('data-focus') === focusId ? 'true' : 'false');
    }
    if (scroll && first) {
      var month = first.closest('.month');
      if (month) month.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }

  /* ---------- Day details ---------- */

  /* The scan whose colour shows on a day: its window band, otherwise
   * growth (after its first week), otherwise NIPT. */
  var BAND_TO_SCAN = { 'morph-ideal': 'morph', lmp: null, edd: null };
  function primaryScanFor(off) {
    var band = bandFor(off);
    if (band) return band in BAND_TO_SCAN ? BAND_TO_SCAN[band] : band;
    if (growthLater(off)) return 'growth';
    if (inNipt(off)) return 'nipt';
    return null;
  }

  /* Clicking a day selects it and highlights the whole window of its scan.
   * Clicking the same day again clears both. */
  function selectDay(date) {
    selectedDay = selectedDay && sameDay(selectedDay, date) ? null : date;
    if (!selectedDay) {
      focusId = null;
      applyFocus(false);
      renderDayDetail();
      return;
    }
    focusId = primaryScanFor(diffDays(selectedDay, current.edd));
    renderDayDetail();
    applyFocus(false);
  }

  function renderDayDetail() {
    var r = current, date = selectedDay;
    var box = els.dayDetail;
    box.textContent = '';
    box.classList.toggle('is-empty', !date);
    if (!r) return;
    if (!date) {
      box.appendChild(el('p', 'dd-hint-title', 'Day details'));
      box.appendChild(el('p', 'dd-hint', 'Click a day on the calendar to see its gestation and which scans can be booked. Its scan window will be highlighted.'));
      return;
    }
    var t = today();
    var off = diffDays(date, r.edd);
    var days = 280 - off;

    var head = el('div', 'dd-head');
    var title = el('div', 'dd-title');
    title.appendChild(el('strong', null, dow(date) + ' ' + fmt(date)));
    if (days >= 0 && days <= 294) title.appendChild(el('span', 'dd-ga', gaText(days)));
    var n = diffDays(t, date);
    title.appendChild(el('span', 'dd-rel', n === 0 ? 'today' : relative(date, t)));
    head.appendChild(title);
    var close = el('button', 'dd-close', '×');
    close.type = 'button';
    close.setAttribute('aria-label', 'Close day details');
    close.addEventListener('click', function () { selectDay(selectedDay); });
    head.appendChild(close);
    box.appendChild(head);

    if (off === 280) box.appendChild(el('p', 'dd-marker', 'LMP (0w0d)'));
    if (off === 0) box.appendChild(el('p', 'dd-marker', 'EDD (40w0d)'));

    // Highlighted scan first, then any others on the same day.
    var on = scansOn(off);
    on.sort(function (x, y) { return (y.scan.id === focusId) - (x.scan.id === focusId); });

    function item(x, highlighted) {
      var sc = x.scan;
      var range = sc.window
        ? sc.rows[0].ga + ' – ' + sc.rows[sc.rows.length - 1].ga
        : 'from ' + sc.rows[0].ga;
      var btn = el('button', 'dd-btn band-' + sc.band + (highlighted ? ' is-main' : ''));
      btn.type = 'button';
      btn.setAttribute('data-focus', sc.id);
      btn.setAttribute('aria-pressed', highlighted ? 'true' : 'false');
      btn.title = highlighted ? 'Highlighted on the calendar' : 'Highlight this window instead';
      btn.appendChild(el('span', 'key', null));
      var txt = el('span', 'dd-text');
      txt.appendChild(el('span', 'dd-name', sc.title + (x.ideal ? ' (ideal period)' : '')));
      txt.appendChild(el('span', 'dd-range', range));
      btn.appendChild(txt);
      return btn;
    }

    if (!on.length) {
      box.appendChild(el('p', 'dd-none', 'No scan windows on this day.'));
    } else {
      box.appendChild(el('p', 'dd-label', 'Highlighted'));
      box.appendChild(item(on[0], true));
      if (on.length > 1) {
        box.appendChild(el('p', 'dd-label', 'Also on this day'));
        on.slice(1).forEach(function (x) { box.appendChild(item(x, false)); });
      }
    }
  }

  /* Draw one border around all of a month's NIPT-available days:
   * each cell only gets the edges that face a day outside that block. */
  function outlineRegion(cells) {
    Object.keys(cells).forEach(function (k) {
      var d = +k, c = cells[k];
      var cls = c.cell.classList;
      cls.add('cont');
      if (!cells[d - 7]) cls.add('e-t');
      if (!cells[d + 7]) cls.add('e-b');
      if (c.col === 1 || !cells[d - 1]) cls.add('e-l');
      if (c.col === 7 || !cells[d + 1]) cls.add('e-r');
    });
  }

  /* Calendar label text per band: [full name, short name for narrow runs]. */
  var BAND_LABELS = {
    'lmp': ['LMP', 'LMP'],
    'edd': ['EDD', 'EDD'],
    'nipt': ['NIPT', 'NIPT'],
    'dating': ['Dating scan', 'Dating'],
    'bloods': ['1st tri bloods', 'Bloods'],
    'nt': ['13-week scan', '13 wk'],
    'morph': ['Morphology', 'Morph'],
    'morph-ideal': ['Morph – ideal', 'Ideal'],
    'growth': ['Growth scan', 'Growth']
  };

  /* Put each window's name once, across the first row-run that is at least
   * 3 days long (or the longest run if none are). */
  function labelSegments(segments) {
    var chosen = {};
    segments.forEach(function (s) {
      var c = chosen[s.band];
      if (!c) { chosen[s.band] = s; return; }
      if (c.cells.length < 3 && s.cells.length > c.cells.length) chosen[s.band] = s;
    });
    Object.keys(chosen).forEach(function (band) {
      var s = chosen[band];
      var names = BAND_LABELS[band] || [band, band];
      var span = s.cells.length;
      var label = el('span', 'cell-label lbl-' + band + ' span-' + span, span >= 3 ? names[0] : names[1]);
      label.setAttribute('aria-hidden', 'true');
      s.cells[0].classList.add('has-label');
      s.cells[0].appendChild(label);
    });
  }

  function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }

  /* "Current gestation" box under the date fields. */
  function renderGaNow(r, t) {
    var days = gestationDays(r.edd, t);
    if (days < 0) {
      els.gaNow.hidden = true;
      return;
    }
    var w = Math.floor(days / 7), d = days % 7;
    els.gaNowValue.textContent = plural(w, 'week') + ' ' + plural(d, 'day');
    els.gaNowSub.textContent = w + 'w' + d + 'd today, ' + dow(t) + ' ' + fmt(t);
    els.gaNow.className = 'ga-now' + (days > 294 ? ' is-warn' : '');
    els.gaNow.hidden = false;
  }

  function otherOf(f) { return f.key === 'edd' ? fields.lmp : fields.edd; }

  function setNote(f, text) { f.note.textContent = text || ''; }

  function clearDerived(f) {
    f.text.value = '';
    f.picker.value = '';
    f.text.classList.remove('is-derived', 'is-invalid');
    setNote(f, '');
  }

  function update() {
    var f = fields[source || 'edd'];
    var other = otherOf(f);
    var raw = f.text.value.trim();
    f.text.classList.remove('is-invalid', 'is-derived');
    setNote(f, '');

    if (!raw) {
      clearDerived(other);
      setMessage('');
      renderEmpty();
      return;
    }

    var complete = /^\d{1,2}[\/\-. ]\d{1,2}[\/\-. ]\d{4}$/.test(raw);
    var date = parseDMY(raw);
    if (!date) {
      clearDerived(other);
      if (complete || raw.length >= 10) {
        f.text.classList.add('is-invalid');
        setMessage('Not a valid ' + f.name + '. Use DD/MM/YYYY.', 'error');
      } else {
        setMessage('');
      }
      renderEmpty();
      return;
    }

    var edd = f.key === 'edd' ? date : addDays(date, 280);
    var lmp = addDays(edd, -280);

    f.picker.value = fmtIso(date);
    var derived = f.key === 'edd' ? lmp : edd;
    other.text.value = fmt(derived);
    other.picker.value = fmtIso(derived);
    other.text.classList.remove('is-invalid');
    other.text.classList.add('is-derived');
    setNote(other, 'Calculated from ' + f.name);

    var ga = gestationDays(edd, today());
    if (ga < 0) {
      setMessage(f.key === 'lmp'
        ? 'This LMP is in the future. Check the date.'
        : 'This EDD is more than 40 weeks away, so the LMP would be in the future. Check the date.', 'warn');
    } else if (ga > 294) {
      setMessage('This ' + f.name + ' gives a gestation over 42 weeks. Check the date.', 'warn');
    } else {
      setMessage('');
    }

    render(calculate(edd));
  }

  /* Insert slashes while typing digits: 30062027 -> 30/06/2027 */
  function autoFormat(input, e) {
    var v = input.value.replace(/\/{2,}/g, '/');
    if (v !== input.value) input.value = v;
    if (/^\d{8}$/.test(v)) {
      input.value = v.slice(0, 2) + '/' + v.slice(2, 4) + '/' + v.slice(4);
      return;
    }
    if (e.inputType && e.inputType.indexOf('insert') === 0 && e.inputType !== 'insertFromPaste') {
      if (/^\d{2}$/.test(v) || /^\d{1,2}\/\d{2}$/.test(v)) {
        input.value = v + '/';
      }
    }
  }

  function clearAll() {
    clearDerived(fields.edd);
    clearDerived(fields.lmp);
    source = null;
    focusId = null;
    setMessage('');
    renderEmpty();
    fields.edd.text.focus();
  }

  function copyResults() {
    if (!current) return;
    var r = current;
    var t = today();
    var lines = [
      'EDD (40w0d):  ' + dow(r.edd) + ' ' + fmt(r.edd),
      'LMP (0w0d):  ' + dow(addDays(r.edd, -280)) + ' ' + fmt(addDays(r.edd, -280))
    ];
    var ga = gestationDays(r.edd, t);
    if (ga >= 0) {
      lines.push('Gestation today:  ' + Math.floor(ga / 7) + 'w' + (ga % 7) + 'd (' + dow(t) + ' ' + fmt(t) + ')');
    }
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

  Object.keys(fields).forEach(function (key) {
    var f = fields[key];

    f.text.addEventListener('input', function (e) {
      source = key;
      autoFormat(f.text, e);
      update();
    });

    f.picker.addEventListener('change', function () {
      if (!f.picker.value) return;
      var p = f.picker.value.split('-');
      source = key;
      f.text.value = p[2] + '/' + p[1] + '/' + p[0];
      update();
      f.text.focus();
    });

    f.btn.addEventListener('click', function () {
      try {
        if (typeof f.picker.showPicker === 'function') {
          f.picker.showPicker();
          return;
        }
      } catch (err) { /* fall through */ }
      // Older browsers: briefly let the hidden date input take the click, then disable it again.
      f.picker.classList.add('is-active');
      f.picker.focus();
      f.picker.click();
    });

    f.picker.addEventListener('blur', function () {
      f.picker.classList.remove('is-active');
    });
  });

  // Focus buttons (legend + booking list headings) and day clicks, via delegation.
  document.addEventListener('click', function (e) {
    var fb = e.target.closest('[data-focus]');
    if (fb) {
      if (!current) return;
      if (els.dayDetail.contains(fb)) {
        focusId = fb.getAttribute('data-focus');
        applyFocus(false);
        renderDayDetail();
      } else {
        closePopup();
        setFocus(fb.getAttribute('data-focus'));
      }
      return;
    }
    var day = e.target.closest('#calendar .day[data-date]');
    if (day && current) {
      var p = day.getAttribute('data-date').split('-');
      selectDay(makeDate(+p[0], +p[1] - 1, +p[2]));
      return;
    }
    // Click anywhere else closes the popup (and its highlight).
    if (selectedDay && !els.calSide.contains(e.target)) selectDay(selectedDay);
  });
  els.focusClear.addEventListener('click', function () {
    closePopup();
    focusId = null;
    applyFocus(false);
  });

  function closePopup() {
    selectedDay = null;
    renderDayDetail();
  }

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
