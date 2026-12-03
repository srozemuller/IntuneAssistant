// lib/assignmentFilterUsage.ts
//
// The Filter overview of the Filter assignments page (#1487): one row per assignment filter with the number of assignments that use it,
// include and exclude counted apart, and the export of those rows. The filter of an assignment is read with targetOf (#1270): an empty
// id, the all-zero GUID or the type "none" mean no filter, "exclude" is exclude and any other type with an id is include, whatever its
// case. Filter ids are compared without case. Pure, so it can be tested on its own.

import { targetOf } from './policySettingsCompare.ts';
import { exportCellText } from './exportCellText.ts';

export interface FilterUsageFilter {
    id: string;
    displayName?: string | null;
    description?: string | null;
    platform?: string | null;
    rule?: string | null;
    assignmentFilterManagementType?: string | null;
    lastModifiedDateTime?: string | null;
}

export interface FilterUsageAssignment {
    filterId?: string | null;
    filterType?: string | null;
}

export interface FilterUsageCount {
    include: number;
    exclude: number;
}

const filterKey = (id: string): string => id.trim().toLowerCase();

/** The include and exclude uses per filter id (lower case) over the given assignments. An assignment without a filter adds nothing. */
export function countFilterUsage(assignments: readonly FilterUsageAssignment[]): Map<string, FilterUsageCount> {
    const counts = new Map<string, FilterUsageCount>();
    for (const assignment of assignments) {
        const target = targetOf({
            target: {
                deviceAndAppManagementAssignmentFilterId: assignment?.filterId ?? null,
                deviceAndAppManagementAssignmentFilterType: assignment?.filterType ?? null,
            },
        });
        if (target.filterId === null) continue;
        const key = filterKey(target.filterId);
        const count = counts.get(key) ?? { include: 0, exclude: 0 };
        if (target.filterType === 'exclude') count.exclude += 1;
        else count.include += 1;
        counts.set(key, count);
    }
    return counts;
}

export interface AssignmentFilterUsageRow extends Record<string, unknown> {
    id: string;
    displayName: string;
    description: string;
    platform: string;
    rule: string;
    managementType: string;
    lastModifiedDateTime: string;
    includeCount: number;
    excludeCount: number;
}

const text = (value: string | null | undefined): string => (typeof value === 'string' ? value : '');

/** One row per filter, every filter, with its counts (0 when unused). Sorted by name, then by id. */
export function buildAssignmentFilterUsageRows(
    filters: readonly FilterUsageFilter[],
    assignments: readonly FilterUsageAssignment[],
): AssignmentFilterUsageRow[] {
    const counts = countFilterUsage(assignments);
    return filters
        .map(filter => {
            const id = text(filter.id);
            const count = counts.get(filterKey(id)) ?? { include: 0, exclude: 0 };
            return {
                id,
                displayName: text(filter.displayName),
                description: text(filter.description),
                platform: filter.platform || 'All',
                rule: text(filter.rule),
                managementType: filter.assignmentFilterManagementType || 'Devices',
                lastModifiedDateTime: text(filter.lastModifiedDateTime),
                includeCount: count.include,
                excludeCount: count.exclude,
            };
        })
        .sort((a, b) =>
            a.displayName.localeCompare(b.displayName, undefined, { sensitivity: 'base' }) || a.id.localeCompare(b.id));
}

/** The columns of the view and of the export, in view order. */
export const FILTER_USAGE_COLUMNS: ReadonlyArray<{ key: keyof AssignmentFilterUsageRow & string; label: string }> = [
    { key: 'displayName', label: 'Filter' },
    { key: 'description', label: 'Description' },
    { key: 'platform', label: 'Platform' },
    { key: 'rule', label: 'Rule' },
    { key: 'managementType', label: 'Management type' },
    { key: 'lastModifiedDateTime', label: 'Last modified' },
    { key: 'includeCount', label: 'Include assignments' },
    { key: 'excludeCount', label: 'Exclude assignments' },
];

/** The keys the table search skips, so it reads the name, description, rule and id. */
export const FILTER_USAGE_SEARCH_EXCLUDE_KEYS: string[] = ['platform', 'managementType', 'lastModifiedDateTime', 'includeCount', 'excludeCount'];

export const isFilterInUse = (row: AssignmentFilterUsageRow): boolean => row.includeCount + row.excludeCount > 0;

/** All rows when no platform is chosen, otherwise only the rows of the chosen platforms. */
export function filterUsageRowsForPlatforms(rows: AssignmentFilterUsageRow[], platforms: readonly string[]): AssignmentFilterUsageRow[] {
    if (platforms.length === 0) return rows;
    return rows.filter(row => platforms.includes(row.platform));
}

/** The distinct platforms of the rows, sorted. */
export function filterUsagePlatformOptions(rows: readonly AssignmentFilterUsageRow[]): { label: string; value: string }[] {
    return Array.from(new Set(rows.map(row => row.platform)))
        .sort((a, b) => a.localeCompare(b))
        .map(platform => ({ label: platform, value: platform }));
}

/** The date of a filter's last change, or '' for an empty or invalid date. */
export function formatFilterLastModified(value: unknown): string {
    if (typeof value !== 'string' || value.trim() === '') return '';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString();
}

export interface FilterUsageExportColumn {
    key: string;
    label: string;
    width: number;
    getValue: (row: Record<string, unknown>) => string;
}

// PDF widths in view order; 180 in total, the width ExportButton gives a table.
const PDF_WIDTHS: Record<string, number> = {
    displayName: 25,
    description: 25,
    platform: 18,
    rule: 50,
    managementType: 17,
    lastModifiedDateTime: 17,
    includeCount: 14,
    excludeCount: 14,
};

const COUNT_KEYS = new Set(['includeCount', 'excludeCount']);

/** The export columns: the view's columns, every value a string. A count is written as a number, so 0 is written as 0. */
export function assignmentFilterUsageExportColumns(): FilterUsageExportColumn[] {
    return FILTER_USAGE_COLUMNS.map(({ key, label }) => ({
        key,
        label,
        width: PDF_WIDTHS[key],
        getValue: (row: Record<string, unknown>) => {
            if (COUNT_KEYS.has(key)) return String(Number(row[key]) || 0);
            if (key === 'lastModifiedDateTime') return formatFilterLastModified(row[key]);
            return exportCellText(row[key]);
        },
    }));
}

export interface FilterUsageExportData {
    data: AssignmentFilterUsageRow[];
    columns: FilterUsageExportColumn[];
    filename: string;
    title: string;
    description: string;
    stats: Array<{ label: string; value: number }>;
}

/** The export of the rows the view shows. */
export function assignmentFilterUsageExportData(rows: AssignmentFilterUsageRow[]): FilterUsageExportData {
    const inUse = rows.filter(isFilterInUse).length;
    return {
        data: rows,
        columns: assignmentFilterUsageExportColumns(),
        filename: 'assignment-filters',
        title: 'Assignment Filters',
        description: 'Every assignment filter with its rule and the number of assignments that use it',
        stats: [
            { label: 'Filters', value: rows.length },
            { label: 'In use', value: inUse },
            { label: 'Not used', value: rows.length - inUse },
        ],
    };
}
