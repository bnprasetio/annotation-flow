// Extracts the code from each model's RESPONSE.md, word for word, into
// files the test suite can run. The code under test is exactly what the
// model wrote; nothing is fixed or reformatted.
import { readFileSync, writeFileSync } from 'node:fs';

for (const variant of ['model_a', 'model_b']) {
  const dir = `responses/${variant}`;
  const md = readFileSync(`${dir}/RESPONSE.md`, 'utf8');
  const block = (lang) => {
    const m = md.match(new RegExp('```' + lang + '\\n([\\s\\S]*?)```'));
    if (!m) throw new Error(`${variant}: no \`\`\`${lang} block found`);
    return m[1];
  };
  const banner = (c) => `${c} Extracted verbatim from ${dir}/RESPONSE.md by scripts/extract.mjs. Do not edit.\n`;
  writeFileSync(`${dir}/migration.sql`, banner('--') + block('sql'));
  writeFileSync(`${dir}/useInvoiceSearch.ts`, banner('//') + block('ts'));
  console.log(`extracted ${dir}`);
}
