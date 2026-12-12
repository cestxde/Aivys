import { useEffect, useMemo } from "react";
import { invoke } from "@tauri-apps/api/core";
import { EyeOff, Heart, History, TrendingUp } from "lucide-react";
import type { PinnedPlaylist } from "../components/PlaylistsPage/PlaylistsPage";
import { lastSegment } from "../app/views";
import { t, useI18n } from "../i18n";
import type { ConflictReport, PlayerSettings, SystemView, Track, View } from "../types";
import { systemViewTracks } from "../utils/views";
import {
	albumKeyOf, folderTracks, groupAlbums, groupArtists, hasFolders, subfolders, type TrackGroup,
} from "../utils/groups";
import {
	groupAlbumArtists, groupDecades, groupFormats, groupGenres, groupYears, tracksForYearView,
} from "../utils/browseGroups";
import { notifyError, notifyInfo } from "../utils/notify";
import { useHiddenEverywherePaths, useLinkedArtistsByPath } from "../utils/statsKeys";
import { useGroupCovers } from "./useGroupCovers";
import type { useLibrary } from "./useLibrary";
import type { useTrackStats } from "./useTrackStats";
import type { usePlayerSettings } from "./usePlayerSettings";

export type LibraryGroupCatalog = {
	browseFiles: Track[];
	groupCoverStore: ReturnType<typeof useGroupCovers>;
	linkedByPath: Record<string, string[]>;
	artists: TrackGroup[];
	albums: TrackGroup[];
	artistsByKey: Map<string, TrackGroup>;
	listedArtists: TrackGroup[];
	albumsByKey: Map<string, TrackGroup>;
	genres: TrackGroup[];
	genresByKey: Map<string, TrackGroup>;
	years: TrackGroup[];
	decades: TrackGroup[];
	yearsByKey: Map<string, TrackGroup>;
	albumArtists: TrackGroup[];
	albumArtistsByKey: Map<string, TrackGroup>;
	formats: TrackGroup[];
	formatsByKey: Map<string, TrackGroup>;
	showFolders: boolean;
	pinned: PinnedPlaylist[];
	tagCounts: Map<string, number>;
	untaggedCount: number;
	rescan: () => void;
	clearRecent: () => void;
	checkConflicts: () => Promise<void>;
};

export type LibraryViewGroup = {
	currentGroup: TrackGroup | null;
	artistAlbums: TrackGroup[];
	currentSubfolders: TrackGroup[];
};

export function useLibraryGroupCatalog({
	files,
	trackStats,
	settings,
	library,
	updateSettings,
}: {
	files: Track[];
	trackStats: ReturnType<typeof useTrackStats>;
	settings: PlayerSettings;
	library: ReturnType<typeof useLibrary>;
	updateSettings: ReturnType<typeof usePlayerSettings>["updateSettings"];
}): LibraryGroupCatalog {
	const language = useI18n();
	const hiddenEverywhere = useHiddenEverywherePaths(trackStats.stats);
	const browseFiles = useMemo(
		() => files.filter(track => !hiddenEverywhere.has(track.relPath)),
		[files, hiddenEverywhere],
	);
	const groupCoverStore = useGroupCovers(browseFiles);
	const { withCovers } = groupCoverStore;

	const linkedByPath = useLinkedArtistsByPath(trackStats.stats);
	// eslint-disable-next-line react-hooks/exhaustive-deps -- names are translated
	const artists = useMemo(
		() => withCovers("artist", groupArtists(browseFiles, linkedByPath)),
		[browseFiles, language, withCovers, linkedByPath],
	);
	// eslint-disable-next-line react-hooks/exhaustive-deps -- names are translated
	const albums = useMemo(() => withCovers("album", groupAlbums(browseFiles)), [browseFiles, language, withCovers]);
	const artistsByKey = useMemo(() => new Map(artists.map(g => [g.key, g])), [artists]);
	const listedArtists = useMemo(() => artists.filter(group => group.listed), [artists]);
	const albumsByKey = useMemo(() => new Map(albums.map(g => [g.key, g])), [albums]);
	// eslint-disable-next-line react-hooks/exhaustive-deps -- names are translated
	const genres = useMemo(() => groupGenres(browseFiles), [browseFiles, language]);
	const genresByKey = useMemo(() => new Map(genres.map(g => [g.key, g])), [genres]);
	// eslint-disable-next-line react-hooks/exhaustive-deps -- names are translated
	const years = useMemo(() => groupYears(browseFiles), [browseFiles, language]);
	// eslint-disable-next-line react-hooks/exhaustive-deps -- names are translated
	const decades = useMemo(() => groupDecades(browseFiles), [browseFiles, language]);
	const yearsByKey = useMemo(() => {
		const map = new Map<string, TrackGroup>();
		for (const group of decades) map.set(group.key, group);
		for (const group of years) map.set(group.key, group);
		return map;
	}, [years, decades]);
	// eslint-disable-next-line react-hooks/exhaustive-deps -- names are translated
	const albumArtists = useMemo(() => groupAlbumArtists(browseFiles), [browseFiles, language]);
	const albumArtistsByKey = useMemo(() => new Map(albumArtists.map(g => [g.key, g])), [albumArtists]);
	// eslint-disable-next-line react-hooks/exhaustive-deps -- names are translated
	const formats = useMemo(() => groupFormats(browseFiles), [browseFiles, language]);
	const formatsByKey = useMemo(() => new Map(formats.map(g => [g.key, g])), [formats]);
	const showFolders = useMemo(() => hasFolders(browseFiles), [browseFiles]);

	const pinned = useMemo((): PinnedPlaylist[] => {
		const count = (id: SystemView) => systemViewTracks(files, id, trackStats.stats).length;
		return [
			{ id: "favorites", name: t("nav.favorites"), icon: Heart, color: "#e11d48", count: count("favorites") },
			{ id: "mostPlayed", name: t("nav.mostPlayed"), icon: TrendingUp, color: "#f59e0b", count: count("mostPlayed") },
			{ id: "recentlyPlayed", name: t("nav.recentlyPlayed"), icon: History, color: "#3b82f6", count: count("recentlyPlayed") },
			{ id: "hidden", name: t("nav.hidden"), icon: EyeOff, color: "#6b7280", count: count("hidden") },
		];
		// eslint-disable-next-line react-hooks/exhaustive-deps -- names are translated
	}, [files, trackStats.stats, language]);

	const tagCounts = useMemo(() => {
		const counts = new Map<string, number>();
		for (const file of browseFiles) {
			for (const id of trackStats.stats[file.relPath]?.tags ?? []) counts.set(id, (counts.get(id) ?? 0) + 1);
		}
		return counts;
	}, [browseFiles, trackStats.stats]);

	const untaggedCount = useMemo(
		() => browseFiles.filter(file => (trackStats.stats[file.relPath]?.tags ?? []).length === 0).length,
		[browseFiles, trackStats.stats],
	);

	const rescan = () => library.scan(settings.lastPath);
	const clearRecent = () => updateSettings({ recentPaths: settings.recentPaths.filter(p => p === settings.lastPath) });

	const tellConflicts = (report: ConflictReport) => {
		if (report.skipped.length > 0) {
			notifyError(t("sync.skipped", { count: report.skipped.length, list: report.skipped.join("; ") }));
		}
		if (report.deviceIdRegenerated) notifyInfo(t("sync.deviceIdRegenerated"));
		if (report.merged.length > 0) notifyInfo(t("sync.merged", { count: report.merged.length }));
	};

	const checkConflicts = async () => {
		let report: ConflictReport;
		try {
			report = await invoke<ConflictReport>("resolve_conflicts");
		} catch (e) {
			notifyError(t("sync.checkFailed"), e);
			return;
		}
		tellConflicts(report);
		if (report.merged.length === 0 && report.skipped.length === 0) {
			notifyInfo(t("sync.none"));
			return;
		}
		if (report.merged.length > 0) await rescan();
	};

	useEffect(() => {
		if (files.length === 0) return;
		invoke<ConflictReport | null>("take_opening_conflicts")
			.then(report => report && tellConflicts(report))
			.catch(console.error);
	}, [files]);

	return {
		browseFiles,
		groupCoverStore,
		linkedByPath,
		artists,
		albums,
		artistsByKey,
		listedArtists,
		albumsByKey,
		genres,
		genresByKey,
		years,
		decades,
		yearsByKey,
		albumArtists,
		albumArtistsByKey,
		formats,
		formatsByKey,
		showFolders,
		pinned,
		tagCounts,
		untaggedCount,
		rescan,
		clearRecent,
		checkConflicts,
	};
}

