import type { ReactNode } from "react";
import { MicVocal, Disc3, Folder, FolderSearch, Calendar, Music2, AudioLines } from "lucide-react";
import type { Track, View } from "../../types";
import { androidStorage } from "../../utils/androidStorage";
import { artistsOf, albumKeyOf, artistKey, folderOf, groupCovers } from "../../utils/groups";
import { revealFile, revealLabel } from "../../utils/reveal";
import { t, type MessageKey } from "../../i18n";
import { lastSegment } from "../../app/views";
import type { AppMenuDeps } from "./appMenuDeps";

const facetKey = (name: string) => name.trim().toLowerCase();

export type GoToOption = {
	id: string;
	label: string;
	meta?: string;
	cover?: string | null;
	icon?: ReactNode;
	onSelect: () => void;
};

export type GoToSection = {
	id: string;
	label: MessageKey;
	options: GoToOption[];
};

/** Destinations for the Go-to dialog, grouped for the UI. */
export function createGoToSections(deps: AppMenuDeps) {
	const {
		listView, settingsLastPath, showFolders, artistsByKey, albumsByKey,
		genresByKey, yearsByKey, albumArtistsByKey, formatsByKey, formatCount,
		trackStats, openArtist, openAlbum, showView,
	} = deps;

	return (track: Track, everywhere = false): GoToSection[] => {
		const here = (kind: View["kind"], id: string) =>
			!everywhere && listView.kind === kind && "id" in listView && listView.id === id;

		const sections: GoToSection[] = [];

		const artists: GoToOption[] = [];
		for (const name of artistsOf(track, trackStats.stats[track.relPath]?.linkedArtists)) {
			const key = artistKey(name);
			const artist = artistsByKey.get(key);
			if (artist && !here("artist", key)) {
				artists.push({
					id: `artist:${key}`,
					label: name,
					meta: t("common.tracks", { count: artist.tracks.length }),
					cover: groupCovers(artist, 1)[0] ?? null,
					icon: <MicVocal size={18} />,
					onSelect: () => openArtist(name),
				});
			}
		}
		if (artists.length > 0) {
			sections.push({ id: "artists", label: "nav.artists", options: artists });
		}

		const albumOptions: GoToOption[] = [];
		const album = albumKeyOf(track);
		if (album && albumsByKey.has(album) && !here("album", album)) {
			const group = albumsByKey.get(album)!;
			albumOptions.push({
				id: `album:${album}`,
				label: track.album ?? group.name,
				meta: t("common.tracks", { count: group.tracks.length }),
				cover: groupCovers(group, 1)[0] ?? null,
				icon: <Disc3 size={18} />,
				onSelect: () => openAlbum(track),
			});
		}
		if (albumOptions.length > 0) {
			sections.push({ id: "album", label: "nav.albums", options: albumOptions });
		}

		const albumArtistOptions: GoToOption[] = [];
		const albumArtist = track.albumArtist?.trim();
		if (albumArtist) {
			const key = facetKey(albumArtist);
			const group = albumArtistsByKey.get(key);
			if (group && !artistsByKey.has(key) && !here("albumArtist", key)) {
				albumArtistOptions.push({
					id: `albumArtist:${key}`,
					label: albumArtist,
					meta: t("common.tracks", { count: group.tracks.length }),
					icon: <MicVocal size={18} />,
					onSelect: () => showView({ kind: "albumArtist", id: key }, listView),
				});
			}
		}
		if (albumArtistOptions.length > 0) {
			sections.push({ id: "albumArtist", label: "nav.albumArtists", options: albumArtistOptions });
		}

		const yearOptions: GoToOption[] = [];
		if (track.year != null) {
			const key = String(track.year);
			const group = yearsByKey.get(key);
			if (group && !here("year", key)) {
				yearOptions.push({
					id: `year:${key}`,
					label: key,
					meta: t("common.tracks", { count: group.tracks.length }),
					icon: <Calendar size={18} />,
					onSelect: () => showView({ kind: "year", id: key }, listView),
				});
			}
		}
		if (yearOptions.length > 0) {
			sections.push({ id: "year", label: "group.year", options: yearOptions });
		}

		const genres: GoToOption[] = [];
		for (const name of track.genre) {
			const trimmed = name.trim();
			if (!trimmed) continue;
			const key = facetKey(trimmed);
			const group = genresByKey.get(key);
			if (group && !here("genre", key)) {
				genres.push({
					id: `genre:${key}`,
					label: trimmed,
					meta: t("common.tracks", { count: group.tracks.length }),
					icon: <Music2 size={18} />,
					onSelect: () => showView({ kind: "genre", id: key }, listView),
				});
			}
		}
		if (genres.length > 0) {
			sections.push({ id: "genres", label: "nav.genres", options: genres });
		}

		const formatOptions: GoToOption[] = [];
		const formatName = track.format?.trim();
		if (formatName && formatCount > 1) {
			const key = facetKey(formatName);
			const group = formatsByKey.get(key);
			if (group && !here("format", key)) {
				formatOptions.push({
					id: `format:${key}`,
					label: formatName,
					meta: t("common.tracks", { count: group.tracks.length }),
					icon: <AudioLines size={18} />,
					onSelect: () => showView({ kind: "format", id: key }, listView),
				});
			}
		}
		if (formatOptions.length > 0) {
			sections.push({ id: "format", label: "nav.formats", options: formatOptions });
		}

		const placeOptions: GoToOption[] = [];
		const folder = folderOf(track.relPath);
		if (showFolders && !here("folder", folder)) {
			placeOptions.push({
				id: `folder:${folder}`,
				label: folder ? lastSegment(folder) : lastSegment(settingsLastPath),
				icon: <Folder size={18} />,
				onSelect: () => showView({ kind: "folder", id: folder }, listView),
			});
		}
		if (!androidStorage) {
			placeOptions.push({
				id: "reveal",
				label: revealLabel(),
				icon: <FolderSearch size={18} />,
				onSelect: () => revealFile(track.path),
			});
		}
		if (placeOptions.length > 0) {
			sections.push({ id: "place", label: "menu.goToPlace", options: placeOptions });
		}

		return sections;
	};
}

export const goToOptionCount = (sections: GoToSection[]): number =>
	sections.reduce((sum, section) => sum + section.options.length, 0);

/** @deprecated Use createGoToSections — kept so a stale HMR client does not crash on rename. */
export const createGoToEntries = createGoToSections;
