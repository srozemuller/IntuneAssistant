// lib/securityPermissions.ts
//
// The permission list of the Privacy & security page. Signed in, the list is what the permission check of your tenant
// (GET v1/consent/intuneassistant-verify, `requiredPermissions`) says IntuneAssistant needs, limited to the core
// permissions (DEC-1127). Signed out, there is no tenant to ask about, and the page shows the permissions every tenant is asked for.
// Pure, so `node --test` covers it.

export interface PermissionRow {
    name: string;
    why: string;
}

/** What each permission is used for. A permission without a line here still shows, with the general text below. */
const PURPOSE: Record<string, string> = {
    'Group.Read.All': 'Read groups',
    'GroupMember.Read.All': 'Read group members',
    'User.ReadBasic.All': 'Read basic user profiles',
    'RoleManagement.Read.Directory': 'Read directory roles and who has them',
    'AuditLog.Read.All': 'Read audit logs and sign-in activity',
    'Directory.AccessAsUser.All': 'Directory lookups, such as roles and groups, on behalf of the signed-in user',
    'DeviceManagementConfiguration.Read.All': 'Read Intune configuration profiles and baselines',
    'DeviceManagementScripts.Read.All': 'Read management scripts',
    'DeviceManagementRBAC.Read.All': 'Read Intune roles and scope tags',
    'DeviceManagementApps.Read.All': 'Read managed applications',
    'DeviceManagementServiceConfig.Read.All': 'Read device management service configuration',
    'DeviceManagementManagedDevices.Read.All': 'Read managed devices',
    'Policy.Read.ConditionalAccess': 'Read Conditional Access policies',
    'ConfigurationMonitoring.ReadWrite.All': 'Read configuration monitoring (Microsoft offers this permission only as read and write)',
    'ServiceMessage.Read.All': 'Read Microsoft 365 service announcements',
    'DelegatedAdminRelationship.Read.All': 'Read the GDAP relationships of a partner tenant',
};

const OTHER = 'Used by a feature of IntuneAssistant';

/** The permissions every tenant is asked for, in the order the platform asks them. */
export const BASE_PERMISSIONS: readonly string[] = [
    'Group.Read.All',
    'GroupMember.Read.All',
    'User.ReadBasic.All',
    'RoleManagement.Read.Directory',
    'AuditLog.Read.All',
    'Directory.AccessAsUser.All',
    'DeviceManagementConfiguration.Read.All',
    'DeviceManagementScripts.Read.All',
    'DeviceManagementRBAC.Read.All',
    'DeviceManagementApps.Read.All',
    'DeviceManagementServiceConfig.Read.All',
    'DeviceManagementManagedDevices.Read.All',
    'Policy.Read.ConditionalAccess',
    'ConfigurationMonitoring.ReadWrite.All',
];

/**
 * The rows to show: the core permissions of your tenant's list when there is one, otherwise the base list. The community
 * edition shows only the core permissions (DEC-1127), so a permission only a module or an MSP asks for is left out.
 * Each name once, in the given order.
 */
export function permissionRows(required: readonly string[] | null | undefined): PermissionRow[] {
    const core = new Set(BASE_PERMISSIONS.map(n => n.toLowerCase()));
    const own = (required ?? []).filter(n => core.has(n.trim().toLowerCase()));
    const names = own.length > 0 ? own : BASE_PERMISSIONS;
    const seen = new Set<string>();
    const rows: PermissionRow[] = [];
    for (const raw of names) {
        const name = raw.trim();
        const key = name.toLowerCase();
        if (!name || seen.has(key)) continue;
        seen.add(key);
        rows.push({ name, why: PURPOSE[name] ?? OTHER });
    }
    return rows;
}
