// Presentation of the App Control for Business overview (#572): labels, badge classes and the rows of the two tables.
// The API decides modes, types and counts; this file only says how they read. A row holds the text its column shows,
// because the table's search reads the row, not what a cell draws.
import type {
    AppControlEnforcementMode,
    AppControlMatchKind,
    AppControlPolicy,
    AppControlPolicyKind,
    AppControlPolicyType,
    AppControlRule,
    AppControlRuleCounts,
    AppControlRuleMatch,
    AppControlRuleOption,
    AppControlRuleType,
} from '../types/appControl.ts';

export const NONE = '—';
export const NOT_STATED = 'notStated';

export const MODE_LABEL: Record<AppControlEnforcementMode, string> = {
    audit: 'Audit',
    enforced: 'Enforced',
    followsBase: 'Follows base policy',
    unknown: 'Unknown',
};

export const MODE_CLASS: Record<AppControlEnforcementMode, string> = {
    audit: 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30',
    enforced: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
    followsBase: '',
    unknown: 'bg-gray-500/15 text-gray-700 dark:text-gray-300 border-gray-500/30',
};

export const TYPE_LABEL: Record<AppControlPolicyType, string> = {
    base: 'Base',
    supplemental: 'Supplemental',
    other: 'Other',
};

export const KIND_LABEL: Record<AppControlPolicyKind, string> = {
    builtInControls: 'Built-in controls',
    customXml: 'Custom XML',
    unknown: 'Unknown',
};

export const RULE_TYPE_LABEL: Record<AppControlRuleType, string> = {
    signer: 'Signer',
    allow: 'File allow',
    deny: 'File deny',
    fileAttribute: 'File attribute',
};

export const MATCH_KIND_LABEL: Record<AppControlMatchKind, string> = {
    fileName: 'File name',
    hash: 'Hash',
    path: 'Path',
    packageFamilyName: 'Package family name',
    internalName: 'Internal name',
    fileDescription: 'File description',
    productName: 'Product name',
    minimumVersion: 'Minimum version',
    maximumVersion: 'Maximum version',
    certificateRoot: 'Certificate root',
    certificatePublisher: 'Publisher',
    certificateIssuer: 'Issuer',
    certificateOemId: 'OEM ID',
    fileAttribute: 'File attribute',
};

export function effectText(rule: AppControlRule): string {
    if (rule.action === 'allow') return 'Allow';
    if (rule.action === 'deny') return 'Deny';
    if (rule.action === 'allowAndDeny') return 'Allow and deny';
    // A signer that no signing scenario refers to; a file attribute only describes a file.
    return rule.type === 'signer' ? 'No allow or deny' : NONE;
}

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Only XML that was read has rules to count: the API gives a type for that alone, also when the mode is not known. */
export function hasRuleList(policy: AppControlPolicy): boolean {
    return policy.kind === 'customXml' && !!policy.policyType;
}

export const signersAndFileRules = (counts: AppControlRuleCounts) => `${count(counts.signers, 'signer')} · ${count(counts.fileRules, 'file rule')}`;

export const allowAndDeny = (counts: AppControlRuleCounts) => `${counts.allow} allow · ${counts.deny} deny`;

export function rulesText(policy: AppControlPolicy): string {
    return hasRuleList(policy) ? `${signersAndFileRules(policy.ruleCounts)} · ${allowAndDeny(policy.ruleCounts)}` : NONE;
}

export function matchText(match: AppControlRuleMatch): string {
    return `${MATCH_KIND_LABEL[match.kind] ?? match.kind}: ${match.value}`;
}

export function matchesText(matches: AppControlRuleMatch[]): string {
    return matches.length ? matches.map(matchText).join(' · ') : NONE;
}

export function optionText(option: AppControlRuleOption): string {
    return option.value ? `${option.name}: ${option.value}` : option.name;
}

export function overviewRow(policy: AppControlPolicy) {
    return {
        id: policy.id,
        name: policy.name,
        kind: KIND_LABEL[policy.kind],
        mode: MODE_LABEL[policy.enforcementMode],
        type: policy.policyType ? TYPE_LABEL[policy.policyType] : NONE,
        assignment: policy.isAssigned ? 'Assigned' : 'Not assigned',
        rules: rulesText(policy),
        version: policy.xmlVersion || NONE,
        lastModified: policy.lastModifiedDateTime || NONE,
        policyId: policy.xmlPolicyId || NONE,
        basePolicyId: policy.xmlBasePolicyId || NONE,
        ruleOptions: policy.ruleOptions.map(optionText).join(', ') || NONE,
        policy,
    };
}

export function ruleRow(rule: AppControlRule) {
    return {
        id: rule.id,
        type: RULE_TYPE_LABEL[rule.type],
        name: rule.name || NONE,
        matches: matchesText(rule.matches),
        effect: effectText(rule),
        rule,
    };
}

export interface AppControlFilters {
    modes: string[];
    types: string[];
    kinds: string[];
}

/** An empty filter keeps every policy. A policy without a type is under "Not stated". */
export function filterPolicies(policies: AppControlPolicy[], { modes, types, kinds }: AppControlFilters): AppControlPolicy[] {
    return policies.filter(p =>
        (modes.length === 0 || modes.includes(p.enforcementMode))
        && (types.length === 0 || types.includes(p.policyType ?? NOT_STATED))
        && (kinds.length === 0 || kinds.includes(p.kind)));
}

export function rulesNote(counts: AppControlRuleCounts, listed: number): string | null {
    if (listed >= counts.total) return null;
    const format = (n: number) => n.toLocaleString('en-US');
    return `The first ${format(listed)} of ${format(counts.total)} rules are listed. The counts above are of the whole policy.`;
}

export function noticeLines(policies: AppControlPolicy[]): string[] {
    return policies.flatMap(p => (p.warning ? [`${p.name}: ${p.warning.message}`] : []));
}
