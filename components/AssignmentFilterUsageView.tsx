'use client';
// components/AssignmentFilterUsageView.tsx
//
// The Filter overview of the Filter assignments page (#1487): every assignment filter of the tenant with its rule and the number of
// assignments that use it, include and exclude apart, and its export. The counts are only shown while the page holds every assignment
// of the tenant (hasAllAssignments); before that the view offers the page's own full load. The rows and the export columns come from
// lib/assignmentFilterUsage.ts.

import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Filter, List, ListFilter } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DataTable } from '@/components/DataTable';
import { ExportButton } from '@/components/ExportButton';
import { MultiSelect } from '@/components/ui/multi-select';
import { ITEMS_PER_PAGE } from '@/lib/constants';
import { filterRowsBySearchTerm } from '@/lib/tableSearch';
import {
    assignmentFilterUsageExportData,
    buildAssignmentFilterUsageRows,
    filterUsagePlatformOptions,
    filterUsageRowsForPlatforms,
    formatFilterLastModified,
    isFilterInUse,
    FILTER_USAGE_COLUMNS,
    FILTER_USAGE_SEARCH_EXCLUDE_KEYS,
    type AssignmentFilterUsageRow,
    type FilterUsageAssignment,
    type FilterUsageFilter,
} from '@/lib/assignmentFilterUsage';

export type FilterAssignmentsView = 'assignments' | 'filters';

export function FilterAssignmentsViewSwitch({ view, onChange }: { view: FilterAssignmentsView; onChange: (view: FilterAssignmentsView) => void }) {
    return (
        <div className="inline-flex rounded-md border border-gray-300 dark:border-gray-600 overflow-hidden" role="group" aria-label="View">
            <Button
                variant={view === 'assignments' ? 'secondary' : 'ghost'}
                size="sm"
                className="rounded-none"
                onClick={() => onChange('assignments')}
                aria-pressed={view === 'assignments'}
            >
                <List className="h-4 w-4 mr-2" />
                Assignments
            </Button>
            <Button
                variant={view === 'filters' ? 'secondary' : 'ghost'}
                size="sm"
                className="rounded-none border-l border-gray-300 dark:border-gray-600"
                onClick={() => onChange('filters')}
                aria-pressed={view === 'filters'}
            >
                <ListFilter className="h-4 w-4 mr-2" />
                Filter overview
            </Button>
        </div>
    );
}

interface AssignmentFilterUsageViewProps {
    filters: FilterUsageFilter[];
    assignments: FilterUsageAssignment[];
    hasAllAssignments: boolean;
    loading: boolean;
    filtersLoadFailed: boolean;
    onLoad: () => void;
}

const CARD_CLASS = 'relative overflow-hidden transition-all duration-300 hover:shadow-2xl bg-white/60 dark:bg-gray-900/30 backdrop-blur-lg border border-white/30 dark:border-white/10';

const asRow = (row: Record<string, unknown>) => row as AssignmentFilterUsageRow;

const countCell = (value: unknown) => {
    const count = Number(value) || 0;
    return <span className={count === 0 ? 'text-muted-foreground' : 'font-medium'}>{count}</span>;
};

const timestamp = (value: unknown): number => {
    const time = typeof value === 'string' && value ? new Date(value).getTime() : NaN;
    return Number.isNaN(time) ? 0 : time;
};

const RENDERERS: Record<string, Partial<{ render: (value: unknown, row: Record<string, unknown>) => React.ReactNode; sortValue: (row: Record<string, unknown>) => number | string; width: number }>> = {
    displayName: { render: value => <span className="font-medium">{String(value ?? '')}</span>, width: 200 },
    description: {
        render: value => (value ? <span className="text-sm text-muted-foreground">{String(value)}</span> : <span className="text-muted-foreground">—</span>),
        width: 200,
    },
    platform: { render: value => <Badge variant="outline" className="text-xs">{String(value ?? '')}</Badge> },
    rule: {
        render: value => <code className="text-xs font-mono whitespace-pre-wrap break-all">{String(value ?? '')}</code>,
        width: 360,
    },
    managementType: { render: value => <Badge variant="secondary" className="text-xs">{String(value ?? '')}</Badge> },
    lastModifiedDateTime: {
        render: value => <span className="text-sm text-muted-foreground">{formatFilterLastModified(value)}</span>,
        sortValue: row => timestamp(asRow(row).lastModifiedDateTime),
    },
    includeCount: { render: countCell, sortValue: row => asRow(row).includeCount },
    excludeCount: { render: countCell, sortValue: row => asRow(row).excludeCount },
};

const TABLE_COLUMNS = FILTER_USAGE_COLUMNS.map(({ key, label }) => ({ key, label, ...RENDERERS[key] }));

