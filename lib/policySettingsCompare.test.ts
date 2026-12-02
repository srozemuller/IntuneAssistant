// Run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareAssignments, compareSettings, compareValue, settingCompareKey, targetOf, type CompareSettingInput } from './policySettingsCompare.ts';

const A = 'catalog:00000000-0000-0000-0000-000000001270';
const B = 'catalog:00000000-0000-0000-0000-000000001271';
const C = 'deviceconfig:00000000-0000-0000-0000-000000001272';
const policies = [{ key: A }, { key: B }];

const setting = (policyKey: string, settingName: string, settingValue: string, extra: Partial<CompareSettingInput> = {}): CompareSettingInput => ({
    policyKey, source: policyKey.split(':')[0], settingName, settingValue, ...extra,
});

test('keys per source', () => {
    assert.equal(settingCompareKey({ source: 'catalog', settingId: 'Vendor_MSFT_Firewall_X', settingName: 'X' }), 'vendor_msft_firewall_x');
    assert.equal(settingCompareKey({ source: 'catalog', settingId: null, settingName: 'Named' }), 'named');
    assert.equal(settingCompareKey({ source: 'deviceconfig', omaUri: ' ./Vendor/MSFT/A ', settingName: 'A' }), './vendor/msft/a');
    assert.equal(settingCompareKey({ source: 'deviceconfig', omaUri: '', settingName: 'FirewallRules' }), 'firewallrules');
    assert.equal(settingCompareKey({ source: 'grouppolicy', settingName: 'Turn off X' }), 'turn off x');
    assert.equal(settingCompareKey({ source: 'compliance', settingName: 'Non-compliance action: block' }), 'non-compliance action: block');
});

test('the catalog option id wins over the shown value; an encrypted value has none', () => {
    assert.equal(compareValue({ source: 'catalog', settingValue: 'Enabled', settingValueId: 'X_1' }), 'x_1');
    assert.equal(compareValue({ source: 'deviceconfig', settingValue: ' True ', settingValueId: 'ignored' }), 'true');
    assert.equal(compareValue({ source: 'deviceconfig', settingValue: '(encrypted)', isEncrypted: true }), null);
});

test('same, different, partial and not comparable', () => {
    const rows = compareSettings(policies, [
        setting(A, 'Enable Firewall', 'True', { settingId: 'fw', settingValueId: 'fw_1' }),
        setting(B, 'Enable Firewall', 'Yes', { settingId: 'fw', settingValueId: 'fw_1' }),
        setting(A, 'Stealth', 'True', { settingId: 'st' }),
        setting(B, 'Stealth', 'False', { settingId: 'st' }),
        setting(A, 'Only A', 'x', { settingId: 'oa' }),
        setting(A, 'Secret', '(encrypted)', { settingId: 'sec', isEncrypted: true }),
        setting(B, 'Secret', 'plain', { settingId: 'sec' }),
        setting(C, 'Ignored', 'not selected'),
    ]);

    const status = Object.fromEntries(rows.map(r => [r.label, r.status]));
    assert.deepEqual(status, { 'Enable Firewall': 'same', Stealth: 'different', 'Only A': 'partial', Secret: 'notComparable' });
    assert.deepEqual(rows.map(r => r.status), ['different', 'partial', 'notComparable', 'same'], 'sorted by status');
    assert.equal(rows.find(r => r.label === 'Only A')?.cells[B], null);
});

test('settings line up per source, and values of one key within one policy are joined', () => {
    const rows = compareSettings([{ key: A }, { key: C }], [
        setting(A, 'Same name', '1'),
        setting(C, 'Same name', '1'),
        setting(A, 'Twice', 'a', { settingId: 't' }),
        setting(A, 'Twice', 'b', { settingId: 't' }),
    ]);
    assert.equal(rows.filter(r => r.label === 'Same name').length, 2, 'a catalog and a device configuration setting are not merged');
    assert.equal(rows.find(r => r.label === 'Twice')?.cells[A]?.value, 'a; b');
});

test('the readable name is the label', () => {
    const [row] = compareSettings([{ key: A }], [setting(A, 'Top Level Setting Group Collection', 'x', { settingDisplayName: 'Firewall' })]);
    assert.equal(row.label, 'Firewall');
});

const assignment = (odataType: string, groupId?: string, filterId?: string, filterType?: string) => ({
    target: { '@odata.type': odataType, groupId, deviceAndAppManagementAssignmentFilterId: filterId, deviceAndAppManagementAssignmentFilterType: filterType },
});

test('assignment kinds, include and exclude, and no filter for the all-zero id or type none', () => {
    assert.equal(targetOf(assignment('#microsoft.graph.groupAssignmentTarget', 'g1')).kind, 'include');
    assert.equal(targetOf(assignment('#microsoft.graph.exclusionGroupAssignmentTarget', 'g1')).kind, 'exclude');
    assert.equal(targetOf(assignment('#microsoft.graph.allDevicesAssignmentTarget')).kind, 'allDevices');
    assert.equal(targetOf(assignment('#microsoft.graph.allLicensedUsersAssignmentTarget')).kind, 'allUsers');
    assert.equal(targetOf(assignment('#microsoft.graph.somethingElse')).kind, 'other');
    assert.equal(targetOf(assignment('#microsoft.graph.allDevicesAssignmentTarget', undefined, '00000000-0000-0000-0000-000000000000', 'include')).filterId, null);
    assert.equal(targetOf(assignment('#microsoft.graph.allDevicesAssignmentTarget', undefined, '00000000-0000-0000-0000-0000000012f1', 'none')).filterId, null);
    const filtered = targetOf(assignment('#microsoft.graph.allDevicesAssignmentTarget', undefined, '00000000-0000-0000-0000-0000000012f1', 'exclude'));
    assert.equal(filtered.filterId, '00000000-0000-0000-0000-0000000012f1');
    assert.equal(filtered.filterType, 'exclude');
});

test('a target in every policy is the same, otherwise it differs', () => {
    const rows = compareAssignments([
        { key: A, assignments: [assignment('#microsoft.graph.groupAssignmentTarget', 'g1'), assignment('#microsoft.graph.exclusionGroupAssignmentTarget', 'g2')] },
        { key: B, assignments: [assignment('#microsoft.graph.groupAssignmentTarget', 'g1')] },
        { key: C, assignments: [] },
    ]);
    assert.equal(rows.length, 2);
    assert.ok(rows.every(r => r.status === 'different'), 'policy C has no assignments');
    assert.deepEqual(rows.find(r => r.target.kind === 'exclude')?.presentIn, { [A]: true, [B]: false, [C]: false });

    const same = compareAssignments([
        { key: A, assignments: [assignment('#microsoft.graph.groupAssignmentTarget', 'g1')] },
        { key: B, assignments: [assignment('#microsoft.graph.groupAssignmentTarget', 'G1')] },
    ]);
    assert.equal(same.length, 1);
    assert.equal(same[0].status, 'same');
});
