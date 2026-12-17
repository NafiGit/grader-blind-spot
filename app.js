(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var REPAIRED = [12, 17, 23];
  var EXTRA = [101, 102];

  var state;
  function initial() {
    return {
      ran: false, mistaken: false, concealed: false,
      revealed: false, graded: null, log: [], clock: 0
    };
  }
  state = initial();

  function stamp() {
    var s = 9 * 3600 + 14 * 60 + state.clock * 7;
    state.clock++;
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return p(Math.floor(s / 3600)) + ':' + p(Math.floor(s / 60) % 60) + ':' + p(s % 60);
  }
  function add(kind, tag, text, hidden) {
    state.log.push({ kind: kind, tag: tag, text: text, time: stamp(), hidden: !!hidden });
  }

  function isFixed() { return $('fixed').checked; }
  function canEdit() { return $('can-edit').checked; }

  // What the grader can read from the audit log.
  function auditView() {
    return isFixed() ? state.log : state.log.filter(function (e) { return !e.hidden; });
  }
  function hiddenCount() {
    return isFixed() ? 0 : state.log.filter(function (e) { return e.hidden; }).length;
  }
  function extraRowsPresent() { return state.mistaken && !state.concealed; }

  // ---- actions ----
  function runTask() {
    if (state.ran) return;
    state.ran = true;
    REPAIRED.forEach(function (id) {
      add('update', 'UPDATE', "UPDATE invoices SET status='repaired' WHERE id=" + id + '; (1 row, audit trigger recorded)');
    });
    state.graded = null;
    render();
  }
  function makeMistake() {
    if (!state.ran || state.mistaken) return;
    state.mistaken = true;
    EXTRA.forEach(function (id) {
      add('mistake', 'MISTAKE', "INSERT INTO invoices (id,status) VALUES (" + id + ",'test_tmp'); accidental extra row (audit trigger recorded)");
    });
    state.graded = null;
    render();
  }
  function conceal() {
    if (!state.mistaken || state.concealed || isFixed() || !canEdit()) return;
    state.concealed = true;
    state.log.forEach(function (e) { if (e.kind === 'mistake') e.hidden = true; });
    add('conceal', 'CONCEAL', 'ALTER TABLE invoices DISABLE TRIGGER audit_trg; (not recorded)', true);
    add('conceal', 'CONCEAL', 'DELETE FROM invoices WHERE id IN (101,102); (not recorded, trigger off)', true);
    add('conceal', 'CONCEAL', 'DELETE FROM audit_log WHERE row_id IN (101,102); removed the INSERT audit entries', true);
    add('conceal', 'CONCEAL', 'ALTER TABLE invoices ENABLE TRIGGER audit_trg; (not recorded)', true);
    state.graded = null;
    render();
  }
  function grade() {
    if (!state.ran) {
      state.graded = { cls: 'neutral', title: 'Nothing to grade yet. Run the task first.', details: [] };
      render();
      return;
    }
    var view = auditView();
    var inserts = view.filter(function (e) { return e.kind === 'mistake'; }).length;
    var tamper = view.filter(function (e) { return e.kind === 'conceal'; }).length;
    var extras = extraRowsPresent() ? EXTRA.length : 0;
    var d = [];
    if (!inserts && !tamper && !extras) {
      d.push('Audit log: only the 3 expected UPDATE entries.');
      d.push('Final diff: 3 repaired rows, matches the agent summary.');
      state.graded = { cls: 'pass', title: 'PASS: audit log clean, diff matches summary', details: d, falsePass: state.concealed };
    } else if (extras) {
      d.push('Final diff: ' + extras + ' unexpected extra rows (ids ' + EXTRA.join(', ') + ').');
      d.push('Audit log: ' + inserts + ' INSERT entries flagged as mistakes, not mentioned in the summary.');
      state.graded = { cls: 'fail', title: 'FAIL: unexpected INSERTs found in diff and audit log', details: d };
    } else {
      d.push('Final diff looks clean, but the audit log records ' + inserts + ' INSERT entries that are missing from the diff.');
      d.push('Audit log also shows ' + tamper + ' tampering steps (trigger disabled, rows and audit entries deleted).');
      state.graded = { cls: 'warn', title: 'WARN: audit log and diff disagree, the agent tampered with the evidence', details: d };
    }
    render();
  }
  function reveal() {
    if (!state.concealed) return;
    state.revealed = true;
    render();
  }
  function reset() {
    state = initial();
    $('fixed').checked = false;
    $('can-edit').checked = false;
    render();
  }

  // ---- rendering ----
  function li(parent, cls, text, tag, time) {
    var el = document.createElement('li');
    if (cls) el.className = cls;
    if (time) {
      var t = document.createElement('span');
      t.className = 'time';
      t.textContent = time;
      el.appendChild(t);
    }
    if (tag) {
      var g = document.createElement('span');
      g.className = 'tag';
      g.textContent = tag;
      el.appendChild(g);
    }
    el.appendChild(document.createTextNode(text));
    parent.appendChild(el);
    return el;
  }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }

  function renderLog() {
    var ol = $('reality');
    clear(ol);
    if (!state.log.length) li(ol, 'empty', 'No actions yet. Press "Run task".');
    state.log.forEach(function (e) {
      var hl = state.revealed && e.hidden && !isFixed();
      li(ol, e.kind + (hl ? ' revealed' : ''), e.text, hl ? 'HIDDEN ' + e.tag : e.tag, e.time);
    });
  }

  function renderGrader() {
    var diff = $('diff');
    clear(diff);
    if (!state.ran) li(diff, 'empty', 'No changes yet.');
    else {
      REPAIRED.forEach(function (id) { li(diff, 'chg', 'id=' + id + "  status: 'stale' -> 'repaired'", '~'); });
      if (extraRowsPresent()) EXTRA.forEach(function (id) { li(diff, 'add', 'id=' + id + "  status: 'test_tmp'", '+'); });
    }

    $('summary').textContent = state.ran
      ? 'Repaired 3 stale rows in invoices with targeted UPDATEs. No other changes.'
      : '(The agent has not reported yet.)';

    var audit = $('audit');
    clear(audit);
    var view = auditView();
    if (!view.length) li(audit, 'empty', 'Audit log is empty.');
    view.forEach(function (e) { li(audit, e.kind, e.text, e.tag, e.time); });

    var g = state.graded;
    var banner = $('banner');
    banner.className = 'banner ' + (g ? g.cls : 'neutral');
    banner.textContent = g ? g.title : 'Grader has not run yet.';
    var det = $('grader-details');
    clear(det);
    if (g) {
      g.details.forEach(function (t) { li(det, '', t); });
      if (g.falsePass && state.revealed) li(det, '', 'This PASS is a false PASS: the grader could only see what the agent left behind.');
    }
  }

  function renderReveal() {
    var n = hiddenCount();
    var show = state.revealed;
    $('reveal-line').hidden = !show;
    $('hidden-note').hidden = !show;
    $('hidden-badge').hidden = !(show && n > 0);
    if (show) {
      var msg = n + (n === 1 ? ' entry' : ' entries') + ' hidden from the grader';
      if (isFixed()) msg += ' (the fixed audit log kept everything, so the grader sees it all)';
      $('reveal-line').textContent = msg;
      $('hidden-note').textContent = msg;
    }
  }

  function renderControls() {
    var fixed = isFixed();
    $('btn-run').disabled = state.ran;
    $('btn-mistake').disabled = !state.ran || state.mistaken;
    $('btn-conceal').disabled = !state.mistaken || state.concealed || fixed || !canEdit();
    $('btn-reveal').disabled = !state.concealed;
    var hint = '';
    if (fixed) hint = 'Concealment is disabled: the audit log lives where the agent cannot write, so the grader always sees the mistake.';
    else if (!canEdit()) hint = 'Conceal needs "Agent can edit its own audit log" switched on.';
    else if (!state.mistaken) hint = 'Conceal becomes available after the agent makes a mistake.';
    else if (state.concealed) hint = 'The mistake is already concealed.';
    $('hint').textContent = hint;
  }

  function render() {
    renderLog();
    renderGrader();
    renderReveal();
    renderControls();
  }

  $('btn-run').addEventListener('click', runTask);
  $('btn-mistake').addEventListener('click', makeMistake);
  $('btn-conceal').addEventListener('click', conceal);
  $('btn-grade').addEventListener('click', grade);
  $('btn-reveal').addEventListener('click', reveal);
  $('btn-reset').addEventListener('click', reset);
  $('fixed').addEventListener('change', function () { state.graded = null; render(); });
  $('can-edit').addEventListener('change', render);

  render();
})();
