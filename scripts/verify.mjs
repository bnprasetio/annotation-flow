// End-to-end verification:
//   1. extract each model's code verbatim from its RESPONSE.md
//   2. run the full test suite against reference, model_a and model_b
//   3. check the human grading is consistent with the test evidence
//   4. write the final annotation record to annotation/annotation.jsonl
import { execSync, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const read = (p) => readFileSync(p, 'utf8');
const VARIANTS = ['reference', 'model_a', 'model_b'];
const problems = [];
const check = (ok, msg) => { if (!ok) problems.push(msg); };

execSync('node scripts/extract.mjs', { stdio: 'inherit' });

// 2. Run tests per variant; failures are expected for the model responses.
mkdirSync('annotation/results', { recursive: true });
const results = {};
for (const v of VARIANTS) {
  const out = `annotation/results/${v}.json`;
  spawnSync('npx', ['vitest', 'run', '--reporter=json', `--outputFile=${out}`], {
    env: { ...process.env, VARIANT: v },
    stdio: 'ignore',
  });
  const report = JSON.parse(read(out));
  const passed = [], failed = [];
  for (const file of report.testResults) {
    for (const t of file.assertionResults) {
      const id = t.title.split(' ')[0];
      (t.status === 'passed' ? passed : failed).push(id);
    }
  }
  results[v] = { total: passed.length + failed.length, passed: passed.sort(), failed: failed.sort() };
  console.log(`${v.padEnd(10)} ${passed.length}/${results[v].total} passed${failed.length ? `  (failed: ${failed.join(', ')})` : ''}`);
}

// 3. Consistency checks between grading and evidence.
const g = JSON.parse(read('annotation/grading.json'));
const capMax = { critical_security: 1, unsafe_claim: 2, explicit_requirement: 3 };
const verdictFor = (o) => (o >= 5 ? 'accept' : o === 4 ? 'accept_minor_edits' : o === 3 ? 'accept_with_fixes' : 'reject');

check(results.reference.failed.length === 0, `reference must pass every test, failed: ${results.reference.failed}`);
for (const r of g.responses) {
  for (const [dim, s] of Object.entries(r.scores)) check(Number.isInteger(s) && s >= 1 && s <= 5, `${r.response_id}.${dim} out of range`);
  for (const c of r.caps_applied) check(r.overall <= capMax[c], `${r.response_id}: overall ${r.overall} violates cap ${c}`);
  check(r.verdict === verdictFor(r.overall), `${r.response_id}: verdict ${r.verdict} does not match overall ${r.overall}`);
  for (const issue of r.issues) {
    for (const t of issue.tests) {
      check(results[r.response_id].failed.includes(t), `${r.response_id} ${issue.id} cites test ${t}, but that test did not fail`);
    }
  }
  // Every failing test must be explained by at least one issue.
  const cited = new Set(r.issues.flatMap((i) => i.tests));
  for (const t of results[r.response_id].failed) check(cited.has(t), `${r.response_id}: failing test ${t} is not cited by any issue`);
}
check(
  JSON.stringify([...g.ranking].sort()) === JSON.stringify(g.responses.map((r) => r.response_id).sort()),
  'ranking must list every response exactly once',
);

if (problems.length) {
  console.error('\nGrading is inconsistent with the evidence:\n- ' + problems.join('\n- '));
  process.exit(1);
}

// 4. Build the JSONL record.
const promptMd = read('task/PROMPT.md');
const promptSection = promptMd.split('## Prompt given to the model')[1].split('\nAttached context')[0];
const prompt = promptSection
  .split('\n')
  .filter((l) => l.startsWith('>'))
  .map((l) => l.replace(/^> ?/, ''))
  .join('\n')
  .trim();

const record = {
  ...g,
  prompt,
  context_files: {
    'schema.sql': read('task/context/schema.sql'),
    'InvoiceSearchBar.tsx': read('task/context/InvoiceSearchBar.tsx'),
  },
  responses: g.responses.map((r) => ({
    ...r,
    response_text: read(`responses/${r.response_id}/RESPONSE.md`),
    test_results: results[r.response_id],
  })),
  reference_solution: {
    files: {
      'migration.sql': read('reference/migration.sql'),
      'useInvoiceSearch.ts': read('reference/useInvoiceSearch.ts'),
    },
    explanation: read('reference/EXPLANATION.md'),
    test_results: results.reference,
  },
  verification: {
    environment: 'Node 22, Vitest, PGlite (PostgreSQL compiled to WASM) with Supabase roles, auth.uid() and default grants emulated in tests/supabase-bootstrap.sql. No Docker or network needed.',
    commands: ['npm ci', 'npm run verify'],
    test_files: ['tests/search_invoices.db.test.ts', 'tests/useInvoiceSearch.hook.test.tsx'],
    verified_at: new Date().toISOString().slice(0, 10),
  },
};

writeFileSync('annotation/annotation.jsonl', JSON.stringify(record) + '\n');
console.log('\nGrading consistent with test evidence. Wrote annotation/annotation.jsonl');
