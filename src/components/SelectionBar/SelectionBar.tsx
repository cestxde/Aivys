import { CheckCheck, ListPlus, ListX, MoreVertical, PencilLine, Play, Tag, Trash2, X } from "lucide-react";
import { t } from "../../i18n";
import "../ToolBar/ToolBar.css";
import "./SelectionBar.css";

interface SelectionBarProps {
    count: number;
    canSelectMore: boolean;
    onPlay: () => void;
    onAddTo: () => void;
    onTags: () => void;
    onEdit: () => void;
    /** Full multi-select menu (hide, favorite, album, …) at the button. */
    onMore: (x: number, y: number) => void;
    /** Only in a manual playlist. */
    onRemoveFromPlaylist?: () => void;
    onDelete: () => void;
    onSelectAll: () => void;
    onClear: () => void;
}

/** Stands in for the toolbar while tracks are selected: what to do with them. */
export const SelectionBar = ({
    count,
    canSelectMore,
    onPlay,
    onAddTo,
    onTags,
    onEdit,
    onMore,
    onRemoveFromPlaylist,
    onDelete,
    onSelectAll,
    onClear,
}: SelectionBarProps) => (
    <div className="toolbar selection-bar" role="toolbar" aria-label={t("selection.count", { count })}>
        <button className="selection-clear" title={t("selection.clear")} aria-label={t("selection.clear")} onClick={onClear}>
            <X size={18} />
        </button>
        <span className="selection-count">{t("selection.count", { count })}</span>

        <div className="selection-actions">
            <button className="selection-action" onClick={onPlay}>
                <Play size={15} fill="currentColor" /> <span>{t("common.play")}</span>
            </button>
            <button className="selection-action" onClick={onAddTo}>
                <ListPlus size={15} /> <span>{t("common.addTo")}</span>
            </button>
            <button className="selection-action" onClick={onTags}>
                <Tag size={15} /> <span>{t("common.tags")}</span>
            </button>
            <button className="selection-action icon" title={t("edit.menu")} onClick={onEdit}>
                <PencilLine size={15} /> <span>{t("selection.edit")}</span>
            </button>
            <button
                className="selection-action icon"
                title={t("common.more")}
                aria-label={t("common.more")}
                aria-haspopup="menu"
                onClick={(e) => {
                    const box = e.currentTarget.getBoundingClientRect();
                    onMore(box.left + box.width / 2, box.top - 4);
                }}
            >
                <MoreVertical size={15} /> <span>{t("common.more")}</span>
            </button>
            {onRemoveFromPlaylist && (
                <button className="selection-action icon" title={t("menu.removeFromPlaylist")} onClick={onRemoveFromPlaylist}>
                    <ListX size={15} /> <span>{t("selection.removeFromPlaylist")}</span>
                </button>
            )}
            <button className="selection-action icon danger" title={t("menu.deleteFromDisk")} onClick={onDelete}>
                <Trash2 size={15} /> <span>{t("common.delete")}</span>
            </button>
            {canSelectMore && (
                <button className="selection-action icon select-all" title={t("selection.selectAll")} onClick={onSelectAll}>
                    <CheckCheck size={15} />
                </button>
            )}
        </div>
    </div>
);
