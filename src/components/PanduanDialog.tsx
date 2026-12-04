import { Suspense } from 'react';
import type { Role } from '../../types/portal';
import { PanduanMenu } from '../lazyViews';
import { ViewLoading } from './ViewLoading';

export function PanduanDialog({ role, onClose }: { role: Role; onClose: () => void }) {
  return (
    <div
      className="no-print fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-start justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Panduan singkat"
      onClick={() => onClose()}
    >
      <div className="w-full max-w-4xl my-6 rounded-2xl bg-slate-50 border border-slate-200 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-5 py-3 bg-white rounded-t-2xl border-b border-slate-200">
          <h3 className="font-display text-base font-extrabold text-slate-900">Panduan singkat</h3>
          <button
            type="button"
            onClick={() => onClose()}
            className="px-3 h-8 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            Tutup
          </button>
        </div>
        <div className="p-5">
          <Suspense fallback={<ViewLoading />}>
            <PanduanMenu role={role} />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
