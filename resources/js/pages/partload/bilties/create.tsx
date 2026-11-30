import type { ComponentProps } from 'react';
import PartloadBiltyForm from './partload-bilty-form';

type Props = ComponentProps<typeof PartloadBiltyForm>;

export default function PartloadBiltyCreate(props: Props) {
    return <PartloadBiltyForm {...props} mode="create" />;
}
