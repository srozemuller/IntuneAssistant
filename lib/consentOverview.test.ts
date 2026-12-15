// Run with `node --test lib/consentOverview.test.ts`.
//
// The "Consent and permissions" card of My account (port of srozemuller/IntuneAssistant.Backend#1626). All data is invented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { consentOverview, type AccessConsent, type AccessScope, type SessionAccess } from './consentOverview.ts';

const HOME = '00000000-0000-0000-0000-000000000001';
const URL = 'https://login.microsoftonline.com/00000000-0000-0000-0000-000000000001/v2.0/adminconsent?client_id=x';

const scope = (name: string, status: AccessScope['status'], sources = ['core']): AccessScope => ({ scope: name, sources, status });
const access = (status: AccessConsent['status'], scopes: AccessScope[], consentUrl: string | null = null): SessionAccess =>
    ({ target: { tenantId: HOME, isCallerTenant: true }, consent: { tenantId: HOME, status, scopes, consentUrl } });

test('every permission consented is up and running', () => {
    const row = consentOverview(access('AllGranted', [scope('Group.Read.All', 'Granted'), scope('User.ReadBasic.All', 'Granted')]))!;
    assert.deepEqual([row.status, row.granted, row.total, row.consentUrl], ['up', 2, 2, null]);
});

test('missing permissions give the count, the consent link and the missing ones first', () => {
    const row = consentOverview(access('Missing', [scope('Group.Read.All', 'Granted'), scope('Policy.Read.ConditionalAccess', 'Missing')], URL))!;
    assert.deepEqual([row.status, row.missing, row.consentUrl], ['missing', 1, URL]);
    assert.deepEqual(row.permissions.map(p => p.scope), ['Policy.Read.ConditionalAccess', 'Group.Read.All']);
    assert.deepEqual(row.permissions[0].neededFor, ['Core features']);
});

test('a check that did not complete is unknown, never up and running', () => {
    assert.equal(consentOverview(access('Unknown', [scope('Group.Read.All', 'Unknown')]))!.status, 'unknown');
    assert.equal(consentOverview(access('AllGranted', [scope('Group.Read.All', 'Granted'), scope('User.Read.All', 'Unknown')]))!.status, 'unknown');
});

test('a consent link that is not an Entra link is never offered', () => {
    assert.equal(consentOverview(access('Missing', [scope('Group.Read.All', 'Missing')], 'https://example.com/consent'))!.consentUrl, null);
});

test('no answer gives nothing', () => {
    assert.equal(consentOverview(null), null);
});

test('a permission only a module or an MSP asks for is not shown and does not count', () => {
    const row = consentOverview(access('Missing', [
        scope('Group.Read.All', 'Granted'),
        scope('DeviceManagementManagedDevices.ReadWrite.All', 'Missing', ['module:example']),
        scope('DelegatedAdminRelationship.Read.All', 'Missing', ['msp']),
    ], URL))!;
    assert.deepEqual([row.status, row.granted, row.total, row.consentUrl], ['up', 1, 1, null]);
    assert.deepEqual(row.permissions.map(p => p.scope), ['Group.Read.All']);
});

test('a core permission that a module also asks for stays in the list', () => {
    const row = consentOverview(access('Missing', [scope('Group.Read.All', 'Missing', ['core', 'module:example'])], URL))!;
    assert.deepEqual([row.status, row.missing, row.consentUrl], ['missing', 1, URL]);
});
