import { motion, AnimatePresence } from "framer-motion";
import { WifiPanel } from "./WifiPanel";

interface WifiPopoverProps {
	isOpen: boolean;
	onClose: () => void;
	enabled: boolean;
	onToggle: () => void;
}

export function WifiPopover({
	isOpen,
	onClose,
	enabled,
	onToggle
}: WifiPopoverProps) {
	return (
		<AnimatePresence>
			{isOpen && (
				<motion.div
					className="topbar-popover wifi-popover"
					initial={{ opacity: 0, scaleY: 0.1, scaleX: 0.96 }}
					animate={{ opacity: 1, scaleY: 1, scaleX: 1 }}
					exit={{ opacity: 0, scaleY: 0.1, scaleX: 0.96 }}
					style={{ originY: 0 }}
					transition={{ type: "spring", stiffness: 480, damping: 32, mass: 0.8 }}
					onClick={(e) => e.stopPropagation()}
				>
					<WifiPanel
						enabled={enabled}
						onToggle={onToggle}
						onBack={onClose}
						onPinChange={() => {}}
					/>
				</motion.div>
			)}
		</AnimatePresence>
	);
}
