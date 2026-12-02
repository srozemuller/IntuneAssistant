// Run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupSettingsByPolicy, policyKeyOf, readStoredSettingsViewMode, isPolicyGroupRow } from './policySettingsView.ts';

const row = (source: string, policyId: string, settingName: string, status = 'ok', isAssigned = false) => ({
    _id: `${source}-${policyId}-${settingName}`,
    id: `${source}:${policyId}`,
    source,
    policyId,
    policyName: `Contoso ${policyId}`,
    platform: 'windows10',
    isAssigned,
    status,
    settingName,
    settingDisplayName: settingName,
    settingValue: 'x',
    settingId: `${settingName}-id`,
    childSettingInfo: [{ name: 'c', value: 'v', children: null }],
    conflictPeers: [{ policyId: 'other' }],
});

test('one group per source and policy, in first-seen order, with the counts', () => {
    const groups = groupSettingsByPolicy([
        row('deviceconfig', 'p2', 'A'),
        row('catalog', 'p1', 'B', 'conflict', true),
        row('deviceconfig', 'p2', 'C', 'duplicate'),
        row('catalog', 'p2', 'D'),
        row('catalog', 'p1', 'E', 'conflict'),
    ]);

    assert.deepEqual(groups.map(g => g.__key), ['deviceconfig:p2', 'catalog:p1', 'catalog:p2']);
    assert.deepEqual(groups.map(g => g.settingCount), [2, 2, 1]);
    assert.equal(groups[1].conflictCount, 2);
    assert.equal(groups[0].duplicateCount, 1);
    assert.equal(groups[1].isAssigned, true, 'assigned when any setting row is');
    assert.equal(groups[0].isAssigned, false);
    assert.deepEqual(groups[0].settings.map(s => s.settingName), ['A', 'C']);
});

test('a group row keeps the policy-level fields and blanks the setting-level ones', () => {
    const [group] = groupSettingsByPolicy([row('catalog', 'p1', 'B', 'conflict')]);

    assert.equal(group.id, 'catalog:p1');
    assert.equal(group._id, 'catalog:p1');
    assert.equal(group.policyName, 'Contoso p1');
    assert.equal(group.platform, 'windows10');
    assert.equal(group.settingName, '');
    assert.equal(group.settingDisplayName, '');
    assert.equal(group.settingValue, '');
    assert.equal(group.settingId, undefined);
    assert.equal(group.childSettingInfo, null);
    assert.equal(group.status, 'ok');
    assert.deepEqual(group.conflictPeers, []);
    assert.equal(isPolicyGroupRow(group), true);
    assert.equal(isPolicyGroupRow(row('catalog', 'p1', 'B')), false);
});

test('the policy key is source and id', () => {
    assert.equal(policyKeyOf({ source: 'catalog', policyId: '00000000-0000-0000-0000-000000001260' }), 'catalog:00000000-0000-0000-0000-000000001260');
});

test('the stored view falls back to flat', () => {
    assert.equal(readStoredSettingsViewMode({ getItem: () => 'byPolicy' }), 'byPolicy');
    assert.equal(readStoredSettingsViewMode({ getItem: () => 'flat' }), 'flat');
    assert.equal(readStoredSettingsViewMode({ getItem: () => 'grouped' }), 'flat', 'an unknown value');
    assert.equal(readStoredSettingsViewMode({ getItem: () => null }), 'flat');
    assert.equal(readStoredSettingsViewMode(null), 'flat', 'no storage');
    assert.equal(readStoredSettingsViewMode(undefined), 'flat');
    assert.equal(readStoredSettingsViewMode({ getItem: () => { throw new Error('denied'); } }), 'flat', 'a storage that throws');
});
