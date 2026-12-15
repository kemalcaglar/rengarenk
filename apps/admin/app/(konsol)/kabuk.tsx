'use client';

import type { Permission } from '@rengarenk/shared';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { bas, yonetim } from '../../lib/istemci';
import type { Me } from '../../lib/oturum';
import stil from './kabuk.module.css';

const KonsolContext = createContext<{ me: Me; refresh: () => void } | null>(null);

export function useKonsol() {
  const c = useContext(KonsolContext);
  if (!c) throw new Error('useKonsol yalnızca konsol içinde kullanılır');
  return c;
}

type Item =
  | {
      href: string;
      ad: string;
      izin?: Permission;
      rozet?:
        | 'onay'
        | 'entegrasyon'
        | 'basvuru'
        | 'moderasyon'
        | 'destek'
        | 'kvkk'
        | 'gorsel'
        | 'teknik'
        | 'eksik';
    }
  | { ad: string; sonra: true };

/**
 * Menü tasarımla birebir (YonetimEkip.dc.html, MENU): sekiz grup, aynı sırayla. Henüz yazılmamış ekranlar
 * tasarımın "sonra" biçiminde soluk ve tıklanmaz görünür (sahip kararı, 8 Kasım 2026).
 */
/** Grup başlıklarındaki renk noktaları: paletin dört rengi sırayla */
const GRUP_RENK = ['var(--blue)', 'var(--pink)', 'var(--yellow)', 'var(--green)'];

const MENU: { grup: string; ogeler: Item[] }[] = [
  {
    grup: 'Genel',
    ogeler: [
      { href: '/ajan', ad: 'Rengarenksite Ajanı', izin: 'rapor.gor' },
      { href: '/onaylar', ad: 'Onay kuyruğu', rozet: 'onay' },
      { href: '/panel', ad: 'Kontrol paneli', izin: 'rapor.gor' },
    ],
  },
  {
    grup: 'Ekip',
    ogeler: [
      { href: '/calisanlar', ad: 'Çalışanlar', izin: 'ekip.yonet' },
      { href: '/roller', ad: 'Roller ve yetkiler', izin: 'ekip.yonet' },
      { href: '/islem-kaydi', ad: 'İşlem kaydı', izin: 'islem_kaydi.gor' },
    ],
  },
  {
    grup: 'Pazar',
    ogeler: [
      { href: '/kullanicilar', ad: 'Kullanıcılar ve galeriler', izin: 'kisisel_veri.gor' },
      { href: '/galeri-musterileri', ad: 'Galeri müşterileri', izin: 'kisisel_veri.gor' },
      {
        href: '/galeri-basvurulari',
        ad: 'Galeri başvuruları',
        izin: 'galeri_basvuru.onayla',
        rozet: 'basvuru',
      },
      { href: '/moderasyon', ad: 'Moderasyon', izin: 'sikayet.coz', rozet: 'moderasyon' },
      { href: '/destek', ad: 'Destek', izin: 'destek.yanitla', rozet: 'destek' },
      { href: '/talepler-ve-portfoy', ad: 'Talepler ve portföy', izin: 'sikayet.coz' },
      { href: '/puan', ad: 'Satıcı puanı ve rozetler', izin: 'rapor.gor' },
      { href: '/odemeler', ad: 'Ödemeler ve faturalar', izin: 'rapor.gor' },
    ],
  },
  {
    grup: 'Büyüme',
    ogeler: [
      { href: '/raporlar', ad: 'Raporlar', izin: 'rapor.gor' },
      { href: '/zamanlanmis-raporlar', ad: 'Zamanlanmış raporlar', izin: 'rapor.gor' },
      { href: '/kampanyalar', ad: 'Kampanyalar', izin: 'kampanya.hazirla' },
      { href: '/akislar', ad: 'Otomatik akışlar', izin: 'rapor.gor' },
      { href: '/segmentler', ad: 'Segmentler', izin: 'kampanya.hazirla' },
      { href: '/sablonlar', ad: 'Şablonlar', izin: 'rapor.gor' },
      { href: '/bildirim-merkezi', ad: 'Bildirim merkezi', izin: 'rapor.gor' },
      { href: '/teslim-raporu', ad: 'Teslim raporu', izin: 'rapor.gor' },
    ],
  },
  {
    grup: 'Katalog',
    ogeler: [
      { href: '/kategoriler', ad: 'Kategoriler ve alanlar', izin: 'kategori.ayarla' },
      // Sahibin elle güncellediği katalog dosyası (sahip kararı, 14 Aralık 2026; Karar 33)
      { href: '/katalog/dosya', ad: 'Katalog dosyası', izin: 'kategori.ayarla' },
      // Görsel bekleyen talepler ve elle yüklenen araç fotoğrafları (sahip kararı, 14 Aralık 2026; Karar 34)
      {
        href: '/katalog/gorseller',
        ad: 'Araç görselleri',
        izin: 'kategori.ayarla',
        rozet: 'gorsel',
      },
      // Kullanıcıların "yanlış" bildirimleri ve elle düzeltme (sahip isteği, 17 Kasım 2026)
      { href: '/teknik-ozellikler', ad: 'Teknik özellikler', izin: 'kategori.ayarla', rozet: 'teknik' },
      // Talep oluştururken katalogda aracını bulamayan kullanıcıların bildirimleri (sahip isteği, 15 Aralık 2026)
      {
        href: '/katalog/eksik-araclar',
        ad: 'Eksik araç bildirimleri',
        izin: 'kategori.ayarla',
        rozet: 'eksik',
      },
      { href: '/eslestirme', ad: 'Eşleştirme ayarı', izin: 'kategori.ayarla' },
    ],
  },
  {
    grup: 'Görünüm',
    ogeler: [
      { href: '/ana-sayfa-duzeni', ad: 'Ana sayfa düzeni', izin: 'gorunum.duzenle' },
      { href: '/banner-ve-vitrin', ad: 'Banner ve vitrin', izin: 'gorunum.duzenle' },
      { href: '/acilis-sayfalari', ad: 'Açılış sayfaları', izin: 'gorunum.duzenle' },
      { href: '/tasarim-degerleri', ad: 'Tasarım değerleri', izin: 'tasarim_yasal.duzenle' },
      { href: '/yardim-ve-yasal', ad: 'Yardım ve yasal metinler', izin: 'tasarim_yasal.duzenle' },
    ],
  },
  {
    grup: 'Sistem',
    ogeler: [
      { href: '/kurallar', ad: 'Kurallar ve fiyatlar', izin: 'rapor.gor' },
      { href: '/entegrasyonlar', ad: 'Entegrasyonlar', izin: 'kategori.ayarla', rozet: 'entegrasyon' },
      { href: '/sistem', ad: 'Özellik anahtarları ve bakım', izin: 'sistem.ayarla' },
      { href: '/yapay-zeka', ad: 'Yapay zekâ ve bütçe', izin: 'sistem.ayarla' },
      { href: '/sistem-sagligi', ad: 'Sistem sağlığı ve yedek', izin: 'sistem.ayarla' },
    ],
  },
  {
    grup: 'Uyum ve KVKK',
    ogeler: [
      { href: '/kvkk', ad: 'KVKK başvuruları', izin: 'kvkk.yanitla', rozet: 'kvkk' },
      { href: '/imha', ad: 'Saklama, imha ve VERBİS', izin: 'kvkk.yanitla' },
      { href: '/riza', ad: 'Rıza ve çerez kayıtları', izin: 'kvkk.yanitla' },
      { href: '/ihlal', ad: 'İhlal ve resmi talepler', izin: 'sistem.ayarla' },
    ],
  },
];

