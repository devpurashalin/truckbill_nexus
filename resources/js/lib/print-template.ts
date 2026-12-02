export type PrintTemplateProps = {
    document_type: string;
    template_key: string;
    template_name: string;
    inertia_page: string;
    layout_variant: string | null;
    resolution: string;
};

export function printLayoutClass(
    printTemplate?: PrintTemplateProps | null,
): string {
    const variant = printTemplate?.layout_variant;
    if (!variant) {
        return '';
    }

    return `print-layout-${variant}`;
}

export function printLayoutDataAttributes(
    printTemplate?: PrintTemplateProps | null,
): Record<string, string> {
    if (!printTemplate) {
        return {};
    }

    return {
        'data-print-document': printTemplate.document_type,
        'data-print-template': printTemplate.template_key,
        'data-print-resolution': printTemplate.resolution,
        ...(printTemplate.layout_variant
            ? { 'data-print-variant': printTemplate.layout_variant }
            : {}),
    };
}
