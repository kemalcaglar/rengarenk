import { type NextRequest, NextResponse } from 'next/server';
import { EIDS_COOKIE } from '../../../lib/eids';
import { siteAdresi } from '../../../lib/google';
import { api } from '../../../lib/oturum';

/**
 * "e-Devlet ile doğrula" (EİDS Faz 1). İstemci API'den aldığı jetonla buraya gelir; jeton httpOnly çereze yazılır ve
 * kişi Bakanlığın giriş adresine (`eids.ticaret.gov.tr/oturum?firmaKodu=…`) gider. Mobilde aynı akış uygulama içi
 * tarayıcıda çalışır.
 */
export async function GET(req: NextRequest) {
  const t = req.nextUrl.searchParams.get('t') ?? '';
  const r = t ? await api(req, '/eids/oturum/yonlendir', { token: t }) : null;
  if (!r?.ok) {
    const u = siteAdresi(req, '/eids/sonuc');
    u.searchParams.set('mesaj', 'Doğrulama oturumu bulunamadı ya da süresi doldu; lütfen yeniden başlatın');
    return NextResponse.redirect(u);
  }
  const { adres } = (await r.json()) as { adres: string };
  const res = NextResponse.redirect(adres);
  res.cookies.set(EIDS_COOKIE, t, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/eids',
    maxAge: 900,
  });
  return res;
}
