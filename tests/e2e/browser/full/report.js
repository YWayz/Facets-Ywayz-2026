// Turns out/findings.jsonl into a Markdown report grouped by role and severity.  usage: node report.js [outdir] > report.md
const fs = require('fs'); const path = require('path');
const dir = path.resolve(process.argv[2] || path.join(__dirname, 'out'));
const rows = fs.readFileSync(path.join(dir, 'findings.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const fails = rows.filter((r) => r.ok === false); const passes = rows.filter((r) => r.ok === true); const notes = rows.filter((r) => r.ok === null);
const order = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };
const bySuite = {}; rows.forEach((r) => { const s = (bySuite[r.suite] ||= { pass: 0, fail: 0 }); if (r.ok === true) s.pass++; else if (r.ok === false) s.fail++; });
const esc = (s) => String(s || '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
let out = `# Full browser test report\n\n${passes.length} checks passed, ${fails.length} failed, ${notes.length} observations.\n\n## By suite\n\n| Suite | Passed | Failed |\n|---|---|---|\n`;
for (const [s, v] of Object.entries(bySuite)) out += `| ${s} | ${v.pass} | ${v.fail} |\n`;
out += '\n## Failures by role and severity\n';
for (const role of [...new Set(fails.map((f) => f.role))]) {
  out += `\n### ${role}\n\n| Severity | Id | What | Detail |\n|---|---|---|---|\n`;
  fails.filter((f) => f.role === role).sort((a, b) => order[a.sev] - order[b.sev]).forEach((f) => { out += `| ${f.sev} | ${esc(f.id)} | ${esc(f.name)} | ${esc(f.detail)} |\n`; });
}
out += '\n## Observations\n\n| Role | Id | What | Detail |\n|---|---|---|---|\n';
notes.forEach((n) => { out += `| ${n.role} | ${esc(n.id)} | ${esc(n.name)} | ${esc(n.detail)} |\n`; });
console.log(out);
