#!/usr/bin/env node
'use strict';
// A local, single-session stdio tool server. No filesystem or API credentials required.
const readline = require('node:readline');
const { score, compare } = require('./engine');
const versions = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const schema = (properties) => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});
const tools = [
  {
    name: 'check_reply',
    description:
      'Check a reply against literal rules. lang is en, hi or kn. Rules include contains, excludes, numbers (arrays of strings), exact (string), maxWords (integer), script (fraction), jsonKeys (array).',
    inputSchema: schema({
      reply: { type: 'string' },
      lang: { type: 'string', enum: ['en', 'kn', 'hi'] },
      rules: { type: 'object' },
    }),
  },
  {
    name: 'compare_replies',
    description:
      'Compare two replies for one prompt. Supply lang en/kn/hi and the same rules object as check_reply. Returns outcome and individual checks.',
    inputSchema: schema({
      before: { type: 'string' },
      after: { type: 'string' },
      prompt: { type: 'string' },
      lang: { type: 'string', enum: ['en', 'hi', 'kn'] },
      rules: { type: 'object' },
    }),
  },
].map((t) => ({
  ...t,
  annotations: { readOnlyHint: true, openWorldHint: false, destructiveHint: false },
}));

function session() {
  let ready = false;
  return (msg) => {
    const id = msg?.id;
    const fail = (code, message) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });
    const done = (result) => ({ jsonrpc: '2.0', id, result });
    if (msg?.jsonrpc !== '2.0' || typeof msg.method !== 'string')
      return fail(-32600, 'Invalid request');
    if (id === undefined) return;
    if (msg.method === 'ping') return done({});
    if (msg.method === 'initialize') {
      const v = msg.params?.protocolVersion;
      ready = true;
      return done({
        protocolVersion: versions.includes(v) ? v : versions[0],
        capabilities: { tools: {} },
        serverInfo: { name: 'lipicheck', version: '0.1.0' },
      });
    }
    if (!ready) return fail(-32002, 'Initialize first');
    if (msg.method === 'tools/list') return done({ tools });
    if (msg.method !== 'tools/call') return fail(-32601, 'Unsupported method');
    const tool = tools.find((t) => t.name === msg.params?.name);
    const a = msg.params?.arguments;
    if (
      !tool ||
      !a ||
      typeof a !== 'object' ||
      Object.keys(a).length !== tool.inputSchema.required.length ||
      !tool.inputSchema.required.every((k) => Object.hasOwn(a, k))
    )
      return fail(-32602, 'Invalid tool or arguments');
    try {
      const result =
        tool.name === 'check_reply'
          ? score(a.reply, a.lang, a.rules)
          : compare({ version: 1, title: 'Local', cases: [{ ...a, id: 'local' }] }).rows[0];
      return done({ content: [{ type: 'text', text: JSON.stringify(result) }] });
    } catch (e) {
      return done({ isError: true, content: [{ type: 'text', text: e.message }] });
    }
  };
}
if (require.main === module) {
  const dispatch = session();
  readline.createInterface({ input: process.stdin, crlfDelay: Infinity }).on('line', (line) => {
    let reply;
    try {
      reply = dispatch(JSON.parse(line));
    } catch {
      reply = { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Invalid JSON' } };
    }
    if (reply) process.stdout.write(JSON.stringify(reply) + '\n');
  });
}
module.exports = { session };
