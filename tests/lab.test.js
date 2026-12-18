const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { score, compare, validate } = require('../src/engine');
const { capture, parseText } = require('../src/openai');
const { session } = require('../src/mcp');
const demo = require('../examples/demo.json');
const quick = require('../examples/quick.json');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
for (const [name, text, lang, rules, expected] of [
  ['English script', 'The 5 apples!', 'en', { script: 1 }, true],
  ['Kannada script', 'ನಮಸ್ಕಾರ', 'kn', { script: 1 }, true],
  ['Hindi script', 'कृपया प्रतीक्षा करें', 'hi', { script: 1 }, true],
  ['mixed script', 'X नमस्ते', 'hi', { script: 1 }, false],
  ['no letters', '123', 'kn', { script: 0.5 }, false],
  ['spaces', '  Good   morning', 'en', { contains: ['good morning'] }, true],
  ['unicode normalization', 'e\u0301', 'en', { contains: ['é'] }, true],
  ['exclusion', 'oops!', 'en', { excludes: ['OOPS'] }, false],
  ['limit', 'a b c', 'en', { maxWords: 2 }, false],
  ['whitespace', 'a \t b', 'en', { maxWords: 2 }, true],
  ['exact', ' YES ', 'en', { exact: 'YES' }, true],
  ['exact case', 'yes', 'en', { exact: 'YES' }, false],
  ['number substring', '1500', 'en', { numbers: ['5'] }, false],
  ['local decimal', '₹೫.೨೦', 'kn', { numbers: ['5.20'] }, true],
  ['Devanagari', '२०२६', 'hi', { numbers: ['2026'] }, true],
  ['repeated number', '6', 'en', { numbers: ['6', '6'] }, false],
  ['negative', '-7', 'en', { numbers: ['7'] }, false],
  ['json', '{"a":0}', 'en', { jsonKeys: ['a'] }, true],
  ['no inherited keys', '{}', 'en', { jsonKeys: ['constructor'] }, false],
  ['malformed', '{', 'en', { jsonKeys: ['a'] }, false],
  ['json array', '["a"]', 'en', { jsonKeys: ['0'] }, false],
  ['empty', '  ', 'en', { maxWords: 1 }, false],
  ['all rules apply', 'ok', 'en', { contains: ['ok'], numbers: ['1'] }, false],
])
  test(name, () => assert.equal(score(text, lang, rules).pass, expected));
for (const r of [
  {},
  { script: 2 },
  { script: 0 },
  { numbers: [5] },
  { exact: '' },
  { unknown: true },
  { contains: [''] },
  { maxWords: 1.1 },
]) {
  test('reject ' + JSON.stringify(r), () => assert.throws(() => score('x', 'en', r)));
}
test('reject duplicate', () =>
  assert.throws(() => validate({ ...quick, cases: [quick.cases[0], quick.cases[0]] })));
test('reject unsafe ID', () =>
  assert.throws(() => validate({ ...quick, cases: [{ ...quick.cases[0], id: '=1' }] })));
test('reject unsupported script', () => assert.throws(() => score('x', 'other', { script: 0.4 })));
test('empty suite', () => assert.throws(() => validate({ ...quick, cases: [] })));
test('sample transitions', () =>
  assert.deepEqual(compare(demo).summary, {
    total: 36,
    before: 26,
    after: 30,
    Regressed: 3,
    Improved: 7,
    Stable: 23,
    'Still failing': 3,
  }));
test('language counts', () => assert.equal(compare(demo).languages.kn.total, 12));
function cli(...args) {
  return spawnSync(process.execPath, ['src/cli.js', 'check', ...args], { encoding: 'utf8' });
}
test('report', () =>
  assert.equal(JSON.parse(cli('examples/quick.json', '--format', 'json').stdout).rows.length, 3));
test('markdown', () =>
  assert.match(cli('examples/demo.json', '--format', 'md').stdout, /kn-delivery/));
test('new failures exit 1', () =>
  assert.equal(cli('examples/demo.json', '--gate', 'new').status, 1));
test('clean CI gate', () => assert.equal(cli('examples/passing.json', '--gate', 'any').status, 0));
test('invalid option exit 2', () =>
  assert.equal(cli('examples/demo.json', '--unknown', 'x').status, 2));
test('invalid input exit 2', () => assert.equal(cli('README.md').status, 2));
const body = {
  status: 'completed',
  output: [
    { type: 'reasoning' },
    {
      type: 'message',
      role: 'assistant',
      content: [
        { type: 'output_text', text: 'Test' },
        { type: 'output_text', text: ' reply' },
      ],
    },
  ],
  usage: { input_tokens: 5, output_tokens: 8 },
};
test('multiple output parts', () => assert.equal(parseText(body), 'Test reply'));
test('partial output declined', () =>
  assert.throws(() => parseText({ ...body, status: 'incomplete' })));
test('refusal', () =>
  assert.throws(
    () =>
      parseText({
        status: 'completed',
        output: [{ type: 'message', role: 'assistant', content: [{ type: 'refusal' }] }],
      }),
    /refused/,
  ));
