import { Download, FolderDown } from "lucide-react";
import type { MenuEntry } from "../../components/ContextMenu/ContextMenu";
import type { Track } from "../../types";
import type { M3uPathMode } from "../../utils/m3u";
import { t } from "../../i18n";

export function createExportMenus(
	m3uDesktop: boolean,
	exportTracksAsM3u: (tracks: Track[], name: string, mode: M3uPathMode) => Promise<void>,
	exportTracksAsFolder: (tracks: Track[], name: string) => Promise<void>,
) {
	const exportOptions = (tracks: Track[], name: string): MenuEntry[] => [
		{
			kind: "item",
			label: t("export.m3uRelative"),
			icon: <Download size={16} />,
			disabled: tracks.length === 0,
			onSelect: () => void exportTracksAsM3u(tracks, name, "relative"),
		},
		{
			kind: "item",
			label: t("export.m3uAbsolute"),
			icon: <Download size={16} />,
			disabled: tracks.length === 0,
			onSelect: () => void exportTracksAsM3u(tracks, name, "absolute"),
		},
		{
			kind: "item",
			label: t("export.folder"),
			icon: <FolderDown size={16} />,
			disabled: tracks.length === 0,
			onSelect: () => void exportTracksAsFolder(tracks, name),
		},
	];

	/** Flat list for the header Export dropdown button. */
	const exportMenuEntries = (tracks: Track[], name: string): MenuEntry[] =>
		m3uDesktop ? exportOptions(tracks, name) : [];

	/** Separator + nested "Export" for card / list context menus. */
	const exportMenuSection = (tracks: Track[], name: string): MenuEntry[] => {
		if (!m3uDesktop) return [];
		return [
			{ kind: "separator" },
			{
				kind: "submenu",
				label: t("export.menu"),
				icon: <Download size={16} />,
				disabled: tracks.length === 0,
				entries: exportOptions(tracks, name),
			},
		];
	};

	return { exportMenuEntries, exportMenuSection };
}
