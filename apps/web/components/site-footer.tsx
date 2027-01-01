import Link from 'next/link';
import { CerezTercihleri } from './cerez-tercihleri';
import { Logo } from './logo';
import stil from './site-footer.module.css';

const SUTUNLAR: { baslik: string; baglantilar: { ad: string; href: string }[] }[] = [
  {
    baslik: 'Rengarenksite',
    baglantilar: [
      { ad: 'Talep oluştur', href: '/talep-olustur' },
      { ad: 'Talepler', href: '/talepler' },
      { ad: 'Hakkımızda', href: '/hakkimizda' },
      { ad: 'Fiyatlar', href: '/fiyatlar' },
      { ad: 'Yardım ve destek', href: '/yardim' },
      { ad: 'İletişim', href: '/iletisim' },
    ],
  },
  {
    baslik: 'Galeriler için',
    baglantilar: [
      { ad: '30 gün ücretsiz dene', href: '/kurumsal-basvuru' },
      { ad: 'Galeri sözleşmesi', href: '/galeri-sozlesmesi' },
    ],
  },
  {
    baslik: 'Yasal',
    baglantilar: [
      { ad: 'Kullanım koşulları', href: '/kullanim-kosullari' },
      { ad: 'Gizlilik politikası ve KVKK', href: '/kvkk' },
      { ad: 'Çerez aydınlatma metni', href: '/cerez-aydinlatma' },
      { ad: 'Mesafeli satış sözleşmesi', href: '/mesafeli-sozlesme' },
      { ad: 'Ön bilgilendirme formu', href: '/on-bilgilendirme' },
      { ad: 'Teslimat ve iade şartları', href: '/teslimat-ve-iade' },
      { ad: 'Künye', href: '/kunye' },
    ],
  },
];

/**
 * Alt bilgi (sahip isteği, 14 Aralık 2026: yeniden düzenlendi, gereksizler kaldırıldı). Solda logo ve kısa tanıtım,
 * yanında üç sütun bağlantı, altta telif satırı, "Veri kaynakları" (il komşulukları OpenStreetMap kökenli, CC BY-SA
 * atıf ister), "Çerez tercihleri" (izin her zaman geri alınabilir; Karar 35, 59) ve iyzico logo bandı (iyzico'nun web
 * sitesi ölçütleri, 8 Aralık 2026; logo paketinden, değiştirilmeden). "Künye" e-ticaret yönetmeliği md. 5 gereği.
 * Katalog artık Rengarenksite'nin kendi verisi; VehiclesDB atfı kaldırıldı.
 */
export function SiteFooter() {
  return (
    <footer className={stil.footer}>
      <div className={stil.ust}>
        <div className={stil.marka}>
          <Logo />
          <p className={stil.slogan}>Aradığınız aracı söyleyin, satıcı sizi bulsun.</p>
          <p className={stil.not}>
            Rengarenksite araç satışına aracılık etmez; alıcı ve satıcı doğrudan görüşür. Ücret yalnızca
            Rengarenksite’nin kendi hizmetleri için alınır.
          </p>
        </div>
        {SUTUNLAR.map((s) => (
          <nav key={s.baslik} aria-label={s.baslik} className={stil.sutun}>
            <h2 className={stil.baslik}>{s.baslik}</h2>
            <ul className={stil.liste}>
              {s.baglantilar.map((b) => (
                <li key={b.href}>
                  <Link href={b.href}>{b.ad}</Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className={stil.alt}>
        <span className={stil.altBaglantilar}>
          <span>© {new Date().getFullYear()} Rengarenksite</span>
          <Link href="/veri-kaynaklari">Veri kaynakları</Link>
          <CerezTercihleri />
        </span>
        {/* biome-ignore lint/performance/noImgElement: durağan SVG logo bandı */}
        <img
          src="/odeme/iyzico-logo-bandi.svg"
          alt="iyzico ile Öde, Mastercard, Visa, American Express, Troy"
          width={429}
          height={32}
          className={stil.odeme}
        />
      </div>
    </footer>
  );
}
