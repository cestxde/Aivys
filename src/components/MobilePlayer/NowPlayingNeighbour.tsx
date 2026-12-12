import type { Track } from "../../types";
import { displayArtists, displayTitle } from "../../utils/track";
import { CoverArt } from "../CoverArt";
import { Marquee } from "../PlayerBar/Marquee";

export const NowPlayingNeighbour = ({ track, side }: { track: Track | null; side: "previous" | "next" }) => (
	<div className={`now-playing-panel neighbour ${side}`} aria-hidden>
		{track && (
			<>
				<div className="now-playing-cover-wrap">
					<CoverArt path={track.coverPath} size={320} className="now-playing-cover" />
				</div>
				<div className="now-playing-heading">
					<h2 className="now-playing-title">
						<Marquee text={displayTitle(track)} className="now-playing-title-marquee" />
					</h2>
					<div className="now-playing-artist">
						<Marquee text={displayArtists(track)} className="now-playing-artist-marquee" />
					</div>
				</div>
			</>
		)}
	</div>
);
