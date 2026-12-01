import './ManagementDialog.css';
import { useEffect, useId, useRef, type ReactNode } from 'react';
export default function ManagementDialog({ title, busy, onClose, children, className = '' }: { title: string; busy: boolean; onClose: () => void; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null); const titleId = useId();
  useEffect(() => { const element = ref.current; element?.showModal(); return () => element?.close(); }, []);
  return <dialog className={`staff-dialog ${className}`} ref={ref} aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}><header><h2 id={titleId}>{title}</h2><button type="button" aria-label="Đóng cửa sổ" disabled={busy} onClick={onClose}>×</button></header>{children}</dialog>;
}
