'use client';

// The permission table of the Privacy & security page. Signed in, it shows what the permission check of your tenant says
// IntuneAssistant needs (the same list the consent asks for); signed out, or when the check gives no answer, the permissions
// every tenant is asked for. Read only: one GET of v1/consent/intuneassistant-verify.

import React, { useEffect, useState } from 'react';
import { useMsal } from '@azure/msal-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { IA_VERIFY_ENDPOINT } from '@/lib/constants';
import { quietGet } from '@/lib/quietApi';
import { permissionRows } from '@/lib/securityPermissions';

export function PermissionsTable() {
    const { instance, accounts } = useMsal();
    const account = accounts[0];
    const [required, setRequired] = useState<string[] | null>(null);

    useEffect(() => {
        if (!account) {
            setRequired(null);
            return;
        }
        let cancelled = false;
        void quietGet<{ requiredPermissions?: string[] }>(instance, account, IA_VERIFY_ENDPOINT).then(answer => {
            if (!cancelled) setRequired(answer?.requiredPermissions ?? null);
        });
        return () => { cancelled = true; };
    }, [instance, account]);

    const forYourTenant = required !== null && required.length > 0;
    const rows = permissionRows(required);

    return (
        <>
            <p className="text-muted-foreground">
                {forYourTenant
                    ? 'These Microsoft Graph permissions are what IntuneAssistant needs in your tenant, and what you approve when you connect it.'
                    : 'These Microsoft Graph permissions are approved when you connect your tenant. Sign in to see the list for your own tenant.'}
            </p>
            <div className="rounded-lg border overflow-x-auto">
                <Table data-testid="security-permissions">
                    <TableHeader>
                        <TableRow>
                            <TableHead>Permission</TableHead>
                            <TableHead>Used for</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {rows.map(permission => (
                            <TableRow key={permission.name}>
                                <TableCell><code className="text-xs">{permission.name}</code></TableCell>
                                <TableCell className="text-muted-foreground">{permission.why}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </div>
        </>
    );
}
