import { ChevronUp } from "lucide-react";
import type { RefObject } from "react";
import { t } from "../../i18n";
import "./ScrollToTop.css";

interface ScrollToTopProps {
	visible: boolean;
	/** The scrolling track list. */
	targetRef: RefObject<HTMLElement | null>;
}

/** Floating control that smooth-scrolls the track list back to the top. */
export const ScrollToTop = ({ visible, targetRef }: ScrollToTopProps) => (
	<button
		type="button"
		className={`scroll-to-top${visible ? " is-visible" : ""}`}
		title={t("list.scrollToTop")}
		aria-label={t("list.scrollToTop")}
		tabIndex={visible ? 0 : -1}
		onClick={() => targetRef.current?.scrollTo({ top: 0, behavior: "smooth" })}
	>
		<ChevronUp size={22} />
	</button>
);
