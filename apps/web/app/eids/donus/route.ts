import { type NextRequest, NextResponse } from 'next/server';
import { EIDS_COOKIE, type EidsDonus } from '../../../lib/eids';
import { siteAdresi } from '../../../lib/google';
import { api } from '../../../lib/oturum';

/**
 * Bakanlığa bildirilen dönüş adresi (`https://rengarenksite.com/eids/donus?yetkiKodu=…&durum=…`). Yetki kodu 2 dakika
 * geçerli: çerezdeki jetonla hemen API'ye iletilir, API kullanıcı kodunu alır. Mobilde başlatılan doğrulamanın sonucu
 * `rengarenk://eids` ile uygulamaya, web'de başlatılanın sonucu doğrulamanın başladığı sayfaya döner.
 */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const t = req.cookies.get(EIDS_COOKIE)?.value ?? '';
  let s: EidsDonus = {
    platform: 'web',
    hedef: '/eids/sonuc',
    sonuc: 'hata',
    mesaj: "Doğrulama oturumu bulunamadı; lütfen e-Devlet doğrulamasını Rengarenksite'den yeniden başlatın",
  };
  if (t) {
    const r = await api(req, '/eids/donus', {
      token: t,
      yetkiKodu: q.get('yetkiKodu'),
      durum: q.get('durum')?.slice(0, 500) ?? null,
    });
    s = r.ok
      ? ((await r.json()) as EidsDonus)
      : { ...s, mesaj: 'e-Devlet doğrulamasına şu an ulaşılamıyor; lütfen biraz sonra yeniden deneyin' };
  }
  let hedef: string | URL;
  if (s.platform === 'mobil') {
    const u = new URL('rengarenk://eids');
    u.searchParams.set('sonuc', s.sonuc);
    u.searchParams.set('mesaj', s.mesaj);
    hedef = u.toString();
  } else {
    const u = siteAdresi(req, s.hedef);
    if (s.hedef.startsWith('/eids/sonuc')) {
      u.searchParams.set('sonuc', s.sonuc);
      u.searchParams.set('mesaj', s.mesaj);
    } else {
      u.searchParams.set('eids', s.sonuc);
      if (s.sonuc === 'hata') u.searchParams.set('eidsMesaj', s.mesaj);
    }
    hedef = u;
  }
  const res = NextResponse.redirect(hedef);
  res.cookies.set(EIDS_COOKIE, '', { path: '/eids', maxAge: 0 });
  return res;
}
