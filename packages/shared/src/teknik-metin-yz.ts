import { DONANIM_LISTESI, donanimEsle } from './donanim.js';
import type { DonanimGrubu, EkSatir, TeknikDuzeltme } from './teknik.js';
import { TEKNIK_GUNCEL_ALANLAR } from './teknik.js';
import { etiketNorm, type TeknikMetinSonucu } from './teknik-metin.js';

/**
 * Teknik özellik ve donanım metnini yapay zekâyla okuma (sahip isteği, 8 Aralık 2026; Karar 41, 57). Sahip metni
 * konsoldaki kutuya yazar ya da yapıştırır; yapay zekâ yalnızca bu metni alanlara ve donanım listesine yerleştirir,
 * araştırma yapmaz. Çıktı her zaman doğrulanır (`teknikYzBirlestir`): sayı metinde geçmeli, seçim alanı listeden,
 * donanım öğesi `DONANIM_LISTESI`'nden ve metinde yazılı olmalı. Doğrulanmayan değer alınmaz, `reddedilen`'de döner.
 * Kurallı okuma (`teknikMetniOku`) her zaman çalışır; yapay zekâ kullanılamazsa sonuç odur.
 */
export const TEKNIK_METIN_ISTEMI = 'teknik-metin-v1';

export interface TeknikMetinYzSonucu extends TeknikMetinSonucu {
  /** yz: yapay zekâ okudu (kuralla birleşti) · kural: yalnızca kurallar */
  kaynak: 'yz' | 'kural';
  /** Yapay zekânın önerip metinde ya da listede karşılığı olmadığı için alınmayanlar */
  reddedilen: string[];
}

/** Yapay zekâya verilen talimat: alanlar, seçenekler ve donanım listesi buradan */
export function teknikMetinTalimati(): string {
  const alanlar = TEKNIK_GUNCEL_ALANLAR.map((a) => {
    const ek =
      a.tur === 'secim'
        ? ` [seçim: ${a.secenekler?.map(([k, ad]) => `${k}=${ad}`).join(', ')}]`
        : a.tur === 'aralik'
          ? ` [sayı${a.birim ? `, ${a.birim}` : ''}]`
          : ` [metin listesi${a.ipucu ? `, ör. ${a.ipucu}` : ''}]`;
    return `- ${a.key}: ${a.ad}${ek}`;
  }).join('\n');
  const donanim = DONANIM_LISTESI.map((g) => `${g.ad}: ${g.ogeler.map((o) => o.ad).join(' | ')}`).join('\n');
  return `Bir aracın teknik özellik ve donanım metnini okuyup JSON'a çeviriyorsun. Metni araç sahibi yazdı; yalnızca metinde yazanı kullan, tahmin etme, bilgi ekleme, birim dönüştürme (litre motor hacmi cc'ye çevrilebilir).

Alanlar (anahtar: ad [tür]):
${alanlar}

Kurallar:
- Sayı alanına tek sayı ya da [en az, en çok] yaz. Ondalık ayırıcı nokta. "5.000 rpm" gibi binlik ayırıcıları kaldır.
- Şehir içi ve şehir dışı tüketim ayrı alanlardır; tek değer verilmişse ortalama tüketim (tuketim).
- vitesler: "tür:ileri sayısı" (manuel:6, otomatik:7, yari_otomatik:6); sayı yazmıyorsa "otomatik:". EDC, DSG, CVT, X-Tronic, tork konvertörlü otomatiktir; AMT, robotize, Easytronic yarı otomatiktir. Şanzımanın adı (EDC, DSG) sanzimanlar alanına.
- silindirler: "4 silindir" → "L4" değil, metinde ne yazıyorsa sayı olarak ("4"); V6 gibi yazılmışsa öyle.
- Kasa tipi ve çekiş yalnızca seçeneklerdeki anahtarla.
- Üretim yılı "yillar": [ilk, son]; "devam ediyor" ise son null.
- Donanım: metindeki her donanım satırı için {"metin": satırın kendisi, "oge": listedeki tam adı ya da null}. Anlamca aynıysa listedeki adı seç ("Fren Yardım Sistemi" → "BAS (Acil Fren Desteği)", "Yan Aynalar - Isıtmalı" → "Isıtmalı Aynalar"); listede karşılığı yoksa null. Bir satır birden çok öğeyi anlatıyorsa her biri için ayrı kayıt.
- Hiçbir alana uymayan ama "etiket: değer" olan teknik bilgiyi ekSatirlar'a yaz: {"bolum": metindeki bölüm başlığı, "etiket", "deger"}.
- Anlamını çıkaramadığın satırları okunamayan'a aynen yaz. Bölüm başlıklarını (Genel Bakış, Güvenlik…) hiçbir yere yazma.

Donanım listesi (grup: öğeler):
${donanim}

Yalnızca şu biçimde JSON döndür:
{"yillar":[2016,null],"degerler":{"hp":140,"govdeler":["sedan"],"vitesler":["otomatik:7"]},"donanim":[{"metin":"ABS","oge":"ABS"}],"ekSatirlar":[],"okunamayan":[]}`;
}

