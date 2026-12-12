export interface Track {
    path: string;
    // Path relative to the library root ("/"-separated); the key for .aivys data
    relPath: string;
    // Display name (file name), kept for backwards compatibility with existing UI
    name: string;
    // Core musical metadata read from the file tags
    title: string | null;
    artists: string[];
    album: string | null;
    albumArtist: string | null;
    trackNumber: number | null;
    // How many tracks the album (or its disc) has, by the tags ("4/12").
    trackTotal: number | null;
    discNumber: number | null;
    year: number | null;
    genre: string[];
    // Technical info
    duration: number;      // seconds
    bitrate: number | null;
    sampleRate: number | null;
    format: string | null; // e.g. "mp3", "flac"

    // Path to the extracted cover art file in the app data cache, if any.
    coverPath: string | null;

    // Timestamps (unix seconds).
    // dateCreated is the stable "date added" that must NOT change when metadata is edited.
    dateCreated: number;
    // Technical file mtime, used only for cache invalidation on rescan.
    fileMtime: number;
    // When the user last changed metadata through the app (0 = never).
    metadataModifiedAt: number;
    // File size in bytes.
    fileSize: number;
    // The artist tags as written, for display ("A & B"); `artists` are the
    // separate artists split from them, for grouping.
    artistLine: string;
    // Artists of this track left out of the artist list (met too rarely).
    unlistedArtists: string[];
    // Writing systems in title/artists/album (bitmask; see utils/scripts.ts).
    scripts: number;
}

/** Per-track state derived from the .aivys event journals (get_track_stats). */
export interface TrackStats {
    playCount: number;
    lastPlayedAt: number | null;
    // 1-5, null = unrated
    rating: number | null;
    favorite: boolean;
    favoritedAt: number | null;
    // Assigned user tag ids
    tags: string[];
    // Artists linked by hand (not from file tags)
    linkedArtists: string[];
    // Hide from library tab and/or everywhere except Hidden + manual playlists
    hidden: "library" | "everywhere" | null;
    hiddenAt: number | null;
}

export const EMPTY_STATS: TrackStats = {
    playCount: 0,
    lastPlayedAt: null,
    rating: null,
    favorite: false,
    favoritedAt: null,
    tags: [],
    linkedArtists: [],
    hidden: null,
    hiddenAt: null,
};

/** How a search result matched: as typed, via transliteration/keyboard layout, or with typos. */
export type MatchKind = 'exact' | 'translit' | 'fuzzy';

export interface SearchHit {
    relPath: string;
    kind: MatchKind;
}

/** A user-defined colored tag (tags.json); assignments are in TrackStats.tags. */
export interface UserTag {
    id: string;
    name: string;
    // "#rrggbb"
    color: string;
    /** Categories the tag is shown in; none (or missing) for "no category". */
    categoryIds?: string[];
    /** Other tags also assigned when this one is; not removed with it. */
    implies?: string[];
    createdAt: number;
    updatedAt: number;
}

/** A named group of user tags ("Genre", "Mood"), in the user's order. */
export interface TagCategory {
    id: string;
    name: string;
    position: number;
    createdAt: number;
    updatedAt: number;
}

/** Built-in list views. */
export type SystemView = 'library' | 'favorites' | 'recentlyPlayed' | 'mostPlayed' | 'hidden';

/** A metadata gap on the Incomplete page. */
export type IncompleteGap = 'noArtist' | 'noTitle' | 'noAlbum' | 'noCover' | 'noTags';

/** Entities that can be favorited (tracks stay in track_state). */
export type FavoriteKind =
    | 'playlist'
    | 'album'
    | 'artist'
    | 'tag'
    | 'genre'
    | 'year'
    | 'albumArtist'
    | 'folder';

