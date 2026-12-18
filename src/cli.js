#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const { compare, validate } = require('./engine');
const { capture } = require('./openai');
function read(file) {
  if (!file || fs.statSync(file).size > 5000000) throw Error('Supply a local file up to 5 MB.');
  return fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
}
function load(file) {
  let data;
  try {
    data = JSON.parse(read(file));
  } catch {
    throw Error('Cannot open suite. Use valid JSON up to 5 MB.');
  }
  return validate(data);
}
function render(r, fmt) {
  if (fmt === 'json') return JSON.stringify(r, null, 2);
  const s = r.summary;
  const headline =
    'Passed ' +
    s.after +
    '/' +
    s.total +
    ' • ' +
    s.Regressed +
    ' regressed • ' +
    s.Improved +
    ' improved';
  const list = r.rows.map((x) => [
    x.id,
    x.lang,
    x.outcome,
    x.after.checks
      .filter((c) => !c.ok)
      .map((c) => c.rule)
      .join(', ') || '—',
  ]);
  if (fmt === 'md')
    return [
      '## LipiCheck',
      headline,
      '',
      '| Case | Language | Change | Failed checks |',
      '| --- | --- | --- | --- |',
      ...list.map((arr) => '| ' + arr.join(' | ') + ' |'),
    ].join('\n');
  if (fmt !== 'text') throw Error('Choose text, md or json.');
  return [headline, ...list.map((arr) => arr.join('\t'))].join('\n');
}
async function main(args) {
  const [cmd, file, ...opts] = args;
  if (!cmd || cmd === '--help') {
    console.log(
      'lipicheck check SUITE [--format text|json|md] [--gate new|any|none]\nlipicheck capture SUITE MODEL INSTRUCTIONS_FILE NEW_FILE --confirm-calls COUNT',
    );
    return 0;
  }
  const suite = load(file);
  if (cmd === 'check') {
    const flags = { '--format': 'text', '--gate': 'none' };
    for (let i = 0; i < opts.length; i += 2) {
      if (!Object.hasOwn(flags, opts[i]) || !opts[i + 1]) throw Error('Invalid check option');
      flags[opts[i]] = opts[i + 1];
    }
    const gate = flags['--gate'];
    if (!['new', 'any', 'none'].includes(gate)) throw Error('Invalid gate');
    const r = compare(suite);
    console.log(render(r, flags['--format']));
    return Number(
      (gate === 'new' && r.summary.Regressed > 0) ||
        (gate === 'any' && r.summary.after < r.summary.total),
    );
  }
  if (cmd !== 'capture' || opts.length !== 5 || opts[3] !== '--confirm-calls')
    throw Error('Check usage with --help');
  const [model, instructionsFile, target, , count] = opts;
  const instructions = read(instructionsFile);
  const fd = fs.openSync(target, 'wx', 0o600);
  try {
    const result = await capture(suite, {
      model,
      key: process.env.OPENAI_API_KEY,
      instructions,
      count: Number(count),
      onProgress: (n, total) => console.error('Request ' + n + ' of ' + total),
    });
    fs.writeFileSync(fd, JSON.stringify(result.suite, null, 2) + '\n');
    console.error('Saved. Reported token counts:', result.usage);
  } catch (e) {
    fs.closeSync(fd);
    fs.unlinkSync(target);
    throw e;
  }
  fs.closeSync(fd);
  return 0;
}
if (require.main === module)
  main(process.argv.slice(2))
    .then((code) => (process.exitCode = code))
    .catch((e) => {
      console.error('lipicheck:', e.message);
      process.exitCode = 2;
    });
module.exports = { load, render };
