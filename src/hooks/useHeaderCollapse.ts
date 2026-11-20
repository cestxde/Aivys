import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from "react";

/** Ignore the first pixels so a tiny wheel tick does not enter a half-collapsed state. */
const COLLAPSE_START = 20;
/** Collapse finishes quickly after the dead zone (one deliberate scroll). */
const COLLAPSE_RANGE = 44;
/** Show the scroll-to-top button after this offset. */
const SCROLL_TOP_THRESHOLD = 240;

/** Ease-in-out cubic: linger near 0/1, spend less time mid-collapse. */
const easeInOut = (t: number) =>
	t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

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
) => {
	const [progress, setProgress] = useState(0);
	const [showScrollTop, setShowScrollTop] = useState(false);
	const raf = useRef(0);

	const sync = useCallback(() => {
		const el = listRef.current;
		if (!el) return;
		const top = el.scrollTop;
		const linear = Math.min(1, Math.max(0, (top - COLLAPSE_START) / COLLAPSE_RANGE));
		const next = enabled ? easeInOut(linear) : 0;
		setProgress((prev) => (prev === next ? prev : next));
		const show = top > SCROLL_TOP_THRESHOLD;
		setShowScrollTop((prev) => (prev === show ? prev : show));
	}, [listRef, enabled]);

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
