'use strict';
const $ = (id) => document.getElementById(id);
const node = (tag, text, cls) => {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (cls) el.className = cls;
  return el;
};
const flag = (out) =>
  node(
    'span',
    out,
    'tag ' + ({ Regressed: 'red', Improved: 'green', 'Still failing': 'orange' }[out] || ''),
  );
const pct = (n, d) => (d ? Math.round((n / d) * 100) + '%' : '—');
let suite,
  report,
  filter = '',
  selected = '',
  editing = '',
  dirty = false,
  timer;
function toast(message) {
  clearTimeout(timer);
  $('toast').textContent = message;
  $('toast').hidden = false;
  timer = setTimeout(() => ($('toast').hidden = true), 4500);
}
function download(name, body, type) {
  const a = node('a');
  a.href = URL.createObjectURL(new Blob([body], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function size(data) {
  return new Blob([JSON.stringify(data, null, 2)]).size;
}
function display(next, label, target = '') {
  const result = Lipi.compare(next);
  if (size(next) > 5000000) throw Error('Suite exceeds the 5 MB limit.');
  suite = next;
  report = result;
  selected = target;
  filter = '';
  $('query').value = '';
  $('lang').value = '';
  $('title').textContent = suite.title;
  $('origin').textContent = label;
  const s = report.summary;
  $('summary').replaceChildren();
  for (const [caption, figure, hint] of [
    ['Candidate pass', pct(s.after, s.total), s.after + ' of ' + s.total + ' cases'],
    ['Improved', s.Improved, 'Fail → Pass'],
    ['Regressed', s.Regressed, 'Pass → Fail'],
  ]) {
    const part = node('div');
    part.append(node('span', caption), node('strong', figure), node('span', hint));
    $('summary').append(part);
  }
  $('bars').replaceChildren();
  for (const [lang, stats] of Object.entries(report.languages)) {
    if (!stats.total) continue;
    const row = node('div', undefined, 'line'),
      rail = node('div', undefined, 'rail');
    for (const n of [stats.before, stats.after]) {
      const track = node('div'),
        fill = node('b');
      fill.style.width = pct(n, stats.total);
      track.append(fill);
      rail.append(track);
    }
    row.title =
      'Baseline ' +
      stats.before +
      ' / ' +
      stats.total +
      ' • Candidate ' +
      stats.after +
      ' / ' +
      stats.total;
    row.append(node('span', Lipi.languages[lang]), rail, node('em', pct(stats.after, stats.total)));
    $('bars').append(row);
  }
  draw();
}
function draw() {
  const search = $('query').value.trim().toLowerCase();
  const entries = suite.cases
    .map((c, i) => ({ c, r: report.rows[i] }))
    .filter(
      ({ c }) =>
        (!$('lang').value || c.lang === $('lang').value) &&
        [c.id, c.prompt, c.before, c.after].join(' ').toLowerCase().includes(search),
    )
    .sort((a, b) => Lipi.outcomes.indexOf(a.r.outcome) - Lipi.outcomes.indexOf(b.r.outcome));
  $('tabs').replaceChildren();
  for (const value of ['', ...Lipi.outcomes]) {
    const count = entries.filter((x) => !value || x.r.outcome === value).length;
    const btn = node('button', (value || 'All') + '  ' + count, value === filter ? 'active' : '');
    btn.setAttribute('aria-pressed', value === filter);
    btn.onclick = () => {
      filter = value;
      selected = '';
      $('rows').scrollTop = 0;
      draw();
    };
    $('tabs').append(btn);
  }
  const shown = entries.filter((x) => !filter || x.r.outcome === filter);
  $('total').textContent = shown.length + ' of ' + suite.cases.length;
  $('rows').replaceChildren();
  if (!shown.length) {
    $('details').textContent = 'No matches. Clear your search or choose All.';
    $('rows').append(node('div', 'No matching cases', 'empty'));
    return;
  }
  const current = shown.find((x) => x.c.id === selected) || shown[0];
  selected = current.c.id;
  for (const { c, r } of shown) {
    const btn = node('button', undefined, 'row');
    btn.setAttribute('aria-pressed', c.id === selected);
    const cap = node('div', undefined, 'casehead');
    cap.append(node('span', c.id, 'mono'), flag(r.outcome));
    btn.append(cap, node('p', c.prompt));
    btn.onclick = () => {
      selected = c.id;
      document
        .querySelectorAll('.row')
        .forEach((el) => el.setAttribute('aria-pressed', el === btn));
      details(c, r);
      if (window.innerWidth < 981) $('details').scrollIntoView({ block: 'start' });
    };
    $('rows').append(btn);
  }
  details(current.c, current.r);
}
function details(c, r) {
  const head = node('div', undefined, 'casehead');
  const label = node('div', undefined, 'tools');
  label.append(node('span', c.id + ' / ' + Lipi.languages[c.lang], 'mono'), flag(r.outcome));
  const edit = node('button', 'Edit case');
  edit.onclick = () => editor(c);
  head.append(label, edit);
  const answers = node('div', undefined, 'answers');
  for (const key of ['before', 'after']) {
    const part = node('div', undefined, 'answer'),
      cap = node('div', undefined, 'cap');
    cap.append(
      node('b', key === 'before' ? 'Baseline' : 'Candidate'),
      node('b', r[key].pass ? 'Pass' : 'Fail', r[key].pass ? 'ok' : 'fail'),
    );
    part.append(cap, node('p', c[key] || '(empty)'));
    for (const check of r[key].checks) {
      const line = node('div', undefined, 'check');
      line.append(
        node('b', (check.ok ? '✓ ' : '✕ ') + check.rule, check.ok ? 'ok' : 'fail'),
        node('span', check.detail),
      );
      part.append(line);
    }
    answers.append(part);
  }
  $('details').replaceChildren(
    head,
    node('h2', c.prompt),
    answers,
    node(
      'p',
      'Try a different answer in Edit case. Scores update when you apply your edits.',
      'muted',
    ),
  );
}
function editor(c) {
  editing = c?.id || '';
  $('editTitle').textContent = c ? 'Edit case' : 'Add case';
  $('caseid').value = editing;
  $('language').value = c?.lang || 'en';
  for (const k of ['prompt', 'before', 'after']) $(k).value = c?.[k] || '';
  $('rules').value = JSON.stringify(c?.rules || { script: 0.7, maxWords: 30 }, null, 2);
  $('invalid').textContent = '';
  $('editor').showModal();
}
$('caseform').onsubmit = (e) => {
  e.preventDefault();
  try {
    const c = {
      id: $('caseid').value,
      lang: $('language').value,
      prompt: $('prompt').value,
      before: $('before').value,
      after: $('after').value,
      rules: JSON.parse($('rules').value),
    };
    const next = structuredClone(suite);
    if (editing) next.cases[next.cases.findIndex((it) => it.id === editing)] = c;
    else next.cases.push(c);
    display(next, 'LOCAL EDITS', c.id);
    dirty = true;
    $('editor').close();
    document.querySelector('.row[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' });
    toast('Scores updated. Save suite to keep your changes.');
  } catch (err) {
    $('invalid').textContent = err.message;
  }
};
$('new').onclick = () => editor();
$('cancel').onclick = () => $('editor').close();
$('guide').onclick = () => $('help').showModal();
$('closehelp').onclick = () => $('help').close();
$('query').oninput = $('lang').onchange = () => {
  selected = '';
  $('rows').scrollTop = 0;
  draw();
};
$('save').onclick = () => {
  download('lipicheck.local.json', JSON.stringify(suite, null, 2), 'application/json');
  dirty = false;
};
$('csv').onclick = () => {
  const lines = ['id,language,baseline_pass,candidate_pass,outcome,failed_checks'];
  for (const r of report.rows)
    lines.push(
      [
        r.id,
        r.lang,
        r.before.pass,
        r.after.pass,
        r.outcome,
        r.after.checks
          .filter((x) => !x.ok)
          .map((x) => x.rule)
          .join(';'),
      ].join(','),
    );
  download('lipicheck.local.csv', lines.join('\r\n'), 'text/csv');
};
$('upload').onclick = () => $('file').click();
$('file').onchange = async (e) => {
  const input = e.target.files[0];
  if (!input) return;
  e.target.value = '';
  try {
    if (input.size > 5000000) throw Error('File exceeds 5 MB.');
    const data = JSON.parse(await input.text());
    if (dirty && !confirm('Replace your unsaved changes?')) return;
    display(data, 'IMPORTED SUITE');
    dirty = false;
  } catch (err) {
    toast(err instanceof SyntaxError ? 'Invalid JSON file.' : err.message);
  }
};
$('reset').onclick = () => {
  if (!dirty || confirm('Restore sample data and discard unsaved changes?')) {
    display(fixture, 'SYNTHETIC SAMPLE');
    dirty = false;
  }
};
display(fixture, 'SYNTHETIC SAMPLE');
