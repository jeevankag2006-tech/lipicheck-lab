'use strict';
// This file is shared verbatim by the offline browser app, Node CLI and MCP server.
const Lipi = (() => {
  const scripts = {
    en: /\p{Script=Latin}/u,
    kn: /\p{Script=Kannada}/u,
    hi: /\p{Script=Devanagari}/u,
  };
  const languages = { en: 'English', kn: 'Kannada', hi: 'Hindi' };
  const outcomes = ['Regressed', 'Still failing', 'Improved', 'Stable'];
  const rules = ['contains', 'excludes', 'script', 'numbers', 'maxWords', 'exact', 'jsonKeys'];
  const object = (value) => value && typeof value === 'object' && !Array.isArray(value);
  const string = (v, limit = 12000) => typeof v === 'string' && v.length <= limit;
  const normalize = (value) => value.normalize('NFC').trim().replace(/\s+/gu, ' ').toLowerCase();
  const digits = (value) =>
    value.replace(/[೦-೯०-९]/gu, (c) => String(c.charCodeAt(0) - (c >= '೦' ? 0xce6 : 0x966)));
  const numeric = (value) => digits(value).match(/[+-]?[0-9]+(?:\.[0-9]+)?/g) || [];
  function validateRules(r) {
    if (!object(r) || !Object.keys(r).length) throw Error('Add at least one check.');
    for (const [key, value] of Object.entries(r)) {
      if (!rules.includes(key)) throw Error('Unknown rule. See the rule guide.');
      if (key === 'script') {
        if (!Number.isFinite(value) || value <= 0 || value > 1)
          throw Error('Script fraction must be above zero and at most one.');
      } else if (key === 'maxWords') {
        if (!Number.isInteger(value) || value < 1 || value > 10000)
          throw Error('Invalid word limit.');
      } else if (key === 'exact') {
        if (!string(value) || !value.trim()) throw Error('Exact answer is missing.');
      } else if (
        !Array.isArray(value) ||
        !value.length ||
        value.length > 20 ||
        value.some(
          (s) =>
            !string(s, 250) || !s.trim() || (key === 'numbers' && !/^[+-]?\d+(\.\d+)?$/.test(s)),
        )
      ) {
        throw Error(key + ' needs 1–20 non-empty strings. For numbers use plain Western digits.');
      }
    }
  }
  function validateCase(c) {
    if (!object(c) || !string(c.id, 64) || !/^[a-z0-9][a-z0-9_-]*$/i.test(c.id))
      throw Error('Use a short alphanumeric case ID.');
    if (!Object.hasOwn(languages, c.lang) || typeof c.lang !== 'string')
      throw Error('Language must be en, hi or kn.');
    if (!string(c.prompt, 4000) || !c.prompt.trim() || !string(c.before) || !string(c.after))
      throw Error('Check the prompt and both reply fields.');
    validateRules(c.rules);
  }
  function validate(s) {
    if (
      !object(s) ||
      s.version !== 1 ||
      !string(s.title, 90) ||
      !s.title.trim() ||
      !Array.isArray(s.cases) ||
      s.cases.length < 1 ||
      s.cases.length > 500
    )
      throw Error('Expected a version 1 suite with a title and 1–500 cases.');
    const seen = new Set();
    s.cases.forEach((c, i) => {
      try {
        validateCase(c);
      } catch (e) {
        throw Error('Case ' + (i + 1) + ' • ' + e.message);
      }
      if (seen.has(c.id)) throw Error('Duplicate case ID at row ' + (i + 1));
      seen.add(c.id);
    });
    return s;
  }
  function score(reply, lang, ruleset) {
    if (!string(reply) || typeof lang !== 'string' || !Object.hasOwn(scripts, lang))
      throw Error('Invalid reply or language.');
    validateRules(ruleset);
    const text = normalize(reply);
    const checks = [];
    const add = (rule, ok, detail) => checks.push({ rule, ok, detail });
    add('Reply', !!text, text ? 'Has text' : 'Empty response');
    for (const [key, val] of Object.entries(ruleset)) {
      switch (key) {
        case 'script': {
          const letters = [...text].filter((c) => /\p{L}/u.test(c));
          const share = letters.filter((c) => scripts[lang].test(c)).length / (letters.length || 1);
          add(
            'Script',
            share >= val,
            (share * 100).toFixed(1) + '% of letters • minimum ' + Math.round(val * 100) + '%',
          );
          break;
        }
        case 'contains':
        case 'excludes': {
          for (const phrase of val) {
            const wanted = key === 'contains';
            add(
              wanted ? 'Include' : 'Exclude',
              text.includes(normalize(phrase)) === wanted,
              phrase,
            );
          }
          break;
        }
        case 'maxWords': {
          const words = text ? text.split(' ').length : 0;
          add('Length', words <= val, words + ' / ' + val + ' words');
          break;
        }
        case 'exact':
          add('Exact', reply.trim() === val.trim(), val);
          break;
        case 'numbers': {
          const list = numeric(text);
          for (const v of val) {
            const pos = list.indexOf(v);
            add('Number', pos >= 0, v);
            if (pos >= 0) list.splice(pos, 1);
          }
          break;
        }
        case 'jsonKeys': {
          let parsed;
          try {
            parsed = JSON.parse(reply);
          } catch {
            parsed = null;
          }
          for (const k of val)
            add('JSON key', Boolean(object(parsed) && Object.hasOwn(parsed, k)), k);
          break;
        }
      }
    }
    return { pass: checks.every((c) => c.ok), checks };
  }
  function compare(s) {
    validate(s);
    const rows = s.cases.map((c) => {
      const before = score(c.before, c.lang, c.rules),
        after = score(c.after, c.lang, c.rules);
      const outcome = before.pass
        ? after.pass
          ? 'Stable'
          : 'Regressed'
        : after.pass
          ? 'Improved'
          : 'Still failing';
      return { id: c.id, lang: c.lang, before, after, outcome };
    });
    const stats = (part) => ({
      total: part.length,
      before: part.filter((r) => r.before.pass).length,
      after: part.filter((r) => r.after.pass).length,
      ...Object.fromEntries(outcomes.map((o) => [o, part.filter((r) => r.outcome === o).length])),
    });
    return {
      version: 1,
      summary: stats(rows),
      languages: Object.fromEntries(
        Object.keys(languages).map((k) => [k, stats(rows.filter((r) => r.lang === k))]),
      ),
      rows,
    };
  }
  return { score, compare, validate, languages, outcomes };
})();
if (typeof module !== 'undefined') module.exports = Lipi;