const opts = { key: 'mock-only', count: 3, model: 'test-model', instructions: 'Reply concisely' };
test('mocked API capture preserves base and only sends prompt', async () => {
  const original = structuredClone(quick);
  let calls = 0;
  const res = await capture(quick, {
    ...opts,
    send: async (url, init) => {
      assert.equal(url, 'https://api.openai.com/v1/responses');
      assert.equal(init.redirect, 'error');
      assert.deepEqual(JSON.parse(init.body), {
        model: opts.model,
        instructions: opts.instructions,
        input: quick.cases[calls++].prompt,
        store: false,
        max_output_tokens: 512,
      });
      return { ok: true, json: async () => body };
    },
  });
  assert.equal(calls, 3);
  assert.equal(res.suite.cases[0].after, 'Test reply');
  assert.deepEqual(res.usage, { input: 15, output: 24 });
  assert.deepEqual(quick, original);
});
test('no unconfirmed calls', async () =>
  assert.rejects(capture(quick, { ...opts, count: 1, send: () => assert.fail() }), /exact case/));
test('no API key', async () => assert.rejects(capture(quick, { ...opts, key: '' }), /Provide/));
test('API failures stop immediately', async () => {
  let calls = 0;
  await assert.rejects(
    capture(quick, {
      ...opts,
      send: async () => {
        calls++;
        return { ok: false, status: 429 };
      },
    }),
    /429/,
  );
  assert.equal(calls, 1);
});
test('protect output file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lipi-'));
  const dest = path.join(dir, 'result');
  fs.writeFileSync(dest, 'existing');
  try {
    const r = spawnSync(
      process.execPath,
      [
        'src/cli.js',
        'capture',
        'examples/quick.json',
        'mock',
        'examples/instructions.txt',
        dest,
        '--confirm-calls',
        '3',
      ],
      { env: { ...process.env, OPENAI_API_KEY: '' } },
    );
    assert.equal(r.status, 2);
    assert.equal(fs.readFileSync(dest, 'utf8'), 'existing');
  } finally {
    fs.rmSync(dir, { recursive: true });
  }
});
const request = (method, params = {}) => ({ jsonrpc: '2.0', id: 1, method, params });
const init = request('initialize', { protocolVersion: '2025-06-18' });
test('MCP init required', () => assert.equal(session()(request('tools/list')).error.code, -32002));
test('MCP tool discovery', () => {
  const call = session();
  call(init);
  assert.equal(call(request('tools/list')).result.tools.length, 2);
});
test('MCP comparison', () => {
  const call = session();
  call(init);
  const { id, ...args } = quick.cases[1];
  const r = call(request('tools/call', { name: 'compare_replies', arguments: args }));
  assert.equal(JSON.parse(r.result.content[0].text).outcome, 'Regressed');
});
test('MCP rejects unknown tools', () => {
  const call = session();
  call(init);
  assert.equal(call(request('tools/call', { name: 'unknown' })).error.code, -32602);
});
test('MCP stdio round trip', () => {
  const input =
    [
      init,
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      request('tools/call', {
        name: 'check_reply',
        arguments: { reply: '೪', lang: 'kn', rules: { numbers: ['4'] } },
      }),
    ]
      .map((x) => JSON.stringify(x))
      .join('\n') + '\n';
  const out = spawnSync(process.execPath, ['src/mcp.js'], { input, encoding: 'utf8' });
  const lines = out.stdout.trim().split('\n');
  assert.equal(lines.length, 2);
  assert.equal(JSON.parse(JSON.parse(lines[1]).result.content[0].text).pass, true);
});
const { requests, collect } = require('../src/batch');
const lines = quick.cases.map((c) =>
  JSON.stringify({
    custom_id: c.id,
    response: {
      status_code: 200,
      body: {
        status: 'completed',
        output: [
          { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: c.id }] },
        ],
      },
    },
  }),
);
test('batch packs only requests', () => {
  const first = JSON.parse(requests(quick, 'demo', 'concise').split('\n')[0]);
  assert.equal(first.custom_id, 'en-delivery');
  assert.equal(first.body.input, quick.cases[0].prompt);
  assert.equal(first.body.before, undefined);
  assert.equal(first.url, '/v1/responses');
});
test('batch output may be shuffled', () => {
  const saved = collect(quick, lines.slice().reverse().join('\n'), 'before');
  assert.equal(saved.cases[0].before, quick.cases[0].id);
  assert.equal(saved.cases[0].after, quick.cases[0].after);
});
test('batch missing ID', () => assert.throws(() => collect(quick, lines[0], 'after'), /Missing/));
test('batch duplicates', () =>
  assert.throws(() => collect(quick, lines.concat(lines).join('\n'), 'after'), /Duplicate/));
test('batch extra ID', () =>
  assert.throws(() => collect(quick, '{"custom_id":"other"}', 'after'), /Unrecognized/));
test('batch failure', () =>
  assert.throws(
    () => collect(quick, '{"custom_id":"kn-delivery","error":{}}', 'after'),
    /Unsuccessful/,
  ));
