// Firewall settings and rules in the Policy Settings Overview (#1270, #25). The backend sends a firewall rules setting's
// rules as `firewallRules` (IntuneAssistant/Models/Policies/PolicyFirewallRule.cs); these helpers show them as child
// settings and decide what the "Firewall" quick filter keeps.

export interface PolicyFirewallRuleChild {
    name: string;
    value?: string | null;
    children?: PolicyFirewallRuleChild[] | null;
    settingDefinitionId?: string | null;
}

/** Mirrors PolicyFirewallRule.cs in camelCase; every field is missing when the rule does not set it. */
export interface PolicyFirewallRule {
    name?: string | null;
    description?: string | null;
    direction?: string | null;
    action?: string | null;
    protocol?: string | null;
    localPorts?: string | null;
    remotePorts?: string | null;
    localAddresses?: string | null;
    remoteAddresses?: string | null;
    application?: string | null;
    enabled?: string | null;
    profiles?: string | null;
    interfaceTypes?: string | null;
    edgeTraversal?: string | null;
    children?: PolicyFirewallRuleChild[] | null;
}

export interface FirewallNode {
    name: string;
    value: string;
    children: FirewallNode[] | null;
    settingDefinitionId: string | null;
}

interface FirewallCandidateRow {
    source?: unknown;
    settingId?: unknown;
    settingName?: unknown;
    omaUri?: unknown;
    firewallRules?: unknown;
    firewallRuleCount?: unknown;
}

const CATALOG_FIREWALL = [/^(device_)?vendor_msft_firewall_/i, /^com\.apple\.security\.firewall/i];

/** Whether a row belongs to the Firewall preset: a firewall CSP or macOS firewall catalog setting, a Device Configuration
 * firewall property or OMA-URI, or any row that carries firewall rules. */
export function isFirewallSetting(row: FirewallCandidateRow): boolean {
    if (Array.isArray(row.firewallRules) && row.firewallRules.length > 0) return true;
    if (typeof row.firewallRuleCount === 'number' && row.firewallRuleCount > 0) return true;
    const settingId = typeof row.settingId === 'string' ? row.settingId : '';
    if (row.source === 'catalog') return CATALOG_FIREWALL.some(p => p.test(settingId));
    if (row.source === 'deviceconfig') {
        const name = typeof row.settingName === 'string' ? row.settingName : '';
        const omaUri = typeof row.omaUri === 'string' ? row.omaUri : '';
        return /^firewall/i.test(name) || omaUri.toLowerCase().includes('/vendor/msft/firewall/');
    }
    return false;
}

/** "In · Allow · TCP · local 443 · remote Any". */
export function firewallRuleSummary(rule: PolicyFirewallRule): string {
    return `${rule.direction ?? '—'} · ${rule.action ?? '—'} · ${rule.protocol ?? 'Any'} · local ${rule.localPorts ?? 'Any'} · remote ${rule.remotePorts ?? 'Any'}`;
}

function mapChildren(list: PolicyFirewallRuleChild[] | null | undefined): FirewallNode[] | null {
    const mapped = (list ?? [])
        .filter(c => c && c.name != null)
        .map(c => ({
            name: c.name,
            value: c.value ?? '',
            children: mapChildren(c.children),
            settingDefinitionId: c.settingDefinitionId ?? null,
        }));
    return mapped.length > 0 ? mapped : null;
}

/** One node per rule (its name, its summary, its own child settings), or null when there are no rules. */
export function firewallRuleNodes(rules: PolicyFirewallRule[] | null | undefined): FirewallNode[] | null {
    if (!rules || rules.length === 0) return null;
    return rules.map((rule, i) => ({
        name: rule.name || `Rule ${i + 1}`,
        value: firewallRuleSummary(rule),
        children: mapChildren(rule.children),
        settingDefinitionId: null,
    }));
}
