'use client';

// The unfolded view of one App Control policy (#572): ids, rule options and the rules, or why there is nothing to show.

import React from 'react';
import { Badge } from '@/components/ui/badge';
import { DataTable } from '@/components/DataTable';
import { hasRuleList, MATCH_KIND_LABEL, NONE, ruleRow, rulesNote } from '@/lib/appControl';
import type { AppControlPolicy, AppControlRule, AppControlRuleMatch } from '@/types/appControl';

const AUDIT_OPTION = 'enabled:audit mode';
const MONO_KINDS = new Set(['hash', 'certificateRoot']);

type Row = Record<string, unknown>;

function Matches({ matches }: Readonly<{ matches: AppControlRuleMatch[] }>) {
    if (matches.length === 0) return <span className="text-muted-foreground">{NONE}</span>;
    return (
        <div className="space-y-0.5">
            {matches.map((match, index) => (
                <div key={`${match.kind}-${index}`} className="break-all">
                    {MATCH_KIND_LABEL[match.kind] ?? match.kind}:{' '}
                    <span className={MONO_KINDS.has(match.kind) ? 'font-mono text-xs' : undefined}>{match.value}</span>
                </div>
            ))}
        </div>
    );
}

const RULE_COLUMNS = [
    { key: 'type', label: 'Rule type', width: 130 },
    { key: 'name', label: 'Name', width: 240 },
    {
        key: 'matches',
        label: 'Matches',
        width: 420,
        render: (_: unknown, row: Row) => <Matches matches={(row.rule as AppControlRule).matches} />,
    },
    {
        key: 'effect',
        label: 'Effect',
        width: 140,
        render: (value: unknown, row: Row) => {
            const action = (row.rule as AppControlRule).action;
            let tone = '';
            if (action === 'deny' || action === 'allowAndDeny') tone = 'text-red-600 dark:text-red-400';
            else if (!action) tone = 'text-muted-foreground';
            return <span className={tone}>{String(value)}</span>;
        },
    },
];

function Fact({ label, value }: Readonly<{ label: string; value?: string | null }>) {
    return (
        <div>
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="font-mono text-sm break-all">{value || NONE}</p>
        </div>
    );
}

export function AppControlPolicyDetails({ policy }: Readonly<{ policy: AppControlPolicy }>) {
    const warning = policy.warning ? `${policy.warning.message} Open the policy in Intune to check it.` : null;
    if (warning && !hasRuleList(policy)) {
        return (
            <div data-testid="app-control-details" className="p-4 text-sm text-amber-700 dark:text-amber-400">
                {warning}
            </div>
        );
    }

    if (policy.kind === 'builtInControls') {
        return (
            <div data-testid="app-control-details" className="p-4 space-y-2 text-sm">
                <p className="font-medium">Chosen options ({policy.ruleOptions.length})</p>
                {policy.ruleOptions.map(option => (
                    <p key={option.name}>
                        <span className="text-muted-foreground">{option.name}:</span> {option.value || NONE}
                    </p>
                ))}
                <p className="text-muted-foreground">Built-in controls have no policy XML, so there is no PolicyID, version or rule list.</p>
            </div>
        );
    }

    const note = rulesNote(policy.ruleCounts, policy.rules.length);
    return (
        <div data-testid="app-control-details" className="p-4 space-y-4">
            {warning && <p className="text-sm text-amber-700 dark:text-amber-400">{warning}</p>}
            {policy.enforcementMode === 'followsBase' && (
                <p className="text-sm">A supplemental policy has no mode of its own: it audits or enforces with the base policy named in BasePolicyID.</p>
            )}
            <div className="grid gap-3 md:grid-cols-3">
                <Fact label="PolicyID" value={policy.xmlPolicyId} />
                <Fact label="BasePolicyID" value={policy.xmlBasePolicyId} />
                <Fact label="Version" value={policy.xmlVersion} />
            </div>
            <div className="space-y-2">
                <p className="text-sm font-medium">Rule options ({policy.ruleOptions.length})</p>
                <div className="flex flex-wrap gap-2">
                    {policy.ruleOptions.map((option, index) => (
                        <Badge
                            key={`${option.name}-${index}`}
                            variant="outline"
                            className={option.name.toLowerCase() === AUDIT_OPTION ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30' : ''}
                        >
                            {option.name}
                        </Badge>
                    ))}
                </div>
            </div>
            <div className="space-y-2">
                <p className="text-sm font-medium">Rules ({policy.ruleCounts.total})</p>
                <div className="rounded-lg border bg-card">
                    <DataTable
                        data={policy.rules.map(ruleRow) as unknown as Row[]}
                        columns={RULE_COLUMNS}
                        searchPlaceholder="Search the rules..."
                        searchExcludeKeys={['rule']}
                    />
                </div>
                {note && <p className="text-xs text-muted-foreground">{note}</p>}
            </div>
        </div>
    );
}
