import { useMemo, useRef } from "react";
import type { TrackStats } from "../types";

type StatsMap = Record<string, TrackStats>;

const sameSet = (a: Set<string>, b: Set<string>) => {
	if (a.size !== b.size) return false;
	for (const value of b) {
		if (!a.has(value)) return false;
	}
	return true;
};

/**
 * Paths hidden from browse (everywhere). Identity is preserved when membership
 * does not change, so play/rating patches do not rebuild the library catalog.
 */
export const useHiddenEverywherePaths = (stats: StatsMap): Set<string> => {
	const ref = useRef<Set<string>>(new Set());
	return useMemo(() => {
		const next = new Set<string>();
		for (const [path, st] of Object.entries(stats)) {
			if (st.hidden === "everywhere") next.add(path);
		}
		if (sameSet(ref.current, next)) return ref.current;
		ref.current = next;
		return next;
	}, [stats]);
};

/**
 * Manual artist links by path. Stable when no link membership changes.
 */
export const useLinkedArtistsByPath = (stats: StatsMap): Record<string, string[]> => {
	const ref = useRef<Record<string, string[]>>({});
	return useMemo(() => {
		const next: Record<string, string[]> = {};
		for (const [path, st] of Object.entries(stats)) {
			if (st.linkedArtists?.length) next[path] = st.linkedArtists;
		}
		const prev = ref.current;
		const prevKeys = Object.keys(prev);
		const nextKeys = Object.keys(next);
		if (prevKeys.length === nextKeys.length
			&& nextKeys.every(key => {
				const a = prev[key];
				const b = next[key];
				return !!a && a.length === b.length && a.every((name, i) => name === b[i]);
			})
		) {
			return prev;
		}
		ref.current = next;
		return next;
	}, [stats]);
};

/**
 * Bumps only when fields that affect smart-playlist SQL change.
 * Hide-everywhere is filtered client-side; linkedArtists are ignored so
 * artist-link edits do not re-hit IPC.
 */
export const useSmartStatsEpoch = (stats: StatsMap): number => {
	const epoch = useRef(0);
	const prev = useRef<StatsMap | null>(null);
	return useMemo(() => {
		const before = prev.current;
		prev.current = stats;
		if (!before) return epoch.current;
		const paths = new Set([...Object.keys(before), ...Object.keys(stats)]);
		for (const path of paths) {
			const a = before[path];
			const b = stats[path];
			if (!a && !b) continue;
			if (!a || !b
				|| a.playCount !== b.playCount
				|| a.lastPlayedAt !== b.lastPlayedAt
				|| a.rating !== b.rating
				|| a.favorite !== b.favorite
				|| !sameTags(a.tags, b.tags)
			) {
				epoch.current += 1;
				return epoch.current;
			}
		}
		return epoch.current;
	}, [stats]);
};

const sameTags = (a: string[], b: string[]) =>
	a.length === b.length && a.every((id, i) => id === b[i]);
