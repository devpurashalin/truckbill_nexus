import { Link, usePage } from '@inertiajs/react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from '@/components/ui/collapsible';
import {
    SidebarGroup,
    SidebarGroupLabel,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
    SidebarMenuSub,
    SidebarMenuSubButton,
    SidebarMenuSubItem,
    useSidebar,
} from '@/components/ui/sidebar';
import { cn } from '@/lib/utils';
import {
    categoryContainsActive,
    isLinkActive,
    resolveActiveHref,
    subcategoryContainsActive,
} from '@/navigation/active';
import type { NavCategory, NavLink, NavWorkspace } from '@/navigation/types';
import { useNavExpansion } from '@/navigation/use-nav-expansion';

type NavMainProps = {
    categories: NavCategory[];
    workspace: NavWorkspace;
    scopeId?: string | null;
};

function NavLinkButton({
    link,
    active,
    nested = false,
}: {
    link: NavLink;
    active: boolean;
    nested?: boolean;
}) {
    if (nested) {
        return (
            <SidebarMenuSubItem>
                <SidebarMenuSubButton asChild isActive={active}>
                    <Link href={link.href} prefetch>
                        <span>{link.title}</span>
                    </Link>
                </SidebarMenuSubButton>
            </SidebarMenuSubItem>
        );
    }

    return (
        <SidebarMenuItem>
            <SidebarMenuButton
                asChild
                isActive={active}
                tooltip={{ children: link.title }}
                className="h-8"
            >
                <Link href={link.href} prefetch>
                    {link.icon ? <link.icon /> : null}
                    <span>{link.title}</span>
                </Link>
            </SidebarMenuButton>
        </SidebarMenuItem>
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
                        <SidebarGroup key={category.id} className="px-2 py-0">
                            <SidebarMenu>
                                {(category.items ?? []).map((link) => (
                                    <NavLinkButton
                                        key={`${category.id}-${link.title}`}
                                        link={link}
                                        active={isLinkActive(
                                            link,
                                            pathname,
                                            activeHref,
                                        )}
                                    />
                                ))}
                            </SidebarMenu>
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
                        <SidebarGroup key={category.id} className="px-2 py-0">
                            <SidebarMenu>
                                <SidebarMenuItem>
                                    <SidebarMenuButton
                                        asChild
                                        isActive={hasActive}
                                        tooltip={{ children: category.label }}
                                        className="h-8"
                                    >
                                        <Link href={firstLink.href} prefetch>
                                            {CategoryIcon ? (
                                                <CategoryIcon />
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
                    <SidebarGroup key={category.id} className="px-2 py-0">
                        <Collapsible
                            open={open}
                            onOpenChange={(next) =>
                                setExpanded(category.id, next)
                            }
                        >
                            <SidebarGroupLabel asChild>
                                <CollapsibleTrigger
                                    className={cn(
                                        'flex h-8 w-full items-center gap-2 rounded-md px-2 text-xs font-semibold tracking-wide text-sidebar-foreground/70 outline-none hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
                                        hasActive && 'text-sidebar-foreground',
                                    )}
                                >
                                    {CategoryIcon ? (
                                        <CategoryIcon className="size-4 shrink-0" />
                                    ) : null}
                                    <span className="flex-1 truncate text-left">
                                        {category.label}
                                    </span>
                                    {open ? (
                                        <ChevronDown className="size-3.5 shrink-0 opacity-60" />
                                    ) : (
                                        <ChevronRight className="size-3.5 shrink-0 opacity-60" />
                                    )}
                                </CollapsibleTrigger>
                            </SidebarGroupLabel>

                            <CollapsibleContent>
                                <SidebarMenu>
                                    {(category.items ?? []).map((link) => (
                                        <NavLinkButton
                                            key={`${category.id}-${link.title}`}
                                            link={link}
                                            active={isLinkActive(
                                                link,
                                                pathname,
                                                activeHref,
                                            )}
                                        />
                                    ))}

                                    {(category.children ?? []).map((child) => {
                                        const subOpen =
                                            isSubExpanded(child.id) ||
                                            subcategoryContainsActive(
                                                child,
                                                activeHref,
                                                pathname,
                                            );
                                        const subActive =
                                            subcategoryContainsActive(
                                                child,
                                                activeHref,
                                                pathname,
                                            );

                                        return (
                                            <Collapsible
                                                key={child.id}
                                                open={subOpen}
                                                onOpenChange={(next) =>
                                                    setSubExpanded(
                                                        child.id,
                                                        next,
                                                    )
                                                }
                                            >
                                                <SidebarMenuItem>
                                                    <CollapsibleTrigger asChild>
                                                        <SidebarMenuButton
                                                            className="h-8"
                                                            isActive={subActive}
                                                        >
                                                            <span className="flex-1 truncate text-left text-[13px]">
                                                                {child.label}
                                                            </span>
                                                            {subOpen ? (
                                                                <ChevronDown className="size-3.5 opacity-60" />
                                                            ) : (
                                                                <ChevronRight className="size-3.5 opacity-60" />
                                                            )}
                                                        </SidebarMenuButton>
                                                    </CollapsibleTrigger>
                                                    <CollapsibleContent>
                                                        <SidebarMenuSub>
                                                            {child.items.map(
                                                                (link) => (
                                                                    <NavLinkButton
                                                                        key={`${child.id}-${link.title}`}
                                                                        link={
                                                                            link
                                                                        }
                                                                        nested
                                                                        active={isLinkActive(
                                                                            link,
                                                                            pathname,
                                                                            activeHref,
                                                                        )}
                                                                    />
                                                                ),
                                                            )}
                                                        </SidebarMenuSub>
                                                    </CollapsibleContent>
                                                </SidebarMenuItem>
                                            </Collapsible>
                                        );
                                    })}
                                </SidebarMenu>
                            </CollapsibleContent>
                        </Collapsible>
                    </SidebarGroup>
                );
            })}
        </>
    );
}