/** What the main track list shows. */
export type View =
    | { kind: 'system'; id: SystemView }
    | { kind: 'playlists' }
    | { kind: 'playlist'; id: string }
    | { kind: 'tags' }
    | { kind: 'tag'; id: string }
    | { kind: 'artists' }
    | { kind: 'artist'; id: string }
    | { kind: 'albums' }
    | { kind: 'album'; id: string }
    // `id` is the "/"-separated folder path, "" for the library root.
    | { kind: 'folder'; id: string }
    /** Hub of extra browse facets (genres, years, …). */
    | { kind: 'more' }
    | { kind: 'genres' }
    | { kind: 'genre'; id: string }
    | { kind: 'years' }
    /** Calendar year (`"2014"`), decade (`"2010s"`), or unknown. */
    | { kind: 'year'; id: string }
    | { kind: 'albumArtists' }
    | { kind: 'albumArtist'; id: string }
    | { kind: 'formats' }
    | { kind: 'format'; id: string }
    | { kind: 'incomplete' }
    | { kind: 'gap'; id: IncompleteGap }
    /** Favorites hub category: favorited artists / albums / … (not tracks). */
    | { kind: 'favorites'; id: FavoriteKind }
    /** Flat list of favorited tracks (playlists shortcut + hub “Tracks”). */
    | { kind: 'favoriteTracks' }
    | { kind: 'stats' }
    | { kind: 'settings' };

/** How artist tags are split into artists (`.aivys/library.json` → `artists`). */
export interface ArtistRules {
    // Off: every tag value is one artist.
    enabled: boolean;
    // Separators; a word ("feat.") splits only as a separate word.
    splitOn: string[];
    // Names never split, e.g. "AC/DC".
    keepWhole: string[];
    // Decide by the whole library: artists never met apart stay together,
    // and only those on at least `minTracks` tracks (or leading one) are listed.
    smartGrouping: boolean;
    minTracks: number;
}

/** What `resolve_conflicts` did with sync-conflict copies in `.aivys/`. */
export interface ConflictReport {
    merged: string[];
    skipped: string[];
    deviceIdRegenerated: boolean;
}

/** Views that list the tracks of an artist, album or folder. */
export type GroupView = Extract<View, { kind: 'artist' | 'album' | 'folder' }>;

export interface SortSpec {
    field: string;
    dir: 'asc' | 'desc';
}

export interface PlaylistItem {
    id: string;
    path: string;
    addedAt: number;
}

/** Smart-playlist condition (see docs/aivys-format.md §8.4.3). */
export interface Condition {
    field: string;
    op: string;
    value: string | number | boolean | (string | number)[];
}

export interface SmartRules {
    match: 'all' | 'any';
    conditions: Condition[];
    sort?: SortSpec;
    limit?: number | null;
}

/** A playlist as returned by the backend (removed items already hidden). */
export interface Playlist {
    id: string;
    name: string;
    type: 'manual' | 'smart';
    sort?: SortSpec;
    items?: PlaylistItem[];
    rules?: SmartRules;
    createdAt: number;
    updatedAt: number;
    // Written by a newer app version: show, but do not edit.
    readOnly: boolean;
    // Absolute path of the custom cover image, if any.
    coverPath: string | null;
}

/** One row of the track list; `itemId` is set for manual-playlist entries. */
export interface ListRow {
    key: string;
    track: Track;
    itemId?: string;
}

export type SortOrder = 'name' | 'artist' | 'album' | 'date' | 'duration' | 'manual';

export type RepeatMode = 'none' | 'all' | 'one';

/** How the player joins one track to the next. */
export type TransitionMode = 'gapless' | 'crossfade';

export interface PlayerSettings {
    volume: number;
    isShuffle: boolean;
    repeatMode: RepeatMode;
    lastPath: string;
    // Recently opened library folders, most recent first.
    recentPaths: string[];
    /** Gapless (optional delay) or crossfade between tracks. */
    transitionMode: TransitionMode;
    /** Exact silence after a track ends in gapless mode (ms). */
    delayMs: number;
    /** Crossfade overlap length (seconds). */
    crossfadeSec: number;
}

export const DEFAULT_SETTINGS: PlayerSettings = {
    volume: 0.5,
    isShuffle: false,
    repeatMode: 'none',
    lastPath: '',
    recentPaths: [],
    transitionMode: 'gapless',
    delayMs: 0,
    crossfadeSec: 3,
};

/** Maximum number of recent folders to remember. */
export const MAX_RECENT_PATHS = 5;

/** Push `path` to the front of the recent list (deduped, capped). */
export const addRecentPath = (recent: string[], path: string): string[] => {
    const rest = recent.filter(p => p !== path);
    return [path, ...rest].slice(0, MAX_RECENT_PATHS);
};

/** Remove `path` from the recent list. */
export const removeRecentPath = (recent: string[], path: string): string[] => {
    return recent.filter(p => p !== path);
};