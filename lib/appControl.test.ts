// Run with `npm test`.
// The App Control overview (#572): filters, labels, the effect column and the texts of the two tables. All data is invented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    effectText,
    filterPolicies,
    KIND_LABEL,
    MATCH_KIND_LABEL,
    MODE_LABEL,
    NOT_STATED,
    noticeLines,
    overviewRow,
    RULE_TYPE_LABEL,
    ruleRow,
    rulesNote,
    TYPE_LABEL,
} from './appControl.ts';
import type { AppControlPolicy, AppControlRule } from '../types/appControl.ts';

const signer: AppControlRule = {
    id: 'ID_SIGNER_1', type: 'signer', name: 'Contoso CA', action: 'allow',
    matches: [{ kind: 'certificateRoot', value: 'AA11' }, { kind: 'certificatePublisher', value: 'Contoso Ltd' }],
};
const attribute: AppControlRule = { id: 'ID_ATTRIB_1', type: 'fileAttribute', name: 'Contoso reader', matches: [] };
const UNKNOWN_TYPE = 'This policy has no type or a type that is not known here, such as an AppId tagging policy, so it cannot be said whether it blocks anything.';

const policy = (id: string, over: Partial<AppControlPolicy>): AppControlPolicy => ({
    id: `00000000-0000-0000-0000-0000000014${id}`,
    name: `Contoso ${id}`,
    isAssigned: true,
    lastModifiedDateTime: '2026-12-01T08:00:00Z',
    kind: 'customXml',
    enforcementMode: 'enforced',
    policyType: 'base',
    ruleOptions: [],
    ruleCounts: { total: 0, signers: 0, fileRules: 0, allow: 0, deny: 0 },
    rules: [],
    ...over,
});

const policies = [
    policy('01', { enforcementMode: 'audit', ruleCounts: { total: 2, signers: 1, fileRules: 1, allow: 1, deny: 0 }, rules: [signer, attribute] }),
    policy('02', { enforcementMode: 'followsBase', policyType: 'supplemental' }),
    policy('03', { kind: 'builtInControls', policyType: null, ruleOptions: [{ name: 'Audit mode', value: 'Disabled' }] }),
    policy('04', {
        enforcementMode: 'unknown', policyType: null, isAssigned: false, lastModifiedDateTime: null,
        warning: { code: 'XmlUnreadable', message: 'The policy XML could not be read, so its content is not shown.' },
    }),
    policy('05', {
        enforcementMode: 'unknown', policyType: 'other',
        ruleCounts: { total: 1, signers: 0, fileRules: 1, allow: 1, deny: 0 },
        warning: { code: 'ModeNotRecognised', message: UNKNOWN_TYPE },
    }),
];

const names = (list: AppControlPolicy[]) => list.map(p => p.name);

test('the enforcement mode filter keeps only the chosen modes', () => {
    assert.deepEqual(names(filterPolicies(policies, { modes: ['audit'], types: [], kinds: [] })), ['Contoso 01']);
    assert.deepEqual(names(filterPolicies(policies, { modes: ['audit', 'unknown'], types: [], kinds: [] })), ['Contoso 01', 'Contoso 04', 'Contoso 05']);
    assert.equal(filterPolicies(policies, { modes: [], types: [], kinds: [] }).length, 5);
});

test('filters on type and kind work together, and a policy without a type is under Not stated', () => {
    assert.deepEqual(names(filterPolicies(policies, { modes: [], types: [NOT_STATED], kinds: [] })), ['Contoso 03', 'Contoso 04']);
    assert.deepEqual(names(filterPolicies(policies, { modes: [], types: [NOT_STATED], kinds: ['builtInControls'] })), ['Contoso 03']);
    assert.deepEqual(names(filterPolicies(policies, { modes: [], types: ['base'], kinds: ['builtInControls'] })), []);
});

test('every mode, type, kind and match kind has a label', () => {
    for (const labels of [MODE_LABEL, TYPE_LABEL, KIND_LABEL, RULE_TYPE_LABEL, MATCH_KIND_LABEL])
        for (const label of Object.values(labels)) assert.ok(label.length > 0);
    assert.equal(Object.keys(MATCH_KIND_LABEL).length, 14);
    assert.equal(TYPE_LABEL.other, 'Other');
});

test('the effect column names allow, deny, both and neither', () => {
    assert.equal(effectText(signer), 'Allow');
    assert.equal(effectText({ ...signer, action: 'deny' }), 'Deny');
    assert.equal(effectText({ ...signer, action: 'allowAndDeny' }), 'Allow and deny');
    assert.equal(effectText({ ...signer, action: null }), 'No allow or deny');
    assert.equal(effectText(attribute), '—');
});

test('the rows hold the text the two tables show, never a raw code', () => {
    const texts = (row: Record<string, unknown>, keys: string[]) => keys.map(key => String(row[key] ?? ''));
    const overviewKeys = ['name', 'mode', 'type', 'assignment', 'rules', 'version', 'lastModified', 'policyId', 'basePolicyId', 'ruleOptions'];
    for (const p of policies)
        for (const text of texts(overviewRow(p), overviewKeys)) {
            assert.ok(text.length > 0);
            assert.ok(!['followsBase', 'builtInControls', 'customXml', 'audit', 'enforced', 'unknown', 'other', '[object Object]'].includes(text), text);
        }
    for (const rule of [signer, attribute])
        for (const text of texts(ruleRow(rule), ['type', 'name', 'matches', 'effect'])) assert.ok(text.length > 0);

    assert.equal(overviewRow(policies[0]).rules, '1 signer · 1 file rule · 1 allow · 0 deny');
    assert.equal(overviewRow(policies[2]).rules, '—');
    assert.equal(overviewRow(policies[3]).rules, '—');
    assert.equal(overviewRow(policies[2]).ruleOptions, 'Audit mode: Disabled');
    assert.equal(ruleRow(signer).matches, 'Certificate root: AA11 · Publisher: Contoso Ltd');
    assert.equal(ruleRow(attribute).matches, '—');
});

test('the rules note appears only when rules are left out', () => {
    const counts = { total: 5310, signers: 10, fileRules: 5300, allow: 0, deny: 0 };
    assert.equal(rulesNote(counts, 5310), null);
    assert.equal(rulesNote(counts, 2000), 'The first 2,000 of 5,310 rules are listed. The counts above are of the whole policy.');
});

test('a policy that was read but whose type is not known keeps its rule counts', () => {
    assert.equal(overviewRow(policies[4]).mode, 'Unknown');
    assert.equal(overviewRow(policies[4]).rules, '0 signers · 1 file rule · 1 allow · 0 deny');
});

test('the notice names each policy with a warning', () => {
    assert.deepEqual(noticeLines(policies), [
        'Contoso 04: The policy XML could not be read, so its content is not shown.',
        `Contoso 05: ${UNKNOWN_TYPE}`,
    ]);
});