export function useLibraryViewGroup({
	listView,
	browseFiles,
	settings,
	artistsByKey,
	albumsByKey,
	genresByKey,
	yearsByKey,
	albumArtistsByKey,
	formatsByKey,
}: {
	listView: View;
	browseFiles: Track[];
	settings: PlayerSettings;
	artistsByKey: Map<string, TrackGroup>;
	albumsByKey: Map<string, TrackGroup>;
	genresByKey: Map<string, TrackGroup>;
	yearsByKey: Map<string, TrackGroup>;
	albumArtistsByKey: Map<string, TrackGroup>;
	formatsByKey: Map<string, TrackGroup>;
}): LibraryViewGroup {
	const currentGroup = useMemo((): TrackGroup | null => {
		switch (listView.kind) {
			case "artist": return artistsByKey.get(listView.id) ?? null;
			case "album": return albumsByKey.get(listView.id) ?? null;
			case "genre": return genresByKey.get(listView.id) ?? null;
			case "year": {
				const known = yearsByKey.get(listView.id);
				if (known) return known;
				const tracks = tracksForYearView(browseFiles, listView.id);
				if (tracks.length === 0) return null;
				return {
					key: listView.id,
					name: listView.id,
					subtitle: null,
					year: null,
					tracks,
					listed: true,
				};
			}
			case "albumArtist": return albumArtistsByKey.get(listView.id) ?? null;
			case "format": return formatsByKey.get(listView.id) ?? null;
			case "folder": return {
				key: listView.id,
				name: listView.id ? lastSegment(listView.id) : lastSegment(settings.lastPath),
				subtitle: null,
				year: null,
				tracks: folderTracks(browseFiles, listView.id),
				listed: true,
			};
			default: return null;
		}
	}, [
		listView, artistsByKey, albumsByKey, genresByKey, yearsByKey,
		albumArtistsByKey, formatsByKey, browseFiles, settings.lastPath,
	]);

	const artistAlbums = useMemo(() => {
		if (listView.kind !== "artist" || !currentGroup) return [];
		const keys = new Set(currentGroup.tracks.flatMap(track => albumKeyOf(track) ?? []));
		return [...keys]
			.flatMap(key => albumsByKey.get(key) ?? [])
			.sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || a.name.localeCompare(b.name));
	}, [listView.kind, currentGroup, albumsByKey]);

	const currentSubfolders = useMemo(
		() => (listView.kind === "folder" ? subfolders(browseFiles, listView.id) : []),
		[listView, browseFiles],
	);

	return { currentGroup, artistAlbums, currentSubfolders };
}
