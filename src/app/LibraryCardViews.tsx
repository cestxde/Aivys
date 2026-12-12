import { useMemo, type ComponentType } from "react";
import { MicVocal, Disc3, Music2, Calendar, AudioLines, Folder, ListMusic, Tag } from "lucide-react";
import { PlaylistsPage } from "../components/PlaylistsPage/PlaylistsPage";
import { TagsPage } from "../components/TagsPage/TagsPage";
import { SettingsPage } from "../components/SettingsPage/SettingsPage";
import { StatsPage } from "../components/StatsPage/StatsPage";
import { IncompletePage } from "../components/IncompletePage/IncompletePage";
import { MorePage } from "../components/MorePage/MorePage";
import { FavoritesPage } from "../components/FavoritesPage/FavoritesPage";
import { CollectionPage } from "../components/CollectionPage/CollectionPage";
import { systemViewTracks, untaggedTracks, UNTAGGED_KEY, tagTracks } from "../utils/views";
import { folderTracks, groupCovers, type TrackGroup } from "../utils/groups";
import { t, type MessageKey } from "../i18n";
import {
	PLAYLISTS_VIEW, MORE_VIEW, FAVORITES_HUB, lastSegment, countTracks, artistSorts, albumSorts, browseFacetSorts,
	favoriteEntitySorts, trackCountSections, yearBrowseSections, albumDetail,
} from "./views";
import type { FavoriteKind, Playlist, View } from "../types";
import type { LibraryAppShellProps } from "./libraryShellProps";

const FAVORITE_TITLE: Record<FavoriteKind, MessageKey> = {
	artist: "nav.artists",
	album: "nav.albums",
	genre: "nav.genres",
	year: "nav.years",
	albumArtist: "nav.albumArtists",
	playlist: "nav.playlists",
	tag: "nav.tags",
	folder: "nav.folders",
};

const FAVORITE_ICON: Record<FavoriteKind, ComponentType<{ size?: number }>> = {
	artist: MicVocal,
	album: Disc3,
	genre: Music2,
	year: Calendar,
	albumArtist: MicVocal,
	playlist: ListMusic,
	tag: Tag,
	folder: Folder,
};

