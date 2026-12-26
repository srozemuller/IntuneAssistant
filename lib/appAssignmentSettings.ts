// Presentation of the app assignment settings. The values and the non-default flag come from the API.
import type { AppAssignmentDefaultSettings, AppAssignmentSettings } from '../types/appAssignmentSettings';

export const APP_ASSIGNMENT_SETTINGS_DEFAULT_LABEL = 'Default';
export const APP_ASSIGNMENT_SETTINGS_DEFAULT_SENTENCE = "Default (not customised): Intune's default settings apply to this assignment.";
export const APP_ASSIGNMENT_SETTINGS_EXCLUDED_SENTENCE = 'This group is excluded: it does not get the app, so no assignment settings apply.';
export const APP_ASSIGNMENT_SETTINGS_NOT_ASSIGNED_SENTENCE = 'This app has no assignment, so there are no assignment settings.';
export const APP_ASSIGNMENT_SETTINGS_UNSUPPORTED_SENTENCE =
    'Intune returned settings of a kind Intune Assistant does not read yet. They are not shown, and they are not counted as default.';
export const APP_ASSIGNMENT_SETTINGS_NOT_APPLICABLE = '—';

export const APP_ASSIGNMENT_SETTINGS_FILTER_OPTIONS = [
    { label: 'Non-default', value: 'non-default' },
    { label: 'Default', value: 'default' },
];

export type AppAssignmentSettingColumn = 'deadline' | 'restart' | 'notifications' | 'deliveryOptimization';

export const APP_ASSIGNMENT_SETTING_COLUMNS: { key: AppAssignmentSettingColumn; label: string; width: number }[] = [
    { key: 'deadline', label: 'Deadline', width: 170 },
    { key: 'restart', label: 'Restart', width: 130 },
    { key: 'notifications', label: 'Notifications', width: 130 },
    { key: 'deliveryOptimization', label: 'Delivery optimization', width: 160 },
];

const UNSUPPORTED_PREFIX = 'unsupported:';

export interface AppAssignmentSettingsRow {
    isAssigned?: unknown;
    isExcluded?: unknown;
    settings?: AppAssignmentSettings | null;
    defaultSettings?: AppAssignmentDefaultSettings | null;
}

export type AppAssignmentSettingsState = 'notAssigned' | 'excluded' | 'default' | 'unsupported' | 'settings';

export function appAssignmentSettingsState(row: AppAssignmentSettingsRow): AppAssignmentSettingsState {
    if (!row.isAssigned) return 'notAssigned';
    if (row.isExcluded) return 'excluded';
    if (!row.settings) return 'default';
    return row.settings.settingsType.startsWith(UNSUPPORTED_PREFIX) ? 'unsupported' : 'settings';
}

export interface AppAssignmentSettingCellValue {
    text: string;
    kind: 'value' | 'default' | 'notApplicable' | 'unsupported';
    /** What "Default" stands for; only on a default cell. */
    tooltip?: string;
}

export function appAssignmentSettingCell(row: AppAssignmentSettingsRow, column: AppAssignmentSettingColumn): AppAssignmentSettingCellValue {
    const state = appAssignmentSettingsState(row);
    const isDefault: AppAssignmentSettingCellValue = {
        text: APP_ASSIGNMENT_SETTINGS_DEFAULT_LABEL,
        kind: 'default',
        tooltip: row.defaultSettings?.[column],
    };
    const notApplicable: AppAssignmentSettingCellValue = { text: APP_ASSIGNMENT_SETTINGS_NOT_APPLICABLE, kind: 'notApplicable' };

    if (state === 'notAssigned' || state === 'excluded') return notApplicable;
    if (state === 'default') return isDefault;

    const text = row.settings?.[column];
    if (!text) return notApplicable;
    if (state === 'unsupported') return { text, kind: 'unsupported' };
    return text === APP_ASSIGNMENT_SETTINGS_DEFAULT_LABEL ? isDefault : { text, kind: 'value' };
}

export function unsupportedSettingsType(settings: AppAssignmentSettings): string {
    return settings.settingsType.slice(UNSUPPORTED_PREFIX.length);
}

export function appAssignmentSettingsFilterValue(row: AppAssignmentSettingsRow): 'non-default' | 'default' {
    const state = appAssignmentSettingsState(row);
    return (state === 'settings' || state === 'unsupported') && row.settings?.hasNonDefaultSettings ? 'non-default' : 'default';
}

export function appAssignmentSettingExportColumns() {
    return APP_ASSIGNMENT_SETTING_COLUMNS.map(({ key, label }) => ({
        key: `settings.${key}`,
        label,
        width: 20,
        getValue: (row: Record<string, unknown>) => appAssignmentSettingCell(row, key).text,
    }));
}

/** Which row's panel is open. */
export function appAssignmentRowKey(row: Record<string, unknown>): string {
    return [row.resourceId, row.targetId, row.assignmentType, row.enrollmentType, row.isExcluded, row.filterId]
        .map(part => String(part ?? ''))
        .join('|');
}

/**
 * Whether the loaded rows carry app assignment settings. The API returns `settings` on every app row (null without settings of its
 * own). Rows without the field are no apps, or come from an API version that does not return it yet: "Default" would be wrong there.
 */
export function holdsAppSettings(rows: object[]): boolean {
    return rows.length === 0 || rows.some(row => 'settings' in row);
}

/** The settings of an app assignment are not part of the table search; other rows keep their `settings` searchable. */
export function isAppAssignmentSettingsField(key: string, value: unknown): boolean {
    if (key === 'defaultSettings') return true;
    return key === 'settings' && typeof value === 'object' && value !== null && 'hasNonDefaultSettings' in value;
}
