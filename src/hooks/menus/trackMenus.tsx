import { Disc3, EyeOff, Heart, ListPlus, ListX, PencilLine, Play, SquareCheck, Trash2, X } from "lucide-react";
import type { MenuEntry } from "../../components/ContextMenu/ContextMenu";
import type { ListRow, Track } from "../../types";
import { t } from "../../i18n";
import type { AppMenuDeps } from "./appMenuDeps";

/** Wrap item / submenu selects so navigation from the full-screen player closes it first. */
const withNavigate = (entries: MenuEntry[], onNavigate: () => void): MenuEntry[] =>
	entries.map(entry => {
		if (entry.kind === "item") {
			const select = entry.onSelect;
			return { ...entry, onSelect: () => { onNavigate(); select(); } };
		}
		if (entry.kind === "submenu") {
			return { ...entry, entries: withNavigate(entry.entries, onNavigate) };
		}
		return entry;
	});

export function createTrackMenus(
	deps: AppMenuDeps,
	goToEntries: (track: Track, everywhere?: boolean) => MenuEntry[],
	tagEntries: (tracks: Track[], copyFrom?: Track) => MenuEntry[],
) {
	const {
		viewKey, trackStats, displayFiles, displayRows, selectedTracks, selectedRows,
		currentTag, manualPlaylist, playlists, playFrom, setAddTo, setEditing, setAlbumEditor,
		selectRow, toggleFavorites, removeRowsFromPlaylist, deleteSelected, deleteTracks,
	} = deps;

	const hideEntries = (tracks: Track[]): MenuEntry[] => {
		const levels = tracks.map(track => trackStats.stats[track.relPath]?.hidden ?? null);
		const allHidden = levels.every(level => level != null);
		const allEverywhere = levels.every(level => level === "everywhere");
		const allLibraryOnly = levels.every(level => level === "library");
		const items: MenuEntry[] = [];
		if (allHidden) {
			items.push({
				kind: "item",
				label: t("menu.unhide"),
				icon: <EyeOff size={16} />,
				onSelect: () => trackStats.setHidden(tracks, 0),
			});
		}
		if (!allLibraryOnly && !allEverywhere) {
			items.push({
				kind: "item",
				label: t("menu.hideFromLibrary"),
				icon: <EyeOff size={16} />,
				onSelect: () => trackStats.setHidden(tracks, 1),
			});
		}
		if (!allEverywhere) {
			items.push({
				kind: "item",
				label: t("menu.hideEverywhere"),
				icon: <EyeOff size={16} />,
				onSelect: () => trackStats.setHidden(tracks, 2),
			});
		}
		return items;
	};

	/** Favorite / add / edit / hide / tags / go-to / delete — shared by list and now-playing. */
	const trackActionEntries = (
		track: Track,
		opts: { everywhere?: boolean; onNavigate?: () => void } = {},
	): MenuEntry[] => {
		const favorite = trackStats.stats[track.relPath]?.favorite ?? false;
		let goTo = goToEntries(track, opts.everywhere ?? false);
		if (opts.onNavigate) goTo = withNavigate(goTo, opts.onNavigate);
		const entries: MenuEntry[] = [
			{
				kind: "item",
				label: favorite ? t("common.removeFromFavorites") : t("common.addToFavorites"),
				icon: <Heart size={16} fill={favorite ? "currentColor" : "none"} />,
				onSelect: () => trackStats.toggleFavorite(track),
			},
			{ kind: "item", label: t("common.addTo"), icon: <ListPlus size={16} />, onSelect: () => setAddTo([track]) },
			{ kind: "item", label: t("edit.menu"), icon: <PencilLine size={16} />, onSelect: () => setEditing([track]) },
			{ kind: "separator" },
			...hideEntries([track]),
			{ kind: "separator" },
			...tagEntries([track], track),
			...goTo,
		];
		if (currentTag) {
			const tag = currentTag;
			entries.push({
				kind: "item",
				label: t("menu.removeTag", { name: tag.name }),
				icon: <X size={16} />,
				danger: true,
				onSelect: () => trackStats.setTrackTag([track], tag.id, false),
			});
		}
		entries.push({
			kind: "item",
			label: t("menu.deleteFromDisk"),
			icon: <Trash2 size={16} />,
			danger: true,
			onSelect: () => deleteTracks([track]),
		});
		return entries;
	};

	const trackMenu = (row: ListRow): MenuEntry[] => {
		const entries: MenuEntry[] = [
			{ kind: "item", label: t("common.play"), icon: <Play size={16} />, onSelect: () => playFrom(viewKey, row.track, displayFiles) },
			{
				kind: "item",
				label: t("selection.select"),
				icon: <SquareCheck size={16} />,
				onSelect: () => selectRow(row, displayRows.findIndex(r => r.key === row.key), { range: false, additive: true }),
			},
			{ kind: "separator" },
			...trackActionEntries(row.track),
		];
		if (manualPlaylist && row.itemId) {
			const itemId = row.itemId;
			// Insert before delete-from-disk (last item).
			entries.splice(entries.length - 1, 0, {
				kind: "item",
				label: t("menu.removeFromPlaylist"),
				icon: <ListX size={16} />,
				danger: true,
				onSelect: () => playlists.removeItems(manualPlaylist.id, [itemId]),
			});
		}
		return entries;
	};

	/**
	 * Menu for the track that is playing: same actions as the list, without
	 * Play / Select. `onNavigate` (phone) closes the full-screen player before
	 * go-to destinations run.
	 */
	const nowPlayingMenu = (track: Track, onNavigate?: () => void): MenuEntry[] =>
		trackActionEntries(track, { everywhere: true, onNavigate });

	const selectionMenu = (): MenuEntry[] => {
		const tracks = selectedTracks;
		const allFavorite = tracks.every(track => trackStats.stats[track.relPath]?.favorite);
		const entries: MenuEntry[] = [
			{ kind: "label", label: t("selection.count", { count: tracks.length }) },
			{ kind: "item", label: t("common.play"), icon: <Play size={16} />, onSelect: () => playFrom(viewKey, tracks[0], tracks) },
			{ kind: "separator" },
			{
				kind: "item",
				label: allFavorite ? t("common.removeFromFavorites") : t("common.addToFavorites"),
				icon: <Heart size={16} fill={allFavorite ? "currentColor" : "none"} />,
				onSelect: () => toggleFavorites(tracks),
			},
			{ kind: "item", label: t("common.addTo"), icon: <ListPlus size={16} />, onSelect: () => setAddTo(tracks) },
			{
				kind: "item",
				label: t("album.new"),
				icon: <Disc3 size={16} />,
				onSelect: () => setAlbumEditor({ tracks, mode: "create" }),
			},
			{ kind: "item", label: t("edit.menu"), icon: <PencilLine size={16} />, onSelect: () => setEditing(tracks) },
			{ kind: "separator" },
			...hideEntries(tracks),
			{ kind: "separator" },
			...tagEntries(tracks),
		];
		if (currentTag) {
			const tag = currentTag;
			entries.push({
				kind: "item",
				label: t("menu.removeTag", { name: tag.name }),
				icon: <X size={16} />,
				danger: true,
				onSelect: () => trackStats.setTrackTag(tracks, tag.id, false),
			});
		}
		if (manualPlaylist) {
			const rows = selectedRows;
			entries.push({
				kind: "item",
				label: t("menu.removeFromPlaylist"),
				icon: <ListX size={16} />,
				danger: true,
				onSelect: () => {
					removeRowsFromPlaylist(rows);
					deps.clearSelection();
				},
			});
		}
		entries.push({ kind: "item", label: t("menu.deleteFromDisk"), icon: <Trash2 size={16} />, danger: true, onSelect: deleteSelected });
		return entries;
	};

	const queueMenu = (row: ListRow): MenuEntry[] => {
		const position = Number(row.itemId);
		return [
			{ kind: "item", label: t("common.play"), icon: <Play size={16} />, onSelect: () => deps.playAt(position) },
			{ kind: "item", label: t("common.addTo"), icon: <ListPlus size={16} />, onSelect: () => setAddTo([row.track]) },
			{ kind: "separator" },
			...goToEntries(row.track),
			{ kind: "item", label: t("queue.remove"), icon: <X size={16} />, danger: true, onSelect: () => deps.removeFromQueue(position) },
		];
	};

	return { trackMenu, nowPlayingMenu, selectionMenu, queueMenu };
}
