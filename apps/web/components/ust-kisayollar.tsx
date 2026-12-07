'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { useBayrak } from '../lib/bayrak';
import { useGiris } from '../lib/istemci';
import stil from './ust-kisayollar.module.css';

const ikon = (d: ReactNode) => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {d}
  </svg>
);

const KISAYOLLAR: { ad: string; href: string; ikon: ReactNode }[] = [
  {
    ad: 'Taleplerim',
    href: '/taleplerim',
    ikon: ikon(<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />),
  },
  {
    ad: 'Garajım',
    href: '/garajim',
    ikon: ikon(
      <>
        <path d="M3 21V9l9-6 9 6v12" />
        <path d="M7 21v-7h10v7M7 17h10" />
      </>,
    ),
  },
  {
    ad: 'Mesajlarım',
    href: '/mesajlarim',
    ikon: ikon(<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" />),
  },
  {
    ad: 'Favoriler ve aramalar',
    href: '/favoriler',
    ikon: ikon(<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" />),
  },
];

/**
 * Üst çubukta sık kullanılan Hesabım sayfaları (sahip isteği, 7 Aralık 2026): girişliyken arama ile hesap arasında.
 * Dar masaüstünde yalnızca simge; telefonda gizli (aynı bağlantılar ☰ çekmecesinde "Hesabım" başlığı altında).
 */
export function UstKisayollar() {
  const giris = useGiris();
  const garaj = useBayrak('garaj');
  const yol = usePathname();
  if (!giris) return null;
  return (
    <nav aria-label="Kısayollar" className={`rr-yalniz-genis ${stil.kutu}`}>
      {KISAYOLLAR.filter((k) => garaj || k.href !== '/garajim').map((k) => {
        const aktif = yol === k.href || yol.startsWith(`${k.href}/`);
        return (
          <Link
            key={k.href}
            href={k.href}
            title={k.ad}
            aria-current={aktif ? 'page' : undefined}
            className={stil.bag}
          >
            {k.ikon}
            <span className={stil.ad}>{k.ad}</span>
          </Link>
        );
      })}
    </nav>
  );
}