/** Kurallı okumanın sonucu yapay zekâya taslak olarak gider (aynı biçimde) */
export function teknikMetinTaslagi(k: TeknikMetinSonucu): string {
  const degerler: Record<string, unknown> = {};
  for (const a of TEKNIK_GUNCEL_ALANLAR) {
    const v = k.degerler[a.key];
    if (v) degerler[a.key] = a.tur === 'aralik' && v[0] === v[1] ? v[0] : v;
  }
  return JSON.stringify({
    yillar: k.yillar,
    degerler,
    donanim: k.donanim.flatMap((g) =>
      g.ogeler.map((o) => ({ metin: o, oge: donanimEsle(o)[0]?.oge ?? null })),
    ),
    ekSatirlar: k.ekAdaylari,
    okunamayan: k.okunamayan,
  });
}

const SAYI = /\d+(?:[.,]\d+)*/g;

/** Metinde geçen bütün sayılar: "5.000" binlik (5000), "6.8" ve "6,8" ondalık okunur */
function metinSayilari(metin: string): Set<number> {
  const out = new Set<number>();
  for (const t of metin.match(SAYI) ?? []) {
    if (/^\d{1,3}([.,]\d{3})+$/.test(t)) out.add(Number(t.replace(/[.,]/g, '')));
    out.add(Number(t.replace(',', '.')));
  }
  out.delete(Number.NaN);
  return out;
}

/** Metinde ileri sayısı olarak yazılan sayılar ("7 Vites", "6 İleri", "8G-Tronic") */
function vitesSayilari(norm: string): Set<number> {
  return new Set(
    [...norm.matchAll(/(?<![\d.])(\d{1,2}) ?(?:ileri|vites|kademe|speed|hiz|g(?![a-z]))/g)].map((m) =>
      Number(m[1]),
    ),
  );
}

const yuvarla = (x: number) => Math.round(x * 100) / 100;

/**
 * Metin listesi değeri metinde geçiyor mu: her sözcük metinde aynen yazılı olmalı (sahip bildirimi, 8 Aralık 2026:
 * "Benzin" yazılan metinden "benzinlik" alınmıştı). Ek eklenmiş ya da değiştirilmiş sözcük kabul edilmez.
 */
function metindeGeciyor(deger: string, metinNorm: string): boolean {
  const sozcukler = new Set(metinNorm.split(/[^a-z0-9]+/));
  return etiketNorm(deger)
    .split(/[^a-z0-9]+/)
    .filter((s) => s.length >= 2)
    .every((s) => sozcukler.has(s));
}

/** Yalnızca vites türünü söyleyen şanzıman adı ("Manuel", "Otomatik vites"): vites alanında zaten var */
const SADECE_VITES_TURU = /^(vites|sanziman|otomatik|manuel|duz|yari otomatik)( vites| sanziman)?$/;

