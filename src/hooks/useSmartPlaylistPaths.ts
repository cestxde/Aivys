import { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { Playlist, TrackStats } from "../types";
import { useHiddenEverywherePaths, useSmartStatsEpoch } from "../utils/statsKeys";

/**
 * Current track paths of every smart playlist, for their counts and covers on
 * the playlists page. Evaluated only while `enabled`, again when playlists or
 * smart-relevant stats change (rules can depend on ratings, plays, favorites).
 * A playlist that fails to evaluate is just left out.
 */
export const useSmartPlaylistPaths = (
    playlists: Playlist[],
    stats: Record<string, TrackStats>,
    enabled: boolean
): Map<string, string[]> => {
    const [raw, setRaw] = useState<Map<string, string[]>>(() => new Map());
    const smartEpoch = useSmartStatsEpoch(stats);
    const hiddenEverywhere = useHiddenEverywherePaths(stats);

    useEffect(() => {
        if (!enabled) return;
        const smart = playlists.filter(p => p.type === "smart");
        let cancelled = false;
        Promise.all(smart.map(p =>
            invoke<string[]>("get_smart_playlist_tracks", { id: p.id })
                .then(result => [p.id, result] as const)
                .catch(() => null)
        )).then(results => {
            if (!cancelled) setRaw(new Map(results.filter(r => r !== null)));
        });
        return () => {
            cancelled = true;
        };
    }, [playlists, smartEpoch, enabled]);

    // Hide-everywhere filtering is cheap and local — no need to re-hit IPC.
    return useMemo(() => {
        const next = new Map<string, string[]>();
        for (const [id, list] of raw) {
            next.set(id, list.filter(path => !hiddenEverywhere.has(path)));
        }
        return next;
    }, [raw, hiddenEverywhere]);
};
