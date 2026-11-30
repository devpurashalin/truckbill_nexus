import type { ComponentProps } from 'react';
import PartloadChallanForm from './challan-form';

type Props = Omit<ComponentProps<typeof PartloadChallanForm>, 'mode'>;

export default function PartloadChallanEdit(props: Props) {
    return <PartloadChallanForm {...props} mode="edit" />;
}
