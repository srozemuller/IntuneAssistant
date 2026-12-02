'use client';

import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { useMsal } from '@azure/msal-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import {
    RefreshCw, ChevronDown, ChevronRight, ChevronUp, X, AlertTriangle,
    Copy, Database, XCircle, Filter, Users, Archive, ArrowRightLeft, Check, Download
} from 'lucide-react';
import { List, Layers, Shield, Columns3 } from 'lucide-react';
import {
    POLICY_SETTINGS_ANALYSIS_ENDPOINT,
} from '@/lib/constants';
import { POLICY_SETTINGS_VIEW_MODE_KEY } from '@/lib/constants';
import { filterRowsBySearchTerm } from '@/lib/tableSearch';
import { groupSettingsByPolicy, isPolicyGroupRow, policyKeyOf, readStoredSettingsViewMode, type SettingsViewMode } from '@/lib/policySettingsView';
import {
    childSelfMatchesSearch, describeGroupSearchMatch, describeSearchMatch, findMatchingChildren, formatGroupSearchMatch, formatSearchMatch,
    SETTINGS_SEARCH_EXCLUDE_KEYS,
} from '@/lib/policySettingsSearchMatch';
import { firewallRuleNodes, isFirewallSetting, type PolicyFirewallRule } from '@/lib/policySettingsFirewall';
import { useGroupDisplayNames } from '@/hooks/useGroupDisplayNames';
import { PolicySettingsCompare, type PolicySettingsComparePolicy } from '@/components/policy-settings/PolicySettingsCompare';
import { Checkbox } from '@/components/ui/checkbox';
import { ExportButton, ExportData, ExportColumn } from '@/components/ExportButton';
import { useApiRequest } from '@/hooks/useApiRequest';
import { useExportTenantId } from '@/hooks/useExportTenantId';
import { buildExportFilename } from '@/lib/exportFilename';
import { DataTable } from '@/components/DataTable';
import { CancelledCard } from '@/components/CancelledCard';
import { AssignmentsTableSkeleton } from '@/components/AssignmentsTableSkeleton';
import { MultiSelect, Option } from '@/components/ui/multi-select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { GroupDetailsDialog } from '@/components/GroupDetailsDialog';

// ── Types ──────────────────────────────────────────────────────────────────────

interface RawChildSettingInfo {
    name: string;
    value: string | null;
    children?: RawChildSettingInfo[] | null;
}

// Child setting info after flattening — value is always a string, children nest to any depth
interface ChildSettingInfo {
    name: string;
    value: string;
    children: ChildSettingInfo[] | null;
}

interface OmaCatalogMigrationInfo {
    message: string;
    catalogSettingId: string;
    catalogDisplayName: string;
    catalogDescription: string;
    offsetUri: string;
    keywords: string[] | null;
    catalogDefinitionUrl: string;
    migrationPolicyJson: string;
}

interface PolicyAssignment {
    id?: string;
    target?: {
        groupId?: string;
        deviceAndAppManagementAssignmentFilterId?: string;
        deviceAndAppManagementAssignmentFilterType?: string;
        '@odata.type'?: string;
    };
}

// One already-flattened, already-analyzed setting row, as returned by the backend
// policy-settings-analysis endpoint (duplicate/conflict detection runs server-side).
interface AnalysisRow {
    policyId: string;
    policyName: string;
    policyType: string;
    platform: string;
    isAssigned: boolean;
    assignments: PolicyAssignment[] | null;
    settingName: string;
    // The readable name of a root group collection (#1270); missing on every other row and on an older API.
    settingDisplayName?: string | null;
    settingValueId?: string | null;
    // The rules of a firewall rules setting (#1270).
    firewallRules?: PolicyFirewallRule[] | null;
    settingValue: string;
    settingId?: string | null;
    omaUri?: string | null;
    childSettingInfo: RawChildSettingInfo[] | null;
    catalogMigrationInfo?: OmaCatalogMigrationInfo | null;
    source: 'catalog' | 'deviceconfig' | 'grouppolicy' | 'compliance';
    status: 'ok' | 'duplicate' | 'conflict';
    conflictPeers: { policyId: string; policyName: string; settingValue: string; source: string; matchedAudiences: string[] }[];
}

interface AnalysisSummary {
    total: number;
    catalog: number;
    deviceConfig: number;
    groupPolicy: number;
    compliance: number;
    duplicates: number;
    conflicts: number;
}

interface AnalysisApiResponse {
    status: string;
    message: string;
    summary: AnalysisSummary;
    data: AnalysisRow[];
}

interface FlatSetting extends Record<string, unknown> {
    _id: string;
    /** The policy key (source:policyId): DataTable selects by `id`, so ticking any row selects its policy (#1270). */
    id: string;
    settingDisplayName: string;
    settingValueId?: string;
    firewallRuleCount: number;
    policyId: string;
    policyName: string;
    policyType: string;
    platform: string;
    isAssigned: boolean;
    assignments: PolicyAssignment[];
    settingName: string;
    settingValue: string;
    source: 'catalog' | 'deviceconfig' | 'grouppolicy' | 'compliance';
    childSettingInfo: ChildSettingInfo[] | null;
    omaUri?: string;
    settingId?: string;
    catalogMigrationInfo?: OmaCatalogMigrationInfo | null;
    status: 'ok' | 'duplicate' | 'conflict';
    conflictPeers: { policyId: string; policyName: string; settingValue: string; source: string; matchedAudiences: string[] }[];
}

// ── Helpers ────────────────────────────────────────────────────────────────────

// Recursively carries child settings through to any depth (children of children of...)
function mapChildSettingInfo(list: RawChildSettingInfo[] | null | undefined): ChildSettingInfo[] | null {
    const mapped = list
        ?.filter(c => c.name != null)
        .map(c => ({
            name: c.name,
            value: c.value ?? '',
            children: mapChildSettingInfo(c.children),
        })) ?? null;
    return mapped?.length ? mapped : null;
}

// Flattens a (possibly nested) child settings tree into "name: value" pairs for display text
function flattenChildSettingText(list: ChildSettingInfo[] | null): string[] {
    if (!list) return [];
    return list.flatMap(c => [
        ...(c.value ? [`${c.name}: ${c.value}`] : []),
        ...flattenChildSettingText(c.children),
    ]);
}

function countChildSettings(list: ChildSettingInfo[]): number {
    return list.reduce((sum, c) => sum + 1 + (c.children ? countChildSettings(c.children) : 0), 0);
}

// Child matching is per search word, as the table's own search (lib/policySettingsSearchMatch.ts, #1270).
function renderChildSettingNodes(list: ChildSettingInfo[], searchTerm: string): React.ReactNode {
    return list.map((c, i) => {
        const isMatch = childSelfMatchesSearch(c, searchTerm);
        return (
            <div key={i} className={`text-xs rounded px-1 ${isMatch ? 'bg-amber-50 dark:bg-amber-900/20' : ''}`}>
                <div className={`font-medium ${isMatch ? 'text-amber-700 dark:text-amber-300' : 'text-gray-700 dark:text-gray-300'}`}>{c.name}</div>
                <div className="text-gray-500 truncate" title={c.value}>{c.value.length > 30 ? `${c.value.slice(0, 30)}…` : c.value}</div>
                {c.children && c.children.length > 0 && (
                    <div className="ml-4 space-y-1 border-l-2 border-gray-200 pl-2 mt-1">
                        {renderChildSettingNodes(c.children, searchTerm)}
                    </div>
                )}
            </div>
        );
    });
}

