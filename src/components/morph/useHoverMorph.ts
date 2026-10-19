import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

const EASE = "cubic-bezier(0.32, 0.72, 0, 1)";
const HIDE_DELAY = 180;     // ms, delay before popover closes when mouse leaves
const CLOSED_H = 32;        // px, sliver height when collapsed (matches CSS min-height)
const TOP_DURATION = 500;   // ms, matches --morph in CSS
const HEIGHT_DURATION = 450;
const VIEWPORT_MARGIN = 20;

export type ShownItem<T = any> = {
	key: string;          // App ID - DO NOT nullify on close so exit animation retains content
	data: T;              // App data
	anchorTop: number;    // collapsed top centered at trigger icon
	preferredTop: number; // desired top before viewport clamping
};

type Before = { top: number; height: number; wasOpen: boolean; fullyClosed: boolean };

export function useHoverMorph<T = any>() {
	const ref = useRef<HTMLDivElement>(null);       // popover root element
	const innerRef = useRef<HTMLDivElement>(null);  // inner content wrapper (for measuring natural height)
	const [open, setOpen] = useState(false);
	const [shown, setShown] = useState<ShownItem<T> | null>(null);

	const timer = useRef<number | undefined>(undefined);
	const before = useRef<Before | null>(null);
	const topAnim = useRef<Animation | null>(null);
	const heightAnim = useRef<Animation | null>(null);

	const glideTop = (from: number, to: number) => {
		const el = ref.current;
		if (!el) return;
		topAnim.current?.cancel();
		topAnim.current = el.animate(
			[{ top: `${from}px` }, { top: `${to}px` }],
			{ duration: TOP_DURATION, easing: EASE, fill: "forwards" }
		);
	};

	/** Called on dock icon mouseEnter */
	const show = useCallback((key: string, data: T, trigger: HTMLElement) => {
		window.clearTimeout(timer.current);

		// FIRST: Record visual state BEFORE React renders new content
		const el = ref.current;
		if (el) {
			const r = el.getBoundingClientRect();
			before.current = {
				top: r.top,
				height: r.height,
				wasOpen: el.dataset.open === "true",
				fullyClosed: getComputedStyle(el).opacity === "0"
			};
		}

		const t = trigger.getBoundingClientRect();
		setShown({
			key,
			data,
			anchorTop: t.top + t.height / 2 - CLOSED_H / 2,
			preferredTop: t.top - 16
		});
		setOpen(true);
	}, []);

	const scheduleHide = useCallback(() => {
		window.clearTimeout(timer.current);
		timer.current = window.setTimeout(() => setOpen(false), HIDE_DELAY);
	}, []);

	const cancelHide = useCallback(() => {
		window.clearTimeout(timer.current);
	}, []);

	// LAST + PLAY (A): on appear or app change
	useLayoutEffect(() => {
		const el = ref.current;
		const inner = innerRef.current;
		const b = before.current;
		if (!el || !inner || !shown || !b) return;

		// natural height = content height + borders
		const borders = el.offsetHeight - el.clientHeight;
		const natural = inner.offsetHeight + borders;

		const to = Math.max(
			VIEWPORT_MARGIN,
			Math.min(shown.preferredTop, window.innerHeight - natural - VIEWPORT_MARGIN)
		);

		// From center of icon if fully closed; otherwise from last visual top
		glideTop(b.fullyClosed ? shown.anchorTop : b.top, to);

		heightAnim.current?.cancel();
		heightAnim.current = null;
		if (b.wasOpen && Math.abs(natural - b.height) > 1) {
			heightAnim.current = el.animate(
				[{ height: `${b.height}px` }, { height: `${natural}px` }],
				{ duration: HEIGHT_DURATION, easing: EASE }
			);
		}
	}, [shown]);

	// PLAY (B): on close, smoothly shrink back to anchor top
	useLayoutEffect(() => {
		const el = ref.current;
		if (!el || open || !shown) return;
		heightAnim.current?.cancel();
		heightAnim.current = null;
		glideTop(el.getBoundingClientRect().top, shown.anchorTop);
	}, [open, shown]);

	useEffect(
		() => () => {
			window.clearTimeout(timer.current);
			topAnim.current?.cancel();
			heightAnim.current?.cancel();
		},
		[]
	);

	return { ref, innerRef, open, shown, show, scheduleHide, cancelHide, setOpen };
}

export type HoverMorph = ReturnType<typeof useHoverMorph>;
