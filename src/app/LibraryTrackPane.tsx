import { useRef } from "react";
import { ArrowLeft, MicVocal, Disc3, Folder, PencilLine, Play, Shuffle, Music2, Calendar, AudioLines } from "lucide-react";
import { TagHeader } from "../components/TagHeader/TagHeader";
import { UntaggedHeader } from "../components/UntaggedHeader/UntaggedHeader";
import { GapHeader } from "../components/GapHeader/GapHeader";
import { GroupHeader, FolderGrid } from "../components/GroupHeader/GroupHeader";
import { PlaylistHeader } from "../components/PlaylistHeader/PlaylistHeader";
import "../components/PlaylistHeader/PlaylistHeader.css";
import { SelectionBar } from "../components/SelectionBar/SelectionBar";
import { Toolbar } from "../components/ToolBar/ToolBar";
import { AlbumStrip } from "../components/AlbumStrip/AlbumStrip";
import { TrackList } from "../components/TrackList/TrackList";
import { ScrollToTop } from "../components/ScrollToTop/ScrollToTop";
import { useHeaderCollapse } from "../hooks/useHeaderCollapse";
import { UNTAGGED_KEY } from "../utils/views";
import { albumEditorSeedFromGroup } from "../utils/albumEditor";
import { groupCovers, folderTracks } from "../utils/groups";
import { androidStorage } from "../utils/androidStorage";
import { t } from "../i18n";
import { SYSTEM_TITLES, lastSegment, folderCrumbs } from "../app/views";
import type { FavoriteKind } from "../types";
import type { LibraryAppShellProps } from "./libraryShellProps";

