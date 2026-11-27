// usage: node cite_check.js <plan.md> <srcDir>
// Checks every `File.js:fn` / `fn_` citation in section 1 of the plan exists in the source tree.
const fs = require('fs'), path = require('path');
const [planPath, dir] = process.argv.slice(2);
const plan = fs.readFileSync(planPath, 'utf8');
const sec = plan.slice(plan.indexOf('## 1.'), plan.indexOf('## 2.'));
const files = fs.readdirSync(dir).filter(f => /\.(js|html)$/.test(f));
const defs = {}; // fn -> [file:line]
const text = {};
files.forEach(f => {
  const t = fs.readFileSync(path.join(dir, f), 'utf8'); text[f] = t;
  t.split(/\r?\n/).forEach((l, i) => {
    let m; const re = /function\s+([A-Za-z_$][\w$]*)\s*\(|(?:var|let|const)\s+([A-Za-z_$][\w$]*)\s*=|\b([A-Za-z_$][\w$]*)\s*:\s*function\b/g;
    while ((m = re.exec(l))) { const n = m[1] || m[2] || m[3]; (defs[n] = defs[n] || []).push(f + ':' + (i + 1)); }
  });
});
const cites = []; // {file, name}
const codeSpans = sec.match(/`[^`]+`/g) || [];
let lastFile = null;
// walk the section in order so bare names after `File.js:fn` inherit the file within the same line
sec.split(/\r?\n/).forEach(line => {
  lastFile = null;
  (line.match(/`[^`]+`/g) || []).forEach(sp => {
    const s = sp.slice(1, -1);
    let m = /^([A-Za-z]+)\.(js|html|json)(?::([A-Za-z_$][\w$*]*))?/.exec(s);
    if (m) { lastFile = m[1] + '.' + m[2]; if (m[3]) cites.push({ file: lastFile, name: m[3] }); return; }
    m = /^([A-Za-z_$][\w$]*_|[a-z]+_[A-Za-z_]+_?)$/.exec(s);
    if (m) cites.push({ file: lastFile, name: m[1] });
  });
});
const seen = new Set(), out = { ok: [], wrongFile: [], missing: [], pattern: [] };
cites.forEach(c => {
  const k = (c.file || '') + ':' + c.name; if (seen.has(k)) return; seen.add(k);
  if (/\*/.test(c.name)) { out.pattern.push(k); return; }
  const d = defs[c.name];
  if (!d) { out.missing.push(k); return; }
  if (c.file && !d.some(x => x.startsWith(c.file + ':'))) out.wrongFile.push(k + ' -> ' + d.join(', '));
  else out.ok.push(k + ' @ ' + d[0]);
});
console.log('checked', seen.size, 'ok', out.ok.length);
console.log('MISSING:\n ' + out.missing.join('\n '));
console.log('WRONG FILE:\n ' + out.wrongFile.join('\n '));
console.log('PATTERN (not checked):\n ' + out.pattern.join('\n '));
fs.writeFileSync(path.join(path.dirname(planPath), '..', 'cite_ok.txt'), out.ok.join('\n'));
