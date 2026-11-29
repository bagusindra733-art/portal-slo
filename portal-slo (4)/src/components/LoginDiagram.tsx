/**
 * Diagram satu garis (single-line diagram) untuk halaman masuk.
 * Isian form "menyalurkan daya" ke diagram: username terisi menyalakan jaringan, password terisi
 * menyalakan sampai pemutus tenaga, dan saat masuk diproses pemutus menutup lalu lampu instalasi menyala.
 * Gagal masuk membuat pemutus "trip" (kembali terbuka). Murni hiasan: disembunyikan dari pembaca layar.
 */
export type DiagramLevel = 0 | 1 | 2 | 3;

interface Props {
  level: DiagramLevel;
  busy?: boolean;
  className?: string;
}

const on = (level: DiagramLevel, n: number) => (level >= n ? ' sld-on' : '');

/** Versi tegak untuk panel kiri di layar lebar. */
export function LoginDiagram({ level, busy = false, className }: Props) {
  return (
    <svg
      viewBox="0 0 420 600"
      className={`sld ${className ?? ''}`}
      data-level={level}
      data-busy={busy}
      aria-hidden="true"
      focusable="false"
    >
      {/* Jaringan */}
      <circle cx="210" cy="56" r="16" className={`sld-sym${on(level, 1)}`} />
      <path d="M201 56 q4.5 -9 9 0 t9 0" className={`sld-sym${on(level, 1)}`} />
      <text x="238" y="60">Jaringan 20 kV</text>
      <path d="M210 72 V130" className={`sld-line${on(level, 1)}`} />
      <path d="M110 130 H310" className={`sld-line sld-bus${on(level, 1)}`} />

      {/* Busbar ke pemutus tenaga */}
      <path d="M210 130 V236" className={`sld-line${on(level, 2)}`} />
      <circle cx="210" cy="236" r="4" className={`sld-dot${on(level, 2)}`} />
      <circle cx="210" cy="276" r="4" className={`sld-dot${on(level, 3)}`} />
      <path d="M210 276 V236" className="sld-blade" style={{ transformOrigin: '210px 276px' }} />
      <text x="238" y="262">Pemutus tenaga</text>

      {/* Pemutus ke trafo */}
      <path d="M210 276 V330" className={`sld-line${on(level, 3)}`} />
      <circle cx="210" cy="350" r="20" className={`sld-sym${on(level, 3)}`} />
      <circle cx="210" cy="372" r="20" className={`sld-sym${on(level, 3)}`} />
      <text x="244" y="366">Trafo</text>
      <path d="M210 392 V450" className={`sld-line${on(level, 3)}`} />
      <path d="M100 450 H320" className={`sld-line sld-bus${on(level, 3)}`} />

      {/* Tiga instalasi */}
      {[110, 210, 310].map((x, i) => (
        <g key={x}>
          <path d={`M${x} 450 V502`} className={`sld-line${on(level, 3)}`} />
          <circle cx={x} cy="522" r="18" className="sld-lamp" style={{ transitionDelay: `${0.35 + i * 0.12}s` }} />
          <path d={`M${x - 8} 514 l16 16 M${x + 8} 514 l-16 16`} className="sld-lamp-x" />
        </g>
      ))}
      <text x="210" y="574" textAnchor="middle">Instalasi yang disertifikasi</text>
    </svg>
  );
}

/** Versi mendatar yang ringkas untuk header di HP. */
export function LoginDiagramMini({ level, busy = false, className }: Props) {
  return (
    <svg
      viewBox="0 0 360 64"
      className={`sld ${className ?? ''}`}
      data-level={level}
      data-busy={busy}
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="22" cy="32" r="13" className={`sld-sym${on(level, 1)}`} />
      <path d="M15 32 q3.5 -7 7 0 t7 0" className={`sld-sym${on(level, 1)}`} />
      <path d="M35 32 H98" className={`sld-line${on(level, 1)}`} />
      <path d="M98 14 V50" className={`sld-line sld-bus${on(level, 1)}`} />
      <path d="M98 32 H132" className={`sld-line${on(level, 2)}`} />
      <circle cx="132" cy="32" r="3.5" className={`sld-dot${on(level, 2)}`} />
      <circle cx="168" cy="32" r="3.5" className={`sld-dot${on(level, 3)}`} />
      <path d="M132 32 H168" className="sld-blade" style={{ transformOrigin: '132px 32px' }} />
      <path d="M168 32 H238" className={`sld-line${on(level, 3)}`} />
      <circle cx="250" cy="32" r="12" className={`sld-sym${on(level, 3)}`} />
      <circle cx="268" cy="32" r="12" className={`sld-sym${on(level, 3)}`} />
      <path d="M280 32 H316" className={`sld-line${on(level, 3)}`} />
      <circle cx="334" cy="32" r="14" className="sld-lamp" />
      <path d="M327 25 l14 14 M341 25 l-14 14" className="sld-lamp-x" />
    </svg>
  );
}
