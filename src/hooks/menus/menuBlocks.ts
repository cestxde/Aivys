import type { MenuEntry } from "../../components/ContextMenu/ContextMenu";

/** One menu block: a leading separator only when there is at least one entry. */
export const menuBlock = (...entries: Array<MenuEntry | MenuEntry[] | null | undefined | false>): MenuEntry[] => {
	const items = entries.flatMap(entry => {
		if (!entry) return [];
		return Array.isArray(entry) ? entry : [entry];
	});
	return items.length > 0 ? [{ kind: "separator" }, ...items] : [];
};
