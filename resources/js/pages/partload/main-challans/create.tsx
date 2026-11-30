import type { ComponentProps } from 'react';
import PartloadMainChallanForm from './main-challan-form';

type Props = Omit<ComponentProps<typeof PartloadMainChallanForm>, 'mode'>;

export default function PartloadMainChallanCreate(props: Props) {
    return <PartloadMainChallanForm {...props} mode="create" />;
}
