import { MicVocal, Disc3, Music2, Calendar, AudioLines } from "lucide-react";
import { PlaylistsPage } from "../components/PlaylistsPage/PlaylistsPage";
import { TagsPage } from "../components/TagsPage/TagsPage";
import { SettingsPage } from "../components/SettingsPage/SettingsPage";
import { StatsPage } from "../components/StatsPage/StatsPage";
import { IncompletePage } from "../components/IncompletePage/IncompletePage";
import { MorePage } from "../components/MorePage/MorePage";
import { CollectionPage } from "../components/CollectionPage/CollectionPage";
import { systemViewTracks, untaggedTracks, UNTAGGED_KEY } from "../utils/views";
import { groupCovers } from "../utils/groups";
import { t } from "../i18n";
import {
	PLAYLISTS_VIEW, MORE_VIEW, countTracks, artistSorts, albumSorts, browseFacetSorts,
	trackCountSections, yearBrowseSections, albumDetail,
} from "./views";
import type { LibraryAppShellProps } from "./libraryShellProps";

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
		goBack,
	} = props;

	switch (listView.kind) {
		case "playlists":
			return (
				<PlaylistsPage
					pinned={pinned}
					onOpenPinned={(id) => showView({ kind: "system", id }, PLAYLISTS_VIEW)}
					onPlayPinned={(id) => playTracks(systemViewTracks(files, id, trackStats.stats), { kind: "system", id })}
					playingPinnedId={playingIn("system")}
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
		default:
			return null;
	}
}
