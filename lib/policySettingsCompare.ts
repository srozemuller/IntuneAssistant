// The inline compare of the Policy Settings Overview (#1270, srozemuller/IntuneAssistant#560; owner's answer Q2 (a)): it
// lines up the already-loaded rows of the selected policies in the browser. A setting is identified the way Compare External
// identifies tenant settings (app/compare/configuration/page.tsx, normalizeTenantSettings): the catalog definition id, the
// OMA-URI or the name, the ADMX name. That page is not changed here; BLUE_INTEGRATION.md (BI-012) names the merge.

export type CompareStatus = 'same' | 'different' | 'partial' | 'notComparable';
export type AssignmentCompareStatus = 'same' | 'different';
export type AssignmentKind = 'include' | 'exclude' | 'allDevices' | 'allUsers' | 'other';

export interface ComparePolicy {
    key: string;
    policyId: string;
    policyName: string;
    source: string;
    platform?: string;
    isAssigned?: boolean;
    assignments?: CompareAssignment[] | null;
}

export interface CompareAssignment {
    id?: string;
    target?: {
        groupId?: string;
        deviceAndAppManagementAssignmentFilterId?: string | null;
        deviceAndAppManagementAssignmentFilterType?: string | null;
        '@odata.type'?: string;
    } | null;
}

export interface CompareChild {
    name: string;
    value: string;
    children: CompareChild[] | null;
}

export interface CompareSettingInput {
    policyKey: string;
    source: string;
    settingName: string;
    settingDisplayName?: string | null;
    settingId?: string | null;
    omaUri?: string | null;
    settingValue: string;
    settingValueId?: string | null;
    isEncrypted?: boolean;
    childSettingInfo?: CompareChild[] | null;
    firewallRuleCount?: number;
}

export interface CompareCell {
    value: string;
    children: CompareChild[] | null;
    firewallRuleCount: number;
    encrypted: boolean;
}

export interface CompareSettingRow extends Record<string, unknown> {
    id: string;
    key: string;
    source: string;
    label: string;
    cells: Record<string, CompareCell | null>;
    status: CompareStatus;
}

/** The identity of a setting within its source, lower case. */
export function settingCompareKey(row: Pick<CompareSettingInput, 'source' | 'settingId' | 'settingName' | 'omaUri'>): string {
    const key = row.source === 'catalog'
        ? (row.settingId || row.settingName)
        : row.source === 'deviceconfig'
            ? (row.omaUri?.trim() || row.settingName)
            : row.settingName;
    return (key ?? '').toLowerCase();
}

/** The comparable value: the catalog option id when known, else the shown value; trimmed, lower case. Null when encrypted. */
export function compareValue(row: Pick<CompareSettingInput, 'source' | 'settingValue' | 'settingValueId' | 'isEncrypted'>): string | null {
    if (row.isEncrypted) return null;
    const raw = row.source === 'catalog' && row.settingValueId ? row.settingValueId : row.settingValue;
    return (raw ?? '').trim().toLowerCase();
}

const STATUS_ORDER: Record<CompareStatus, number> = { different: 0, partial: 1, notComparable: 2, same: 3 };

