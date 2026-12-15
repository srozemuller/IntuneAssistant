// lib/consentOverview.ts
//
// The "Consent and permissions" card of My account (port of srozemuller/IntuneAssistant.Backend#1626). From the answer of
// GET v1/session/access it compares the permissions IntuneAssistant expects for your tenant with what is consented. Pure, so
// `node --test` covers it.

export type AccessScopeStatus = 'Granted' | 'Missing' | 'Unknown';

export interface AccessScope {
    scope: string;
    /** Why it is needed: 'core', 'msp' or another source. */
    sources: string[];
    status: AccessScopeStatus;
}

export interface AccessConsent {
    tenantId: string;
    status: 'AllGranted' | 'Missing' | 'Unknown';
    scopes: AccessScope[];
    consentUrl?: string | null;
}

export interface SessionAccess {
    target: { tenantId: string; isCallerTenant: boolean };
    consent: AccessConsent;
    homeConsent?: AccessConsent | null;
}

/** up: every expected permission is consented; missing: at least one is not; unknown: the check did not complete. */
export type ConsentRowStatus = 'up' | 'missing' | 'unknown';

export interface ConsentOverview {
    tenantId: string;
    status: ConsentRowStatus;
    granted: number;
    total: number;
    missing: number;
    /** The admin-consent link for what is missing; only a trusted Entra link, and only when something is missing. */
    consentUrl: string | null;
    /** Missing first, then unknown, then granted; alphabetical within each. */
    permissions: { scope: string; neededFor: string[]; status: AccessScopeStatus }[];
}

/** A readable reason for a source. */
export function sourceLabel(source: string): string {
    if (source === 'core') return 'Core features';
    if (source === 'msp') return 'MSP management';
    return 'Other features';
}

/** A consent link is opened in a popup, so only Microsoft Entra's own https host is accepted. */
export function isTrustedConsentUrl(url: string | null | undefined): url is string {
    if (!url) return false;
    try {
        const parsed = new URL(url);
        return parsed.protocol === 'https:' && parsed.hostname === 'login.microsoftonline.com';
    } catch {
        return false;
    }
}

const CORE_SOURCE = 'core';

const ORDER: Record<AccessScopeStatus, number> = { Missing: 0, Unknown: 1, Granted: 2 };

/** The consent of your own tenant; null without an answer. */
export function consentOverview(access: SessionAccess | null): ConsentOverview | null {
    if (!access) return null;
    const consent = access.target.isCallerTenant ? access.consent : access.homeConsent;
    if (!consent) return null;

    // The community edition shows and counts only the core permissions, the read set every tenant approves (DEC-1127).
    // A permission another source asks for (an MSP or a module) is left out of the list and of the status.
    const permissions = consent.scopes
        .filter(s => s.sources.includes(CORE_SOURCE))
        .map(s => ({ scope: s.scope, neededFor: [...new Set(s.sources.map(sourceLabel))], status: s.status }))
        .sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.scope.localeCompare(b.scope));
    const granted = permissions.filter(p => p.status === 'Granted').length;
    const missing = permissions.filter(p => p.status === 'Missing').length;

    // "Up and running" only on a positive answer: a check that did not complete is never shown as all good.
    let status: ConsentRowStatus = 'unknown';
    if (missing > 0) status = 'missing';
    else if (consent.status !== 'Unknown' && permissions.length > 0 && permissions.every(p => p.status === 'Granted')) status = 'up';

    const url = consent.consentUrl ?? null;
    return {
        tenantId: consent.tenantId,
        status,
        granted,
        total: permissions.length,
        missing,
        consentUrl: status === 'missing' && isTrustedConsentUrl(url) ? url : null,
        permissions,
    };
}
