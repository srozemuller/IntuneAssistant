// Run with `npm test`.
// The export columns of the Conditional Access policies overview (#1408): the Target Users column names who a policy targets
// instead of a count, and the device and application filters are exported as their mode and rule. All data is invented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    caPolicyTargets,
    caPolicyTargetsText,
    caPolicyDeviceFilter,
    caPolicyApplicationFilter,
    caFilterText,
    caPolicyExportColumns,
    type CaPolicyExportInput,
} from './caPolicyExport.ts';

const USER_1 = '00000000-0000-0000-0000-000000000001';
const USER_2 = '00000000-0000-0000-0000-000000000002';
const GROUP_1 = '00000000-0000-0000-0000-000000000003';
const ROLE_1 = '00000000-0000-0000-0000-00000000000a';

type Users = NonNullable<NonNullable<CaPolicyExportInput['conditions']>['users']>;
const withUsers = (users: Users): CaPolicyExportInput => ({ conditions: { users } });

const column = (label: string) => {
    const found = caPolicyExportColumns().find(c => c.label === label);
    assert.ok(found, `column ${label} exists`);
    return found;
};
const cell = (label: string, policy: CaPolicyExportInput) => column(label).getValue(policy as Record<string, unknown>);

const allUsers = withUsers({ includeUsers: ['All'], includeUsersReadable: [{ displayName: 'All Users' }] });
const usersAndGroup = withUsers({
    includeUsers: [USER_1, USER_2],
    includeUsersReadable: [{ id: USER_1, displayName: 'Sample User A' }, { id: USER_2, displayName: 'Sample User B' }],
    includeGroups: [GROUP_1],
    includeGroupsReadable: [{ id: GROUP_1, displayName: 'Sample Group' }],
});
const unresolved = withUsers({
    includeUsers: [USER_1, USER_2],
    includeUsersReadable: [{ id: USER_1.toUpperCase(), displayName: 'Sample User A' }],
    includeGroups: [GROUP_1],
    includeGroupsReadable: [],
});
const rolesOnly = withUsers({ includeUsers: [], includeGroups: [], includeRoles: [ROLE_1] });
const guestTypes = withUsers({ includeGuestsOrExternalUsers: { guestOrExternalUserTypes: 'internalGuest,b2bCollaborationGuest' } });
const guestOld = withUsers({ includeUsers: ['GuestsOrExternalUsers'] });
const noUsers = withUsers({ includeUsers: ['None'] });

test('a policy for all users exports All Users', () => {
    assert.equal(caPolicyTargetsText(allUsers), 'All Users');
    assert.equal(caPolicyTargetsText(withUsers({ includeUsers: ['all'], includeRoles: [ROLE_1] })), 'All Users');
});

test('users and groups export their names in the order of the table', () => {
    assert.equal(caPolicyTargetsText(usersAndGroup), 'Sample User A, Sample User B, Sample Group');
});

test('an included user or group without a resolved name exports its id', () => {
    assert.deepEqual(caPolicyTargets(unresolved), ['Sample User A', USER_2, GROUP_1]);
});

test('a policy for roles only exports its roles', () => {
    assert.equal(caPolicyTargetsText(rolesOnly), `Role: ${ROLE_1}`);
});

test('guests export as guest or external users, with their types', () => {
    assert.equal(caPolicyTargetsText(guestTypes), 'Guest or external users (internalGuest, b2bCollaborationGuest)');
    assert.equal(caPolicyTargetsText(guestOld), 'Guest or external users');
    assert.ok(!caPolicyTargets(guestOld).includes('GuestsOrExternalUsers'));
});

test('a policy for no users exports None', () => {
    assert.equal(caPolicyTargetsText(noUsers), 'None');
    assert.equal(caPolicyTargetsText(withUsers({ includeUsers: ['None'], includeRoles: [ROLE_1] })), `Role: ${ROLE_1}`);
    assert.equal(
        caPolicyTargetsText(withUsers({ includeUsers: ['None'], includeGuestsOrExternalUsers: { guestOrExternalUserTypes: 'internalGuest' } })),
        'Guest or external users (internalGuest)',
    );
});

