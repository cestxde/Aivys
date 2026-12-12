import { useMemo, type ReactNode } from "react";
import {
	Calendar, Disc3, Folder, Heart, ListMusic, MicVocal, Music2, Tag,
} from "lucide-react";
import { useRememberedScroll, useStoredState } from "../../hooks/useRemembered";
import { t, type MessageKey } from "../../i18n";
import type { FavoriteKind, View } from "../../types";
import "../IncompletePage/IncompletePage.css";

type FavEntry = {
	id: string;
	view: View;
	label: MessageKey;
	hint: MessageKey;
	icon: ReactNode;
	count: number;
};

interface FavoritesPageProps {
	trackCount: number;
	counts: Partial<Record<FavoriteKind, number>>;
	onOpen: (view: View) => void;
}

/** Hub of favorited categories: tracks, artists, albums, … */
export const FavoritesPage = ({ trackCount, counts, onOpen }: FavoritesPageProps) => {
	const { ref: scrollRef, onScroll } = useRememberedScroll("favorites-hub");
	const [showEmpty, setShowEmpty] = useStoredState(
		"favorites.showEmpty",
		false,
		(value): value is boolean => typeof value === "boolean",
	);

	const entries = useMemo((): FavEntry[] => [
		{
			id: "tracks",
			view: { kind: "favoriteTracks" },
			label: "favorites.tracks",
			hint: "favorites.tracksHint",
			icon: <Heart size={18} />,
			count: trackCount,
		},
		{
			id: "artists",
			view: { kind: "favorites", id: "artist" },
			label: "nav.artists",
			hint: "favorites.artistsHint",
			icon: <MicVocal size={18} />,
			count: counts.artist ?? 0,
		},
		{
			id: "albums",
			view: { kind: "favorites", id: "album" },
			label: "nav.albums",
			hint: "favorites.albumsHint",
			icon: <Disc3 size={18} />,
			count: counts.album ?? 0,
		},
		{
			id: "playlists",
			view: { kind: "favorites", id: "playlist" },
			label: "nav.playlists",
			hint: "favorites.playlistsHint",
			icon: <ListMusic size={18} />,
			count: counts.playlist ?? 0,
		},
		{
			id: "tags",
			view: { kind: "favorites", id: "tag" },
			label: "nav.tags",
			hint: "favorites.tagsHint",
			icon: <Tag size={18} />,
			count: counts.tag ?? 0,
		},
		{
			id: "genres",
			view: { kind: "favorites", id: "genre" },
			label: "nav.genres",
			hint: "favorites.genresHint",
			icon: <Music2 size={18} />,
			count: counts.genre ?? 0,
		},
		{
			id: "years",
			view: { kind: "favorites", id: "year" },
			label: "nav.years",
			hint: "favorites.yearsHint",
			icon: <Calendar size={18} />,
			count: counts.year ?? 0,
		},
		{
			id: "albumArtists",
			view: { kind: "favorites", id: "albumArtist" },
			label: "nav.albumArtists",
			hint: "favorites.albumArtistsHint",
			icon: <MicVocal size={18} />,
			count: counts.albumArtist ?? 0,
		},
		{
			id: "folders",
			view: { kind: "favorites", id: "folder" },
			label: "nav.folders",
			hint: "favorites.foldersHint",
			icon: <Folder size={18} />,
			count: counts.folder ?? 0,
		},
	], [trackCount, counts]);

	const visible = showEmpty ? entries : entries.filter(entry => entry.count > 0);
	const any = entries.some(entry => entry.count > 0);

	return (
		<div className="incomplete-page" ref={scrollRef} onScroll={onScroll}>
			<div className="incomplete-header">
				<h1 className="incomplete-title">{t("nav.favorites")}</h1>
				<p className="incomplete-lead">{t(any ? "favorites.lead" : "favorites.empty")}</p>
				<label className="incomplete-toggle">
					<input
						type="checkbox"
						checked={showEmpty}
						onChange={e => setShowEmpty(e.target.checked)}
					/>
					{t("favorites.showEmpty")}
				</label>
			</div>

			<div className="incomplete-gaps">
				{visible.map(entry => {
					const body = (
						<>
							<span className="incomplete-gap-icon">{entry.icon}</span>
							<span className="incomplete-gap-text">
								<span className="incomplete-gap-title">{t(entry.label)}</span>
								<span className="incomplete-gap-hint">{t(entry.hint)}</span>
							</span>
							<span className="incomplete-gap-count">{entry.count.toLocaleString()}</span>
						</>
					);
					return entry.count > 0 ? (
						<button
							key={entry.id}
							type="button"
							className="incomplete-gap"
							onClick={() => onOpen(entry.view)}
						>
							{body}
						</button>
					) : (
						<div key={entry.id} className="incomplete-gap is-empty">
							{body}
						</div>
					);
				})}
			</div>
		</div>
	);
};
