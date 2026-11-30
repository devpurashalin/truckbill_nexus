export type DeliveryChargesInput = {
    freight: number;
    handling: number;
    delivery: number;
    stationery: number;
    demurrage: number;
    cartage: number;
    other: number;
    less: number;
    gstOn: string;
    gstPayBy: string;
};

export type DeliveryChargesResult = {
    gross: number;
    otherCharges: number;
    gstAmount: number;
    isExempt: boolean;
    finalAmount: number;
};

/**
 * Delivery Receipt totals, mirroring `PartloadDeliveryReceiptService::normalizeChargesAndGst`
 * (GST rounded to 2 decimals; Final = gross + GST − less).
 */
export function computeDeliveryCharges(
    input: DeliveryChargesInput,
    gstRatePercent: number,
    gstExemptionLimit: number,
): DeliveryChargesResult {
    const otherCharges =
        input.handling +
        input.delivery +
        input.stationery +
        input.demurrage +
        input.cartage +
        input.other;
    const gross = input.freight + otherCharges;
    const taxableBase =
        input.gstOn === 'freight_only'
            ? input.freight
            : input.gstOn === 'other_charges'
              ? otherCharges
              : gross;
    const isExempt =
        input.gstPayBy.toLowerCase() === 'exempted' ||
        (gstExemptionLimit > 0 && gross <= gstExemptionLimit) ||
        gstRatePercent <= 0;
    const gstAmount = isExempt
        ? 0
        : Math.round(taxableBase * gstRatePercent) / 100;

    return {
        gross,
        otherCharges,
        gstAmount,
        isExempt,
        finalAmount: gross + gstAmount - input.less,
    };
}

export const GST_ON_LABEL: Record<string, string> = {
    total_charge: 'Total Charge',
    freight_only: 'Freight Only',
    other_charges: 'Other Charges',
};
