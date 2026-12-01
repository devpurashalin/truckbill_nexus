import { Link, usePage } from '@inertiajs/react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from '@/components/ui/collapsible';
import {
    SidebarGroup,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
    useSidebar,
} from '@/components/ui/sidebar';
import { cn } from '@/lib/utils';
import {
    categoryContainsActive,
    isLinkActive,
    resolveActiveHref,
    subcategoryContainsActive,
} from '@/navigation/active';
import { navStyles } from '@/navigation/nav-styles';
import type { NavCategory, NavLink, NavWorkspace } from '@/navigation/types';
import { useNavExpansion } from '@/navigation/use-nav-expansion';

type NavMainProps = {
    categories: NavCategory[];
    workspace: NavWorkspace;
    scopeId?: string | null;
};

type NavDepth = 'primary' | 'child' | 'nested';

function NavLinkButton({
    link,
    active,
    depth,
    showIcon,
}: {
    link: NavLink;
    active: boolean;
    depth: NavDepth;
    showIcon: boolean;
}) {
    const Icon = link.icon;
    const className =
        depth === 'primary'
            ? navStyles.primaryLink
            : depth === 'child'
              ? navStyles.childLink
              : navStyles.nestedLink;
    const iconClass =
        depth === 'primary'
            ? navStyles.primaryIcon
            : depth === 'child'
              ? navStyles.childIcon
              : 'size-3.5 shrink-0 opacity-75';

    return (
        <li className="min-w-0 list-none">
            <Link
                href={link.href}
                prefetch
                data-active={active ? 'true' : 'false'}
                className={className}
                title={link.title}
            >
                {showIcon && Icon ? <Icon className={iconClass} /> : null}
                <span className="truncate">{link.title}</span>
            </Link>
        </li>
    );
}

export function NavMain({ categories, workspace, scopeId }: NavMainProps) {
    const page = usePage();
    const { state } = useSidebar();
    const collapsed = state === 'collapsed';

    const [pathPart = '/', queryPart = ''] = (page.url || '/').split('?');
    const pathname = pathPart;
    const search = queryPart ? `?${queryPart}` : '';
    const activeHref = resolveActiveHref(categories, pathname, search);
    const { isExpanded, setExpanded, isSubExpanded, setSubExpanded } =
        useNavExpansion({
            workspace,
            scopeId,
            categories,
            activeHref,
            pathname,
        });

    return (
        <>
            {categories.map((category) => {
                if (category.pinned) {
                    return (
                        <SidebarGroup key={category.id} className="px-2 py-1">
                            <ul className="flex flex-col gap-0.5">
                                {(category.items ?? []).map((link) => (
                                    <NavLinkButton
                                        key={`${category.id}-${link.title}`}
                                        link={link}
                                        depth="primary"
                                        showIcon
                                        active={isLinkActive(
                                            link,
                                            pathname,
                                            activeHref,
                                        )}
                                    />
                                ))}
                            </ul>
                        </SidebarGroup>
                    );
                }

                const open = isExpanded(category.id);
                const hasActive = categoryContainsActive(
                    category,
                    activeHref,
                    pathname,
                );
                const CategoryIcon = category.icon;

                if (collapsed) {
                    const firstLink =
                        category.items?.[0] ??
                        category.children?.[0]?.items[0] ??
                        null;

                    if (!firstLink) {
                        return null;
                    }

                    return (
                        <SidebarGroup key={category.id} className="px-2 py-0.5">
                            <SidebarMenu>
                                <SidebarMenuItem>
                                    <SidebarMenuButton
                                        asChild
                                        isActive={hasActive}
                                        tooltip={{ children: category.label }}
                                        className="h-9"
                                    >
                                        <Link href={firstLink.href} prefetch>
                                            {CategoryIcon ? (
                                                <CategoryIcon
                                                    className={
                                                        navStyles.categoryIcon
                                                    }
                                                />
                                            ) : null}
                                            <span>{category.label}</span>
                                        </Link>
                                    </SidebarMenuButton>
                                </SidebarMenuItem>
                            </SidebarMenu>
                        </SidebarGroup>
                    );
                }

                return (
                    <SidebarGroup key={category.id} className="px-2 py-0.5">
                        <Collapsible
                            open={open}
                            onOpenChange={(next) =>
                                setExpanded(category.id, next)
                            }
                        >
                            <CollapsibleTrigger
                                className={cn(
                                    navStyles.categoryTrigger,
                                    hasActive &&
                                        navStyles.categoryTriggerActive,
                                )}
                            >
                                {CategoryIcon ? (
                                    <CategoryIcon
                                        className={navStyles.categoryIcon}
                                    />
                                ) : null}
                                <span className="min-w-0 flex-1 truncate text-left">
                                    {category.label}
                                </span>
                                {open ? (
                                    <ChevronDown
                                        className={navStyles.categoryChevron}
                                    />
                                ) : (
                                    <ChevronRight
                                        className={navStyles.categoryChevron}
                                    />
                                )}
                            </CollapsibleTrigger>

                            <CollapsibleContent>
                                <ul className={navStyles.childList}>
                                    {(category.items ?? []).map((link) => (
                                        <NavLinkButton
                                            key={`${category.id}-${link.title}`}
                                            link={link}
                                            depth="child"
                                            showIcon={Boolean(link.icon)}
                                            active={isLinkActive(
                                                link,
                                                pathname,
                                                activeHref,
                                            )}
                                        />
                                    ))}

                                    {(category.children ?? []).map((child) => {
                                        const subOpen = isSubExpanded(child.id);
                                        const subActive =
                                            subcategoryContainsActive(
                                                child,
                                                activeHref,
                                                pathname,
                                            );

                                        return (
                                            <li
                                                key={child.id}
                                                className="min-w-0 list-none"
                                            >
                                                <Collapsible
                                                    open={subOpen}
                                                    onOpenChange={(next) =>
                                                        setSubExpanded(
                                                            child.id,
                                                            next,
                                                        )
                                                    }
                                                >
                                                    <CollapsibleTrigger
                                                        className={cn(
                                                            navStyles.nestedTrigger,
                                                            subActive &&
                                                                navStyles.nestedTriggerActive,
                                                        )}
                                                    >
                                                        <span className="min-w-0 flex-1 truncate text-left">
                                                            {child.label}
                                                        </span>
                                                        {subOpen ? (
                                                            <ChevronDown
                                                                className={
                                                                    navStyles.nestedChevron
                                                                }
                                                            />
                                                        ) : (
                                                            <ChevronRight
                                                                className={
                                                                    navStyles.nestedChevron
                                                                }
                                                            />
                                                        )}
                                                    </CollapsibleTrigger>
                                                    <CollapsibleContent>
                                                        <ul
                                                            className={
                                                                navStyles.nestedList
                                                            }
                                                        >
                                                            {child.items.map(
                                                                (link) => (
                                                                    <NavLinkButton
                                                                        key={`${child.id}-${link.title}`}
                                                                        link={
                                                                            link
                                                                        }
                                                                        depth="nested"
                                                                        showIcon={
                                                                            false
                                                                        }
                                                                        active={isLinkActive(
                                                                            link,
                                                                            pathname,
                                                                            activeHref,
                                                                        )}
                                                                    />
                                                                ),
                                                            )}
                                                        </ul>
                                                    </CollapsibleContent>
                                                </Collapsible>
                                            </li>
                                        );
                                    })}
                                </ul>
                            </CollapsibleContent>
                        </Collapsible>
                    </SidebarGroup>
                );
            })}
        </>
    );
}
