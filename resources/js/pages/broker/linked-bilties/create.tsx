import {
    LinkedBiltyForm,
    type LinkedBiltyFormProps,
} from '@/components/broker/linked-bilty-form';

export default function LinkedBiltyCreate(props: LinkedBiltyFormProps) {
    return <LinkedBiltyForm {...props} mode="create" />;
}