function jsonBul(text: string): Record<string, unknown> | null {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]) as unknown;
    return j && typeof j === 'object' && !Array.isArray(j) ? (j as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * Donanım öğesinin adındaki nitelikler (sahip örneği, 8 Aralık 2026: yapay zekâ düz "Klima"yı "Otomatik Klima" yaptı).
 * Yapay zekâ eş anlamlıyı eşleyebilir ama satırda yazmayan bir niteliği ekleyemez: öğenin adındaki nitelik satırda da
 * geçmeli (ya da kural satırı zaten o öğeye eşlemeli).
 */
const NITELIKLER = [
  'otomatik',
  'cift',
  'uc',
  'elektrikli',
  'isitmali',
  'sogutmali',
  'hafizali',
  'adaptif',
  'kablosuz',
  'panoramik',
  'deri',
  'yari',
  'kumas',
  'led',
  'xenon',
  'premium',
  'dijital',
  '360',
  'katlanir',
  'arka',
  'on',
  'perde',
  'yan',
  'diz',
];
const kok = (s: string) => s.slice(0, Math.max(3, Math.min(s.length, 5)));

function nitelikUyar(oge: string, satir: string): boolean {
  if (donanimEsle(satir).some((e) => e.oge === oge)) return true;
  const sat = ` ${etiketNorm(satir)} `;
  return etiketNorm(oge)
    .split(' ')
    .filter((w) => NITELIKLER.includes(w))
    .every((w) => new RegExp(`\\b${kok(w)}`).test(sat));
}

const OGELER = new Map(DONANIM_LISTESI.flatMap((g) => g.ogeler.map((o) => [o.ad, g.ad] as const)));

/**
 * Yapay zekânın yanıtını doğrular ve kurallı okumayla birleştirir. Doğrulanan yapay zekâ değeri kuralınkinin yerine
 * geçer; yapay zekânın yazmadığı alan kuraldan kalır; donanım ikisinin birleşimidir. Yanıt okunamazsa kural sonucu.
 */
export function teknikYzBirlestir(
  yanit: string,
  metin: string,
  kural: TeknikMetinSonucu,
): TeknikMetinYzSonucu {
  const j = jsonBul(yanit);
  if (!j) return { ...kural, kaynak: 'kural', reddedilen: [] };
  const sayilar = metinSayilari(metin);
  const norm = etiketNorm(metin);
  const reddedilen: string[] = [];

  // Değerler
  const degerler: TeknikDuzeltme = { ...kural.degerler };
  const ham = (j.degerler && typeof j.degerler === 'object' ? j.degerler : {}) as Record<string, unknown>;
  for (const [k, v] of Object.entries(ham)) {
    const a = TEKNIK_GUNCEL_ALANLAR.find((x) => x.key === k);
    if (!a || v === null || v === undefined) continue;
    const ret = () => reddedilen.push(`${a.ad}: ${JSON.stringify(v)}`);
    if (a.tur === 'aralik') {
      const d = (Array.isArray(v) ? v : [v, v]).map((x) => (typeof x === 'string' ? Number(x) : x));
      const [en, ec] = d as [unknown, unknown];
      // Motor hacmi litreyle yazılmışsa cc'ye çevrilmiş olabilir (kabul edilen tek dönüşüm)
      const sayiVar = (x: number) =>
        sayilar.has(yuvarla(x)) || (a.key === 'hacimCc' && sayilar.has(yuvarla(x / 1000)));
      if (
        d.length !== 2 ||
        typeof en !== 'number' ||
        typeof ec !== 'number' ||
        !Number.isFinite(en) ||
        !Number.isFinite(ec) ||
        en <= 0 ||
        en > ec ||
        !sayiVar(en) ||
        !sayiVar(ec)
      ) {
        ret();
        continue;
      }
      degerler[a.key] = [yuvarla(en), yuvarla(ec)];
      continue;
    }
    const liste = (Array.isArray(v) ? v : [v]).filter((x): x is string => typeof x === 'string');
    const temiz = [...new Set(liste.map((x) => x.trim()).filter((x) => x && x.length <= 100))]
      .filter((x) => a.key !== 'sanzimanlar' || !SADECE_VITES_TURU.test(etiketNorm(x)))
      .slice(0, 10);
    if (!temiz.length) {
      // Boş liste "bilgi yok" demektir, reddedilen sayılmaz; şanzıman adı yerine yazılan vites türü de sessizce düşer
      if ((liste.length && a.key !== 'sanzimanlar') || !Array.isArray(v)) ret();
      continue;
    }
    if (a.tur === 'secim') {
      if (!temiz.every((x) => a.secenekler?.some(([s]) => s === x))) {
        ret();
        continue;
      }
    } else if (a.key === 'vitesler') {
      const uygun = temiz.every((x) => {
        const m = /^(manuel|otomatik|yari_otomatik):(\d{0,2})$/.exec(x);
        return !!m && (!m[2] || vitesSayilari(norm).has(Number(m[2])));
      });
      if (!uygun) {
        ret();
        continue;
      }
    } else if (!temiz.every((x) => metindeGeciyor(x, norm))) {
      ret();
      continue;
    }
    degerler[a.key] = temiz;
  }

  // Üretim yılları metinde geçmeli
  let yillar = kural.yillar;
  if (Array.isArray(j.yillar) && j.yillar.length === 2) {
    const [ilk, son] = j.yillar as unknown[];
    const yil = (x: unknown) => typeof x === 'number' && x >= 1900 && x <= 2100 && sayilar.has(x);
    if (yil(ilk) && (son === null || (yil(son) && (son as number) >= (ilk as number))))
      yillar = [ilk as number, son as number | null];
    else reddedilen.push(`Üretim yılı: ${JSON.stringify(j.yillar)}`);
  }

  // Donanım: öğe listedeyse listedeki adıyla, değilse satır kuralla eşlenir; satır metinde yazılı olmalı
  const secili = new Map<string, Set<string>>();
  const ekle = (grup: string, oge: string) => {
    const s = secili.get(grup) ?? new Set<string>();
    s.add(oge);
    secili.set(grup, s);
  };
  for (const g of kural.donanim) for (const o of g.ogeler) ekle(g.ad, o);
  for (const d of Array.isArray(j.donanim) ? j.donanim : []) {
    const satir = typeof d?.metin === 'string' ? d.metin.trim() : '';
    const oge = typeof d?.oge === 'string' ? d.oge.trim() : null;
    if (!satir || !norm.includes(etiketNorm(satir))) {
      if (satir || oge) reddedilen.push(`Donanım: ${satir || oge}`);
      continue;
    }
    let grup = oge ? OGELER.get(oge) : undefined;
    if (grup && oge && !nitelikUyar(oge, satir)) {
      reddedilen.push(`Donanım: ${satir} → ${oge}`);
      grup = undefined;
    }
    if (grup && oge) ekle(grup, oge);
    else {
      // Listede karşılığı yok: kural eşlerse o, eşlemezse satırın kendisi (konsolda "listede yok" olarak görünür)
      const e = donanimEsle(satir);
      if (e.length) for (const x of e) ekle(x.grup, x.oge);
      else ekle('Donanım', satir);
    }
  }
  const donanim: DonanimGrubu[] = [...secili].map(([ad, s]) => ({ ad, ogeler: [...s] }));

  // Ek satırlar: değer metinde yazılı olmalı
  const ekAdaylari: EkSatir[] = [];
  for (const e of Array.isArray(j.ekSatirlar) ? j.ekSatirlar : []) {
    const bolum = typeof e?.bolum === 'string' ? e.bolum.trim().slice(0, 60) : '';
    const etiket = typeof e?.etiket === 'string' ? e.etiket.trim().slice(0, 80) : '';
    const deger = typeof e?.deger === 'string' ? e.deger.trim().slice(0, 200) : '';
    if (!etiket || !deger) continue;
    if (!norm.includes(etiketNorm(deger))) {
      reddedilen.push(`Ek satır: ${etiket}: ${deger}`);
      continue;
    }
    if (!ekAdaylari.some((x) => x.etiket === etiket))
      ekAdaylari.push({ bolum: bolum || 'Genel Bilgiler', etiket, deger });
  }

  // Okunamayan: yapay zekânın listesi (metinde yazılı satırlar); boşsa yok
  const okunamayan = (Array.isArray(j.okunamayan) ? j.okunamayan : [])
    .filter((x): x is string => typeof x === 'string' && !!x.trim() && norm.includes(etiketNorm(x)))
    .map((x) => x.trim());

  return {
    degerler,
    donanim,
    yillar,
    okunamayan: [...new Set(okunamayan)],
    ekAdaylari,
    kaynak: 'yz',
    reddedilen,
  };
}
