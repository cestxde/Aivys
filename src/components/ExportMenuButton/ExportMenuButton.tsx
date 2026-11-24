import { useCallback, useState } from "react";
import { ChevronDown, Download } from "lucide-react";
import { ContextMenu, type MenuEntry } from "../ContextMenu/ContextMenu";
import { t } from "../../i18n";

interface ExportMenuButtonProps {
	entries: MenuEntry[];
	disabled?: boolean;
}

/** One "Export" control that opens the M3U / folder options. */
export const ExportMenuButton = ({ entries, disabled = false }: ExportMenuButtonProps) => {
	const [menuAt, setMenuAt] = useState<{ x: number; y: number } | null>(null);
	const closeMenu = useCallback(() => setMenuAt(null), []);

	if (entries.length === 0) return null;

	return (
		<>
			<button
				type="button"
				className="playlist-action"
				disabled={disabled}
				aria-haspopup="menu"
				aria-expanded={menuAt !== null}
				title={t("export.menu")}
				onPointerDown={(e) => menuAt && e.stopPropagation()}
				onClick={(e) => {
					const box = e.currentTarget.getBoundingClientRect();
					setMenuAt(menuAt ? null : { x: box.left, y: box.bottom + 4 });
				}}
			>
				<Download size={14} /> {t("export.menu")} <ChevronDown size={14} />
			</button>
			{menuAt && (
				<ContextMenu
					x={menuAt.x}
					y={menuAt.y}
					entries={entries}
					onClose={closeMenu}
				/>
			)}
		</>
	);
};
