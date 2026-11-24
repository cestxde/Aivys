import type { Track } from "../types";
import { fileNameFromTags, sanitizeFileName } from "./fileName";
import { displayArtists, displayTitle } from "./track";
import { buildFolderM3u8, m3uFileName } from "./m3u";

export interface FolderExportFile {
    source: string;
    fileName: string;
}

export interface FolderExportPlan {
    folderName: string;
    files: FolderExportFile[];
    playlistFileName: string;
    playlistContents: string;
}

/** Extension of `name`, including the leading dot (or ""). */
const extensionOf = (name: string): string => {
    const i = name.lastIndexOf(".");
    return i > 0 ? name.slice(i) : "";
};

const stemOf = (name: string): string => {
    const i = name.lastIndexOf(".");
    return i > 0 ? name.slice(0, i) : name;
};

/** Unique basename among `used`, appending ` (2)` … before the extension. */
const uniqueName = (name: string, used: Set<string>): string => {
    if (!used.has(name.toLowerCase())) {
        used.add(name.toLowerCase());
        return name;
    }
    const stem = stemOf(name);
    const ext = extensionOf(name);
    let n = 2;
    while (used.has(`${stem} (${n})${ext}`.toLowerCase())) n += 1;
    const next = `${stem} (${n})${ext}`;
    used.add(next.toLowerCase());
    return next;
};

/** Display title for an M3U EXTINF line. */
const extInfTitle = (track: Track): string => {
    const title = displayTitle(track);
    const artists = displayArtists(track);
    return artists ? `${artists} - ${title}` : title;
};

/**
 * Plan a numbered folder export: `01 - Artist - Title.ext`, plus a relative
 * M3U8 so other players keep playlist order.
 */
export const planFolderExport = (tracks: Track[], name: string): FolderExportPlan => {
    const folderName = sanitizeFileName(name) || "playlist";
    const width = Math.max(2, String(tracks.length).length);
    const used = new Set<string>();
    const files: FolderExportFile[] = [];
    const m3uEntries: { duration: number; title: string; fileName: string }[] = [];

    tracks.forEach((track, index) => {
        const fromTags = fileNameFromTags(track);
        const fallback = sanitizeFileName(track.name) || `track${index + 1}${extensionOf(track.name)}`;
        const body = fromTags || fallback;
        const numbered = `${String(index + 1).padStart(width, "0")} - ${body}`;
        const fileName = uniqueName(numbered, used);
        files.push({ source: track.path, fileName });
        m3uEntries.push({ duration: track.duration, title: extInfTitle(track), fileName });
    });

    return {
        folderName,
        files,
        playlistFileName: m3uFileName(folderName),
        playlistContents: buildFolderM3u8(m3uEntries),
    };
};
