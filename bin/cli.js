#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const { scanText, scanDiff, classifyChanges, verifyText } = require('../src');

function readInput(arg) {
  if (!arg || arg === '-') return fs.readFileSync(0, 'utf8');
  return fs.readFileSync(arg, 'utf8');
}
const looksLikeDiff = t => /^(diff --git |\+\+\+ |@@ )/m.test(t);

async function main(argv) {
  const [cmd, ...rest] = argv;
  if (cmd === 'scan') {
    const text = readInput(rest[0]);
    const findings = looksLikeDiff(text) ? scanDiff(text) : scanText(text, { file: rest[0] || null });
    console.log(JSON.stringify({ command: 'scan', findings }, null, 2));
    return findings.length ? 1 : 0;
  }
  if (cmd === 'classify') {
    // classify <path...>  |  classify --diff <file>
    if (rest[0] === '--diff') {
      const diff = readInput(rest[1]);
      const paths = [...diff.matchAll(/^\+\+\+ b\/(.+)$/gm)].map(m => m[1]);
      console.log(JSON.stringify({ command: 'classify', ...classifyChanges({ paths, diff }) }, null, 2));
    } else {
      console.log(JSON.stringify({ command: 'classify', ...classifyChanges({ paths: rest }) }, null, 2));
    }
    return 0;
  }
  if (cmd === 'verify') {
    const network = rest.includes('--mainnet') ? 'mainnet' : 'testnet';
    const file = rest.find(a => !a.startsWith('--'));
    const out = await verifyText(readInput(file), { network });
    console.log(JSON.stringify({ command: 'verify', network, ...out }, null, 2));
    return out.summary.cited && out.summary.found < out.summary.cited ? 1 : 0;
  }
  console.error('Usage: maintainermate-stellar <scan|classify|verify> [file|-] [--mainnet]\n' +
    '  scan [file]            flag hardcoded Stellar secret seeds (text or unified diff)\n' +
    '  classify <path...>     label changed paths (contracts/sdk/docs/tests/ci)\n' +
    '  classify --diff file   classify + heuristic Rust contract checks\n' +
    '  verify [file]          verify tx hashes cited in text against Horizon testnet');
  return 2;
}
if (require.main === module) main(process.argv.slice(2)).then(c => process.exit(c));
module.exports = { main };
