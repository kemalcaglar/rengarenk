import type { DonanimGrubu } from './teknik.js';
import { etiketNorm } from './teknik-metin.js';

/**
 * Donanım listesi (sahip isteği, 7 Aralık 2026): talep sayfasında, konsolda (tik kutuları) ve ajanın araştırmasında
 * yalnızca bu öğeler kullanılır; gruplar ve öğeler bu sırayla gösterilir. Modele ya da pakete değil tek araca bağlı
 * seçenekler (metalik boya, spor jant, spor egzoz, arka spoiler, arka eğlence ekranı) talepte seçilemediği için listede
 * yok; aynı şeyi anlatan öğeler birleşti (BAS ve acil fren desteği, sunroof ve elektrikli sunroof, panoramik cam tavan
 * yalnızca dış donanımda, dijital klima otomatik klimada).
 *
 * `esle`: serbest metindeki karşılığı (`etiketNorm` ile sadeleşmiş metinde aranır; öğenin adı her zaman eşleşir),
 * `haric`: eşleşse de bu öğe sayılmaz (ör. "Adaptif hız sabitleyici" "Hız sabitleyici" değildir).
 */
interface DonanimOgesi {
  ad: string;
  esle?: RegExp;
  haric?: RegExp;
}

const G = (ad: string, ogeler: (string | DonanimOgesi)[]) => ({
  ad,
  ogeler: ogeler.map((o) => (typeof o === 'string' ? { ad: o } : o)),
});

