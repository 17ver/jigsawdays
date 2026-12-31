// Fail deployment if production database reference leaks into the staging output.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const productionRef = 'ofwaakudifnpnxdnbbjz';
const stagingRef = 'fbahhwksbrweteydvpfn';
const files = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile() && /\.(?:html|js|json|css|webmanifest|txt|map)$/i.test(entry.name))
  .map(entry => join(entry.parentPath, entry.name));
assert(files.length > 0, 'No staging build assets found');
let stagingFound = false;
for (const path of files) {
  const content = readFileSync(path, 'utf8');
  assert(!content.includes(productionRef), 'Production database reference found in ' + path);
  if (content.includes(stagingRef)) stagingFound = true;
}
assert(stagingFound, 'Staging database reference missing');
const index = readFileSync('dist/index.html', 'utf8');
assert(index.includes('noindex,nofollow'), 'Staging noindex is missing');
assert(!index.includes('data-cf-beacon'), 'Production analytics beacon must not run in staging');
console.log('Staging build verified: no production database reference, staging reference present, noindex and analytics isolation verified.');