export function LibraryCardViews(props: LibraryAppShellProps) {
	const {
		listView, pinned, showView, playTracks, files, trackStats, playingIn, playlists, tracksByPath,
		smartPaths, layouts, setLayout, densities, setGridDensity, playlistsFilter, setPlaylistsFilter, playlistMenu, setMenu, pins,
		createPlaylist, openEditor, m3uDesktop, importM3uPlaylist, tags, tagCounts, tagsFilter, setTagsFilter,
		tracksOfTag, untaggedCount, moveTag, categoryMenu, setTagDialog, setCategoryDialog, rescan, clearRecent,
		checkConflicts, theme, setTheme, settings, goToPicker, artistsByKey, listedArtists, artistsFilter,
		setArtistsFilter, albums, albumsFilter, setAlbumsFilter, tagMenu,
		genres, genresFilter, setGenresFilter, years, decades, yearsFilter, setYearsFilter,
		albumArtists, albumArtistsFilter, setAlbumArtistsFilter, formats, formatsFilter, setFormatsFilter,
		goBack, favorites, favoritesFilter, setFavoritesFilter,
	} = props;

	const favoriteTrackCount = systemViewTracks(files, "favorites", trackStats.stats).length;

	const playlistTracks = (playlist: Playlist): TrackGroup["tracks"] => {
		if (playlist.type === "manual") {
			return (playlist.items ?? []).flatMap(item => tracksByPath.get(item.path) ?? []);
		}
		return (smartPaths.get(playlist.id) ?? []).flatMap(path => tracksByPath.get(path) ?? []);
	};

	const favoriteGroups = useMemo(() => {
		const of = (kind: FavoriteKind): TrackGroup[] => {
			const items = favorites.ofKind(kind);
			const byKey = (groups: TrackGroup[]) => {
				const map = new Map(groups.map(group => [group.key, group]));
				return items.flatMap(item => {
					const group = map.get(item.key);
					return group ? [group] : [];
				});
			};
			switch (kind) {
				case "artist":
					return items.flatMap(item => {
						const group = artistsByKey.get(item.key);
						return group ? [group] : [];
					});
				case "album":
					return byKey(albums);
				case "genre":
					return byKey(genres);
				case "year":
					return byKey([...decades, ...years]);
				case "albumArtist":
					return byKey(albumArtists);
				case "folder":
					return items.flatMap(item => {
						const tracks = folderTracks(files, item.key);
						if (tracks.length === 0) return [];
						const name = item.key ? lastSegment(item.key) : lastSegment(settings.lastPath);
						return [{
							key: item.key,
							name,
							subtitle: null,
							year: null,
							tracks,
							listed: true,
						} satisfies TrackGroup];
					});
				case "playlist":
					return items.flatMap(item => {
						const playlist = playlists.playlists.find(entry => entry.id === item.key);
						if (!playlist) return [];
						return [{
							key: playlist.id,
							name: playlist.name,
							subtitle: null,
							year: null,
							tracks: playlistTracks(playlist),
							listed: true,
							cover: playlist.coverPath ?? undefined,
						} satisfies TrackGroup];
					});
				case "tag":
					return items.flatMap(item => {
						const tag = tags.tags.find(entry => entry.id === item.key);
						if (!tag) return [];
						return [{
							key: tag.id,
							name: tag.name,
							subtitle: null,
							year: null,
							tracks: tagTracks(files, tag.id, trackStats.stats),
							listed: true,
						} satisfies TrackGroup];
					});
			}
		};
		return of;
	}, [
		favorites, artistsByKey, albums, genres, decades, years, albumArtists, files,
		settings.lastPath, playlists.playlists, tracksByPath, smartPaths, tags.tags, trackStats.stats,
	]);

	/** Only entities that still exist in the library (not tombstoned keys). */
	const favoriteCounts = useMemo(() => {
		const kinds: FavoriteKind[] = [
			"artist", "album", "playlist", "tag", "genre", "year", "albumArtist", "folder",
		];
		const counts: Partial<Record<FavoriteKind, number>> = {};
		for (const kind of kinds) {
			const n = favoriteGroups(kind).length;
			if (n > 0) counts[kind] = n;
		}
		return counts;
	}, [favoriteGroups]);

	if (listView.kind === "system" && listView.id === "favorites") {
		return (
			<FavoritesPage
				trackCount={favoriteTrackCount}
				counts={favoriteCounts}
				onOpen={(view) => showView(view, FAVORITES_HUB)}
			/>
		);
	}

	switch (listView.kind) {
		case "playlists":
			return (
				<PlaylistsPage
					pinned={pinned}
					onOpenPinned={(id) => showView(
						id === "favorites" ? { kind: "favoriteTracks" } : { kind: "system", id },
						PLAYLISTS_VIEW,
					)}
					onPlayPinned={(id) => playTracks(
						systemViewTracks(files, id, trackStats.stats),
						id === "favorites" ? { kind: "favoriteTracks" } : { kind: "system", id },
					)}
					playingPinnedId={
						props.playingKey === "favoriteTracks" ? "favorites" : playingIn("system")
					}
					playingPlaylistId={playingIn("playlist")}
					playlists={playlists.playlists}
					tracksByPath={tracksByPath}
					smartPaths={smartPaths}
					layout={layouts.playlists}
					onLayoutChange={(layout) => setLayout("playlists", layout)}
					density={densities.playlists}
					onDensityChange={(density) => setGridDensity("playlists", density)}
					filter={playlistsFilter}
					onFilterChange={setPlaylistsFilter}
					onOpen={(target) => showView({ kind: "playlist", id: target.id })}
					onPlay={props.playPlaylist}
					onOpenMenu={(target, x, y) => setMenu({ x, y, entries: playlistMenu(target) })}
					isPinned={(target) => pins.isPinned("playlist", target.id)}
					onCreate={createPlaylist}
					onCreateSmart={() => openEditor(null)}
					onImport={m3uDesktop ? () => void importM3uPlaylist() : undefined}
				/>
			);
		case "tags":
			return (
				<TagsPage
					tags={tags.tags}
					categories={tags.categories}
					counts={tagCounts}
					layout={layouts.tags}
					onLayoutChange={(layout) => setLayout("tags", layout)}
					density={densities.tags}
					onDensityChange={(density) => setGridDensity("tags", density)}
					filter={tagsFilter}
					onFilterChange={setTagsFilter}
					onOpen={(target) => showView({ kind: "tag", id: target.id })}
					onPlay={(target) => playTracks(tracksOfTag(target), { kind: "tag", id: target.id })}
					untaggedCount={untaggedCount}
					onOpenUntagged={() => showView({ kind: "tag", id: UNTAGGED_KEY })}
					onPlayUntagged={() => playTracks(untaggedTracks(files, trackStats.stats), { kind: "tag", id: UNTAGGED_KEY })}
					playingId={playingIn("tag")}
					onOpenMenu={(target, x, y) => setMenu({ x, y, entries: tagMenu(target) })}
					isPinned={(target) => pins.isPinned("tag", target.id)}
					onCreate={(category) => setTagDialog({ tag: null, categoryIds: category ? [category.id] : [] })}
					onCreateCategory={() => setCategoryDialog({ category: null })}
					onRenameCategory={(category) => setCategoryDialog({ category })}
					onMoveTag={moveTag}
					onOpenCategoryMenu={(target, x, y) => setMenu({ x, y, entries: categoryMenu(target) })}
				/>
			);
		case "settings":
			return (
				<SettingsPage
					theme={theme}
					onThemeChange={setTheme}
					libraryPath={settings.lastPath}
					otherRecentCount={settings.recentPaths.filter(p => p !== settings.lastPath).length}
					onChangeFolder={goToPicker}
					onRescan={rescan}
					onClearRecent={clearRecent}
					onCheckConflicts={checkConflicts}
				/>
			);
		case "stats":
			return (
				<StatsPage
					files={files}
					stats={trackStats.stats}
					artistCover={(key) => {
						const group = artistsByKey.get(key);
						return group ? groupCovers(group, 1)[0] : null;
					}}
					onPlayTrack={(track, queue) => props.playFrom("stats", track, queue)}
					onOpenArtist={(key) => showView({ kind: "artist", id: key }, { kind: "stats" })}
					onOpenView={(view) => showView(view)}
				/>
			);
		case "incomplete":
			return (
				<IncompletePage
					files={files}
					stats={trackStats.stats}
					onOpenGap={(gap) => showView({ kind: "gap", id: gap }, { kind: "incomplete" })}
				/>
			);
		case "more":
			return (
				<MorePage
					genres={genres}
					years={years}
					decades={decades}
					albumArtists={albumArtists}
					formats={formats}
					onOpen={(view) => showView(view, MORE_VIEW)}
				/>
			);
		case "artists":
			return (
				<CollectionPage
					memoryKey="artists"
					sorts={artistSorts()}
					sections={trackCountSections()}
					title={t("nav.artists")}
					groups={listedArtists}
					icon={MicVocal}
					round
					describe={(group) => [countTracks(group.tracks.length), group.subtitle].filter(Boolean).join(" · ")}
					emptyText={t("collection.noArtists")}
					filterPlaceholder={t("collection.filterArtists")}
					noMatchText={t("collection.noMatchArtists")}
					layout={layouts.artists}
					onLayoutChange={(layout) => setLayout("artists", layout)}
					density={densities.artists}
					onDensityChange={(density) => setGridDensity("artists", density)}
					filter={artistsFilter}
					onFilterChange={setArtistsFilter}
					onOpen={(group) => showView({ kind: "artist", id: group.key })}
					onPlay={(group) => playTracks(group.tracks, { kind: "artist", id: group.key })}
					playingKey={playingIn("artist")}
					onOpenMenu={(group, x, y) =>
						setMenu({ x, y, entries: props.groupMenu(group, { kind: "artist", id: group.key }) })}
					isPinned={(group) => pins.isPinned("artist", group.key)}
				/>
			);
		case "albums":
			return (
				<CollectionPage
					memoryKey="albums"
					sorts={albumSorts()}
					sections={trackCountSections()}
					title={t("nav.albums")}
					groups={albums}
					icon={Disc3}
					describe={(group) => [group.subtitle ?? t("common.unknownArtist"), group.year].filter(Boolean).join(" · ")}
					detail={albumDetail}
					emptyText={t("collection.noAlbums")}
					filterPlaceholder={t("collection.filterAlbums")}
					noMatchText={t("collection.noMatchAlbums")}
					layout={layouts.albums}
					onLayoutChange={(layout) => setLayout("albums", layout)}
					density={densities.albums}
					onDensityChange={(density) => setGridDensity("albums", density)}
					filter={albumsFilter}
					onFilterChange={setAlbumsFilter}
					onOpen={(group) => showView({ kind: "album", id: group.key })}
					onPlay={(group) => playTracks(group.tracks, { kind: "album", id: group.key })}
					playingKey={playingIn("album")}
					onOpenMenu={(group, x, y) =>
						setMenu({ x, y, entries: props.groupMenu(group, { kind: "album", id: group.key }) })}
					isPinned={(group) => pins.isPinned("album", group.key)}
					onCreate={() => props.setAlbumEditor({ tracks: [], mode: "create" })}
					createLabel={t("album.new")}
				/>
			);
		case "genres":
			return (
				<CollectionPage
					memoryKey="genres"
					sorts={browseFacetSorts()}
					sections={trackCountSections()}
					title={t("nav.genres")}
					groups={genres}
					icon={Music2}
					describe={(group) => countTracks(group.tracks.length)}
					emptyText={t("collection.noGenres")}
					filterPlaceholder={t("collection.filterGenres")}
					noMatchText={t("collection.noMatchGenres")}
					layout={layouts.genres}
					onLayoutChange={(layout) => setLayout("genres", layout)}
					density={densities.genres}
					onDensityChange={(density) => setGridDensity("genres", density)}
					filter={genresFilter}
					onFilterChange={setGenresFilter}
					onOpen={(group) => showView({ kind: "genre", id: group.key }, { kind: "genres" })}
					onPlay={(group) => playTracks(group.tracks, { kind: "genre", id: group.key })}
					playingKey={playingIn("genre")}
					onOpenMenu={(group, x, y) =>
						setMenu({ x, y, entries: props.groupMenu(group, { kind: "genre", id: group.key }) })}
					isPinned={() => false}
					onBack={goBack}
					backTitle={t("nav.more")}
				/>
			);
		case "years":
			return (
				<CollectionPage
					memoryKey="years"
					sorts={browseFacetSorts()}
					sections={yearBrowseSections()}
					title={t("nav.years")}
					groups={[...decades, ...years]}
					icon={Calendar}
					describe={(group) => countTracks(group.tracks.length)}
					emptyText={t("collection.noYears")}
					filterPlaceholder={t("collection.filterYears")}
					noMatchText={t("collection.noMatchYears")}
					layout={layouts.years}
					onLayoutChange={(layout) => setLayout("years", layout)}
					density={densities.years}
					onDensityChange={(density) => setGridDensity("years", density)}
					filter={yearsFilter}
					onFilterChange={setYearsFilter}
					onOpen={(group) => showView({ kind: "year", id: group.key }, { kind: "years" })}
					onPlay={(group) => playTracks(group.tracks, { kind: "year", id: group.key })}
					playingKey={playingIn("year")}
					onOpenMenu={(group, x, y) =>
						setMenu({ x, y, entries: props.groupMenu(group, { kind: "year", id: group.key }) })}
					isPinned={() => false}
					onBack={goBack}
					backTitle={t("nav.more")}
				/>
			);
		case "albumArtists":
			return (
				<CollectionPage
					memoryKey="albumArtists"
					sorts={browseFacetSorts()}
					sections={trackCountSections()}
					title={t("nav.albumArtists")}
					groups={albumArtists}
					icon={MicVocal}
					round
					describe={(group) => countTracks(group.tracks.length)}
					emptyText={t("collection.noAlbumArtists")}
					filterPlaceholder={t("collection.filterAlbumArtists")}
					noMatchText={t("collection.noMatchAlbumArtists")}
					layout={layouts.albumArtists}
					onLayoutChange={(layout) => setLayout("albumArtists", layout)}
					density={densities.albumArtists}
					onDensityChange={(density) => setGridDensity("albumArtists", density)}
					filter={albumArtistsFilter}
					onFilterChange={setAlbumArtistsFilter}
					onOpen={(group) => showView({ kind: "albumArtist", id: group.key }, { kind: "albumArtists" })}
					onPlay={(group) => playTracks(group.tracks, { kind: "albumArtist", id: group.key })}
					playingKey={playingIn("albumArtist")}
					onOpenMenu={(group, x, y) =>
						setMenu({ x, y, entries: props.groupMenu(group, { kind: "albumArtist", id: group.key }) })}
					isPinned={() => false}
					onBack={goBack}
					backTitle={t("nav.more")}
				/>
			);
		case "formats":
			return (
				<CollectionPage
					memoryKey="formats"
					sorts={browseFacetSorts()}
					sections={trackCountSections()}
					title={t("nav.formats")}
					groups={formats}
					icon={AudioLines}
					describe={(group) => countTracks(group.tracks.length)}
					emptyText={t("collection.noFormats")}
					filterPlaceholder={t("collection.filterFormats")}
					noMatchText={t("collection.noMatchFormats")}
					layout={layouts.formats}
					onLayoutChange={(layout) => setLayout("formats", layout)}
					density={densities.formats}
					onDensityChange={(density) => setGridDensity("formats", density)}
					filter={formatsFilter}
					onFilterChange={setFormatsFilter}
					onOpen={(group) => showView({ kind: "format", id: group.key }, { kind: "formats" })}
					onPlay={(group) => playTracks(group.tracks, { kind: "format", id: group.key })}
					playingKey={playingIn("format")}
					onOpenMenu={(group, x, y) =>
						setMenu({ x, y, entries: props.groupMenu(group, { kind: "format", id: group.key }) })}
					isPinned={() => false}
					onBack={goBack}
					backTitle={t("nav.more")}
				/>
			);
		case "favorites": {
			const kind = listView.id;
			const category: View = { kind: "favorites", id: kind };
			const openView = (group: TrackGroup): View => {
				switch (kind) {
					case "artist": return { kind: "artist", id: group.key };
					case "album": return { kind: "album", id: group.key };
					case "genre": return { kind: "genre", id: group.key };
					case "year": return { kind: "year", id: group.key };
					case "albumArtist": return { kind: "albumArtist", id: group.key };
					case "folder": return { kind: "folder", id: group.key };
					case "playlist": return { kind: "playlist", id: group.key };
					case "tag": return { kind: "tag", id: group.key };
				}
			};
			return (
				<CollectionPage
					memoryKey={`favorites-${kind}`}
					sorts={favoriteEntitySorts(key => favorites.favoritedAt(kind, key))}
					title={t(FAVORITE_TITLE[kind])}
					groups={favoriteGroups(kind)}
					icon={FAVORITE_ICON[kind]}
					round={kind === "artist" || kind === "albumArtist"}
					describe={(group) => {
						if (kind === "album") {
							return [group.subtitle ?? t("common.unknownArtist"), group.year].filter(Boolean).join(" · ");
						}
						return countTracks(group.tracks.length);
					}}
					detail={kind === "album" ? albumDetail : undefined}
					emptyText={t("favorites.noItems")}
					filterPlaceholder={t("toolbar.search")}
					noMatchText={t("favorites.noItems")}
					layout={layouts.favorites}
					onLayoutChange={(layout) => setLayout("favorites", layout)}
					density={densities.favorites}
					onDensityChange={(density) => setGridDensity("favorites", density)}
					filter={favoritesFilter}
					onFilterChange={setFavoritesFilter}
					onOpen={(group) => showView(openView(group), category)}
					onPlay={(group) => {
						if (kind === "playlist") {
							const playlist = playlists.playlists.find(entry => entry.id === group.key);
							if (playlist) void props.playPlaylist(playlist);
							return;
						}
						playTracks(group.tracks, openView(group));
					}}
					playingKey={
						kind === "playlist" ? playingIn("playlist")
							: kind === "tag" ? playingIn("tag")
								: playingIn(kind)
					}
					onOpenMenu={(group, x, y) => {
						if (kind === "playlist") {
							const playlist = playlists.playlists.find(entry => entry.id === group.key);
							if (playlist) setMenu({ x, y, entries: playlistMenu(playlist) });
							return;
						}
						if (kind === "tag") {
							const tag = tags.tags.find(entry => entry.id === group.key);
							if (tag) setMenu({ x, y, entries: tagMenu(tag) });
							return;
						}
						setMenu({ x, y, entries: props.groupMenu(group, openView(group)) });
					}}
					isPinned={() => false}
					onBack={goBack}
					backTitle={t("nav.favorites")}
				/>
			);
		}
		default:
			return null;
	}
}
