'use strict';
/**
 * Soroban / Stellar change classification + heuristic Rust diff checks.
 * All checks are heuristics for triage routing — they flag code for human
 * review, they do not prove a contract is unsafe.
 */
const RULES = [
  ['contracts', p => /(^|\/)contracts?\//.test(p) || /(^|\/)contract\.rs$/.test(p)],
  ['sdk', p => /(^|\/)(sdk|client|bindings?)\//.test(p) || /\.(ts|js|py|go)$/.test(p) && /(^|\/)(src|lib)\//.test(p)],
  ['docs', p => /(^|\/)docs?\//.test(p) || /\.mdx?$/.test(p)],
  ['tests', p => /(^|\/)(tests?|__tests__|spec)\//.test(p) || /(_test|_spec|\.test|\.spec)\.[a-z]+$/.test(p)],
  ['ci', p => p.startsWith('.github/workflows/') || /(^|\/)(Dockerfile|Makefile)$/.test(p)],
];

function classifyPaths(paths) {
  const byLabel = {};
  for (const raw of paths || []) {
    const p = String(raw).replace(/^\.\//, '');
    for (const [label, test] of RULES) {
      if (test(p)) (byLabel[label] ||= []).push(p);
    }
    // Rust files outside contracts/ still deserve contract-aware eyes.
    if (/\.rs$/.test(p) && !byLabel.contracts?.includes(p)) (byLabel.contracts ||= []).push(p);
  }
  return { labels: Object.keys(byLabel).sort(), byLabel };
}

const RUST_PATTERNS = [
  { id: 'unwrap-in-contract', severity: 'medium', re: /\.unwrap\(\)/,
    message: '.unwrap() in contract code panics on failure; prefer explicit error handling (Result / panic_with_error!).' },
  { id: 'expect-in-contract', severity: 'medium', re: /\.expect\(/,
    message: '.expect() panics with a message; prefer typed contract errors.' },
  { id: 'panic-macro', severity: 'low', re: /\bpanic!\(/,
    message: 'panic!() in contract code; prefer panic_with_error! with a defined error.' },
  { id: 'unsafe-block', severity: 'high', re: /\bunsafe\s*\{/,
    message: 'unsafe block in contract code needs careful human review.' },
  { id: 'cross-contract-invoke', severity: 'medium', re: /invoke_contract/,
    message: 'Cross-contract invocation: verify the callee address is trusted/validated.' },
];

/** Heuristic checks over added Rust lines in a unified diff. */
function analyzeRustDiff(diff) {
  const findings = [];
  let file = null, newLine = 0;
  const addedByFile = new Map();
  for (const line of String(diff).split(/\r?\n/)) {
    if (line.startsWith('+++ ')) {
      const p = line.slice(4).trim();
      file = p === '/dev/null' ? null : p.replace(/^b\//, '');
    } else if (line.startsWith('@@')) {
      const m = line.match(/\+(\d+)/); newLine = m ? parseInt(m[1], 10) - 1 : 0;
    } else if (line.startsWith('+') && !line.startsWith('+++')) {
      newLine += 1;
      if (!file || !file.endsWith('.rs')) continue;
      const code = line.slice(1);
      if (!addedByFile.has(file)) addedByFile.set(file, []);
      addedByFile.get(file).push({ line: newLine, code });
      for (const pat of RUST_PATTERNS) {
        if (pat.re.test(code)) findings.push({ type: pat.id, severity: pat.severity, file, line: newLine, message: pat.message });
      }
    } else if (!line.startsWith('-')) newLine += 1;
  }
  // Missing require_auth hint: state-changing-looking added code with no
  // require_auth anywhere in the same file's added lines.
  for (const [f, lines] of addedByFile) {
    const joined = lines.map(l => l.code).join('\n');
    const mutates = /storage\(\)\.(persistent|instance|temporary)\(\)\.set|token::Client|\.transfer\(/.test(joined);
    if (mutates && !/require_auth/.test(joined)) {
      findings.push({ type: 'missing-require-auth-hint', severity: 'high', file: f,
        line: lines[0].line,
        message: 'Added code mutates storage or transfers tokens but no require_auth() appears in the added lines. Verify authorization is enforced (heuristic — it may exist in unchanged code).' });
    }
  }
  return findings;
}

function classifyChanges({ paths = [], diff = '' } = {}) {
  const { labels, byLabel } = classifyPaths(paths);
  return { labels, byLabel, rustFindings: diff ? analyzeRustDiff(diff) : [] };
}

module.exports = { classifyPaths, analyzeRustDiff, classifyChanges };
