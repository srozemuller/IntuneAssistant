'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronRight, Columns3, Minus, Monitor, Users, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DataTable } from '@/components/DataTable';
import { useApiRequest } from '@/hooks/useApiRequest';
import { useGroupDisplayNames } from '@/hooks/useGroupDisplayNames';
import { ASSIGNMENTS_FILTERS_ENDPOINT } from '@/lib/constants';
import {
    compareAssignments, compareSettings, type AssignmentTarget, type CompareAssignment, type CompareCell, type CompareChild,
    type CompareAssignmentRow, type CompareSettingInput, type CompareSettingRow, type CompareStatus,
} from '@/lib/policySettingsCompare';

export interface PolicySettingsComparePolicy {
    key: string;
    policyId: string;
    policyName: string;
    source: string;
    platform: string;
    isAssigned: boolean;
    assignments: CompareAssignment[];
}

interface Props {
    policies: PolicySettingsComparePolicy[];
    /** All loaded rows of the selected policies, not filtered or searched. */
    rows: CompareSettingInput[];
    sourceLabel: Record<string, string>;
    sourceBadgeClass: Record<string, string>;
    onRemovePolicy: (key: string) => void;
    onClose: () => void;
}

const STATUS_BADGE: Record<CompareStatus, { label: string; className: string }> = {
    same: { label: 'Same', className: 'bg-secondary text-secondary-foreground' },
    different: { label: 'Different', className: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-900/30 dark:text-red-300 dark:border-red-700' },
    partial: { label: 'Not in every policy', className: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-700' },
    notComparable: { label: 'Not comparable', className: 'text-muted-foreground' },
};

function ChildList({ items }: { items: CompareChild[] }) {
    return (
        <div className="ml-3 mt-1 space-y-1 border-l-2 border-gray-200 dark:border-gray-700 pl-2">
            {items.map((c, i) => (
                <div key={i} className="text-xs">
                    <div className="font-medium text-gray-700 dark:text-gray-300">{c.name}</div>
                    {c.value && <div className="text-muted-foreground break-words">{c.value}</div>}
                    {c.children && c.children.length > 0 && <ChildList items={c.children} />}
                </div>
            ))}
        </div>
    );
}

function SettingCell({ cell, differs }: { cell: CompareCell | null; differs: boolean }) {
    const [open, setOpen] = useState(false);
    if (!cell) return <span className="text-sm text-muted-foreground italic">Not configured</span>;
    if (cell.encrypted) return <span className="text-sm text-muted-foreground italic">Encrypted (not shown)</span>;

    const children = cell.children ?? [];
    const toggle = cell.firewallRuleCount > 0
        ? `${cell.firewallRuleCount} firewall rule${cell.firewallRuleCount === 1 ? '' : 's'}`
        : children.length > 0 ? `${children.length} child setting${children.length === 1 ? '' : 's'}` : null;
    return (
        <div className="space-y-1">
            <span title={cell.value} className="block">
                <span className={`text-sm line-clamp-2 break-words ${differs ? 'text-red-600 dark:text-red-400' : 'text-foreground'}`}>
                    {cell.firewallRuleCount > 0 ? toggle : cell.value}
                </span>
            </span>
            {toggle && children.length > 0 && (
                <button type="button" onClick={() => setOpen(v => !v)} className="flex items-center gap-1 text-xs text-primary hover:underline">
                    {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                    {cell.firewallRuleCount > 0 ? (open ? 'Hide rules' : 'Show rules') : toggle}
                </button>
            )}
            {open && children.length > 0 && <ChildList items={children} />}
        </div>
    );
}

interface AssignmentFilterItem {
    id: string;
    displayName: string;
}

export function PolicySettingsCompare({ policies, rows, sourceLabel, sourceBadgeClass, onRemovePolicy, onClose }: Props) {
    const { request } = useApiRequest();
    const [onlyDifferences, setOnlyDifferences] = useState(true);
    const [filterNames, setFilterNames] = useState<Record<string, string>>({});
    const enoughPolicies = policies.length >= 2;

    const settingRows = useMemo(() => (enoughPolicies ? compareSettings(policies, rows) : []), [enoughPolicies, policies, rows]);
    const assignmentRows = useMemo(() => (enoughPolicies ? compareAssignments(policies) : []), [enoughPolicies, policies]);

    const counts = useMemo(() => ({
        total: settingRows.length,
        different: settingRows.filter(r => r.status === 'different').length,
        partial: settingRows.filter(r => r.status === 'partial').length,
        same: settingRows.filter(r => r.status === 'same').length,
        notComparable: settingRows.filter(r => r.status === 'notComparable').length,
    }), [settingRows]);

    const shownSettings = useMemo(
        () => (onlyDifferences ? settingRows.filter(r => r.status === 'different' || r.status === 'partial') : settingRows),
        [onlyDifferences, settingRows],
    );

    const groupIds = useMemo(
        () => Array.from(new Set(assignmentRows.map(r => r.target.groupId).filter((id): id is string => !!id))).sort((a, b) => a.localeCompare(b)),
        [assignmentRows],
    );
    const groupNames = useGroupDisplayNames(groupIds);

    // One read of the tenant's assignment filters, only when an assignment has a filter.
    const needsFilters = assignmentRows.some(r => r.target.filterId);
    useEffect(() => {
        if (!needsFilters) return;
        let active = true;
        request<{ data: AssignmentFilterItem[] }>(ASSIGNMENTS_FILTERS_ENDPOINT, {
            method: 'GET',
            headers: { 'Content-Type': 'application/json' },
        }).then(resp => {
            const list = resp?.data?.data;
            if (active && Array.isArray(list)) setFilterNames(Object.fromEntries(list.map(f => [String(f.id).toLowerCase(), f.displayName])));
        }).catch(() => { /* the filter shows as "Unknown filter" */ });
        return () => { active = false; };
    }, [needsFilters, request]);

    const targetLabel = useCallback((target: AssignmentTarget): string => {
        switch (target.kind) {
            case 'allDevices': return 'All devices';
            case 'allUsers': return 'All users';
            case 'include':
            case 'exclude': return target.groupId ? (groupNames[target.groupId]?.displayName ?? target.groupId) : 'Unknown group';
            default: return target.odataType.split('.').pop() || 'Other target';
        }
    }, [groupNames]);

    const settingColumns = useMemo(() => [
        {
            key: 'label',
            label: 'Setting',
            width: 260,
            minWidth: 160,
            render: (value: unknown, row: Record<string, unknown>) => (
                <div className="space-y-0.5">
                    <div className="font-medium text-foreground">{String(value ?? '')}</div>
                    <div className="text-xs text-muted-foreground">{sourceLabel[String(row.source)] ?? String(row.source)}</div>
                </div>
            ),
        },
        ...policies.map(p => ({
            key: `cell:${p.key}`,
            label: p.policyName,
            width: 220,
            minWidth: 140,
            sortable: false,
            searchable: false,
            render: (_value: unknown, row: Record<string, unknown>) => {
                const r = row as CompareSettingRow;
                return <SettingCell cell={r.cells[p.key] ?? null} differs={r.status === 'different'} />;
            },
        })),
        {
            key: 'status',
            label: 'Status',
            width: 150,
            minWidth: 120,
            render: (value: unknown) => {
                const badge = STATUS_BADGE[value as CompareStatus] ?? STATUS_BADGE.same;
                return <Badge variant="outline" className={`text-xs ${badge.className}`}>{badge.label}</Badge>;
            },
        },
    ], [policies, sourceLabel]);

    const assignmentColumns = useMemo(() => [
        {
            key: 'target',
            label: 'Target',
            width: 300,
            minWidth: 200,
            render: (_value: unknown, row: Record<string, unknown>) => {
                const target = (row as CompareAssignmentRow).target;
                const Icon = target.kind === 'include' || target.kind === 'exclude' ? Users : Monitor;
                return (
                    <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                            <Icon className="h-4 w-4 text-muted-foreground shrink-0" />
                            <span className="font-medium text-foreground">{targetLabel(target)}</span>
                            {target.kind === 'exclude'
                                ? <Badge variant="outline" className="text-xs bg-red-50 text-red-700 border-red-200 dark:bg-red-900/30 dark:text-red-300">Exclude</Badge>
                                : <Badge variant="outline" className="text-xs bg-green-50 text-green-700 border-green-200 dark:bg-green-900/30 dark:text-green-300">Include</Badge>}
                        </div>
                        <div className="text-xs text-muted-foreground pl-6">
                            {target.filterId
                                ? `Filter: ${filterNames[target.filterId.toLowerCase()] ?? 'Unknown filter'} (${target.filterType === 'exclude' ? 'Exclude' : 'Include'})`
                                : 'No filter'}
                        </div>
                    </div>
                );
            },
        },
        ...policies.map(p => {
            const count = p.assignments.length;
            return {
                key: `present:${p.key}`,
                label: `${p.policyName} · ${count === 0 ? 'No assignments' : `${count} assignment${count === 1 ? '' : 's'}`}`,
                width: 200,
                minWidth: 120,
                sortable: false,
                searchable: false,
                render: (_value: unknown, row: Record<string, unknown>) => (row as CompareAssignmentRow).presentIn[p.key]
                    ? <Check className="h-4 w-4 text-green-600 dark:text-green-400" aria-label="Assigned" />
                    : <Minus className="h-4 w-4 text-muted-foreground" aria-label="Not assigned" />,
            };
        }),
        {
            key: 'status',
            label: 'Status',
            width: 140,
            minWidth: 110,
            render: (value: unknown) => value === 'same'
                ? <Badge variant="outline" className={`text-xs ${STATUS_BADGE.same.className}`}>In every policy</Badge>
                : <Badge variant="outline" className={`text-xs ${STATUS_BADGE.different.className}`}>Differs</Badge>,
        },
    ], [policies, targetLabel, filterNames]);

    // Group and filter names are searchable in the Assignments tab.
    const assignmentData = useMemo(() => assignmentRows.map(r => ({
        ...r,
        targetName: targetLabel(r.target),
        filterName: r.target.filterId ? filterNames[r.target.filterId.toLowerCase()] ?? '' : '',
    })), [assignmentRows, targetLabel, filterNames]);

    const assignmentsInEvery = assignmentRows.filter(r => r.status === 'same').length;

    return (
        <Card data-testid="policy-settings-compare" className="bg-white/60 dark:bg-gray-900/30 backdrop-blur-lg border border-white/30 dark:border-white/10">
            <CardHeader className="pb-2">
                <CardTitle className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2">
                        <Columns3 className="h-5 w-5" />
                        Compare {policies.length} {policies.length === 1 ? 'policy' : 'policies'}
                    </span>
                    <Button variant="ghost" size="sm" onClick={onClose}>
                        <X className="h-4 w-4 mr-1" /> Close
                    </Button>
                </CardTitle>
                <p className="text-xs text-muted-foreground">All loaded settings of these policies; filters and search do not apply here.</p>
                <div className="flex flex-wrap gap-2 pt-1">
                    {policies.map(p => (
                        <span key={p.key} className="inline-flex items-center gap-1 rounded border px-2 py-1 text-xs bg-background">
                            <span className="text-foreground">{p.policyName}</span>
                            <Badge variant="outline" className={`text-xs ${sourceBadgeClass[p.source] ?? ''}`}>{sourceLabel[p.source] ?? p.source}</Badge>
                            <button type="button" onClick={() => onRemovePolicy(p.key)} aria-label={`Remove ${p.policyName} from the compare`} className="text-muted-foreground hover:text-foreground">
                                <X className="h-3 w-3" />
                            </button>
                        </span>
                    ))}
                </div>
            </CardHeader>
            <CardContent>
                {!enoughPolicies ? (
                    <p className="text-sm text-muted-foreground py-4">Select at least two policies to compare.</p>
                ) : (
                    <Tabs defaultValue="settings">
                        <TabsList>
                            <TabsTrigger value="settings">Settings</TabsTrigger>
                            <TabsTrigger value="assignments">Assignments</TabsTrigger>
                        </TabsList>
                        <TabsContent value="settings" className="space-y-3 pt-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <label className="flex items-center gap-2 text-sm cursor-pointer">
                                    <Checkbox checked={onlyDifferences} onCheckedChange={v => setOnlyDifferences(v === true)} />
                                    Only differences
                                </label>
                                <span className="text-xs text-muted-foreground" data-testid="compare-settings-counts">
                                    {counts.total} settings · {counts.different} different · {counts.partial} not in every policy · {counts.same} same
                                    {counts.notComparable > 0 ? ` · ${counts.notComparable} not comparable` : ''}
                                </span>
                            </div>
                            <DataTable
                                data={shownSettings}
                                columns={settingColumns}
                                showPagination={true}
                                showSearch={true}
                                searchPlaceholder="Search settings and values…"
                            />
                        </TabsContent>
                        <TabsContent value="assignments" className="space-y-3 pt-2">
                            <span className="text-xs text-muted-foreground">
                                {assignmentRows.length} assignment targets · {assignmentsInEvery} in every policy · {assignmentRows.length - assignmentsInEvery} differ
                            </span>
                            <DataTable
                                data={assignmentData}
                                columns={assignmentColumns}
                                showPagination={true}
                                showSearch={true}
                                searchPlaceholder="Search groups and filters…"
                            />
                        </TabsContent>
                    </Tabs>
                )}
            </CardContent>
        </Card>
    );
}
