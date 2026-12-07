import { useMemo, useState, type ReactNode } from 'react';
import { ChevronDown, HelpCircle, Mail, MapPin, MessageCircle, Phone, RefreshCw, Search } from 'lucide-react';
import { ROLE_LABELS, type Role } from '../types/portal';
import { FAQ, cariFaq } from '../data/faq';
import { KONTAK, linkEmail, linkTelepon, linkWhatsApp } from '../constants/kontak';
import { UpdateAplikasiPanel } from './UpdateAplikasiPanel';

type Bagian = 'faq' | 'update' | 'kontak';

const BAGIAN: { id: Bagian; label: string; pendek: string; icon: typeof HelpCircle }[] = [
  { id: 'faq', label: 'FAQ', pendek: 'FAQ', icon: HelpCircle },
  { id: 'update', label: 'Update Aplikasi', pendek: 'Update', icon: RefreshCw },
  { id: 'kontak', label: 'Hubungi Kami', pendek: 'Kontak', icon: MessageCircle },
];

function FaqPanel() {
  const [kata, setKata] = useState('');
  const [terbuka, setTerbuka] = useState<string | null>(null);
  const hasil = useMemo(() => cariFaq(FAQ, kata), [kata]);

  return (
    <div className="space-y-3">
      <label className="relative block">
        <span className="sr-only">Cari pertanyaan</span>
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" aria-hidden="true" />
        <input
          type="search"
          value={kata}
          onChange={(e) => setKata(e.target.value)}
          placeholder="Cari pertanyaan…"
          className="w-full h-11 rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
        />
      </label>

      {hasil.length === 0 ? (
        <p className="rounded-2xl bg-white border border-slate-200/80 p-5 text-sm text-slate-600">
          Tidak ada pertanyaan yang cocok. Coba kata lain, atau hubungi kami lewat tab <b>Hubungi Kami</b>.
        </p>
      ) : (
        <ul className="rounded-2xl bg-white border border-slate-200/80 divide-y divide-slate-100 overflow-hidden">
          {hasil.map((f) => {
            const buka = terbuka === f.id || Boolean(kata.trim() && hasil.length === 1);
            return (
              <li key={f.id}>
                <button
                  type="button"
                  aria-expanded={buka}
                  aria-controls={`faq-${f.id}`}
                  onClick={() => setTerbuka(buka ? null : f.id)}
                  className="sentuh-kecil w-full flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 text-left cursor-pointer hover:bg-slate-50"
                >
                  <span className="text-sm font-semibold text-slate-900">{f.tanya}</span>
                  <ChevronDown className={`w-4 h-4 shrink-0 text-slate-400 transition-transform ${buka ? 'rotate-180' : ''}`} aria-hidden="true" />
                </button>
                {buka && (
                  <p id={`faq-${f.id}`} className="px-4 sm:px-5 pb-4 text-sm leading-relaxed text-slate-600">
                    {f.jawab}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function KartuKontak({ icon, judul, nilai, aksi, href }: { icon: ReactNode; judul: string; nilai: string; aksi: string; href: string }) {
  return (
    <div className="rounded-2xl bg-white border border-slate-200/80 p-5 flex flex-col gap-3">
      <div className="flex items-start gap-3">
        <span className="w-10 h-10 shrink-0 rounded-xl bg-[#0F1E3D] text-yellow-300 inline-flex items-center justify-center">{icon}</span>
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{judul}</p>
          <p className="mt-0.5 text-sm font-semibold text-slate-900 break-words">{nilai}</p>
        </div>
      </div>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="sentuh-kecil inline-flex items-center justify-center h-10 rounded-xl border border-slate-300 text-sm font-bold text-[#0F1E3D] hover:bg-slate-50"
      >
        {aksi}
      </a>
    </div>
  );
}

function KontakPanel({ role }: { role: Role }) {
  const peran = ROLE_LABELS[role];
  const pesan = `Halo, saya pengguna Portal SLO (peran: ${peran}). Saya ingin bertanya / melaporkan kendala: `;
  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600 leading-relaxed">
        Ada kendala atau pertanyaan seputar Portal SLO? Hubungi {KONTAK.perusahaan}. Sebutkan nama, peran, dan halaman yang bermasalah agar cepat ditangani.
      </p>
      <div className="grid gap-4 sm:grid-cols-3">
        <KartuKontak
          icon={<MessageCircle className="w-5 h-5" aria-hidden="true" />}
          judul="WhatsApp"
          nilai={KONTAK.whatsappTampil}
          aksi="Chat WhatsApp"
          href={linkWhatsApp(pesan)}
        />
        <KartuKontak
          icon={<Phone className="w-5 h-5" aria-hidden="true" />}
          judul="Telepon kantor"
          nilai={KONTAK.telepon}
          aksi="Telepon"
          href={linkTelepon()}
        />
        <KartuKontak
          icon={<Mail className="w-5 h-5" aria-hidden="true" />}
          judul="Email"
          nilai={KONTAK.email}
          aksi="Kirim email"
          href={linkEmail('Kendala Portal SLO', `${pesan}\n`)}
        />
      </div>
      <div className="rounded-2xl bg-white border border-slate-200/80 p-5 flex items-start gap-3">
        <span className="w-10 h-10 shrink-0 rounded-xl bg-slate-100 text-slate-600 inline-flex items-center justify-center">
          <MapPin className="w-5 h-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Alamat kantor</p>
          <p className="mt-0.5 text-sm font-semibold text-slate-900">{KONTAK.perusahaan}</p>
          <p className="text-sm text-slate-600">{KONTAK.alamat}</p>
        </div>
      </div>
    </div>
  );
}

/** Menu Pengaturan: FAQ, Update Aplikasi, dan Hubungi Kami. */
export function PengaturanMenu({ role }: { role: Role; onToast?: (msg: string) => void }) {
  const [bagian, setBagian] = useState<Bagian>('faq');
  return (
    <div className="space-y-4 max-w-4xl">
      <div role="tablist" aria-label="Bagian pengaturan" className="grid grid-cols-3 gap-1.5 rounded-2xl bg-white border border-slate-200/80 p-1.5">
        {BAGIAN.map((b) => {
          const Icon = b.icon;
          const on = bagian === b.id;
          return (
            <button
              key={b.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setBagian(b.id)}
              className={`sentuh-kecil min-w-0 inline-flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 min-h-14 sm:min-h-0 sm:h-10 px-2 sm:px-4 rounded-xl text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
                on ? 'bg-[#0F1E3D] text-yellow-300 shadow' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-5 h-5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
              <span className="truncate sm:hidden">{b.pendek}</span>
              <span className="hidden sm:inline whitespace-nowrap">{b.label}</span>
            </button>
          );
        })}
      </div>

      <div role="tabpanel">
        {bagian === 'faq' && <FaqPanel />}
        {bagian === 'update' && <UpdateAplikasiPanel />}
        {bagian === 'kontak' && <KontakPanel role={role} />}
      </div>
    </div>
  );
}
