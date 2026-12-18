'use strict';
const { validate } = require('./engine');
const endpoint = 'https://api.openai.com/v1/responses';
function parseText(body) {
  if (body?.status !== 'completed' || !Array.isArray(body.output))
    throw Error('No completed response.');
  const parts = body.output
    .filter((item) => item.type === 'message' && item.role === 'assistant')
    .flatMap((item) => item.content || []);
  if (parts.some((p) => p.type === 'refusal'))
    throw Error('Model refused a case. Review it separately.');
  const text = parts
    .filter((p) => p.type === 'output_text' && typeof p.text === 'string')
    .map((p) => p.text)
    .join('');
  if (!text.trim()) throw Error('Response had no assistant text.');
  return text;
}
async function capture(
  suite,
  { model, key, count, instructions, send = fetch, onProgress = () => {} },
) {
  validate(suite);
  if (!key || !model || !instructions?.trim() || instructions.length > 4000)
    throw Error('Provide a key, model and 1–4000 characters of instructions.');
  if (count !== suite.cases.length || count > 50)
    throw Error('Confirm the exact case count. Maximum 50 calls per batch.');
  const copy = structuredClone(suite);
  const usage = { input: 0, output: 0 };
  for (const [index, c] of copy.cases.entries()) {
    onProgress(index + 1, count);
    const res = await send(endpoint, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(90000),
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        instructions,
        input: c.prompt,
        store: false,
        max_output_tokens: 512,
      }),
    });
    if (!res.ok) throw Error('HTTP ' + res.status + ' at case ' + (index + 1) + '. No retries.');
    const data = await res.json();
    c.after = parseText(data);
    usage.input += data.usage?.input_tokens || 0;
    usage.output += data.usage?.output_tokens || 0;
  }
  copy.title = 'Capture • ' + model.slice(0, 60);
  return { suite: validate(copy), usage };
}
module.exports = { capture, parseText };
