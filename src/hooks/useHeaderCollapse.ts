import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from "react";

/**
 * Desktop: past this offset one wheel notch is enough — collapse target is
 * binary, but `--header-collapse` tweens so the chrome does not pop.
 */
const COLLAPSE_START_DESKTOP = 1;
/** Phone: collapse from the first scroll pixel. */
const COLLAPSE_START_PHONE = 0;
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
const SNAP_MS = 180;
/** Desktop: short tween when the binary open/closed target flips. */
const DESKTOP_ANIM_MS = 150;
/** Treat progress outside this band as already settled. */
const SNAP_EPS = 0.02;
/** Skip DOM writes when progress moves less than this (cuts style recalc). */
const PROGRESS_EPS = 0.004;
/** Scroll delta that counts as a clear direction for snap bias. */
const DIR_EPS = 2;
/** Discrete React `is-compact` flips near the end of the scrub / tween. */
const COMPACT_AT = 0.92;
/**
 * Extra pixels of post-collapse overflow required so clamp/scroll-end does not
 * bounce the header open again on float rounding / subpixel layout.
 */
const STICKY_SLACK_PX = 2;

/** Soft-land into compact / expand. */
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
 * Desktop: binary target (one scroll past the top → compact); progress tweens.
 * Phone: scrubbed range; releasing mid-collapse snaps open or closed after lift.
 *
 * Collapse is capped by how much scroll room remains **after** the chrome is
 * fully compact. Otherwise shrinking the header grows the list viewport, the
 * browser clamps scrollTop, and the header springs back open.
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
	const measureRaf = useRef(0);
	const settleTimer = useRef(0);
	const snapping = useRef(false);
	const animTarget = useRef<0 | 1 | null>(null);
	const fingerDown = useRef(false);
	const progressRef = useRef(0);
	const lastTop = useRef(0);
	const lastDelta = useRef(0);
	const fabRef = useRef(false);
	/** Cached chrome+gap height freed by going 0 → 1. */
	const gainRef = useRef(0);
	/** Max allowed `--header-collapse` given current content / viewport. */
	const maxProgressRef = useRef(1);
	const lastScrollHeight = useRef(0);
	/** Skip ResizeObserver callbacks caused by our own measure / collapse. */
	const ignoreResize = useRef(false);
	const start = phone ? COLLAPSE_START_PHONE : COLLAPSE_START_DESKTOP;
	const range = COLLAPSE_RANGE_PHONE;
	/** ScrollTop needed for a sticky full collapse. */
	const stickyTop = phone ? start + range : start + 1;

	const progressFromTop = useCallback(
		(top: number) => {
			if (!enabled) return 0;
			const cap = maxProgressRef.current;
			if (cap <= SNAP_EPS) return 0;
			// Desktop: one scroll past the top → compact target (animated separately).
			if (!phone) return top > start ? cap : 0;
			// Linear scrub — easeOut on the scroll mapping made early frames jump
			// harder (more layout work per pixel) on weak WebViews.
			return Math.min(cap, Math.max(0, (top - start) / range));
		},
		[enabled, phone, start, range],
	);

	/** Imperative CSS var + rare React compact flip — safe to call every frame. */
	const applyProgress = useCallback(
		(next: number, force = false) => {
			const cap = enabled ? maxProgressRef.current : 0;
			const clamped = Math.min(cap, next <= 0 ? 0 : next >= 1 ? 1 : next);
			if (!force && Math.abs(clamped - progressRef.current) < PROGRESS_EPS) return;
			progressRef.current = clamped;
			const node = chromeRef?.current;
			if (node) node.style.setProperty("--header-collapse", String(clamped));
			const nextCompact = enabled && clamped > COMPACT_AT;
			setCompact((prev) => (prev === nextCompact ? prev : nextCompact));
		},
		[chromeRef, enabled],
	);

	const syncFab = (top: number) => {
		const show = top > SCROLL_TOP_THRESHOLD;
		if (show === fabRef.current) return;
		fabRef.current = show;
		setShowScrollTop(show);
	};

	const cancelSnap = useCallback(() => {
		snapping.current = false;
		animTarget.current = null;
		cancelAnimationFrame(snapRaf.current);
		snapRaf.current = 0;
	}, []);

	/**
	 * Chrome+gap pixels freed by going expanded → compact. Samples compact
	 * from the current expanded layout only (avoids flashing open while
	 * already collapsed). Call when idle and expanded.
	 */
	const measureGainFromExpanded = useCallback(() => {
		const chrome = chromeRef?.current;
		if (!chrome) return 0;
		const parent = chrome.parentElement;
		const prevVar = chrome.style.getPropertyValue("--header-collapse");
		ignoreResize.current = true;

		const h0 = chrome.getBoundingClientRect().height;
		const gap0 = parent ? parseFloat(getComputedStyle(parent).rowGap || getComputedStyle(parent).gap) || 0 : 0;

		chrome.style.setProperty("--header-collapse", "1");
		chrome.classList.add("is-compact");
		const h1 = chrome.getBoundingClientRect().height;
		const gap1 = parent ? parseFloat(getComputedStyle(parent).rowGap || getComputedStyle(parent).gap) || 0 : 0;

		if (prevVar) chrome.style.setProperty("--header-collapse", prevVar);
		else chrome.style.removeProperty("--header-collapse");
		chrome.classList.remove("is-compact");
		requestAnimationFrame(() => {
			ignoreResize.current = false;
		});

		return Math.max(0, h0 + gap0 - (h1 + gap1));
	}, [chromeRef]);

	/**
	 * Cap collapse so a fully-compact chrome still leaves enough list overflow
	 * for the scroll position that holds the header shut.
	 */
	const remeasure = useCallback(() => {
		const list = listRef.current;
		if (!list || !enabled) {
			gainRef.current = 0;
			maxProgressRef.current = 0;
			if (progressRef.current > 0) applyProgress(0, true);
			return;
		}

		const progress = progressRef.current;
		const idle = !snapping.current && !fingerDown.current;
		lastScrollHeight.current = list.scrollHeight;
		const overflowNow = Math.max(0, list.scrollHeight - list.clientHeight);

		let overflowAtFull: number;
		if (progress >= 1 - SNAP_EPS) {
			// Already compact — overflow is the ground truth; don't flash open.
			overflowAtFull = overflowNow;
		} else {
			if (idle && progress <= SNAP_EPS) {
				gainRef.current = measureGainFromExpanded();
			}
			overflowAtFull = overflowNow - gainRef.current * (1 - progress);
		}
		const room = overflowAtFull - STICKY_SLACK_PX;

		let maxProgress: number;
		if (room <= 0 || stickyTop <= 0) {
			maxProgress = 0;
		} else if (!phone) {
			// Desktop is binary: only collapse when the compact state can stick.
			maxProgress = room >= stickyTop ? 1 : 0;
		} else {
			maxProgress = Math.min(1, room / stickyTop);
		}

		const prevMax = maxProgressRef.current;
		maxProgressRef.current = maxProgress;
		if (progressRef.current > maxProgress + PROGRESS_EPS) {
			applyProgress(maxProgress, true);
		} else if (prevMax <= SNAP_EPS && maxProgress > SNAP_EPS) {
			// Newly enough room (zoom out / more tracks) — pick up current scroll.
			applyProgress(progressFromTop(list.scrollTop), true);
		}
	}, [listRef, enabled, measureGainFromExpanded, stickyTop, phone, applyProgress, progressFromTop]);

	const scheduleRemeasure = useCallback(() => {
		cancelAnimationFrame(measureRaf.current);
		measureRaf.current = requestAnimationFrame(() => {
			remeasure();
		});
	}, [remeasure]);

	/** Tween `--header-collapse` only (desktop open/close; phone settle uses snapTo). */
	const animateProgressTo = useCallback(
		(target: 0 | 1) => {
			const capped = (Math.min(target, maxProgressRef.current) >= 1 - SNAP_EPS ? 1 : 0) as 0 | 1;
			if (Math.abs(progressRef.current - capped) < SNAP_EPS) {
				applyProgress(capped, true);
				snapping.current = false;
				animTarget.current = capped;
				return;
			}
			if (snapping.current && animTarget.current === capped) return;
			cancelSnap();
			animTarget.current = capped;
			snapping.current = true;
			const from = progressRef.current;
			const duration = phone ? SNAP_MS : DESKTOP_ANIM_MS;
			const t0 = performance.now();
			const step = (now: number) => {
				const t = Math.min(1, (now - t0) / duration);
				const e = easeOutCubic(t);
				applyProgress(from + (capped - from) * e);
				if (t < 1) {
					snapRaf.current = requestAnimationFrame(step);
					return;
				}
				snapping.current = false;
				animTarget.current = capped;
				applyProgress(capped, true);
			};
			snapRaf.current = requestAnimationFrame(step);
		},
		[cancelSnap, applyProgress, phone],
	);

	const syncFromScroll = useCallback(() => {
		const el = listRef.current;
		if (!el) return;
		// Phone settle owns scrollTop while snapping; desktop may redirect the tween.
		if (phone && snapping.current) return;
		if (el.scrollHeight !== lastScrollHeight.current) scheduleRemeasure();
		const top = el.scrollTop;
		lastDelta.current = top - lastTop.current;
		lastTop.current = top;
		const target = progressFromTop(top);
		if (!phone) {
			animateProgressTo(target >= 1 - SNAP_EPS ? 1 : 0);
			syncFab(top);
			return;
		}
		applyProgress(target);
		syncFab(top);
	}, [listRef, phone, progressFromTop, animateProgressTo, applyProgress, scheduleRemeasure]);

	const snapTo = useCallback(
		(target: 0 | 1) => {
			const el = listRef.current;
			if (!el) return;
			cancelSnap();
			const maxP = maxProgressRef.current;
			// Collapse only as far as overflow allows (may be < 1 on phone).
			const toProgress = target === 1 ? maxP : 0;
			const fromProgress = progressRef.current;
			const fromTop = el.scrollTop;
			const toTop = start + range * toProgress;
			const animFlag = (toProgress >= 1 - SNAP_EPS ? 1 : 0) as 0 | 1;
			if (Math.abs(fromProgress - toProgress) < SNAP_EPS && Math.abs(fromTop - toTop) < 1) {
				applyProgress(toProgress, true);
				el.scrollTop = toTop;
				lastTop.current = toTop;
				lastDelta.current = 0;
				syncFab(toTop);
				return;
			}
			animTarget.current = animFlag;
			snapping.current = true;
			const t0 = performance.now();
			const step = (now: number) => {
				const t = Math.min(1, (now - t0) / SNAP_MS);
				const e = easeOutCubic(t);
				applyProgress(fromProgress + (toProgress - fromProgress) * e);
				// Drive scroll without reading layout; TrackList defers height work
				// while scrolling so this should not re-render the virtual window.
				el.scrollTop = fromTop + (toTop - fromTop) * e;
				lastTop.current = el.scrollTop;
				if (t < 1) {
					snapRaf.current = requestAnimationFrame(step);
					return;
				}
				snapping.current = false;
				animTarget.current = animFlag;
				applyProgress(toProgress, true);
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
		const maxP = maxProgressRef.current;
		if (maxP <= SNAP_EPS) {
			if (progressRef.current > SNAP_EPS) snapTo(0);
			return;
		}
		const p = progressRef.current;
		if (p <= SNAP_EPS || p >= maxP - SNAP_EPS) return;
		let target: 0 | 1;
		if (lastDelta.current > DIR_EPS) target = 1;
		else if (lastDelta.current < -DIR_EPS) target = 0;
		else target = p >= maxP * 0.5 ? 1 : 0;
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
		remeasure();
		syncFromScroll();
	}, [resetKey, cancelSnap, remeasure, syncFromScroll, listRef]);

	useLayoutEffect(() => {
		const el = listRef.current;
		if (!el) return;

		const onScroll = () => {
			if (phone && snapping.current) {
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

		const onViewportChange = () => scheduleRemeasure();

		el.addEventListener("scroll", onScroll, { passive: true });
		el.addEventListener("scrollend", onScrollEnd);
		document.addEventListener("touchstart", onTouchStart, { capture: true, passive: true });
		document.addEventListener("touchend", onTouchEnd, { capture: true, passive: true });
		document.addEventListener("touchcancel", onTouchCancel, { capture: true, passive: true });
		el.addEventListener("pointerdown", onPointerDown, { passive: true });
		el.addEventListener("pointerup", onPointerUp, { passive: true });
		window.addEventListener("resize", onViewportChange);
		window.visualViewport?.addEventListener("resize", onViewportChange);
		window.visualViewport?.addEventListener("scroll", onViewportChange);

		// Observe the list only. Collapse itself resizes the list viewport —
		// ignore those callbacks while scrubbing / snapping / measuring.
		const resizeObs = new ResizeObserver(() => {
			if (ignoreResize.current || snapping.current || fingerDown.current) return;
			scheduleRemeasure();
		});
		resizeObs.observe(el);

		remeasure();
		syncFromScroll();

		return () => {
			el.removeEventListener("scroll", onScroll);
			el.removeEventListener("scrollend", onScrollEnd);
			document.removeEventListener("touchstart", onTouchStart, true);
			document.removeEventListener("touchend", onTouchEnd, true);
			document.removeEventListener("touchcancel", onTouchCancel, true);
			el.removeEventListener("pointerdown", onPointerDown);
			el.removeEventListener("pointerup", onPointerUp);
			window.removeEventListener("resize", onViewportChange);
			window.visualViewport?.removeEventListener("resize", onViewportChange);
			window.visualViewport?.removeEventListener("scroll", onViewportChange);
			resizeObs.disconnect();
			cancelAnimationFrame(raf.current);
			cancelAnimationFrame(measureRaf.current);
			cancelSnap();
			window.clearTimeout(settleTimer.current);
		};
	}, [
		listRef,
		phone,
		syncFromScroll,
		scheduleSettle,
		settle,
		cancelSnap,
		remeasure,
		scheduleRemeasure,
	]);

	return { compact, showScrollTop };
};
