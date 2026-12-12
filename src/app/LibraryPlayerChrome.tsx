import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ContextMenu } from "../components/ContextMenu/ContextMenu";
import { CoverCropDialog } from "../components/CoverCropDialog/CoverCropDialog";
import { MiniPlayer } from "../components/MobilePlayer/MiniPlayer";
import { NowPlaying, PhoneSheet } from "../components/MobilePlayer/NowPlaying";
import { PLAYER_SHEET_EASE, PLAYER_SHEET_MS } from "../components/MobilePlayer/useVerticalPlayerDrag";
import { PlayerBar } from "../components/PlayerBar/PlayerBar";
import { t } from "../i18n";
import { artistKey, groupCovers } from "../utils/groups";
import type { LibraryAppShellProps } from "./libraryShellProps";

export function LibraryDesktopPanel(props: LibraryAppShellProps) {
	const { isPhone, panelTab, setPanelTab, queuePanel, detailPanel, queue, t: translate } = props;
	if (isPhone) return null;

	return (
		<aside className={`track-detail-panel ${panelTab === "queue" ? "overlay" : ""}`}>
			<div className="panel-tabs" role="tablist">
				<button
					role="tab"
					aria-selected={panelTab === "track"}
					className={`panel-tab ${panelTab === "track" ? "active" : ""}`}
					onClick={() => setPanelTab("track")}
				>
					{translate("panel.track")}
				</button>
				<button
					role="tab"
					aria-selected={panelTab === "queue"}
					className={`panel-tab ${panelTab === "queue" ? "active" : ""}`}
					onClick={() => setPanelTab("queue")}
				>
					{translate("queue.next")}
					<span className="panel-tab-count">{Math.max(0, queue.order.length - queue.index - 1)}</span>
				</button>
			</div>
			{panelTab === "queue" ? queuePanel : detailPanel}
		</aside>
	);
}