export const DONANIM_LISTESI: readonly { ad: string; ogeler: readonly DonanimOgesi[] }[] = [
  G('Güvenlik', [
    { ad: 'ABS', esle: /\babs\b|kilitlenme onleyici/ },
    { ad: 'ESP / ESC', esle: /\b(esp|esc|vsc|dsc|vdc)\b|denge kontrol|stabilite/ },
    { ad: 'ASR / TCS', esle: /\b(asr|tcs|trc)\b|cekis kontrol|patinaj/ },
    { ad: 'EBD', esle: /\bebd\b|fren kuvveti dagit|elektronik fren dagit/ },
    {
      ad: 'BAS (Acil Fren Desteği)',
      esle: /\bbas\b|fren deste[gk]|fren yardim|brake assist/,
      haric: /otonom|carpisma|aeb/,
    },
    { ad: 'Yokuş Kalkış Desteği', esle: /yokus|hill (start|hold)|rampa kalkis/ },
    { ad: 'Sürücü Hava Yastığı', esle: /surucu (on )?hava yastig/ },
    { ad: 'Yolcu Hava Yastığı', esle: /yolcu (on )?hava yastig/ },
    { ad: 'Yan Hava Yastıkları', esle: /yan hava yastig/ },
    { ad: 'Perde Hava Yastıkları', esle: /perde (tipi )?hava yastig/ },
    { ad: 'Diz Hava Yastığı', esle: /diz hava yastig/ },
    { ad: 'ISOFIX', esle: /isofix/ },
    { ad: 'Lastik Basınç Sensörü', esle: /lastik basin/ },
    { ad: 'Şerit Takip Asistanı', esle: /serit (takip|koruma|izleme|ortalama|tutma)|lane (keep|assist)/ },
    { ad: 'Şerit Değiştirme Asistanı', esle: /serit degistir/ },
    { ad: 'Kör Nokta Uyarı Sistemi', esle: /kor nokta|blind spot/ },
    { ad: 'Çarpışma Önleme Sistemi', esle: /carpisma (onleme|onleyici|uyari)|otonom acil fren|\baeb\b/ },
    {
      ad: 'Adaptif Hız Sabitleyici',
      esle: /adaptif hiz sabit|akilli hiz sabit|adaptive cruise|\bacc\b|radarli hiz sabit/,
    },
    { ad: 'Yorgunluk Tespit Sistemi', esle: /yorgunluk|surucu dikkat|dikkat (uyari|asistan)/ },
  ]),
  G('İç Donanım', [
    { ad: 'Deri Koltuk', esle: /deri koltuk|deri doseme|tam deri/, haric: /yari deri|kismi deri|deri kumas/ },
    { ad: 'Yarı Deri Koltuk', esle: /yari deri|kismi deri|deri kumas karisim/ },
    { ad: 'Kumaş Koltuk', esle: /kumas (koltuk|doseme)/, haric: /deri/ },
    {
      ad: 'Elektrikli Ön Koltuk',
      esle: /elektrikli .*koltuk|koltuk.*elektrikli ayar/,
      haric: /isitma|sogutma|havalandir|hafiza|bel deste/,
    },
    { ad: 'Isıtmalı Ön Koltuk', esle: /isitma(li)? .*koltuk|koltuk isitma/ },
    { ad: 'Soğutmalı Ön Koltuk', esle: /sogutma(li)? .*koltuk|havalandirmali .*koltuk|koltuk sogutma/ },
    { ad: 'Hafızalı Koltuk', esle: /hafiza(li)? .*koltuk|koltuk hafiza/ },
    { ad: 'Elektrikli Bel Desteği', esle: /bel deste[gk]/ },
    { ad: 'Deri Direksiyon', esle: /deri (kapli )?direksiyon/ },
    { ad: 'Isıtmalı Direksiyon', esle: /isitma(li)? direksiyon|direksiyon isitma/ },
    {
      ad: 'Yükseklik Ayarlı Direksiyon',
      esle: /direksiyon.*(yukseklik|derinlik) ayar|(yukseklik|derinlik) ayarli direksiyon|ayarlanabilir direksiyon/,
    },
    { ad: 'Deri Vites Topuzu', esle: /deri .*vites/ },
    { ad: 'Kol Dayama', esle: /kol dayama/, haric: /arka .*kol dayama/ },
    { ad: 'Arka Kol Dayama', esle: /arka .*kol dayama/ },
    { ad: 'Ambiyans Aydınlatma', esle: /ambiyans|ambient|ortam aydinlat/ },
    { ad: 'Otomatik Kararan İç Dikiz Aynası', esle: /kararan .*(ic|dikiz)|elektrokromik/ },
    { ad: 'Elektrikli Arka Perde', esle: /arka (cam )?perde|arka cam gunes perde/ },
  ]),
  G('Konfor', [
    { ad: 'Anahtarsız Giriş', esle: /anahtarsiz giris|keyless (entry|go)/ },
    {
      ad: 'Anahtarsız Çalıştırma',
      esle: /anahtarsiz calistir|dugme ile calistir|push start|calistirma dugme/,
    },
    { ad: 'Start / Stop', esle: /start ?stop|dur kalk/, haric: /dugme/ },
    {
      ad: 'Otomatik Klima',
      esle: /otomatik klima|dijital klima|klima otomatik|tam otomatik klima/,
    },
    { ad: 'Çift Bölgeli Klima', esle: /(cift|iki|2) bolge/ },
    { ad: 'Üç Bölgeli Klima', esle: /(uc|3) bolge/ },
    { ad: 'Elektrikli Camlar', esle: /elektrikli (on |arka |on ve arka )?cam(lar)?\b/, haric: /tavan/ },
    { ad: 'Elektrikli Katlanır Aynalar', esle: /katlan(ir|abilir) .*ayna|ayna.*katlan/ },
    { ad: 'Isıtmalı Aynalar', esle: /isitma(li)? .*ayna|ayna.*isitma/ },
    { ad: 'Yağmur Sensörü', esle: /yagmur sensor/ },
    { ad: 'Far Sensörü', esle: /far sensor|isik sensor|otomatik far/, haric: /uzun far/ },
    { ad: 'Hız Sabitleyici', esle: /hiz sabit|cruise control/, haric: /adaptif|akilli|adaptive|radar/ },
    { ad: 'Hız Sınırlayıcı', esle: /hiz sinirla/ },
    { ad: 'Elektrikli Bagaj', esle: /elektrikli bagaj|bagaj.*elektrikli|eller serbest bagaj/ },
    { ad: 'Uzaktan Kumandalı Merkezi Kilit', esle: /merkezi kilit/ },
    { ad: 'Otomatik Park Asistanı', esle: /park (asistan|pilot)|otomatik park/ },
    { ad: 'Ön Park Sensörü', esle: /on (ve arka )?park sensor|park sensoru on/ },
    { ad: 'Arka Park Sensörü', esle: /arka park sensor|on ve arka park sensor|park sensoru arka/ },
    { ad: '360° Kamera', esle: /\b360\b|kus bakisi|surround view/ },
  ]),
  G('Multimedya ve Teknoloji', [
    { ad: 'Dokunmatik Ekran', esle: /dokunmatik/ },
    { ad: 'Navigasyon', esle: /navigasyon/ },
    { ad: 'Apple CarPlay', esle: /carplay/, haric: /kablosuz|wireless/ },
    { ad: 'Android Auto', esle: /android auto/ },
    { ad: 'Bluetooth', esle: /bluetooth/ },
    { ad: 'USB Girişi', esle: /\busb\b/ },
    { ad: 'AUX Girişi', esle: /\baux\b/ },
    { ad: 'Kablosuz Şarj', esle: /kablosuz sarj|wireless charg|induktif sarj/ },
    { ad: 'Kablosuz Apple CarPlay', esle: /(kablosuz|wireless) .*carplay/ },
    { ad: 'Sesli Komut', esle: /sesli (komut|kontrol)|ses tanima/ },
    {
      ad: 'Dijital Gösterge Paneli',
      esle: /dijital gosterge|sanal kokpit|virtual cockpit|dijital kokpit|tft gosterge/,
    },
    { ad: 'Head-Up Display', esle: /head ?up|\bhud\b/ },
    { ad: 'Geri Görüş Kamerası', esle: /geri gorus kamera|arka kamera|geri vites kamera/, haric: /\b360\b/ },
    {
      ad: 'Premium Ses Sistemi',
      esle: /premium ses|harman|\bbose\b|\bjbl\b|bang|burmester|meridian|\bbeats\b|\bfocal\b/,
    },
    {
      ad: 'Direksiyondan Kumanda',
      esle: /direksiyon(dan| uzerinden| simidinden)? .*kumanda|direksiyon kontrol/,
    },
  ]),
  G('Dış Donanım', [
    { ad: 'LED Farlar', esle: /led far|full led/, haric: /adaptif|matrix|gunduz|sis|arka/ },
    { ad: 'Xenon Farlar', esle: /xenon|\bhid\b far/ },
    { ad: 'Adaptif LED Farlar', esle: /adaptif .*far|matrix|akilli far|viraj aydinlat/ },
    { ad: "Gündüz LED'leri", esle: /gunduz/ },
    { ad: 'Sis Farları', esle: /sis (far|lamba)/ },
    { ad: 'Otomatik Uzun Far', esle: /otomatik uzun far|uzun far asistan|akilli uzun far|high beam/ },
    { ad: 'Follow Me Home', esle: /follow me|eve kadar|beni eve/ },
    { ad: 'Sunroof', esle: /sunroof|acilir tavan|elektrikli cam tavan/, haric: /panoramik/ },
    { ad: 'Panoramik Cam Tavan', esle: /panoramik/ },
    { ad: 'Elektrikli Yan Aynalar', esle: /elektrikli .*ayna/, haric: /katlan|isitma|ic dikiz/ },
    { ad: 'Isıtmalı Ön Cam', esle: /isitma(li)? on cam|on cam isitma/ },
    { ad: 'Arka Cam Rezistansı', esle: /arka cam (rezistans|bugu|isitma)|rezistans/ },
    { ad: 'Alaşım Jant', esle: /alasim|alumin|hafif metal jant/ },
    { ad: 'Tavan Rayı', esle: /tavan ray/ },
  ]),
];

