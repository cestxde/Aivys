import { useCallback } from "react";
import type { AppMenuDeps } from "./menus/appMenuDeps";
import { createGoToSections, goToOptionCount } from "./menus/goToEntries";
import { createTagEntries } from "./menus/tagEntries";
import { createExportMenus } from "./menus/exportMenus";
import { createPinEntry } from "./menus/pinEntry";
import { createFavoriteEntry } from "./menus/favoriteEntry";
import { createTrackMenus } from "./menus/trackMenus";
import { createPlaylistMenu } from "./menus/playlistMenus";
import { createGroupMenus } from "./menus/groupMenus";
import { createTagMenus } from "./menus/tagMenus";

export type { AppMenuDeps } from "./menus/appMenuDeps";

export function useAppMenus(deps: AppMenuDeps) {
	const { setMenu } = deps;
	const closeMenu = useCallback(() => setMenu(null), [setMenu]);

	const goToSections = createGoToSections(deps);
	const hasGoTo = (track: Parameters<typeof goToSections>[0], everywhere = false) =>
		goToOptionCount(goToSections(track, everywhere)) > 0;
	const tagEntries = createTagEntries(deps);
	const { exportMenuEntries, exportMenuItem } = createExportMenus(
		deps.m3uDesktop,
		deps.exportTracksAsM3u,
		deps.exportTracksAsFolder,
	);
	const pinEntry = createPinEntry(deps);
	const favoriteEntry = createFavoriteEntry(deps);
	const { trackMenu, nowPlayingMenu, selectionMenu, queueMenu } = createTrackMenus(deps, hasGoTo, tagEntries);
	const { groupMenu, coverEntries, pasteCover, applyCoverToTracks } = createGroupMenus(
		deps, tagEntries, exportMenuItem, pinEntry, favoriteEntry,
	);
	const playlistMenu = createPlaylistMenu(
		deps, pinEntry, favoriteEntry, tagEntries, exportMenuItem, applyCoverToTracks, pasteCover,
	);
	const { categoryMenu, tagChipMenu, tagMenu } = createTagMenus(deps, pinEntry, favoriteEntry, exportMenuItem);

	return {
		closeMenu,
		goToSections,
		hasGoTo,
		trackMenu,
		nowPlayingMenu,
		selectionMenu,
		queueMenu,
		playlistMenu,
		groupMenu,
		categoryMenu,
		tagChipMenu,
		tagMenu,
		exportMenuEntries,
		coverEntries,
		pasteCover,
		applyCoverToTracks,
	};
}
