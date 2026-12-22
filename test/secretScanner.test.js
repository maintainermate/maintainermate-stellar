'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { isValidStellarSecretSeed, scanText, scanDiff, crc16Xmodem } = require('../src/secretScanner');

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function base32Encode(buf) {
  let bits = 0, value = 0, out = '';
  for (const byte of buf) {
    value = (value << 8) | byte; bits += 8;
    while (bits >= 5) { out += BASE32[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += BASE32[(value << (5 - bits)) & 31];
  return out;
}
/** Build a structurally valid (throwaway) secret seed for tests. */
function makeSeed(fill = 7) {
  const payload = Buffer.concat([Buffer.from([0x90]), Buffer.alloc(32, fill)]);
  const crc = crc16Xmodem(payload);
  return base32Encode(Buffer.concat([payload, Buffer.from([crc & 0xff, crc >> 8])]));
}

test('generated seed is a valid StrKey secret seed', () => {
  const seed = makeSeed();
  assert.equal(seed.length, 56);
  assert.ok(seed.startsWith('S'));
  assert.equal(isValidStellarSecretSeed(seed), true);
});
test('corrupted checksum is rejected', () => {
  const seed = makeSeed();
  const bad = seed.slice(0, 55) + (seed[55] === 'A' ? 'B' : 'A');
  assert.equal(isValidStellarSecretSeed(bad), false);
});
test('public keys (G...) and random S strings are rejected', () => {
  assert.equal(isValidStellarSecretSeed('G' + 'A'.repeat(55)), false);
  assert.equal(isValidStellarSecretSeed('S' + 'A'.repeat(55)), false);
  assert.equal(isValidStellarSecretSeed('S123'), false);
  assert.equal(isValidStellarSecretSeed(null), false);
});
test('scanText finds seed, redacts it, reports line', () => {
  const seed = makeSeed(9);
  const findings = scanText(`line one\nconst key = "${seed}";\n`);
  assert.equal(findings.length, 1);
  assert.equal(findings[0].line, 2);
  assert.equal(findings[0].severity, 'critical');
  assert.ok(!JSON.stringify(findings).includes(seed));
});
test('scanDiff only flags added lines with file + new line number', () => {
  const seed = makeSeed(3);
  const diff = [
    'diff --git a/src/pay.js b/src/pay.js', '--- a/src/pay.js', '+++ b/src/pay.js',
    '@@ -1,2 +1,3 @@', ' const a = 1;', `+const k = "${seed}";`, ` const old = "${makeSeed(4)}";`,
  ].join('\n');
  const findings = scanDiff(diff);
  assert.equal(findings.length, 1);
  assert.equal(findings[0].file, 'src/pay.js');
  assert.equal(findings[0].line, 2);
});
