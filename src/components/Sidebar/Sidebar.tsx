import { useCallback, useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Library, ListMusic, Tag, Heart, FolderOpen, History, TrendingUp, MicVocal, Disc3, Folder, Menu, Search, Settings, Settings2, X, CheckCheck, Languages, Check, ChartColumn, ListChecks, EyeOff, Ellipsis } from "lucide-react";
import { ThemedLogo } from "../ThemedLogo";
import { PlayingMark } from "../CardPlayButton/CardPlayButton";
import type { View } from "../../types";
import { t, type MessageKey } from "../../i18n";
import { useDrawerSwipe } from "../../hooks/useDrawerSwipe";
import { useBackLayer } from "../../hooks/useBackLayer";
import { SearchInput } from "../SearchInput/SearchInput";
import { ContextMenu, type MenuEntry } from "../ContextMenu/ContextMenu";
import { FILTER_SCRIPTS } from "../../utils/scripts";
import { DensityToggle, LayoutToggle, type PlaylistsLayout } from "../PlaylistsPage/PlaylistsPage";
import type { GridDensity } from "../../hooks/usePageLayouts";
import {
    loadSidebarNav,
    normalizeSidebarNav,
    saveSidebarNav,
    sidebarItemLabel,
    sidebarItemView,
    sidebarTabVisible,
    type SidebarItemId,
    type SidebarNavEntry,
} from "../../utils/sidebarNav";
import { SidebarMenuDialog } from "./SidebarMenuDialog";
import "./Sidebar.css";

interface SidebarItem {
    id: string;
    label: MessageKey;
    icon: ReactNode;
    view: View;
}

const SETTINGS: SidebarItem = { id: "settings", label: "nav.settings", icon: <Settings size={18} />, view: { kind: "settings" } };

const SIDEBAR_ICONS: Record<SidebarItemId, ReactNode> = {
    library: <Library size={18} />,
    favorites: <Heart size={18} />,
    playlists: <ListMusic size={18} />,
    artists: <MicVocal size={18} />,
    albums: <Disc3 size={18} />,
    tags: <Tag size={18} />,
    folders: <Folder size={18} />,
    more: <Ellipsis size={18} />,
    stats: <ChartColumn size={18} />,
    incomplete: <ListChecks size={18} />,
    mostPlayed: <TrendingUp size={18} />,
    recentlyPlayed: <History size={18} />,
    hidden: <EyeOff size={18} />,
};

const DIALOG_ICONS: Record<SidebarItemId, ReactNode> = {
    library: <Library size={16} />,
    favorites: <Heart size={16} />,
    playlists: <ListMusic size={16} />,
    artists: <MicVocal size={16} />,
    albums: <Disc3 size={16} />,
    tags: <Tag size={16} />,
    folders: <Folder size={16} />,
    more: <Ellipsis size={16} />,
    stats: <ChartColumn size={16} />,
    incomplete: <ListChecks size={16} />,
    mostPlayed: <TrendingUp size={16} />,
    recentlyPlayed: <History size={16} />,
    hidden: <EyeOff size={16} />,
};

const toSidebarItem = (id: SidebarItemId): SidebarItem => ({
    id,
    label: sidebarItemLabel(id),
    icon: SIDEBAR_ICONS[id],
    view: sidebarItemView(id),
});

interface SidebarProps {
    /** Full path of the currently open library folder. */
    libraryPath: string;
    /** Called when the user wants to switch to another folder. */
    onChangeLibrary: () => void;
    view: View;
    onViewChange: (view: View) => void;
    /** Whether auto-visibility tabs currently have something to show. */
    tabHasContent: Partial<Record<SidebarItemId, boolean>>;
    /** Key of the view playback was started from ("album:<key>"), if playing. */
    playingKey: string | null;
    /** Narrow screens: the rail is a drawer, shown while this is true. */
    drawerOpen: boolean;
    onOpenDrawer: () => void;
    onCloseDrawer: () => void;
    /** Phones: a swipe right opens the drawer, a swipe left closes it. */
    swipeDrawer: boolean;
}

