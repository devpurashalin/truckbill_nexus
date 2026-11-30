import type { ComponentProps } from 'react';
import LorryReceiptPrint from '@/pages/branch/lorry-receipts/print';

type Props = ComponentProps<typeof LorryReceiptPrint>;

export default function PartloadBiltyPrint(props: Props) {
    return <LorryReceiptPrint {...props} />;
}
