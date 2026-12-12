import { X } from "lucide-react";
import { CoverArt } from "../CoverArt";
import { useBackLayer } from "../../hooks/useBackLayer";
import { t } from "../../i18n";
import { onBackdropClick } from "../../utils/dialogBackdrop";
import "./ArtistPickDialog.css";

export type ArtistPickOption = {
	name: string;
	cover: string | null;
	/** Tracks in the library under this artist, if known. */
	trackCount?: number;
};

interface ArtistPickDialogProps {
	options: ArtistPickOption[];
	onPick: (name: string) => void;
	onClose: () => void;
}

/** Compact picker when a track credits several artists — covers + scroll. */
export const ArtistPickDialog = ({ options, onPick, onClose }: ArtistPickDialogProps) => {
	useBackLayer(true, onClose);

	return (
		<div
			className="dialog-backdrop"
			onClick={onBackdropClick(onClose)}
		>
			<div
				className="artist-pick-dialog"
				role="dialog"
				aria-label={t("player.pickArtist")}
				onPointerDown={(e) => e.stopPropagation()}
			>
				<div className="artist-pick-header">
					<h2>{t("player.pickArtist")}</h2>
					<button
						type="button"
						className="artist-pick-close"
						title={t("common.close")}
						onClick={onClose}
					>
						<X size={18} />
					</button>
				</div>
				<div className="artist-pick-list">
					{options.map((option) => (
						<button
							key={option.name}
							type="button"
							className="artist-pick-row"
							onClick={() => onPick(option.name)}
						>
							<CoverArt
								path={option.cover}
								size={44}
								className="artist-pick-cover"
							/>
							<span className="artist-pick-text">
								<span className="artist-pick-name">{option.name}</span>
								{option.trackCount != null && (
									<span className="artist-pick-meta">
										{t("common.tracks", { count: option.trackCount })}
									</span>
								)}
							</span>
						</button>
					))}
				</div>
			</div>
		</div>
	);
};