/** Whether playback started from `item`'s view or something under it. */
const playsFrom = (item: View, key: string | null): boolean => {
    if (!key) return false;
    switch (item.kind) {
        case "system":
            return key === `system:${item.id}`
                || (item.id === "favorites" && key === "favoriteTracks");
        case "playlists": return key.startsWith("playlist:");
        case "artists": return key.startsWith("artist:");
        case "albums": return key.startsWith("album:");
        case "tags": return key.startsWith("tag:");
        case "folder": return key.startsWith("folder:");
        case "incomplete": return key.startsWith("gap:");
        case "more":
            return key.startsWith("genre:")
                || key.startsWith("year:")
                || key.startsWith("albumArtist:")
                || key.startsWith("format:");
        default: return false;
    }
};

/** Whether a sidebar item is the current one (an open playlist counts as "Playlists", and so on). */
const isCurrent = (item: View, view: View): boolean => {
    switch (item.kind) {
        case "playlists": return view.kind === "playlists" || view.kind === "playlist";
        case "tags": return view.kind === "tags" || view.kind === "tag";
        case "artists": return view.kind === "artists" || view.kind === "artist";
        case "albums": return view.kind === "albums" || view.kind === "album";
        case "folder": return view.kind === "folder";
        case "more":
            return view.kind === "more"
                || view.kind === "genres" || view.kind === "genre"
                || view.kind === "years" || view.kind === "year"
                || view.kind === "albumArtists" || view.kind === "albumArtist"
                || view.kind === "formats" || view.kind === "format";
        case "stats": return view.kind === "stats";
        case "incomplete": return view.kind === "incomplete" || view.kind === "gap";
        case "settings": return view.kind === "settings";
        case "system":
            if (item.id === "favorites") {
                return (view.kind === "system" && view.id === "favorites")
                    || view.kind === "favorites"
                    || view.kind === "favoriteTracks";
            }
            return view.kind === "system" && item.id === view.id;
        default: return false;
    }
};

/** Last path segment, falling back to the full path. */
const folderName = (path: string): string => {
    const parts = path.split(/[\\/]/).filter(Boolean);
    return parts.length ? parts[parts.length - 1] : path;
};

/**
 * Left navigation rail: brand, the current library folder + a "change folder"
 * action, a customizable list of views, and Settings pinned at the bottom.
 * On narrow screens (phones) a drawer over the content, opened from the
 * `MobileHeader` or a swipe right, and closed by picking something, tapping
 * beside it or a swipe left.
 */
