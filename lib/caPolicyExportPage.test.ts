// Run with `npm test`.
// The Conditional Access policies page took its export columns from an array inside the page component, whose "Target Users"
// column wrote a count of ids ("2 targets") instead of who a policy targets (#1408). That column lived inside the React
// component, which `node --test` cannot load, so this test reads the page's source: the page must define no export column
// of its own and must take them from lib/caPolicyExport.ts. The values themselves are tested in caPolicyExport.test.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const readPage = (): string =>
    readFileSync(new URL('../app/conditional-access/policies/page.tsx', import.meta.url), 'utf8');

test('the Conditional Access policies export writes no "N targets" count (#1408)', () => {
    const page = readPage();
    assert.doesNotMatch(page, /\}\s*targets\s*`/);
});

test('the Conditional Access policies page takes its export columns from lib/caPolicyExport.ts (#1408)', () => {
    const page = readPage();
    assert.match(page, /from\s+['"]@\/lib\/caPolicyExport['"]/);
    assert.doesNotMatch(page, /label:\s*['"]Target Users['"]/);
});

test('the Device/App Filters table column reads the filters through lib/caPolicyExport.ts (#1408)', () => {
    const page = readPage();
    assert.match(page, /label:\s*['"]Device\/App Filters['"]/);
    assert.match(page, /caPolicyDeviceFilter\(/);
    assert.match(page, /caPolicyApplicationFilter\(/);
    assert.doesNotMatch(page, /\.(deviceFilter|applicationFilter)\b/);
});
