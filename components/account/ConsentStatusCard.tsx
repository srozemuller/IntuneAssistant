'use client';

// The "Consent and permissions" card of My account (port of srozemuller/IntuneAssistant.Backend#1626). It says whether every permission
// IntuneAssistant expects for your tenant is consented ("Up and running"), or how many are missing, with a button that opens the admin
// consent. "Permissions" lists every expected permission, why it is needed and whether it is consented. Read only: one GET of
// v1/session/access, and the consent itself happens at Microsoft.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useMsal } from '@azure/msal-react';
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, HelpCircle, LogIn, RefreshCw, ShieldCheck } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { SESSION_ACCESS_ENDPOINT } from '@/lib/constants';
import { quietGet } from '@/lib/quietApi';
import { consentOverview, isTrustedConsentUrl, type ConsentOverview, type SessionAccess } from '@/lib/consentOverview';

const STATUS_TEXT: Record<ConsentOverview['permissions'][number]['status'], { label: string; className: string }> = {
    Granted: { label: 'Consented', className: 'text-green-700 dark:text-green-300' },
    Missing: { label: 'Missing', className: 'text-amber-700 dark:text-amber-300' },
    Unknown: { label: 'Unknown', className: 'text-muted-foreground' },
};

function StatusBadge({ overview }: Readonly<{ overview: ConsentOverview }>) {
    if (overview.status === 'up') {
        return (
            <span className="inline-flex items-center gap-1.5 rounded-md bg-green-50 px-2.5 py-1 text-xs font-medium text-green-800 dark:bg-green-950/40 dark:text-green-200">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />Up and running · {overview.granted} of {overview.total}
            </span>
        );
    }
    if (overview.status === 'missing') {
        return (
            <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                {overview.missing === 1 ? '1 permission missing' : `${overview.missing} permissions missing`}
            </span>
        );
    }
    return (
        <span className="inline-flex items-center gap-1.5 rounded-md bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
            <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />Status unknown
        </span>
    );
}

export function ConsentStatusCard() {
    const { instance, accounts } = useMsal();
    const account = accounts[0];
    const [overview, setOverview] = useState<ConsentOverview | null>(null);
    const [checked, setChecked] = useState(false);
    const [checking, setChecking] = useState(false);
    const [open, setOpen] = useState(false);
    const [waiting, setWaiting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const timer = useRef<ReturnType<typeof setInterval> | null>(null);

    const check = useCallback(async () => {
        if (!account) return;
        setChecking(true);
        const access = await quietGet<SessionAccess>(instance, account, SESSION_ACCESS_ENDPOINT);
        setOverview(consentOverview(access));
        setChecked(true);
        setChecking(false);
    }, [instance, account]);

    useEffect(() => {
        void check();
        return () => { if (timer.current) clearInterval(timer.current); };
    }, [check]);

    const grant = () => {
        const url = overview?.consentUrl;
        if (!isTrustedConsentUrl(url)) return;
        setError(null);
        const popup = window.open(url, 'consent', 'width=600,height=700,scrollbars=yes,resizable=yes');
        if (!popup) {
            setError('Could not open the consent window. Allow popups for this site and try again.');
            return;
        }
        setWaiting(true);
        timer.current = setInterval(() => {
            if (!popup.closed) return;
            if (timer.current) clearInterval(timer.current);
            setWaiting(false);
            void check();
        }, 1000);
    };

    // No answer from the API (an older API, or a failure): the card says nothing rather than something wrong.
    if (checked && !overview) return null;

    return (
        <Card data-testid="consent-status-card">
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                    Consent and permissions
                </CardTitle>
                <CardDescription>What IntuneAssistant may read in your tenant, compared with what it needs.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
                {!overview ? (
                    <span className="text-sm text-muted-foreground">Checking…</span>
                ) : (
                    <>
                        <div className="flex flex-wrap items-center gap-2">
                            <StatusBadge overview={overview} />
                            {overview.consentUrl && (
                                <Button size="sm" onClick={grant} disabled={waiting || checking}>
                                    {waiting
                                        ? <><RefreshCw className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />Waiting for approval…</>
                                        : <><LogIn className="mr-2 h-4 w-4" aria-hidden="true" />Grant consent</>}
                                </Button>
                            )}
                            <Button size="sm" variant="outline" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-controls="consent-permissions">
                                Permissions
                                {open ? <ChevronUp className="ml-2 h-4 w-4" aria-hidden="true" /> : <ChevronDown className="ml-2 h-4 w-4" aria-hidden="true" />}
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => void check()} disabled={checking || waiting}>
                                <RefreshCw className={`mr-2 h-4 w-4 ${checking ? 'animate-spin' : ''}`} aria-hidden="true" />
                                Check again
                            </Button>
                        </div>

                        {overview.status === 'unknown' && (
                            <p className="text-sm text-muted-foreground">
                                IntuneAssistant could not check the permissions just now. Use Check again in a minute.
                            </p>
                        )}
                        {error && <p className="text-sm text-amber-800 dark:text-amber-200" role="alert">{error}</p>}

                        {open && (
                            <div id="consent-permissions" className="overflow-x-auto">
                                <table className="w-full text-sm" aria-label="Permissions of your tenant">
                                    <thead>
                                        <tr className="text-left text-xs text-muted-foreground">
                                            <th className="py-1.5 pr-4 font-medium">Permission</th>
                                            <th className="py-1.5 pr-4 font-medium">Needed for</th>
                                            <th className="py-1.5 font-medium">Status</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {overview.permissions.map(p => (
                                            <tr key={p.scope} className="border-t">
                                                <td className="py-1.5 pr-4"><code className="rounded bg-muted px-1.5 py-0.5 text-xs">{p.scope}</code></td>
                                                <td className="py-1.5 pr-4">{p.neededFor.join(', ') || '—'}</td>
                                                <td className={`py-1.5 ${STATUS_TEXT[p.status].className}`}>{STATUS_TEXT[p.status].label}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </>
                )}
            </CardContent>
        </Card>
    );
}
