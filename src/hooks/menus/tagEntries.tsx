import { ClipboardCopy, ClipboardPaste, ListPlus, Tag } from "lucide-react";
import type { MenuEntry } from "../../components/ContextMenu/ContextMenu";
import type { Track } from "../../types";
import { t } from "../../i18n";
import type { AppMenuDeps } from "./appMenuDeps";

export type TagEntriesOpts = {
	/**
	 * Entity menus: drop the “Tags” label when the only action is “Edit tags…”.
	 * Track menus keep the section heading.
	 */
	flatWhenAlone?: boolean;
	/**
	 * Track menus need a trailing separator before hide / go-to / delete.
	 * Entity menus omit it — export / pin / cover already start with one.
	 */
	trailingSeparator?: boolean;
};

export function createTagEntries(deps: AppMenuDeps) {
	const {
		trackStats, setTagPicker, copyTrackTags, pasteTrackTags, addTrackTags, liveClipboardTags,
	} = deps;

	/** Sync tracks, or a loader (playlists resolve members asynchronously). */
	return (
		tracks: Track[] | (() => Promise<Track[]>),
		copyFrom?: Track,
		opts?: TagEntriesOpts,
	): MenuEntry[] => {
		const run = (use: (list: Track[]) => void) => () => {
			const result = typeof tracks === "function" ? tracks() : Promise.resolve(tracks);
			void Promise.resolve(result).then(list => {
				if (list.length > 0) use(list);
			});
		};
		const items: MenuEntry[] = [
			{ kind: "item", label: t("menu.editTags"), icon: <Tag size={16} />, onSelect: run(setTagPicker) },
		];
		const copyTags = copyFrom ? trackStats.stats[copyFrom.relPath]?.tags ?? [] : [];
		if (copyFrom && copyTags.length > 0) {
			items.push({
				kind: "item",
				label: t("menu.copyTags"),
				icon: <ClipboardCopy size={16} />,
				onSelect: () => copyTrackTags(copyFrom),
			});
		}
		if (liveClipboardTags().length > 0) {
			items.push(
				{ kind: "item", label: t("menu.pasteTags"), icon: <ClipboardPaste size={16} />, onSelect: run(pasteTrackTags) },
				{ kind: "item", label: t("menu.addTags"), icon: <ListPlus size={16} />, onSelect: run(addTrackTags) },
			);
		}
		const flat = opts?.flatWhenAlone && items.length === 1;
		const trailing = opts?.trailingSeparator !== false
			? [{ kind: "separator" as const }]
			: [];
		return flat
			? [...items, ...trailing]
			: [{ kind: "label", label: t("menu.tags") }, ...items, ...trailing];
	};
}
