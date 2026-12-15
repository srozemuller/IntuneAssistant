// Run with `node --test lib/securityPermissions.test.ts`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BASE_PERMISSIONS, permissionRows } from './securityPermissions.ts';

test('signed in, the list is the core permissions the permission check of the tenant names', () => {
    const rows = permissionRows(['Group.Read.All', 'DeviceManagementManagedDevices.Read.All']);
    assert.deepEqual(rows.map(r => r.name), ['Group.Read.All', 'DeviceManagementManagedDevices.Read.All']);
    assert.equal(rows[1].why, 'Read managed devices');
});

test('a permission only a module or an MSP asks for is left out', () => {
    const rows = permissionRows(['Group.Read.All', 'DeviceManagementManagedDevices.ReadWrite.All', 'DelegatedAdminRelationship.Read.All']);
    assert.deepEqual(rows.map(r => r.name), ['Group.Read.All']);
});

test('an answer without any core permission shows the base list', () => {
    assert.deepEqual(permissionRows(['Some.New.Permission']).map(r => r.name), [...BASE_PERMISSIONS]);
});

test('a name that comes twice shows once', () => {
    assert.equal(permissionRows(['Group.Read.All', 'group.read.all', ' Group.Read.All ']).length, 1);
});

test('without an answer the base list shows, every row with a description', () => {
    for (const answer of [null, undefined, []]) {
        const rows = permissionRows(answer);
        assert.deepEqual(rows.map(r => r.name), [...BASE_PERMISSIONS]);
        assert.ok(rows.every(r => r.why !== 'Used by a feature of IntuneAssistant'));
    }
});
