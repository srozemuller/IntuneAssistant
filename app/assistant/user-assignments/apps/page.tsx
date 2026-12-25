'use client';
import React, {useState, useEffect} from 'react';
import {useMsal} from '@azure/msal-react';
import {Button} from '@/components/ui/button';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import {DataTable} from '@/components/DataTable';
import {Badge} from '@/components/ui/badge';
import {
    RefreshCw,
    Filter,
    Database,
    Search,
    X,
    Users,
    ExternalLink,
    Shield,
    ShieldCheck,
    ChevronDown,
    ChevronUp, XCircle, Blocks, CircleQuestionMark
} from 'lucide-react';
import {ASSIGNMENTS_ENDPOINT, USERS_ENDPOINT, ASSIGNMENTS_FILTERS_ENDPOINT, ROLE_SCOPETAGS_ENDPOINT, ITEMS_PER_PAGE} from '@/lib/constants';
import {MultiSelect, Option} from '@/components/ui/multi-select';

import {ExportButton, ExportData, ExportColumn} from '@/components/ExportButton';
import {GroupDetailsDialog} from '@/components/GroupDetailsDialog';
import {useApiRequest} from "@/hooks/useApiRequest";
import {CancelledCard} from "@/components/CancelledCard";
import {FilterDetailsDialog} from "@/components/FilterDialog";
import {AssignmentFilter} from "@/types/assignmentFilter";
import {AssignmentWarningIcon} from "@/components/AssignmentWarningIcon";
import { AppAssignmentSettingsPanel, appAssignmentSettingColumns } from '@/components/AppAssignmentSettingsPanel';
import { appAssignmentRowKey, appAssignmentSettingExportColumns, holdsAppSettings } from '@/lib/appAssignmentSettings';
import type { AppAssignmentDefaultSettings, AppAssignmentSettings } from '@/types/appAssignmentSettings';

interface ApiResponse {
    status: string;
    message: string;
    details: unknown[];
    data: Assignments[] | { data: Assignments[] } | { url: string; message: string };
}


interface UserApiResponse {
    status: string;
    message: string;
    details: unknown[];
    data: UserDetails | UserDetails[] | { url: string; message: string };
}

// Simple interface instead of complex schema
interface Assignments extends Record<string, unknown> {
    resourceType: string;
    assignmentType: string;
    platform: string | null;
    isAssigned: boolean;
    enrollmentType: string;
    targetId: string | null;
    targetName: string;
    resourceId: string;
    resourceName: string | null;
    filterId: string | null;
    filterType: string;
    assignmentDirection: string;
    isExcluded: boolean;
    scopeTagIds?: string[];
    warnings?: string[];
    settings?: AppAssignmentSettings | null;
    defaultSettings?: AppAssignmentDefaultSettings | null;
    group?: {
        id: string;
        displayName: string;
        description: string;
    };
}

interface RoleScopeTag {
    id: string;
    displayName: string;
    description: string;
    isBuildIn: boolean;
    assignments: unknown[];
}


interface UserDetails {
    id: string;
    accountEnabled: boolean;
    createdDateTime: string;
    displayName: string;
    userPrincipalName: string;
    userType: string;
    memberOf: unknown[] | null;
}


type SearchMode = 'group' | 'user';

