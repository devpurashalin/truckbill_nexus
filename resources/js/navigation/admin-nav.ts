import {
    Building2,
    Calculator,
    CreditCard,
    Landmark,
    LayoutDashboard,
    LifeBuoy,
    MapPin,
    Package,
    Percent,
    Receipt,
    Settings,
    Tag,
    Ticket,
    UserCog,
} from 'lucide-react';
import { dashboard } from '@/routes';
import admin, {
    gstRates,
    subscriptionCalculator,
    subscriptionCatalogue,
    subscriptionInvoices,
    tdsRules,
} from '@/routes/admin';
import type { NavCategory, NavLink } from '@/navigation/types';

function item(
    title: string,
    href: NonNullable<NavLink['href']>,
    icon: NavLink['icon'],
    match?: string[],
): NavLink {
    return { title, href, icon, match };
}

function filterItems(
    items: Array<NavLink | null | false | undefined>,
): NavLink[] {
    return items.filter((entry): entry is NavLink => Boolean(entry));
}

/**
 * Authoritative Internal Admin navigation. Permission-gated; empty categories
 * are omitted by the caller when item arrays are empty.
 */
export function buildAdminNavigation(options: {
    isSuperAdmin: boolean;
    internalPermissions: string[];
}): NavCategory[] {
    const has = (...codes: string[]): boolean =>
        options.isSuperAdmin ||
        codes.some((code) => options.internalPermissions.includes(code));

    const categories: NavCategory[] = [
        {
            id: 'overview',
            label: 'Overview',
            pinned: true,
            items: [item('Dashboard', dashboard(), LayoutDashboard)],
        },
    ];

    const crm = filterItems([
        has('internal.crm.view', 'internal.crm.manage') &&
            item('Leads', '/admin/crm/leads', LifeBuoy, [
                '/admin/crm/leads',
                '/admin/crm',
            ]),
        has('internal.crm.view', 'internal.crm.manage') &&
            item('Support Tickets', '/admin/crm/tickets', Ticket, [
                '/admin/crm/tickets',
            ]),
    ]);

    if (crm.length > 0) {
        categories.push({
            id: 'crm',
            label: 'CRM',
            icon: LifeBuoy,
            items: crm,
        });
    }

    const customers = filterItems([
        has('internal.onboarding.view', 'internal.onboarding.manage') &&
            item('Companies', admin.companies.index.url(), Building2, [
                '/admin/companies',
            ]),
        has('internal.onboarding.view', 'internal.onboarding.manage') &&
            item(
                'Operational Summary',
                '/admin/summary-dashboard',
                LayoutDashboard,
                ['/admin/summary-dashboard'],
            ),
    ]);

    if (customers.length > 0) {
        categories.push({
            id: 'customers',
            label: 'Customer Management',
            icon: Building2,
            items: customers,
        });
    }

    const billing = filterItems([
        has(
            'internal.subscription_billing.view',
            'internal.subscription_billing.manage',
        ) &&
            item(
                'Subscription Invoices',
                subscriptionInvoices.url(),
                CreditCard,
                ['/admin/subscription-invoices'],
            ),
        has(
            'internal.subscription_billing.view',
            'internal.subscription_billing.manage',
        ) &&
            item('Billing Profiles', '/admin/billing-profiles', Landmark, [
                '/admin/billing-profiles',
                '/admin/billing-profile',
            ]),
        has(
            'internal.subscription_billing.view',
            'internal.subscription_billing.manage',
            'internal.crm.view',
        ) &&
            item('Module Configuration', subscriptionCatalogue.url(), Package, [
                '/admin/subscription-catalogue',
            ]),
        has(
            'internal.subscription_billing.view',
            'internal.subscription_billing.manage',
            'internal.crm.view',
        ) &&
            item(
                'Subscription Calculator',
                subscriptionCalculator.url(),
                Calculator,
                ['/admin/subscription-calculator'],
            ),
        has(
            'internal.subscription_promos.view',
            'internal.subscription_promos.manage',
        ) &&
            item('Promo Codes', '/admin/subscription-promo-codes', Tag, [
                '/admin/subscription-promo-codes',
            ]),
    ]);

    if (billing.length > 0) {
        categories.push({
            id: 'billing',
            label: 'Billing & Finance',
            icon: CreditCard,
            items: billing,
        });
    }

    categories.push({
        id: 'system',
        label: 'System Configuration',
        icon: Settings,
        items: [
            item('GST Rules', gstRates.url(), Percent, ['/admin/gst-rates']),
            item('TDS Rules', tdsRules.url(), Receipt, ['/admin/tds-rules']),
            item('State Master', '/admin/states', MapPin, ['/admin/states']),
            item('City Master', '/admin/cities', MapPin, [
                '/admin/cities',
                '/admin/locations',
            ]),
        ],
    });

    const administration = filterItems([
        has('internal.users.view', 'internal.users.manage') &&
            item('Internal Team', admin.internalUsers.index.url(), UserCog, [
                '/admin/internal-users',
            ]),
        has('internal.settings.view', 'internal.settings.manage') &&
            item('Permissions', '/admin/roles', Settings, ['/admin/roles']),
    ]);

    if (administration.length > 0) {
        categories.push({
            id: 'administration',
            label: 'Administration',
            icon: UserCog,
            items: administration,
        });
    }

    return categories;
}
