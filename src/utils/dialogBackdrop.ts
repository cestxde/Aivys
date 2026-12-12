import type { MouseEvent } from "react";

/**
 * Dismiss a dialog when the backdrop itself is clicked.
 * Use click (not pointerdown): closing on pointerdown unmounts the overlay
 * before the browser delivers click/pointerup, which on phones activates
 * whatever control was under the finger.
 */
export const onBackdropClick = (
	onClose: () => void,
	enabled: boolean = true,
) => (e: MouseEvent<HTMLElement>) => {
	if (!enabled || e.target !== e.currentTarget) return;
	onClose();
};
