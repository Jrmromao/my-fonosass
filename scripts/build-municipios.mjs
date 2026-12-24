#!/usr/bin/env node
// Builds lib/geo/municipios.json from the IBGE localidades API (public data).
//
//   node scripts/build-municipios.mjs            # downloads from IBGE
//   node scripts/build-municipios.mjs file.json  # uses a saved response
//
// Output: { "SC": [[4205407, "Florianópolis"], ...], ... }, cities sorted by
// name (pt-BR). Re-run when IBGE creates or renames a municipality.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const SOURCE =
  'https://servicodados.ibge.gov.br/api/v1/localidades/municipios?view=nivelado';
const OUT = path.join(process.cwd(), 'lib', 'geo', 'municipios.json');

async function load() {
  const file = process.argv[2];
  if (file) return JSON.parse(await readFile(file, 'utf8'));
  const res = await fetch(SOURCE, { signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`IBGE respondeu ${res.status}`);
  return res.json();
}

const rows = await load();
const byUf = {};
for (const row of rows) {
  const uf = row['UF-sigla'];
  const code = row['municipio-id'];
  const name = row['municipio-nome'];
  if (!uf || !code || !name) throw new Error('Linha do IBGE sem UF/código/nome');
  (byUf[uf] ??= []).push([code, name]);
}

const collator = new Intl.Collator('pt-BR');
const sorted = Object.fromEntries(
  Object.keys(byUf)
    .sort()
    .map((uf) => [uf, byUf[uf].sort((a, b) => collator.compare(a[1], b[1]))])
);

await writeFile(OUT, JSON.stringify(sorted) + '\n');
const total = Object.values(sorted).reduce((n, list) => n + list.length, 0);
console.log(`${total} municípios em ${Object.keys(sorted).length} UFs -> ${OUT}`);
