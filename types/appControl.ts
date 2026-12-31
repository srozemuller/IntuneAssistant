// The App Control for Business overview (#572): the answer of GET /v1/policies/configuration/app-control/overview.

export type AppControlPolicyKind = 'builtInControls' | 'customXml' | 'unknown';
export type AppControlEnforcementMode = 'audit' | 'enforced' | 'followsBase' | 'unknown';
export type AppControlPolicyType = 'base' | 'supplemental' | 'other';
export type AppControlRuleType = 'signer' | 'allow' | 'deny' | 'fileAttribute';
export type AppControlRuleAction = 'allow' | 'deny' | 'allowAndDeny';
export type AppControlMatchKind =
    | 'fileName' | 'hash' | 'path' | 'packageFamilyName' | 'internalName' | 'fileDescription' | 'productName'
    | 'minimumVersion' | 'maximumVersion' | 'certificateRoot' | 'certificatePublisher' | 'certificateIssuer'
    | 'certificateOemId' | 'fileAttribute';

export interface AppControlRuleOption {
    name: string;
    value?: string | null;
}

export interface AppControlRuleCounts {
    total: number;
    signers: number;
    fileRules: number;
    allow: number;
    deny: number;
}

export interface AppControlRuleMatch {
    kind: AppControlMatchKind;
    value: string;
}

export interface AppControlRule {
    id: string;
    type: AppControlRuleType;
    name: string;
    action?: AppControlRuleAction | null;
    matches: AppControlRuleMatch[];
}

export interface AppControlWarning {
    code: string;
    message: string;
}

export interface AppControlPolicy {
    id: string;
    name: string;
    isAssigned: boolean;
    lastModifiedDateTime?: string | null;
    kind: AppControlPolicyKind;
    enforcementMode: AppControlEnforcementMode;
    policyType?: AppControlPolicyType | null;
    xmlPolicyId?: string | null;
    xmlBasePolicyId?: string | null;
    xmlVersion?: string | null;
    ruleOptions: AppControlRuleOption[];
    ruleCounts: AppControlRuleCounts;
    rules: AppControlRule[];
    warning?: AppControlWarning | null;
}

export interface AppControlCounters {
    policies: number;
    audit: number;
    enforced: number;
    followsBase: number;
    unknown: number;
}

export interface AppControlOverview {
    tenantId: string;
    counters: AppControlCounters;
    policies: AppControlPolicy[];
    generatedAt: string;
}

export interface AppControlEnvelope {
    status: string;
    data?: AppControlOverview;
}
