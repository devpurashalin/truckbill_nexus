import { useCallback, useEffect, useState } from 'react';
import type { NavCategory, NavWorkspace } from '@/navigation/types';
import { categoryContainsActive } from '@/navigation/active';

type ExpansionMap = Record<string, boolean>;

function storageKey(
    workspace: NavWorkspace,
    scopeId: string | null | undefined,
): string {
    return `tb.nav.expanded.${workspace}.${scopeId ?? 'global'}`;
}

function readStored(key: string): ExpansionMap {
    if (typeof window === 'undefined') {
        return {};
    }

    try {
        const raw = window.localStorage.getItem(key);

        if (!raw) {
            return {};
        }

        const parsed = JSON.parse(raw) as ExpansionMap;

        return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
        return {};
    }
}

function writeStored(key: string, value: ExpansionMap): void {
    if (typeof window === 'undefined') {
        return;
    }

    try {
        window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
        // Ignore quota / private-mode failures.
    }
}

/**
 * Persists expanded/collapsed category preferences per workspace scope and
 * always forces the category that contains the active page open.
 */
export function useNavExpansion(options: {
    workspace: NavWorkspace;
    scopeId?: string | null;
    categories: NavCategory[];
    activeHref: string | null;
    pathname: string;
}): {
    isExpanded: (categoryId: string) => boolean;
    setExpanded: (categoryId: string, open: boolean) => void;
    isSubExpanded: (subcategoryId: string) => boolean;
    setSubExpanded: (subcategoryId: string, open: boolean) => void;
} {
    const key = storageKey(options.workspace, options.scopeId);
    const [map, setMap] = useState<ExpansionMap>(() => readStored(key));

    useEffect(() => {
        setMap(readStored(key));
    }, [key]);

    useEffect(() => {
        writeStored(key, map);
    }, [key, map]);

    const isExpanded = useCallback(
        (categoryId: string): boolean => {
            const category = options.categories.find(
                (entry) => entry.id === categoryId,
            );

            if (!category || category.pinned) {
                return true;
            }

            if (
                categoryContainsActive(
                    category,
                    options.activeHref,
                    options.pathname,
                )
            ) {
                return true;
            }

            if (categoryId in map) {
                return map[categoryId] === true;
            }

            // Default open so entitled items remain discoverable; users can
            // collapse categories and the preference is persisted.
            return true;
        },
        [map, options.activeHref, options.categories, options.pathname],
    );

    const setExpanded = useCallback((categoryId: string, open: boolean) => {
        setMap((current) => ({ ...current, [categoryId]: open }));
    }, []);

    const isSubExpanded = useCallback(
        (subcategoryId: string): boolean => {
            if (subcategoryId in map) {
                return map[subcategoryId] === true;
            }

            return true;
        },
        [map],
    );

    const setSubExpanded = useCallback(
        (subcategoryId: string, open: boolean) => {
            setMap((current) => ({ ...current, [subcategoryId]: open }));
        },
        [],
    );

    return { isExpanded, setExpanded, isSubExpanded, setSubExpanded };
}