/** One row per setting (per source), a cell per policy (null = not configured there), sorted by status, then label. */
export function compareSettings(policies: Pick<ComparePolicy, 'key'>[], rows: CompareSettingInput[]): CompareSettingRow[] {
    const policyKeys = policies.map(p => p.key);
    const wanted = new Set(policyKeys);
    const byKey = new Map<string, { source: string; label: string; perPolicy: Map<string, CompareSettingInput[]> }>();

    for (const row of rows) {
        if (!wanted.has(row.policyKey)) continue;
        const key = `${row.source}|${settingCompareKey(row)}`;
        let entry = byKey.get(key);
        if (!entry) {
            entry = { source: row.source, label: row.settingDisplayName || row.settingName, perPolicy: new Map() };
            byKey.set(key, entry);
        }
        const list = entry.perPolicy.get(row.policyKey);
        if (list) list.push(row);
        else entry.perPolicy.set(row.policyKey, [row]);
    }

    const result: CompareSettingRow[] = [];
    for (const [key, entry] of byKey) {
        const cells: Record<string, CompareCell | null> = {};
        const comparable: string[] = [];
        let encrypted = false;
        let missing = false;
        for (const policyKey of policyKeys) {
            const list = entry.perPolicy.get(policyKey);
            if (!list) {
                cells[policyKey] = null;
                missing = true;
                continue;
            }
            const cellEncrypted = list.some(r => r.isEncrypted === true);
            encrypted ||= cellEncrypted;
            if (!cellEncrypted) comparable.push(list.map(r => compareValue(r) ?? '').join('; '));
            cells[policyKey] = {
                value: list.map(r => r.settingValue).join('; '),
                children: list.length === 1 ? list[0].childSettingInfo ?? null : list.flatMap(r => r.childSettingInfo ?? []),
                firewallRuleCount: list.reduce((n, r) => n + (r.firewallRuleCount ?? 0), 0),
                encrypted: cellEncrypted,
            };
        }

        const differs = new Set(comparable).size > 1;
        const status: CompareStatus = differs ? 'different' : encrypted ? 'notComparable' : missing ? 'partial' : 'same';
        result.push({ id: key, key, source: entry.source, label: entry.label, cells, status });
    }

    return result.sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.label.localeCompare(b.label));
}

export interface AssignmentTarget {
    kind: AssignmentKind;
    odataType: string;
    groupId: string | null;
    filterId: string | null;
    filterType: 'include' | 'exclude' | null;
}

const EMPTY_GUID = /^0{8}-0{4}-0{4}-0{4}-0{12}$/;

/** The target of an assignment: its kind from the @odata.type, the group, and the filter (none for an empty or all-zero id or type "none"). */
export function targetOf(assignment: CompareAssignment): AssignmentTarget {
    const odataType = assignment.target?.['@odata.type'] ?? '';
    const suffix = odataType.split('.').pop()?.toLowerCase() ?? '';
    const kind: AssignmentKind = suffix === 'groupassignmenttarget' ? 'include'
        : suffix === 'exclusiongroupassignmenttarget' ? 'exclude'
            : suffix === 'alldevicesassignmenttarget' ? 'allDevices'
                : suffix === 'alllicensedusersassignmenttarget' ? 'allUsers'
                    : 'other';
    const rawFilterId = assignment.target?.deviceAndAppManagementAssignmentFilterId?.trim() ?? '';
    const rawFilterType = assignment.target?.deviceAndAppManagementAssignmentFilterType?.trim().toLowerCase() ?? '';
    const hasFilter = rawFilterId !== '' && !EMPTY_GUID.test(rawFilterId) && rawFilterType !== 'none';
    return {
        kind,
        odataType,
        groupId: assignment.target?.groupId ?? null,
        filterId: hasFilter ? rawFilterId : null,
        filterType: hasFilter ? (rawFilterType === 'exclude' ? 'exclude' : 'include') : null,
    };
}

export interface CompareAssignmentRow extends Record<string, unknown> {
    id: string;
    target: AssignmentTarget;
    presentIn: Record<string, boolean>;
    status: AssignmentCompareStatus;
}

/** One row per distinct target (kind, group, filter, filter type), with a ✓ per policy that has it. */
export function compareAssignments(policies: Pick<ComparePolicy, 'key' | 'assignments'>[]): CompareAssignmentRow[] {
    const rows = new Map<string, CompareAssignmentRow>();
    for (const policy of policies) {
        for (const assignment of policy.assignments ?? []) {
            const target = targetOf(assignment);
            const key = [target.kind === 'other' ? target.odataType : target.kind, target.groupId ?? '', target.filterId ?? '', target.filterType ?? '']
                .join('|').toLowerCase();
            let row = rows.get(key);
            if (!row) {
                row = { id: key, target, presentIn: Object.fromEntries(policies.map(p => [p.key, false])), status: 'different' };
                rows.set(key, row);
            }
            row.presentIn[policy.key] = true;
        }
    }
    const list = Array.from(rows.values());
    for (const row of list) row.status = policies.every(p => row.presentIn[p.key]) ? 'same' : 'different';
    return list.sort((a, b) => (a.status === b.status ? 0 : a.status === 'different' ? -1 : 1));
}
