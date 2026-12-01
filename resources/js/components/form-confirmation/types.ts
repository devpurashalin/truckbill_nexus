/** Semantic emphasis for a reviewed value: warning (amber), danger (red), success (green), info (blue). */
export type ReviewTone = 'warning' | 'danger' | 'success' | 'info';

export type FieldReview = {
    label: string;
    value: string;
    tone?: ReviewTone;
    /** Bold the value (e.g. the applicable TDS percentage). */
    bold?: boolean;
};

export type FieldReviewSection = {
    title: string;
    fields: FieldReview[];
};

export type ChangeReview = {
    label: string;
    previous: string;
    next: string;
    changeType: 'modified' | 'added' | 'removed';
    previousTone?: ReviewTone;
    nextTone?: ReviewTone;
    bold?: boolean;
    /** Optional section heading; grouped changes render under their section. */
    group?: string;
};

export type FormConfirmationReason = {
    label?: string;
    placeholder?: string;
    /** Server-side error for the reason (e.g. a rejected remark). */
    error?: string | null;
};