export default function AssignmentsOverview() {
    const {accounts} = useMsal();
    const {request, cancel} = useApiRequest();
    const [isCancelled, setIsCancelled] = useState(false);

    const [assignments, setAssignments] = useState<Assignments[]>([]);
    const [filteredAssignments, setFilteredAssignments] = useState<Assignments[]>([]);
    const [filters, setFilters] = useState<AssignmentFilter[]>([]);
    const [roleScopeTags, setRoleScopeTags] = useState<RoleScopeTag[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const [filterTypeFilter, setFilterTypeFilter] = useState<string[]>([]);
    const [installTypeFilter, setInstallTypeFilter] = useState<string[]>([]);
    const [roleScopeTagFilter, setRoleScopeTagFilter] = useState<string[]>([]);
    const [filterNameFilter, setFilterNameFilter] = useState<string[]>([]);


    // User states
    const [userSearchResults, setUserSearchResults] = useState<UserDetails[]>([]);
    const [userSearchInput, setUserSearchInput] = useState<string>('');
    const [searchedUser, setSearchedUser] = useState<UserDetails | null>(null);
    const [userSearchLoading, setUserSearchLoading] = useState(false);
    const [userSearchError, setUserSearchError] = useState<string | null>(null);

    // Search mode
    const [searchMode] = useState<SearchMode>('group');

    // Group details dialog states
    const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
    const [isGroupDialogOpen, setIsGroupDialogOpen] = useState(false);

    // Filter dialog states
    const [isFilterDialogOpen, setIsFilterDialogOpen] = useState(false);
    const [selectedFilter, setSelectedFilter] = useState<AssignmentFilter | null>(null);

    // Filter states
    const [assignmentTypeFilter, setAssignmentTypeFilter] = useState<string[]>([]);
    const [resourceTypeFilter, setResourceTypeFilter] = useState<string[]>([]);

    const [statusFilter, setStatusFilter] = useState<string[]>([]);
    const [platformFilter, setPlatformFilter] = useState<string[]>([]);
    const [searchQuery, setSearchQuery] = useState<string>('');
    const [isFiltersExpanded, setIsFiltersExpanded] = useState(false);

    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(ITEMS_PER_PAGE);
    const [openRowKey, setOpenRowKey] = useState<string | null>(null);
    // "Load All Assignments" can fill this table with rows that are no apps; they get no app settings columns.
    const showsAppSettings = holdsAppSettings(assignments);


    useEffect(() => {
        setCurrentPage(1);
    }, [assignmentTypeFilter, statusFilter, platformFilter, searchQuery, resourceTypeFilter, filterTypeFilter, installTypeFilter, roleScopeTagFilter, filterNameFilter]);

    const getUniqueFilterTypes = (): Option[] => [
        {label: 'No Filter', value: 'None'},
        {label: 'Include Filter', value: 'include'},
        {label: 'Exclude Filter', value: 'exclude'}
    ];

    const handleConsentCheck = (response: { status: string; message: string; data: unknown }): boolean => {
        if (response.status === 'Error' &&
            response.message === 'User challenge required' &&
            typeof response.data === 'object' &&
            response.data !== null &&
            'url' in response.data) {
            setUserSearchLoading(false);
            return true;
        }
        return false;
    };


    const searchUser = async () => {
        if (!accounts.length || !userSearchInput.trim()) return;

        setUserSearchLoading(true);
        setUserSearchError(null);
        setSearchedUser(null);
        setUserSearchResults([]);

        try {
            const responseData = await request<UserApiResponse>(`${USERS_ENDPOINT}?search=${encodeURIComponent(userSearchInput.trim())}`, {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json'
                }
            });

            if (!responseData) {
                setUserSearchError('No response received from API');
                return;
            }

            if (handleConsentCheck(responseData.data)) {
                return;
            }

            const userData = responseData.data.data as unknown as UserDetails | UserDetails[];

            if (Array.isArray(userData)) {
                if (userData.length > 0) {
                    setUserSearchResults(userData);
                } else {
                    setUserSearchError(`No users found matching "${userSearchInput.trim()}"`);
                }
            } else {
                setSearchedUser(userData);
            }

        } catch (error) {
            console.error('Failed to search users:', error);
            setUserSearchError(error instanceof Error ? error.message : 'Failed to search users');
        } finally {
            setUserSearchLoading(false);
        }
    };


    // TypeScript
    // Type guard helper
    const hasDataProperty = (obj: unknown): obj is Record<string, unknown> => {
        return typeof obj === 'object' && obj !== null && 'data' in obj;
    };

    const fetchUserAssignments = async (userId: string) => {
        if (!accounts.length) return;

        setLoading(true);
        setError(null);

        try {
            const [assignmentsData, filtersData] = await Promise.all([
                request<ApiResponse>(`${ASSIGNMENTS_ENDPOINT}/user/${userId}/apps`, {
                    method: 'GET',
                    headers: {
                        'Content-Type': 'application/json'
                    }
                }),
                request<AssignmentFilter[]>(ASSIGNMENTS_FILTERS_ENDPOINT, {
                    method: 'GET',
                    headers: {
                        'Content-Type': 'application/json'
                    }
                }),
                fetchRoleScopeTags()
            ]);

            if (!assignmentsData) {
                setError('No response received from assignments API');
                setLoading(false);
                return;
            }

            if (!filtersData) {
                console.warn('No response received from filters API, continuing with assignments only');
                setFilters([]);
            } else if (Array.isArray(filtersData)) {
                setFilters(filtersData);
            }

            if (handleConsentCheck(assignmentsData.data)) {
                return;
            }

            // Handle nested { data: { data: [...] } } structure
            let assignmentsPayload: unknown = assignmentsData.data.data;

            // Check if data contains nested data property
            if (hasDataProperty(assignmentsPayload)) {
                const nestedData = (assignmentsPayload as Record<string, unknown>).data;
                if (Array.isArray(nestedData)) {
                    assignmentsPayload = nestedData;
                }
            }

            if (Array.isArray(assignmentsPayload)) {
                const assignments = assignmentsPayload as Assignments[];
                setAssignments(assignments);
                setFilteredAssignments(assignments);

                if (!searchedUser || searchedUser.id !== userId) {
                    const user = userSearchResults.find(u => u.id === userId) || searchedUser;
                    if (user && user.id === userId) {
                        setSearchedUser(user);
                    }
                }
            } else {
                console.error('API response data is not an array:', assignmentsPayload);
                setAssignments([]);
                setFilteredAssignments([]);
                setError('Invalid data format received from API');
            }
        } catch (error) {
            console.error('Failed to fetch user assignments:', error);
            setError(error instanceof Error ? error.message : 'Failed to fetch user assignments');
        } finally {
            setLoading(false);
        }
    };



    const prepareExportData = (): ExportData => {
        const exportColumns: ExportColumn[] = [
            {
                key: 'resourceType',
                label: 'Type',
                width: 20,
                getValue: (row) => String(row.resourceType || '')
            },
            {
                key: 'resourceName',
                label: 'Resource',
                width: 30,
                getValue: (row) => String(row.resourceName || 'N/A')
            },
            {
                key: 'assignmentType',
                label: 'Assignment',
                width: 25,
                getValue: (row) => String(row.assignmentType || '')
            },
            {
                key: 'targetName',
                label: 'Target',
                width: 30,
                getValue: (row) => String(row.targetName || '')
            },
            {
                key: 'platform',
                label: 'Platform',
                width: 15,
                getValue: (row) => String(row.platform || 'All')
            },
            {
                key: 'isAssigned',
                label: 'Status',
                width: 15,
                getValue: (row) => row.isAssigned ? 'Assigned' : 'Not Assigned'
            },
            ...(showsAppSettings ? appAssignmentSettingExportColumns() : []),
            {
                key: 'filterId',
                label: 'Filter',
                width: 25,
                getValue: (row) => {
                    const filterId = row.filterId as string | null;
                    if (!filterId || filterId === 'None') return 'None';
                    const filterInfo = getFilterInfo(filterId, String(row.filterType));
                    return filterInfo.displayName;
                }
            },
            {
                key: 'filterType',
                label: 'Filter Type',
                width: 25,
                getValue: (row) => String(row.filterType || '')
            }
        ];

        const stats = [
            {label: 'Total Assignments', value: filteredAssignments.length},
            {label: 'Assigned', value: filteredAssignments.filter(a => a.isAssigned).length},
            {label: 'Not Assigned', value: filteredAssignments.filter(a => !a.isAssigned).length},
            {label: 'Resource Types', value: new Set(filteredAssignments.map(a => a.resourceType)).size},
            {label: 'Platforms', value: new Set(filteredAssignments.map(a => a.platform)).size}
        ];

        return {
            data: filteredAssignments,
            columns: exportColumns,
            filename: `${searchMode}-assignments-overview`,
            title: `${searchMode === 'group' ? 'Group' : 'User'} Assignments Overview`,
            description: `Detailed view of all Intune assignments for ${searchMode === 'group' ? 'groups' : 'users'} across your organization`,
            stats
        };
    };

    const fetchAssignments = async () => {
        if (!accounts.length) return;

        setLoading(true);
        setError(null);

        try {
            await Promise.all([fetchAssignmentsData(), fetchFilters(), fetchRoleScopeTags()]);
        } catch (error) {
            console.error('Failed to fetch data:', error);
            setError(error instanceof Error ? error.message : 'Failed to fetch data');
        } finally {
            setLoading(false);
        }
    };

    const fetchAssignmentsData = async () => {
        if (!accounts.length) return;

        const response = await request<ApiResponse>(
            ASSIGNMENTS_ENDPOINT,
            {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json'
                }
            }
        );

        if (!response) {
            throw new Error('No response received from API');
        }
        const assignmentsData = response.data;

        if (Array.isArray(assignmentsData)) {
            setAssignments(assignmentsData);
            setFilteredAssignments(assignmentsData);
        } else {
            console.error('API response data is not an array:', assignmentsData);
            setAssignments([]);
            setFilteredAssignments([]);
            throw new Error('Invalid data format received from API');
        }
    };

    const handleResourceClick = (resourceId: string, assignmentType: string) => {
        if ((assignmentType === 'Entra ID Group' || assignmentType === 'Entra ID Group Exclude' || assignmentType === 'GroupAssignment') && resourceId) {
            setSelectedGroupId(resourceId);
            setIsGroupDialogOpen(true);
        }
    };

    const handleFilterClick = (filterId: string) => {
        if (filterId && filterId !== 'None') {
            const filter = filters.find(f => f.id === filterId);
            if (filter) {
                setSelectedFilter(filter);
                setIsFilterDialogOpen(true);
            }
        }
    };

    const fetchFilters = async () => {
        if (!accounts.length) return;

        try {
            const responseData = await request<AssignmentFilter[]>(ASSIGNMENTS_FILTERS_ENDPOINT, {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json'
                }
            });

            if (!responseData) {
                console.error('No response received from filters API');
                setFilters([]);
                return;
            }

            if (Array.isArray(responseData)) {
                setFilters(responseData);
            } else {
                console.error('Filters API response is not an array:', responseData);
                setFilters([]);
            }
        } catch (error) {
            console.error('Failed to fetch filters:', error);
            setFilters([]);
        }
    };

    const fetchRoleScopeTags = async () => {
        if (!accounts.length) return;

        try {
            const responseData = await request<{ data: RoleScopeTag[] }>(ROLE_SCOPETAGS_ENDPOINT, {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json'
                }
            });

            if (!responseData) {
                console.error('No response received from role scope tags API');
                setRoleScopeTags([]);
                return;
            }

            // Unwrap ApiResponseWithCorrelation: responseData.data is { data: RoleScopeTag[] }
            if (responseData.data && Array.isArray(responseData.data.data)) {
                setRoleScopeTags(responseData.data.data);
            }
        } catch (error) {
            console.error('Failed to fetch role scope tags:', error);
            setRoleScopeTags([]);
        }
    };

    const getFilterInfo = (filterId: string | null, filterType: string) => {
        if (!filterId || filterId === 'None' || filterType === 'None') {
            return {displayName: 'None', managementType: null, platform: null};
        }

        const filter = filters.find(f => f.id === filterId);
        return {
            displayName: filter?.displayName || 'Unknown Filter',
            managementType: filter?.assignmentFilterManagementType?.toLowerCase() || null,
            platform: filter?.platform || null
        };
    };

    useEffect(() => {
        let filtered = assignments;

        if (resourceTypeFilter.length > 0) {
            filtered = filtered.filter((assignment: Assignments) =>
                resourceTypeFilter.includes(assignment.resourceType)
            );
        }

        if (assignmentTypeFilter.length > 0) {
            filtered = filtered.filter(assignment => {
                if (assignmentTypeFilter.includes('Not Assigned')) {
                    return !assignment.isAssigned || assignmentTypeFilter.includes(assignment.assignmentType);
                }
                return assignment.isAssigned && assignmentTypeFilter.includes(assignment.assignmentType);
            });
        }

        if (statusFilter.length > 0) {
            filtered = filtered.filter(assignment => {
                if (statusFilter.includes('Assigned') && statusFilter.includes('Not Assigned')) {
                    return true;
                }
                if (statusFilter.includes('Assigned')) return assignment.isAssigned;
                if (statusFilter.includes('Not Assigned')) return !assignment.isAssigned;
                return false;
            });
        }

        if (platformFilter.length > 0) {
            filtered = filtered.filter(assignment => {
                const platform = assignment.platform || 'All';
                return platformFilter.includes(platform);
            });
        }

        if (installTypeFilter.length > 0) {
            filtered = filtered.filter(assignment => {
                return installTypeFilter.includes(assignment.enrollmentType);
            });
        }

        if (filterTypeFilter.length > 0) {
            filtered = filtered.filter((assignment: Assignments) => {
                const filterType = assignment.filterType;

                if (filterTypeFilter.includes('None')) {
                    if (!filterType || filterType === 'None') {
                        return true;
                    }
                }

                if (filterTypeFilter.includes(filterType.toLowerCase())) {
                    return true;
                }

                return false;
            });
        }

        if (roleScopeTagFilter.length > 0) {
            filtered = filtered.filter((assignment: Assignments) => {
                return assignment.scopeTagIds?.some(id => roleScopeTagFilter.includes(id));
            });
        }

        if (filterNameFilter.length > 0) {
            filtered = filtered.filter((assignment: Assignments) => {
                return assignment.filterId ? filterNameFilter.includes(assignment.filterId) : false;
            });
        }

        setFilteredAssignments(filtered);
    }, [assignments, assignmentTypeFilter, statusFilter, platformFilter, filterTypeFilter, installTypeFilter, resourceTypeFilter, roleScopeTagFilter, filterNameFilter]);


    const getUniqueAssignmentTypes = (): Option[] => {
        const types = new Set<string>();
        assignments.forEach(assignment => {
            if (assignment.isAssigned) {
                types.add(assignment.assignmentType);
            } else {
                types.add('Not Assigned');
            }
        });
        return Array.from(types).sort().map(type => ({label: type, value: type}));
    };

    const getUniqueInstallTypes = (): Option[] => {
        const types = new Set<string>();
        assignments.forEach(assignment => {
            types.add(assignment.enrollmentType);
        });
        return Array.from(types).sort().map(type => ({ label: type, value: type }));
    };

    const getUniqueResourceTypes = (): Option[] => {
        const types = new Set<string>();
        assignments.forEach(assignment => {
            types.add(assignment.resourceType);
        });
        return Array.from(types).sort().map(type => ({label: type, value: type}));
    };

    const getUniqueStatuses = (): Option[] => [
        {label: 'Assigned', value: 'Assigned'},
        {label: 'Not Assigned', value: 'Not Assigned'}
    ];

    const getUniquePlatforms = (): Option[] => {
        const platforms = new Set<string>();
        assignments.forEach(assignment => {
            platforms.add(assignment.platform || 'All');
        });
        return Array.from(platforms).sort().map(platform => ({label: platform, value: platform}));
    };

    const getUniqueRoleScopeTags = (): Option[] => {
        const tagIds = new Set<string>();
        assignments.forEach(assignment => {
            assignment.scopeTagIds?.forEach(id => tagIds.add(id));
        });

        return Array.from(tagIds)
            .map(id => {
                const tag = roleScopeTags.find(t => t.id === id);
                return {
                    label: tag?.displayName || `Unknown (${id})`,
                    value: id
                };
            })
            .sort((a, b) => a.label.localeCompare(b.label));
    };

    const getUniqueFilterNames = (): Option[] => {
        const filterIds = new Set<string>();
        assignments.forEach(assignment => {
            if (assignment.filterId && assignment.filterId !== 'None') {
                filterIds.add(assignment.filterId);
            }
        });

        return Array.from(filterIds)
            .map(id => {
                const filter = filters.find(f => f.id === id);
                return {
                    label: filter?.displayName || `Unknown (${id})`,
                    value: id
                };
            })
            .sort((a, b) => a.label.localeCompare(b.label));
    };

    const clearFilters = () => {
        setAssignmentTypeFilter([]);
        setResourceTypeFilter([]);
        setStatusFilter([]);
        setPlatformFilter([]);
        setSearchQuery('');
        setFilterTypeFilter([]);
        setRoleScopeTagFilter([]);
        setFilterNameFilter([]);
    };


    const columns = [
        {
            key: 'resourceName' as string,
            label: 'Resource',
            width: 200,
            minWidth: 150,
            render: (value: unknown, row: Record<string, unknown>) => {
                const resourceName = value ? String(value) : 'N/A';
                const resourceType = String(row.resourceType);
                const resourceId = String(row.resourceId);
                const warnings = row.warnings as string[] | undefined;

                if (resourceType === 'Group' && resourceId && resourceName !== 'N/A') {
                    return (
                        <div className="flex items-center gap-0.5">
                            <button
                                onClick={() => handleResourceClick(resourceId, String(row.assignmentType))}
                                className="text-yellow-400 hover:text-yellow-500 underline text-sm font-medium cursor-pointer truncate block w-full text-left"
                                title={resourceName}
                            >
                                {resourceName}
                            </button>
                            <AssignmentWarningIcon warnings={warnings} />
                        </div>
                    );
                }

                return (
                    <div className="space-y-0.5">
                        <div className="flex items-center gap-0.5">
                            <span className="font-medium text-sm truncate block w-full" title={resourceName}>
                                {resourceName}
                            </span>
                            <AssignmentWarningIcon warnings={warnings} />
                        </div>
                        <span className="text-xs text-gray-400 block">{resourceType}</span>
                    </div>
                );
            }
        },
        {
            key: 'platform' as string,
            label: 'Platform',
            width: 100,
            minWidth: 80,
            render: (value: unknown) => {
                const platform = value ? String(value) : 'All';
                const platformColors: Record<string, string> = {
                    'Windows': 'bg-blue-100 text-blue-800 border-blue-200',
                    'iOS': 'bg-gray-100 text-gray-800 border-gray-200',
                    'Android': 'bg-green-100 text-green-800 border-green-200',
                    'macOS': 'bg-purple-100 text-purple-800 border-purple-200',
                    'All': 'bg-gray-100 text-gray-600 border-gray-200'
                };

                return (
                    <Badge
                        variant="outline"
                        className={`text-xs whitespace-nowrap ${platformColors[platform] || platformColors['All']}`}
                    >
                        {platform}
                    </Badge>
                );
            }
        },
        {
            key: 'assignmentType' as string,
            label: 'Assignment',
            width: 140,
            minWidth: 100,
            render: (value: unknown, row: Record<string, unknown>) => {
                const isAssigned = Boolean(row.isAssigned);
                if (!isAssigned) {
                    return (
                        <Badge variant="secondary" className="text-xs whitespace-nowrap">
                            Not Assigned
                        </Badge>
                    );
                }

                const assignmentType = String(value);
                const isExclude = assignmentType.includes('Exclude');

                return (
                    <Badge
                        variant={isExclude ? "destructive" : "default"}
                        className="text-xs whitespace-nowrap"
                    >
                        {assignmentType}
                    </Badge>
                );
            }
        },
        {
            key: 'targetName' as string,
            label: 'Target',
            width: 180,
            minWidth: 120,
            render: (value: unknown, row: Record<string, unknown>) => {
                const targetName = String(value);
                const assignmentType = String(row.assignmentType);
                const isAssigned = Boolean(row.isAssigned);
                const targetId = row.targetId as string;
                const group = row.group as {
                    id: string;
                    displayName: string;
                    description: string;
                    membershipRule: string | null;
                    groupCount?: { userCount: number; deviceCount: number; groupCount: number }
                } | undefined;

                if (isAssigned && (assignmentType === 'Entra ID Group' || assignmentType === 'Entra ID Group Exclude') && targetId) {
                    return (
                        <div className="space-y-1">
                            <div className="flex items-center gap-1">
                                <button
                                    onClick={() => handleResourceClick(targetId, assignmentType)}
                                    className="text-yellow-400 hover:text-yellow-500 underline text-sm font-medium cursor-pointer truncate flex-1 text-left"
                                    title={targetName}
                                >
                                    {targetName}
                                </button>
                                {group?.membershipRule && (
                                    <span title="Dynamic Group">
                                        <Blocks className="h-3 w-3 text-purple-500 shrink-0"/>
                                    </span>
                                )}
                            </div>
                            {group?.groupCount && (
                                <div className="flex gap-1 text-xs text-gray-500 items-center">
                                    <span>{group.groupCount.userCount} {group.groupCount.userCount === 1 ? 'user' : 'users'}</span>
                                    <span>{group.groupCount.deviceCount} {group.groupCount.deviceCount === 1 ? 'device' : 'devices'}</span>
                                    <span>{group.groupCount.groupCount} {group.groupCount.groupCount === 1 ? 'group' : 'groups'}</span>
                                    {group.groupCount.groupCount > 0 && (
                                        <span
                                            className="text-amber-500 hover:text-amber-600 cursor-help ml-1"
                                            title="This group contains nested groups. Use the Assignments by Group page to find all nested group assignments."
                                        >
                <CircleQuestionMark className="h-3 w-3" />
            </span>
                                    )}
                                </div>
                            )}
                        </div>
                    );
                }

                return (
                    <span className="text-sm truncate block w-full" title={targetName}>
                        {targetName}
                    </span>
                );
            }
        },
        {
            key: 'enrollmentType' as string,
            label: 'Install Type',
            width: 100,
            minWidth: 80,
            render: (value: unknown) => (
                <span className="text-sm text-gray-600 whitespace-nowrap">
                    {value ? String(value) : 'All'}
                </span>
            )
        },
        ...(showsAppSettings ? appAssignmentSettingColumns() : []),
        {
            key: 'isAssigned' as string,
            label: 'Status',
            width: 120,
            minWidth: 90,
            render: (value: unknown) => {
                const isAssigned = Boolean(value);
                return (
                    <Badge variant={isAssigned ? 'default' : 'secondary'}
                           className={`text-xs whitespace-nowrap ${isAssigned ? 'bg-green-500 hover:bg-green-600' : ''}`}>
                        {isAssigned ? 'Assigned' : 'Not Assigned'}
                    </Badge>
                );
            }
        },
        {
            key: 'filterId' as string,
            label: 'Filter',
            width: 160,
            minWidth: 120,
            render: (value: unknown, row: Record<string, unknown>) => {
                const filterId = value as string | null;
                const filterType = String(row.filterType);
                const filterInfo = getFilterInfo(filterId, filterType);

                if (!filterId || filterId === 'None' || filterType === 'None') {
                    return <span className="text-xs text-gray-500">None</span>;
                }

                const isInclude = filterType === 'include';
                return (
                    <div className="space-y-1">
                        <button
                            onClick={() => handleFilterClick(filterId)}
                            className="text-yellow-400 hover:text-yellow-500 underline text-xs font-medium cursor-pointer truncate block w-full text-left"
                            title={filterInfo.displayName}
                        >
                            {filterInfo.displayName}
                        </button>
                        <div className="flex items-center">
                            {isInclude ? (
                                <Badge variant="default" className="text-xs bg-green-500 hover:bg-green-600 dark:bg-green-600 dark:hover:bg-green-700 text-white border-green-400 dark:border-green-500 px-1 py-0">
                                    <Shield className="h-2 w-2 mr-1" />
                                    Inc
                                </Badge>
                            ) : (
                                <Badge variant="destructive" className="text-xs bg-red-500 hover:bg-red-600 dark:bg-red-600 dark:hover:bg-red-700 text-white border-red-400 dark:border-red-500 px-1 py-0">
                                    <ShieldCheck className="h-2 w-2 mr-1" />
                                    Exc
                                </Badge>
                            )}
                        </div>
                    </div>
                );
            }
        }
    ];

    return (
        <div className="p-4 lg:p-8 space-y-6 w-full max-w-none">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <h1 className="text-2xl lg:text-3xl font-bold text-gray-900 dark:text-gray-100">User application assignments overview</h1>
                    <p className="text-gray-600 dark:text-gray-300 mt-2">
                        View all Intune application assignments across your organization for a specific user. Search for a user to get started.
                    </p>
                </div>
                <div className="flex gap-2">
                    {assignments.length > 0 ? (
                        <>
                            <Button onClick={fetchAssignments} variant="outline" size="sm" disabled={loading}>
                                <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`}/>
                                Refresh
                            </Button>
                            <ExportButton
                                exportOptions={[
                                    {
                                        label: "Standard Export",
                                        data: prepareExportData(),
                                        formats: ['csv', 'pdf', 'html']
                                    }
                                ]}
                                variant="outline"
                                size="sm"
                            />
                        </>
                    ) : (
                        <>
                            <Button
                                onClick={fetchAssignments}
                                disabled={loading}
                                className="flex items-center gap-2"
                            >
                                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`}/>
                                Load Assignments
                            </Button>
                            {loading && (
                                <Button
                                    onClick={() => {
                                        cancel();
                                        setAssignments([]);
                                        setFilteredAssignments([]);
                                        setError(null);
                                        setLoading(false);
                                        setIsCancelled(true);
                                    }}
                                    variant="destructive"
                                    size="sm"
                                    className="flex items-center gap-2"
                                >
                                    <XCircle className="h-4 w-4"/>
                                    Cancel
                                </Button>
                            )}
                        </>
                    )}
                </div>
            </div>

            {/* Error Display */}
            {error && (
                <Card className="border-red-200">
                    <CardContent className="p-6">
                        <div className="flex items-center gap-2 text-red-600">
                            <X className="h-5 w-5" />
                            <span className="font-medium">Error:</span>
                            <span>{error}</span>
                        </div>
                        <p className="text-sm text-gray-600 dark:text-gray-300 mt-2">
                            Error occurred while fetching assignments. Please try again.
                        </p>
                        <Button onClick={fetchAssignments} className="mt-4" variant="outline">
                            <RefreshCw className="h-4 w-4 mr-2" />
                            Try Again
                        </Button>
                    </CardContent>
                </Card>
            )}

            {/* Welcome card */}
            {assignments.length === 0 && !loading && !error && (
                <Card className="relative overflow-hidden transition-all duration-300 hover:shadow-2xl bg-white/60 dark:bg-gray-900/30 backdrop-blur-lg border border-white/30 dark:border-white/10">
                    <CardHeader className="text-center pb-4">
                        <Users className="h-12 w-12 text-gray-400 dark:text-gray-500 mx-auto mb-4"/>
                        <CardTitle className="text-xl">User application assignments</CardTitle>
                        <CardDescription className="text-gray-600 dark:text-gray-300 max-w-md mx-auto">
                            Search for a specific user to view its assignments from a user perspective. Meaning that is fetches all assignments assigned that are related to All Users directly or via group memberships including nested groups.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6">
                        <div className="space-y-4">

                            {/* Search for a User section */}
                            <div className="space-y-4">
                                <div className="text-center">
                                    <h3 className="text-lg font-semibold mb-2">Search for a User</h3>
                                    <p className="text-sm text-gray-600 dark:text-gray-300 mb-4">
                                        Enter the exact or part of the user name
                                    </p>
                                </div>

                                <div className="flex gap-2 max-w-md mx-auto">
                                    <div className="relative flex-1">
                                        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 dark:text-gray-500 h-4 w-4"/>
                                        <input
                                            type="text"
                                            value={userSearchInput}
                                            onChange={(e) => setUserSearchInput(e.target.value)}
                                            placeholder="Enter user name or part"
                                            className="w-full pl-10 pr-4 py-2 border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter') {
                                                    searchUser();
                                                }
                                            }}
                                        />
                                    </div>
                                    <Button
                                        onClick={searchUser}
                                        disabled={!userSearchInput.trim() || userSearchLoading}
                                        className="px-6"
                                    >
                                        {userSearchLoading ? (
                                            <RefreshCw className="h-4 w-4 animate-spin"/>
                                        ) : (
                                            'Search'
                                        )}
                                    </Button>
                                </div>

                                {/* User Search Error */}
                                {userSearchError && (
                                    <div className="max-w-md mx-auto p-4 bg-red-50 dark:bg-red-900 border border-red-200 dark:border-red-700 rounded-lg">
                                        <p className="text-red-600 dark:text-red-300 text-sm">{userSearchError}</p>
                                    </div>
                                )}

                                {/* User Search Results */}
                                {userSearchResults.length > 0 && (
                                    <div className="max-w-4xl mx-auto space-y-3">
                                        <div className="text-center mb-4">
                                            <h3 className="text-lg font-semibold">Found {userSearchResults.length} users</h3>
                                            <p className="text-sm text-gray-600 dark:text-gray-300">Click on a user to view their assignments</p>
                                        </div>

                                        {userSearchResults.map((user) => (
                                            <Card key={user.id} className="border hover:border-blue-300 transition-colors cursor-pointer">
                                                <CardContent className="p-4">
                                                    <div className="flex items-start justify-between">
                                                        <div className="flex-1">
                                                            <div className="flex items-center gap-2 mb-2">
                                                                <Users className="h-4 w-4 text-yellow-400"/>
                                                                <h4 className="font-semibold text-lg">{user.displayName}</h4>
                                                            </div>
                                                            <p className="text-gray-600 text-sm mb-3">
                                                                {user.userPrincipalName}
                                                            </p>
                                                            <div className="text-xs text-gray-500 font-mono break-all mb-3">
                                                                ID: {user.id}
                                                            </div>
                                                            <div className="flex items-center gap-2">
                                                                <Badge variant={user.accountEnabled ? "default" : "destructive"} className="text-xs">
                                                                    {user.accountEnabled ? "Enabled" : "Disabled"}
                                                                </Badge>
                                                                <Badge variant="outline" className="text-xs">
                                                                    {user.userType}
                                                                </Badge>
                                                            </div>
                                                        </div>

                                                        <div className="flex flex-col gap-2 ml-4">
                                                            <Button
                                                                onClick={() => {
                                                                    setSearchedUser(user);
                                                                    setUserSearchResults([]);
                                                                }}
                                                                variant="outline"
                                                                size="sm"
                                                                className="whitespace-nowrap"
                                                            >
                                                                <ExternalLink className="h-3 w-3 mr-1"/>
                                                                Select
                                                            </Button>
                                                            <Button
                                                                onClick={() => {
                                                                    setSearchedUser(user);
                                                                    setUserSearchResults([]);
                                                                    fetchUserAssignments(user.id);
                                                                }}
                                                                size="sm"
                                                                className="whitespace-nowrap"
                                                                disabled={loading}
                                                            >
                                                                {loading ? (
                                                                    <RefreshCw className="h-3 w-3 animate-spin mr-1"/>
                                                                ) : (
                                                                    <Database className="h-3 w-3 mr-1"/>
                                                                )}
                                                                Load
                                                            </Button>

                                                        </div>
                                                    </div>
                                                </CardContent>
                                            </Card>
                                        ))}

                                        <div className="text-center pt-4">
                                            <Button
                                                variant="outline"
                                                onClick={() => {
                                                    setUserSearchResults([]);
                                                    setUserSearchInput('');
                                                    setUserSearchError(null);
                                                }}
                                            >
                                                Clear Results
                                            </Button>
                                        </div>
                                    </div>
                                )}

                                {/* Single user display */}
                                {searchedUser && userSearchResults.length === 0 && (
                                    <Card className="border-2 border-blue-300 bg-blue-50 dark:bg-blue-950">
                                        <CardContent className="p-4">
                                            <div className="flex items-start justify-between">
                                                <div className="flex-1">
                                                    <div className="flex items-center gap-2 mb-2">
                                                        <Users className="h-4 w-4 text-yellow-400"/>
                                                        <h4 className="font-semibold text-lg">{searchedUser.displayName}</h4>
                                                    </div>
                                                    <p className="text-gray-600 dark:text-gray-300 text-sm mb-3">
                                                        {searchedUser.userPrincipalName}
                                                    </p>
                                                    <div className="text-xs text-gray-500 dark:text-gray-400 font-mono break-all mb-3">
                                                        ID: {searchedUser.id}
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        <Badge variant={searchedUser.accountEnabled ? "default" : "destructive"} className="text-xs">
                                                            {searchedUser.accountEnabled ? "Enabled" : "Disabled"}
                                                        </Badge>
                                                        <Badge variant="outline" className="text-xs">
                                                            {searchedUser.userType}
                                                        </Badge>
                                                    </div>
                                                </div>

                                                <div className="flex gap-2 ml-4">
                                                    <Button
                                                        onClick={() => {
                                                            fetchUserAssignments(searchedUser.id);
                                                        }}
                                                        size="sm"
                                                        disabled={loading}
                                                    >
                                                        {loading ? (
                                                            <RefreshCw className="h-4 w-4 animate-spin mr-2"/>
                                                        ) : (
                                                            <Database className="h-4 w-4 mr-2"/>
                                                        )}
                                                        Load Assignments
                                                    </Button>
                                                </div>
                                            </div>
                                        </CardContent>
                                    </Card>
                                )}
                            </div>

                        </div>

                        {/* Divider */}
                        <div className="relative">
                            <div className="absolute inset-0 flex items-center">
                                <div className="w-full border-t border-gray-300 dark:border-gray-600"></div>
                            </div>
                            <div className="relative flex justify-center text-sm">
                                <span className="px-2 bg-white dark:bg-gray-900 text-gray-500 dark:text-gray-400">or</span>
                            </div>
                        </div>

                        {/* Load All Assignments */}
                        <div className="text-center">
                            <Button onClick={fetchAssignments} className="inline-flex items-center gap-2">
                                <Database className="h-4 w-4"/>
                                Load All Assignments
                            </Button>
                            <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">
                                Load all assignments in your organization
                            </p>
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Loading state */}
            {loading && assignments.length === 0 && (
                <Card className="relative overflow-hidden transition-all duration-300 hover:shadow-2xl bg-white/60 dark:bg-gray-900/30 backdrop-blur-lg border border-white/30 dark:border-white/10">
                    <CardContent className="pt-6">
                        <div className="text-center py-16">
                            <RefreshCw className="h-12 w-12 mx-auto text-yellow-400 animate-spin mb-4"/>
                            <h3 className="text-lg font-medium text-gray-900 dark:text-gray-100 mb-2">
                                Loading Assignments
                            </h3>
                            <p className="text-gray-600 dark:text-gray-300">
                                Fetching assignment data from your Intune environment...
                            </p>
                        </div>
                    </CardContent>
                </Card>
            )}

            {isCancelled && !loading && (
                <CancelledCard
                    onRetry={() => {
                        setIsCancelled(false);
                        fetchAssignments();
                    }}
                    title="Loading Cancelled"
                    description="Assignment data loading was cancelled. Click below to load assignments again."
                    buttonText="Load Assignments"
                />
            )}

            {/* Filters and table sections */}
            {(assignments.length > 0 || loading) && (
                <>
                    {/* Filters Section */}
                    <Card className="relative overflow-hidden transition-all duration-300 hover:shadow-2xl bg-white/60 dark:bg-gray-900/30 backdrop-blur-lg border border-white/30 dark:border-white/10">
                        <CardHeader className="pb-2">
                            <CardTitle className="flex items-center justify-between">
                                <button
                                    onClick={() => setIsFiltersExpanded(!isFiltersExpanded)}
                                    className="flex items-center gap-2 hover:text-yellow-400 transition-colors"
                                >
                                    <Filter className="h-5 w-5" />
                                    Filters
                                    {isFiltersExpanded ? (
                                        <ChevronUp className="h-4 w-4" />
                                    ) : (
                                        <ChevronDown className="h-4 w-4" />
                                    )}
                                </button>
                                <div className="flex items-center gap-2">
                                    {!isFiltersExpanded && (
                                        <Badge variant="secondary" className="text-xs">
                                            {resourceTypeFilter.length + assignmentTypeFilter.length + statusFilter.length + platformFilter.length + filterTypeFilter.length + installTypeFilter.length + roleScopeTagFilter.length + filterNameFilter.length} active
                                        </Badge>
                                    )}
                                    {(resourceTypeFilter.length > 0 || assignmentTypeFilter.length > 0 || statusFilter.length > 0 || platformFilter.length > 0 || filterTypeFilter.length > 0 || installTypeFilter.length > 0 || roleScopeTagFilter.length > 0 || filterNameFilter.length > 0) && (
                                        <Button variant="ghost" size="sm" onClick={clearFilters}>
                                            Clear All
                                        </Button>
                                    )}
                                </div>
                            </CardTitle>
                            {/* Show active filters summary when collapsed */}
                            {!isFiltersExpanded && (resourceTypeFilter.length > 0 || assignmentTypeFilter.length > 0 || statusFilter.length > 0 || platformFilter.length > 0 || filterTypeFilter.length > 0 || installTypeFilter.length > 0 || roleScopeTagFilter.length > 0 || filterNameFilter.length > 0) && (
                                <div className="flex flex-wrap gap-1 pt-2">
                                    {resourceTypeFilter.map(filter => (
                                        <Badge key={filter} variant="outline" className="text-xs">
                                            Resource: {filter}
                                            <button
                                                onClick={() => setResourceTypeFilter(prev => prev.filter(f => f !== filter))}
                                                className="ml-1 hover:text-red-600"
                                            >
                                                <X className="h-3 w-3" />
                                            </button>
                                        </Badge>
                                    ))}
                                    {assignmentTypeFilter.map(filter => (
                                        <Badge key={filter} variant="outline" className="text-xs">
                                            Assignment: {filter}
                                            <button
                                                onClick={() => setAssignmentTypeFilter(prev => prev.filter(f => f !== filter))}
                                                className="ml-1 hover:text-red-600"
                                            >
                                                <X className="h-3 w-3" />
                                            </button>
                                        </Badge>
                                    ))}
                                    {statusFilter.map(filter => (
                                        <Badge key={filter} variant="outline" className="text-xs">
                                            Status: {filter}
                                            <button
                                                onClick={() => setStatusFilter(prev => prev.filter(f => f !== filter))}
                                                className="ml-1 hover:text-red-600"
                                            >
                                                <X className="h-3 w-3" />
                                            </button>
                                        </Badge>
                                    ))}
                                    {platformFilter.map(filter => (
                                        <Badge key={filter} variant="outline" className="text-xs">
                                            Platform: {filter}
                                            <button
                                                onClick={() => setPlatformFilter(prev => prev.filter(f => f !== filter))}
                                                className="ml-1 hover:text-red-600"
                                            >
                                                <X className="h-3 w-3" />
                                            </button>
                                        </Badge>
                                    ))}
                                    {filterTypeFilter.map(filter => (
                                        <Badge key={filter} variant="outline" className="text-xs">
                                            Filter: {filter}
                                            <button
                                                onClick={() => setFilterTypeFilter(prev => prev.filter(f => f !== filter))}
                                                className="ml-1 hover:text-red-600"
                                            >
                                                <X className="h-3 w-3" />
                                            </button>
                                        </Badge>
                                    ))}
                                    {installTypeFilter.map(filter => (
                                        <Badge key={filter} variant="outline" className="text-xs">
                                            Install: {filter}
                                            <button
                                                onClick={() => setInstallTypeFilter(prev => prev.filter(f => f !== filter))}
                                                className="ml-1 hover:text-red-600"
                                            >
                                                <X className="h-3 w-3" />
                                            </button>
                                        </Badge>
                                    ))}
                                    {roleScopeTagFilter.map(id => (
                                        <Badge key={id} variant="outline" className="text-xs">
                                            Role Scope Tag: {roleScopeTags.find(t => t.id === id)?.displayName || id}
                                            <button
                                                onClick={() => setRoleScopeTagFilter(prev => prev.filter(f => f !== id))}
                                                className="ml-1 hover:text-red-600"
                                            >
                                                <X className="h-3 w-3" />
                                            </button>
                                        </Badge>
                                    ))}
                                    {filterNameFilter.map(id => (
                                        <Badge key={id} variant="outline" className="text-xs">
                                            Filter: {filters.find(f => f.id === id)?.displayName || id}
                                            <button
                                                onClick={() => setFilterNameFilter(prev => prev.filter(f => f !== id))}
                                                className="ml-1 hover:text-red-600"
                                            >
                                                <X className="h-3 w-3" />
                                            </button>
                                        </Badge>
                                    ))}
                                </div>
                            )}
                        </CardHeader>

                        {/* Collapsible Content */}
                        {isFiltersExpanded && (
                            <CardContent className="space-y-4">
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                                    <div className="space-y-2">
                                        <label className="text-sm font-medium text-gray-700 dark:text-gray-200">Resource Type</label>
                                        <MultiSelect
                                            options={getUniqueResourceTypes()}
                                            selected={resourceTypeFilter}
                                            onChange={setResourceTypeFilter}
                                            placeholder="Select resource types..."
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-sm font-medium text-gray-700 dark:text-gray-200">Assignment Type</label>
                                        <MultiSelect
                                            options={getUniqueAssignmentTypes()}
                                            selected={assignmentTypeFilter}
                                            onChange={setAssignmentTypeFilter}
                                            placeholder="Select assignment types..."
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-sm font-medium text-gray-700 dark:text-gray-200">Status</label>
                                        <MultiSelect
                                            options={getUniqueStatuses()}
                                            selected={statusFilter}
                                            onChange={setStatusFilter}
                                            placeholder="Select status..."
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-sm font-medium text-gray-700 dark:text-gray-200">Platform</label>
                                        <MultiSelect
                                            options={getUniquePlatforms()}
                                            selected={platformFilter}
                                            onChange={setPlatformFilter}
                                            placeholder="Select platforms..."
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-sm font-medium text-gray-700 dark:text-gray-200">Filter Type</label>
                                        <MultiSelect
                                            options={getUniqueFilterTypes()}
                                            selected={filterTypeFilter}
                                            onChange={setFilterTypeFilter}
                                            placeholder="Select filter types..."
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-sm font-medium text-gray-700 dark:text-gray-200">Install Type</label>
                                        <MultiSelect
                                            options={getUniqueInstallTypes()}
                                            selected={installTypeFilter}
                                            onChange={setInstallTypeFilter}
                                            placeholder="Select install types..."
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-sm font-medium text-gray-700 dark:text-gray-200">Role Scope Tags</label>
                                        <MultiSelect
                                            options={getUniqueRoleScopeTags()}
                                            selected={roleScopeTagFilter}
                                            onChange={setRoleScopeTagFilter}
                                            placeholder="Select scope tags..."
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-sm font-medium text-gray-700 dark:text-gray-200">Filter</label>
                                        <MultiSelect
                                            options={getUniqueFilterNames()}
                                            selected={filterNameFilter}
                                            onChange={setFilterNameFilter}
                                            placeholder="Select filters..."
                                        />
                                    </div>
                                </div>

                                {(resourceTypeFilter.length > 0 || assignmentTypeFilter.length > 0 || statusFilter.length > 0 || platformFilter.length > 0 || filterTypeFilter.length > 0 || installTypeFilter.length > 0) && (
                                    <div className="flex flex-wrap gap-2 pt-2 border-t border-gray-200 dark:border-gray-700">
                                        <span className="text-sm text-gray-600 dark:text-gray-300">Active filters:</span>
                                        {resourceTypeFilter.map(filter => (
                                            <Badge key={filter} variant="secondary" className="flex items-center gap-1">
                                                {filter}
                                                <button onClick={() => setResourceTypeFilter(prev => prev.filter(f => f !== filter))}>
                                                    <X className="h-3 w-3" />
                                                </button>
                                            </Badge>
                                        ))}
                                        {assignmentTypeFilter.map(filter => (
                                            <Badge key={filter} variant="secondary" className="flex items-center gap-1">
                                                {filter}
                                                <button onClick={() => setAssignmentTypeFilter(prev => prev.filter(f => f !== filter))}>
                                                    <X className="h-3 w-3" />
                                                </button>
                                            </Badge>
                                        ))}
                                        {statusFilter.map(filter => (
                                            <Badge key={filter} variant="secondary" className="flex items-center gap-1">
                                                {filter}
                                                <button onClick={() => setStatusFilter(prev => prev.filter(f => f !== filter))}>
                                                    <X className="h-3 w-3" />
                                                </button>
                                            </Badge>
                                        ))}
                                        {platformFilter.map(filter => (
                                            <Badge key={filter} variant="secondary" className="flex items-center gap-1">
                                                {filter}
                                                <button onClick={() => setPlatformFilter(prev => prev.filter(f => f !== filter))}>
                                                    <X className="h-3 w-3" />
                                                </button>
                                            </Badge>
                                        ))}
                                        {filterTypeFilter.map(filter => (
                                            <Badge key={filter} variant="secondary" className="flex items-center gap-1">
                                                {filter}
                                                <button onClick={() => setFilterTypeFilter(prev => prev.filter(f => f !== filter))}>
                                                    <X className="h-3 w-3" />
                                                </button>
                                            </Badge>
                                        ))}
                                        {installTypeFilter.map(filter => (
                                            <Badge key={filter} variant="secondary" className="flex items-center gap-1">
                                                {filter}
                                                <button onClick={() => setInstallTypeFilter(prev => prev.filter(f => f !== filter))}>
                                                    <X className="h-3 w-3" />
                                                </button>
                                            </Badge>
                                        ))}
                                    </div>
                                )}
                            </CardContent>
                        )}
                    </Card>

                    {error && (
                        <Card className="border-red-200 bg-red-50">
                            <CardContent className="pt-6">
                                <div className="flex items-center gap-2 text-red-800">
                                    <span className="font-medium">Error:</span>
                                    <span>{error}</span>
                                </div>
                            </CardContent>
                        </Card>
                    )}

                    {/* Assignment Details Table */}
                    <Card className="relative overflow-hidden transition-all duration-300 hover:shadow-2xl bg-white/60 dark:bg-gray-900/30 backdrop-blur-lg border border-white/30 dark:border-white/10 w-full">
                        <CardHeader className="pb-4">
                            <CardTitle className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <span>
                Assignment Details
                {searchedUser && (
                    <span className="text-lg font-normal text-gray-600 dark:text-gray-300 ml-2">
                        for {searchedUser.displayName}
                    </span>
                )}
            </span>
                            </CardTitle>
                            <CardDescription className="text-gray-600 dark:text-gray-300">
                                {searchedUser ? (
                                    <>
                                        Assignments for {searchedUser.displayName} ({searchedUser.userPrincipalName})
                                    </>
                                ) : (
                                    "Detailed view of all assignments with their targets and configurations"
                                )}
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="p-0">
                            {loading ? (
                                <div className="flex items-center justify-center h-32">
                                    <RefreshCw className="h-4 w-4 animate-spin"/>
                                </div>
                            ) : (
                                <DataTable
                                    data={filteredAssignments}
                                    columns={columns}
                                    className="min-w-full"
                                    showPagination={true}
                                    currentPage={currentPage}
                                    itemsPerPage={itemsPerPage}
                                    onPageChange={setCurrentPage}
                                    onItemsPerPageChange={setItemsPerPage}
                                    onRowClick={showsAppSettings ? row => setOpenRowKey(previous => previous === appAssignmentRowKey(row) ? null : appAssignmentRowKey(row)) : undefined}
                                    expandedRowRender={row => showsAppSettings && appAssignmentRowKey(row) === openRowKey ? <AppAssignmentSettingsPanel row={row} /> : null}
                                />
                            )}
                        </CardContent>
                    </Card>


                    {/* Filtered empty state */}
                    {filteredAssignments.length === 0 && !loading && !error && assignments.length > 0 && (
                        <Card>
                            <CardContent className="pt-6">
                                <div className="text-center py-12">
                                    <div className="text-gray-400 dark:text-gray-500 mb-4">
                                        {searchQuery ? <Search className="h-12 w-12 mx-auto"/> :
                                            <Filter className="h-12 w-12 mx-auto"/>}
                                    </div>
                                    <h3 className="text-lg font-medium text-gray-900 dark:text-gray-100 mb-2">
                                        {searchQuery ? 'No assignments match your search' : 'No assignments match your filters'}
                                    </h3>
                                    <p className="text-gray-600 dark:text-gray-300 mb-4">
                                        {searchQuery
                                            ? 'Try adjusting your search terms or clearing filters.'
                                            : 'Try adjusting your filter criteria or clear all filters to see more results.'}
                                    </p>
                                    <Button onClick={clearFilters} variant="outline">
                                        {searchQuery ? 'Clear Search & Filters' : 'Clear All Filters'}
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>
                    )}
                </>
            )}

            <GroupDetailsDialog
                groupId={selectedGroupId}
                isOpen={isGroupDialogOpen}
                onClose={() => {
                    setIsGroupDialogOpen(false);
                    setSelectedGroupId(null);
                }}
            />

            <FilterDetailsDialog
                filter={selectedFilter}
                isOpen={isFilterDialogOpen}
                onClose={() => {
                    setIsFilterDialogOpen(false);
                    setSelectedFilter(null);
                }}
            />

        </div>
    );
}
