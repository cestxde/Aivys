import { Download, FolderDown } from "lucide-react";
import type { MenuEntry } from "../../components/ContextMenu/ContextMenu";
import type { Track } from "../../types";
import type { M3uPathMode } from "../../utils/m3u";
import { t } from "../../i18n";
import { menuBlock } from "./menuBlocks";

export function createExportMenus(
	m3uDesktop: boolean,
	exportTracksAsM3u: (tracks: Track[], name: string, mode: M3uPathMode) => Promise<void>,
	exportTracksAsFolder: (tracks: Track[], name: string) => Promise<void>,
) {
	const exportOptions = (
		getTracks: () => Track[] | Promise<Track[]>,
		name: string,
		knownEmpty?: boolean,
	): MenuEntry[] => [
		{
			kind: "item",
			label: t("export.m3uRelative"),
			icon: <Download size={16} />,
			disabled: knownEmpty === true,
			onSelect: () => void Promise.resolve(getTracks()).then(tracks => {
				if (tracks.length > 0) void exportTracksAsM3u(tracks, name, "relative");
			}),
		},
		{
			kind: "item",
			label: t("export.m3uAbsolute"),
			icon: <Download size={16} />,
			disabled: knownEmpty === true,
			onSelect: () => void Promise.resolve(getTracks()).then(tracks => {
				if (tracks.length > 0) void exportTracksAsM3u(tracks, name, "absolute");
			}),
		},
		{
			kind: "item",
			label: t("export.folder"),
			icon: <FolderDown size={16} />,
			disabled: knownEmpty === true,
			onSelect: () => void Promise.resolve(getTracks()).then(tracks => {
				if (tracks.length > 0) void exportTracksAsFolder(tracks, name);
			}),
		},
	];

	/** Flat list for the header Export dropdown button. */
	const exportMenuEntries = (tracks: Track[], name: string): MenuEntry[] =>
		m3uDesktop ? exportOptions(() => tracks, name, tracks.length === 0) : [];

	/** Nested "Export" submenu item (no leading separator — use `menuBlock`). */
	const exportMenuItem = (
		tracks: Track[] | (() => Promise<Track[]>),
		name: string,
	): MenuEntry | null => {
		if (!m3uDesktop) return null;
		const getTracks = typeof tracks === "function" ? tracks : () => tracks;
		const knownEmpty = typeof tracks === "function" ? undefined : tracks.length === 0;
		return {
			kind: "submenu",
			label: t("export.menu"),
			icon: <Download size={16} />,
			disabled: knownEmpty === true,
			entries: exportOptions(getTracks, name, knownEmpty),
		};
	};

	/** Separator + nested "Export" (legacy callers). */
	const exportMenuSection = (tracks: Track[], name: string): MenuEntry[] =>
		menuBlock(exportMenuItem(tracks, name));

	return { exportMenuEntries, exportMenuItem, exportMenuSection };
}
