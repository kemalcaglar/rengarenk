import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getCategories } from '../../../../lib/kategoriler';
import { TalepDetay, type TalepVeri } from './detay';
import stil from './page.module.css';

const API = process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

async function talep(no: string): Promise<TalepVeri | null> {
  if (!/^\d{5,12}$/.test(no)) return null;
  const r = await fetch(`${API}/talepler/${no}`, {
    cache: 'no-store',
    signal: AbortSignal.timeout(4000),
  }).catch(() => null);
  return r?.ok ? ((await r.json()) as TalepVeri) : null;
}

export async function generateMetadata({ params }: { params: Promise<{ no: string }> }): Promise<Metadata> {
  const t = await talep((await params).no);
  return { title: t ? `${t.baslik} · Rengarenksite` : 'Talep bulunamadı · Rengarenksite' };
}

/**
 * Talep detayı (üç kolonlu tasarım, sahip onayı 15 Aralık 2026; Karar 08, 11.4, 24, 29). Sunucuda çizilir; telefon
 * numarası yalnızca izin verildiyse ve giriş yapmış kullanıcıya görünür.
 */
export default async function TalepSayfasi({ params }: { params: Promise<{ no: string }> }) {
  const { no } = await params;
  const [t, kategoriler] = await Promise.all([talep(no), getCategories()]);
  if (!t) notFound();
  const benzer = await fetch(
    `${API}/talepler?${new URLSearchParams(
      t.gorunum.katalog.seri
        ? {
            kategori: t.category.slug,
            marka: t.data.alanlar.model ? String((t.data.alanlar.model as { make: string }).make) : '',
          }
        : { kategori: t.category.slug },
    ).toString()}&boyut=4`,
    { cache: 'no-store', signal: AbortSignal.timeout(3000) },
  )
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  const kat = kategoriler.find(
    (c) => c.slug === t.category.slug || c.children.some((x) => x.slug === t.category.slug),
  );
  return (
    <main className={`rr-sayfa ${stil.kutu1}`}>
      {/* Kategoriler kenar menüsü yok: üç kolonlu tasarım sayfanın tamamını kullanır (sahip onayı, 15 Aralık 2026) */}
      <TalepDetay
        t={t}
        ustKategori={kat && kat.slug !== t.category.slug ? { slug: kat.slug, name: kat.name } : null}
        benzer={(
          (benzer?.sonuclar ?? []) as {
            no: number;
            baslik: string;
            il: string | null;
            yilMin: number | null;
            yilMax: number | null;
          }[]
        )
          .filter((b) => b.no !== t.no)
          .slice(0, 3)}
      />
    </main>
  );
}
