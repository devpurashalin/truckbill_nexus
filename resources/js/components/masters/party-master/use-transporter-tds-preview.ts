import { useHttp } from '@inertiajs/react';
import { useEffect, useMemo, useState } from 'react';
import type { TransporterAttrs } from '@/components/masters/party-master/party-master-types';
import { formatPercent } from '@/lib/display-format';

type TdsPreviewRequest = {
    pan: string;
    pan_status: string;
    declaration: boolean;
    goods_vehicles_count: string;
    tds_override: boolean;
    tds_percentage: string;
    tds_adjustment_remark: string;
};

type TdsPreviewPayload = {
    applicable_rate?: string | number;
    calculated_rate?: string | number;
    applicable_tds_percentage?: string | number;
    rate_percent?: string | number;
    explanation?: string;
    message?: string;
    warnings?: string[];
};

type TdsPreviewResponse = TdsPreviewPayload & {
    data?: TdsPreviewPayload;
};

type SettledPreview = {
    key: string;
    rate: string | null;
    explanation: string | null;
    warnings: string[];
    message: string | null;
};

export type TransporterTdsPreview = {
    /** PAN Status and Declaration are answered, so the engine can be asked. */
    ready: boolean;
    /** A request is in flight, or inputs changed since the last settled answer. */
    loading: boolean;
    /** Authoritative applicable rate for the current inputs; null until settled. */
    applicableRate: string | null;
    explanation: string | null;
    /** Informational engine notices; never block saving. */
    warnings: string[];
    message: string | null;
};

/** "2.000" -> "2%", "0.000" -> "0%": zero is shown explicitly. */
export function formatTdsPercent(rate: string | null | undefined): string {
    const value = Number(rate);

    return rate === null ||
        rate === undefined ||
        rate === '' ||
        Number.isNaN(value)
        ? ''
        : formatPercent(value);
}

function unwrap(response: TdsPreviewResponse): TdsPreviewPayload {
    return response.data ?? response;
}

function resolveRate(payload: TdsPreviewPayload): string | null {
    const value =
        payload.applicable_rate ??
        payload.applicable_tds_percentage ??
        payload.rate_percent ??
        payload.calculated_rate ??
        '';

    return value === '' ? null : String(value);
}

/** An override only reaches the engine once it is complete, mirroring server validation. */
function overrideComplete(transporter: TransporterAttrs): boolean {
    return (
        transporter.tds_override &&
        transporter.tds_percentage.trim() !== '' &&
        transporter.tds_adjustment_remark.trim() !== ''
    );
}

/**
 * Debounced call to the server-authoritative TDS preview, shared by the live preview panel
 * and the Party confirmation dialog so both always show the same engine answer.
 */
export function useTransporterTdsPreview({
    url,
    enabled,
    pan,
    transporter,
}: {
    url: string;
    enabled: boolean;
    pan: string;
    transporter: TransporterAttrs;
}): TransporterTdsPreview {
    const [settled, setSettled] = useState<SettledPreview | null>(null);
    const { setData, post, cancel } = useHttp<
        TdsPreviewRequest,
        TdsPreviewResponse
    >({
        pan: '',
        pan_status: '',
        declaration: false,
        goods_vehicles_count: '',
        tds_override: false,
        tds_percentage: '',
        tds_adjustment_remark: '',
    });

    const ready =
        enabled &&
        transporter.pan_status !== '' &&
        transporter.declaration !== '';
    const useOverride = overrideComplete(transporter);
    const key = useMemo(
        () =>
            JSON.stringify([
                pan,
                transporter.pan_status,
                transporter.declaration,
                transporter.goods_vehicles_count,
                useOverride ? transporter.tds_percentage : '',
                useOverride ? transporter.tds_adjustment_remark : '',
            ]),
        [
            pan,
            transporter.pan_status,
            transporter.declaration,
            transporter.goods_vehicles_count,
            transporter.tds_percentage,
            transporter.tds_adjustment_remark,
            useOverride,
        ],
    );

    useEffect(() => {
        if (!ready) {
            return undefined;
        }

        const failed = (message: string) => {
            setSettled({
                key,
                rate: null,
                explanation: null,
                warnings: [],
                message,
            });
        };

        const timer = window.setTimeout(() => {
            setData({
                pan,
                pan_status: transporter.pan_status,
                declaration: transporter.declaration === '1',
                goods_vehicles_count: transporter.goods_vehicles_count,
                tds_override: useOverride,
                tds_percentage: useOverride ? transporter.tds_percentage : '',
                tds_adjustment_remark: useOverride
                    ? transporter.tds_adjustment_remark
                    : '',
            });
            void post(url, {
                onSuccess: (response) => {
                    const payload = unwrap(response);
                    setSettled({
                        key,
                        rate: resolveRate(payload),
                        explanation:
                            payload.explanation ?? payload.message ?? null,
                        warnings: payload.warnings ?? [],
                        message: null,
                    });
                },
                onError: (validationErrors) => {
                    const first = Object.values(validationErrors)[0];
                    failed(
                        typeof first === 'string'
                            ? first
                            : 'TDS preview validation failed. Check declaration fields.',
                    );
                },
                onHttpException: (response) => {
                    failed(
                        response.status === 404
                            ? 'TDS preview is not available yet. You can still save transporter details.'
                            : 'Unable to load TDS preview. Try again after updating declaration fields.',
                    );

                    return false;
                },
                onNetworkError: () => {
                    failed(
                        'Unable to reach TDS preview. Check your connection and try again.',
                    );

                    return false;
                },
            });
        }, 400);

        return () => {
            window.clearTimeout(timer);
            cancel();
        };
    }, [
        key,
        ready,
        url,
        pan,
        transporter.pan_status,
        transporter.declaration,
        transporter.goods_vehicles_count,
        transporter.tds_percentage,
        transporter.tds_adjustment_remark,
        useOverride,
        setData,
        post,
        cancel,
    ]);

    const current = ready && settled?.key === key ? settled : null;

    return {
        ready,
        loading: ready && current === null,
        applicableRate: current?.rate ?? null,
        explanation: current?.explanation ?? null,
        warnings: current?.warnings ?? [],
        message: current?.message ?? null,
    };
}
