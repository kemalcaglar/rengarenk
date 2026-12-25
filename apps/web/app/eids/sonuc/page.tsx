import Link from 'next/link';
import { GirisCerceve } from '../../../components/giris-cerceve';
import stil from './page.module.css';

/** e-Devlet doğrulamasının sonucu (dönülecek sayfa bilinmiyorsa) */
export default async function EidsSonuc({
  searchParams,
}: {
  searchParams: Promise<{ sonuc?: string; mesaj?: string }>;
}) {
  const { sonuc, mesaj } = await searchParams;
  const ok = sonuc === 'tamam';
  return (
    <GirisCerceve>
      <main className={`rr-sayfa ${stil.kutu}`}>
        <h1 className={stil.baslik}>
          {ok ? 'e-Devlet ile doğrulandı' : 'e-Devlet doğrulaması tamamlanmadı'}
        </h1>
        <p className={ok ? stil.tamam : stil.hata}>
          {(mesaj ?? (ok ? 'Doğrulama tamamlandı.' : 'Doğrulama tamamlanmadı.')).slice(0, 300)}
        </p>
        <p className={stil.metin}>
          <Link href="/garajim">Garajım</Link> ·{' '}
          <Link href="/galeri-paneli?bolum=portfoy">Galeri paneli</Link> · <Link href="/">Ana sayfa</Link>
        </p>
      </main>
    </GirisCerceve>
  );
}
