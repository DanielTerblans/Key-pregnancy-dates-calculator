/* Multiple scans guide – the client's "Multiple scans" flowchart as step-by-step questions.
 *
 *  Adjoining?  No  -> Same day
 *              Yes -> Same set up      -> Different days
 *                     Different set up -> Same day
 *  Vascular    -> is it adjoining or bilateral? -> follow that branch
 *  Bilateral   Same referral      -> Same day
 *              Different referral -> Different days
 */
(function () {
  'use strict';

  var SAME = 'same';
  var DIFF = 'diff';

  var STEPS = {
    start: {
      q: 'What kind of multiple scan booking is it?',
      options: [
        { label: 'Adjoining', sub: 'Two different body areas', next: 'adjoining' },
        { label: 'Vascular', sub: 'Doppler / vascular scans', next: 'vascular' },
        { label: 'Bilateral', sub: 'Same area, left and right', next: 'bilateral' }
      ]
    },
    vascular: {
      q: 'Is the vascular scan adjoining or bilateral?',
      options: [
        { label: 'Adjoining', next: 'adjoining' },
        { label: 'Bilateral', next: 'bilateral' }
      ]
    },
    adjoining: {
      q: 'Are the scan areas adjoining?',
      options: [
        { label: 'No', result: SAME },
        { label: 'Yes', next: 'setup' }
      ]
    },
    setup: {
      q: 'Same set up or different set up?',
      options: [
        { label: 'Same set up', result: DIFF },
        { label: 'Different set up', result: SAME }
      ]
    },
    bilateral: {
      q: 'Same referral or different referral?',
      options: [
        { label: 'Same referral', result: SAME },
        { label: 'Different referral', result: DIFF }
      ]
    }
  };

  var RESULT_TEXT = { same: 'Same day', diff: 'Different days' };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { STEPS: STEPS };
    return;
  }

  var root = document.getElementById('multi-body');
  var backBtn = document.getElementById('multi-back');
  var resetBtn = document.getElementById('multi-reset');

  // History of { step, choice } so the user can go back and see their path.
  var path = [];
  var current = 'start';
  var result = null;

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function render() {
    root.textContent = '';

    if (path.length) {
      var crumbs = el('ol', 'multi-path');
      crumbs.setAttribute('aria-label', 'Answers so far');
      path.forEach(function (p) { crumbs.appendChild(el('li', null, p.choice)); });
      root.appendChild(crumbs);
    }

    if (result) {
      var box = el('div', 'multi-result r-' + result);
      box.appendChild(el('span', 'multi-result-label', 'Book on'));
      box.appendChild(el('span', 'multi-result-value', RESULT_TEXT[result]));
      root.appendChild(box);
    } else {
      var step = STEPS[current];
      root.appendChild(el('p', 'multi-q', step.q));
      var opts = el('div', 'multi-options');
      step.options.forEach(function (o) {
        var btn = el('button', 'multi-opt');
        btn.type = 'button';
        btn.appendChild(el('span', 'multi-opt-label', o.label));
        if (o.sub) btn.appendChild(el('span', 'multi-opt-sub', o.sub));
        btn.addEventListener('click', function () { choose(o); });
        opts.appendChild(btn);
      });
      root.appendChild(opts);
    }

    backBtn.disabled = !path.length;
    resetBtn.disabled = !path.length;
  }

  function choose(o) {
    path.push({ step: current, choice: o.label });
    if (o.result) {
      result = o.result;
    } else {
      current = o.next;
    }
    render();
    focusFirst();
  }

  function back() {
    var last = path.pop();
    if (!last) return;
    current = last.step;
    result = null;
    render();
    focusFirst();
  }

  function reset() {
    path = [];
    current = 'start';
    result = null;
    render();
    focusFirst();
  }

  function focusFirst() {
    var btn = root.querySelector('.multi-opt');
    if (btn) btn.focus();
    else resetBtn.focus();
  }

  backBtn.addEventListener('click', back);
  resetBtn.addEventListener('click', reset);

  render();
})();
