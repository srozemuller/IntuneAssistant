// Run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    describeGroupSearchMatch, describeSearchMatch, findMatchingChildren, formatGroupSearchMatch, formatSearchMatch,
    positiveSearchTokens, childSelfMatchesSearch, SETTINGS_SEARCH_EXCLUDE_KEYS,
} from './policySettingsSearchMatch.ts';
import { filterRowsBySearchTerm } from './tableSearch.ts';

const securityBaseline = {
    policyName: 'macOS - Security baseline',
    source: 'catalog',
    settingName: 'Security and Privacy',
    settingDisplayName: 'Security and Privacy',
    settingId: 'com.apple.security_privacy',
    settingValue: 'Disable Unlock With Watch: True',
    childSettingInfo: [
        { name: 'Disable Unlock With Watch', value: 'True', children: null },
        {
            name: 'Gatekeeper options', value: '-', children: [
                { name: 'Allow Identified Developers', value: 'True', children: null },
            ],
        },
    ],
    conflictPeers: [{ policyName: 'Allow Gatekeeper peer' }],
};

test('positive words only, lower case, exclusions dropped', () => {
    assert.deepEqual(positiveSearchTokens('  Gatekeeper  !Windows allow '), ['gatekeeper', 'allow']);
    assert.deepEqual(positiveSearchTokens(''), []);
});

test('the policy name is not searched: a word only in the policy name matches nothing', () => {
    const rows = [{ ...securityBaseline, policyName: 'Contoso Gatekeeper policy', childSettingInfo: [] , settingValue: 'x' }];
    assert.equal(filterRowsBySearchTerm(rows, 'contoso', SETTINGS_SEARCH_EXCLUDE_KEYS).length, 0);
    const reason = describeSearchMatch(rows[0], 'contoso');
    assert.equal(formatSearchMatch(reason), null);
});

test('a two-word search where one word hits a child at depth 2 names that child (the "row 4" case of #594)', () => {
    const reason = describeSearchMatch(securityBaseline, 'security identified');

    assert.equal(reason?.setting, true);
    assert.deepEqual(reason?.children, ['Gatekeeper options › Allow Identified Developers']);
    assert.equal(formatSearchMatch(reason),
        'Matched on: setting name · child setting “Gatekeeper options › Allow Identified Developers”');
    assert.deepEqual(findMatchingChildren(securityBaseline.childSettingInfo, 'security identified').map(c => c.name), ['Gatekeeper options']);
});

test('negated words are ignored', () => {
    const reason = describeSearchMatch(securityBaseline, 'watch !gatekeeper');
    assert.equal(reason?.value, true);
    assert.deepEqual(reason?.children, ['Disable Unlock With Watch']);
    assert.equal(childSelfMatchesSearch({ name: 'Gatekeeper', value: '', children: null }, '!gatekeeper'), false);
});

test('a word found only in another field is "other details"; conflict peers do not count', () => {
    const row = { ...securityBaseline, platform: 'macOS', omaUri: undefined };
    assert.equal(formatSearchMatch(describeSearchMatch(row, 'macos')), 'Matched on: other details');
    assert.equal(formatSearchMatch(describeSearchMatch(row, 'peer')), null);
});

test('no search word gives no reason', () => {
    assert.equal(describeSearchMatch(securityBaseline, '  '), null);
    assert.equal(describeGroupSearchMatch({ settings: [securityBaseline] }, ''), null);
    assert.deepEqual(findMatchingChildren(securityBaseline.childSettingInfo, ''), []);
});

test('the child paths stop at three, then "+N more"', () => {
    const many = { ...securityBaseline, childSettingInfo: [1, 2, 3, 4, 5].map(n => ({ name: `Rule ${n}`, value: 'Allow', children: null })) };
    const reason = describeSearchMatch(many, 'rule');
    assert.deepEqual(reason?.children, ['Rule 1', 'Rule 2', 'Rule 3', '+2 more']);
    assert.equal(formatSearchMatch(reason), 'Matched on: child settings “Rule 1”, “Rule 2”, “Rule 3” +2 more');
});

test('a policy row says how many of its settings match', () => {
    const group = { settings: [securityBaseline, { ...securityBaseline, settingName: 'Other', settingDisplayName: 'Other', settingId: 'x', settingValue: 'Security log: on', childSettingInfo: [] }] };
    assert.equal(formatGroupSearchMatch(describeGroupSearchMatch(group, 'identified')), 'Matched on: 1 setting');
    assert.equal(formatGroupSearchMatch(describeGroupSearchMatch(group, 'security')), 'Matched on: 2 settings');
    assert.equal(formatGroupSearchMatch(describeGroupSearchMatch(group, 'baseline')), null, 'the policy name is not searched');
    assert.equal(formatGroupSearchMatch(describeGroupSearchMatch(group, 'nothing-like-this')), null);
});