export const Sidebar = ({
    libraryPath, onChangeLibrary, view, onViewChange, tabHasContent, playingKey, drawerOpen, onOpenDrawer, onCloseDrawer, swipeDrawer,
}: SidebarProps) => {
    const drawer = useRef<HTMLElement>(null);
    const backdrop = useRef<HTMLDivElement>(null);
    useDrawerSwipe(swipeDrawer, drawerOpen, drawer, backdrop, onOpenDrawer, onCloseDrawer);
    const [sidebarNav, setSidebarNav] = useState<SidebarNavEntry[]>(loadSidebarNav);
    const [customizeOpen, setCustomizeOpen] = useState(false);

    const updateNav = useCallback((next: SidebarNavEntry[]) => {
        const normalized = normalizeSidebarNav(next);
        setSidebarNav(normalized);
        saveSidebarNav(normalized);
    }, []);

    const go = (next: View) => {
        onViewChange(next);
        onCloseDrawer();
    };

    const renderItem = (item: SidebarItem) => (
        <button
            key={item.id}
            className={`sidebar-item ${isCurrent(item.view, view) ? "active" : ""}`}
            title={t(item.label)}
            aria-current={isCurrent(item.view, view) ? "page" : undefined}
            onClick={() => go(item.view)}
        >
            <span className="sidebar-icon">{item.icon}</span>
            <span className="sidebar-label">{t(item.label)}</span>
            {playsFrom(item.view, playingKey) && <PlayingMark />}
        </button>
    );

    const rail: ReactNode[] = [];
    let pendingDivider = false;
    for (const entry of sidebarNav) {
        if (entry.kind === "separator") {
            pendingDivider = true;
            continue;
        }
        if (!sidebarTabVisible(entry, tabHasContent)) continue;
        if (pendingDivider && rail.length > 0) {
            rail.push(<div key={`div-${entry.id}`} className="sidebar-divider" />);
        }
        pendingDivider = false;
        rail.push(renderItem(toSidebarItem(entry.id)));
    }

    return (
        <>
        <div ref={backdrop} className={`sidebar-backdrop ${drawerOpen ? "open" : ""}`} onClick={onCloseDrawer} />
        <nav ref={drawer} className={`sidebar ${drawerOpen ? "open" : ""}`}>
            <div className="sidebar-brand">
                <ThemedLogo className="sidebar-logo" />
            </div>

            <button
                className="sidebar-item sidebar-library-btn"
                onClick={() => {
                    onCloseDrawer();
                    onChangeLibrary();
                }}
                title={libraryPath}
            >
                <span className="sidebar-icon"><FolderOpen size={18} /></span>
                <span className="sidebar-library-text">
                    <span className="sidebar-label">{t("nav.changeFolder")}</span>
                    {libraryPath && (
                        <span className="sidebar-folder-name">{folderName(libraryPath)}</span>
                    )}
                </span>
            </button>

            <div className="sidebar-menu-heading">
                <span className="sidebar-menu-heading-label">{t("nav.menu")}</span>
                <button
                    type="button"
                    className="sidebar-menu-gear"
                    title={t("sidebar.customizeTitle")}
                    aria-label={t("sidebar.customizeTitle")}
                    onClick={() => setCustomizeOpen(true)}
                >
                    <Settings2 size={14} />
                </button>
            </div>
            <div className="sidebar-divider" />

            {rail}

            <div className="sidebar-bottom">
                <div className="sidebar-divider" />
                {renderItem(SETTINGS)}
            </div>
        </nav>
        {customizeOpen && (
            <SidebarMenuDialog
                nav={sidebarNav}
                icons={DIALOG_ICONS}
                onChange={updateNav}
                onClose={() => setCustomizeOpen(false)}
            />
        )}
        </>
    );
};

interface MobileSearch {
    query: string;
    placeholder: string;
    onChange: (query: string) => void;
    /** Writing-system filter for the track list; omitted on card pages. */
    scripts?: {
        mask: number;
        available: number;
        onToggle: (bit: number) => void;
        onClear: () => void;
    };
}

interface MobileHeaderProps {
    onOpenDrawer: () => void;
    /** The section on screen ("Library", "Artists", ...). */
    title: string;
    /** Under it: the list's size ("120 tracks · 7 h"), where the page has no heading of its own. */
    summary: string | null;
    /** Collapses the search field when the user leaves this view. */
    viewKey: string;
    /** The page's search (tracks) or filter (cards), opened from the bar. */
    search: MobileSearch | null;
    /** Pages of cards: grid or list, plus shared grid density. */
    layout: {
        value: PlaylistsLayout;
        onChange: (layout: PlaylistsLayout) => void;
        density: GridDensity;
        onDensityChange: (density: GridDensity) => void;
    } | null;
    /** Tracks selected: the bar says how many, with ways to let them go or take them all. */
    selection: { count: number; onClear: () => void; onSelectAll: (() => void) | null } | null;
}

/**
 * Narrow screens only: a bar above the content with the button that opens
 * the sidebar, the section on screen, and what the page has to do with it
 * (its search, its grid or list).
 */
