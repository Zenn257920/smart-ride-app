import type { ReactNode } from "react";

interface ModalProps {
  label: string;
  placement?: "center" | "bottom";
  children: ReactNode;
}

export function Modal({ label, placement = "center", children }: ModalProps) {
  return (
    <div
      className={
        placement === "bottom"
          ? "fixed inset-0 z-50 flex items-end justify-center bg-forest/60 p-0 sm:items-center sm:p-4"
          : "fixed inset-0 z-50 flex items-center justify-center bg-forest/60 p-4"
      }
      role="dialog"
      aria-modal="true"
      aria-label={label}
    >
      {children}
    </div>
  );
}
