import { useMemo, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, HelpCircle, Mail, MapPin, MessageCircle, Phone, RefreshCw, Search } from 'lucide-react';
import { ROLE_LABELS, type Role } from '../types/portal';
import { FAQ, cariFaq } from '../data/faq';
import { KONTAK, linkEmail, linkTelepon, linkWhatsApp } from '../constants/kontak';
import { UpdateAplikasiPanel } from './UpdateAplikasiPanel';
import { BiometrikSetting } from './BiometrikSetting';
import { useBackOverlay } from '../utils/backNavigation';

type Bagian = 'faq' | 'update' | 'kontak';

const BAGIAN: { id: Bagian; label: string; deskripsi: string; icon: typeof HelpCircle }[] = [
  { id: 'faq', label: 'FAQ', deskripsi: 'Pertanyaan yang sering diajukan', icon: HelpCircle },
  { id: 'update', label: 'Update Aplikasi', deskripsi: 'Periksa dan pasang versi terbaru', icon: RefreshCw },
  { id: 'kontak', label: 'Hubungi Kami', deskripsi: 'WhatsApp, telepon, email, dan alamat kantor', icon: MessageCircle },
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

/** Menu Pengaturan: tampilan daftar. Ketuk baris untuk membuka bagiannya; tombol Kembali menutupnya. */
export function PengaturanMenu({ role, username, onToast }: { role: Role; username: string; onToast?: (msg: string) => void }) {
  const [bagian, setBagian] = useState<Bagian | null>(null);
  useBackOverlay(bagian !== null, () => setBagian(null));

  if (bagian) {
    const b = BAGIAN.find((x) => x.id === bagian)!;
    return (
      <div className="space-y-4 max-w-4xl">
        <button
          type="button"
          onClick={() => setBagian(null)}
          className="sentuh-kecil inline-flex items-center gap-1.5 h-10 pr-3 -ml-1 text-sm font-bold text-[#0F1E3D] cursor-pointer"
        >
          <ChevronLeft className="w-5 h-5" aria-hidden="true" />
          Pengaturan
        </button>
        <h2 className="font-display text-lg font-extrabold text-slate-900">{b.label}</h2>
        {bagian === 'faq' && <FaqPanel />}
        {bagian === 'update' && <UpdateAplikasiPanel />}
        {bagian === 'kontak' && <KontakPanel role={role} />}
      </div>
    );
  }

  return (
    <div className="space-y-5 max-w-2xl">
      <section aria-labelledby="set-keamanan">
        <h2 id="set-keamanan" className="px-1 mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
          Keamanan
        </h2>
        <div className="rounded-2xl bg-white border border-slate-200/80 overflow-hidden">
          <BiometrikSetting username={username} onToast={onToast} />
        </div>
      </section>

      <section aria-labelledby="set-bantuan">
        <h2 id="set-bantuan" className="px-1 mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
          Bantuan &amp; Aplikasi
        </h2>
        <ul className="rounded-2xl bg-white border border-slate-200/80 divide-y divide-slate-100 overflow-hidden">
          {BAGIAN.map((b) => {
            const Icon = b.icon;
            return (
              <li key={b.id}>
                <button
                  type="button"
                  onClick={() => setBagian(b.id)}
                  className="sentuh-kecil w-full flex items-center gap-3 px-4 sm:px-5 py-4 text-left cursor-pointer hover:bg-slate-50"
                >
                  <span className="w-10 h-10 shrink-0 rounded-xl bg-[#0F1E3D] text-yellow-300 inline-flex items-center justify-center">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-slate-900">{b.label}</span>
                    <span className="block mt-0.5 text-xs text-slate-500">{b.deskripsi}</span>
                  </span>
                  <ChevronRight className="w-4 h-4 shrink-0 text-slate-400" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
