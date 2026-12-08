import type { Metadata } from 'next';
import { Markdown } from '../../../components/markdown';
import stil from '../../../components/yasal-metin.module.css';

export const metadata: Metadata = { title: 'Rengarenksite · Hakkımızda' };

/**
 * Hakkımızda (iyzico web sitesi ölçütü, 8 Aralık 2026). Hizmet sağlayıcının resmî bilgileri depoda tutulmaz, Künye
 * sayfasında (yasal metin, sahip onayıyla) durur; bu sayfa ona bağlantı verir.
 */
const METIN = `Rengarenksite, Türkiye'nin tersine ilan pazaryeridir. Alıcı ilan ilan gezmek yerine aradığı aracı bir kez talep olarak yayınlar; uygun aracı olan galeriler ve bireysel satıcılar ona yazar.

### Ne yapıyoruz

- **Alıcılar** marka, model, kasa, paket, yıl, kilometre, bütçe ve şehirle talebini dakikalar içinde oluşturur. İlk talep ücretsizdir.
- **Galeriler** portföylerine uyan talepleri kendiliğinden görür, ekipleriyle birlikte alıcılara yazar.
- **Bireysel satıcılar** aracına uygun bir talep gördüğünde alıcıya doğrudan yazar.
- Yazışmalar platform içinde olur; telefon numarası kişi izin vermedikçe gizli kalır.

### İlkelerimiz

- Rengarenksite araç satmaz ve araç satışının tarafı değildir. Aracın ödemesi ve teslimi alıcı ile satıcı arasında yapılır.
- Araç satışından komisyon alınmaz. Yalnızca kendi hizmetlerimiz (ek talep hakkı, ilk mesaj hakkı, öne çıkarma, galeri paketi) ücretlidir.
- Galeri hesapları yetki belgesi ve ticari bilgileriyle incelenerek açılır; kapora gibi riskli mesajlar uyarıyla işaretlenir, şikâyetler incelenir.
- Kişisel veriler KVKK'ya uygun işlenir; sunucularımız Amazon Web Services Frankfurt bölgesindedir.

### Ödeme

Web'deki ücretli hizmetler kredi veya banka kartıyla, iyzico ödeme altyapısı üzerinden ödenir; kart bilgileri Rengarenksite'de saklanmaz. Mobil uygulamadaki satın almalar App Store ve Google Play üzerinden yapılır.

### Bize ulaşın

Hizmet sağlayıcının unvanı, vergi bilgileri, adresi ve iletişim bilgileri [Künye](/kunye) sayfasındadır. Sorularınız için [Yardım ve destek](/yardim).`;

export default function Page() {
  return (
    <main className={`rr-sayfa ${stil.kutu1}`}>
      <article className={stil.kutu2} aria-labelledby="baslik">
        <h1 id="baslik" className={stil.baslik1}>
          Hakkımızda
        </h1>
        <div className={stil.kutu3}>
          <Markdown text={METIN} />
        </div>
      </article>
    </main>
  );
}
