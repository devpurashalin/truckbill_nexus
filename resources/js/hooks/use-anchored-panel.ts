import { useLayoutEffect, useState, type RefObject } from 'react';

export type AnchoredPanelPosition = {
    strategy: 'fixed' | 'absolute';
    top: number;
    left: number;
    width: number;
    maxHeight: number;
    placement: 'below' | 'above';
    /** The anchor is scrolled out of its visible area. */
    hidden: boolean;
};

type Rect = { top: number; right: number; bottom: number; left: number };

const ANCHOR_GAP = 4;
const VIEWPORT_MARGIN = 8;
const MIN_COMFORTABLE_HEIGHT = 160;
const LAYER_SELECTOR = '[role="dialog"], [role="alertdialog"]';

/**
 * The overlay layer an anchor belongs to. Modal dialogs and sheets trap focus and lock
 * outside scrolling, so a floating panel must render inside its own layer to stay usable.
 */
function resolveLayerContainer(anchor: HTMLElement): HTMLElement {
    return anchor.closest<HTMLElement>(LAYER_SELECTOR) ?? document.body;
}

/** True when a newly mounted DOM node introduces an overlay layer (dialog, sheet, alert). */
export function isOverlayLayerNode(node: Node): boolean {
    if (!(node instanceof HTMLElement)) {
        return false;
    }

    return (
        node.matches(LAYER_SELECTOR) ||
        node.querySelector(LAYER_SELECTOR) !== null
    );
}

function intersect(a: Rect, b: Rect): Rect {
    return {
        top: Math.max(a.top, b.top),
        right: Math.min(a.right, b.right),
        bottom: Math.min(a.bottom, b.bottom),
        left: Math.max(a.left, b.left),
    };
}

function clientRect(element: HTMLElement): Rect {
    const rect = element.getBoundingClientRect();
    const top = rect.top + element.clientTop;
    const left = rect.left + element.clientLeft;

    return {
        top,
        left,
        bottom: top + element.clientHeight,
        right: left + element.clientWidth,
    };
}

function clipsOverflow(element: HTMLElement): boolean {
    const style = window.getComputedStyle(element);

    return /(auto|scroll|hidden|clip)/.test(
        `${style.overflow} ${style.overflowX} ${style.overflowY}`,
    );
}

/** Visible region of the anchor after clipping by scrollable ancestors and the viewport. */
function anchorVisibleRegion(anchor: HTMLElement, viewport: Rect): Rect {
    let region = viewport;
    for (
        let element = anchor.parentElement;
        element !== null && element !== document.body;
        element = element.parentElement
    ) {
        if (clipsOverflow(element)) {
            region = intersect(region, clientRect(element));
        }
    }

    return region;
}

function naturalPanelHeight(
    panel: HTMLElement | null,
    scrollRegion: HTMLElement | null,
    fallback: number,
): number {
    if (panel === null) {
        return fallback;
    }
    if (scrollRegion === null) {
        return panel.scrollHeight;
    }

    return (
        panel.offsetHeight -
        scrollRegion.clientHeight +
        scrollRegion.scrollHeight
    );
}

function computePosition(
    anchor: HTMLElement,
    aboveBoundary: HTMLElement | null,
    container: HTMLElement,
    panel: HTMLElement | null,
    scrollRegion: HTMLElement | null,
    panelMaxHeight: number,
): AnchoredPanelPosition {
    const viewport: Rect = {
        top: VIEWPORT_MARGIN,
        left: VIEWPORT_MARGIN,
        bottom: window.innerHeight - VIEWPORT_MARGIN,
        right: document.documentElement.clientWidth - VIEWPORT_MARGIN,
    };
    const anchorRect = anchor.getBoundingClientRect();
    const visible = anchorVisibleRegion(anchor, viewport);
    const hidden =
        anchorRect.bottom <= visible.top ||
        anchorRect.top >= visible.bottom ||
        anchorRect.right <= visible.left ||
        anchorRect.left >= visible.right;

    const inLayer = container !== document.body;
    const bounds =
        inLayer && clipsOverflow(container)
            ? intersect(viewport, clientRect(container))
            : viewport;

    const desiredHeight = Math.min(
        panelMaxHeight,
        naturalPanelHeight(panel, scrollRegion, panelMaxHeight),
    );
    const aboveEdge = aboveBoundary
        ? Math.min(anchorRect.top, aboveBoundary.getBoundingClientRect().top)
        : anchorRect.top;
    const spaceBelow = bounds.bottom - anchorRect.bottom - ANCHOR_GAP;
    const spaceAbove = aboveEdge - bounds.top - ANCHOR_GAP;
    const placement: 'below' | 'above' =
        spaceBelow >= Math.min(desiredHeight, MIN_COMFORTABLE_HEIGHT) ||
        spaceBelow >= spaceAbove
            ? 'below'
            : 'above';
    const maxHeight = Math.max(
        0,
        Math.min(
            panelMaxHeight,
            placement === 'below' ? spaceBelow : spaceAbove,
        ),
    );
    const height = Math.min(desiredHeight, maxHeight);
    const width = Math.min(anchorRect.width, bounds.right - bounds.left);

    const viewportTop =
        placement === 'below'
            ? anchorRect.bottom + ANCHOR_GAP
            : aboveEdge - ANCHOR_GAP - height;
    const viewportLeft = Math.min(
        Math.max(anchorRect.left, bounds.left),
        bounds.right - width,
    );

    if (!inLayer) {
        return {
            strategy: 'fixed',
            top: viewportTop,
            left: viewportLeft,
            width,
            maxHeight,
            placement,
            hidden,
        };
    }

    // Dialogs are transformed, so they (not the viewport) are the containing block.
    const origin = container.getBoundingClientRect();

    return {
        strategy: 'absolute',
        top:
            viewportTop -
            origin.top -
            container.clientTop +
            container.scrollTop,
        left:
            viewportLeft -
            origin.left -
            container.clientLeft +
            container.scrollLeft,
        width,
        maxHeight,
        placement,
        hidden,
    };
}