/**
 * Konsol kabuğu. 30 dakika işlem yapılmazsa API oturumu kapatır (Karar 40); burada da süre sayılır,
 * bitmeden 5 dakika önce uyarı çıkar ve süre dolunca giriş sayfasına dönülür.
 */
export function Kabuk({ me: initial, logo, children }: { me: Me; logo: ReactNode; children: ReactNode }) {
  const [me, setMe] = useState(initial);
  const path = usePathname();
  const [warn, setWarn] = useState(false);
  const last = useRef(Date.now());

  const refresh = useCallback(() => {
    yonetim<Me>('me')
      .then(setMe)
      .catch(() => undefined);
  }, []);

  // Sayfa değişimi bir işlemdir: hareketsizlik sayacı sıfırlanır; üst çubuktaki sayılar yenilenir.
  // biome-ignore lint/correctness/useExhaustiveDependencies: path yalnızca tetikleyici
  useEffect(() => {
    last.current = Date.now();
    setWarn(false);
    refresh();
  }, [path]);

  useEffect(() => {
    const touch = () => {
      last.current = Date.now();
      setWarn(false);
    };
    window.addEventListener('rr-etkinlik', touch);
    const idleMs = me.idleMinutes * 60_000;
    const t = setInterval(() => {
      const idle = Date.now() - last.current;
      if (idle >= idleMs) {
        window.location.href = `/giris?hata=${encodeURIComponent(`${me.idleMinutes} dakika işlem yapılmadığı için oturum kapandı`)}`;
      } else if (idle >= idleMs - 5 * 60_000) {
        setWarn(true);
      }
    }, 15_000);
    return () => {
      window.removeEventListener('rr-etkinlik', touch);
      clearInterval(t);
    };
  }, [me.idleMinutes]);

  async function logout() {
    await fetch('/api/oturum/cikis', { method: 'POST' }).catch(() => undefined);
    window.location.href = '/giris';
  }

  return (
    <KonsolContext.Provider value={{ me, refresh }}>
      <div className={stil.kutu1}>
        <header className="k-top">
          <div className="k-top-in">
            {logo}
            <span className="k-user">
              {me.unreadAlerts > 0 ? (
                <Link className="k-alerts" href="/uyarilar">
                  Uyarı {me.unreadAlerts}
                </Link>
              ) : null}
              <Link className="k-pending" href="/onaylar">
                Onayını bekleyen {me.pendingApprovals}
              </Link>
              <span className={stil.metin1}>
                <span className="k-avatar" aria-hidden="true">
                  {bas(me.name)}
                </span>
                <span>
                  <strong>Sen</strong> · {me.roleName}
                </span>
              </span>
              <button className="k-link" type="button" onClick={logout}>
                Çıkış
              </button>
            </span>
          </div>
        </header>
        {warn ? (
          <div className={`k-body ${stil.kutu2}`}>
            <p className={`k-note ${stil.metin2}`} role="status">
              İşlem yapmazsan oturumun birkaç dakika içinde kapanacak.{' '}
              <button className="k-link" type="button" onClick={refresh}>
                Oturumu sürdür
              </button>
            </p>
          </div>
        ) : null}
        <div className="k-body">
          <nav className="k-nav" aria-label="Yönetim konsolu">
            {MENU.map((g, gi) => {
              const items = g.ogeler.filter((i) => 'sonra' in i || !i.izin || me.permissions[i.izin]);
              if (items.length === 0) return null;
              // Grup ayrımı (sahip isteği, 6 Aralık 2026): her grup ayrı blok, başlıkta renk noktası, öğeler içeride
              return (
                <div key={g.grup} className="k-nav-blok">
                  <span className="k-nav-group">
                    <span
                      className="k-nav-nokta"
                      style={{ background: GRUP_RENK[gi % GRUP_RENK.length] }}
                      aria-hidden="true"
                    />
                    {g.grup}
                  </span>
                  {items.map((i) =>
                    'sonra' in i ? (
                      <span key={i.ad} className="k-soon">
                        {i.ad}
                        <span>yakında</span>
                      </span>
                    ) : (
                      <Link
                        key={i.href}
                        href={i.href}
                        aria-current={path === i.href || path.startsWith(`${i.href}/`) ? 'page' : undefined}
                      >
                        {i.ad}
                        {i.rozet === 'onay' ? (
                          <span className={stil.metin3}>{me.pendingApprovals}</span>
                        ) : null}
                        {i.rozet === 'basvuru' && me.pendingGalleryApplications > 0 ? (
                          <span className={stil.metin3}>{me.pendingGalleryApplications}</span>
                        ) : null}
                        {i.rozet === 'kvkk' && me.openKvkk > 0 ? (
                          <span className={stil.metin3}>{me.openKvkk}</span>
                        ) : null}
                        {i.rozet === 'destek' && me.openSupport > 0 ? (
                          <span className={stil.metin4}>{me.openSupport}</span>
                        ) : null}
                        {i.rozet === 'moderasyon' && me.overdueReports > 0 ? (
                          <span className={stil.metin5}>{me.overdueReports} süre aştı</span>
                        ) : null}
                        {i.rozet === 'gorsel' && (me.pendingImages ?? 0) > 0 ? (
                          <span className={stil.metin5} title="Görsel bekleyen yayındaki talepler">
                            {me.pendingImages} görselsiz
                          </span>
                        ) : null}
                        {i.rozet === 'teknik' && (me.openSpecReports ?? 0) > 0 ? (
                          <span className={stil.metin5} title="Açık teknik özellik bildirimleri">
                            {me.openSpecReports} bildirim
                          </span>
                        ) : null}
                        {i.rozet === 'eksik' && (me.newMissingReports ?? 0) > 0 ? (
                          <span className={stil.metin5} title="Bakılmamış eksik araç bildirimleri">
                            {me.newMissingReports} yeni
                          </span>
                        ) : null}
                        {i.rozet === 'entegrasyon' && me.integrationWarnings > 0 ? (
                          <span className={stil.metin3}>{me.integrationWarnings} uyarı</span>
                        ) : null}
                      </Link>
                    ),
                  )}
                </div>
              );
            })}
          </nav>
          <main className="k-main">{children}</main>
        </div>
      </div>
    </KonsolContext.Provider>
  );
}
