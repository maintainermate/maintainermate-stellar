'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { classifyPaths, analyzeRustDiff, classifyChanges } = require('../src/classify');

test('classifyPaths labels contracts/sdk/docs/tests/ci', () => {
  const { labels, byLabel } = classifyPaths([
    'contracts/token/src/lib.rs', 'sdk/src/client.ts', 'docs/guide.md',
    'contracts/token/tests/test.rs', '.github/workflows/ci.yml', 'README.md',
  ]);
  assert.deepEqual(labels, ['ci', 'contracts', 'docs', 'sdk', 'tests']);
  assert.ok(byLabel.contracts.includes('contracts/token/src/lib.rs'));
});
test('analyzeRustDiff flags unwrap and missing require_auth', () => {
  const diff = [
    '+++ b/contracts/vault/src/lib.rs', '@@ -1,1 +1,4 @@',
    '+pub fn withdraw(env: Env, amount: i128) {',
    '+    let bal: i128 = env.storage().persistent().get(&KEY).unwrap();',
    '+    env.storage().persistent().set(&KEY, &(bal - amount));', '+}',
  ].join('\n');
  const types = analyzeRustDiff(diff).map(f => f.type);
  assert.ok(types.includes('unwrap-in-contract'));
  assert.ok(types.includes('missing-require-auth-hint'));
});
test('require_auth present suppresses the auth hint', () => {
  const diff = [
    '+++ b/contracts/vault/src/lib.rs', '@@ -1,1 +1,3 @@',
    '+    user.require_auth();',
    '+    env.storage().persistent().set(&KEY, &1);',
  ].join('\n');
  assert.ok(!analyzeRustDiff(diff).some(f => f.type === 'missing-require-auth-hint'));
});
test('non-Rust diffs produce no Rust findings', () => {
  const diff = '+++ b/src/app.js\n@@ -1 +1 @@\n+const x = y.unwrap();';
  assert.deepEqual(analyzeRustDiff(diff), []);
});
test('classifyChanges combines labels and findings', () => {
  const out = classifyChanges({ paths: ['contracts/a/src/lib.rs'], diff: '' });
  assert.deepEqual(out.labels, ['contracts']);
  assert.deepEqual(out.rustFindings, []);
});
