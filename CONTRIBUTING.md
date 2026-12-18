# Contributing

Start with one small example that exposes a missed mistake or a false alarm. Include expected and observed results. Use invented messages and identifiers. Indicate whether a fluent speaker reviewed any translated text.

1. Create a branch and make a focused change.
2. Add a failing test to tests/lab.test.js, then implement the change in src.
3. Run `node --test`. Update the documented example counts when changing the synthetic suite.
4. Run `node studio/build.js` and include the rebuilt HTML if it changed. Avoid editing generated HTML directly.
5. Open Studio, filter by Kannada, edit a reply, save the suite, and import it again. Check both mobile and desktop layouts.

A new language needs a script heuristic, an explicit language code, an editor option, example pairs, and tests for mixed scripts and missing data. Describe cases the heuristic cannot handle. Preserve offline operation and keep live requests opt-in. Explain AI-assisted changes and their verification in your pull request.
