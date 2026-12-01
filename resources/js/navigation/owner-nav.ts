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
    Wallet,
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
 * Authoritative Owner Panel navigation. Company-scoped subscription/settings
 * routes require an active company context; global lists remain available.
 */
export function buildOwnerNavigation(options: {
    ownsAnyCompany: boolean;
    hasActiveCompany: boolean;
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

    const categories: NavCategory[] = [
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
                    '/management/company/branches',
                ]),
                item('Users', '/management/users', Users, [
                    '/management/users',
                    '/management/company/users',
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
                    '/management/subscription',
                ]),
                ...(options.hasActiveCompany
                    ? [
                          item(
                              'Modules & Add-ons',
                              '/management/subscription/purchase',
                              Package,
                              ['/management/subscription/purchase'],
                          ),
                          item(
                              'Credits',
                              '/management/subscription/credits',
                              Wallet,
                              ['/management/subscription/credits'],
                          ),
                          item(
                              'Invoices',
                              '/management/subscription/invoices',
                              FileText,
                              ['/management/subscription/invoices'],
                          ),
                      ]
                    : []),
                item(
                    'Payment History',
                    '/management/subscription/payments',
                    Receipt,
                    ['/management/subscription/payments'],
                ),
            ],
        },
    ];

    if (options.hasActiveCompany) {
        categories.push({
            id: 'configuration',
            label: 'Configuration',
            icon: Settings,
            items: [
                item(
                    'Company Settings',
                    '/management/company/settings',
                    Settings,
                    [
                        '/management/company/settings',
                        '/management/company/signature',
                    ],
                ),
            ],
        });
    }

    categories.push({
        id: 'administration',
        label: 'Administration',
        icon: FileSearch,
        items: [
            item('Audit Logs', '/management/audit', FileSearch, [
                '/management/audit',
                '/management/company/audit',
            ]),
        ],
    });

    return categories;
}
