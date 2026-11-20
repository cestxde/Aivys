import { useCallback, useState, type ComponentType, type CSSProperties } from "react";
import { ArrowUpDown, Check, ChevronDown, Columns2, Columns3, Columns4, LayoutGrid, List, MoreVertical, Plus, Sparkles, Upload } from "lucide-react";
import type { Playlist, SystemView, Track } from "../../types";
import { PlaylistCover } from "../PlaylistCover/PlaylistCover";
import { CardPlayButton, PinnedMark, PlayingMark } from "../CardPlayButton/CardPlayButton";
import { pinnedFirst } from "../../hooks/usePins";
import type { GridDensity } from "../../hooks/usePageLayouts";
import { compareText, t } from "../../i18n";
import { useRememberedScroll, useStoredState } from "../../hooks/useRemembered";
import { ContextMenu, type MenuEntry } from "../ContextMenu/ContextMenu";
import { SearchInput } from "../SearchInput/SearchInput";
import "./PlaylistsPage.css";

export type PlaylistsLayout = "grid" | "list";
export type { GridDensity };

const DENSITIES: GridDensity[] = ["compact", "comfortable", "large"];

const DensityIcon = ({ density }: { density: GridDensity }) => {
	const Icon = density === "compact" ? Columns4 : density === "large" ? Columns2 : Columns3;
	return <Icon size={16} />;
};

/** A built-in playlist pinned above the user's playlists. */
export interface PinnedPlaylist {
    id: SystemView;
    name: string;
    icon: ComponentType<{ size?: number }>;
    /** Tile color. */
    color: string;
    count: number;
}

interface PlaylistsPageProps {
    pinned: PinnedPlaylist[];
    playlists: Playlist[];
    /** Library tracks by relative path, for member covers and counts. */
    tracksByPath: Map<string, Track>;
    /** Evaluated track paths of smart playlists (missing: not known yet). */
    smartPaths: Map<string, string[]>;
    layout: PlaylistsLayout;
    onLayoutChange: (layout: PlaylistsLayout) => void;
    /** Shared card grid density (playlists / artists / albums / tags). */
    density: GridDensity;
    onDensityChange: (density: GridDensity) => void;
    /** The page's filter, held by the app (on phones the top bar hosts it). */
    filter: string;
    onFilterChange: (value: string) => void;
    onOpenPinned: (id: SystemView) => void;
    onPlayPinned: (id: SystemView) => void;
    /** What playback was started from, to highlight it. */
    playingPlaylistId: string | null;
    playingPinnedId: string | null;
    onOpen: (playlist: Playlist) => void;
    onPlay: (playlist: Playlist) => void;
    onOpenMenu: (playlist: Playlist, x: number, y: number) => void;
    /** Pinned to the top of the list. */
    isPinned: (playlist: Playlist) => boolean;
    onCreate: () => void;
    onCreateSmart: () => void;
    /** Import a local M3U/M3U8 as a new manual playlist (desktop only). */
    onImport?: () => void;
}

interface SortChoice {
    id: string;
    reversed: boolean;
}

const isSortChoice = (value: unknown): value is SortChoice =>
    !!value && typeof (value as SortChoice).id === "string" && typeof (value as SortChoice).reversed === "boolean";

interface PlaylistSort {
    id: string;
    label: string;
    compare: (a: Playlist, b: Playlist, tracksOf: (playlist: Playlist) => number) => number;
}

const byName = (a: Playlist, b: Playlist) => compareText(a.name, b.name);

const playlistSorts = (): PlaylistSort[] => [
    { id: "name", label: t("collection.sortName"), compare: (a, b) => byName(a, b) },
    {
        id: "tracks",
        label: t("collection.sortTracks"),
        compare: (a, b, tracksOf) => tracksOf(b) - tracksOf(a) || byName(a, b),
    },
    {
        id: "type",
        label: t("collection.sortType"),
        compare: (a, b) => {
            const rank = (playlist: Playlist) => (playlist.type === "smart" ? 0 : 1);
            return rank(a) - rank(b) || byName(a, b);
        },
    },
    {
        id: "added",
        label: t("collection.sortAdded"),
        compare: (a, b) => b.createdAt - a.createdAt || byName(a, b),
    },
];

