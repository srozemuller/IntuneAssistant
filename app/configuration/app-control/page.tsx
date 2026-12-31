'use client';

// The App Control for Business overview (#572): every App Control policy of the tenant, whether it audits or enforces,
// and on unfold its rule options and rules. Read live through GET v1/policies/configuration/app-control/overview; nothing is stored.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronRight, RefreshCw, X } from 'lucide-react';
import { AppControlPolicyDetails } from '@/components/app-control/AppControlPolicyDetails';
import { AssignmentsTableSkeleton } from '@/components/AssignmentsTableSkeleton';
import { DataTable } from '@/components/DataTable';
import { IncompleteDataNotice } from '@/components/IncompleteDataNotice';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { MultiSelect } from '@/components/ui/multi-select';
import { useApiRequest } from '@/hooks/useApiRequest';
import {
    allowAndDeny,
    filterPolicies,
    hasRuleList,
    KIND_LABEL,
    MODE_CLASS,
    MODE_LABEL,
    NONE,
    NOT_STATED,
    noticeLines,
    overviewRow,
    signersAndFileRules,
    TYPE_LABEL,
} from '@/lib/appControl';
import { APP_CONTROL_OVERVIEW_ENDPOINT } from '@/lib/constants';
import type { AppControlEnvelope, AppControlOverview, AppControlPolicy } from '@/types/appControl';

type Row = Record<string, unknown>;

const policyOf = (row: Row) => row.policy as AppControlPolicy;

const optionsOf = (labels: Record<string, string>) => Object.entries(labels).map(([value, label]) => ({ value, label }));

const TYPE_OPTIONS = [...optionsOf(TYPE_LABEL), { value: NOT_STATED, label: 'Not stated' }];

const pad = (n: number) => String(n).padStart(2, '0');

