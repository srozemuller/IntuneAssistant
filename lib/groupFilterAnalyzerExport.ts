// lib/groupFilterAnalyzerExport.ts
//
// The export of the Group to Filter Analyzer (#1487): the rows the page shows after its search and filters, with the full membership
// rule and the filter analysis. Lists are joined into one cell with ", " (never ";", the CSV separator), a match is written as
// "<name> (<Exact|Partial>)" and no match as "None", the table's word. Rules are written on one line (exportCellText). Pure, so it can
// be tested on its own.

import type { GroupFilterAnalysisSummaryDto, MatchingExistingFilter } from '@/types/groupFilterAnalyzer';
import { exportCellText } from './exportCellText.ts';

export interface GroupFilterExportColumn {
    key: string;
    label: string;
    width: number;
    getValue: (row: Record<string, unknown>) => string;
}

/** The columns in export order, with their PDF widths (180 in total, the width ExportButton gives a table). */
export const GROUP_FILTER_EXPORT_COLUMNS: ReadonlyArray<{ key: keyof GroupFilterAnalysisSummaryDto & string; label: string; width: number }> = [
    { key: 'groupDisplayName', label: 'Group name', width: 28 },
    { key: 'membershipRule', label: 'Membership rule', width: 45 },
    { key: 'filterConvertibility', label: 'Convertibility', width: 18 },
    { key: 'mappableProperties', label: 'Mappable properties', width: 22 },
    { key: 'unmappableProperties', label: 'Unmappable properties', width: 22 },
    { key: 'suggestedFilterRule', label: 'Suggested filter rule', width: 25 },
    { key: 'matchingExistingFilters', label: 'Matching existing filters', width: 20 },
];

const listText = (value: unknown): string =>
    (Array.isArray(value) ? value : [])
        .filter(item => item !== null && item !== undefined && String(item).length > 0)
        .map(item => exportCellText(item))
        .join(', ');

/** The matching filters as "<name> (<matchType>)" joined with ", ", or "None" when there is none. */
export function matchingFiltersText(matches: readonly MatchingExistingFilter[] | null | undefined): string {
    const list = Array.isArray(matches) ? matches : [];
    if (list.length === 0) return 'None';
    return list.map(match => `${exportCellText(match?.displayName)} (${exportCellText(match?.matchType)})`).join(', ');
}

export function groupFilterAnalyzerExportColumns(convertibilityLabel: (value: string) => string): GroupFilterExportColumn[] {
    return GROUP_FILTER_EXPORT_COLUMNS.map(({ key, label, width }) => ({
        key,
        label,
        width,
        getValue: (row: Record<string, unknown>) => {
            const value = row[key];
            switch (key) {
                case 'filterConvertibility':
                    return typeof value === 'string' && value.length > 0 ? exportCellText(convertibilityLabel(value)) : '';
                case 'mappableProperties':
                case 'unmappableProperties':
                    return listText(value);
                case 'matchingExistingFilters':
                    return matchingFiltersText(value as MatchingExistingFilter[] | null | undefined);
                default:
                    return exportCellText(value);
            }
        },
    }));
}

export interface GroupFilterExportData {
    data: Record<string, unknown>[];
    columns: GroupFilterExportColumn[];
    filename: string;
    title: string;
    description: string;
    stats: Array<{ label: string; value: number }>;
}

/** The export of exactly the given rows, with the page's summary-card counts over those rows. */
export function groupFilterAnalyzerExportData(
    rows: GroupFilterAnalysisSummaryDto[],
    convertibilityLabel: (value: string) => string,
): GroupFilterExportData {
    const count = (predicate: (row: GroupFilterAnalysisSummaryDto) => boolean) => rows.filter(predicate).length;
    return {
        data: rows as unknown as Record<string, unknown>[],
        columns: groupFilterAnalyzerExportColumns(convertibilityLabel),
        filename: 'dynamic-groups-filter-analysis',
        title: 'Group to Filter Analyzer',
        description: 'Dynamic groups with a device rule that are used in an Intune assignment, with their membership rule and filter analysis',
        stats: [
            { label: 'Dynamic Groups', value: rows.length },
            { label: 'Convertible', value: count(row => row.filterConvertibility === 'FullyConvertible') },
            { label: 'Partial', value: count(row => row.filterConvertibility === 'PartialConvertible') },
            { label: 'Not Convertible', value: count(row => row.filterConvertibility === 'NoMappableProperties') },
            { label: 'Filter Match Found', value: count(row => (row.matchingExistingFilters?.length ?? 0) > 0) },
        ],
    };
}