const trackCount = (count: number) => t("common.tracks", { count });

/** A playlist's name; a smart playlist is marked with a sparkle. */
const PlaylistName = ({ playlist, playing, pinned }: { playlist: Playlist; playing: boolean; pinned: boolean }) => (
    <>
        {playing && <PlayingMark />}
        {pinned && <PinnedMark />}
        {playlist.type === "smart" && (
            <span className="playlist-smart-mark" title={t("playlist.kindSmart")}>
                <Sparkles size={12} />
            </span>
        )}
        {playlist.name}
    </>
);

/** Grid / list switch shared by the collection pages. */
export const LayoutToggle = ({ layout, onChange }: { layout: PlaylistsLayout; onChange: (layout: PlaylistsLayout) => void }) => (
    <div className="playlists-layout" role="group" aria-label={t("common.layout")}>
        <button
            className={layout === "grid" ? "active" : ""}
            title={t("common.grid")}
            aria-pressed={layout === "grid"}
            onClick={() => onChange("grid")}
        >
            <LayoutGrid size={16} />
        </button>
        <button
            className={layout === "list" ? "active" : ""}
            title={t("common.list")}
            aria-pressed={layout === "list"}
            onClick={() => onChange("list")}
        >
            <List size={16} />
        </button>
    </div>
);

/** Cycles compact → comfortable → large for the shared card grid. */
export const DensityToggle = ({
	density, onChange, visible = true,
}: {
	density: GridDensity;
	onChange: (density: GridDensity) => void;
	/** Hide while the page is in list mode. */
	visible?: boolean;
}) => {
	if (!visible) return null;
	const next = DENSITIES[(DENSITIES.indexOf(density) + 1) % DENSITIES.length];
	return (
		<button
			type="button"
			className="playlists-density"
			title={`${t("common.density")}: ${t(`common.density.${density}`)}`}
			aria-label={`${t("common.density")}: ${t(`common.density.${density}`)}`}
			onClick={() => onChange(next)}
		>
			<DensityIcon density={density} />
		</button>
	);
};

/** Icon tile of a pinned playlist. */
const PinnedCover = ({ item, size }: { item: PinnedPlaylist; size?: number }) => {
    const Icon = item.icon;
    return (
        <div
            className="pinned-cover"
            style={{ "--pinned-color": item.color, width: size, height: size } as CSSProperties}
        >
            <Icon size={size ? Math.round(size * 0.45) : 36} />
        </div>
    );
};