function dateText(value: string): string {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function Counter({ id, title, value, subline }: Readonly<{ id: string; title: string; value: number; subline: string }>) {
    return (
        <Card data-testid={`app-control-counter-${id}`}>
            <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">{title}</CardTitle>
            </CardHeader>
            <CardContent>
                <div className="text-2xl font-bold">{value}</div>
                <p className="text-xs text-muted-foreground">{subline}</p>
            </CardContent>
        </Card>
    );
}

function followsBaseLine(count: number): string {
    if (count === 0) return 'In this tenant';
    return count === 1 ? '1 follows its base policy' : `${count} follow their base policy`;
}

export default function AppControlPage() {
    const { request } = useApiRequest();
    // The newest `request`, so Refresh works with the current sign-in. It gets a new identity after every error, and an effect on it
    // would repeat a failed request.
    const requestRef = useRef(request);
    requestRef.current = request;
    const runRef = useRef(0);
    // undefined while loading, null when the read failed.
    const [result, setResult] = useState<AppControlOverview | null | undefined>(undefined);
    const [modes, setModes] = useState<string[]>([]);
    const [types, setTypes] = useState<string[]>([]);
    const [kinds, setKinds] = useState<string[]>([]);
    const [openId, setOpenId] = useState<string | null>(null);

    const load = useCallback(async () => {
        const run = ++runRef.current;
        setResult(undefined);
        setOpenId(null);
        try {
            const response = await requestRef.current<AppControlEnvelope>(APP_CONTROL_OVERVIEW_ENDPOINT, { method: 'GET' });
            // A newer read cancels this one, and a cancelled read answers undefined: that is not a failed read.
            if (run === runRef.current) setResult(response?.data?.data ?? null);
        } catch {
            if (run === runRef.current) setResult(null);
        }
    }, []);
    useEffect(() => { void load(); }, [load]);

    const rows = useMemo(
        () => filterPolicies(result?.policies ?? [], { modes, types, kinds }).map(overviewRow) as unknown as Row[],
        [result, modes, types, kinds]);

    const toggle = (id: string) => setOpenId(current => (current === id ? null : id));
    const filtered = modes.length + types.length + kinds.length > 0;
    const loading = result === undefined;
    const readAt = result?.generatedAt
        ? new Date(result.generatedAt).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
        : null;

    const columns = [
        {
            key: 'name',
            label: 'Policy',
            width: 340,
            render: (value: unknown, row: Row) => {
                const policy = policyOf(row);
                const open = openId === policy.id;
                return (
                    <div className="flex items-start gap-2">
                        <button
                            type="button"
                            aria-expanded={open}
                            aria-label={`Show details of ${policy.name}`}
                            onClick={() => toggle(policy.id)}
                            className="mt-0.5 rounded focus-visible:ring-2 focus-visible:ring-ring"
                        >
                            {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                        </button>
                        <div>
                            <div className="break-words">{String(value)}</div>
                            <div className="text-xs text-muted-foreground">{String(row.kind)}</div>
                        </div>
                    </div>
                );
            },
        },
        {
            key: 'mode',
            label: 'Enforcement mode',
            width: 170,
            render: (value: unknown, row: Row) => (
                <Badge variant="outline" className={MODE_CLASS[policyOf(row).enforcementMode]}>{String(value)}</Badge>
            ),
        },
        { key: 'type', label: 'Policy type', width: 130 },
        {
            key: 'assignment',
            label: 'Assignment',
            width: 130,
            render: (value: unknown, row: Row) => (policyOf(row).isAssigned
                ? <Badge variant="outline">{String(value)}</Badge>
                : <span className="text-muted-foreground">{String(value)}</span>),
        },
        {
            key: 'rules',
            label: 'Rules',
            width: 200,
            sortValue: (row: Row) => (hasRuleList(policyOf(row)) ? policyOf(row).ruleCounts.total : -1),
            render: (value: unknown, row: Row) => {
                const policy = policyOf(row);
                if (!hasRuleList(policy)) return <span className="text-muted-foreground">{String(value)}</span>;
                return (
                    <div>
                        <div>{signersAndFileRules(policy.ruleCounts)}</div>
                        <div className="text-xs text-muted-foreground">{allowAndDeny(policy.ruleCounts)}</div>
                    </div>
                );
            },
        },
        { key: 'version', label: 'Version', width: 110 },
        {
            key: 'lastModified',
            label: 'Last modified',
            width: 160,
            render: (value: unknown) => (value === NONE ? NONE : dateText(String(value))),
        },
        { key: 'policyId', label: 'PolicyID', width: 280, defaultHidden: true },
        { key: 'basePolicyId', label: 'BasePolicyID', width: 280, defaultHidden: true },
        { key: 'ruleOptions', label: 'Rule options', width: 320, defaultHidden: true },
    ];

    return (
        <div className="p-4 lg:p-8 space-y-6 w-full max-w-none">
            <div className="flex items-start gap-4">
                <div className="flex-1">
                    <h1 className="text-3xl font-bold tracking-tight">
                        App Control for Business
                    </h1>
                    <p className="text-muted-foreground mt-2">
                        Every App Control for Business policy in this tenant: whether it audits or enforces, its rule options and its rules.
                        This is what the policy says, not what a device runs.
                        {readAt ? ` Read live from Intune at ${readAt}; nothing is stored.` : ' Read live from Intune; nothing is stored.'}
                    </p>
                </div>
                <Button variant="outline" onClick={() => void load()} disabled={loading}>
                    <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
                    Refresh
                </Button>
            </div>

            {loading && <AssignmentsTableSkeleton showStats={true} statsCount={4} showFilters={true} tableRows={8} tableColumns={7} />}

            {result === null && (
                <Card className="border-red-200 bg-red-50 dark:bg-red-900/20 dark:border-red-800">
                    <CardContent className="pt-6 flex items-center gap-3 text-red-600 dark:text-red-400">
                        <AlertTriangle className="h-5 w-5" />
                        <span className="font-medium flex-1">The App Control policies could not be read.</span>
                        <Button variant="outline" size="sm" onClick={() => void load()}>Try again</Button>
                    </CardContent>
                </Card>
            )}

            {result && result.policies.length === 0 && (
                <Card className="border-dashed">
                    <CardContent className="py-8 text-center space-y-2">
                        <p className="font-medium">No App Control for Business policies in this tenant.</p>
                        <p className="text-sm text-muted-foreground">In Intune they are under Endpoint security, App Control for Business.</p>
                    </CardContent>
                </Card>
            )}

            {result && result.policies.length > 0 && (
                <>
                    <IncompleteDataNotice warnings={noticeLines(result.policies)} />

                    <div className="grid gap-4 grid-cols-2 md:grid-cols-4">
                        <Counter id="policies" title="App Control policies" value={result.counters.policies}
                            subline={followsBaseLine(result.counters.followsBase)} />
                        <Counter id="audit" title="Audit" value={result.counters.audit} subline="Logs only, blocks nothing" />
                        <Counter id="enforced" title="Enforced" value={result.counters.enforced} subline="Blocks what is not allowed" />
                        <Counter id="unknown" title="Unknown" value={result.counters.unknown}
                            subline={result.counters.unknown > 0 ? 'Not read or not recognised, see the notice' : 'Not read or not recognised'} />
                    </div>

                    <Card data-testid="app-control-filters">
                        <CardHeader className="flex flex-row items-center justify-between space-y-0">
                            <CardTitle className="text-base">Filters</CardTitle>
                            <Button variant="ghost" size="sm" disabled={!filtered}
                                onClick={() => { setModes([]); setTypes([]); setKinds([]); }}>
                                <X className="h-4 w-4 mr-1" />
                                Clear All
                            </Button>
                        </CardHeader>
                        <CardContent className="grid gap-4 md:grid-cols-3">
                            <div className="space-y-2">
                                <p className="text-sm font-medium">Enforcement mode</p>
                                <MultiSelect options={optionsOf(MODE_LABEL)} selected={modes} onChange={setModes} placeholder="Select modes..." />
                            </div>
                            <div className="space-y-2">
                                <p className="text-sm font-medium">Policy type</p>
                                <MultiSelect options={TYPE_OPTIONS} selected={types} onChange={setTypes} placeholder="Select types..." />
                            </div>
                            <div className="space-y-2">
                                <p className="text-sm font-medium">Kind</p>
                                <MultiSelect options={optionsOf(KIND_LABEL)} selected={kinds} onChange={setKinds} placeholder="Select kinds..." />
                            </div>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardContent className="p-0">
                            {rows.length === 0 ? (
                                <p className="py-8 text-center text-sm text-muted-foreground">No policies match the filters.</p>
                            ) : (
                                <DataTable
                                    data={rows}
                                    columns={columns}
                                    searchPlaceholder="Search by policy name..."
                                    searchExcludeKeys={['policy']}
                                    onRowClick={row => toggle(policyOf(row).id)}
                                    expandedRowRender={row => (openId === policyOf(row).id ? <AppControlPolicyDetails policy={policyOf(row)} /> : null)}
                                />
                            )}
                        </CardContent>
                    </Card>
                </>
            )}
        </div>
    );
}