// Duplicate/conflict detection (which policies share a setting, whether their assignment
// audiences actually overlap) runs server-side now — this just adapts the already-analyzed
// row shape into what the table/dialogs render.
function toFlatSetting(row: AnalysisRow): FlatSetting {
    const childInfo = mapChildSettingInfo(row.childSettingInfo);
    // A firewall rules setting shows one child per rule, each with its own child settings (#1270).
    const firewallNodes = firewallRuleNodes(row.firewallRules);
    return {
        id: policyKeyOf(row),
        settingDisplayName: row.settingDisplayName ?? row.settingName,
        settingValueId: row.settingValueId ?? undefined,
        firewallRuleCount: row.firewallRules?.length ?? 0,
        _id: `${row.source}-${row.policyId}-${row.settingId ?? row.omaUri ?? row.settingName}`,
        policyId: row.policyId,
        policyName: row.policyName,
        policyType: row.policyType,
        platform: row.platform,
        isAssigned: row.isAssigned,
        assignments: row.assignments ?? [],
        settingName: row.settingName,
        settingValue: row.settingValue || flattenChildSettingText(childInfo).join(', '),
        settingId: row.settingId ?? undefined,
        omaUri: row.omaUri ?? undefined,
        source: row.source,
        childSettingInfo: firewallNodes ?? (childInfo?.length ? childInfo : null),
        catalogMigrationInfo: row.catalogMigrationInfo ?? null,
        status: row.status,
        conflictPeers: row.conflictPeers,
    };
}

// ── Conflict / Duplicate Peers Dialog ─────────────────────────────────────────

interface PeersDialogInfo {
    settingName: string;
    settingValue: string;
    policyName: string;
    status: 'duplicate' | 'conflict';
    peers: { policyId: string; policyName: string; settingValue: string; source: string; matchedAudiences: string[] }[];
}

const sourceLabelMap: Record<string, string> = {
    catalog: 'Settings Catalog',
    deviceconfig: 'Device Config',
    grouppolicy: 'Group Policy',
    compliance: 'Compliance',
};