/** All playlists of the library, as a grid of cards or a list, built-in ones first. */
export const PlaylistsPage = ({
    pinned,
    playlists,
    tracksByPath,
    smartPaths,
    layout,
    onLayoutChange,
    density,
    onDensityChange,
    filter,
    onFilterChange,
    onOpenPinned,
    onPlayPinned,
    playingPlaylistId,
    playingPinnedId,
    onOpen,
    onPlay,
    onOpenMenu,
    isPinned,
    onCreate,
    onCreateSmart,
    onImport,
}: PlaylistsPageProps) => {
    const sorts = playlistSorts();
    const [sortChoice, setSortChoice] = useStoredState<SortChoice>(
        "playlists.sort",
        { id: sorts[0].id, reversed: false },
        isSortChoice,
    );
    const [sortMenuAt, setSortMenuAt] = useState<{ x: number; y: number } | null>(null);
    const closeSortMenu = useCallback(() => setSortMenuAt(null), []);
    const { ref: scrollRef, onScroll: onPageScroll } = useRememberedScroll("playlists");

    const sort = sorts.find(option => option.id === sortChoice.id) ?? sorts[0];
    const query = filter.trim().toLowerCase();
    const matches = (name: string) => !query || name.toLowerCase().includes(query);
    const shownPinned = pinned.filter(item => matches(item.name));

    // Smart playlists' members are evaluated by rules; until then they have none.
    const memberPaths = (playlist: Playlist): string[] | null => playlist.type === "smart"
        ? smartPaths.get(playlist.id) ?? null
        : (playlist.items ?? []).map(item => item.path);
    const tracksOf = (playlist: Playlist): number => memberPaths(playlist)?.length ?? 0;
    const memberCovers = (playlist: Playlist): string[] =>
        (memberPaths(playlist) ?? []).flatMap(path => tracksByPath.get(path)?.coverPath ?? []);
    const describe = (playlist: Playlist): string => {
        const paths = memberPaths(playlist);
        return paths ? trackCount(paths.length) : "…";
    };

    const shown = pinnedFirst(
        playlists
            .filter(p => matches(p.name))
            .sort((a, b) => (sortChoice.reversed ? -1 : 1) * sort.compare(a, b, tracksOf)),
        isPinned,
    );

    const chooseSort = (id: string) =>
        setSortChoice({ id, reversed: id === sortChoice.id ? !sortChoice.reversed : false });
    const sortEntries: MenuEntry[] = [
        { kind: "label", label: t("toolbar.sortBy") },
        ...sorts.map((option): MenuEntry => ({
            kind: "item",
            label: option.label,
            icon: option.id === sort.id ? <Check size={16} /> : undefined,
            detail: option.id === sort.id && sortChoice.reversed ? t("collection.reversed") : undefined,
            onSelect: () => chooseSort(option.id),
        })),
    ];

    const actions = (playlist: Playlist) => (
        <>
            <CardPlayButton onPlay={() => onPlay(playlist)} />
            {menuButton(playlist)}
        </>
    );

    const menuButton = (playlist: Playlist) => (
        <button
            className="playlists-menu-button"
            title={t("common.more")}
            aria-haspopup="menu"
            onClick={(e) => {
                e.stopPropagation();
                const box = e.currentTarget.getBoundingClientRect();
                onOpenMenu(playlist, box.right - 200, box.bottom + 2);
            }}
        >
            <MoreVertical size={16} />
        </button>
    );

    const pinnedSection = shownPinned.length > 0 && (layout === "grid" ? (
        <div className="pinned-grid">
            {shownPinned.map(item => (
                <div
                    key={item.id}
                    className={`playlist-card pinned-card card-hover ${item.id === playingPinnedId ? "is-playing" : ""}`}
                    role="button"
                    tabIndex={0}
                    onClick={() => onOpenPinned(item.id)}
                    onKeyDown={(e) => e.key === "Enter" && onOpenPinned(item.id)}
                >
                    <PinnedCover item={item} />
                    <div className="playlist-card-footer">
                        <div className="playlist-card-text">
                            <span className="playlist-card-name">
                                {item.id === playingPinnedId && <PlayingMark />}
                                {item.name}
                            </span>
                            <span className="playlist-card-meta">{trackCount(item.count)}</span>
                        </div>
                        {item.count > 0 && <CardPlayButton onPlay={() => onPlayPinned(item.id)} />}
                    </div>
                </div>
            ))}
        </div>
    ) : (
        <div className="music-grid playlists-list">
            {shownPinned.map(item => (
                <div
                    key={item.id}
                    className={`audio-item playlist-row card-hover ${item.id === playingPinnedId ? "is-playing active" : ""}`}
                    onClick={() => onOpenPinned(item.id)}
                >
                    <PinnedCover item={item} size={48} />
                    <div className="track-main-info">
                        <span className="track-title">
                            {item.id === playingPinnedId && <PlayingMark />}
                            {item.name}
                        </span>
                        <span className="track-artist">{trackCount(item.count)}</span>
                    </div>
                    {item.count > 0 && <CardPlayButton onPlay={() => onPlayPinned(item.id)} />}
                </div>
            ))}
        </div>
    ));

    return (
        <div className="playlists-page" data-density={density} ref={scrollRef} onScroll={onPageScroll}>
            <div className="playlists-toolbar">
                <h1 className="playlists-title">
                    {t("nav.playlists")}
                    <span className="playlists-title-count">{shown.length}</span>
                </h1>
                <SearchInput
                    className="playlists-filter"
                    placeholder={t("playlists.filter")}
                    value={filter}
                    onChange={onFilterChange}
                />
                <button
                    className="sort-button"
                    aria-haspopup="menu"
                    title={t("toolbar.sortBy")}
                    onPointerDown={(e) => sortMenuAt && e.stopPropagation()}
                    onClick={(e) => {
                        const box = e.currentTarget.getBoundingClientRect();
                        setSortMenuAt(sortMenuAt ? null : { x: box.left, y: box.bottom + 4 });
                    }}
                >
                    <ArrowUpDown size={15} />
                    <span className="sort-button-label">{sort.label}</span>
                    <ChevronDown size={14} />
                </button>
                <LayoutToggle layout={layout} onChange={onLayoutChange} />
                <DensityToggle density={density} onChange={onDensityChange} visible={layout === "grid"} />
                <button className="toolbar-button shuffle-button playlists-create" onClick={onCreateSmart}>
                    <Sparkles size={14} /> {t("playlists.newSmart")}
                </button>
                {onImport && (
                    <button className="toolbar-button playlists-create" onClick={onImport}>
                        <Upload size={14} /> {t("import.m3u")}
                    </button>
                )}
                <button className="toolbar-button play-button playlists-create" onClick={onCreate}>
                    <Plus size={14} /> {t("playlists.new")}
                </button>
                {sortMenuAt && <ContextMenu x={sortMenuAt.x} y={sortMenuAt.y} entries={sortEntries} onClose={closeSortMenu} />}
            </div>

            {pinnedSection}

            {shownPinned.length > 0 && (
                <div className="playlists-section-label">
                    {t("playlists.yours")}
                    <span className="playlists-section-count">{shown.length}</span>
                </div>
            )}

            {shown.length === 0 ? (
                <div className="playlists-empty">
                    {playlists.length === 0
                        ? t("playlists.empty")
                        : t("playlists.noMatch")}
                </div>
            ) : layout === "grid" ? (
                <div className="playlists-grid">
                    {shown.map(playlist => (
                        <div
                            key={playlist.id}
                            className={`playlist-card card-hover ${playlist.id === playingPlaylistId ? "is-playing" : ""}`}
                            role="button"
                            tabIndex={0}
                            onClick={() => onOpen(playlist)}
                            onKeyDown={(e) => e.key === "Enter" && onOpen(playlist)}
                            onContextMenu={(e) => {
                                e.preventDefault();
                                onOpenMenu(playlist, e.clientX, e.clientY);
                            }}
                        >
                            <PlaylistCover
                                playlist={playlist}
                                memberCovers={memberCovers(playlist)}
                                size={160}
                                className="playlist-card-cover"
                            />
                            <div className="playlist-card-footer">
                                <div className="playlist-card-text">
                                    <span className="playlist-card-name"><PlaylistName playlist={playlist} playing={playlist.id === playingPlaylistId} pinned={isPinned(playlist)} /></span>
                                    <span className="playlist-card-meta">{describe(playlist)}</span>
                                </div>
                                {actions(playlist)}
                            </div>
                        </div>
                    ))}
                </div>
            ) : (
                <div className="music-grid playlists-list">
                    {shown.map(playlist => (
                        <div
                            key={playlist.id}
                            className={`audio-item playlist-row card-hover ${playlist.id === playingPlaylistId ? "is-playing active" : ""}`}
                            onClick={() => onOpen(playlist)}
                            onContextMenu={(e) => {
                                e.preventDefault();
                                onOpenMenu(playlist, e.clientX, e.clientY);
                            }}
                        >
                            <PlaylistCover
                                playlist={playlist}
                                memberCovers={memberCovers(playlist)}
                                size={48}
                            />
                            <div className="track-main-info">
                                <span className="track-title"><PlaylistName playlist={playlist} playing={playlist.id === playingPlaylistId} pinned={isPinned(playlist)} /></span>
                                <span className="track-artist">{describe(playlist)}</span>
                            </div>
                            {actions(playlist)}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};
