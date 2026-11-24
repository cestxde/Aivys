import {
	ClipboardPaste, Download, FolderDown, FolderOpen, ImageOff, ImagePlus, Images, ListPlus, Play, Trash2,
} from "lucide-react";
import type { MenuEntry } from "../../components/ContextMenu/ContextMenu";
import type { Playlist } from "../../types";
import { androidStorage } from "../../utils/androidStorage";
import { cropToSquare } from "../../utils/coverCrop";
import { cropImage, pickFile } from "../../utils/image";
import { notifyError } from "../../utils/notify";
import { t } from "../../i18n";
import type { AppMenuDeps } from "./appMenuDeps";

export function createPlaylistMenu(
	deps: AppMenuDeps,
	pinEntry: (kind: import("../usePins").PinKind, key: string) => MenuEntry,
	applyCoverToTracks: (
		tracks: import("../../types").Track[],
		coverPath: string,
		onBusy?: (busy: boolean) => void,
	) => void | Promise<void>,
	pasteCover: (use: (data: string) => void) => void,
) {
	const { showView, playPlaylist, tracksOf, setAddTo, deletePlaylist, m3uDesktop, playlists } = deps;

	const choosePlaylistCover = (target: Playlist) => {
		pickFile().then(async file => {
			const frame = await cropToSquare(file);
			if (!frame) return;
			try {
				const { data } = await cropImage(file, frame);
				await playlists.setCover(target.id, data);
			} catch (e) {
				notifyError(t("error.setCover"), e);
			}
		});
	};

	const coverEntries = (target: Playlist): MenuEntry[] => [
		{
			kind: "item",
			label: target.coverPath ? t("playlist.changeCover") : t("playlist.setCover"),
			icon: <ImagePlus size={16} />,
			onSelect: () => choosePlaylistCover(target),
		},
		...(androidStorage ? [] : [{
			kind: "item" as const,
			label: t("cover.pasteCover"),
			icon: <ClipboardPaste size={16} />,
			onSelect: () => pasteCover(data => { void playlists.setCover(target.id, data); }),
		}]),
		...(target.coverPath ? [{
			kind: "item" as const,
			label: t("playlist.removeCover"),
			icon: <ImageOff size={16} />,
			onSelect: () => { void playlists.clearCover(target.id); },
		}] : []),
		...(target.coverPath ? [{
			kind: "item" as const,
			label: t("playlist.applyCoverToTracks"),
			icon: <Images size={16} />,
			onSelect: () => void tracksOf(target).then(tracks => {
				if (tracks.length === 0 || !target.coverPath) return;
				void applyCoverToTracks(tracks, target.coverPath);
			}),
		}] : []),
	];

	const coverMenuSection = (target: Playlist): MenuEntry[] => {
		if (target.readOnly) return [];
		return [
			{ kind: "separator" },
			{
				kind: "submenu",
				label: t("cover.menu"),
				icon: <ImagePlus size={16} />,
				entries: coverEntries(target),
			},
		];
	};

	return (target: Playlist): MenuEntry[] => [
		{ kind: "item", label: t("common.open"), icon: <FolderOpen size={16} />, onSelect: () => showView({ kind: "playlist", id: target.id }) },
		{
			kind: "item",
			label: t("common.play"),
			icon: <Play size={16} />,
			onSelect: () => playPlaylist(target),
		},
		{
			kind: "item",
			label: t("common.addTo"),
			icon: <ListPlus size={16} />,
			onSelect: async () => {
				const tracks = await tracksOf(target);
				if (tracks.length > 0) setAddTo(tracks);
			},
		},
		pinEntry("playlist", target.id),
		...(m3uDesktop ? [
			{ kind: "separator" } as const,
			{
				kind: "submenu" as const,
				label: t("export.menu"),
				icon: <Download size={16} />,
				entries: [
					{
						kind: "item" as const,
						label: t("export.m3uRelative"),
						icon: <Download size={16} />,
						onSelect: () => void tracksOf(target).then(tracks => deps.exportTracksAsM3u(tracks, target.name, "relative")),
					},
					{
						kind: "item" as const,
						label: t("export.m3uAbsolute"),
						icon: <Download size={16} />,
						onSelect: () => void tracksOf(target).then(tracks => deps.exportTracksAsM3u(tracks, target.name, "absolute")),
					},
					{
						kind: "item" as const,
						label: t("export.folder"),
						icon: <FolderDown size={16} />,
						onSelect: () => void tracksOf(target).then(tracks => deps.exportTracksAsFolder(tracks, target.name)),
					},
				],
			},
		] : []),
		...coverMenuSection(target),
		...(target.readOnly ? [] : [
			{ kind: "separator" } as const,
			{
				kind: "item" as const,
				label: t("common.delete"),
				icon: <Trash2 size={16} />,
				danger: true,
				onSelect: () => deletePlaylist(target),
			},
		]),
	];
}
