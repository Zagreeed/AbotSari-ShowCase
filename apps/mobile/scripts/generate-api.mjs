import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import openapiTS, { astToString } from 'openapi-typescript';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const contractPath = resolve(projectRoot, '../../contracts/openapi.json');
const outputPath = resolve(projectRoot, 'src/generated/api.ts');
const methods = [
  'get',
  'put',
  'post',
  'delete',
  'options',
  'head',
  'patch',
  'trace',
];

const contract = JSON.parse(await readFile(contractPath, 'utf8'));
const operations = [];

for (const [path, pathItem] of Object.entries(contract.paths ?? {})) {
  for (const method of methods) {
    const operation = pathItem[method];
    if (operation?.operationId) {
      operations.push({ method, operation, path });
    }
  }
}

const operationIdCounts = new Map();
for (const { operation } of operations) {
  operationIdCounts.set(
    operation.operationId,
    (operationIdCounts.get(operation.operationId) ?? 0) + 1,
  );
}

for (const { method, operation, path } of operations) {
  if (operationIdCounts.get(operation.operationId) > 1) {
    const suffix = `${method}.${path}`
      .replace(/[^a-zA-Z0-9]+/g, '.')
      .replace(/^\.|\.$/g, '');
    operation.operationId = `${operation.operationId}.${suffix}`;
  }
}

const generated = astToString(await openapiTS(contract));

if (process.argv.includes('--check')) {
  const current = await readFile(outputPath, 'utf8').catch(() => '');
  if (current !== generated) {
    console.error('Generated API types are stale. Run npm run api:generate.');
    process.exitCode = 1;
  } else {
    console.log('Generated API types match contracts/openapi.json.');
  }
} else {
  await writeFile(outputPath, generated, 'utf8');
  console.log('Generated src/generated/api.ts from contracts/openapi.json.');
}
