import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Check, Pipette, Plus, X } from "lucide-react";
import type { TagCategory, UserTag } from "../../types";
import { TAG_COLORS } from "../../utils/tags";
import { TagChip, TagDot } from "../TagChip/TagChip";
import { SearchInput } from "../SearchInput/SearchInput";
import { t } from "../../i18n";
import "./TagDialog.css";
import { useBackLayer } from "../../hooks/useBackLayer";
import { onBackdropClick } from "../../utils/dialogBackdrop";

interface TagDialogProps {
    /** The tag being edited, or null to create one. */
    tag: UserTag | null;
    initialColor: string;
    /** The categories a new tag starts in. */
    initialCategoryIds?: string[];
    /** The name a new tag starts with (typed in the tag picker). */
    initialName?: string;
    /** All tags, to reject a name another tag already has. */
    tags: UserTag[];
    categories: TagCategory[];
    onSave: (name: string, color: string, categoryIds: string[], implies: string[]) => void;
    /** Create a category from the dialog (it is then selected). */
    onCreateCategory: (name: string) => Promise<TagCategory | null>;
    onClose: () => void;
}

/** Create or edit a tag: its name, a color (preset or custom) and its categories. */
export const TagDialog = ({ tag, initialColor, initialCategoryIds = [], initialName = "", tags, categories, onSave, onCreateCategory, onClose }: TagDialogProps) => {
    useBackLayer(true, onClose);
    const [name, setName] = useState(tag?.name ?? initialName);
    const [color, setColor] = useState(tag?.color ?? initialColor);
    const [categoryIds, setCategoryIds] = useState(tag?.categoryIds ?? initialCategoryIds);
    const [implies, setImplies] = useState(tag?.implies ?? []);
    const [impliesFilter, setImpliesFilter] = useState("");
    // The name of a category being created here, or null.
    const [newCategory, setNewCategory] = useState<string | null>(null);
    // Escape leaves the new category's field without creating it.
    const discardCategory = useRef(false);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") onClose();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);

    const trimmed = name.trim();
    // Smart-playlist rules can match tags by name, so names stay unique.
    const taken = tags.some(t => t.id !== tag?.id && t.name.toLowerCase() === trimmed.toLowerCase());
    const valid = trimmed !== "" && !taken;
    const custom = !TAG_COLORS.includes(color);

    const save = () => {
        if (!valid) return;
        onSave(
            trimmed,
            color,
            categories.flatMap(c => (categoryIds.includes(c.id) ? [c.id] : [])),
            // Keep the chosen order; drop anything that no longer exists.
            implies.filter(id => tags.some(other => other.id === id && other.id !== tag?.id)),
        );
    };

    const toggleCategory = (id: string) =>
        setCategoryIds(ids => (ids.includes(id) ? ids.filter(other => other !== id) : [...ids, id]));

    const toggleImplies = (id: string) =>
        setImplies(ids => (ids.includes(id) ? ids.filter(other => other !== id) : [...ids, id]));

    const otherTags = useMemo(
        () => tags.filter(other => other.id !== tag?.id),
        [tags, tag?.id],
    );
    const impliesQuery = impliesFilter.trim().toLowerCase();
    const shownImplies = useMemo(() => {
        const matched = otherTags.filter(other =>
            !impliesQuery || other.name.toLowerCase().includes(impliesQuery));
        // Selected first, then by name — easier to see what will be added.
        return [...matched].sort((a, b) => {
            const aOn = implies.includes(a.id) ? 0 : 1;
            const bOn = implies.includes(b.id) ? 0 : 1;
            return aOn - bOn || a.name.localeCompare(b.name);
        });
    }, [otherTags, impliesQuery, implies]);

    // Leaving the field creates the category (Enter leaves it too).
    const createCategory = async () => {
        const name = discardCategory.current ? "" : newCategory?.trim() ?? "";
        discardCategory.current = false;
        setNewCategory(null);
        if (!name) return;
        const existing = categories.find(c => c.name.toLowerCase() === name.toLowerCase());
        const category = existing ?? await onCreateCategory(name);
        if (category) setCategoryIds(ids => (ids.includes(category.id) ? ids : [...ids, category.id]));
    };

    return (
        <div className="dialog-backdrop" onClick={onBackdropClick(onClose)}>
            <div className="tag-dialog" role="dialog" aria-label={tag ? t("tagDialog.edit") : t("tagDialog.new")}>
                <div className="tag-dialog-header">
                    <h2>{tag ? t("tagDialog.edit") : t("tagDialog.new")}</h2>
                    <button className="add-to-close" title={t("common.close")} onClick={onClose}>
                        <X size={18} />
                    </button>
                </div>

                <label className="editor-field">
                    {t("tagDialog.name")}
                    <input
                        className="rule-input editor-name"
                        value={name}
                        autoFocus
                        placeholder={t("tagDialog.namePlaceholder")}
                        onFocus={(e) => e.currentTarget.select()}
                        onChange={(e) => setName(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && save()}
                    />
                    {taken && <span className="tag-dialog-error">{t("tagDialog.nameTaken")}</span>}
                </label>

                <div className="editor-field">
                    {t("tagDialog.color")}
                    <div className="tag-swatches" role="radiogroup" aria-label={t("tagDialog.color")}>
                        {TAG_COLORS.map(preset => (
                            <button
                                key={preset}
                                className={`tag-swatch ${preset === color ? "selected" : ""}`}
                                style={{ "--tag-color": preset } as CSSProperties}
                                role="radio"
                                aria-checked={preset === color}
                                title={preset}
                                onClick={() => setColor(preset)}
                            >
                                {preset === color && <Check size={14} />}
                            </button>
                        ))}
                        <label
                            className={`tag-swatch tag-swatch-custom ${custom ? "selected" : ""}`}
                            style={custom ? { "--tag-color": color } as CSSProperties : undefined}
                            title={t("tagDialog.customColor")}
                        >
                            {custom ? <Check size={14} /> : <Pipette size={14} />}
                            <input
                                type="color"
                                value={color}
                                onChange={(e) => setColor(e.target.value.toLowerCase())}
                            />
                        </label>
                    </div>
                </div>

                <div className="editor-field">
                    {t("tagDialog.categories")}
                    <div className="tag-category-options" role="group" aria-label={t("tagDialog.categories")}>
                        {categories.map(category => {
                            const on = categoryIds.includes(category.id);
                            return (
                                <button
                                    key={category.id}
                                    className={`tag-category-option ${on ? "selected" : ""}`}
                                    role="checkbox"
                                    aria-checked={on}
                                    onClick={() => toggleCategory(category.id)}
                                >
                                    {on && <Check size={13} />}
                                    {category.name}
                                </button>
                            );
                        })}
                        {newCategory === null ? (
                            <button className="tag-category-option add" onClick={() => setNewCategory("")}>
                                <Plus size={13} /> {t("tagDialog.newCategory")}
                            </button>
                        ) : (
                            <input
                                className="tag-category-input"
                                value={newCategory}
                                autoFocus
                                placeholder={t("categoryDialog.namePlaceholder")}
                                onChange={(e) => setNewCategory(e.target.value)}
                                onBlur={createCategory}
                                onKeyDown={(e) => {
                                    if (e.key === "Escape") discardCategory.current = true;
                                    else if (e.key !== "Enter") return;
                                    e.currentTarget.blur();
                                    // Not the dialog's Enter (save) and Escape (close).
                                    e.preventDefault();
                                    e.stopPropagation();
                                }}
                            />
                        )}
                    </div>
                </div>

                {otherTags.length > 0 && (
                    <div className="editor-field">
                        {t("tagDialog.implies")}
                        <span className="tag-dialog-hint">{t("tagDialog.impliesHint")}</span>
                        <SearchInput
                            className="tag-implies-search"
                            placeholder={t("tagDialog.impliesFind")}
                            value={impliesFilter}
                            onChange={setImpliesFilter}
                            onKeyDown={(e) => {
                                // Don't save the dialog from this box.
                                if (e.key === "Enter") e.preventDefault();
                                e.stopPropagation();
                            }}
                        />
                        <div className="tag-implies-list" role="group" aria-label={t("tagDialog.implies")}>
                            {shownImplies.map(other => {
                                const on = implies.includes(other.id);
                                return (
                                    <button
                                        key={other.id}
                                        className={`tag-implies-row${on ? " on" : ""}`}
                                        role="checkbox"
                                        aria-checked={on}
                                        onClick={() => toggleImplies(other.id)}
                                    >
                                        <span className="tag-implies-check">
                                            {on && <Check size={12} />}
                                        </span>
                                        <TagDot color={other.color} size={10} />
                                        <span className="tag-implies-name">{other.name}</span>
                                    </button>
                                );
                            })}
                            {shownImplies.length === 0 && (
                                <div className="tag-implies-empty">{t("tagPicker.noMatch")}</div>
                            )}
                        </div>
                    </div>
                )}

                <div className="tag-dialog-preview">
                    <TagChip tag={{ id: "", name: trimmed || t("tagDialog.previewName"), color, createdAt: 0, updatedAt: 0 }} />
                </div>

                <div className="editor-footer">
                    <span className="editor-preview" />
                    <button className="editor-button" onClick={onClose}>{t("common.cancel")}</button>
                    <button className="editor-button primary" disabled={!valid} onClick={save}>
                        {tag ? t("common.save") : t("common.create")}
                    </button>
                </div>
            </div>
        </div>
    );
};
