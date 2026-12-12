import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";

const COMMIT_FRACTION = 0.18;
const FLICK_SPEED = 0.55;
/** Soft sheet settle — long enough to read, not a snap. */
export const PLAYER_SHEET_MS = 340;
export const PLAYER_SHEET_EASE = "cubic-bezier(0.32, 0.72, 0, 1)";
const AXIS_LOCK_PX = 10;

/**
 * Phones: pull the mini player up to open the full screen, or pull the full
 * player down to collapse it.
 *
 * `visual: "element"` moves this node (collapse). `visual: "external"` leaves
 * the node put and reports pull distance so a sheet can slide up over it.
 */
export function useVerticalPlayerDrag({
	commitAxis,
	onCommit,
	ignore = "button, a, input, textarea, .seek-container, .context-menu",
	enabled = true,
	visual = "element",
	onOffsetChange,
}: {
	/** `up` = expand (mini → full), `down` = collapse (full → mini). */
	commitAxis: "up" | "down";
	onCommit: () => void;
	/** Starts on these (or inside them) are left to the control. */
	ignore?: string;
	enabled?: boolean;
	/**
	 * `element` — transform this node.
	 * `external` — do not move this node; `onOffsetChange` drives a sheet.
	 */
	visual?: "element" | "external";
	/** Pull distance in the commit direction (px). `animated` during settle. */
	onOffsetChange?: (offset: number, animated: boolean) => void;
}) {
	const [offset, setOffset] = useState(0);
	const [animated, setAnimated] = useState(false);
	const start = useRef<{ x: number; y: number; id: number; vertical: boolean | null } | null>(null);
	const last = useRef({ y: 0, time: 0, speed: 0 });
	/** Swallow the click that follows a real vertical drag — not later taps. */
	const suppressClick = useRef(false);
	const settling = useRef(false);
	const size = useRef(typeof window !== "undefined" ? window.innerHeight : 1);
	const onCommitRef = useRef(onCommit);
	onCommitRef.current = onCommit;
	const onOffsetChangeRef = useRef(onOffsetChange);
	onOffsetChangeRef.current = onOffsetChange;
	const mounted = useRef(true);
	const settleTimer = useRef<number | null>(null);
	const suppressClearTimer = useRef<number | null>(null);
	/** After expand commit, ignore the idle zero so the parent can finish the sheet. */
	const suppressOffsetReport = useRef(false);
	const pullRef = useRef(0);
	const animatedRef = useRef(false);
	const raf = useRef<number | null>(null);
	const ignoreRef = useRef(ignore);
	ignoreRef.current = ignore;

	useEffect(() => {
		mounted.current = true;
		return () => {
			mounted.current = false;
			if (settleTimer.current != null) window.clearTimeout(settleTimer.current);
			if (suppressClearTimer.current != null) window.clearTimeout(suppressClearTimer.current);
			if (raf.current != null) cancelAnimationFrame(raf.current);
		};
	}, []);

	const report = (next: number, isAnimated: boolean) => {
		if (suppressOffsetReport.current) return;
		onOffsetChangeRef.current?.(next, isAnimated);
	};

	const flushPull = () => {
		raf.current = null;
		if (!mounted.current) return;
		setOffset(pullRef.current);
		setAnimated(animatedRef.current);
		report(pullRef.current, animatedRef.current);
	};

	/** Live drag: at most one React update per frame. Settles flush immediately. */
	const setPull = (next: number, isAnimated: boolean, immediate = false) => {
		pullRef.current = next;
		animatedRef.current = isAnimated;
		if (immediate || isAnimated) {
			if (raf.current != null) {
				cancelAnimationFrame(raf.current);
				raf.current = null;
			}
			flushPull();
			return;
		}
		if (raf.current != null) return;
		raf.current = requestAnimationFrame(flushPull);
	};

	const resetIdle = () => {
		settling.current = false;
		if (!mounted.current) return;
		pullRef.current = 0;
		animatedRef.current = false;
		setAnimated(false);
		setOffset(0);
		report(0, false);
	};

	const armClickSuppress = () => {
		suppressClick.current = true;
		if (suppressClearTimer.current != null) window.clearTimeout(suppressClearTimer.current);
		// Touch often skips the click after a drag; do not leave the flag sticky.
		suppressClearTimer.current = window.setTimeout(() => {
			suppressClearTimer.current = null;
			suppressClick.current = false;
		}, 80);
	};

	const settleTo = (to: number, then?: () => void) => {
		settling.current = true;
		setPull(to, true, true);
		if (settleTimer.current != null) window.clearTimeout(settleTimer.current);
		settleTimer.current = window.setTimeout(() => {
			settleTimer.current = null;
			then?.();
			if (!mounted.current) return;
			resetIdle();
		}, PLAYER_SHEET_MS);
	};

	const onPointerDown = (e: PointerEvent<HTMLElement>) => {
		if (!enabled || e.button !== 0 || settling.current) return;
		if ((e.target as Element | null)?.closest?.(ignoreRef.current)) return;
		// A prior drag may never have produced a click (common on touch).
		suppressClick.current = false;
		if (suppressClearTimer.current != null) {
			window.clearTimeout(suppressClearTimer.current);
			suppressClearTimer.current = null;
		}
		start.current = { x: e.clientX, y: e.clientY, id: e.pointerId, vertical: null };
		last.current = { y: e.clientY, time: e.timeStamp, speed: 0 };
		suppressOffsetReport.current = false;
		size.current = window.innerHeight || 1;
	};

	const onPointerMove = (e: PointerEvent<HTMLElement>) => {
		const from = start.current;
		if (!from || from.id !== e.pointerId || settling.current) return;
		const dx = e.clientX - from.x;
		const dy = e.clientY - from.y;
		if (from.vertical === null) {
			if (Math.abs(dx) < AXIS_LOCK_PX && Math.abs(dy) < AXIS_LOCK_PX) return;
			from.vertical = Math.abs(dy) > Math.abs(dx);
			if (!from.vertical) {
				start.current = null;
				return;
			}
			e.currentTarget.setPointerCapture(e.pointerId);
			animatedRef.current = false;
		}

		const elapsed = e.timeStamp - last.current.time;
		if (elapsed > 0) {
			last.current = { y: e.clientY, time: e.timeStamp, speed: (e.clientY - last.current.y) / elapsed };
		}

		// Only pull in the commit direction; the other way rubber-bands lightly.
		const raw = commitAxis === "up" ? -dy : dy;
		const pull = raw > 0 ? raw : raw * 0.25;
		setPull(Math.max(0, pull), false);
	};

	const onPointerUp = (e: PointerEvent<HTMLElement>) => {
		const from = start.current;
		start.current = null;
		if (!from?.vertical || settling.current) return;

		armClickSuppress();

		const dy = e.clientY - from.y;
		const pull = Math.max(0, commitAxis === "up" ? -dy : dy);
		const speed = last.current.speed;
		const flick =
			commitAxis === "up" ? speed <= -FLICK_SPEED : speed >= FLICK_SPEED;
		const far = pull >= size.current * COMMIT_FRACTION || flick;

		if (!far) {
			settleTo(0);
			return;
		}

		if (visual === "external") {
			// Parent owns the sheet finish; do not report the snap-back to 0.
			suppressOffsetReport.current = true;
			if (raf.current != null) {
				cancelAnimationFrame(raf.current);
				raf.current = null;
			}
			onCommitRef.current();
			settling.current = true;
			pullRef.current = 0;
			animatedRef.current = false;
			setOffset(0);
			setAnimated(false);
			if (settleTimer.current != null) window.clearTimeout(settleTimer.current);
			settleTimer.current = window.setTimeout(() => {
				settleTimer.current = null;
				suppressOffsetReport.current = false;
				if (mounted.current) resetIdle();
			}, PLAYER_SHEET_MS);
			return;
		}

		settleTo(size.current, () => onCommitRef.current());
	};

	const onPointerCancel = () => {
		if (start.current?.vertical && !settling.current) {
			armClickSuppress();
			settleTo(0);
		}
		start.current = null;
	};

	useEffect(() => {
		if (enabled) return;
		start.current = null;
		if (!settling.current && offset !== 0) resetIdle();
		// eslint-disable-next-line react-hooks/exhaustive-deps -- only react to enable flips
	}, [enabled]);

	const style: CSSProperties | undefined =
		visual === "element" && offset > 0
			? {
					transform: `translateY(${offset}px)`,
					transition: animated ? `transform ${PLAYER_SHEET_MS}ms ${PLAYER_SHEET_EASE}` : "none",
				}
			: visual === "element" && animated
				? { transition: `transform ${PLAYER_SHEET_MS}ms ${PLAYER_SHEET_EASE}` }
				: undefined;

	return {
		offset,
		animated,
		style,
		handlers: {
			onPointerDown,
			onPointerMove,
			onPointerUp,
			onPointerCancel,
			onClickCapture: (e: {
				target: EventTarget | null;
				stopPropagation: () => void;
				preventDefault: () => void;
			}) => {
				if (!suppressClick.current) return;
				suppressClick.current = false;
				if (suppressClearTimer.current != null) {
					window.clearTimeout(suppressClearTimer.current);
					suppressClearTimer.current = null;
				}
				// Never steal taps meant for transport / seek / links.
				if ((e.target as Element | null)?.closest?.(ignoreRef.current)) return;
				e.stopPropagation();
				e.preventDefault();
			},
		},
	};
}