export function LibraryPlayerChrome(props: LibraryAppShellProps) {
	const {
		isPhone, currentTrack, phoneSelecting, isPlaying, togglePlay, onPrev, onNext, nowPlayingOpen,
		setNowPlayingOpen, queue, trackStats, tags, element, isShuffle, repeatMode, seek, toggleShuffle,
		toggleRepeatMode, sleep, setAddTo, setTagPicker, copyTrackTags, pasteTrackTags, addTrackTags,
		liveClipboardTags, leavePlayer, showView, listView, previousTrack, goToEntries, setMenu, setPhonePanel,
		phonePanel, queuePanel, detailPanel, canOpenArtist, openArtist, volume, setVolume, panelTab, setPanelTab,
		menu, closeMenu, eq, settings, updateSettings, nowPlayingMenu, artistsByKey,
	} = props;

	/** Drag-up from the mini bar: full player as a sheet (`y` = translateY, 0 = open). */
	const [expandSheet, setExpandSheet] = useState<{ y: number; animated: boolean } | null>(null);
	/** After a drag-open, skip `now-playing-in` so the sheet does not restart. */
	const [skipEnter, setSkipEnter] = useState(false);
	const expandTimer = useRef<number | null>(null);
	const expandSheetRef = useRef(expandSheet);
	expandSheetRef.current = expandSheet;
	useEffect(() => () => {
		if (expandTimer.current != null) window.clearTimeout(expandTimer.current);
	}, []);

	const sheetHeight = () => window.innerHeight || 1;

	const onExpandPull = (offset: number, animated: boolean) => {
		const h = sheetHeight();
		// Ignore finger wobble — mounting NowPlaying for a 2px twitch is costly.
		if (offset > 0 && offset < 28 && !expandSheetRef.current) return;
		if (offset <= 0) {
			if (!expandSheetRef.current) return;
			// Cancel settle: slide back down, then unmount.
			setExpandSheet({ y: h, animated });
			if (animated) {
				if (expandTimer.current != null) window.clearTimeout(expandTimer.current);
				expandTimer.current = window.setTimeout(() => {
					expandTimer.current = null;
					setExpandSheet(null);
				}, PLAYER_SHEET_MS);
			} else {
				setExpandSheet(null);
			}
			return;
		}
		if (expandTimer.current != null) {
			window.clearTimeout(expandTimer.current);
			expandTimer.current = null;
		}
		const y = Math.max(0, h - offset);
		const prev = expandSheetRef.current;
		if (prev && prev.y === y && prev.animated === animated) return;
		setExpandSheet({ y, animated });
	};

	const onExpandCommit = () => {
		if (expandTimer.current != null) window.clearTimeout(expandTimer.current);
		setExpandSheet({ y: 0, animated: true });
		setSkipEnter(true);
		setNowPlayingOpen(true);
		expandTimer.current = window.setTimeout(() => {
			expandTimer.current = null;
			// Keep skipEnter until close — flipping it off would replay now-playing-in.
			setExpandSheet(null);
		}, PLAYER_SHEET_MS);
	};

	const sheetStyle: CSSProperties | undefined = expandSheet
		? {
				transform: `translateY(${expandSheet.y}px)`,
				transition: expandSheet.animated
					? `transform ${PLAYER_SHEET_MS}ms ${PLAYER_SHEET_EASE}`
					: "none",
			}
		: undefined;

	const openNowPlayingMenu = (x: number, y: number) => {
		if (!currentTrack) return;
		setMenu({
			x,
			y,
			entries: nowPlayingMenu(currentTrack, isPhone ? leavePlayer : undefined),
		});
	};

	return (
		<>
			{isPhone ? (
				<>
					{currentTrack && !phoneSelecting && (
						<MiniPlayer
							track={currentTrack}
							isPlaying={isPlaying}
							onTogglePlay={togglePlay}
							onPrev={onPrev}
							onNext={onNext}
							onOpen={() => setNowPlayingOpen(true)}
							expandEnabled={!nowPlayingOpen && !phonePanel}
							onExpandPull={onExpandPull}
							onExpandCommit={onExpandCommit}
						/>
					)}
					{currentTrack && (nowPlayingOpen || expandSheet) && (
						<NowPlaying
							track={currentTrack}
							previous={queue.order.length > 1 ? queue.order[(queue.index - 1 + queue.order.length) % queue.order.length] : null}
							next={queue.order.length > 1 ? queue.order[(queue.index + 1) % queue.order.length] : null}
							stats={trackStats.stats[currentTrack.relPath] ?? null}
							tagsById={tags.byId}
							element={element}
							isPlaying={isPlaying}
							isShuffle={isShuffle}
							repeatMode={repeatMode}
							upcoming={Math.max(0, queue.order.length - queue.index - 1)}
							onClose={() => {
								setExpandSheet(null);
								setSkipEnter(false);
								setNowPlayingOpen(false);
							}}
							sheetStyle={sheetStyle}
							collapseEnabled={nowPlayingOpen && !expandSheet}
							skipEnter={skipEnter || !!expandSheet}
							onTogglePlay={togglePlay}
							onPrev={onPrev}
							onNext={onNext}
							onSeek={seek}
							onToggleShuffle={toggleShuffle}
							onToggleRepeat={toggleRepeatMode}
							onToggleFavorite={trackStats.toggleFavorite}
							onAddTo={(track) => setAddTo([track])}
							onEditTags={(track) => setTagPicker([track])}
							onCopyTags={copyTrackTags}
							onPasteTags={(track) => pasteTrackTags([track])}
							onAddTags={(track) => addTrackTags([track])}
							hasTagClipboard={liveClipboardTags().length > 0}
							onOpenTag={(target) => {
								leavePlayer();
								showView({ kind: "tag", id: target.id }, listView);
							}}
							onRemoveTag={(track, target) => trackStats.setTrackTag([track], target.id, false)}
							onSwipePrevious={previousTrack}
							sleepTimer={sleep.timer}
							onSleepTimerChange={sleep.setTimer}
							transitionMode={settings.transitionMode}
							delayMs={settings.delayMs}
							crossfadeSec={settings.crossfadeSec}
							onTransitionModeChange={(mode) => updateSettings({ transitionMode: mode })}
							onDelayMsChange={(ms) => updateSettings({ delayMs: ms })}
							onCrossfadeSecChange={(sec) => updateSettings({ crossfadeSec: sec })}
							eq={eq}
							canGoTo={goToEntries(currentTrack, true).length > 0}
							onOpenGoTo={(track, x, y) => setMenu({
								x,
								y,
								entries: goToEntries(track, true)
									.filter(entry => entry.kind !== "separator")
									.map(entry => entry.kind === "item" ? {
										...entry,
										onSelect: () => {
											leavePlayer();
											entry.onSelect();
										},
									} : entry),
							})}
							onOpenTrackMenu={openNowPlayingMenu}
							onOpenQueue={() => setPhonePanel("queue")}
							onOpenDetails={() => setPhonePanel("track")}
							canOpenArtist={canOpenArtist}
							onOpenArtist={(name) => {
								leavePlayer();
								openArtist(name);
							}}
							artistInfo={(name) => {
								const group = artistsByKey.get(artistKey(name));
								if (!group) return null;
								return {
									cover: groupCovers(group, 1)[0] ?? null,
									trackCount: group.tracks.length,
								};
							}}
						/>
					)}
					{phonePanel && (
						<PhoneSheet
							title={phonePanel === "queue" ? t("player.queue") : t("panel.track")}
							onBack={() => setPhonePanel(null)}
						>
							{phonePanel === "queue" ? queuePanel : detailPanel}
						</PhoneSheet>
					)}
				</>
			) : (
				<PlayerBar
					currentTrack={currentTrack ?? null}
					canOpenArtist={canOpenArtist}
					onOpenArtist={openArtist}
					isPlaying={isPlaying}
					volume={volume}
					onTogglePlay={togglePlay}
					onVolumeChange={setVolume}
					onPrev={onPrev}
					onNext={onNext}
					element={element}
					onSeek={seek}
					isShuffle={isShuffle}
					repeatMode={repeatMode}
					onToggleShuffle={toggleShuffle}
					queueOpen={panelTab === "queue"}
					sleepTimer={sleep.timer}
					onSleepTimerChange={sleep.setTimer}
					transitionMode={settings.transitionMode}
					delayMs={settings.delayMs}
					crossfadeSec={settings.crossfadeSec}
					onTransitionModeChange={(mode) => updateSettings({ transitionMode: mode })}
					onDelayMsChange={(ms) => updateSettings({ delayMs: ms })}
					onCrossfadeSecChange={(sec) => updateSettings({ crossfadeSec: sec })}
					eq={eq}
					onToggleQueue={() => setPanelTab(panelTab === "queue" ? "track" : "queue")}
					onToggleRepeat={toggleRepeatMode}
				/>
			)}

			{menu && (
				<ContextMenu x={menu.x} y={menu.y} entries={menu.entries} onClose={closeMenu} />
			)}

			<CoverCropDialog />
		</>
	);
}
