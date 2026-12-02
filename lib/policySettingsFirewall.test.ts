// Run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { firewallRuleNodes, firewallRuleSummary, isFirewallSetting } from './policySettingsFirewall.ts';

test('the Firewall preset keeps firewall settings of every source and nothing else', () => {
    assert.equal(isFirewallSetting({ source: 'catalog', settingId: 'vendor_msft_firewall_mdmstore_domainprofile_enablefirewall' }), true);
    assert.equal(isFirewallSetting({ source: 'catalog', settingId: 'device_vendor_msft_firewall_mdmstore_global_crlcheck' }), true);
    assert.equal(isFirewallSetting({ source: 'catalog', settingId: 'com.apple.security.firewall_enablefirewall' }), true);
    assert.equal(isFirewallSetting({ source: 'deviceconfig', settingName: 'FirewallProfileDomain' }), true);
    assert.equal(isFirewallSetting({ source: 'deviceconfig', settingName: 'Custom', omaUri: './Vendor/MSFT/Firewall/MdmStore/Global/CRLcheck' }), true);
    assert.equal(isFirewallSetting({ source: 'catalog', settingId: 'x', firewallRuleCount: 2 }), true);
    assert.equal(isFirewallSetting({ source: 'deviceconfig', settingName: 'FirewallRules', firewallRules: [{ name: 'a' }] }), true);

    assert.equal(isFirewallSetting({ source: 'catalog', settingId: 'device_vendor_msft_policy_config_defender_allowrealtimemonitoring' }), false);
    assert.equal(isFirewallSetting({ source: 'deviceconfig', settingName: 'PasswordRequired' }), false);
    assert.equal(isFirewallSetting({ source: 'grouppolicy', settingName: 'Firewall: Protect all network connections' }), false, 'ADMX is out of the preset');
    assert.equal(isFirewallSetting({ source: 'compliance', settingName: 'Non-compliance action: block' }), false);
});

test('the summary fills what a rule leaves out', () => {
    assert.equal(firewallRuleSummary({ direction: 'In', action: 'Allow', protocol: 'TCP', localPorts: '443' }), 'In · Allow · TCP · local 443 · remote Any');
    assert.equal(firewallRuleSummary({}), '— · — · Any · local Any · remote Any');
});

test('one node per rule with its own child settings', () => {
    const nodes = firewallRuleNodes([
        { name: 'Contoso web', direction: 'In', action: 'Allow', children: [{ name: 'Direction', value: 'In' }] },
        { direction: 'Out' },
    ]);
    assert.equal(nodes?.length, 2);
    assert.equal(nodes?.[0].name, 'Contoso web');
    assert.equal(nodes?.[0].value, 'In · Allow · Any · local Any · remote Any');
    assert.deepEqual(nodes?.[0].children, [{ name: 'Direction', value: 'In', children: null, settingDefinitionId: null }]);
    assert.equal(nodes?.[1].name, 'Rule 2');
    assert.equal(nodes?.[1].children, null);
    assert.equal(firewallRuleNodes([]), null);
    assert.equal(firewallRuleNodes(undefined), null);
});
