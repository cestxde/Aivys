import { Pause, Play, SkipBack, SkipForward } from "lucide-react";
import type { CSSProperties } from "react";
import type { Track } from "../../types";
import { displayArtists, displayTitle } from "../../utils/track";
import { CoverArt } from "../CoverArt";
import { Marquee } from "../PlayerBar/Marquee";
import { TrackCrossfade } from "../TrackCrossfade/TrackCrossfade";
import { useCoverColor } from "../../hooks/useCoverColor";
import { rgbCss } from "../../utils/coverColor";
import { t } from "../../i18n";
import "./MobilePlayer.css";
import { useVerticalPlayerDrag } from "./useVerticalPlayerDrag";

interface MiniPlayerProps {
    track: Track;
    isPlaying: boolean;
    onTogglePlay: () => void;
    onPrev: () => void;
    onNext: () => void;
    /** Tap (or a settled expand) opens the full-screen player. */
    onOpen: () => void;
    /** False while the full player covers this bar. */
    expandEnabled?: boolean;
    /**
     * Drag-up pull in px (how far the sheet has been drawn). `animated` while
     * the sheet settles closed on cancel. The mini bar itself does not move.
     */
    onExpandPull?: (offset: number, animated: boolean) => void;
    /** Threshold reached — finish sliding the sheet open. */
    onExpandCommit?: () => void;
}

/**
 * Phones: the player as a bar at the bottom, over the end of the list (which
 * scrolls on under it). A tap or a drag-up opens the full player as a sheet
 * that slides over this bar (the bar stays put).
 */
export const MiniPlayer = ({
    track,
    isPlaying,
    onTogglePlay,
    onPrev,
    onNext,
    onOpen,
    expandEnabled = true,
    onExpandPull,
    onExpandCommit,
}: MiniPlayerProps) => {
    const artist = displayArtists(track);
    const tint = useCoverColor(track.coverPath);
    const expand = useVerticalPlayerDrag({
        commitAxis: "up",
        onCommit: () => (onExpandCommit ?? onOpen)(),
        ignore: ".mini-player-button",
        enabled: expandEnabled,
        visual: "external",
        onOffsetChange: onExpandPull,
    });
    const tintStyle = {
        // No cover: a dull gray wash, not the bright accent.
        "--cover-tint": tint ? rgbCss(tint) : "var(--border)",
    } as CSSProperties;
    return (
        <div
            className="mini-player"
            role="button"
            tabIndex={0}
            onClick={onOpen}
            onKeyDown={(e) => e.key === "Enter" && onOpen()}
            style={tintStyle}
            {...expand.handlers}
        >
            <TrackCrossfade contentKey={track.path} className="mini-player-crossfade">
                <>
                    <CoverArt path={track.coverPath} size={44} className="mini-player-cover" />
                    <div className="mini-player-text">
                        <Marquee text={displayTitle(track)} className="mini-player-title" />
                        {artist && <span className="mini-player-artist">{artist}</span>}
                    </div>
                </>
            </TrackCrossfade>
            {/* The buttons act; a tap anywhere else opens the full player. */}
            <div className="mini-player-buttons" onClick={(e) => e.stopPropagation()}>
                <button className="mini-player-button" title={t("player.previous")} onClick={onPrev}>
                    <SkipBack size={22} fill="currentColor" />
                </button>
                <button className="mini-player-button" title={isPlaying ? t("player.pause") : t("player.play")} onClick={onTogglePlay}>
                    {isPlaying ? <Pause size={24} fill="currentColor" /> : <Play size={24} fill="currentColor" />}
                </button>
                <button className="mini-player-button" title={t("player.next")} onClick={onNext}>
                    <SkipForward size={22} fill="currentColor" />
                </button>
            </div>
        </div>
    );
};
