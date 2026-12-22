'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { extractTxHashes, verifyTxHash, verifyText } = require('../src/horizon');

const HASH = 'a'.repeat(64);
test('extractTxHashes dedupes and lowercases', () => {
  assert.deepEqual(extractTxHashes(`tx ${HASH} again ${HASH.toUpperCase()} short abc`), [HASH]);
});
test('verifyTxHash reports found/successful/ledger via injected fetch', async () => {
  const fetchFn = async url => {
    assert.equal(url, `https://horizon-testnet.stellar.org/transactions/${HASH}`);
    return { ok: true, status: 200, json: async () => ({
      successful: true, ledger: 12345, created_at: '2026-12-22T00:00:00Z',
      source_account: 'GABC', fee_charged: '100', operation_count: 1 }) };
  };
  const r = await verifyTxHash(HASH, { fetchFn });
  assert.equal(r.found, true); assert.equal(r.successful, true); assert.equal(r.ledger, 12345);
});
test('404 means not found; network error is reported, not thrown', async () => {
  const nf = await verifyTxHash(HASH, { fetchFn: async () => ({ ok: false, status: 404 }) });
  assert.equal(nf.found, false);
  const err = await verifyTxHash(HASH, { fetchFn: async () => { throw new Error('down'); } });
  assert.equal(err.found, false); assert.match(err.error, /down/);
});
test('verifyText summarises cited/found/successful', async () => {
  const fetchFn = async url => url.includes(HASH)
    ? { ok: true, status: 200, json: async () => ({ successful: false, ledger: 9 }) }
    : { ok: false, status: 404 };
  const out = await verifyText(`see ${HASH} and ${'b'.repeat(64)}`, { fetchFn });
  assert.deepEqual(out.summary, { cited: 2, found: 1, successful: 0 });
});
