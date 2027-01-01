import { randomBytes } from 'node:crypto';
import { notFound } from 'next/navigation';
import { GirisCerceve } from '../../../components/giris-cerceve';
import { API } from '../../../lib/oturum';
import stil from '../../eids/sonuc/page.module.css';

export const dynamic = 'force-dynamic';

/**
 * Sahte e-Devlet (yalnızca API'de EIDS_PROVIDER=fake: geliştirme ve kapalı test). Bakanlığın giriş ekranının yerine
 * geçer ve dönüş adresine Bakanlıkla aynı parametrelerle (`yetkiKodu`, `durum`) döner.
 */
export default async function SahteEdevlet() {
  const ad = await fetch(`${API}/eids/saglayici`, { cache: 'no-store' })
    .then((r) => (r.ok ? (r.json() as Promise<{ ad: string }>) : null))
    .catch(() => null);
  if (ad?.ad !== 'fake') notFound();
  const kod = `SAHTE${randomBytes(8).toString('hex').toUpperCase()}`.slice(0, 20);
  const git = (yetkiKodu: string | null, durum: string) =>
    `/eids/donus?${new URLSearchParams({ ...(yetkiKodu ? { yetkiKodu } : {}), durum })}`;
  return (
    <GirisCerceve>
      <main className={`rr-sayfa ${stil.kutu}`}>
        <h1 className={stil.baslik}>Sahte e-Devlet</h1>
        <p className={stil.metin}>
          Bu ekran yalnızca deneme ortamındadır; gerçek sistemde burada e-Devlet giriş ekranı açılır.
          Seçiminize göre Ticaret Bakanlığı'nın dönüşü taklit edilir.
        </p>
        <a href={git(kod, 'Doğrulama başarılı')} className={stil.tamam}>
          Giriş yap (doğrulama başarılı)
        </a>
        <a href={git('SAHTEHATA', 'Yetki kodu hatalı')} className={stil.hata}>
          Süresi dolmuş yetki kodu (TB-0002)
        </a>
        <a href={git(null, 'Kullanıcı işlemi iptal etti')} className={stil.hata}>
          Vazgeç
        </a>
      </main>
    </GirisCerceve>
  );
}