test('no policy exports a count', () => {
    for (const policy of [allUsers, usersAndGroup, unresolved, rolesOnly, guestTypes, guestOld, noUsers]) {
        const value = cell('Target Users', policy);
        assert.equal(value, caPolicyTargetsText(policy));
        assert.doesNotMatch(value, /^\d+ targets$/);
    }
});

test('the device filter exports its mode and rule', () => {
    const withDevice = (deviceFilter: unknown): CaPolicyExportInput => ({ conditions: { devices: { deviceFilter } } });
    assert.equal(cell('Device Filter', withDevice({ mode: 'include', rule: 'device.isCompliant -eq True' })), 'Include: device.isCompliant -eq True');
    assert.equal(cell('Device Filter', withDevice({ mode: 'exclude', rule: 'device.isCompliant -eq True' })), 'Exclude: device.isCompliant -eq True');
    assert.equal(cell('Device Filter', withDevice({ mode: 'sampleMode', rule: 'device.isCompliant -eq True' })), 'sampleMode: device.isCompliant -eq True');
    assert.equal(cell('Device Filter', withDevice({ rule: 'device.isCompliant -eq True' })), 'device.isCompliant -eq True');
    assert.deepEqual(caPolicyDeviceFilter(withDevice({ mode: ' include ', rule: ' device.isCompliant -eq True ' })), { mode: 'include', rule: 'device.isCompliant -eq True' });
    assert.equal(caPolicyApplicationFilter(withDevice({ mode: 'include', rule: 'device.isCompliant -eq True' })), null);
});

test('the application filter exports its mode and rule', () => {
    const rule = 'CustomSecurityAttribute.SampleSet_Tier -eq "Sensitive"';
    const withApp = (applicationFilter: unknown): CaPolicyExportInput => ({ conditions: { applications: { applicationFilter } } });
    assert.equal(cell('Application Filter', withApp({ mode: 'include', rule })), `Include: ${rule}`);
    assert.equal(cell('Application Filter', withApp({ mode: 'EXCLUDE', rule })), `Exclude: ${rule}`);
    assert.equal(cell('Application Filter', withApp({ mode: 'sampleMode', rule })), `sampleMode: ${rule}`);
    assert.equal(cell('Application Filter', withApp({ rule })), rule);
    assert.equal(caPolicyDeviceFilter(withApp({ mode: 'include', rule })), null);
});

test('a policy without filters exports empty filter columns', () => {
    const policies: CaPolicyExportInput[] = [
        { conditions: { devices: null } },
        { conditions: { devices: {} } },
        { conditions: { devices: { deviceFilter: null } } },
        { conditions: { devices: { deviceFilter: { mode: 'include', rule: '' } } } },
        { conditions: { devices: { deviceFilter: { mode: 'include', rule: '  ' } } } },
        { conditions: { devices: [] } },
        { conditions: { applications: { applicationFilter: null } } },
        { conditions: { applications: { applicationFilter: { mode: 'exclude', rule: '' } } } },
    ];
    for (const policy of policies) {
        assert.equal(cell('Device Filter', policy), '');
        assert.equal(cell('Application Filter', policy), '');
        assert.equal(caPolicyDeviceFilter(policy), null);
        assert.equal(caPolicyApplicationFilter(policy), null);
    }
    assert.equal(caFilterText(null), '');
});

test('the export has its columns in order and every column has a getValue', () => {
    const columns = caPolicyExportColumns();
    assert.deepEqual(columns.map(c => c.label), [
        'Policy Name', 'State', 'Platforms', 'Grant Controls', 'Target Users', 'Device Filter', 'Application Filter', 'Last Modified',
    ]);
    assert.equal(columns.reduce((sum, c) => sum + c.width, 0), 180);
    for (const c of columns) assert.equal(typeof c.getValue, 'function');
});

test('a policy without conditions exports without throwing', () => {
    for (const policy of [{}, { conditions: null }, { conditions: { users: null } }] as CaPolicyExportInput[]) {
        assert.doesNotThrow(() => caPolicyExportColumns().map(c => c.getValue(policy as Record<string, unknown>)));
        assert.equal(cell('Target Users', policy), '');
        assert.equal(cell('Device Filter', policy), '');
        assert.equal(cell('Application Filter', policy), '');
    }
});
