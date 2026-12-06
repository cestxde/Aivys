import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import "./ContextMenu.css";
import { useBackLayer } from "../../hooks/useBackLayer";

export type MenuEntry =
    | {
        kind: "item";
        label: string;
        icon?: ReactNode;
        /** Gray text right after the label (e.g. a count in parentheses). */
        suffix?: string;
        /** Gray text on the right, e.g. the current state of the item. */
        detail?: string;
        onSelect: () => void;
        disabled?: boolean;
        danger?: boolean;
    }
    | {
        kind: "submenu";
        label: string;
        icon?: ReactNode;
        disabled?: boolean;
        entries: MenuEntry[];
    }
    | { kind: "label"; label: string }
    | { kind: "separator" };

interface ContextMenuProps {
    x: number;
    y: number;
    entries: MenuEntry[];
    onClose: () => void;
}

/** The navigation bar's height on Android (safeArea.ts); 0 elsewhere. */
const safeBottom = () =>
    parseFloat(document.documentElement.style.getPropertyValue("--safe-bottom")) || 0;

/** Eat the synthetic click that lands on whatever was under the menu after it closes. */
const suppressGhostClick = () => {
    const suppress = (ev: Event) => {
        ev.preventDefault();
        ev.stopPropagation();
    };
    window.addEventListener("click", suppress, true);
    window.setTimeout(() => window.removeEventListener("click", suppress, true), 400);
};

const placeMenu = (el: HTMLElement, x: number, y: number) => {
    const { width, height } = el.getBoundingClientRect();
    const bottom = window.innerHeight - 4 - safeBottom();
    el.style.left = `${Math.max(4, Math.min(x, window.innerWidth - width - 4))}px`;
    el.style.top = `${y + height <= bottom ? y
        : Math.max(4, window.matchMedia("(pointer: coarse)").matches ? bottom - height : y - height)}px`;
};

/**
 * A menu at the given viewport position, kept inside the window. Closes on
 * selection, a click outside, Escape, scroll or resize. Submenus open as a
 * fixed flyout to the side (or below on touch).
 */