function ConflictPeersDialog({ info, onClose }: { info: PeersDialogInfo | null; onClose: () => void }) {
    if (!info) return null;
    const isConflict = info.status === 'conflict';
    return (
        <Dialog open={!!info} onOpenChange={onClose}>
            <DialogContent className="max-w-2xl max-h-[70vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        {isConflict
                            ? <AlertTriangle className="h-5 w-5 text-red-500" />
                            : <Copy className="h-5 w-5 text-yellow-500" />}
                        {isConflict ? 'Conflicting' : 'Duplicate'} Setting
                    </DialogTitle>
                    <DialogDescription>
                        Setting <span className="font-semibold text-foreground">{info.settingName}</span> appears in multiple policies with overlapping assignments.
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4">
                    {/* Current policy */}
                    <div>
                        <p className="text-xs font-medium text-muted-foreground mb-2">THIS POLICY</p>
                        <div className={`p-3 rounded border-2 ${isConflict ? 'border-red-300 bg-red-50 dark:bg-red-900/10' : 'border-yellow-300 bg-yellow-50 dark:bg-yellow-900/10'}`}>
                            <div className="font-medium text-sm text-foreground">{info.policyName}</div>
                            <div className="text-xs text-muted-foreground mt-1">
                                Value: <span className="font-mono font-semibold text-foreground">{info.settingValue || '(empty)'}</span>
                            </div>
                        </div>
                    </div>

                    {/* Conflicting / duplicate peers */}
                    <div>
                        <p className="text-xs font-medium text-muted-foreground mb-2">
                            {isConflict ? 'CONFLICTING' : 'DUPLICATE'} IN {info.peers.length} OTHER POLIC{info.peers.length === 1 ? 'Y' : 'IES'}
                        </p>
                        <div className="space-y-2">
                            {info.peers.map((peer, i) => {
                                const valuesDiffer = peer.settingValue.toLowerCase() !== info.settingValue.toLowerCase();
                                return (
                                    <div key={i} className={`p-3 rounded border ${valuesDiffer ? 'border-red-200 bg-red-50/50 dark:bg-red-900/10' : 'border-yellow-200 bg-yellow-50/50 dark:bg-yellow-900/10'}`}>
                                        <div className="flex items-center justify-between gap-2">
                                            <div className="font-medium text-sm text-foreground">{peer.policyName}</div>
                                            <Badge variant="outline" className="text-xs shrink-0">
                                                {sourceLabelMap[peer.source] ?? peer.source}
                                            </Badge>
                                        </div>
                                        <div className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                                            Value: <span className={`font-mono font-semibold ${valuesDiffer ? 'text-red-600 dark:text-red-400' : 'text-foreground'}`}>
                                                {peer.settingValue || '(empty)'}
                                            </span>
                                            {valuesDiffer && <AlertTriangle className="h-3 w-3 text-red-500 ml-1" />}
                                        </div>
                                        <div className="text-xs text-muted-foreground mt-1.5 flex items-start gap-1">
                                            <Users className="h-3 w-3 mt-0.5 shrink-0" />
                                            <span>
                                                {peer.matchedAudiences.length > 0
                                                    ? <>{isConflict ? 'Conflict' : 'Duplicate'} because both target {peer.matchedAudiences.join(', ')}</>
                                                    : <>Assignment scope unknown for one or both policies — flagged conservatively</>}
                                            </span>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}

// ── Migration Suggestion Dialog ───────────────────────────────────────────────

interface MigrationDialogInfo {
    settingName: string;
    omaUri?: string;
    info: OmaCatalogMigrationInfo;
}

function MigrationInfoDialog({ info, onClose }: { info: MigrationDialogInfo | null; onClose: () => void }) {
    const exportTenantId = useExportTenantId();
    const [copiedField, setCopiedField] = useState<'name' | 'json' | null>(null);

    useEffect(() => {
        if (!info) setCopiedField(null);
    }, [info]);

    if (!info) return null;
    const { info: migration } = info;

    const copyText = (text: string, field: 'name' | 'json') => {
        void navigator.clipboard.writeText(text).then(() => {
            setCopiedField(field);
            setTimeout(() => setCopiedField(null), 2000);
        });
    };

    const downloadMigrationJson = () => {
        const safeName = migration.catalogDisplayName.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'migrated-policy';
        const blob = new Blob([migration.migrationPolicyJson], { type: 'application/json;charset=utf-8;' });
        const link = document.createElement('a');
        const url = URL.createObjectURL(blob);
        link.setAttribute('href', url);
        link.setAttribute('download', buildExportFilename(exportTenantId, safeName, 'json'));
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    };

    return (
        <Dialog open={!!info} onOpenChange={onClose}>
            <DialogContent className="max-w-2xl max-h-[70vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <ArrowRightLeft className="h-5 w-5 text-blue-500" />
                        Settings Catalog Migration Available
                    </DialogTitle>
                    <DialogDescription>{migration.message}</DialogDescription>
                </DialogHeader>

                <div className="space-y-4">
                    <div>
                        <p className="text-xs font-medium text-muted-foreground mb-2">CURRENT OMA-URI SETTING</p>
                        <div className="p-3 rounded border bg-muted/30">
                            <div className="font-medium text-sm text-foreground">{info.settingName}</div>
                            {info.omaUri && (
                                <div className="text-xs font-mono text-muted-foreground mt-1 break-all">{info.omaUri}</div>
                            )}
                        </div>
                    </div>

                    <div>
                        <p className="text-xs font-medium text-muted-foreground mb-2">SETTINGS CATALOG EQUIVALENT</p>
                        <div className="p-3 rounded border-2 border-blue-300 bg-blue-50 dark:bg-blue-900/10 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                                <div className="font-medium text-sm text-foreground">{migration.catalogDisplayName}</div>
                                <Button size="sm" variant="outline" className="h-7 text-xs shrink-0" onClick={() => copyText(migration.catalogDisplayName, 'name')}>
                                    {copiedField === 'name' ? <Check className="h-3 w-3 mr-1" /> : <Copy className="h-3 w-3 mr-1" />}
                                    {copiedField === 'name' ? 'Copied' : 'Copy name'}
                                </Button>
                            </div>
                            <p className="text-xs text-muted-foreground">
                                Search for this name in the Settings Catalog when creating a Configuration Policy.
                            </p>
                            {migration.catalogDescription && (
                                <p className="text-xs text-muted-foreground whitespace-pre-line">{migration.catalogDescription}</p>
                            )}
                        </div>
                    </div>

                    {migration.migrationPolicyJson && (
                        <div>
                            <div className="flex items-center justify-between mb-2">
                                <p className="text-xs font-medium text-muted-foreground">MIGRATED POLICY (JSON)</p>
                                <div className="flex items-center gap-2">
                                    <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => copyText(migration.migrationPolicyJson, 'json')}>
                                        {copiedField === 'json' ? <Check className="h-3 w-3 mr-1" /> : <Copy className="h-3 w-3 mr-1" />}
                                        {copiedField === 'json' ? 'Copied' : 'Copy'}
                                    </Button>
                                    <Button size="sm" variant="outline" className="h-7 text-xs" onClick={downloadMigrationJson}>
                                        <Download className="h-3 w-3 mr-1" /> Download
                                    </Button>
                                </div>
                            </div>
                            <pre className="text-xs bg-muted/50 border rounded p-3 overflow-x-auto max-h-64 whitespace-pre-wrap break-all">
                                {migration.migrationPolicyJson}
                            </pre>
                        </div>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
}

// ── Assignment Dialog ──────────────────────────────────────────────────────────

interface AssignmentInfo {
    policyName: string;
    assignments: PolicyAssignment[];
}

interface GroupInfo {
    displayName: string;
    loading: boolean;
    error?: string;
}

function AssignmentsDialog({ info, onClose, onGroupClick }: {
    info: AssignmentInfo | null;
    onClose: () => void;
    onGroupClick: (groupId: string) => void;
}) {
    const groupAssignments = useMemo(
        () => (info?.assignments ?? []).filter(a => a.target?.groupId),
        [info]
    );
    const otherAssignments = useMemo(
        () => (info?.assignments ?? []).filter(a => !a.target?.groupId),
        [info]
    );

    // Display names of the assigned groups while the dialog is open; the hook resets when it closes (#1270).
    const groupIds = useMemo(() => groupAssignments.map(a => a.target!.groupId!), [groupAssignments]);
    const groupNames: Record<string, GroupInfo> = useGroupDisplayNames(groupIds);

    if (!info) return null;

    return (
        <Dialog open={!!info} onOpenChange={onClose}>
            <DialogContent className="max-w-2xl max-h-[70vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Users className="h-5 w-5" />
                        Assignments — {info.policyName}
                    </DialogTitle>
                    <DialogDescription>
                        {info.assignments.length} assignment{info.assignments.length !== 1 ? 's' : ''} configured
                    </DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                    {groupAssignments.length > 0 && (
                        <div className="space-y-2">
                            <h4 className="text-sm font-medium text-muted-foreground">Group Assignments</h4>
                            {groupAssignments.map((a, i) => {
                                const groupId = a.target!.groupId!;
                                const groupInfo = groupNames[groupId];
                                const isLoading = groupInfo?.loading ?? true;
                                const displayName = groupInfo?.displayName ?? groupId;
                                return (
                                    <div key={i} className="flex items-center justify-between p-3 rounded border bg-muted/30 gap-3">
                                        <div className="flex items-center gap-2 min-w-0">
                                            <Users className="h-4 w-4 text-muted-foreground shrink-0" />
                                            <div className="min-w-0">
                                                {isLoading ? (
                                                    <div className="flex items-center gap-2">
                                                        <div className="h-4 w-32 bg-muted animate-pulse rounded" />
                                                        <div className="h-3 w-48 bg-muted animate-pulse rounded" />
                                                    </div>
                                                ) : (
                                                    <>
                                                        <div className="font-medium text-sm text-foreground truncate">{displayName}</div>
                                                        <div className="text-xs font-mono text-muted-foreground truncate">{groupId}</div>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            className="text-xs h-7 shrink-0"
                                            disabled={isLoading}
                                            onClick={() => onGroupClick(groupId)}
                                        >
                                            View Group
                                        </Button>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                    {otherAssignments.length > 0 && (
                        <div className="space-y-2">
                            <h4 className="text-sm font-medium text-muted-foreground">Other Assignments</h4>
                            {otherAssignments.map((a, i) => (
                                <div key={i} className="p-2 rounded border bg-muted/30 text-xs font-mono text-muted-foreground">
                                    {a.target?.['@odata.type'] ?? JSON.stringify(a.target)}
                                </div>
                            ))}
                        </div>
                    )}
                    {info.assignments.length === 0 && (
                        <p className="text-sm text-muted-foreground text-center py-4">No assignments configured.</p>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
}

// ── Page ───────────────────────────────────────────────────────────────────────

export default function PolicySettingsPage() {
    const { accounts } = useMsal();
    const { request, cancel } = useApiRequest();

    const [settings, setSettings] = useState<FlatSetting[]>([]);
    const [loading, setLoading] = useState(false);
    const [isCancelled, setIsCancelled] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
    const [activeSearch, setActiveSearch] = useState('');

    // Which sources to fetch — unchecking one skips it server-side entirely, so fetching is
    // faster when you only care about e.g. Settings Catalog.
    const [selectedSources, setSelectedSources] = useState<Set<string>>(
        new Set(['catalog', 'deviceconfig', 'grouppolicy', 'compliance'])
    );

    // Filters
    const [isFiltersExpanded, setIsFiltersExpanded] = useState(false);
    const [sourceFilter, setSourceFilter] = useState<string[]>([]);
    const [platformFilter, setPlatformFilter] = useState<string[]>([]);
    const [statusFilter, setStatusFilter] = useState<string[]>([]);
    const [assignedFilter, setAssignedFilter] = useState<string[]>([]);

    // Assignment dialog
    const [assignmentInfo, setAssignmentInfo] = useState<AssignmentInfo | null>(null);
    // Conflict/duplicate peers dialog
    const [peersDialogInfo, setPeersDialogInfo] = useState<PeersDialogInfo | null>(null);
    // Migration suggestion dialog
    const [migrationDialogInfo, setMigrationDialogInfo] = useState<MigrationDialogInfo | null>(null);
    // Group dialog
    const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
    const [isGroupDialogOpen, setIsGroupDialogOpen] = useState(false);

    // #1270: Flat / By policy view (remembered per browser), the unfolded policies, the policies ticked for the inline
    // compare, whether that compare is open, and the Firewall preset.
    const [viewMode, setViewMode] = useState<SettingsViewMode>('flat');
    const [expandedPolicies, setExpandedPolicies] = useState<Set<string>>(() => new Set());
    const [selectedPolicyKeys, setSelectedPolicyKeys] = useState<string[]>([]);
    const [compareOpen, setCompareOpen] = useState(false);
    const [firewallOnly, setFirewallOnly] = useState(false);
    const [currentPage, setCurrentPage] = useState(1);

    useEffect(() => {
        let storage: Storage | null = null;
        try { storage = window.localStorage; } catch { storage = null; }
        setViewMode(readStoredSettingsViewMode(storage));
    }, []);

    const changeViewMode = useCallback((mode: SettingsViewMode) => {
        setViewMode(mode);
        setCurrentPage(1);
        try { window.localStorage.setItem(POLICY_SETTINGS_VIEW_MODE_KEY, mode); } catch { /* storage not available */ }
    }, []);

    const togglePolicy = useCallback((key: string) => {
        setExpandedPolicies(prev => {
            const next = new Set(prev);
            if (next.has(key)) next.delete(key); else next.add(key);
            return next;
        });
    }, []);

    const toggleRowExpansion = useCallback((id: string) => {
        setExpandedRows(prev => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id); else next.add(id);
            return next;
        });
    }, []);

    const fetchSettings = useCallback(async () => {
        if (!accounts.length || selectedSources.size === 0) return;
        setLoading(true);
        setError(null);
        setIsCancelled(false);
        setSettings([]);
        setSelectedPolicyKeys([]);
        setCompareOpen(false);
        setExpandedPolicies(new Set());
        setCurrentPage(1);
        try {
            const url = `${POLICY_SETTINGS_ANALYSIS_ENDPOINT}?sources=${Array.from(selectedSources).join(',')}`;
            const response = await request<AnalysisApiResponse>(url, {
                method: 'GET',
                headers: { 'Content-Type': 'application/json' },
            });
            const rows: AnalysisRow[] = response?.data?.data ?? [];
            setSettings(rows.map(toFlatSetting));
        } catch (err) {
            if (err instanceof Error && err.name === 'AbortError') return;
            console.error(err);
            setError(err instanceof Error ? err.message : 'Failed to fetch settings');
        } finally {
            setLoading(false);
        }
    }, [accounts, request, selectedSources]);

    // ── Filter options (memoised) ──────────────────────────────────────────────

    const sourceOptions = useMemo<Option[]>(() => [
        { label: 'Settings Catalog', value: 'catalog' },
        { label: 'Device Config', value: 'deviceconfig' },
        { label: 'Group Policy', value: 'grouppolicy' },
        { label: 'Compliance', value: 'compliance' },
    ], []);

    const platformOptions = useMemo<Option[]>(() => {
        const platforms = new Set<string>();
        settings.forEach(s => { if (s.platform) platforms.add(s.platform); });
        return Array.from(platforms).sort((a, b) => a.localeCompare(b)).map(p => ({ label: p, value: p }));
    }, [settings]);

    const statusOptions = useMemo<Option[]>(() => [
        { label: 'OK', value: 'ok' },
        { label: 'Duplicate', value: 'duplicate' },
        { label: 'Conflict', value: 'conflict' },
        { label: 'Deprecated', value: 'deprecated' },
        { label: 'Migration Available', value: 'migratable' },
    ], []);

    const assignedOptions = useMemo<Option[]>(() => [
        { label: 'Assigned', value: 'true' },
        { label: 'Not Assigned', value: 'false' },
    ], []);

    const clearFilters = useCallback(() => {
        setSourceFilter([]);
        setPlatformFilter([]);
        setStatusFilter([]);
        setAssignedFilter([]);
        setFirewallOnly(false);
    }, []);

    const activeFilterCount = sourceFilter.length + platformFilter.length + statusFilter.length + assignedFilter.length + (firewallOnly ? 1 : 0);

    // ── Filtered data (memoised) ───────────────────────────────────────────────

    const filteredSettings = useMemo(() => {
        let data = settings;
        if (sourceFilter.length) data = data.filter(s => sourceFilter.includes(s.source));
        if (platformFilter.length) data = data.filter(s => platformFilter.includes(s.platform));
        if (statusFilter.length) {
            data = data.filter(s => {
                const regularStatuses = statusFilter.filter(f => f !== 'deprecated' && f !== 'migratable');
                if (regularStatuses.includes(s.status)) return true;
                if (statusFilter.includes('deprecated') && s.settingName.startsWith('[Deprecated]')) return true;
                if (statusFilter.includes('migratable') && !!s.catalogMigrationInfo) return true;
                return false;
            });
        }
        if (assignedFilter.length) data = data.filter(s => assignedFilter.includes(String(s.isAssigned)));
        if (firewallOnly) data = data.filter(isFirewallSetting);
        return data;
    }, [settings, sourceFilter, platformFilter, statusFilter, assignedFilter, firewallOnly]);

    // ── Stats (memoised) ──────────────────────────────────────────────────────

    const stats = useMemo(() => ({
        total: settings.length,
        catalog: settings.filter(s => s.source === 'catalog').length,
        deviceconfig: settings.filter(s => s.source === 'deviceconfig').length,
        grouppolicy: settings.filter(s => s.source === 'grouppolicy').length,
        compliance: settings.filter(s => s.source === 'compliance').length,
        duplicates: settings.filter(s => s.status === 'duplicate').length,
        conflicts: settings.filter(s => s.status === 'conflict').length,
        deprecated: settings.filter(s => s.settingName.startsWith('[Deprecated]')).length,
        migratable: settings.filter(s => !!s.catalogMigrationInfo).length,
        firewall: settings.filter(isFirewallSetting).length,
    }), [settings]);

    // ── #1270: By policy rows, search, selection and the inline compare ──────────

    const policyRows = useMemo(() => groupSettingsByPolicy(filteredSettings), [filteredSettings]);

    // A policy row matches the search when one of its settings would match in the flat view.
    const policySearchFilter = useCallback((rows: Record<string, unknown>[], term: string) =>
        rows.filter(row => filterRowsBySearchTerm((row.settings as FlatSetting[]) ?? [], term, SETTINGS_SEARCH_EXCLUDE_KEYS).length > 0), []);

    const comparePolicies = useMemo<PolicySettingsComparePolicy[]>(() => selectedPolicyKeys.flatMap(key => {
        const first = settings.find(s => s.id === key);
        return first ? [{
            key,
            policyId: first.policyId,
            policyName: first.policyName,
            source: first.source,
            platform: first.platform,
            isAssigned: first.isAssigned,
            assignments: first.assignments,
        }] : [];
    }), [selectedPolicyKeys, settings]);

    const compareRows = useMemo(() => {
        const keys = new Set(selectedPolicyKeys);
        return settings.filter(s => keys.has(s.id)).map(s => ({
            policyKey: s.id,
            source: s.source,
            settingName: s.settingName,
            settingDisplayName: s.settingDisplayName,
            settingId: s.settingId ?? null,
            omaUri: s.omaUri ?? null,
            settingValue: s.settingValue,
            settingValueId: s.settingValueId ?? null,
            childSettingInfo: s.childSettingInfo,
            firewallRuleCount: s.firewallRuleCount,
        }));
    }, [selectedPolicyKeys, settings]);

    const exportData = useMemo((): ExportData => {
        const exportColumns: ExportColumn[] = [
            { key: 'policyName', label: 'Policy Name', width: 30, getValue: row => String(row.policyName ?? '') },
            { key: 'settingName', label: 'Setting Name', width: 30, getValue: row => String(row.settingDisplayName || row.settingName || '') },
            { key: 'settingValue', label: 'Setting Value', width: 25, getValue: row => String(row.settingValue ?? '') },
            { key: 'omaUri', label: 'OMA-URI', width: 30, getValue: row => String(row.omaUri ?? '') },
            { key: 'source', label: 'Source', width: 15, getValue: row => String(row.source ?? '') },
            { key: 'platform', label: 'Platform', width: 12, getValue: row => String(row.platform ?? '') },
            { key: 'isAssigned', label: 'Assigned', width: 10, getValue: row => String(row.isAssigned ?? false) },
            { key: 'status', label: 'Status', width: 12, getValue: row => String(row.status ?? 'ok') },
        ];
        return {
            data: filteredSettings,
            columns: exportColumns,
            filename: 'policy-settings',
            title: 'Policy Settings',
            description: 'Overview of all policy settings',
            stats: [
                { label: 'Total', value: stats.total },
                { label: 'Catalog', value: stats.catalog },
                { label: 'Device Config', value: stats.deviceconfig },
                { label: 'Group Policy', value: stats.grouppolicy },
                { label: 'Compliance', value: stats.compliance },
                { label: 'Duplicates', value: stats.duplicates },
                { label: 'Conflicts', value: stats.conflicts },
            ],
        };
    }, [filteredSettings, stats]);

    const sourceLabel = useMemo<Record<string, string>>(() => ({
        catalog: 'Settings Catalog',
        deviceconfig: 'Device Config',
        grouppolicy: 'Group Policy',
        compliance: 'Compliance',
    }), []);

    const sourceBadgeClass = useMemo<Record<string, string>>(() => ({
        catalog: 'bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300',
        deviceconfig: 'bg-purple-50 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300',
        grouppolicy: 'bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-300',
        compliance: 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
    }), []);

    // ── Columns (memoised) ────────────────────────────────────────────────────

    const columns = useMemo(() => [
        {
            key: 'policyName',
            label: 'Policy Name',
            width: 260,
            minWidth: 180,
            render: (value: unknown, row: Record<string, unknown>) => {
                const src = row.source as string;
                const status = row.status as string;
                const peers = row.conflictPeers as PeersDialogInfo['peers'];
                const settingName = String(row.settingName ?? '');
                const readableName = String(row.settingDisplayName || settingName);
                const settingValue = String(row.settingValue ?? '');
                const policyName = String(value ?? 'N/A');
                const isDeprecated = settingName.startsWith('[Deprecated]');
                // #1270: a policy row of the "By policy" view, and a setting row unfolded under it.
                const isGroup = isPolicyGroupRow(row);
                const isChild = row.__child === true;
                if (isGroup) {
                    const key = String(row.__key ?? '');
                    const isOpen = expandedPolicies.has(key);
                    const settingCount = Number(row.settingCount ?? 0);
                    const conflictCount = Number(row.conflictCount ?? 0);
                    const duplicateCount = Number(row.duplicateCount ?? 0);
                    const reason = formatGroupSearchMatch(describeGroupSearchMatch(row, activeSearch));
                    return (
                        <div className="space-y-1">
                            <div className="flex items-center gap-1">
                                <button
                                    type="button"
                                    onClick={e => { e.stopPropagation(); togglePolicy(key); }}
                                    aria-expanded={isOpen}
                                    aria-label={isOpen ? `Fold ${policyName}` : `Unfold ${policyName}`}
                                    className="text-muted-foreground hover:text-foreground"
                                >
                                    {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                                </button>
                                <span className="font-medium text-foreground truncate">{policyName}</span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1 pl-5">
                                <Badge variant="outline" className={`text-xs ${sourceBadgeClass[src] ?? ''}`}>
                                    {sourceLabel[src] ?? src}
                                </Badge>
                                <span className="text-xs text-muted-foreground" data-testid="policy-setting-count">
                                    {settingCount} setting{settingCount === 1 ? '' : 's'}
                                    {conflictCount > 0 && ` · ${conflictCount} conflict${conflictCount === 1 ? '' : 's'}`}
                                    {duplicateCount > 0 && ` · ${duplicateCount} duplicate${duplicateCount === 1 ? '' : 's'}`}
                                </span>
                            </div>
                            {reason && (
                                <div className="pl-5 text-xs text-amber-700 dark:text-amber-300" data-testid="search-match-reason">{reason}</div>
                            )}
                        </div>
                    );
                }
                return (
                    <div className={`space-y-1 ${isChild ? 'pl-6' : ''}`}>
                        <div className={`truncate ${isChild ? 'text-muted-foreground' : 'font-medium text-foreground'}`}>{policyName}</div>
                        <div className="flex flex-wrap gap-1">
                            {!isChild && (
                            <Badge variant="outline" className={`text-xs ${sourceBadgeClass[src] ?? ''}`}>
                                {sourceLabel[src] ?? src}
                            </Badge>
                            )}
                            {isDeprecated && (
                                <button onClick={() => setStatusFilter(prev =>
                                    prev.includes('deprecated') ? prev : [...prev, 'deprecated']
                                )}>
                                    <Badge variant="outline" className="text-xs bg-slate-50 text-slate-600 dark:bg-slate-900/30 dark:text-slate-400 hover:bg-slate-100 cursor-pointer flex items-center gap-1 border-slate-300 dark:border-slate-600">
                                        <Archive className="h-3 w-3" /> Deprecated
                                    </Badge>
                                </button>
                            )}
                            {status === 'duplicate' && (
                                <button onClick={() => setPeersDialogInfo({ settingName: readableName, settingValue, policyName, status: 'duplicate', peers })}>
                                    <Badge variant="outline" className="text-xs bg-yellow-50 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-300 hover:bg-yellow-100 cursor-pointer flex items-center gap-1">
                                        <Copy className="h-3 w-3" /> Duplicate
                                    </Badge>
                                </button>
                            )}
                            {status === 'conflict' && (
                                <button onClick={() => setPeersDialogInfo({ settingName: readableName, settingValue, policyName, status: 'conflict', peers })}>
                                    <Badge variant="outline" className="text-xs bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300 hover:bg-red-100 cursor-pointer flex items-center gap-1">
                                        <AlertTriangle className="h-3 w-3" /> Conflict
                                    </Badge>
                                </button>
                            )}
                        </div>
                    </div>
                );
            }
        },
        {
            key: 'settingName',
            label: 'Setting Name',
            width: 240,
            minWidth: 160,
            render: (value: unknown, row: Record<string, unknown>) => {
                if (isPolicyGroupRow(row)) return null;
                const omaUri = row.omaUri as string | undefined;
                const settingId = row.settingId as string | undefined;
                const migrationInfo = row.catalogMigrationInfo as OmaCatalogMigrationInfo | null | undefined;
                const name = String(value ?? '');
                const showId = settingId && name === settingId;
                // #1270: the readable name of a root group collection, and why the row matches the search.
                const readableName = String(row.settingDisplayName || name);
                const reason = formatSearchMatch(describeSearchMatch(row, activeSearch));
                return (
                    <div className="space-y-1">
                        <div className="font-medium text-foreground">{readableName}</div>
                        {readableName !== name && name && (
                            <div className="text-xs text-muted-foreground">was &quot;{name}&quot;</div>
                        )}
                        {reason && (
                            <div className="text-xs text-amber-700 dark:text-amber-300" data-testid="search-match-reason">{reason}</div>
                        )}
                        {omaUri && <div className="text-xs text-muted-foreground truncate" title={omaUri}>{omaUri}</div>}
                        {showId && <div className="text-xs text-muted-foreground truncate" title={settingId}>{settingId}</div>}
                        {migrationInfo && (
                            <button onClick={() => setMigrationDialogInfo({ settingName: name, omaUri, info: migrationInfo })}>
                                <Badge variant="outline" className="text-xs bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 hover:bg-blue-100 cursor-pointer flex items-center gap-1">
                                    <ArrowRightLeft className="h-3 w-3" /> Migration Available
                                </Badge>
                            </button>
                        )}
                    </div>
                );
            }
        },
        {
            key: 'settingValue',
            label: 'Setting Value',
            width: 180,
            minWidth: 120,
            render: (value: unknown, row: Record<string, unknown>) => {
                if (isPolicyGroupRow(row)) return null;
                const str = String(value ?? '');
                const status = row.status as string;
                const source = row.source as string;
                const valueClass = status === 'conflict' ? 'text-red-600 dark:text-red-400 font-medium' : 'text-foreground';

                // Compliance non-compliance actions read better as a compact key/value list than
                // as one bullet-separated sentence — same data as childSettingInfo, formatted for
                // an always-visible glance instead of an expand-to-see interaction.
                if (source === 'compliance') {
                    const children = (row.childSettingInfo as ChildSettingInfo[] | null) ?? [];
                    return (
                        <div className="text-xs space-y-0.5" title={str}>
                            {children.map((c, i) => (
                                <div key={i} className="flex gap-1">
                                    <span className="text-muted-foreground shrink-0">{c.name}:</span>
                                    <span className={`truncate ${valueClass}`}>{c.value || '—'}</span>
                                </div>
                            ))}
                        </div>
                    );
                }

                return (
                    <div className={`text-sm line-clamp-2 break-words ${status === 'conflict' ? valueClass : 'text-muted-foreground'}`} title={str}>
                        {str}
                    </div>
                );
            }
        },
        {
            key: 'platform',
            label: 'Platform',
            width: 100,
            minWidth: 80,
            render: (value: unknown) => (
                <span className="text-xs text-muted-foreground">{String(value ?? 'N/A')}</span>
            )
        },
        {
            key: 'isAssigned',
            label: 'Assigned',
            width: 110,
            minWidth: 90,
            render: (value: unknown, row: Record<string, unknown>) => {
                const isAssigned = Boolean(value);
                const assignments = row.assignments as PolicyAssignment[];
                const policyName = String(row.policyName ?? '');
                if (!isAssigned) {
                    return <Badge variant="secondary" className="text-xs">Not Assigned</Badge>;
                }
                return (
                    <button
                        onClick={() => setAssignmentInfo({ policyName, assignments: assignments ?? [] })}
                        className="text-left"
                    >
                        <Badge
                            variant="default"
                            className="text-xs bg-green-500 hover:bg-green-600 dark:bg-green-600 dark:hover:bg-green-700 cursor-pointer flex items-center gap-1"
                        >
                            <Users className="h-3 w-3" />
                            Assigned
                        </Badge>
                    </button>
                );
            }
        },
        {
            key: 'childSettingInfo',
            label: 'Child Settings',
            width: 160,
            minWidth: 120,
            render: (value: unknown, row: Record<string, unknown>) => {
                if (isPolicyGroupRow(row)) return null;
                const children = value as ChildSettingInfo[] | null;
                const rowId = String(row._id ?? '');
                if (!children || children.length === 0) {
                    return <span className="text-xs text-muted-foreground">—</span>;
                }
                const matching = findMatchingChildren(children, activeSearch);
                const isExpanded = expandedRows.has(rowId) || matching.length > 0;
                const totalCount = countChildSettings(children);
                const firewallRuleCount = Number(row.firewallRuleCount ?? 0);
                return (
                    <div className="space-y-1">
                        <button
                            onClick={e => { e.stopPropagation(); toggleRowExpansion(rowId); }}
                            className="flex items-center gap-1 text-xs text-primary hover:underline"
                        >
                            {isExpanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                            {firewallRuleCount > 0 ? `${firewallRuleCount} firewall rule${firewallRuleCount === 1 ? '' : 's'}` : `${totalCount} child settings`}
                            {matching.length > 0 && <span className="text-amber-600 font-semibold">({matching.length} match{matching.length > 1 ? 'es' : ''})</span>}
                        </button>
                        {isExpanded && (
                            <div className="ml-4 space-y-1 border-l-2 border-gray-200 pl-2">
                                {renderChildSettingNodes(children, activeSearch)}
                            </div>
                        )}
                    </div>
                );
            }
        }
    ], [activeSearch, expandedRows, expandedPolicies, sourceLabel, sourceBadgeClass, toggleRowExpansion, togglePolicy, setPeersDialogInfo, setMigrationDialogInfo]);

    // ── Render ────────────────────────────────────────────────────────────────

    return (
        <div className="p-4 lg:p-8 space-y-6 w-full max-w-none">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <h1 className="text-2xl lg:text-3xl font-bold text-gray-600 dark:text-white">Policy Settings</h1>
                    <p className="text-gray-600 dark:text-gray-300 mt-2">
                        View all settings across Settings Catalog, Device Configuration, Group Policy and Compliance
                    </p>
                </div>
                <div className="flex gap-2">
                    {settings.length > 0 ? (
                        <>
                            <Button onClick={fetchSettings} variant="outline" size="sm" disabled={loading || selectedSources.size === 0}>
                                <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
                                Refresh
                            </Button>
                            <ExportButton
                                exportOptions={[{ label: 'Export', data: exportData, formats: ['csv', 'pdf', 'html'] }]}
                                variant="outline"
                                size="sm"
                            />
                        </>
                    ) : (
                        <>
                            <Button onClick={fetchSettings} disabled={loading || selectedSources.size === 0} className="flex items-center gap-2">
                                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                                Load Settings
                            </Button>
                            {loading && (
                                <Button
                                    onClick={() => { cancel(); setSettings([]); setError(null); setLoading(false); setIsCancelled(true); }}
                                    variant="destructive" size="sm" className="flex items-center gap-2"
                                >
                                    <XCircle className="h-4 w-4" /> Cancel
                                </Button>
                            )}
                        </>
                    )}
                </div>
            </div>

            {/* Source selection — which categories to fetch (unchecking one skips it server-side) */}
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
                <span className="text-muted-foreground font-medium">Categories to check:</span>
                {sourceOptions.map(opt => (
                    <label key={opt.value} className="flex items-center gap-2 cursor-pointer">
                        <Checkbox
                            disabled={loading}
                            checked={selectedSources.has(opt.value)}
                            onCheckedChange={(v) =>
                                setSelectedSources(prev => {
                                    const next = new Set(prev);
                                    v ? next.add(opt.value) : next.delete(opt.value);
                                    return next;
                                })
                            }
                        />
                        {opt.label}
                    </label>
                ))}
                {selectedSources.size === 0 && (
                    <span className="text-xs text-red-600 dark:text-red-400">Select at least one category</span>
                )}
            </div>

            {/* Welcome / empty state */}
            {settings.length === 0 && !loading && !error && !isCancelled && (
                <Card className="relative transition-all duration-300 hover:shadow-2xl bg-white/60 dark:bg-gray-900/30 backdrop-blur-lg border border-white/30 dark:border-white/10">
                    <CardContent className="pt-6">
                        <div className="text-center py-12">
                            <div className="text-gray-400 mb-6"><Database className="h-16 w-16 mx-auto" /></div>
                            <h3 className="text-xl font-medium text-gray-900 dark:text-white mb-4">Ready to view your policy settings</h3>
                            <p className="text-gray-600 dark:text-gray-300 mb-6 max-w-md mx-auto">
                                Click &quot;Load Settings&quot; to fetch settings across the selected categories above.
                            </p>
                            <Button onClick={fetchSettings} disabled={selectedSources.size === 0} className="flex items-center gap-2 mx-auto" size="lg">
                                <Database className="h-5 w-5" /> Load Settings
                            </Button>
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Progress */}
            {loading && (
                <>
                    <Card>
                        <CardContent className="p-4 space-y-3">
                            <div className="text-sm text-muted-foreground">
                                Fetching and analyzing settings across {Array.from(selectedSources).map(s => sourceLabel[s] ?? s).join(', ')}…
                            </div>
                            <Progress value={undefined} className="h-2 animate-pulse" />
                        </CardContent>
                    </Card>
                    <AssignmentsTableSkeleton showStats={false} showFilters={false} tableRows={12} tableColumns={6} />
                </>
            )}

            {/* Error */}
            {error && (
                <Card className="border-red-200">
                    <CardContent className="p-4 flex items-center gap-2 text-red-600">
                        <X className="h-5 w-5" /><span className="font-medium">Error:</span><span>{error}</span>
                    </CardContent>
                </Card>
            )}

            {/* Cancelled */}
            {isCancelled && !loading && (
                <CancelledCard
                    onRetry={() => { setIsCancelled(false); fetchSettings(); }}
                    title="Loading Cancelled"
                    description="Settings loading was cancelled. Click below to load settings again."
                    buttonText="Load Settings"
                />
            )}

            {/* Stats + Filters */}
            {settings.length > 0 && !loading && (
                <>
                    {/* Filters card */}
                    <Card className="relative transition-all duration-300 hover:shadow-2xl bg-white/60 dark:bg-gray-900/30 backdrop-blur-lg border border-white/30 dark:border-white/10">
                        <CardHeader className="pb-2">
                            <CardTitle className="flex items-center justify-between">
                                <button
                                    onClick={() => setIsFiltersExpanded(v => !v)}
                                    className="flex items-center gap-2 hover:text-yellow-400 transition-colors"
                                >
                                    <Filter className="h-5 w-5" />
                                    Filters
                                    {isFiltersExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                                </button>
                                <div className="flex items-center gap-2">
                                    {!isFiltersExpanded && (
                                        <Badge variant="secondary" className="text-xs">{activeFilterCount} active</Badge>
                                    )}
                                    {activeFilterCount > 0 && (
                                        <Button variant="ghost" size="sm" onClick={clearFilters}>
                                            <X className="h-4 w-4 mr-1" /> Clear All
                                        </Button>
                                    )}
                                </div>
                            </CardTitle>
                            {/* Collapsed active filter chips */}
                            {!isFiltersExpanded && activeFilterCount > 0 && (
                                <div className="flex flex-wrap gap-1 pt-2">
                                    {sourceFilter.map(f => <Badge key={f} variant="outline" className="text-xs">Source: {sourceLabel[f] ?? f}</Badge>)}
                                    {platformFilter.map(f => <Badge key={f} variant="outline" className="text-xs">Platform: {f}</Badge>)}
                                    {statusFilter.map(f => <Badge key={f} variant="outline" className="text-xs">Status: {f}</Badge>)}
                                    {assignedFilter.map(f => <Badge key={f} variant="outline" className="text-xs">Assigned: {f === 'true' ? 'Yes' : 'No'}</Badge>)}
                                    {firewallOnly && <Badge variant="outline" className="text-xs">Preset: Firewall</Badge>}
                                </div>
                            )}
                        </CardHeader>

                        {isFiltersExpanded && (
                            <CardContent className="space-y-4">
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                                    <div className="space-y-2" role="group" aria-labelledby="filter-label-source">
                                        <span id="filter-label-source" className="block text-sm font-medium dark:text-gray-200">Source</span>
                                        <MultiSelect options={sourceOptions} selected={sourceFilter} onChange={setSourceFilter} placeholder="All sources…" />
                                    </div>
                                    <div className="space-y-2" role="group" aria-labelledby="filter-label-platform">
                                        <span id="filter-label-platform" className="block text-sm font-medium dark:text-gray-200">Platform</span>
                                        <MultiSelect options={platformOptions} selected={platformFilter} onChange={setPlatformFilter} placeholder="All platforms…" />
                                    </div>
                                    <div className="space-y-2" role="group" aria-labelledby="filter-label-status">
                                        <span id="filter-label-status" className="block text-sm font-medium dark:text-gray-200">Status</span>
                                        <MultiSelect options={statusOptions} selected={statusFilter} onChange={setStatusFilter} placeholder="All statuses…" />
                                    </div>
                                    <div className="space-y-2" role="group" aria-labelledby="filter-label-assignment">
                                        <span id="filter-label-assignment" className="block text-sm font-medium dark:text-gray-200">Assignment</span>
                                        <MultiSelect options={assignedOptions} selected={assignedFilter} onChange={setAssignedFilter} placeholder="All…" />
                                    </div>
                                </div>
                                {activeFilterCount > 0 && (
                                    <p className="text-xs text-muted-foreground">
                                        Showing {filteredSettings.length} of {stats.total} settings
                                    </p>
                                )}
                            </CardContent>
                        )}
                    </Card>

                    {/* Clickable stats summary — below the filter card */}
                    <div className="flex flex-wrap gap-2 text-sm">
                        {/* Total — clears all source/status filters */}
                        <button
                            onClick={clearFilters}
                            title="Show all settings"
                            className="focus:outline-none"
                        >
                            <Badge
                                variant={activeFilterCount === 0 ? 'default' : 'secondary'}
                                className="cursor-pointer hover:opacity-80 transition-opacity"
                            >
                                {stats.total} total settings
                            </Badge>
                        </button>

                        {/* Source badges */}
                        {(
                            [
                                { value: 'catalog',      count: stats.catalog,      label: 'Settings Catalog', cls: 'bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 border-blue-200 dark:border-blue-700' },
                                { value: 'deviceconfig', count: stats.deviceconfig, label: 'Device Config',     cls: 'bg-purple-50 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300 border-purple-200 dark:border-purple-700' },
                                { value: 'grouppolicy',  count: stats.grouppolicy,  label: 'Group Policy',      cls: 'bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-300 border-green-200 dark:border-green-700' },
                                { value: 'compliance',   count: stats.compliance,   label: 'Compliance',        cls: 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300 border-amber-200 dark:border-amber-700' },
                            ] as const
                        ).map(({ value, count, label, cls }) => {
                            const active = sourceFilter.includes(value);
                            return (
                                <button
                                    key={value}
                                    onClick={() => setSourceFilter(active ? sourceFilter.filter(f => f !== value) : [...sourceFilter, value])}
                                    title={active ? `Remove "${label}" filter` : `Filter by ${label}`}
                                    className="focus:outline-none"
                                >
                                    <Badge
                                        variant="outline"
                                        className={`cursor-pointer hover:opacity-80 transition-opacity ${cls} ${active ? 'ring-2 ring-offset-1 ring-current' : ''}`}
                                    >
                                        {count} {label}
                                    </Badge>
                                </button>
                            );
                        })}

                        {/* Duplicate badge */}
                        {stats.duplicates > 0 && (() => {
                            const active = statusFilter.includes('duplicate');
                            return (
                                <button
                                    onClick={() => setStatusFilter(active ? statusFilter.filter(f => f !== 'duplicate') : [...statusFilter, 'duplicate'])}
                                    title={active ? 'Remove duplicate filter' : 'Filter duplicates'}
                                    className="focus:outline-none"
                                >
                                    <Badge
                                        variant="outline"
                                        className={`cursor-pointer hover:opacity-80 transition-opacity bg-yellow-50 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-300 border-yellow-200 dark:border-yellow-700 flex items-center gap-1 ${active ? 'ring-2 ring-offset-1 ring-yellow-500' : ''}`}
                                    >
                                        <Copy className="h-3 w-3" /> {stats.duplicates} duplicate{stats.duplicates !== 1 ? 's' : ''}
                                    </Badge>
                                </button>
                            );
                        })()}

                        {/* Conflict badge */}
                        {stats.conflicts > 0 && (() => {
                            const active = statusFilter.includes('conflict');
                            return (
                                <button
                                    onClick={() => setStatusFilter(active ? statusFilter.filter(f => f !== 'conflict') : [...statusFilter, 'conflict'])}
                                    title={active ? 'Remove conflict filter' : 'Filter conflicts'}
                                    className="focus:outline-none"
                                >
                                    <Badge
                                        variant="outline"
                                        className={`cursor-pointer hover:opacity-80 transition-opacity bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300 border-red-200 dark:border-red-700 flex items-center gap-1 ${active ? 'ring-2 ring-offset-1 ring-red-500' : ''}`}
                                    >
                                        <AlertTriangle className="h-3 w-3" /> {stats.conflicts} conflict{stats.conflicts !== 1 ? 's' : ''}
                                    </Badge>
                                </button>
                            );
                        })()}

                        {/* Deprecated badge */}
                        {stats.deprecated > 0 && (() => {
                            const active = statusFilter.includes('deprecated');
                            return (
                                <button
                                    onClick={() => setStatusFilter(active ? statusFilter.filter(f => f !== 'deprecated') : [...statusFilter, 'deprecated'])}
                                    title={active ? 'Remove deprecated filter' : 'Filter deprecated'}
                                    className="focus:outline-none"
                                >
                                    <Badge
                                        variant="outline"
                                        className={`cursor-pointer hover:opacity-80 transition-opacity bg-slate-50 text-slate-600 dark:bg-slate-900/30 dark:text-slate-400 border-slate-300 dark:border-slate-600 flex items-center gap-1 ${active ? 'ring-2 ring-offset-1 ring-slate-400' : ''}`}
                                    >
                                        <Archive className="h-3 w-3" /> {stats.deprecated} deprecated
                                    </Badge>
                                </button>
                            );
                        })()}

                        {/* Migration available badge */}
                        {stats.migratable > 0 && (() => {
                            const active = statusFilter.includes('migratable');
                            return (
                                <button
                                    onClick={() => setStatusFilter(active ? statusFilter.filter(f => f !== 'migratable') : [...statusFilter, 'migratable'])}
                                    title={active ? 'Remove migration filter' : 'Filter settings with a migration available'}
                                    className="focus:outline-none"
                                >
                                    <Badge
                                        variant="outline"
                                        className={`cursor-pointer hover:opacity-80 transition-opacity bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 border-blue-200 dark:border-blue-700 flex items-center gap-1 ${active ? 'ring-2 ring-offset-1 ring-blue-500' : ''}`}
                                    >
                                        <ArrowRightLeft className="h-3 w-3" /> {stats.migratable} migration{stats.migratable !== 1 ? 's' : ''} available
                                    </Badge>
                                </button>
                            );
                        })()}

                        {/* Firewall preset: firewall settings and rules of every source (#1270) */}
                        {stats.firewall > 0 && (
                            <button
                                onClick={() => setFirewallOnly(v => !v)}
                                title={firewallOnly ? 'Remove the Firewall preset' : 'Show firewall settings and rules only'}
                                className="focus:outline-none"
                                data-testid="firewall-stat-chip"
                                aria-pressed={firewallOnly}
                            >
                                <Badge
                                    variant="outline"
                                    className={`cursor-pointer hover:opacity-80 transition-opacity bg-sky-50 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300 border-sky-200 dark:border-sky-700 flex items-center gap-1 ${firewallOnly ? 'ring-2 ring-offset-1 ring-sky-500' : ''}`}
                                >
                                    <Shield className="h-3 w-3" /> {stats.firewall} firewall setting{stats.firewall !== 1 ? 's' : ''}
                                </Badge>
                            </button>
                        )}

                        {/* Showing X of Y when any filter active */}
                        {activeFilterCount > 0 && (
                            <span className="text-xs text-muted-foreground self-center ml-1">
                                — showing {filteredSettings.length} of {stats.total}
                            </span>
                        )}
                    </div>
                </>
            )}

            {/* #1270: the policies ticked for the inline compare */}
            {settings.length > 0 && !error && selectedPolicyKeys.length > 0 && (
                <Card className="border-blue-200 bg-blue-50/60 dark:bg-blue-900/10 dark:border-blue-800" data-testid="policy-selection-bar">
                    <CardContent className="p-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-3">
                            <span className="text-sm text-blue-800 dark:text-blue-200">
                                {selectedPolicyKeys.length} {selectedPolicyKeys.length === 1 ? 'policy' : 'policies'} selected
                            </span>
                            <Button variant="outline" size="sm" onClick={() => { setSelectedPolicyKeys([]); setCompareOpen(false); }}>
                                Clear selection
                            </Button>
                        </div>
                        <Button variant="outline" size="sm" disabled={selectedPolicyKeys.length < 2} onClick={() => setCompareOpen(true)}>
                            <Columns3 className="h-4 w-4 mr-2" /> Compare
                        </Button>
                    </CardContent>
                </Card>
            )}

            {/* #1270: the inline compare of the ticked policies */}
            {settings.length > 0 && !error && compareOpen && (
                <PolicySettingsCompare
                    policies={comparePolicies}
                    rows={compareRows}
                    sourceLabel={sourceLabel}
                    sourceBadgeClass={sourceBadgeClass}
                    onRemovePolicy={key => setSelectedPolicyKeys(prev => prev.filter(k => k !== key))}
                    onClose={() => setCompareOpen(false)}
                />
            )}

            {/* #1270: Flat, or one row per policy that unfolds into its settings */}
            {settings.length > 0 && !error && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-gray-500 dark:text-gray-400">
                        {viewMode === 'byPolicy'
                            ? `${policyRows.length} policies · ${filteredSettings.length} settings`
                            : `${filteredSettings.length} settings`}
                    </span>
                    <div className="inline-flex rounded-md border border-gray-300 dark:border-gray-600 overflow-hidden" role="group" aria-label="View mode">
                        <Button
                            variant={viewMode === 'flat' ? 'secondary' : 'ghost'}
                            size="sm"
                            className="rounded-none"
                            onClick={() => changeViewMode('flat')}
                            aria-pressed={viewMode === 'flat'}
                        >
                            <List className="h-4 w-4 mr-2" />
                            Flat
                        </Button>
                        <Button
                            variant={viewMode === 'byPolicy' ? 'secondary' : 'ghost'}
                            size="sm"
                            className="rounded-none border-l border-gray-300 dark:border-gray-600"
                            onClick={() => changeViewMode('byPolicy')}
                            aria-pressed={viewMode === 'byPolicy'}
                        >
                            <Layers className="h-4 w-4 mr-2" />
                            By policy
                        </Button>
                    </div>
                </div>
            )}

            {/* Table */}
            {settings.length > 0 && !error && (
                <DataTable
                    data={viewMode === 'byPolicy' ? policyRows : filteredSettings}
                    columns={columns}
                    showPagination={true}
                    currentPage={currentPage}
                    onPageChange={setCurrentPage}
                    showSearch={true}
                    searchPlaceholder="Search settings, values…"
                    searchExcludeKeys={SETTINGS_SEARCH_EXCLUDE_KEYS}
                    searchFilter={viewMode === 'byPolicy' ? policySearchFilter : undefined}
                    onSearchChange={setActiveSearch}
                    selectedRows={selectedPolicyKeys}
                    onSelectionChange={setSelectedPolicyKeys}
                    onRowClick={viewMode === 'byPolicy'
                        ? (row) => { if (isPolicyGroupRow(row)) togglePolicy(String(row.__key)); }
                        : undefined}
                    childRows={viewMode === 'byPolicy'
                        ? (row) => (isPolicyGroupRow(row) && expandedPolicies.has(String(row.__key))
                            ? filterRowsBySearchTerm((row.settings as FlatSetting[]) ?? [], activeSearch, SETTINGS_SEARCH_EXCLUDE_KEYS)
                                .map(s => ({ ...s, __child: true }))
                            : null)
                        : undefined}
                    rowClassName={viewMode === 'byPolicy'
                        ? (row) => (row.__child === true ? 'bg-blue-50/40 dark:bg-blue-900/10' : '')
                        : undefined}
                    className="relative overflow-hidden transition-all duration-300 hover:shadow-2xl bg-white/60 dark:bg-gray-900/30 backdrop-blur-lg border border-white/30 dark:border-white/10"
                />
            )}

            {/* Conflict/Duplicate peers dialog */}
            <ConflictPeersDialog
                info={peersDialogInfo}
                onClose={() => setPeersDialogInfo(null)}
            />

            {/* Migration suggestion dialog */}
            <MigrationInfoDialog
                info={migrationDialogInfo}
                onClose={() => setMigrationDialogInfo(null)}
            />

            {/* Assignments dialog */}
            <AssignmentsDialog
                info={assignmentInfo}
                onClose={() => setAssignmentInfo(null)}
                onGroupClick={(groupId) => {
                    setAssignmentInfo(null);
                    setSelectedGroupId(groupId);
                    setIsGroupDialogOpen(true);
                }}
            />

            {/* Group details dialog */}
            <GroupDetailsDialog
                groupId={selectedGroupId}
                isOpen={isGroupDialogOpen}
                onClose={() => { setIsGroupDialogOpen(false); setSelectedGroupId(null); }}
            />
        </div>
    );
}
