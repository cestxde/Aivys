import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from "react";

/** Desktop: ignore the first pixels so a tiny wheel tick does not half-collapse. */
const COLLAPSE_START = 20;
/** Phone: collapse from the first scroll pixel. */
const COLLAPSE_START_PHONE = 0;
/** Desktop: collapse finishes quickly after the dead zone (one deliberate scroll). */
const COLLAPSE_RANGE = 44;
/**
 * Phone: finger scrolls cover distance fast — stretch the range so the cover
 * and title track the finger instead of slamming shut in one flick.
 */
const COLLAPSE_RANGE_PHONE = 220;
/** Show the scroll-to-top button after this offset. */
const SCROLL_TOP_THRESHOLD = 240;
/** Phone: wait this long after release / last scroll before snapping. */
const SETTLE_IDLE_MS = 100;
/** Phone: duration of the open/closed snap after settle. */
const SNAP_MS = 200;
/** Treat progress outside this band as already settled. */
const SNAP_EPS = 0.02;
/** Scroll delta that counts as a clear direction for snap bias. */
const DIR_EPS = 2;
/** Discrete React `is-compact` flips near the end so mid-scroll avoids class thrash. */
const COMPACT_AT = 0.92;

/** Ease-in-out cubic: linger near 0/1, spend less time mid-collapse. */
const easeInOutCubic = (t: number) =>
	t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

/** Phone: respond immediately, soft-land into compact / snap. */
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

export type HeaderCollapseOptions = {
	/** Use the longer / softer phone collapse curve + snap-on-settle. */
	phone?: boolean;
	/**
	 * Writes `--header-collapse` straight to this node each frame (no React
	 * re-render). Required for smooth phone scrolling in WebView.
	 */
	chromeRef?: RefObject<HTMLElement | null>;
};

/**
 * Maps the track list's scrollTop to a header collapse progress (0…1).
 * Progress is applied as `--header-collapse` on `chromeRef` via the DOM so
 * scroll frames skip React. React only sees discrete `compact` / FAB flags.
 *
 * On phone, releasing mid-collapse snaps open or closed after a real finger lift.
 */
