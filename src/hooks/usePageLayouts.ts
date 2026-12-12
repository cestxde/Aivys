import { useCallback, useState } from "react";
import type { PlaylistsLayout } from "../components/PlaylistsPage/PlaylistsPage";

/** Collection pages with a grid / list switch. */
export type LayoutPage =
	| "playlists" | "artists" | "albums" | "tags"
	| "genres" | "years" | "albumArtists" | "formats"
	| "favorites";

/** How dense a collection card grid is. */
export type GridDensity = "compact" | "comfortable" | "large";

type Layouts = Record<LayoutPage, PlaylistsLayout>;
type Densities = Record<LayoutPage, GridDensity>;

// Device-local view preferences; a failing storage just means no memory.
const KEY = "aivys.layouts";
const DENSITY_KEY = "aivys.gridDensities";
/** Earlier builds stored one density for every collection page. */
const LEGACY_DENSITY_KEY = "aivys.gridDensity";
// Before layouts were per page, only the playlists page had one.
const LEGACY_KEY = "aivys.playlistsLayout";

const DEFAULTS: Layouts = {
	playlists: "grid", artists: "grid", albums: "grid", tags: "grid",
	genres: "grid", years: "grid", albumArtists: "grid", formats: "grid",
	favorites: "grid",
};
const DEFAULT_DENSITY: GridDensity = "comfortable";
const DENSITY_DEFAULTS: Densities = {
	playlists: DEFAULT_DENSITY,
	artists: DEFAULT_DENSITY,
	albums: DEFAULT_DENSITY,
	tags: DEFAULT_DENSITY,
	genres: DEFAULT_DENSITY,
	years: DEFAULT_DENSITY,
	albumArtists: DEFAULT_DENSITY,
	formats: DEFAULT_DENSITY,
	favorites: DEFAULT_DENSITY,
};

const isDensity = (value: unknown): value is GridDensity =>
	value === "compact" || value === "comfortable" || value === "large";

const load = (): Layouts => {
	try {
		const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Record<string, unknown>>;
		const layouts = { ...DEFAULTS };
		if (localStorage.getItem(LEGACY_KEY) === "list") layouts.playlists = "list";
		for (const page of Object.keys(DEFAULTS) as LayoutPage[]) {
			const value = stored[page];
			if (value === "grid" || value === "list") layouts[page] = value;
		}
		return layouts;
	} catch {
		return DEFAULTS;
	}
};

const loadDensities = (): Densities => {
	try {
		const densities = { ...DENSITY_DEFAULTS };
		const legacy = localStorage.getItem(LEGACY_DENSITY_KEY);
		if (isDensity(legacy)) {
			for (const page of Object.keys(densities) as LayoutPage[]) densities[page] = legacy;
		}
		const stored = JSON.parse(localStorage.getItem(DENSITY_KEY) ?? "{}") as Partial<Record<string, unknown>>;
		for (const page of Object.keys(densities) as LayoutPage[]) {
			const value = stored[page];
			if (isDensity(value)) densities[page] = value;
		}
		return densities;
	} catch {
		return { ...DENSITY_DEFAULTS };
	}
};

/** Grid or list and card density, remembered separately for every collection page. */
export const usePageLayouts = () => {
	const [layouts, setLayouts] = useState<Layouts>(load);
	const [densities, setDensities] = useState<Densities>(loadDensities);

	const setLayout = useCallback((page: LayoutPage, layout: PlaylistsLayout) => {
		setLayouts(prev => {
			const next = { ...prev, [page]: layout };
			try {
				localStorage.setItem(KEY, JSON.stringify(next));
			} catch {
				// Not remembered; fine.
			}
			return next;
		});
	}, []);

	const setGridDensity = useCallback((page: LayoutPage, density: GridDensity) => {
		setDensities(prev => {
			const next = { ...prev, [page]: density };
			try {
				localStorage.setItem(DENSITY_KEY, JSON.stringify(next));
				localStorage.removeItem(LEGACY_DENSITY_KEY);
			} catch {
				// Not remembered; fine.
			}
			return next;
		});
	}, []);

	return { layouts, setLayout, densities, setGridDensity };
};
