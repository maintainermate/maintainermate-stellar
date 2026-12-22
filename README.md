# maintainermate-stellar

[![CI](https://github.com/maintainermate/maintainermate-stellar/actions/workflows/ci.yml/badge.svg)](https://github.com/maintainermate/maintainermate-stellar/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

**Stellar-native triage for GitHub maintainers.** Part of [MaintainerMate](https://github.com/maintainermate/maintainermate), the open-source PR/issue triage engine. This package gives Stellar and Soroban maintainers checks that understand their stack:

1. **Secret-seed scanner** — flags hardcoded Stellar secret seeds (`S…`) in text or diffs. Validation is real StrKey validation (length, base32 charset, version byte `0x90`, CRC16-XModem checksum), so random 56-character strings are not flagged. Findings are always redacted.
2. **Soroban change classifier** — labels changed paths (`contracts`, `sdk`, `docs`, `tests`, `ci`) and runs heuristic Rust checks on added lines: `.unwrap()`/`.expect()`/`panic!` in contract code, `unsafe` blocks, cross-contract `invoke_contract`, and a *missing `require_auth` hint* when added code mutates storage or transfers tokens with no `require_auth()` in the added lines.
3. **Horizon tx verifier** — extracts transaction hashes cited in PR descriptions and verifies them against Horizon testnet (or mainnet), reporting found / successful / ledger. Contributors often claim "tested on testnet, tx: …" — this checks the claim.

> All checks are heuristics for triage routing. They flag code for human review; they do not prove a contract is safe or unsafe.

## Install

Node 20+, zero dependencies.

```bash
git clone https://github.com/maintainermate/maintainermate-stellar.git
cd maintainermate-stellar
npm test
```

## CLI usage

```bash
# Scan a file (or a unified diff) for hardcoded secret seeds. Exit 1 if found.
node bin/cli.js scan path/to/file.js
git diff | node bin/cli.js scan -

# Label changed paths
node bin/cli.js classify contracts/token/src/lib.rs docs/guide.md .github/workflows/ci.yml

# Classify a diff + heuristic Rust contract checks
git diff > /tmp/pr.diff && node bin/cli.js classify --diff /tmp/pr.diff

# Verify tx hashes cited in a PR description against Horizon testnet
node bin/cli.js verify pr-body.md        # add --mainnet for mainnet
```

Example output (`scan`):

```json
{
  "command": "scan",
  "findings": [
    {
      "type": "stellar-secret-seed",
      "severity": "critical",
      "file": "src/pay.js",
      "line": 2,
      "redacted": "SAAA…AAAA (redacted, 56 chars)",
      "message": "Hardcoded Stellar secret seed detected. Rotate this key immediately; never commit secret seeds."
    }
  ]
}
```

Example output (`verify`):

```json
{
  "command": "verify",
  "network": "testnet",
  "summary": { "cited": 1, "found": 1, "successful": 1 },
  "results": [
    { "hash": "…64 hex…", "network": "testnet", "found": true,
      "successful": true, "ledger": 12345, "operationCount": 1 }
  ]
}
```

## Library usage

```js
const { scanDiff, classifyChanges, verifyText } = require('maintainermate-stellar');

const findings = scanDiff(diffText);                       // secret seeds in added lines
const { labels, rustFindings } = classifyChanges({ paths, diff: diffText });
const report = await verifyText(prBody);                   // Horizon testnet by default
```

`verifyText`/`verifyTxHash` accept an injectable `fetchFn` and `network: 'testnet' | 'mainnet'`, so tests never touch the network.

## Architecture

```
src/secretScanner.js  StrKey validation (base32 + version + CRC16), text/diff scanning, redaction
src/classify.js       path → label rules; heuristic Rust diff analysis
src/horizon.js        tx-hash extraction; Horizon verification (injectable fetch)
bin/cli.js            scan | classify | verify subcommands, JSON output, CI-friendly exit codes
test/                 node:test suites for all three modules
```

## Roadmap

Tracked in [issues](https://github.com/maintainermate/maintainermate-stellar/issues), including: mainnet/muxed-account handling, Soroban storage TTL pattern checks, config-file support, and wiring these checks into [maintainermate-action](https://github.com/maintainermate/maintainermate-action) so Stellar repos get them on every PR.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Issues labelled `good first issue` are a great start. Please read the [Code of Conduct](CODE_OF_CONDUCT.md); security reports go through [SECURITY.md](SECURITY.md).

Maintained by Naajih Siraj (Kaduna, Nigeria). MIT licensed.
