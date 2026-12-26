'use client';
// The cells, columns and detail panel of the app assignment settings.
import { AlertTriangle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { AppAssignmentSettingItem } from '@/types/appAssignmentSettings';
import {
    APP_ASSIGNMENT_SETTING_COLUMNS,
    APP_ASSIGNMENT_SETTINGS_DEFAULT_SENTENCE,
    APP_ASSIGNMENT_SETTINGS_EXCLUDED_SENTENCE,
    APP_ASSIGNMENT_SETTINGS_NOT_ASSIGNED_SENTENCE,
    APP_ASSIGNMENT_SETTINGS_UNSUPPORTED_SENTENCE,
    appAssignmentSettingCell,
    appAssignmentSettingsState,
    unsupportedSettingsType,
    type AppAssignmentSettingColumn,
    type AppAssignmentSettingsRow,
} from '@/lib/appAssignmentSettings';

const UNSUPPORTED_BADGE = 'text-xs whitespace-nowrap border-amber-400 text-amber-600';

export function AppAssignmentSettingCell({ row, column }: { row: AppAssignmentSettingsRow; column: AppAssignmentSettingColumn }) {
    const { text, kind, tooltip } = appAssignmentSettingCell(row, column);
    if (kind === 'unsupported') return <Badge variant="outline" className={UNSUPPORTED_BADGE}>{text}</Badge>;
    if (kind === 'value') return <span className="text-sm">{text}</span>;
    return <span className="text-xs text-gray-500 dark:text-gray-400" title={tooltip}>{text}</span>;
}

export function appAssignmentSettingColumns() {
    return APP_ASSIGNMENT_SETTING_COLUMNS.map(({ key, label, width }) => ({
        key: `settings${key.charAt(0).toUpperCase()}${key.slice(1)}`,
        label,
        width,
        minWidth: 100,
        searchable: false,
        render: (_: unknown, row: Record<string, unknown>) => <AppAssignmentSettingCell row={row} column={key} />,
        sortValue: (row: Record<string, unknown>) => appAssignmentSettingCell(row, key).text,
        exportValue: (row: Record<string, unknown>) => appAssignmentSettingCell(row, key).text,
    }));
}

function SettingItems({ items }: { items: AppAssignmentSettingItem[] }) {
    return (
        <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-6 border border-gray-200 dark:border-gray-700 rounded-md px-3">
            {items.map(item => (
                <div key={item.name} className="flex justify-between gap-3 py-1.5 text-sm">
                    <dt className="text-gray-500 dark:text-gray-400">{item.name}</dt>
                    <dd className="text-right break-all">{item.value}</dd>
                </div>
            ))}
        </dl>
    );
}

export function AppAssignmentSettingsPanel({ row }: { row: AppAssignmentSettingsRow }) {
    const state = appAssignmentSettingsState(row);
    const settings = row.settings;
    const defaults = row.defaultSettings?.items ?? [];
    const muted = 'text-sm text-gray-600 dark:text-gray-300';

    return (
        <div className="p-4 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium">Assignment settings</span>
                {state === 'settings' && settings?.hasNonDefaultSettings && <Badge variant="outline" className="text-xs">Non-default</Badge>}
                {state === 'settings' && <span className="font-mono text-xs text-gray-500">{settings?.settingsType}</span>}
                {state === 'unsupported' && <Badge variant="outline" className={UNSUPPORTED_BADGE}>Unsupported</Badge>}
            </div>

            {state === 'settings' && settings && (
                <>
                    {settings.hasNonDefaultSettings && (
                        <p className={muted}>
                            <span className="font-medium">Differs from Intune&apos;s default:</span> {settings.summary}
                        </p>
                    )}
                    <SettingItems items={settings.items} />
                </>
            )}

            {state === 'default' && (
                <>
                    <p className={muted}>{APP_ASSIGNMENT_SETTINGS_DEFAULT_SENTENCE}</p>
                    {defaults.length > 0 && (
                        <>
                            <p className="text-sm font-medium">Default values for this kind of app</p>
                            <SettingItems items={defaults} />
                        </>
                    )}
                </>
            )}

            {state === 'excluded' && <p className={muted}>{APP_ASSIGNMENT_SETTINGS_EXCLUDED_SENTENCE}</p>}
            {state === 'notAssigned' && <p className={muted}>{APP_ASSIGNMENT_SETTINGS_NOT_ASSIGNED_SENTENCE}</p>}

            {state === 'unsupported' && settings && (
                <>
                    <p className="flex items-center gap-2 text-sm text-amber-600">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        {APP_ASSIGNMENT_SETTINGS_UNSUPPORTED_SENTENCE}
                    </p>
                    <p className="text-xs text-gray-500">
                        Kind of settings: <span className="font-mono">{unsupportedSettingsType(settings)}</span>
                    </p>
                </>
            )}
        </div>
    );
}
