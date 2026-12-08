import Link from 'next/link';
import { CerezTercihleri } from './cerez-tercihleri';
import stil from './site-footer.module.css';

/**
 * Alt bilgi (tasarım: Anasayfa.dc.html). "Veri kaynakları" ve VehiclesDB atfı tasarımda yok; açık veri
 * lisansları sitede görünür bir atıf istediği için aynı biçimde eklendi (CC BY 4.0). "Çerez tercihleri" de tasarımda yok;
 * reklam ölçümü izni her zaman geri alınabilsin diye eklendi (Karar 35, 59). "Künye" de tasarımda yok; e-ticaret
 * yönetmeliği md. 5 hizmet sağlayıcı bilgilerinin sitede görünmesini istiyor. İkinci satır (Hakkımızda, Teslimat ve iade,
 * Gizlilik, Mesafeli satış sözleşmesi ve iyzico ile Visa, Mastercard logoları) iyzico'nun web sitesi ölçütleri için
 * (8 Aralık 2026); logo bandı iyzico'nun logo paketinden, değiştirilmeden.
 */
export function SiteFooter() {
  return (
    <footer className={stil.kutu1}>
      <div className={stil.kutu2}>
        <span>rengarenksite · Aradığın aracı söyle, satıcı seni bulsun.</span>
        <span className={stil.metin1}>
          <Link href="/yardim">Yardım ve destek</Link>
          <Link href="/kullanim-kosullari">Kullanım koşulları</Link>
          <Link href="/kvkk">KVKK</Link>
          <Link href="/kunye">Künye</Link>
          <CerezTercihleri />
          <Link href="/veri-kaynaklari">Veri kaynakları</Link>
          <a href="https://vehiclesdb.com" rel="noreferrer">
            Vehicle data by VehiclesDB
          </a>
        </span>
      </div>
      <div className={stil.kutu3}>
        <span className={stil.metin1}>
          <Link href="/hakkimizda">Hakkımızda</Link>
          <Link href="/teslimat-ve-iade">Teslimat ve iade şartları</Link>
          <Link href="/gizlilik">Gizlilik politikası</Link>
          <Link href="/mesafeli-sozlesme">Mesafeli satış sözleşmesi</Link>
          <Link href="/on-bilgilendirme">Ön bilgilendirme formu</Link>
        </span>
        {/* biome-ignore lint/performance/noImgElement: durağan SVG logo bandı */}
        <img
          src="/odeme/iyzico-logo-bandi.svg"
          alt="iyzico ile Öde, Mastercard, Visa, American Express, Troy"
          width={429}
          height={32}
          className={stil.gorsel1}
        />
      </div>
    </footer>
  );
}
