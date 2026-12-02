// The "Flat / By policy" view of the Policy Settings Overview (#1270). It follows the pattern of the Assignments
// Overview (app/assistant/assignments-overview/page.tsx), which keeps its own copy typed to its rows: that page is
// left as it is (owner's decision on #1270).

import { POLICY_SETTINGS_VIEW_MODE_KEY } from './constants.ts';

export type SettingsViewMode = 'flat' | 'byPolicy';

/** The remembered view; 'flat' for anything else, no storage, or a storage that throws (private mode). */
export function readStoredSettingsViewMode(storage?: Pick<Storage, 'getItem'> | null): SettingsViewMode {
    try {
        return storage?.getItem(POLICY_SETTINGS_VIEW_MODE_KEY) === 'byPolicy' ? 'byPolicy' : 'flat';
    } catch {
        return 'flat';
    }
}

/** One policy across sources: a Settings Catalog and a Device Configuration policy never share a key. */
export function policyKeyOf(row: { source: string; policyId: string }): string {
    return `${row.source}:${row.policyId}`;
}

export interface GroupableSettingRow extends Record<string, unknown> {
    source: string;
    policyId: string;
    isAssigned: boolean;
    status: string;
}

/**
 * A policy row of the "By policy" view: the first setting's policy-level fields (so the column renderers work unchanged),
 * its settings nested under `settings`, the counts, and the setting-level fields blanked so a collapsed policy row shows
 * its policy-level cells only (the owner's rule: grouped views keep their columns).
 */
export type PolicyGroupRow<T extends GroupableSettingRow> = T & {
    __group: true;
    __key: string;
    _id: string;
    id: string;
    settings: T[];
    settingCount: number;
    conflictCount: number;
    duplicateCount: number;
};

/** One row per policy (source + id), in first-seen order. */
export function groupSettingsByPolicy<T extends GroupableSettingRow>(rows: T[]): PolicyGroupRow<T>[] {
    const groups = new Map<string, T[]>();
    for (const row of rows) {
        const key = policyKeyOf(row);
        const list = groups.get(key);
        if (list) list.push(row);
        else groups.set(key, [row]);
    }

    return Array.from(groups.entries()).map(([key, settings]) => ({
        ...settings[0],
        __group: true as const,
        __key: key,
        _id: key,
        id: key,
        settings,
        settingCount: settings.length,
        conflictCount: settings.filter(s => s.status === 'conflict').length,
        duplicateCount: settings.filter(s => s.status === 'duplicate').length,
        isAssigned: settings.some(s => s.isAssigned),
        settingName: '',
        settingDisplayName: '',
        settingValue: '',
        settingId: undefined,
        omaUri: undefined,
        childSettingInfo: null,
        catalogMigrationInfo: null,
        status: 'ok',
        conflictPeers: [],
    }));
}

export function isPolicyGroupRow(row: Record<string, unknown>): boolean {
    return row.__group === true;
}
