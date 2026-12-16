/* Scan Compatibility Checker
 * Data transcribed from the client's booking table and referral keyword sheet.
 *
 * Rules:
 *  1. Both directions are checked (first -> second and second -> first).
 *  2. If either direction lists the pair under "Can't do", the result is CAN'T DO.
 *  3. Otherwise, if either direction lists it under "Can do", the result is CAN DO
 *     with that row's "Notes in MIS" (the first scan's row is preferred).
 *  4. If the pair isn't in the table at all: CHECK WITH SONOGRAPHER.
 * Nothing is stored or sent anywhere.
 */
(function () {
  'use strict';

  var NC = 'Non-contig';
  var CDS = 'Contig with different set up';

  /* Prep instructions from the client's prep sheet. Scans without one show "No prep listed". */
  var PREP_FASTING = { title: 'Fasting', text: 'No food/drink for 6 hrs before. Water OK.' };
  var PREP_600 = { title: 'Full bladder', text: 'Drink 600ml water. Empty bladder 2 hrs prior, drink over next hour. Hold for 1 hr.' };
  var PREP_800 = { title: 'Full bladder', text: 'Drink 800ml water. Empty bladder 2 hrs prior, drink over next hour. Hold for 1 hr.' };

  /* ---------- Scan list (dropdown options) ----------
   * rule:      which row/column name in the booking table this scan uses (defaults to id)
   * alt:       other names staff might type
   * kw:        referral keywords from the keyword sheet
   * urgent:    whole scan type flagged in red on the keyword sheet
   * urgentKw:  individual keywords flagged in red on the keyword sheet
   */
  var SCANS = [
    { id: 'abdo', name: 'Abdomen', alt: ['Abdo'],
      kw: ['Liver', 'Spleen', 'Gallbladder', "Elevated LFT's", 'Fibroscan', 'Gall stones',
        'Appendicitis', 'Pancreas', 'RUQ', 'LUQ'],
      urgentKw: ['Appendicitis'], prep: PREP_FASTING },
    { id: 'kub', name: 'KUB (urinary tract)', alt: ['Urinary tract'],
      kw: ['Kidney', 'Bladder', 'Renal', 'Prostate', 'Kidney stones'], prep: PREP_800 },
    { id: 'abdowall', name: 'Abdo wall / chest', alt: ['Abdominal wall', 'Chest wall', 'Chest/abdominal wall'],
      kw: ['Umbilical hernia', 'Caesarean scar', 'Pectoral muscle tear', 'Abdominal separation',
        'Lump', 'Axilla', 'Divarication recti', 'Diastasis recti'] },
    { id: 'groin', name: 'Groin',
      kw: ['Inguinal hernia', 'Femoral hernia'] },
    { id: 'pelvis', name: 'Pelvis',
      kw: ['Ovarian cyst', 'Ectopic pregnancy', 'Transvaginal', 'Menorrhagia (heavy period)',
        'Dysmenorrhoea (painful period)', 'Fibroids', 'Mirena placement',
        'RPOC (retained product of conception)', 'TV', 'TVUSS'],
      urgentKw: ['Ectopic pregnancy'], prep: PREP_600 },
    { id: 'complex', name: 'Complex pelvis', alt: ['Complex pelvic scan'],
      kw: ['Endometriosis', 'Adenomyosis', 'Pelvic congestion syndrome', 'Pelvic inflammatory disease',
        'Endometrioma', 'DIE', 'Deep pelvic scan'] },
    { id: 'pelvicfloor', name: 'Pelvic floor',
      kw: ['Prolapse', 'Cystocele', 'Rectocele', 'Urinary incontinence'] },
    { id: 'dop-art', rule: 'dopplers', name: 'Doppler – arterial (leg/arm)', alt: ['Leg/Arm Dopplers'],
      kw: ['Peripheral arteries', 'Arterial insufficiency', 'PAD', 'Duplex'] },
    { id: 'dop-dvt', rule: 'dopplers', name: 'Doppler – DVT (leg/arm)', alt: ['Leg/Arm Dopplers'],
      kw: ['Deep vein thrombosis', 'Blood clot', 'VTE', 'SVT', 'R/O DVT'],
      urgent: true },
    { id: 'dop-cvi', rule: 'dopplers', name: 'Doppler – CVI (leg/arm)', alt: ['Leg/Arm Dopplers'],
      kw: ['Chronic venous insufficiency', 'Venous insufficiency', 'Varicose veins', "VV's",
        'Incompetence study', 'Venous reflux'] },
    { id: 'neck', name: 'Neck',
      kw: ['Thyroid', 'Lymph nodes', 'Cervical nodules', 'Parotid', 'Mastoid'] },
    { id: 'hip', name: 'Hip', kw: ['Trochanteric'] },
    { id: 'msk', name: 'MSK', alt: ['Musculoskeletal', 'Any MSK'] },
    { id: 'scrotal', name: 'Scrotal' },
    { id: 'breast', name: 'Breast' },
    { id: 'renalart', name: 'Renal arteries', prep: PREP_FASTING },
    { id: 'aorta', name: 'Aorta' },
    { id: 'obstetric', name: 'Obstetric', alt: ['OBS', 'Pregnancy'], prep: PREP_600 }
  ];

  /* Names as written in the client's booking table, by rule key. */
  var TABLE_NAMES = {
    abdo: 'Abdo', kub: 'KUB', abdowall: 'Abdo wall', groin: 'Groin', pelvis: 'Pelvis',
    complex: 'Complex pelvis', pelvicfloor: 'Pelvic floor', dopplers: 'Leg/Arm Dopplers',
    neck: 'Neck', hip: 'Hip', msk: 'Any MSK', scrotal: 'Scrotal', breast: 'Breast',
    renalart: 'Renal arteries', aorta: 'Aorta', obstetric: 'Obstetric'
  };

  /* ---------- Booking table (first scan's row) ---------- */
  var RULES = {
    kub: {
      can: { msk: NC, groin: CDS, scrotal: NC, neck: NC, abdowall: CDS, dopplers: NC },
      cant: ['abdo', 'pelvis', 'pelvicfloor', 'complex', 'renalart', 'aorta']
    },
    pelvis: {
      can: { msk: NC, neck: NC, abdowall: NC, abdo: CDS, dopplers: NC },
      cant: ['kub', 'complex', 'renalart', 'aorta', 'pelvicfloor', 'hip', 'groin']
    },
    breast: {
      can: { msk: NC, abdo: NC },
      cant: ['abdowall', 'neck']
    },
    abdo: {
      can: { msk: NC, scrotal: NC, groin: NC, dopplers: NC, pelvis: CDS, neck: NC },
      cant: ['complex', 'renalart', 'aorta', 'kub', 'pelvicfloor', 'abdowall']
    },
    complex: {
      can: { msk: NC, neck: NC },
      cant: ['pelvicfloor', 'pelvis', 'abdo', 'kub', 'obstetric', 'abdowall', 'groin']
    }
  };

  var BY_ID = {};
  SCANS.forEach(function (s) { BY_ID[s.id] = s; });

  function ruleKey(scan) { return scan.rule || scan.id; }

  /* Look up one direction: row x, column y. */
  function entry(x, y) {
    var row = RULES[x];
    if (!row) return null;
    if (row.cant.indexOf(y) !== -1) return { type: 'cant', row: x, target: y };
    if (row.can[y]) return { type: 'can', note: row.can[y], row: x, target: y };
    return null;
  }

  /* Returns { status: 'same' | 'cant' | 'can' | 'check', note?, sources: [] } */
  function lookup(a, b) {
    if (!a || !b) return null;
    if (a.id === b.id) return { status: 'same', sources: [] };

    var ka = ruleKey(a), kb = ruleKey(b);
    var fwd = entry(ka, kb);
    var rev = ka === kb ? null : entry(kb, ka);

    var cant = [fwd, rev].filter(function (e) { return e && e.type === 'cant'; });
    if (cant.length) return { status: 'cant', sources: cant };

    if (fwd) return { status: 'can', note: fwd.note, sources: [fwd] };
    if (rev) return { status: 'can', note: rev.note, sources: [rev] };
    return { status: 'check', sources: [] };
  }

  function isUrgent(scan, kw) {
    if (!scan) return false;
    if (scan.urgent) return true;
    return !!(kw && scan.urgentKw && scan.urgentKw.indexOf(kw) !== -1);
  }

  /* ---------- Search ---------- */

  function norm(s) {
    return String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }

  /* Returns [{ scan, kw|null, score }] best first. */
  function search(query) {
    var q = norm(query);
    var out = [];
    SCANS.forEach(function (s) {
      if (!q) { out.push({ scan: s, kw: null, score: 0 }); return; }
      var names = [s.name].concat(s.alt || []).map(norm);
      var best = -1;
      names.forEach(function (n) {
        if (n === q) best = Math.max(best, 100);
        else if (n.indexOf(q) === 0) best = Math.max(best, 80);
        else if (n.indexOf(' ' + q) !== -1) best = Math.max(best, 60);
        else if (n.indexOf(q) !== -1) best = Math.max(best, 40);
      });
      if (best >= 0) { out.push({ scan: s, kw: null, score: best }); return; }

      var kws = s.kw || [];
      var hit = null, hitScore = -1;
      kws.forEach(function (k) {
        var n = norm(k), sc = -1;
        if (n === q) sc = 35;
        else if (n.indexOf(q) === 0) sc = 30;
        else if (n.indexOf(' ' + q) !== -1) sc = 25;
        else if (q.length >= 3 && n.indexOf(q) !== -1) sc = 20;
        if (sc > hitScore) { hitScore = sc; hit = k; }
      });
      if (hit) out.push({ scan: s, kw: hit, score: hitScore });
    });
    out.sort(function (x, y) {
      return y.score - x.score || x.scan.name.localeCompare(y.scan.name);
    });
    return out;
  }

  var api = { SCANS: SCANS, RULES: RULES, BY_ID: BY_ID, lookup: lookup, search: search, isUrgent: isUrgent };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
    return;
  }

  /* ---------- UI ---------- */

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  /* Accessible searchable dropdown (combobox + listbox). */
  function makeCombo(prefix, onChange) {
    var input = document.getElementById(prefix + '-input');
    var list = document.getElementById(prefix + '-list');
    var toggle = document.getElementById(prefix + '-toggle');
    var state = { selected: null, results: [], active: -1, open: false };

    function optionId(i) { return prefix + '-opt-' + i; }

    function renderList() {
      list.textContent = '';
      if (!state.results.length) {
        list.appendChild(el('li', 'combo-empty', 'No matching scan or keyword'));
        return;
      }
      state.results.forEach(function (r, i) {
        var li = el('li', 'combo-option' + (i === state.active ? ' is-active' : ''));
        li.id = optionId(i);
        li.setAttribute('role', 'option');
        li.setAttribute('aria-selected', i === state.active ? 'true' : 'false');

        var top = el('span', 'opt-name', r.scan.name);
        if (isUrgent(r.scan, r.kw)) top.appendChild(el('span', 'tag-urgent', 'Urgent'));
        li.appendChild(top);

        var sub = r.kw
          ? 'Keyword: ' + r.kw
          : (r.scan.kw ? r.scan.kw.slice(0, 4).join(', ') + (r.scan.kw.length > 4 ? '…' : '') : '');
        if (sub) li.appendChild(el('span', 'opt-sub', sub));

        li.addEventListener('mousedown', function (e) {
          e.preventDefault(); // keep focus in the input
          choose(i);
        });
        li.addEventListener('mousemove', function () {
          if (state.active !== i) setActive(i);
        });
        list.appendChild(li);
      });
    }

    function setActive(i) {
      state.active = i;
      var items = list.querySelectorAll('.combo-option');
      for (var j = 0; j < items.length; j++) {
        var on = j === i;
        items[j].classList.toggle('is-active', on);
        items[j].setAttribute('aria-selected', on ? 'true' : 'false');
      }
      if (i >= 0 && items[i]) {
        input.setAttribute('aria-activedescendant', optionId(i));
        items[i].scrollIntoView({ block: 'nearest' });
      } else {
        input.removeAttribute('aria-activedescendant');
      }
    }

    function open(query) {
      state.results = search(query);
      state.active = state.results.length ? 0 : -1;
      renderList();
      list.hidden = false;
      state.open = true;
      input.setAttribute('aria-expanded', 'true');
      setActive(state.active);
    }

    function close() {
      list.hidden = true;
      state.open = false;
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
    }

    function choose(i) {
      var r = state.results[i];
      if (!r) return;
      setSelection({ scan: r.scan, kw: r.kw });
      close();
    }

    function setSelection(sel) {
      state.selected = sel;
      input.value = sel ? sel.scan.name : '';
      onChange();
    }

    input.addEventListener('focus', function () {
      input.select();
      open('');
    });
    input.addEventListener('click', function () {
      if (!state.open) {
        input.select();
        open('');
      }
    });
    input.addEventListener('input', function () {
      open(input.value);
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (!state.open) { open(''); return; }
        setActive(Math.min(state.active + 1, state.results.length - 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (state.open) setActive(Math.max(state.active - 1, 0));
      } else if (e.key === 'Enter') {
        if (state.open && state.active >= 0) {
          e.preventDefault();
          choose(state.active);
        }
      } else if (e.key === 'Escape') {
        if (state.open) {
          e.preventDefault();
          e.stopPropagation();
          close();
          input.value = state.selected ? state.selected.scan.name : '';
        }
      } else if (e.key === 'Tab') {
        if (state.open && input.value.trim() && state.active >= 0 &&
            (!state.selected || input.value !== state.selected.scan.name)) {
          choose(state.active);
        }
      }
    });
    input.addEventListener('blur', function () {
      close();
      var v = input.value.trim();
      if (!v) {
        if (state.selected) setSelection(null);
      } else if (!state.selected || v !== state.selected.scan.name) {
        input.value = state.selected ? state.selected.scan.name : '';
      }
    });
    toggle.addEventListener('mousedown', function (e) {
      e.preventDefault();
      if (state.open) { close(); return; }
      input.focus();
      if (!state.open) open('');
    });

    return {
      get: function () { return state.selected; },
      set: function (sel) { setSelection(sel); },
      clear: function () { state.selected = null; input.value = ''; close(); },
      focus: function () { input.focus(); },
      isOpen: function () { return state.open; }
    };
  }

  var resultEl = document.getElementById('verdict');
  var comboA = makeCombo('scan-a', update);
  var comboB = makeCombo('scan-b', update);

  function tableName(key) { return TABLE_NAMES[key] || key; }

  function sourceText(src) {
    var col = src.type === 'can' ? 'Can do' : "Can't do";
    return tableName(src.row) + ' row: ' + tableName(src.target) + ' is listed under ' + col + '.';
  }

  var prepEl = document.getElementById('prep');

  /* One prep card per selected scan (one card if both are the same scan). */
  function renderPrep(a, b) {
    prepEl.textContent = '';
    var picks = [a, b].filter(Boolean);
    if (picks.length === 2 && picks[0].scan.id === picks[1].scan.id) picks.pop();

    if (!picks.length) {
      prepEl.appendChild(el('p', 'v-hint', 'Prep for each scan will show here.'));
      return;
    }
    picks.forEach(function (sel) {
      var card = el('div', 'prep-card' + (sel.scan.prep ? '' : ' is-none'));
      card.appendChild(el('span', 'prep-scan', sel.scan.name));
      if (sel.scan.prep) {
        card.appendChild(el('span', 'prep-title', sel.scan.prep.title));
        card.appendChild(el('span', 'prep-text', sel.scan.prep.text));
      } else {
        card.appendChild(el('span', 'prep-text', 'No prep listed'));
      }
      prepEl.appendChild(card);
    });
  }

  function update() {
    var a = comboA.get();
    var b = comboB.get();
    resultEl.textContent = '';
    renderPrep(a, b);

    if (!a || !b) {
      resultEl.className = 'verdict v-empty';
      resultEl.appendChild(el('p', 'v-hint',
        !a && !b ? 'Choose the first and second scan to check if they can be booked together.'
          : !a ? 'Choose the first scan.' : 'Choose the second scan.'));
      renderFlags(a, b);
      return;
    }

    var res = lookup(a.scan, b.scan);
    var labels = {
      can: 'Can do',
      cant: "Can't do",
      check: 'Check with sonographer',
      same: 'Same scan selected'
    };
    resultEl.className = 'verdict v-' + res.status;

    var head = el('div', 'v-head');
    head.appendChild(el('span', 'v-status', labels[res.status]));
    head.appendChild(el('span', 'v-pair', a.scan.name + '  →  ' + b.scan.name));
    resultEl.appendChild(head);

    if (res.status === 'can') {
      var note = el('div', 'v-note');
      note.appendChild(el('span', 'v-note-label', 'Notes in MIS'));
      note.appendChild(el('span', 'v-note-value', res.note));
      resultEl.appendChild(note);
    }

    var detail = el('p', 'v-source');
    if (res.status === 'check') {
      detail.textContent = 'This combination is not in the booking table.';
    } else if (res.status === 'same') {
      detail.textContent = 'Both dropdowns have the same scan.';
    } else {
      detail.textContent = res.sources.map(sourceText).join(' ');
    }
    resultEl.appendChild(detail);

    renderFlags(a, b);
  }

  function renderFlags(a, b) {
    [a, b].forEach(function (sel) {
      if (!sel || !isUrgent(sel.scan, sel.kw)) return;
      var what = sel.scan.urgent ? sel.scan.name : sel.kw + ' (' + sel.scan.name + ')';
      var p = el('p', 'v-urgent');
      p.appendChild(el('span', 'tag-urgent', 'Urgent'));
      p.appendChild(document.createTextNode(' ' + what + ' is flagged as urgent on the referral sheet.'));
      resultEl.appendChild(p);
    });
  }

  document.getElementById('swap-btn').addEventListener('click', function () {
    var a = comboA.get(), b = comboB.get();
    comboA.set(b);
    comboB.set(a);
  });

  function clearAll() {
    comboA.clear();
    comboB.clear();
    update();
    comboA.focus();
  }
  document.getElementById('clear-btn').addEventListener('click', clearAll);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !comboA.isOpen() && !comboB.isOpen()) clearAll();
  });

  /* Reference copy of the booking table, built from the same data. */
  (function renderTable() {
    var body = document.getElementById('rules-body');
    Object.keys(RULES).forEach(function (key) {
      var row = RULES[key];
      var tr = el('tr');
      tr.appendChild(el('th', null, tableName(key)));
      var can = el('td');
      Object.keys(row.can).forEach(function (k) {
        var line = el('div', 'ref-can');
        line.appendChild(el('span', null, tableName(k)));
        line.appendChild(el('span', 'ref-note', row.can[k]));
        can.appendChild(line);
      });
      tr.appendChild(can);
      tr.appendChild(el('td', 'ref-cant', row.cant.map(tableName).join(', ')));
      body.appendChild(tr);
    });
  })();

  update();
})();
