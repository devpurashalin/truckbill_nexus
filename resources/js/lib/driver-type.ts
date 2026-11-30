/** Driver Master classification shared by every module's driver forms, selectors and registers. */
export type DriverType = 'permanent' | 'temporary';

/** Operation scope a Quick Add or selector may declare so module-specific rules apply. */
export type DriverModule = 'broker' | 'ownfleet';

export const DRIVER_TYPE_OPTIONS: { value: DriverType; label: string }[] = [
    { value: 'permanent', label: 'Permanent' },
    { value: 'temporary', label: 'Temporary' },
];

export function driverTypeLabel(type: string | null | undefined): string {
    return (
        DRIVER_TYPE_OPTIONS.find((option) => option.value === type)?.label ?? ''
    );
}

export function isDriverType(value: unknown): value is DriverType {
    return value === 'permanent' || value === 'temporary';
}
