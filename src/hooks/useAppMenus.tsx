import { useCallback } from "react";
import type { AppMenuDeps } from "./menus/appMenuDeps";
import { createGoToEntries } from "./menus/goToEntries";
import { createTagEntries } from "./menus/tagEntries";
import { createExportMenus } from "./menus/exportMenus";
import { createPinEntry } from "./menus/pinEntry";
import { createTrackMenus } from "./menus/trackMenus";
import { createPlaylistMenu } from "./menus/playlistMenus";
import { createGroupMenus } from "./menus/groupMenus";
import { createTagMenus } from "./menus/tagMenus";

export type { AppMenuDeps } from "./menus/appMenuDeps";

export function useAppMenus(deps: AppMenuDeps) {
	const { setMenu } = deps;
	const closeMenu = useCallback(() => setMenu(null), [setMenu]);

	const goToEntries = createGoToEntries(deps);
	const tagEntries = createTagEntries(deps);
	const { exportMenuEntries, exportMenuSection } = createExportMenus(
		deps.m3uDesktop,
		deps.exportTracksAsM3u,
		deps.exportTracksAsFolder,
	);
	const pinEntry = createPinEntry(deps);
	const { trackMenu, nowPlayingMenu, selectionMenu, queueMenu } = createTrackMenus(deps, goToEntries, tagEntries);
	const { groupMenu, coverEntries, pasteCover, applyCoverToTracks } = createGroupMenus(deps, tagEntries, exportMenuSection, pinEntry);
	const playlistMenu = createPlaylistMenu(deps, pinEntry, applyCoverToTracks, pasteCover);
	const { categoryMenu, tagChipMenu, tagMenu } = createTagMenus(deps, pinEntry, exportMenuSection);

	return {
		closeMenu,
		goToEntries,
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
