import type { ReactNode } from "react";
import type { useHoverMorph } from "./useHoverMorph";
import "./AppHoverPopover.css";

type Props<T = any> = {
	morph: ReturnType<typeof useHoverMorph<T>>;
	header: ReactNode;
	children: ReactNode;
	onMouseEnter?: () => void;
	onMouseLeave?: () => void;
};

export function AppHoverPopover<T = any>({
	morph,
	header,
	children,
	onMouseEnter,
	onMouseLeave
}: Props<T>) {
	return (
		<div
			ref={morph.ref}
			className="app-pop"
			data-open={morph.open}
			onMouseEnter={() => {
				morph.cancelHide();
				onMouseEnter?.();
			}}
			onMouseLeave={() => {
				morph.scheduleHide();
				onMouseLeave?.();
			}}
			onClick={(e) => e.stopPropagation()}
		>
			<span className="app-pop__ear app-pop__ear--top" aria-hidden="true" />
			<span className="app-pop__ear app-pop__ear--bottom" aria-hidden="true" />

			<div className="app-pop__clip">
				<div className="app-pop__inner" ref={morph.innerRef}>
					{header}
					{children}
				</div>
			</div>
		</div>
	);
}
