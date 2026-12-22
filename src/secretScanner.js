'use strict';
/**
 * Stellar secret-seed scanner.
 *
 * A Stellar secret seed is a StrKey: 56 base32 characters (RFC 4648,
 * alphabet A-Z2-7, no padding) encoding 35 bytes:
 *   1 version byte (0x90 = 18 << 3 for secret seeds, hence the "S" prefix)
 *   32 bytes of seed material
 *   2 bytes CRC16-XModem checksum (little-endian) over version+seed
 *
 * We validate length, charset, version byte AND checksum, so random
 * 56-char strings starting with S are not flagged. Findings are always
 * redacted: the full seed never appears in output.
 */
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const SEED_RE = /\bS[A-Z2-7]{55}\b/g;
const VERSION_SECRET_SEED = 0x90;

function base32Decode(str) {
  let bits = 0, value = 0;
  const out = [];
  for (const ch of str) {
    const idx = BASE32.indexOf(ch);
    if (idx === -1) return null;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 0xff); bits -= 8; }
  }
  return Buffer.from(out);
}

function crc16Xmodem(buf) {
  let crc = 0x0000;
  for (const byte of buf) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc;
}

function isValidStellarSecretSeed(candidate) {
  if (typeof candidate !== 'string' || candidate.length !== 56) return false;
  if (!/^S[A-Z2-7]{55}$/.test(candidate)) return false;
  const raw = base32Decode(candidate);
  if (!raw || raw.length !== 35) return false;
  if (raw[0] !== VERSION_SECRET_SEED) return false;
  const expected = crc16Xmodem(raw.subarray(0, 33));
  const actual = raw[33] | (raw[34] << 8); // little-endian
  return expected === actual;
}

function redact(seed) {
  return `${seed.slice(0, 4)}…${seed.slice(-4)} (redacted, ${seed.length} chars)`;
}

/** Scan plain text. Returns findings with 1-based line numbers. */
function scanText(text, { file = null } = {}) {
  const findings = [];
  String(text).split(/\r?\n/).forEach((line, i) => {
    for (const match of line.matchAll(SEED_RE)) {
      if (!isValidStellarSecretSeed(match[0])) continue;
      findings.push({
        type: 'stellar-secret-seed', severity: 'critical', file, line: i + 1,
        redacted: redact(match[0]),
        message: 'Hardcoded Stellar secret seed detected. Rotate this key immediately; never commit secret seeds.',
      });
    }
  });
  return findings;
}

/** Scan a unified diff: only added lines, tracking the target file. */
function scanDiff(diff) {
  const findings = [];
  let file = null;
  let newLine = 0;
  for (const line of String(diff).split(/\r?\n/)) {
    if (line.startsWith('+++ ')) {
      const p = line.slice(4).trim();
      file = p === '/dev/null' ? null : p.replace(/^b\//, '');
    } else if (line.startsWith('@@')) {
      const m = line.match(/\+(\d+)/);
      newLine = m ? parseInt(m[1], 10) - 1 : 0;
    } else if (line.startsWith('+') && !line.startsWith('+++')) {
      newLine += 1;
      for (const f of scanText(line.slice(1), { file })) findings.push({ ...f, line: newLine });
    } else if (!line.startsWith('-')) {
      newLine += 1;
    }
  }
  return findings;
}

module.exports = { isValidStellarSecretSeed, scanText, scanDiff, redact, crc16Xmodem, base32Decode };