/** Serbest metindeki öğenin listedeki karşılıkları (yoksa boş): "Mobil Entegrasyon - Android Auto" → Android Auto */
export function donanimEsle(metin: string): { grup: string; oge: string }[] {
  const n = etiketNorm(metin);
  if (!n) return [];
  const out: { grup: string; oge: string }[] = [];
  for (const g of DONANIM_LISTESI)
    for (const o of g.ogeler) {
      const ad = etiketNorm(o.ad);
      if (n === ad || ((o.esle?.test(n) ?? false) && !(o.haric?.test(n) ?? false)))
        out.push({ grup: g.ad, oge: o.ad });
    }
  return out;
}

/**
 * Kayıttaki donanımı listeye göre düzenler: öğeler listedeki adıyla, grup ve sıra listedeki gibi. Karşılığı olmayanlar
 * `disarida`'da döner (talep sayfasında gösterilmez; konsolda listelenir).
 */
export function donanimDuzenle(gruplar: readonly DonanimGrubu[] | null | undefined): {
  liste: DonanimGrubu[];
  disarida: string[];
} {
  const secili = new Set<string>();
  const disarida: string[] = [];
  for (const g of gruplar ?? [])
    for (const o of g.ogeler) {
      const e = donanimEsle(o);
      if (e.length) for (const x of e) secili.add(`${x.grup}|${x.oge}`);
      else disarida.push(o);
    }
  return { liste: donanimListesi(secili), disarida: [...new Set(disarida)] };
}

/** Seçili "grup|öğe" anahtarlarından listedeki sırayla gruplar (boş grup gelmez) */
export function donanimListesi(secili: ReadonlySet<string>): DonanimGrubu[] {
  return DONANIM_LISTESI.map((g) => ({
    ad: g.ad,
    ogeler: g.ogeler.filter((o) => secili.has(`${g.ad}|${o.ad}`)).map((o) => o.ad),
  })).filter((g) => g.ogeler.length);
}
