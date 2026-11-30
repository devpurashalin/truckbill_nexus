import type { ComponentProps } from 'react';
import PartloadBiltyForm from './partload-bilty-form';

type Props = ComponentProps<typeof PartloadBiltyForm>;

export default function PartloadBiltyEdit(props: Props) {
    return <PartloadBiltyForm {...props} mode="edit" />;
}
