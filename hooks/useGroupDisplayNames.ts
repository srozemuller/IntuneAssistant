'use client';

import { useEffect, useRef, useState } from 'react';
import { GROUPS_ENDPOINT } from '@/lib/constants';
import { useApiRequest } from '@/hooks/useApiRequest';

export interface GroupDisplayName {
    displayName: string;
    loading: boolean;
    error?: string;
}

/**
 * The display names of Entra groups by id, read once per id through `GET groups?groupId=` for the selected tenant (#1270).
 * A group that cannot be read keeps its id as the name. The state resets when the list becomes empty. Moved here from the
 * assignments dialog of the Policy Settings Overview, which shares it with the inline compare.
 */
export function useGroupDisplayNames(groupIds: string[]): Record<string, GroupDisplayName> {
    const { request } = useApiRequest();
    const [groupNames, setGroupNames] = useState<Record<string, GroupDisplayName>>({});
    const fetchedRef = useRef<Set<string>>(new Set());
    const idsKey = groupIds.join(',');

    useEffect(() => {
        if (groupIds.length === 0) {
            fetchedRef.current.clear();
            setGroupNames({});
            return;
        }
        const ids = Array.from(new Set(groupIds)).filter(id => !fetchedRef.current.has(id));
        if (!ids.length) return;

        ids.forEach(id => {
            fetchedRef.current.add(id);
            setGroupNames(prev => ({ ...prev, [id]: { displayName: id, loading: true } }));

            request<{ data: { id: string; displayName: string } }>(`${GROUPS_ENDPOINT}?groupId=${id}`, {
                method: 'GET',
                headers: { 'Content-Type': 'application/json' },
            }).then(resp => {
                const displayName = resp?.data?.data?.displayName ?? id;
                setGroupNames(prev => ({ ...prev, [id]: { displayName, loading: false } }));
            }).catch(() => {
                setGroupNames(prev => ({ ...prev, [id]: { displayName: id, loading: false, error: 'Failed to load' } }));
            });
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps -- idsKey stands for groupIds
    }, [idsKey, request]);

    return groupNames;
}