export function LibraryTrackPane(props: LibraryAppShellProps) {
	const {
		listView, currentTag, viewRows, goBack, setTagDialog, deleteTag, m3uDesktop, exportMenuEntries,
		displayFiles, currentGroup, settingCover, coverEntries, backTo, settings, showView,
		playlist, missingCount, renamingId, setRenamingId, playlists, openEditor, pasteCover, applyCoverToTracks,
		selectedRows, selectedTracks, manualPlaylist, clearSelection, playFrom, viewKey,
		removeRowsFromPlaylist, deleteSelected, selectAll, searchQuery, setSearchQuery, scriptMask, availableScripts,
		toggleScript, setScriptMask, viewSort, defaultLabel, handleSortChange, listDisplay, viewSorts, sortScope,
		rowSection, isSearching, sortLocked, handleShuffleView, handlePlayAll, listRef, onListScroll, isFiltering,
		artistAlbums, playingIn, playTracks, groupMenu, files, currentSubfolders, activePath, looseFromIndex,
		rowHint, albumNumber, emptyText, selectedKeys, selectRow, selectSpan, selectionMenu, trackMenu, setMenu, setAddTo,
		setTagPicker, setEditing, setAlbumEditor, isPhone, favorites,
	} = props;

	const entityFavorite = (kind: FavoriteKind, key: string) => {
		const on = favorites.isFavorite(kind, key);
		return {
			on,
			onToggle: () => void favorites.setFavorite(kind, key, !on),
		};
	};

	// The main Library page only has a small title — collapsing it gains nothing.
	const collapseEnabled = !(listView.kind === "system" && listView.id === "library");
	const chromeRef = useRef<HTMLDivElement>(null);
	const { compact, showScrollTop } = useHeaderCollapse(
		listRef,
		`${viewKey}|${searchQuery}|${scriptMask}|${displayFiles.length}`,
		collapseEnabled,
		{ phone: isPhone, chromeRef },
	);

	return (
		<>
			<div
				ref={chromeRef}
				className={`detail-chrome${compact ? " is-compact" : ""}${collapseEnabled ? "" : " no-collapse"}`}
			>
			<div className="detail-header">
				{currentTag && (
					<TagHeader
						tag={currentTag}
						rows={viewRows}
						onBack={goBack}
						onEdit={() => setTagDialog({ tag: currentTag })}
						onDelete={() => deleteTag(currentTag)}
						exportEntries={m3uDesktop ? exportMenuEntries(displayFiles, currentTag.name) : undefined}
						favorite={entityFavorite("tag", currentTag.id)}
					/>
				)}

				{listView.kind === "tag" && listView.id === UNTAGGED_KEY && (
					<UntaggedHeader
						rows={viewRows}
						onBack={goBack}
						exportEntries={m3uDesktop ? exportMenuEntries(displayFiles, t("tags.untagged")) : undefined}
					/>
				)}

				{listView.kind === "gap" && (
					<GapHeader gap={listView.id} rows={viewRows} onBack={goBack} />
				)}

				{currentGroup && listView.kind === "artist" && (
					<GroupHeader
						kind={t("group.artist")}
						icon={MicVocal}
						round
						title={currentGroup.name}
						details={[currentGroup.subtitle]}
						covers={groupCovers(currentGroup, 1)}
						rows={viewRows}
						backTitle={t("group.allArtists")}
						onBack={goBack}
						favorite={entityFavorite("artist", currentGroup.key)}
						exportEntries={exportMenuEntries(displayFiles, currentGroup.name)}
						coverActions={coverEntries("artist", currentGroup)}
						loading={settingCover?.kind === "artist" && settingCover.key === currentGroup.key}
					/>
				)}
				{currentGroup && listView.kind === "album" && (
					<GroupHeader
						kind={t("group.album")}
						icon={Disc3}
						title={currentGroup.name}
						details={[currentGroup.subtitle, currentGroup.year != null ? String(currentGroup.year) : null]}
						trackTotal={currentGroup.total}
						covers={groupCovers(currentGroup, 1)}
						rows={viewRows}
						backTitle={t("group.allAlbums")}
						onBack={goBack}
						favorite={entityFavorite("album", currentGroup.key)}
						actions={[
							{
								kind: "item",
								label: t("album.edit"),
								icon: <PencilLine size={16} />,
								onSelect: () => setAlbumEditor({
									tracks: currentGroup.tracks,
									mode: "edit",
									seed: albumEditorSeedFromGroup(currentGroup),
								}),
							},
						]}
						exportEntries={exportMenuEntries(displayFiles, currentGroup.name)}
						coverActions={coverEntries("album", currentGroup)}
						loading={settingCover?.kind === "album" && settingCover.key === currentGroup.key}
					/>
				)}
				{currentGroup && listView.kind === "folder" && (
					<GroupHeader
						kind={t("group.folder")}
						icon={Folder}
						title={currentGroup.name}
						covers={groupCovers(currentGroup)}
						rows={viewRows}
						crumbs={listView.id ? folderCrumbs(listView.id, lastSegment(settings.lastPath), showView).slice(0, -1) : undefined}
						backTitle={t("group.parentFolder")}
						onBack={listView.id || backTo ? goBack : undefined}
						favorite={listView.id ? entityFavorite("folder", listView.id) : undefined}
						exportEntries={exportMenuEntries(displayFiles, currentGroup.name)}
					/>
				)}
				{currentGroup && listView.kind === "genre" && (
					<GroupHeader
						kind={t("group.genre")}
						icon={Music2}
						title={currentGroup.name}
						details={[currentGroup.subtitle]}
						covers={groupCovers(currentGroup)}
						rows={viewRows}
						backTitle={t("group.allGenres")}
						onBack={goBack}
						favorite={entityFavorite("genre", currentGroup.key)}
						exportEntries={exportMenuEntries(displayFiles, currentGroup.name)}
					/>
				)}
				{currentGroup && listView.kind === "year" && (
					<GroupHeader
						kind={t("group.year")}
						icon={Calendar}
						title={currentGroup.name}
						details={[currentGroup.subtitle]}
						covers={groupCovers(currentGroup)}
						rows={viewRows}
						backTitle={t("group.allYears")}
						onBack={goBack}
						favorite={entityFavorite("year", currentGroup.key)}
						exportEntries={exportMenuEntries(displayFiles, currentGroup.name)}
					/>
				)}
				{currentGroup && listView.kind === "albumArtist" && (
					<GroupHeader
						kind={t("group.albumArtist")}
						icon={MicVocal}
						round
						title={currentGroup.name}
						details={[currentGroup.subtitle]}
						covers={groupCovers(currentGroup, 1)}
						rows={viewRows}
						backTitle={t("group.allAlbumArtists")}
						onBack={goBack}
						favorite={entityFavorite("albumArtist", currentGroup.key)}
						exportEntries={exportMenuEntries(displayFiles, currentGroup.name)}
					/>
				)}
				{currentGroup && listView.kind === "format" && (
					<GroupHeader
						kind={t("group.format")}
						icon={AudioLines}
						title={currentGroup.name}
						details={[currentGroup.subtitle]}
						covers={groupCovers(currentGroup)}
						rows={viewRows}
						backTitle={t("group.allFormats")}
						onBack={goBack}
						exportEntries={exportMenuEntries(displayFiles, currentGroup.name)}
					/>
				)}

				{playlist && (
					<PlaylistHeader
						key={playlist.id}
						playlist={playlist}
						rows={viewRows}
						missingCount={missingCount}
						startRenaming={renamingId === playlist.id}
						onBack={goBack}
						onRename={(name) => {
							setRenamingId(null);
							playlists.rename(playlist.id, name);
						}}
						onDelete={() => props.deletePlaylist(playlist)}
						onEditRules={() => openEditor(playlist)}
						onSetCover={(data) => playlists.setCover(playlist.id, data)}
						onClearCover={() => playlists.clearCover(playlist.id)}
						onPasteCover={androidStorage ? undefined : () => pasteCover(data => playlists.setCover(playlist.id, data))}
						onApplyCoverToTracks={playlist.coverPath && viewRows.length > 0
							? (onBusy) => applyCoverToTracks(
								viewRows.map(row => row.track),
								playlist.coverPath!,
								onBusy,
							)
							: undefined}
						exportEntries={m3uDesktop ? exportMenuEntries(displayFiles, playlist.name) : undefined}
						favorite={entityFavorite("playlist", playlist.id)}
					/>
				)}

				{listView.kind === "system" && (
					<div className="view-heading">
						<h1 className="view-heading-title">{t(SYSTEM_TITLES[listView.id])}</h1>
						<span className="view-heading-summary">{props.viewSummary}</span>
					</div>
				)}

				{listView.kind === "favoriteTracks" && (
					<div className="view-heading">
						{backTo && (
							<button type="button" className="playlist-back" title={t("common.back")} onClick={goBack}>
								<ArrowLeft size={18} />
							</button>
						)}
						<h1 className="view-heading-title">{t("favorites.tracks")}</h1>
						<span className="view-heading-summary">{props.viewSummary}</span>
					</div>
				)}

				{collapseEnabled && selectedRows.length === 0 && (
					<div className="detail-header-transport">
						<button
							type="button"
							onClick={handleShuffleView}
							className="toolbar-button toolbar-icon-button shuffle-button"
							title={t("toolbar.shuffleAll")}
							aria-label={t("toolbar.shuffleAll")}
							tabIndex={compact ? 0 : -1}
						>
							<Shuffle size={18} />
						</button>
						<button
							type="button"
							onClick={handlePlayAll}
							className="toolbar-button toolbar-icon-button play-button"
							title={t("common.playAll")}
							aria-label={t("common.playAll")}
							tabIndex={compact ? 0 : -1}
						>
							<Play size={18} fill="currentColor" />
						</button>
					</div>
				)}
			</div>

			{selectedRows.length > 0 ? (
				<SelectionBar
					count={selectedRows.length}
					canSelectMore={selectedRows.length < props.displayRows.length}
					onPlay={() => playFrom(viewKey, selectedTracks[0], selectedTracks)}
					onAddTo={() => setAddTo(selectedTracks)}
					onTags={() => setTagPicker(selectedTracks)}
					onEdit={() => setEditing(selectedTracks)}
					onMore={(x, y) => setMenu({ x, y, entries: selectionMenu() })}
					onRemoveFromPlaylist={manualPlaylist ? () => {
						removeRowsFromPlaylist(selectedRows);
						clearSelection();
					} : undefined}
					onDelete={deleteSelected}
					onSelectAll={selectAll}
					onClear={clearSelection}
				/>
			) : (
				<Toolbar
					searchQuery={searchQuery}
					onSearchChange={setSearchQuery}
					scriptMask={scriptMask}
					availableScripts={availableScripts}
					onToggleScript={toggleScript}
					onClearScripts={() => setScriptMask(0)}
					sort={viewSort}
					defaultLabel={defaultLabel}
					onSortChange={handleSortChange}
					display={listDisplay}
					onDisplayChange={(display) => viewSorts.setDisplay(sortScope ?? "playlist", display)}
					showHints={viewSorts.showHints}
					onShowHintsChange={viewSorts.setShowHints}
					canGroup={rowSection !== null}
					sortDisabled={isSearching || sortLocked}
					onShuffleAll={handleShuffleView}
					onPlayAll={handlePlayAll}
				/>
			)}
			</div>

			<div className="track-list-region">
				<div className="track-list-wrapper" ref={listRef} onScroll={onListScroll}>
					{!isFiltering && artistAlbums.length > 0 && (
						<AlbumStrip
							albums={artistAlbums}
							playingKey={playingIn("album")}
							onOpen={(album) => showView({ kind: "album", id: album.key }, listView)}
							onPlay={(album) => playTracks(album.tracks, { kind: "album", id: album.key })}
							onOpenMenu={(album, x, y) =>
								setMenu({ x, y, entries: groupMenu(album, { kind: "album", id: album.key }) })}
						/>
					)}
					{!isFiltering && currentSubfolders.length > 0 && (
						<FolderGrid
							folders={currentSubfolders}
							onOpen={(folder) => showView({ kind: "folder", id: folder.key })}
							onPlay={(folder) => playTracks(folderTracks(files, folder.key), { kind: "folder", id: folder.key })}
							playingKey={playingIn("folder")}
							onOpenMenu={(folder, x, y) => setMenu({
								x,
								y,
								entries: groupMenu(
									{ ...folder, tracks: folderTracks(files, folder.key) },
									{ kind: "folder", id: folder.key },
								),
							})}
						/>
					)}
					<TrackList
						key={`${viewKey}:${viewSort.field}:${viewSort.dir}:${listDisplay}`}
						rows={props.displayRows}
						activePath={activePath}
						looseFromIndex={looseFromIndex}
						sectionOf={!isSearching && listDisplay === "sections" ? rowSection : null}
						hintOf={!isSearching && listDisplay === "inline" && viewSorts.showHints ? rowHint : null}
						numberOf={!isSearching && viewSort.field === "default" ? albumNumber : null}
						emptyText={emptyText}
						onPlay={(track) => {
							clearSelection();
							playFrom(viewKey, track, displayFiles);
						}}
						selected={selectedKeys}
						onSelect={selectRow}
						onSelectSpan={selectSpan}
						onOpenMenu={(row, x, y) => {
							// Multi-select: ⋮ on a selected row opens the selection menu.
							// Never clear the selection here — that left phone select mode
							// half-broken after a row menu action.
							if (selectedRows.length > 1 && selectedKeys.has(row.key)) {
								setMenu({ x, y, entries: selectionMenu() });
								return;
							}
							setMenu({ x, y, entries: trackMenu(row) });
						}}
						onReorder={manualPlaylist && viewSort.field === "default" && !isFiltering
							? (itemIds) => playlists.reorder(
								manualPlaylist.id,
								viewSort.dir === "desc" ? [...itemIds].reverse() : itemIds,
							)
							: undefined}
					/>
				</div>
				<ScrollToTop visible={showScrollTop} targetRef={listRef} />
			</div>
		</>
	);
}