export const useHeaderCollapse = (
	listRef: RefObject<HTMLElement | null>,
	resetKey: string,
	enabled = true,
	{ phone = false, chromeRef }: HeaderCollapseOptions = {},
) => {
	const [compact, setCompact] = useState(false);
	const [showScrollTop, setShowScrollTop] = useState(false);
	const raf = useRef(0);
	const snapRaf = useRef(0);
	const settleTimer = useRef(0);
	const snapping = useRef(false);
	const fingerDown = useRef(false);
	const progressRef = useRef(0);
	const lastTop = useRef(0);
	const lastDelta = useRef(0);
	const start = phone ? COLLAPSE_START_PHONE : COLLAPSE_START;
	const range = phone ? COLLAPSE_RANGE_PHONE : COLLAPSE_RANGE;
	const ease = phone ? easeOutCubic : easeInOutCubic;

	const progressFromTop = useCallback(
		(top: number) => {
			if (!enabled) return 0;
			const linear = Math.min(1, Math.max(0, (top - start) / range));
			return ease(linear);
		},
		[enabled, start, range, ease],
	);

	/** Imperative CSS var + rare React compact flip — safe to call every frame. */
	const applyProgress = useCallback(
		(next: number) => {
			progressRef.current = next;
			const node = chromeRef?.current;
			if (node) node.style.setProperty("--header-collapse", String(next));
			const nextCompact = enabled && next > COMPACT_AT;
			setCompact((prev) => (prev === nextCompact ? prev : nextCompact));
		},
		[chromeRef, enabled],
	);

	const syncFab = (top: number) => {
		const show = top > SCROLL_TOP_THRESHOLD;
		setShowScrollTop((prev) => (prev === show ? prev : show));
	};

	const cancelSnap = useCallback(() => {
		snapping.current = false;
		cancelAnimationFrame(snapRaf.current);
		snapRaf.current = 0;
	}, []);

	const syncFromScroll = useCallback(() => {
		const el = listRef.current;
		if (!el || snapping.current) return;
		const top = el.scrollTop;
		lastDelta.current = top - lastTop.current;
		lastTop.current = top;
		applyProgress(progressFromTop(top));
		syncFab(top);
	}, [listRef, progressFromTop, applyProgress]);

	const snapTo = useCallback(
		(target: 0 | 1) => {
			const el = listRef.current;
			if (!el) return;
			cancelSnap();
			const fromProgress = progressRef.current;
			const fromTop = el.scrollTop;
			const toTop = target === 1 ? start + range : start;
			if (Math.abs(fromProgress - target) < SNAP_EPS && Math.abs(fromTop - toTop) < 1) {
				applyProgress(target);
				el.scrollTop = toTop;
				lastTop.current = toTop;
				lastDelta.current = 0;
				syncFab(toTop);
				return;
			}
			snapping.current = true;
			const t0 = performance.now();
			const step = (now: number) => {
				const t = Math.min(1, (now - t0) / SNAP_MS);
				const e = easeOutCubic(t);
				const prog = fromProgress + (target - fromProgress) * e;
				const top = fromTop + (toTop - fromTop) * e;
				applyProgress(prog);
				el.scrollTop = top;
				lastTop.current = top;
				if (t < 1) {
					snapRaf.current = requestAnimationFrame(step);
					return;
				}
				snapping.current = false;
				applyProgress(target);
				el.scrollTop = toTop;
				lastTop.current = toTop;
				lastDelta.current = 0;
				syncFab(toTop);
			};
			snapRaf.current = requestAnimationFrame(step);
		},
		[listRef, cancelSnap, start, range, applyProgress],
	);

	const settle = useCallback(() => {
		if (!phone || !enabled || snapping.current || fingerDown.current) return;
		const p = progressRef.current;
		if (p <= SNAP_EPS || p >= 1 - SNAP_EPS) return;
		let target: 0 | 1;
		if (lastDelta.current > DIR_EPS) target = 1;
		else if (lastDelta.current < -DIR_EPS) target = 0;
		else target = p >= 0.5 ? 1 : 0;
		snapTo(target);
	}, [phone, enabled, snapTo]);

	const scheduleSettle = useCallback(() => {
		if (!phone || fingerDown.current) return;
		window.clearTimeout(settleTimer.current);
		settleTimer.current = window.setTimeout(settle, SETTLE_IDLE_MS);
	}, [phone, settle]);

	useLayoutEffect(() => {
		cancelSnap();
		window.clearTimeout(settleTimer.current);
		fingerDown.current = false;
		const el = listRef.current;
		if (el) {
			lastTop.current = el.scrollTop;
			lastDelta.current = 0;
		}
		syncFromScroll();
	}, [resetKey, cancelSnap, syncFromScroll, listRef]);

	useLayoutEffect(() => {
		const el = listRef.current;
		if (!el) return;

		const onScroll = () => {
			if (snapping.current) {
				if (!fingerDown.current) return;
				cancelSnap();
			}
			cancelAnimationFrame(raf.current);
			raf.current = requestAnimationFrame(() => {
				syncFromScroll();
				if (!fingerDown.current) scheduleSettle();
			});
		};

		const onScrollEnd = () => {
			if (snapping.current || fingerDown.current) return;
			window.clearTimeout(settleTimer.current);
			settle();
		};

		const onTouchStart = () => {
			fingerDown.current = true;
			window.clearTimeout(settleTimer.current);
		};
		const onTouchEnd = (e: TouchEvent) => {
			if (e.touches.length > 0) return;
			fingerDown.current = false;
			scheduleSettle();
		};
		const onTouchCancel = () => {
			window.clearTimeout(settleTimer.current);
		};

		const onPointerDown = (e: PointerEvent) => {
			if (e.pointerType === "touch") return;
			fingerDown.current = true;
			window.clearTimeout(settleTimer.current);
		};
		const onPointerUp = (e: PointerEvent) => {
			if (e.pointerType === "touch") return;
			fingerDown.current = false;
			scheduleSettle();
		};

		el.addEventListener("scroll", onScroll, { passive: true });
		el.addEventListener("scrollend", onScrollEnd);
		document.addEventListener("touchstart", onTouchStart, { capture: true, passive: true });
		document.addEventListener("touchend", onTouchEnd, { capture: true, passive: true });
		document.addEventListener("touchcancel", onTouchCancel, { capture: true, passive: true });
		el.addEventListener("pointerdown", onPointerDown, { passive: true });
		el.addEventListener("pointerup", onPointerUp, { passive: true });
		syncFromScroll();

		return () => {
			el.removeEventListener("scroll", onScroll);
			el.removeEventListener("scrollend", onScrollEnd);
			document.removeEventListener("touchstart", onTouchStart, true);
			document.removeEventListener("touchend", onTouchEnd, true);
			document.removeEventListener("touchcancel", onTouchCancel, true);
			el.removeEventListener("pointerdown", onPointerDown);
			el.removeEventListener("pointerup", onPointerUp);
			cancelAnimationFrame(raf.current);
			cancelSnap();
			window.clearTimeout(settleTimer.current);
		};
	}, [listRef, syncFromScroll, scheduleSettle, settle, cancelSnap]);

	return { compact, showScrollTop };
};
