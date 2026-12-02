// Why a row of the Policy Settings Overview matches the search (#1270, #594). The table's own search
// (filterRowsBySearchTerm in lib/tableSearch.ts) decides WHETHER a row matches: every positive word somewhere in the row,
// no "!word" anywhere. These helpers only explain it, word by word, the same way. The policy name is not part of the
// search (owner's decision on #1270), so it is never a reason either.
import { filterRowsBySearchTerm } from './tableSearch.ts';

export interface SearchableChild {
    name: string;
    value: string;
    children: SearchableChild[] | null;
}

/** Row keys the search skips: contextual data, and the policy name (owner's decision on #1270). */
export const SETTINGS_SEARCH_EXCLUDE_KEYS = ['conflictPeers', 'policyName'];

/** The words a row has to contain: whitespace split, lower case, "!word" (an exclusion) dropped. */
export function positiveSearchTokens(term: string): string[] {
    return term
        .trim()
        .split(/\s+/)
        .filter(t => t.length > 0 && !(t.startsWith('!') && t.length > 1))
        .map(t => t.toLowerCase());
}

function containsAny(text: string | null | undefined, tokens: string[]): boolean {
    if (!text) return false;
    const lower = text.toLowerCase();
    return tokens.some(t => lower.includes(t));
}

/** Whether one of the search words is in the child's own name or value. */
export function childSelfMatchesSearch(child: SearchableChild, term: string): boolean {
    const tokens = positiveSearchTokens(term);
    return tokens.length > 0 && (containsAny(child.name, tokens) || containsAny(child.value, tokens));
}

/** The nodes of `list` that match a search word themselves or have a descendant that does, at any depth. */
export function findMatchingChildren<T extends SearchableChild>(list: T[] | null | undefined, term: string): T[] {
    if (!list || positiveSearchTokens(term).length === 0) return [];
    return list.filter(c =>
        childSelfMatchesSearch(c, term) || findMatchingChildren(c.children as T[] | null, term).length > 0);
}

const MAX_CHILD_PATHS = 3;

function matchingChildPaths(list: SearchableChild[] | null | undefined, tokens: string[], parents: string[], out: string[]): void {
    for (const c of list ?? []) {
        const path = [...parents, c.name];
        if (containsAny(c.name, tokens) || containsAny(c.value, tokens)) out.push(path.join(' › '));
        matchingChildPaths(c.children, tokens, path, out);
    }
}

export interface SearchMatchReason {
    setting: boolean;
    value: boolean;
    /** "Parent › Child" paths of the matching child settings, at most three, then "+N more". */
    children: string[];
    /** A search word that is only in another field (the OMA-URI's profile type, an assignment, ...). */
    other: boolean;
}

interface SearchableRow extends Record<string, unknown> {
    settingName?: unknown;
    settingDisplayName?: unknown;
    settingId?: unknown;
    omaUri?: unknown;
    settingValue?: unknown;
    childSettingInfo?: unknown;
}

const OWN_KEYS = ['settingName', 'settingDisplayName', 'settingId', 'omaUri', 'settingValue', 'childSettingInfo'];

/** Why `row` matches `term`, or null when there is no search word. */
export function describeSearchMatch(row: SearchableRow, term: string): SearchMatchReason | null {
    const tokens = positiveSearchTokens(term);
    if (tokens.length === 0) return null;

    const settingTexts = [row.settingDisplayName, row.settingName, row.settingId, row.omaUri].map(v => (typeof v === 'string' ? v : ''));
    const value = typeof row.settingValue === 'string' ? row.settingValue : '';
    const children = (row.childSettingInfo as SearchableChild[] | null | undefined) ?? null;

    const paths: string[] = [];
    matchingChildPaths(children, tokens, [], paths);

    const rest: Record<string, unknown> = {};
    for (const [key, v] of Object.entries(row)) {
        if (!OWN_KEYS.includes(key) && !SETTINGS_SEARCH_EXCLUDE_KEYS.includes(key) && key !== 'settings') rest[key] = v;
    }
    const other = tokens.some(t => {
        const inOwn = settingTexts.some(s => s.toLowerCase().includes(t))
            || value.toLowerCase().includes(t)
            || hasChildToken(children, t);
        return !inOwn && filterRowsBySearchTerm([rest], t).length > 0;
    });

    const shown = paths.slice(0, MAX_CHILD_PATHS);
    if (paths.length > MAX_CHILD_PATHS) shown.push(`+${paths.length - MAX_CHILD_PATHS} more`);

    return {
        setting: settingTexts.some(s => containsAny(s, tokens)),
        value: containsAny(value, tokens),
        children: shown,
        other,
    };
}

function hasChildToken(list: SearchableChild[] | null | undefined, token: string): boolean {
    return (list ?? []).some(c => containsAny(c.name, [token]) || containsAny(c.value, [token]) || hasChildToken(c.children, token));
}

export interface GroupSearchMatchReason {
    matchingSettings: number;
}

/** Why a policy row of the "By policy" view matches: how many of its settings match, or null when there is no search word. */
export function describeGroupSearchMatch(group: { settings?: unknown }, term: string): GroupSearchMatchReason | null {
    if (positiveSearchTokens(term).length === 0) return null;
    const settings = Array.isArray(group.settings) ? (group.settings as Record<string, unknown>[]) : [];
    return { matchingSettings: filterRowsBySearchTerm(settings, term, SETTINGS_SEARCH_EXCLUDE_KEYS).length };
}

/** "Matched on: setting name · value · child setting “A”, “B”", or "Matched on: other details"; null when nothing to say. */
export function formatSearchMatch(reason: SearchMatchReason | null): string | null {
    if (!reason) return null;
    const parts: string[] = [];
    if (reason.setting) parts.push('setting name');
    if (reason.value) parts.push('value');
    if (reason.children.length > 0) {
        const named = reason.children.filter(c => !c.startsWith('+'));
        const more = reason.children.find(c => c.startsWith('+'));
        parts.push(`child setting${named.length > 1 ? 's' : ''} ${named.map(c => `“${c}”`).join(', ')}${more ? ` ${more}` : ''}`);
    }
    if (reason.other) parts.push('other details');
    return parts.length > 0 ? `Matched on: ${parts.join(' · ')}` : null;
}

/** "Matched on: 3 settings"; null when nothing to say. */
export function formatGroupSearchMatch(reason: GroupSearchMatchReason | null): string | null {
    if (!reason || reason.matchingSettings === 0) return null;
    return `Matched on: ${reason.matchingSettings} setting${reason.matchingSettings === 1 ? '' : 's'}`;
}
