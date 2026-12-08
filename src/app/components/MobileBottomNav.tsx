import { useEffect, useState } from 'react';
import { LayoutGrid, X } from 'lucide-react';
import { isNavItemActive, type ActiveTab, type NavItem } from '../navConfig';

// Jenis <input> yang tidak memunculkan keyboard di HP.
const INPUT_TANPA_KEYBOARD = new Set(['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'range', 'color', 'image']);

function adalahKolomKetik(el: Element | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el instanceof HTMLTextAreaElement) return !el.readOnly;
  if (el instanceof HTMLInputElement) return !INPUT_TANPA_KEYBOARD.has(el.type) && !el.readOnly;
  return el.isContentEditable;
}

/** True selama pengguna sedang mengetik di sebuah kolom (keyboard HP kemungkinan terbuka). */
function useSedangMengetik(): boolean {
  const [mengetik, setMengetik] = useState(false);
  useEffect(() => {
    let timer: number | undefined;
    const periksa = () => {
      window.clearTimeout(timer);
      // Tunggu fokus berpindah dulu supaya tidak berkedip saat pindah antar kolom.
      timer = window.setTimeout(() => setMengetik(adalahKolomKetik(document.activeElement)), 50);
    };
    document.addEventListener('focusin', periksa);
    document.addEventListener('focusout', periksa);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('focusin', periksa);
      document.removeEventListener('focusout', periksa);
    };
  }, []);
  return mengetik;
}

// Bilah tab bawah (HP): empat menu utama + tombol Lainnya yang membuka panel putih dari bawah. Menu lain ada di panel itu.
  const NAMA_PENDEK: Record<string, string> = { 'Daftar Pekerjaan': 'Pekerjaan', 'Layanan SLO': 'Layanan' };

export function MobileBottomNav({
  navItems,
  activeTab,
  mobileMenuOpen,
  onNavigate,
  onOpenMenu,
  onCloseMenu,
}: {
  navItems: NavItem[];
  activeTab: ActiveTab;
  mobileMenuOpen: boolean;
  onNavigate: (tab: string) => void;
  onOpenMenu: () => void;
  onCloseMenu: () => void;
}) {
  const isNavActive = (item: { id: ActiveTab; label: string }) => isNavItemActive(item, activeTab);
  const sedangMengetik = useSedangMengetik();
  const bottomNavItems = navItems.slice(0, 4);
  const bottomNavMoreActive = mobileMenuOpen || !bottomNavItems.some(isNavActive);
  return (
    <nav
      aria-label="Menu utama"
      // Saat panel "Lainnya" terbuka, bilah ini naik mulus ke tepi atas panel (tinggi panel dikirim lewat --sheet-h).
      style={{
        transform: mobileMenuOpen
          ? 'translateY(calc(-1 * (var(--sheet-h, 0px) - 3.5rem - env(safe-area-inset-bottom))))'
          : 'translateY(0)',
      }}
      className={`no-print lg:hidden fixed bottom-0 inset-x-0 z-[45] ${sedangMengetik ? 'hidden' : 'flex'} bg-white border-t border-slate-200 pb-[env(safe-area-inset-bottom)] transition-[transform,border-radius,box-shadow] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none will-change-transform ${
        mobileMenuOpen ? 'rounded-t-3xl border-transparent shadow-[0_-8px_24px_-12px_rgba(15,30,61,0.25)]' : ''
      }`}
    >
      {bottomNavItems.map((item) => {
        const Icon = item.icon;
        const on = isNavActive(item);
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onNavigate(item.id)}
            aria-current={on ? 'page' : undefined}
            className={`sentuh-kecil relative flex-1 min-w-0 flex flex-col items-center justify-center gap-1 min-h-14 px-1 pt-2 pb-1.5 text-xs font-semibold transition-colors ${
              on ? 'text-[#1E3A8A]' : 'text-slate-500 active:text-slate-800'
            }`}
          >
            {on && <span className="absolute top-0 inset-x-4 h-1 rounded-b-full bg-yellow-400" />}
            <span className="relative">
              <Icon className="w-5 h-5" />
              {typeof item.badge === 'number' && item.badge > 0 && item.id === 'peringatan' && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-white text-[10px] leading-4 font-bold text-center">
                  {item.badge}
                </span>
              )}
            </span>
            <span className="max-w-full truncate leading-none">{NAMA_PENDEK[item.label] ?? item.label}</span>
          </button>
        );
      })}
      <button
        type="button"
        onClick={() => (mobileMenuOpen ? onCloseMenu() : onOpenMenu())}
        aria-controls="menu-utama"
        aria-expanded={mobileMenuOpen}
        aria-label={mobileMenuOpen ? 'Tutup menu lainnya' : 'Buka menu lainnya'}
        className={`sentuh-kecil relative flex-1 min-w-0 flex flex-col items-center justify-center gap-1 min-h-14 px-1 pt-2 pb-1.5 text-xs font-semibold transition-colors ${
          bottomNavMoreActive ? 'text-[#1E3A8A]' : 'text-slate-500 active:text-slate-800'
        }`}
      >
        {bottomNavMoreActive && <span className="absolute top-0 inset-x-4 h-1 rounded-b-full bg-yellow-400" />}
        <span className="relative w-5 h-5">
          <LayoutGrid
            className={`absolute inset-0 w-5 h-5 transition-all duration-300 motion-reduce:transition-none ${
              mobileMenuOpen ? 'opacity-0 rotate-90 scale-50' : 'opacity-100 rotate-0 scale-100'
            }`}
          />
          <X
            className={`absolute inset-0 w-5 h-5 transition-all duration-300 motion-reduce:transition-none ${
              mobileMenuOpen ? 'opacity-100 rotate-0 scale-100' : 'opacity-0 -rotate-90 scale-50'
            }`}
          />
        </span>
        <span className="leading-none">{mobileMenuOpen ? 'Tutup' : 'Lainnya'}</span>
      </button>
    </nav>
  );
}