function samePosition(
    a: AnchoredPanelPosition | null,
    b: AnchoredPanelPosition,
): boolean {
    return (
        a !== null &&
        a.strategy === b.strategy &&
        a.placement === b.placement &&
        a.hidden === b.hidden &&
        Math.abs(a.top - b.top) < 0.5 &&
        Math.abs(a.left - b.left) < 0.5 &&
        Math.abs(a.width - b.width) < 0.5 &&
        Math.abs(a.maxHeight - b.maxHeight) < 0.5
    );
}

/**
 * Keeps a floating panel anchored to its trigger: below it when it fits, above otherwise,
 * clamped to the viewport (and to its overlay layer), and re-measured on scroll, resize,
 * layout changes and content changes.
 */
export function useAnchoredPanel({
    open,
    anchorRef,
    aboveBoundaryRef,
    panelRef,
    scrollRegionRef,
    maxHeight,
}: {
    open: boolean;
    anchorRef: RefObject<HTMLElement | null>;
    /** An upward panel also stays clear of this element (e.g. the field label and its + Add action). */
    aboveBoundaryRef?: RefObject<HTMLElement | null>;
    panelRef: RefObject<HTMLElement | null>;
    scrollRegionRef?: RefObject<HTMLElement | null>;
    maxHeight: number;
}): { container: HTMLElement | null; position: AnchoredPanelPosition | null } {
    const [container, setContainer] = useState<HTMLElement | null>(null);
    const [position, setPosition] = useState<AnchoredPanelPosition | null>(
        null,
    );

    useLayoutEffect(() => {
        const anchor = anchorRef.current;
        setPosition(null);
        setContainer(open && anchor ? resolveLayerContainer(anchor) : null);
    }, [open, anchorRef]);

    useLayoutEffect(() => {
        const anchor = anchorRef.current;
        if (!open || anchor === null || container === null) {
            return;
        }

        const update = () => {
            const next = computePosition(
                anchor,
                aboveBoundaryRef?.current ?? null,
                container,
                panelRef.current,
                scrollRegionRef?.current ?? null,
                maxHeight,
            );
            setPosition((current) =>
                samePosition(current, next) ? current : next,
            );
        };
        update();

        // Per-frame geometry check: scrolling, window resizes, responsive re-layouts and animations
        // can all move the anchor without emitting an event the panel could listen to.
        let lastSnapshot = '';
        let frame = window.requestAnimationFrame(function track() {
            const anchorRect = anchor.getBoundingClientRect();
            const panel = panelRef.current;
            const snapshot = [
                anchorRect.top,
                anchorRect.left,
                anchorRect.width,
                anchorRect.height,
                window.innerWidth,
                window.innerHeight,
                container.scrollTop,
                container.scrollLeft,
                panel?.offsetHeight ?? 0,
                scrollRegionRef?.current?.scrollHeight ?? 0,
            ].join('|');
            if (snapshot !== lastSnapshot) {
                lastSnapshot = snapshot;
                update();
            }
            frame = window.requestAnimationFrame(track);
        });

        return () => window.cancelAnimationFrame(frame);
    }, [
        open,
        container,
        anchorRef,
        aboveBoundaryRef,
        panelRef,
        scrollRegionRef,
        maxHeight,
    ]);

    return { container, position };
}
