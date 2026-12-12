import { Heart } from "lucide-react";
import type { MenuEntry } from "../../components/ContextMenu/ContextMenu";
import type { FavoriteKind } from "../../types";
import { t } from "../../i18n";
import type { AppMenuDeps } from "./appMenuDeps";

export function createFavoriteEntry(deps: AppMenuDeps) {
	return (kind: FavoriteKind, key: string): MenuEntry => {
		const on = deps.favorites.isFavorite(kind, key);
		return {
			kind: "item",
			label: on ? t("common.removeFromFavorites") : t("common.addToFavorites"),
			icon: <Heart size={16} fill={on ? "currentColor" : "none"} />,
			onSelect: () => deps.favorites.setFavorite(kind, key, !on),
		};
	};
}
