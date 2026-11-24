import { useCallback, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { ContextMenu, type MenuEntry } from "../ContextMenu/ContextMenu";

interface HeaderMenuButtonProps {
	label: string;
	icon?: ReactNode;
	entries: MenuEntry[];
	disabled?: boolean;
}

/** Header action that opens a dropdown of `entries` (Export, Cover, …). */
export const HeaderMenuButton = ({ label, icon, entries, disabled = false }: HeaderMenuButtonProps) => {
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
				title={label}
				onPointerDown={(e) => menuAt && e.stopPropagation()}
				onClick={(e) => {
					const box = e.currentTarget.getBoundingClientRect();
					setMenuAt(menuAt ? null : { x: box.left, y: box.bottom + 4 });
				}}
			>
				{icon} {label} <ChevronDown size={14} />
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