export function AssignmentFilterUsageView({ filters, assignments, hasAllAssignments, loading, filtersLoadFailed, onLoad }: AssignmentFilterUsageViewProps) {
    const [platforms, setPlatforms] = useState<string[]>([]);
    const [tableSearchTerm, setTableSearchTerm] = useState('');
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(ITEMS_PER_PAGE);

    useEffect(() => {
        setCurrentPage(1);
    }, [platforms, tableSearchTerm]);

    const rows = useMemo(
        () => (hasAllAssignments ? buildAssignmentFilterUsageRows(filters, assignments) : []),
        [filters, assignments, hasAllAssignments],
    );
    const platformOptions = useMemo(() => filterUsagePlatformOptions(rows), [rows]);
    const shownRows = useMemo(() => filterUsageRowsForPlatforms(rows, platforms), [rows, platforms]);
    const exportRows = useMemo(
        () => filterRowsBySearchTerm(shownRows, tableSearchTerm, FILTER_USAGE_SEARCH_EXCLUDE_KEYS),
        [shownRows, tableSearchTerm],
    );

    if (loading) return null;

    if (!hasAllAssignments) {
        return (
            <Card className={CARD_CLASS}>
                <CardHeader className="text-center pb-4">
                    <Filter className="h-12 w-12 text-gray-400 dark:text-gray-500 mx-auto mb-4" />
                    <CardTitle className="text-xl">Filters and their usage</CardTitle>
                    <CardDescription className="text-gray-600 dark:text-gray-300 max-w-md mx-auto">
                        Counting where each filter is used needs every assignment of the tenant. This loads the same data as Load Assignments.
                    </CardDescription>
                </CardHeader>
                <CardContent className="text-center">
                    <Button onClick={onLoad} className="inline-flex items-center gap-2">
                        <Filter className="h-4 w-4" />
                        Load Filter Usage
                    </Button>
                </CardContent>
            </Card>
        );
    }

    if (filtersLoadFailed) {
        return (
            <Card className="border-red-200">
                <CardContent className="p-6">
                    <div className="flex items-center gap-2 text-red-600">
                        <AlertTriangle className="h-5 w-5" />
                        <span className="font-medium">The assignment filters could not be loaded.</span>
                    </div>
                    <p className="text-sm text-gray-600 dark:text-gray-300 mt-2">
                        Their usage cannot be counted without them. Try again.
                    </p>
                    <Button onClick={onLoad} className="mt-4 inline-flex items-center gap-2" variant="outline">
                        <Filter className="h-4 w-4" />
                        Load Filter Usage
                    </Button>
                </CardContent>
            </Card>
        );
    }

    if (filters.length === 0) {
        return (
            <Card className={CARD_CLASS}>
                <CardHeader className="text-center py-8">
                    <Filter className="h-12 w-12 text-gray-400 dark:text-gray-500 mx-auto mb-4" />
                    <CardTitle className="text-xl">No assignment filters</CardTitle>
                    <CardDescription className="text-gray-600 dark:text-gray-300">
                        This tenant has no assignment filters.
                    </CardDescription>
                </CardHeader>
            </Card>
        );
    }

    const inUse = rows.filter(isFilterInUse).length;

    return (
        <Card className={CARD_CLASS}>
            <CardHeader className="pb-4">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                    <div>
                        <CardTitle>Assignment filters</CardTitle>
                        <CardDescription className="text-gray-600 dark:text-gray-300 mt-1">
                            {rows.length} filters · {inUse} in use · {rows.length - inUse} not used
                        </CardDescription>
                    </div>
                    {exportRows.length > 0 && (
                        <ExportButton data={assignmentFilterUsageExportData(exportRows)} variant="outline" size="sm" />
                    )}
                </div>
                {platformOptions.length > 0 && (
                    <div className="pt-3 max-w-md space-y-1">
                        <label className="text-sm font-medium">Platform</label>
                        <MultiSelect
                            options={platformOptions}
                            selected={platforms}
                            onChange={setPlatforms}
                            placeholder="Select platforms..."
                        />
                    </div>
                )}
            </CardHeader>
            <CardContent className="p-0">
                <DataTable
                    data={shownRows}
                    columns={TABLE_COLUMNS}
                    className="min-w-full"
                    searchPlaceholder="Search filters by name, description, rule or ID..."
                    searchExcludeKeys={FILTER_USAGE_SEARCH_EXCLUDE_KEYS}
                    onSearchChange={setTableSearchTerm}
                    showPagination={true}
                    currentPage={currentPage}
                    itemsPerPage={itemsPerPage}
                    onPageChange={setCurrentPage}
                    onItemsPerPageChange={setItemsPerPage}
                />
            </CardContent>
        </Card>
    );
}
