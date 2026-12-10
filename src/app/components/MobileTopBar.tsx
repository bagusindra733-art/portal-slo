/** Bilah atas HP: hanya logo. Navigasi ada di bilah tab bawah (tombol Menu membuka panel dari bawah). */
export function MobileTopBar({ onGoHome }: { onGoHome: () => void }) {
  return (
    <header className="no-print lg:hidden sticky top-0 z-20 flex items-center px-4 py-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] bg-[#0B1221] text-white border-b border-white/10">
      <button
        type="button"
        onClick={onGoHome}
        aria-label="Ke halaman utama"
        className="flex items-center gap-2.5 text-left cursor-pointer"
      >
        <div className="w-8 h-8 rounded-lg bg-yellow-400 text-[#0F1E3D] flex items-center justify-center font-display font-extrabold text-sm">
          S
        </div>
        <div>
          <div className="font-display font-extrabold text-sm tracking-tight leading-none">
            PORTAL SLO
          </div>
          <div className="text-xs font-bold text-yellow-300 uppercase tracking-wider mt-0.5">
            PT. Sabda Duta Paramitha
          </div>
        </div>
      </button>
    </header>
  );
}
