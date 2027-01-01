import {
  DEFAULT_PRICE_BOOK,
  fiyatYaz,
  PAID_PLAN_KEYS,
  PRODUCT_GROUP_NAMES,
  PRODUCTS,
  type PriceBook,
  type ProductGroup,
  plansOf,
  productPrice,
  VAT_RATE,
} from '@rengarenk/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import yasal from '../../../components/yasal-metin.module.css';
import stil from './page.module.css';

export const metadata: Metadata = {
  title: 'Rengarenksite · Fiyatlar ve paketler',
  description: 'Rengarenksite galeri paketleri ve ek hizmet fiyatları. Araç satışından komisyon alınmaz.',
};

const API = process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

/** Yürürlükteki fiyat listesi (`GET /fiyatlar`, konsol › Kurallar ve fiyatlar); okunamazsa başlangıç değerleri */
async function fiyatListesi(): Promise<PriceBook> {
  try {
    const r = await fetch(`${API}/fiyatlar`, {
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(3000),
    });
    if (r.ok) return (await r.json()) as PriceBook;
  } catch {
    // başlangıç değerlerine düşer
  }
  return DEFAULT_PRICE_BOOK;
}

const kdvDahil = (n: number) => fiyatYaz(Math.round(n * (100 + VAT_RATE)) / 100);
const GRUPLAR: ProductGroup[] = ['talep', 'one_cikarma', 'mesaj', 'garaj'];
const GRUP_NOTU: Partial<Record<ProductGroup, string>> = {
  talep: 'İlk talep ücretsizdir.',
  mesaj: 'Bir talebe ilk mesajı atarken, günlük ücretsiz haklarınız bittiğinde kullanılır; süresi dolmaz.',
  garaj: 'Garajınızda aynı anda bir araç ücretsizdir.',
};

/**
 * Fiyatlar ve paketler (iyzico web sitesi ölçütü; tanıtım sitesindeki fiyatlar.html'in yerine, 25 Aralık 2026).
 * Fiyatlar konsoldaki fiyat listesinden okunur; burada sabit fiyat yazılmaz.
 */
export default async function Page() {
  const kitap = await fiyatListesi();
  const paketler = plansOf(kitap);
  return (
    <main className={`rr-sayfa ${yasal.kutu1}`}>
      <article className={stil.kutu1} aria-labelledby="baslik">
        <h1 id="baslik" className={yasal.baslik1}>
          Fiyatlar ve paketler
        </h1>
        <p className={stil.giris}>
          Araç satışından komisyon alınmaz. Yalnızca Rengarenksite'nin kendi hizmetleri ücretlidir: galeri
          paketleri ve isteğe bağlı ek hizmetler. Web'deki ödemeler iyzico altyapısıyla, kredi veya banka
          kartıyla (3D Secure) alınır.
        </p>

        <section aria-labelledby="paketler" className={stil.bolum}>
          <h2 id="paketler" className={stil.baslik2}>
            Galeri paketleri
          </h2>
          <p className={stil.not}>
            Yetki belgeli galeriler için. İlk 30 gün ücretsiz deneme; kart bilgisi istenmez ve deneme
            kendiliğinden ücretliye geçmez. Aylık ya da yıllık ödenir, dönem sonunda kayıtlı karttan
            yenilenir; dilediğiniz zaman iptal edebilirsiniz.
          </p>
          <div className={stil.paketler}>
            {PAID_PLAN_KEYS.map((k) => {
              const p = paketler[k];
              const ozellikler = [
                p.portfoy === null ? 'Sınırsız portföy' : `${p.portfoy} araçlık portföy`,
                `Günde ${p.gunlukMesaj} ilk mesaj hakkı`,
                `Ayda ${p.aylikTalep} talep açma hakkı`,
                `Ayda ${p.oneCikarma} öne çıkarma (7 gün üst sıra)`,
                `${p.calisan} çalışan kullanıcı`,
                p.api
                  ? 'Toplu yükleme, otomatik eşleşme ve API bağlantısı'
                  : p.toplu
                    ? 'Excel/CSV ile toplu yükleme ve otomatik eşleşme'
                    : 'Portföy elle eklenir',
              ];
              return (
                <div key={k} className={stil.paket}>
                  <h3 className={stil.paketAd}>{p.ad}</h3>
                  <p className={stil.fiyat}>
                    {fiyatYaz(p.aylik)} TL <span className={stil.birim}>/ ay + KDV</span>
                  </p>
                  <p className={stil.kucuk}>
                    KDV dahil {kdvDahil(p.aylik)} TL / ay · Yıllık {fiyatYaz(p.yillik)} TL + KDV (KDV dahil{' '}
                    {kdvDahil(p.yillik)} TL)
                  </p>
                  <ul className={stil.liste}>
                    {ozellikler.map((o) => (
                      <li key={o}>{o}</li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
          <p className={stil.not}>
            Fiyatlara %{VAT_RATE} KDV eklenir. Üst pakete hemen geçilir; o dönem için yalnızca kalan sürenin
            fiyat farkı alınır. Alt pakete ya da aylık/yıllık değişikliğine geçiş sonraki dönemde başlar.
            İptal dönem sonunda geçerli olur. Ayrıntılar:{' '}
            <Link href="/galeri-sozlesmesi">Galeri hizmet sözleşmesi</Link> ve{' '}
            <Link href="/teslimat-ve-iade">Teslimat ve iade şartları</Link>.
          </p>
        </section>

        <section aria-labelledby="ek" className={stil.bolum}>
          <h2 id="ek" className={stil.baslik2}>
            Ek hizmetler
          </h2>
          <p className={stil.not}>
            Alıcılar ve satıcılar için isteğe bağlı, tek seferlik hizmetler. Fiyatlar KDV dahildir.
          </p>
          <div className={stil.gruplar}>
            {GRUPLAR.map((g) => (
              <div key={g} className={stil.grup}>
                <h3 className={stil.grupAd}>{PRODUCT_GROUP_NAMES[g]}</h3>
                {GRUP_NOTU[g] ? <p className={stil.kucuk}>{GRUP_NOTU[g]}</p> : null}
                <dl className={stil.satirlar}>
                  {PRODUCTS.filter((u) => u.grup === g).map((u) => (
                    <div key={u.key} className={stil.satir}>
                      <dt>{u.ad}</dt>
                      <dd>{fiyatYaz(productPrice(kitap, u.key) ?? u.tl)} TL</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </div>
          <p className={stil.not}>
            Hizmetler ödeme onaylanınca hesabınıza tanımlanır. Mobil uygulamada satın alırken App Store ve
            Google Play fiyatları geçerlidir. Cayma ve iade koşulları:{' '}
            <Link href="/teslimat-ve-iade">Teslimat ve iade şartları</Link> ve{' '}
            <Link href="/mesafeli-sozlesme">Mesafeli hizmet sözleşmesi</Link>.
          </p>
        </section>
      </article>
    </main>
  );
}
