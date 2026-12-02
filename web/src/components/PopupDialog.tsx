import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

export default function PopupDialog({
	id, labelledBy, className, onClose, children,
}: {
	id: string;
	labelledBy: string;
	className: string;
	onClose: () => void;
	children: ReactNode;
}) {
	const dialogRef = useRef<HTMLDialogElement>(null);
	const onCloseRef = useRef(onClose);

	useEffect(() => {
		onCloseRef.current = onClose;
	}, [onClose]);

	useEffect(() => {
		const dialog = dialogRef.current;
		const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
		const previousOverflow = document.body.style.overflow;
		const onKey = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				event.preventDefault();
				event.stopPropagation();
				onCloseRef.current();
			}
		};
		document.addEventListener("keydown", onKey, true);
		document.body.style.overflow = "hidden";
		dialog?.showModal();
		return () => {
			document.removeEventListener("keydown", onKey, true);
			dialog?.close();
			document.body.style.overflow = previousOverflow;
			if (previousFocus?.isConnected) previousFocus.focus();
		};
	}, []);

	return createPortal(
		<dialog ref={dialogRef} className={`popup-card ${className}`} id={id} aria-modal="true" aria-labelledby={labelledBy} onCancel={(event) => {
			event.preventDefault();
			onClose();
		}}>
			{children}
		</dialog>,
		document.body,
	);
}
