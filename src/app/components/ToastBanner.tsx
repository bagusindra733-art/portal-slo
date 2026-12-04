import { CheckCircle2 } from 'lucide-react';

export function ToastBanner({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div
      key={message}
      role="status"
      aria-live="polite"
      className="no-print toast-in fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-[70] max-w-[calc(100vw-2rem)] flex items-center gap-2.5 px-4 py-3 rounded-xl bg-[#0F1E3D] text-white text-sm font-semibold shadow-2xl border border-white/10"
    >
      <CheckCircle2 className="w-4 h-4 shrink-0 text-yellow-400" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}
