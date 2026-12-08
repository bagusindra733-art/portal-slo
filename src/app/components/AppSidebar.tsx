import { Fragment, useEffect, useRef } from 'react';
import { Trophy, KeyRound, LogOut } from 'lucide-react';
import { ROLE_LABELS, type Role, type UserSession } from '../../types/portal';
import { Avatar } from '../../components/Avatar';
import { isNavItemActive, type ActiveTab, type NavItem } from '../navConfig';

type FooterTab = { id: ActiveTab; label: string; icon: NavItem['icon'] };

export function AppSidebar({
  mobileMenuOpen,
  navItems,
  footerTabs,
  activeTab,
  session,
  role,
  onCloseMenu,
  onGoHome,
  onNavigate,
  onOpenFoto,
  onOpenChangePw,
  onLogout,
}: {
  mobileMenuOpen: boolean;
  navItems: NavItem[];
  footerTabs: FooterTab[];
  activeTab: ActiveTab;
  session: UserSession;
  role: Role;
  onCloseMenu: () => void;
  onGoHome: () => void;
  onNavigate: (tab: string) => void;
  onOpenFoto: () => void;
  onOpenChangePw: () => void;
  onLogout: () => void;
}) {
  // Kirim tinggi panel ke CSS (--sheet-h) supaya bilah tab bawah tahu seberapa tinggi harus naik.
  const panelRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = panelRef.current;
    if (!el) return;
    const kirim = () => document.documentElement.style.setProperty('--sheet-h', `${el.offsetHeight}px`);
    kirim();
    const ro = new ResizeObserver(kirim);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <>
      {mobileMenuOpen && (
        <button
          type="button"
          tabIndex={-1}
          aria-label="Tutup menu"
          onClick={() => onCloseMenu()}
          className="no-print lg:hidden fixed inset-0 z-30 bg-black/40 cursor-default animate-[fadeIn_0.3s_ease-out]"
        />
      )}
      <aside
        ref={panelRef}
        id="menu-utama"
        className={`no-print fixed inset-x-0 bottom-0 z-40 flex flex-col w-full max-h-[85dvh] overflow-y-auto overscroll-contain bg-[#0B1221] max-lg:bg-white text-white max-lg:text-slate-800 px-4 pt-[calc(3.5rem+env(safe-area-inset-bottom)+0.75rem)] pb-[max(1rem,env(safe-area-inset-bottom))] lg:pt-4 justify-between rounded-t-3xl border-t border-white/10 max-lg:border-slate-200 shadow-2xl transition-[transform,visibility] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none ${
          mobileMenuOpen ? 'translate-y-0 visible' : 'translate-y-full invisible'
        } lg:static lg:z-auto lg:translate-y-0 lg:visible lg:w-64 xl:w-68 lg:max-h-none lg:py-6 lg:rounded-none lg:shadow-none lg:shrink-0 lg:border-t-0 lg:border-r-0 lg:sticky lg:top-0 lg:h-dvh lg:self-start`}
      >
        <div>
          {/* Brand Header */}
          <button
            type="button"
            onClick={onGoHome}
            aria-label="Ke halaman utama"
            className="hidden lg:flex items-center gap-3 px-2 mb-7 text-left cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-yellow-400 flex items-center justify-center shadow-lg shadow-yellow-400/20 shrink-0">
              <span className="font-display font-extrabold text-lg text-[#0F1E3D]">S</span>
            </div>
            <div className="min-w-0">
              <div className="font-display font-extrabold text-base tracking-tight text-white leading-tight">
                PORTAL SLO
              </div>
              <div className="text-xs font-bold text-yellow-300 tracking-wide uppercase truncate">
                PT. SABDA DUTA PARAMITHA
              </div>
            </div>
          </button>

          {/* Primary Navigation */}
          <nav className="grid grid-cols-3 gap-2 lg:block lg:space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = isNavItemActive(item, activeTab);
              return (
                <Fragment key={item.id}>
                <button
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`relative w-full flex flex-col lg:flex-row items-center justify-center lg:justify-between px-2 py-3 lg:px-3.5 lg:py-2.5 rounded-xl text-xs lg:text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-yellow-400 text-[#0F1E3D] shadow-lg shadow-yellow-400/20 font-semibold'
                      : 'text-slate-300 max-lg:text-slate-600 hover:text-white max-lg:hover:text-slate-900 hover:bg-white/[0.06] max-lg:hover:bg-slate-100'
                  }`}
                >
                  <span className="flex flex-col lg:flex-row items-center gap-1.5 lg:gap-3 min-w-0 lg:truncate">
                    <Icon className={`w-6 h-6 lg:w-4 lg:h-4 shrink-0 ${isActive ? 'text-[#0F1E3D]' : 'text-slate-400 max-lg:text-slate-500'}`} />
                    <span className="text-center lg:text-left leading-tight line-clamp-2 lg:truncate">{item.label}</span>
                  </span>
                  {typeof item.badge === 'number' && item.badge > 0 && (
                    <span
                      className={`absolute top-1.5 right-1.5 lg:static text-xs font-bold px-2 py-0.5 rounded-full tabular-nums ${
                        item.id === 'peringatan'
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-400/30'
                          : isActive
                          ? 'bg-[#0F1E3D]/15 text-[#0F1E3D]'
                          : 'bg-white/10 max-lg:bg-slate-100 text-slate-300 max-lg:text-slate-600'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
                </Fragment>
              );
            })}

            
          </nav>
        </div>

        {/* Bottom Quote / Mission Card & User Session Footer */}
        <div className="mt-4 lg:mt-6 space-y-3">
          <div className="hidden lg:[@media(min-height:860px)]:block rounded-2xl bg-[#111C33] border border-white/10 p-4 text-center">
            <div className="w-9 h-9 rounded-full bg-amber-500/15 border border-amber-400/30 flex items-center justify-center mx-auto mb-2.5">
              <Trophy className="w-4 h-4 text-amber-400" />
            </div>
            <p className="text-xs text-slate-300 leading-relaxed font-medium">
              “Keselamatan kerja &amp; akurasi uji kelaikan operasi adalah fondasi keandalan sistem kelistrikan nasional.”
            </p>
          </div>

          <div role="toolbar" aria-label="Pengaturan" className="flex items-center gap-1 rounded-xl bg-white/[0.04] max-lg:bg-slate-50 border border-white/10 max-lg:border-slate-200 p-1">
            {footerTabs.map((t) => {
              const FIcon = t.icon;
              const on = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  title={t.label}
                  aria-label={t.label}
                  onClick={() => onNavigate(t.id)}
                  className={`flex-1 h-9 rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
                    on ? 'bg-yellow-400 text-[#0F1E3D]' : 'text-slate-300 max-lg:text-slate-600 hover:text-white max-lg:hover:text-slate-900 hover:bg-white/10 max-lg:hover:bg-slate-200'
                  }`}
                >
                  <FIcon className="w-4 h-4" />
                </button>
              );
            })}
          </div>

          <div className="rounded-xl bg-white/[0.04] max-lg:bg-slate-50 border border-white/10 max-lg:border-slate-200 px-3 py-2.5 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onOpenFoto()}
              title="Ubah foto profil"
              aria-label="Ubah foto profil"
              className="shrink-0 rounded-full ring-2 ring-white/20 max-lg:ring-slate-200 hover:ring-white/50 max-lg:hover:ring-slate-400 transition-shadow cursor-pointer"
            >
              <Avatar nama={session.name} fotoUrl={session.photoURL} className="w-9 h-9" teksClassName="text-xs" />
            </button>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-white max-lg:text-slate-800 truncate">{session.name}</div>
              <div className="text-xs text-slate-400 max-lg:text-slate-500 truncate">
                {ROLE_LABELS[role]}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenChangePw()}
              title="Ganti Password"
              aria-label="Ganti password"
              className="p-2 rounded-lg text-slate-300 max-lg:text-slate-600 hover:text-white max-lg:hover:text-slate-900 hover:bg-white/10 max-lg:hover:bg-slate-100 transition-colors shrink-0"
            >
              <KeyRound className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onLogout}
              title="Keluar / Ganti Akun"
              aria-label="Keluar atau ganti akun"
              className="p-2 rounded-lg text-slate-300 max-lg:text-slate-600 hover:text-white max-lg:hover:text-slate-900 hover:bg-white/10 max-lg:hover:bg-slate-100 transition-colors shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
