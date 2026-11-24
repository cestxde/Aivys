import { Download } from "lucide-react";
import type { MenuEntry } from "../ContextMenu/ContextMenu";
import { HeaderMenuButton } from "../HeaderMenuButton/HeaderMenuButton";
import { t } from "../../i18n";

interface ExportMenuButtonProps {
	entries: MenuEntry[];
	disabled?: boolean;
}

/** One "Export" control that opens the M3U / folder options. */
export const ExportMenuButton = ({ entries, disabled = false }: ExportMenuButtonProps) => (
	<HeaderMenuButton
		label={t("export.menu")}
		icon={<Download size={14} />}
		entries={entries}
		disabled={disabled}
	/>
);
