'use strict';
/**
 * Verify Stellar transaction hashes cited in PR descriptions against Horizon.
 * fetch is injectable so tests never touch the network.
 */
const HORIZON = {
  testnet: 'https://horizon-testnet.stellar.org',
  mainnet: 'https://horizon.stellar.org',
};

function extractTxHashes(text) {
  const seen = new Set();
  for (const m of String(text).matchAll(/\b[0-9a-fA-F]{64}\b/g)) seen.add(m[0].toLowerCase());
  return [...seen];
}

async function verifyTxHash(hash, { fetchFn = fetch, network = 'testnet' } = {}) {
  const base = HORIZON[network];
  if (!base) throw new Error(`Unknown network: ${network} (expected testnet|mainnet)`);
  const url = `${base}/transactions/${hash}`;
  let res;
  try { res = await fetchFn(url, { headers: { accept: 'application/json' } }); }
  catch (err) { return { hash, network, found: false, error: `network error: ${err.message}` }; }
  if (res.status === 404) return { hash, network, found: false };
  if (!res.ok) return { hash, network, found: false, error: `Horizon HTTP ${res.status}` };
  const body = await res.json();
  return {
    hash, network, found: true,
    successful: Boolean(body.successful),
    ledger: body.ledger ?? null,
    createdAt: body.created_at ?? null,
    sourceAccount: body.source_account ?? null,
    feeCharged: body.fee_charged ?? null,
    operationCount: body.operation_count ?? null,
  };
}

async function verifyText(text, opts = {}) {
  const hashes = extractTxHashes(text);
  const results = [];
  for (const h of hashes) results.push(await verifyTxHash(h, opts));
  return { hashes, results,
    summary: { cited: hashes.length, found: results.filter(r => r.found).length,
               successful: results.filter(r => r.found && r.successful).length } };
}

module.exports = { HORIZON, extractTxHashes, verifyTxHash, verifyText };
