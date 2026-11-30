/**
 * Display labels for party roles (Truck Owner and Transporter are independent roles).
 */
export const PARTY_ROLE_LABELS: Partial<Record<string, string>> = {
    truck_owner: 'Truck Owner',
    transporter: 'Transporter',
    general_vendor: 'General vendor',
    pump_vendor: 'Pump vendor',
};

export function partyRoleDisplayLabel(
    role: string,
    fallbackLabel: string,
): string {
    return PARTY_ROLE_LABELS[role] ?? fallbackLabel;
}
