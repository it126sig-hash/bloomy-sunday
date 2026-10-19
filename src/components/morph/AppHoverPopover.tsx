import type { ReactNode } from "react";
import type { useHoverMorph } from "./useHoverMorph";
import "./AppHoverPopover.css";

type Props<T = any> = {
	morph: ReturnType<typeof useHoverMorph<T>>;
	header: ReactNode;
	children: ReactNode;
};

export function AppHoverPopover<T = any>({ morph, header, children }: Props<T>) {
	return (
		<div
			ref={morph.ref}
			className="app-pop"
			data-open={morph.open}
			onMouseEnter={morph.cancelHide}
			onMouseLeave={morph.scheduleHide}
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
