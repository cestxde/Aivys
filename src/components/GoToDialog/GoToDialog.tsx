import { X } from "lucide-react";
import { CoverArt } from "../CoverArt";
import { useBackLayer } from "../../hooks/useBackLayer";
import { t } from "../../i18n";
import type { GoToOption, GoToSection } from "../../hooks/menus/goToEntries";
import { onBackdropClick } from "../../utils/dialogBackdrop";
import "./GoToDialog.css";

interface GoToDialogProps {
	sections: GoToSection[];
	onPick: (option: GoToOption) => void;
	onClose: () => void;
}

/** Categorized destinations for a track (artists, album, year, …). */
export const GoToDialog = ({ sections, onPick, onClose }: GoToDialogProps) => {
	useBackLayer(true, onClose);

	return (
		<div
			className="dialog-backdrop"
			onClick={onBackdropClick(onClose)}
		>
			<div
				className="goto-dialog"
				role="dialog"
				aria-label={t("menu.goTo")}
				onPointerDown={(e) => e.stopPropagation()}
			>
				<div className="goto-dialog-header">
					<h2>{t("menu.goTo")}</h2>
					<button
						type="button"
						className="goto-dialog-close"
						title={t("common.close")}
						onClick={onClose}
					>
						<X size={18} />
					</button>
				</div>
				<div className="goto-dialog-body">
					{sections.map(section => (
						<section key={section.id} className="goto-dialog-section">
							<h3 className="goto-dialog-section-title">{t(section.label)}</h3>
							<div className="goto-dialog-list">
								{section.options.map(option => (
									<button
										key={option.id}
										type="button"
										className="goto-dialog-row"
										onClick={() => onPick(option)}
									>
										{option.cover ? (
											<CoverArt
												path={option.cover}
												size={44}
												className={`goto-dialog-cover ${section.id === "artists" || section.id === "albumArtist" ? "is-round" : ""}`}
											/>
										) : option.icon ? (
											<span className="goto-dialog-icon">{option.icon}</span>
										) : null}
										<span className="goto-dialog-text">
											<span className="goto-dialog-name">{option.label}</span>
											{option.meta && (
												<span className="goto-dialog-meta">{option.meta}</span>
											)}
										</span>
									</button>
								))}
							</div>
						</section>
					))}
				</div>
			</div>
		</div>
	);
};
