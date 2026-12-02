import {
    Building2,
    CreditCard,
    FileSearch,
    FileText,
    GitBranch,
    LayoutDashboard,
    Package,
    Receipt,
    Settings,
    Users,
} from 'lucide-react';
import type { NavCategory, NavLink } from '@/navigation/types';

function item(
    title: string,
    href: string,
    icon: NavLink['icon'],
    match?: string[],
): NavLink {
    return { title, href, icon, match };
}

/**
 * Authoritative Owner Panel navigation — global lists and explicit-company URLs.
 * No workspace company session is required for administration.
 */
export function buildOwnerNavigation(options: {
    ownsAnyCompany: boolean;
}): NavCategory[] {
    if (!options.ownsAnyCompany) {
        return [
            {
                id: 'workspace',
                label: 'Workspace',
                pinned: true,
                items: [
                    item('Workspace', '/workspace', LayoutDashboard, [
                        '/workspace',
                    ]),
                ],
            },
        ];
    }

    return [
        {
            id: 'overview',
            label: 'Overview',
            pinned: true,
            items: [item('Dashboard', '/management', LayoutDashboard)],
        },
        {
            id: 'organization',
            label: 'Organization',
            icon: Building2,
            items: [
                item('Companies', '/management/companies', Building2, [
                    '/management/companies',
                ]),
                item('Branches', '/management/branches', GitBranch, [
                    '/management/branches',
                    '/management/companies/',
                ]),
                item('Users', '/management/users', Users, [
                    '/management/users',
                    '/management/companies/',
                ]),
            ],
        },
        {
            id: 'subscription',
            label: 'Subscription & Billing',
            icon: CreditCard,
            items: [
                item('Subscriptions', '/management/subscriptions', CreditCard, [
                    '/management/subscriptions',
                    '/management/companies/',
                ]),
                item(
                    'Modules & Add-ons',
                    '/management/subscription/purchase',
                    Package,
                    [
                        '/management/subscription/purchase',
                        '/management/companies/',
                    ],
                ),
                item('Payment History', '/management/subscriptions', Receipt, [
                    '/management/subscriptions',
                    '/management/companies/',
                ]),
            ],
        },
        {
            id: 'configuration',
            label: 'Configuration',
            icon: Settings,
            items: [
                item('Company Settings', '/management/companies', Settings, [
                    '/management/companies/',
                    '/settings',
                ]),
                item('Print Templates', '/management/companies', FileText, [
                    '/management/companies/',
                    '/print-templates',
                ]),
            ],
        },
        {
            id: 'administration',
            label: 'Administration',
            icon: FileSearch,
            items: [
                item('Audit Logs', '/management/audit', FileSearch, [
                    '/management/audit',
                    '/management/companies/',
                ]),
            ],
        },
    ];
}