export const MobileHeader = ({ onOpenDrawer, title, summary, viewKey, search, layout, selection }: MobileHeaderProps) => {
    const [searchOpen, setSearchOpen] = useState(false);
    const [scriptsAt, setScriptsAt] = useState<{ x: number; y: number } | null>(null);
    const closeScripts = useCallback(() => setScriptsAt(null), []);
    const scriptMask = search?.scripts?.mask ?? 0;
    const scriptOptions = FILTER_SCRIPTS.filter(
        ({ bit }) => search?.scripts && (search.scripts.available & bit) !== 0,
    );
    // Only while the user opened it — a page change must not keep the field up.
    const searching = search !== null && searchOpen;
    useEffect(() => {
        setSearchOpen(false);
        setScriptsAt(null);
    }, [viewKey]);
    const closeSearch = () => {
        setSearchOpen(false);
        setScriptsAt(null);
        search?.onChange("");
        search?.scripts?.onClear();
    };
    useBackLayer(searching, closeSearch);

    const openScriptsMenu = (e: MouseEvent<HTMLButtonElement>) => {
        const box = e.currentTarget.getBoundingClientRect();
        setScriptsAt(scriptsAt ? null : { x: box.left, y: box.bottom + 4 });
    };

    const scriptEntries: MenuEntry[] | null = search?.scripts && scriptOptions.length > 0
        ? [
            { kind: "label", label: t("scripts.filter") },
            ...scriptOptions.map(({ bit, label }) => ({
                kind: "item" as const,
                label: t(label),
                icon: (scriptMask & bit) !== 0 ? <Check size={16} /> : undefined,
                onSelect: () => search.scripts!.onToggle(bit),
            })),
            ...(scriptMask !== 0
                ? [
                    { kind: "separator" as const },
                    {
                        kind: "item" as const,
                        label: t("scripts.clear"),
                        onSelect: search.scripts.onClear,
                    },
                ]
                : []),
        ]
        : null;

    const scriptsButton = scriptEntries && (
        <button
            className={`mobile-header-menu${scriptMask ? " active" : ""}`}
            aria-haspopup="menu"
            aria-pressed={scriptMask !== 0}
            title={t("scripts.filter")}
            aria-label={t("scripts.filter")}
            onPointerDown={(e) => scriptsAt && e.stopPropagation()}
            onClick={openScriptsMenu}
        >
            <Languages size={20} />
        </button>
    );

    if (selection) {
        return (
            <header className="mobile-header">
                <button className="mobile-header-menu" title={t("selection.clear")} aria-label={t("selection.clear")} onClick={selection.onClear}>
                    <X size={22} />
                </button>
                <div className="mobile-header-text">
                    <span className="mobile-header-title">{t("selection.count", { count: selection.count })}</span>
                </div>
                {selection.onSelectAll && (
                    <button
                        className="mobile-header-menu"
                        title={t("selection.selectAll")}
                        aria-label={t("selection.selectAll")}
                        onClick={selection.onSelectAll}
                    >
                        <CheckCheck size={20} />
                    </button>
                )}
            </header>
        );
    }

    return (
        <header className="mobile-header">
            <button className="mobile-header-menu" title={t("nav.menu")} aria-label={t("nav.menu")} onClick={onOpenDrawer}>
                <Menu size={22} />
            </button>
            {searching && search ? (
                <>
                    {scriptsButton}
                    <SearchInput
                        className="mobile-header-search"
                        value={search.query}
                        placeholder={search.placeholder}
                        autoFocus={searchOpen || search.query !== ""}
                        onChange={search.onChange}
                    />
                    <button className="mobile-header-menu" title={t("common.close")} aria-label={t("common.close")} onClick={closeSearch}>
                        <X size={20} />
                    </button>
                </>
            ) : (
                <>
                    <div className="mobile-header-text">
                        <span className="mobile-header-title">{title}</span>
                        {summary && <span className="mobile-header-summary">{summary}</span>}
                    </div>
                    {scriptsButton}
                    {search && (
                        <button
                            className="mobile-header-menu"
                            title={search.placeholder}
                            aria-label={search.placeholder}
                            onClick={() => setSearchOpen(true)}
                        >
                            <Search size={20} />
                        </button>
                    )}
                    {layout && (
                        <>
                            <LayoutToggle layout={layout.value} onChange={layout.onChange} />
                            <DensityToggle
                                density={layout.density}
                                onChange={layout.onDensityChange}
                                visible={layout.value === "grid"}
                            />
                        </>
                    )}
                </>
            )}
            {scriptsAt && scriptEntries && (
                <ContextMenu x={scriptsAt.x} y={scriptsAt.y} entries={scriptEntries} onClose={closeScripts} />
            )}
        </header>
    );
};
