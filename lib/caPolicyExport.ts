// lib/caPolicyExport.ts
//
// The export columns of the Conditional Access policies overview, and the readers of a policy's targets and filters that the
// export and the table share (#1408). The "Target Users" column used to write a count of ids ("2 targets"); it now names who a
// policy targets: "All Users", the users and groups by name (by id when no name was found), the roles and the guest or external
// user types. Device and application filters are read as their mode and rule. No dependencies, so it can be tested on its own.

export type CaPolicyReadableEntry = { id?: string | null; displayName?: string | null };

export type CaPolicyExportInput = {
    displayName?: string | null;
    state?: string | null;
    modifiedDateTime?: string | null;
    grantControls?: { builtInControls?: string[] | null } | null;
    conditions?: {
        platforms?: { includePlatforms?: string[] | null } | null;
        users?: {
            includeUsers?: string[] | null;
            includeUsersReadable?: CaPolicyReadableEntry[] | null;
            includeGroups?: string[] | null;
            includeGroupsReadable?: CaPolicyReadableEntry[] | null;
            includeRoles?: unknown[] | null;
            includeGuestsOrExternalUsers?: { guestOrExternalUserTypes?: string | null } | null;
        } | null;
        devices?: unknown;
        applications?: { applicationFilter?: unknown } | null;
    } | null;
};

const SPECIAL_USER_VALUES = ['all', 'none', 'guestsorexternalusers'];

const norm = (value: string): string => value.trim().toLowerCase();

const hasValue = (list: string[] | null | undefined, value: string): boolean =>
    Array.isArray(list) && list.some(item => typeof item === 'string' && norm(item) === value);

const readableNames = (entries: CaPolicyReadableEntry[] | null | undefined): string[] =>
    (Array.isArray(entries) ? entries : [])
        .map(entry => (typeof entry?.displayName === 'string' ? entry.displayName.trim() : ''))
        .filter(name => name.length > 0);

// The ids of a list that have no readable entry with a name: written as the id itself (DEC-781).
const unresolvedIds = (ids: string[] | null | undefined, entries: CaPolicyReadableEntry[] | null | undefined): string[] => {
    const resolved = new Set(
        (Array.isArray(entries) ? entries : [])
            .filter(entry => typeof entry?.id === 'string' && typeof entry?.displayName === 'string' && entry.displayName.trim().length > 0)
            .map(entry => norm(entry.id as string)),
    );
    return (Array.isArray(ids) ? ids : [])
        .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
        .filter(id => !SPECIAL_USER_VALUES.includes(norm(id)) && !resolved.has(norm(id)))
        .map(id => id.trim());
};

export function caPolicyTargets(policy: CaPolicyExportInput): string[] {
    const users = policy?.conditions?.users;
    if (!users) return [];

    if (hasValue(users.includeUsers, 'all')) return ['All Users'];

    const targets: string[] = [
        ...readableNames(users.includeUsersReadable),
        ...readableNames(users.includeGroupsReadable),
        ...unresolvedIds(users.includeUsers, users.includeUsersReadable),
        ...unresolvedIds(users.includeGroups, users.includeGroupsReadable),
    ];

    for (const role of Array.isArray(users.includeRoles) ? users.includeRoles : []) {
        if (typeof role === 'string' && role.trim().length > 0) targets.push(`Role: ${role.trim()}`);
    }

    const typesValue = users.includeGuestsOrExternalUsers?.guestOrExternalUserTypes;
    const guestTypes = typeof typesValue === 'string'
        ? typesValue.split(',').map(part => part.trim()).filter(part => part.length > 0)
        : [];
    if (guestTypes.length > 0) {
        targets.push(`Guest or external users (${guestTypes.join(', ')})`);
    } else if (hasValue(users.includeUsers, 'guestsorexternalusers')) {
        targets.push('Guest or external users');
    }

    if (targets.length === 0 && hasValue(users.includeUsers, 'none')) return ['None'];
    return targets;
}

export function caPolicyTargetsText(policy: CaPolicyExportInput): string {
    return caPolicyTargets(policy).join(', ');
}

export interface CaPolicyFilter {
    mode: string;
    rule: string;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
    value !== null && typeof value === 'object' && !Array.isArray(value);

export function readCaFilter(value: unknown): CaPolicyFilter | null {
    if (!isObject(value)) return null;
    const { mode, rule } = value;
    if (typeof rule !== 'string' || rule.trim().length === 0) return null;
    return { mode: typeof mode === 'string' ? mode.trim() : '', rule: rule.trim() };
}

export function caPolicyDeviceFilter(policy: CaPolicyExportInput): CaPolicyFilter | null {
    const devices = policy?.conditions?.devices;
    return isObject(devices) ? readCaFilter(devices.deviceFilter) : null;
}

export function caPolicyApplicationFilter(policy: CaPolicyExportInput): CaPolicyFilter | null {
    return readCaFilter(policy?.conditions?.applications?.applicationFilter);
}

export function caFilterModeLabel(mode: string): string {
    switch (norm(mode)) {
        case 'include': return 'Include';
        case 'exclude': return 'Exclude';
        default: return mode;
    }
}

export function caFilterText(filter: CaPolicyFilter | null): string {
    if (!filter) return '';
    const label = caFilterModeLabel(filter.mode);
    return label ? `${label}: ${filter.rule}` : filter.rule;
}

export interface CaPolicyExportColumn {
    key: string;
    label: string;
    width: number;
    getValue: (row: Record<string, unknown>) => string;
}

export function caPolicyExportColumns(): CaPolicyExportColumn[] {
    const asPolicy = (row: Record<string, unknown>) => row as CaPolicyExportInput;
    return [
        { key: 'displayName', label: 'Policy Name', width: 30, getValue: (row) => String(row.displayName || '') },
        { key: 'state', label: 'State', width: 15, getValue: (row) => String(row.state || '') },
        {
            key: 'platforms',
            label: 'Platforms',
            width: 20,
            getValue: (row) => asPolicy(row).conditions?.platforms?.includePlatforms?.join(', ') || 'All platforms',
        },
        {
            key: 'grantControls',
            label: 'Grant Controls',
            width: 20,
            getValue: (row) => asPolicy(row).grantControls?.builtInControls?.join(', ') || 'None',
        },
        { key: 'targetUsers', label: 'Target Users', width: 25, getValue: (row) => caPolicyTargetsText(asPolicy(row)) },
        { key: 'deviceFilter', label: 'Device Filter', width: 25, getValue: (row) => caFilterText(caPolicyDeviceFilter(asPolicy(row))) },
        {
            key: 'applicationFilter',
            label: 'Application Filter',
            width: 25,
            getValue: (row) => caFilterText(caPolicyApplicationFilter(asPolicy(row))),
        },
        {
            key: 'modifiedDateTime',
            label: 'Last Modified',
            width: 20,
            getValue: (row) => new Date(String(row.modifiedDateTime)).toLocaleDateString(),
        },
    ];
}
