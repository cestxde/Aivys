import { useEffect, useRef } from "react";
import { listen } from "@tauri-apps/api/event";

/** Throttle for visibility-triggered scans (Android resume / tab focus). */
const VISIBILITY_MIN_MS = 8_000;

interface LibraryChanged {
	path: string;
}

/**
 * Keeps the open library fresh without a manual Rescan:
 * - Desktop: Rust folder watcher emits `library-changed`
 * - Both: background scan when the document becomes visible again
 */
export const useLibraryAutoScan = (
	lastPath: string,
	scan: (basePath: string, options?: { background?: boolean }) => Promise<unknown>,
) => {
	const scanRef = useRef(scan);
	const pathRef = useRef(lastPath);
	scanRef.current = scan;
	pathRef.current = lastPath;

	const lastVisibilityScan = useRef(0);
	const inFlight = useRef(false);

	const backgroundScan = (path: string) => {
		if (!path || inFlight.current) return;
		inFlight.current = true;
		void scanRef.current(path, { background: true }).finally(() => {
			inFlight.current = false;
		});
	};

	useEffect(() => {
		let cancelled = false;
		let unlisten: (() => void) | undefined;
		void listen<LibraryChanged>("library-changed", (event) => {
			if (cancelled) return;
			const changed = event.payload?.path;
			const current = pathRef.current;
			if (!changed || !current) return;
			// Canonical paths may differ in separators/case — compare loosely.
			const a = changed.replace(/\\/g, "/").toLowerCase();
			const b = current.replace(/\\/g, "/").toLowerCase();
			if (a === b || a.endsWith(b) || b.endsWith(a)) {
				backgroundScan(current);
			}
		}).then((stop) => {
			if (cancelled) stop();
			else unlisten = stop;
		});
		return () => {
			cancelled = true;
			unlisten?.();
		};
	}, []);

	useEffect(() => {
		const onVisibility = () => {
			if (document.visibilityState !== "visible") return;
			const path = pathRef.current;
			if (!path) return;
			const now = Date.now();
			if (now - lastVisibilityScan.current < VISIBILITY_MIN_MS) return;
			lastVisibilityScan.current = now;
			backgroundScan(path);
		};
		document.addEventListener("visibilitychange", onVisibility);
		return () => document.removeEventListener("visibilitychange", onVisibility);
	}, []);
};
