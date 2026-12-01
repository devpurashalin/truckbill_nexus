import { useCallback, useEffect, useMemo, useState } from 'react';
import {
    categoryContainsActive,
    subcategoryContainsActive,
} from '@/navigation/active';
import type { NavCategory, NavWorkspace } from '@/navigation/types';

/**
 * Accordion expansion for Branch / Owner / Admin sidebars.
 *
 * - Main categories and nested subcategories are collapsed by default.
 * - Only one main category (and one nested subcategory) may be open.
 * - The category/subcategory that contains the active route opens automatically.
 * - Workspace / company scope changes reset manual accordion state.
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
    const scopeKey = `${options.workspace}:${options.scopeId ?? 'global'}`;

    const activeCategoryId = useMemo(() => {
        const match = options.categories.find(
            (category) =>
                !category.pinned &&
                categoryContainsActive(
                    category,
                    options.activeHref,
                    options.pathname,
                ),
        );

        return match?.id ?? null;
    }, [options.activeHref, options.categories, options.pathname]);

    const activeSubcategoryId = useMemo(() => {
        for (const category of options.categories) {
            for (const child of category.children ?? []) {
                if (
                    subcategoryContainsActive(
                        child,
                        options.activeHref,
                        options.pathname,
                    )
                ) {
                    return child.id;
                }
            }
        }

        return null;
    }, [options.activeHref, options.categories, options.pathname]);

    const [openCategoryId, setOpenCategoryId] = useState<string | null>(
        activeCategoryId,
    );
    const [openSubcategoryId, setOpenSubcategoryId] = useState<string | null>(
        activeSubcategoryId,
    );

    // Route and workspace changes drive accordion reset: only the active
    // category/subcategory reopen; prior manual expansions are discarded.
    useEffect(() => {
        setOpenCategoryId(activeCategoryId);
        setOpenSubcategoryId(activeSubcategoryId);
    }, [scopeKey, activeCategoryId, activeSubcategoryId]);

    const isExpanded = useCallback(
        (categoryId: string): boolean => openCategoryId === categoryId,
        [openCategoryId],
    );

    const setExpanded = useCallback(
        (categoryId: string, open: boolean) => {
            setOpenCategoryId((current) => {
                if (open) {
                    return categoryId;
                }

                return current === categoryId ? null : current;
            });

            if (!open) {
                return;
            }

            const category = options.categories.find(
                (entry) => entry.id === categoryId,
            );
            const activeChild = category?.children?.some(
                (child) => child.id === activeSubcategoryId,
            );

            setOpenSubcategoryId(activeChild ? activeSubcategoryId : null);
        },
        [activeSubcategoryId, options.categories],
    );

    const isSubExpanded = useCallback(
        (subcategoryId: string): boolean => openSubcategoryId === subcategoryId,
        [openSubcategoryId],
    );

    const setSubExpanded = useCallback(
        (subcategoryId: string, open: boolean) => {
            setOpenSubcategoryId((current) => {
                if (open) {
                    return subcategoryId;
                }

                return current === subcategoryId ? null : current;
            });
        },
        [],
    );

    return { isExpanded, setExpanded, isSubExpanded, setSubExpanded };
}
