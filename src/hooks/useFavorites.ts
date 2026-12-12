import { useCallback, useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { FavoriteKind, Track } from "../types";
import { notifyError } from "../utils/notify";
import { t } from "../i18n";

export type { FavoriteKind };

export interface FavoriteItem {
	kind: FavoriteKind;
	key: string;
	favoritedAt: number;
}

const id = (kind: FavoriteKind, key: string) => `${kind}\u001f${key}`;

/**
 * Favorited artists, albums, genres, … (`.aivys/favorites.json`).
 * Reloaded after every scan; a change shows at once and the backend list then replaces it.
 */
export const useFavorites = (files: Track[]) => {
	const [loaded, setLoaded] = useState<FavoriteItem[]>([]);
	const [version, setVersion] = useState(0);
	const reload = useCallback(() => setVersion(v => v + 1), []);

	useEffect(() => {
		if (files.length === 0) return;
		let cancelled = false;
		invoke<FavoriteItem[]>("list_favorites")
			.then(items => {
				if (!cancelled) setLoaded(items);
			})
			.catch(e => notifyError(t("error.loadFavorites"), e));
		return () => {
			cancelled = true;
		};
	}, [files, version]);

	const empty = files.length === 0;
	const favorited = useMemo(
		() => new Set(empty ? [] : loaded.map(item => id(item.kind, item.key))),
		[loaded, empty],
	);

	const isFavorite = useCallback(
		(kind: FavoriteKind, key: string) => favorited.has(id(kind, key)),
		[favorited],
	);

	const favoritedAt = useCallback((kind: FavoriteKind, key: string): number => {
		const item = loaded.find(entry => entry.kind === kind && entry.key === key);
		return item?.favoritedAt ?? 0;
	}, [loaded]);

	const ofKind = useCallback((kind: FavoriteKind): FavoriteItem[] => {
		if (empty) return [];
		return loaded
			.filter(item => item.kind === kind)
			.sort((a, b) => b.favoritedAt - a.favoritedAt);
	}, [loaded, empty]);

	const setFavorite = useCallback(async (kind: FavoriteKind, key: string, favorite: boolean) => {
		let snapshot: FavoriteItem[] = [];
		setLoaded(prev => {
			snapshot = prev;
			return favorite
				? [...prev.filter(p => id(p.kind, p.key) !== id(kind, key)), {
					kind, key, favoritedAt: Math.floor(Date.now() / 1000),
				}]
				: prev.filter(p => id(p.kind, p.key) !== id(kind, key));
		});
		try {
			setLoaded(await invoke<FavoriteItem[]>("set_favorite_item", { kind, key, favorite }));
		} catch (e) {
			setLoaded(snapshot);
			notifyError(t("error.saveFavoriteItem"), e);
		}
	}, []);

	const count = empty ? 0 : loaded.length;

	return { isFavorite, setFavorite, favoritedAt, ofKind, reload, count, items: empty ? [] : loaded };
};
