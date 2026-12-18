#!/usr/bin/env node
'use strict';
// Prepare and reconcile OpenAI Responses Batch files locally. This module sends no requests.
const fs = require('node:fs');
const { validate } = require('./engine');
const { parseText } = require('./openai');
const { load } = require('./cli');

function requests(suite, model, instructions) {
  validate(suite);
  if (!model || !instructions.trim() || instructions.length > 4000)
    throw Error('A model and short instructions are required.');
  return (
    suite.cases
      .map((c) =>
        JSON.stringify({
          custom_id: c.id,
          method: 'POST',
          url: '/v1/responses',
          body: { model, input: c.prompt, instructions, store: false, max_output_tokens: 512 },
        }),
      )
      .join('\n') + '\n'
  );
}
function collect(suite, lines, field) {
  if (!['before', 'after'].includes(field)) throw Error('Choose before or after.');
  const copy = structuredClone(validate(suite));
  const pending = new Map(copy.cases.map((c) => [c.id, c]));
  const seen = new Set();
  let pos = 0;
  for (const line of lines.split(/\r?\n/)) {
    pos++;
    if (!line.trim()) continue;
    let record;
    try {
      record = JSON.parse(line);
    } catch {
      throw Error('Bad JSON at line ' + pos);
    }
    const id = record?.custom_id;
    if (seen.has(id)) throw Error('Duplicate result on line ' + pos);
    if (!pending.has(id)) throw Error('Unrecognized result on line ' + pos);
    if (record.error || record.response?.status_code !== 200)
      throw Error('Unsuccessful request on line ' + pos);
    pending.get(id)[field] = parseText(record.response.body);
    seen.add(id);
    pending.delete(id);
  }
  if (pending.size) throw Error('Missing results for ' + pending.size + ' cases.');
  copy.title = 'Batch comparison';
  return validate(copy);
}
if (require.main === module) {
  try {
    const [cmd, file, key, input, dest] = process.argv.slice(2);
    if (!dest || !['pack', 'collect'].includes(cmd))
      throw Error(
        'pack SUITE MODEL INSTRUCTIONS NEW_JSONL or collect SUITE before|after OUTPUT_JSONL NEW_SUITE',
      );
    if (fs.statSync(input).size > 32 * 1024 * 1024) throw Error('Input exceeds 32 MiB.');
    const data = fs.readFileSync(input, 'utf8'),
      suite = load(file);
    const content =
      cmd === 'pack'
        ? requests(suite, key, data)
        : JSON.stringify(collect(suite, data, key), null, 2) + '\n';
    fs.writeFileSync(dest, content, { flag: 'wx', mode: 0o600 });
    console.log('Saved ' + suite.cases.length + ' cases locally.');
  } catch (e) {
    console.error('lipicheck:', e.message);
    process.exitCode = 2;
  }
}
module.exports = { requests, collect };
