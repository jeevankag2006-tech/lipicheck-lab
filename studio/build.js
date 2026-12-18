'use strict';
const fs = require('node:fs'),
  path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const data = JSON.stringify(JSON.parse(read('examples/demo.json'))).replaceAll('<', '\\u003c');
const parts = {
  STYLE: read('studio/style.css'),
  ENGINE: read('src/engine.js'),
  APP: read('studio/app.js'),
  DATA: data,
};
const html = read('studio/shell.html').replace(
  /\/\*(STYLE|ENGINE|DATA|APP)\*\//g,
  (_, key) => parts[key],
);
fs.writeFileSync(path.join(root, 'LipiCheck-Studio.html'), html);
