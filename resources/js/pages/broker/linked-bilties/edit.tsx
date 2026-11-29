import {
    LinkedBiltyForm,
    type LinkedBiltyFormProps,
} from '@/components/broker/linked-bilty-form';

export default function LinkedBiltyEdit(props: LinkedBiltyFormProps) {
    return <LinkedBiltyForm {...props} mode="edit" />;
}
