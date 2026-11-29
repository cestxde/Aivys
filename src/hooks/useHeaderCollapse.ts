import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from "react";

/** Ignore the first pixels so a tiny wheel tick does not enter a half-collapsed state. */
const COLLAPSE_START = 20;
/** Desktop: collapse finishes quickly after the dead zone (one deliberate scroll). */
const COLLAPSE_RANGE = 44;
/**
 * Phone: finger scrolls cover distance fast — stretch the range so the cover
 * and title ease down instead of snapping shut in one flick.
 */
const COLLAPSE_RANGE_PHONE = 140;
/** Show the scroll-to-top button after this offset. */
const SCROLL_TOP_THRESHOLD = 240;

/** Ease-in-out cubic: linger near 0/1, spend less time mid-collapse. */
const easeInOutCubic = (t: number) =>
	t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

/** Gentler ease-in-out: more time in the mid-collapse on a longer scroll. */
const easeInOutQuad = (t: number) =>
	t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

export type HeaderCollapseOptions = {
	/** Use the longer / softer phone collapse curve. */
	phone?: boolean;
};

/**
 * Maps the track list's scrollTop to a header collapse progress (0…1) and a
 * flag for the scroll-to-top FAB. Updates on rAF; re-syncs when `resetKey`
 * changes (view / filter restore). When `enabled` is false, progress stays 0
 * (e.g. the main Library page) but the FAB still follows scroll.
 */
export const useHeaderCollapse = (
	listRef: RefObject<HTMLElement | null>,
	resetKey: string,
	enabled = true,
	{ phone = false }: HeaderCollapseOptions = {},
) => {
	const [progress, setProgress] = useState(0);
	const [showScrollTop, setShowScrollTop] = useState(false);
	const raf = useRef(0);
	const range = phone ? COLLAPSE_RANGE_PHONE : COLLAPSE_RANGE;
	const ease = phone ? easeInOutQuad : easeInOutCubic;

	const sync = useCallback(() => {
		const el = listRef.current;
		if (!el) return;
		const top = el.scrollTop;
		const linear = Math.min(1, Math.max(0, (top - COLLAPSE_START) / range));
		const next = enabled ? ease(linear) : 0;
		setProgress((prev) => (prev === next ? prev : next));
		const show = top > SCROLL_TOP_THRESHOLD;
		setShowScrollTop((prev) => (prev === show ? prev : show));
	}, [listRef, enabled, range, ease]);

	useLayoutEffect(() => {
		sync();
	}, [resetKey, sync]);

	useLayoutEffect(() => {
		const el = listRef.current;
		if (!el) return;
		const onScroll = () => {
			cancelAnimationFrame(raf.current);
			raf.current = requestAnimationFrame(sync);
		};
		el.addEventListener("scroll", onScroll, { passive: true });
		sync();
		return () => {
			el.removeEventListener("scroll", onScroll);
			cancelAnimationFrame(raf.current);
		};
	}, [listRef, sync]);

	return { progress, showScrollTop };
};
