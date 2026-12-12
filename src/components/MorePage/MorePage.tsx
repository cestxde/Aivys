import { useMemo, type ReactNode } from "react";
import { Calendar, Disc3, MicVocal, Music2 } from "lucide-react";
import type { TrackGroup } from "../../utils/groups";
import { useRememberedScroll } from "../../hooks/useRemembered";
import { t, type MessageKey } from "../../i18n";
import type { View } from "../../types";
import "../IncompletePage/IncompletePage.css";

type MoreEntry = {
	id: "genres" | "years" | "albumArtists" | "formats";
	view: View;
	label: MessageKey;
	hint: MessageKey;
	icon: ReactNode;
	count: number;
};

interface MorePageProps {
	genres: TrackGroup[];
	years: TrackGroup[];
	decades: TrackGroup[];
	albumArtists: TrackGroup[];
	formats: TrackGroup[];
	onOpen: (view: View) => void;
}

/** Hub of extra browse facets: genres, years, album artists, formats. */
export const MorePage = ({
	genres, years, decades, albumArtists, formats, onOpen,
}: MorePageProps) => {
	const { ref: scrollRef, onScroll } = useRememberedScroll("more");

	const entries = useMemo((): MoreEntry[] => {
		const list: MoreEntry[] = [
			{
				id: "genres",
				view: { kind: "genres" },
				label: "nav.genres",
				hint: "more.genresHint",
				icon: <Music2 size={18} />,
				count: genres.length,
			},
			{
				id: "years",
				view: { kind: "years" },
				label: "nav.years",
				hint: "more.yearsHint",
				icon: <Calendar size={18} />,
				count: decades.length + years.length,
			},
			{
				id: "albumArtists",
				view: { kind: "albumArtists" },
				label: "nav.albumArtists",
				hint: "more.albumArtistsHint",
				icon: <MicVocal size={18} />,
				count: albumArtists.length,
			},
		];
		// One format (e.g. all MP3) — nothing useful to browse.
		if (formats.length > 1) {
			list.push({
				id: "formats",
				view: { kind: "formats" },
				label: "nav.formats",
				hint: "more.formatsHint",
				icon: <Disc3 size={18} />,
				count: formats.length,
			});
		}
		return list;
	}, [genres.length, years.length, decades.length, albumArtists.length, formats.length]);

	return (
		<div className="incomplete-page" ref={scrollRef} onScroll={onScroll}>
			<div className="incomplete-header">
				<h1 className="incomplete-title">{t("nav.more")}</h1>
				<p className="incomplete-lead">{t("more.lead")}</p>
			</div>

			<div className="incomplete-gaps">
				{entries.map(entry => {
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