export const ContextMenu = ({ x, y, entries, onClose }: ContextMenuProps) => {
    useBackLayer(true, onClose);
    const ref = useRef<HTMLDivElement>(null);
    const subRef = useRef<HTMLDivElement>(null);
    const rowRefs = useRef<(HTMLButtonElement | null)[]>([]);
    const [openSub, setOpenSub] = useState<number | null>(null);
    const coarse = typeof window !== "undefined"
        && window.matchMedia("(pointer: coarse)").matches;

    useLayoutEffect(() => {
        const menu = ref.current;
        if (!menu) return;
        placeMenu(menu, x, y);
    }, [x, y]);

    useLayoutEffect(() => {
        if (openSub === null) return;
        const flyout = subRef.current;
        const row = rowRefs.current[openSub];
        if (!flyout || !row) return;
        const box = row.getBoundingClientRect();
        const { width, height } = flyout.getBoundingClientRect();
        const bottom = window.innerHeight - 4 - safeBottom();
        // Prefer to the right of the row; flip left or below if needed.
        let left = box.right + 2;
        if (left + width > window.innerWidth - 4) {
            left = Math.max(4, box.left - width - 2);
        }
        let top = box.top;
        if (coarse) {
            top = box.bottom + 2;
            left = Math.max(4, Math.min(box.left, window.innerWidth - width - 4));
        }
        if (top + height > bottom) top = Math.max(4, bottom - height);
        flyout.style.left = `${left}px`;
        flyout.style.top = `${top}px`;
    }, [openSub, coarse, entries]);

    useEffect(() => {
        // Outside dismiss must not let the same tap toggle a row under the menu
        // (phone multi-select was left half-cleared afterward).
        const onPointerDown = (e: PointerEvent) => {
            const target = e.target as Node;
            if (ref.current?.contains(target) || subRef.current?.contains(target)) return;
            suppressGhostClick();
            onClose();
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") onClose();
        };
        const onScroll = (e: Event) => {
            const target = e.target as Node;
            if (ref.current?.contains(target) || subRef.current?.contains(target)) return;
            onClose();
        };
        window.addEventListener("pointerdown", onPointerDown);
        window.addEventListener("keydown", onKey);
        window.addEventListener("resize", onClose);
        window.addEventListener("scroll", onScroll, true);
        return () => {
            window.removeEventListener("pointerdown", onPointerDown);
            window.removeEventListener("keydown", onKey);
            window.removeEventListener("resize", onClose);
            window.removeEventListener("scroll", onScroll, true);
        };
    }, [onClose]);

    const openSubmenu = entries[openSub ?? -1];
    const subEntries = openSubmenu?.kind === "submenu" ? openSubmenu.entries : [];

    const renderLeaf = (entry: Extract<MenuEntry, { kind: "item" }>, index: number) => (
        <button
            key={index}
            role="menuitem"
            className={`context-menu-item ${entry.danger ? "danger" : ""}`}
            disabled={entry.disabled}
            onClick={(e) => {
                e.stopPropagation();
                suppressGhostClick();
                onClose();
                entry.onSelect();
            }}
        >
            <span className="context-menu-icon">{entry.icon}</span>
            <span className="context-menu-text">{entry.label}</span>
            {entry.suffix && <span className="context-menu-suffix">{entry.suffix}</span>}
            {entry.detail && <span className="context-menu-detail">{entry.detail}</span>}
        </button>
    );

    return (
        <>
            <div
                ref={ref}
                className="context-menu"
                role="menu"
                style={{ left: x, top: y }}
                onContextMenu={(e) => e.preventDefault()}
                onMouseLeave={(e) => {
                    if (coarse) return;
                    // Keep open when the pointer moves into the flyout.
                    if (subRef.current?.contains(e.relatedTarget as Node)) return;
                    setOpenSub(null);
                }}
            >
                {entries.map((entry, index) => {
                    if (entry.kind === "separator") return <div key={index} className="context-menu-separator" />;
                    if (entry.kind === "label") return <div key={index} className="context-menu-label">{entry.label}</div>;
                    if (entry.kind === "submenu") {
                        return (
                            <button
                                key={index}
                                ref={(el) => { rowRefs.current[index] = el; }}
                                type="button"
                                role="menuitem"
                                aria-haspopup="menu"
                                aria-expanded={openSub === index}
                                className={`context-menu-item context-menu-submenu-trigger${openSub === index ? " open" : ""}`}
                                disabled={entry.disabled}
                                onMouseEnter={() => { if (!coarse && !entry.disabled) setOpenSub(index); }}
                                onClick={() => {
                                    if (entry.disabled) return;
                                    setOpenSub(openSub === index ? null : index);
                                }}
                            >
                                <span className="context-menu-icon">{entry.icon}</span>
                                <span className="context-menu-text">{entry.label}</span>
                                <ChevronRight size={14} className="context-menu-chevron" />
                            </button>
                        );
                    }
                    return renderLeaf(entry, index);
                })}
            </div>
            {openSub !== null && subEntries.length > 0 && (
                <div
                    ref={subRef}
                    className="context-menu context-menu-flyout"
                    role="menu"
                    onContextMenu={(e) => e.preventDefault()}
                    onMouseLeave={(e) => {
                        if (coarse) return;
                        if (ref.current?.contains(e.relatedTarget as Node)) return;
                        setOpenSub(null);
                    }}
                >
                    {subEntries.map((entry, index) => {
                        if (entry.kind === "separator") return <div key={index} className="context-menu-separator" />;
                        if (entry.kind === "label") return <div key={index} className="context-menu-label">{entry.label}</div>;
                        if (entry.kind === "item") return renderLeaf(entry, index);
                        return null;
                    })}
                </div>
            )}
        </>
    );
};
