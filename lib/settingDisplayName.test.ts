// Run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GENERIC_GROUP_COLLECTION_NAME, isGenericGroupCollectionName } from './settingDisplayName.ts';

test('the generic root collection name is recognised, ignoring case and whitespace', () => {
    assert.equal(isGenericGroupCollectionName(GENERIC_GROUP_COLLECTION_NAME), true);
    assert.equal(isGenericGroupCollectionName('  top level setting group collection '), true);
    assert.equal(isGenericGroupCollectionName('Firewall'), false);
    assert.equal(isGenericGroupCollectionName(''), false);
    assert.equal(isGenericGroupCollectionName(null), false);
    assert.equal(isGenericGroupCollectionName(undefined), false);
});
