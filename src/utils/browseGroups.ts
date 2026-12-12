import type { Track } from "../types";
import { compareText, t } from "../i18n";
import { compareByAlbum, type TrackGroup } from "./groups";

/** Tracks with no year tag. */
export const UNKNOWN_YEAR_KEY = "\u0000unknown";
/** Tracks with no album-artist tag. */
export const UNKNOWN_ALBUM_ARTIST_KEY = "\u0000unknown";
/** Tracks with no format. */
export const UNKNOWN_FORMAT_KEY = "\u0000unknown";

const byName = (a: TrackGroup, b: TrackGroup) => compareText(a.name, b.name);

const pushTrack = (groups: Map<string, TrackGroup>, key: string, name: string, track: Track, year: number | null = null) => {
	const group = groups.get(key) ?? { key, name, subtitle: null, year, tracks: [], listed: true };
	if (!group.tracks.includes(track)) group.tracks.push(track);
	groups.set(key, group);
};

const finalize = (groups: Map<string, TrackGroup>, sortTracks = compareByAlbum): TrackGroup[] => {
	for (const group of groups.values()) {
		group.tracks.sort(sortTracks);
		group.subtitle = t("common.tracks", { count: group.tracks.length });
	}
	return [...groups.values()];
};

/** One group per genre tag (a track with several genres is in each). */
export const groupGenres = (files: Track[]): TrackGroup[] => {
	const groups = new Map<string, TrackGroup>();
	for (const track of files) {
		const genres = track.genre.map(g => g.trim()).filter(Boolean);
		if (genres.length === 0) continue;
		for (const name of genres) {
			const key = name.toLowerCase();
			pushTrack(groups, key, name, track);
		}
	}
	return finalize(groups).sort(byName);
};

/** Decade id from a year, e.g. 2014 → "2010s". */
export const decadeKeyOf = (year: number): string => `${Math.floor(year / 10) * 10}s`;

/** Whether `id` is a decade key like "2010s". */
export const isDecadeKey = (id: string): boolean => /^\d{4}s$/.test(id);

/** Year range for a decade key; null if not a decade. */
export const decadeRange = (id: string): { start: number; end: number } | null => {
	if (!isDecadeKey(id)) return null;
	const start = Number(id.slice(0, 4));
	if (!Number.isFinite(start)) return null;
	return { start, end: start + 9 };
};

/** One group per calendar year (plus unknown). */
export const groupYears = (files: Track[]): TrackGroup[] => {
	const groups = new Map<string, TrackGroup>();
	for (const track of files) {
		if (track.year == null) {
			pushTrack(groups, UNKNOWN_YEAR_KEY, t("common.unknownYear"), track, null);
			continue;
		}
		const key = String(track.year);
		pushTrack(groups, key, key, track, track.year);
	}
	const list = finalize(groups);
	return list.sort((a, b) => {
		if (a.key === UNKNOWN_YEAR_KEY) return 1;
		if (b.key === UNKNOWN_YEAR_KEY) return -1;
		return (b.year ?? 0) - (a.year ?? 0) || byName(a, b);
	});
};

/** One group per decade (only tracks that have a year). */
export const groupDecades = (files: Track[]): TrackGroup[] => {
	const groups = new Map<string, TrackGroup>();
	for (const track of files) {
		if (track.year == null) continue;
		const key = decadeKeyOf(track.year);
		pushTrack(groups, key, key, track, Math.floor(track.year / 10) * 10);
	}
	return finalize(groups).sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || byName(a, b));
};

/** Resolve year or decade view id to its tracks. */
export const tracksForYearView = (files: Track[], id: string): Track[] => {
	const decade = decadeRange(id);
	if (decade) {
		return files
			.filter(track => track.year != null && track.year >= decade.start && track.year <= decade.end)
			.sort(compareByAlbum);
	}
	if (id === UNKNOWN_YEAR_KEY) {
		return files.filter(track => track.year == null).sort(compareByAlbum);
	}
	const year = Number(id);
	if (!Number.isFinite(year)) return [];
	return files.filter(track => track.year === year).sort(compareByAlbum);
};

/** One group per album-artist tag. */
export const groupAlbumArtists = (files: Track[]): TrackGroup[] => {
	const groups = new Map<string, TrackGroup>();
	for (const track of files) {
		const name = track.albumArtist?.trim();
		if (!name) {
			pushTrack(groups, UNKNOWN_ALBUM_ARTIST_KEY, t("common.unknownArtist"), track);
			continue;
		}
		pushTrack(groups, name.toLowerCase(), name, track);
	}
	return finalize(groups).sort((a, b) => {
		if (a.key === UNKNOWN_ALBUM_ARTIST_KEY) return 1;
		if (b.key === UNKNOWN_ALBUM_ARTIST_KEY) return -1;
		return byName(a, b);
	});
};

/** One group per audio format. */
export const groupFormats = (files: Track[]): TrackGroup[] => {
	const groups = new Map<string, TrackGroup>();
	for (const track of files) {
		const name = track.format?.trim();
		if (!name) {
			pushTrack(groups, UNKNOWN_FORMAT_KEY, t("common.unknownFormat"), track);
			continue;
		}
		pushTrack(groups, name.toLowerCase(), name, track);
	}
	return finalize(groups).sort((a, b) => {
		if (a.key === UNKNOWN_FORMAT_KEY) return 1;
		if (b.key === UNKNOWN_FORMAT_KEY) return -1;
		return byName(a, b);
	});
};
