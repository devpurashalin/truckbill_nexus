/**
 * Central hierarchy styles for Branch / Owner / Admin sidebars.
 * Keep parent categories visually distinct from indented children.
 */
export const navStyles = {
    categoryTrigger:
        'flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-[14px] leading-none font-semibold text-sidebar-foreground/80 outline-none transition-colors hover:bg-sidebar-accent/70 hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring',
    categoryTriggerActive:
        'text-sidebar-foreground font-semibold hover:text-sidebar-foreground',
    categoryIcon: 'size-[18px] shrink-0 opacity-90',
    categoryChevron: 'size-4 shrink-0 opacity-55',

    /** Direct top-level link (e.g. pinned Dashboard). */
    primaryLink:
        'flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-[14px] leading-none font-semibold text-sidebar-foreground outline-none transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring data-[active=true]:bg-sidebar-accent data-[active=true]:font-semibold data-[active=true]:text-sidebar-accent-foreground data-[active=true]:shadow-[inset_3px_0_0_0_var(--sidebar-primary)]',
    primaryIcon: 'size-[18px] shrink-0',

    /** Indented child list under a main category (guide line). */
    childList:
        'ml-3 flex min-w-0 flex-col gap-0.5 border-l border-sidebar-border py-0.5 pl-3',

    childLink:
        'relative flex h-7 w-full items-center gap-2 rounded-md px-2 text-[13px] leading-none font-medium text-sidebar-foreground/85 outline-none transition-colors hover:bg-sidebar-accent/80 hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring data-[active=true]:bg-sidebar-accent data-[active=true]:font-semibold data-[active=true]:text-sidebar-accent-foreground data-[active=true]:shadow-[inset_3px_0_0_0_var(--sidebar-primary)]',
    childIcon: 'size-4 shrink-0 opacity-80',

    /** Nested subcategory trigger (Masters → Party Masters). */
    nestedTrigger:
        'flex h-7 w-full items-center gap-2 rounded-md px-2 text-[12.5px] leading-none font-medium text-sidebar-foreground/75 outline-none transition-colors hover:bg-sidebar-accent/70 hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring',
    nestedTriggerActive: 'font-semibold text-sidebar-foreground',
    nestedChevron: 'size-3.5 shrink-0 opacity-55',

    /** Third-level links under a nested subcategory. */
    nestedList:
        'ml-2 flex min-w-0 flex-col gap-0.5 border-l border-sidebar-border/80 py-0.5 pl-2.5',
    nestedLink:
        'relative flex h-6 w-full items-center gap-1.5 rounded-md px-2 text-[12px] leading-none font-normal text-sidebar-foreground/80 outline-none transition-colors hover:bg-sidebar-accent/80 hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring data-[active=true]:bg-sidebar-accent data-[active=true]:font-medium data-[active=true]:text-sidebar-accent-foreground data-[active=true]:shadow-[inset_3px_0_0_0_var(--sidebar-primary)]',
} as const;
