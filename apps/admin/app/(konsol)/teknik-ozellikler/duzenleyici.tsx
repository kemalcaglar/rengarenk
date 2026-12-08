'use client';

import {
  aralikMetni,
  aralikOku,
  DONANIM_LISTESI,
  type DonanimGrubu,
  donanimDuzenle,
  donanimListesi,
  type EkSatir,
  TEKNIK_ALANLARI,
  TEKNIK_BOLUMLER,
  TEKNIK_GUNCEL_ALANLAR,
  TEKNIK_SATIR_ANAHTARLARI,
  TEKNIK_SATIRLAR,
  type TeknikAlan,
  type TeknikDuzeltme,
  type TeknikMetinYzSonucu,
  type TeknikOzet,
  teknikMetniOku,
  vitesKutuMetni,
  vitesKutuOku,
  vitesYaz,
} from '@rengarenk/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { cx } from '../../../lib/cx';
import { tarih, yonetim } from '../../../lib/istemci';
import stil from './duzenleyici.module.css';
import { Gecmis } from './gecmis';

interface ModelVerisi {
  id: string;
  ad: string;
  arac: string | null;
  /** Sihirbazdaki kasalar; `son` null: devam ediyor; `govde`: kasanın tek kasa tipi */
  kasalar: {
    value: string;
    ad: string;
    yillar: string;
    ilk: number;
    son: number | null;
    govde: string | null;
  }[];
  paketler: { id: string; ad: string; yillar: [number, number] | null }[];
  /** Seçili paket seçili kasada satılıyor mu (paket seçili değilse true) */
  paketKasada: boolean;
  vitesler: string[];
  tipler: { ad: string; paket: string | null; vites: string | null; yillar: [number, number] | null }[];
  kaynak: TeknikOzet | null;
  sonuc: TeknikOzet | null;
  donanim: DonanimGrubu[] | null;
  duzeltmeler: {
    id: string;
    yillar: [number | null, number | null];
    paket: string | null;
    paketId: string | null;
    vites: string | null;
    govde: string | null;
    degerler: TeknikDuzeltme;
    donanim: DonanimGrubu[] | null;
    gizli: string[];
    ekSatirlar: EkSatir[];
    not: string | null;
    zaman: string;
  }[];
}

const oku = (o: TeknikOzet | null, a: TeknikAlan): string => {
  const v = (o as unknown as Record<string, unknown> | null)?.[a.key];
  if (!v) return '';
  if (a.tur === 'aralik') return aralikMetni(v as [number, number], a.basamak ?? 0);
  if (a.key === 'vitesler') return [...new Set((v as string[]).map(vitesYaz))].join(', ');
  return (v as string[]).map((x) => a.secenekler?.find(([k]) => k === x)?.[1] ?? x).join(', ');
};

const yaz = (d: TeknikDuzeltme) =>
  Object.entries(d)
    .map(([k, v]) => {
      const a = TEKNIK_ALANLARI.find((x) => x.key === k);
      const deger =
        Array.isArray(v) && typeof v[0] === 'number'
          ? aralikMetni(v as [number, number], a?.basamak ?? 0)
          : k === 'vitesler'
            ? (v as string[]).map(vitesYaz).join(', ')
            : (v as string[]).map((x) => a?.secenekler?.find(([s]) => s === x)?.[1] ?? x).join(', ');
      return `${a?.ad ?? k}: ${deger}${a?.birim && Array.isArray(v) && typeof v[0] === 'number' ? ` ${a.birim}` : ''}`;
    })
    .join(' · ');

const VITES_AD: Record<string, string> = {
  manuel: 'Manuel',
  otomatik: 'Otomatik',
  yari_otomatik: 'Yarı otomatik',
};

/** Satır anahtarı → talep sayfasındaki etiketi */
const satirAdi = (k: string) => TEKNIK_SATIRLAR.find((t) => t.key === k)?.etiket ?? k;
const ogeSayisi = (g: readonly DonanimGrubu[] | null | undefined) =>
  (g ?? []).reduce((n, x) => n + x.ogeler.length, 0);

/** Donanım listesi → işaretli öğelerin anahtarları ("grup|öğe") */
const anahtarlar = (g: readonly DonanimGrubu[]) =>
  new Set(g.flatMap((x) => x.ogeler.map((o) => `${x.ad}|${o}`)));

/** Okunan değerler → formdaki kutuların metni (yalnızca sahibin listesindeki alanlar) */
function formaYaz(d: TeknikDuzeltme): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  for (const a of TEKNIK_GUNCEL_ALANLAR) {
    const v = d[a.key];
    if (!v) continue;
    if (a.tur === 'aralik') out[a.key] = aralikMetni(v as [number, number], a.basamak ?? 0);
    else if (a.tur === 'secim') out[a.key] = v as string[];
    else if (a.key === 'vitesler') out[a.key] = [...new Set((v as string[]).map(vitesKutuMetni))].join(', ');
    else out[a.key] = (v as string[]).join(', ');
  }
  return out;
}

/**
 * Bir motor sürümünün teknik değerlerini ve donanımını elle girme (sahip isteği, 17 ve 18 Kasım 2026). Üstteki kutuya
 * yapıştırılan metin (ör. "Motor Gücü<TAB>90 hp", "--Donanım--", "-Güvenlik-") okunur ve alanlar dolar; okunamayan
 * satırlar gösterilir, kaydetmeden önce her alan düzeltilebilir. Yalnızca doldurulan alanlar kaydedilir ve kaynaktaki
 * değerin yerine geçer. Yıl aralığı boşsa bütün yıllar; paket seçilirse kayıt (ve donanım) yalnızca o paketi seçen
 * talepte uygulanır. Etkin kayıtlar aşağıda listelenir ve kaldırılabilir (kayıt silinmez).
 */
export function Duzenleyici({
  modelId,
  yillar,
  bildirim,
  bitti,
}: {
  modelId: string;
  yillar?: [number | null, number | null];
  /** Bir bildirimden gelindiyse kayıtla birlikte kapanır */
  bildirim?: string | null;
  bitti?: (mesaj: string) => void;
}) {
  const [yilBas, setYilBas] = useState(yillar?.[0] ? String(yillar[0]) : '');
  const [yilSon, setYilSon] = useState(yillar?.[1] ? String(yillar[1]) : '');
  const [paket, setPaket] = useState('');
  const [vites, setVites] = useState('');
  /** Kasaya bağlı kayıtta kasa tipi (kasa seçilince kasadan) */
  const [govde, setGovde] = useState('');
  /** Düzenlenen kayıt: kaydedince yenisi onun yerine geçer */
  const [yerine, setYerine] = useState<string | null>(null);
  const [tumTipler, setTumTipler] = useState(false);
  const [veri, setVeri] = useState<ModelVerisi | null>(null);
  const [form, setForm] = useState<Record<string, string | string[]>>({});
  const [metin, setMetin] = useState('');
  const [okunamayan, setOkunamayan] = useState<string[]>([]);
  const [adaylar, setAdaylar] = useState<EkSatir[]>([]);
  /** Bu kayıtla gizlenecek satırlar */
  const [gizli, setGizli] = useState<string[]>([]);
  /** Bu kayıtla eklenecek serbest satırlar */
  const [ekSatirlar, setEkSatirlar] = useState<EkSatir[]>([]);
  /** İşaretli donanım öğeleri ("grup|öğe"); null: bu kayıt donanıma dokunmaz */
  const [donanim, setDonanim] = useState<Set<string> | null>(null);
  /** Metinde ya da eski kayıtta olup listede karşılığı olmayan öğeler (kaydedilmez) */
  const [disarida, setDisarida] = useState<string[]>([]);
  const [not, setNot] = useState('');
  const [hata, setHata] = useState<string | null>(null);
  const [mesaj, setMesaj] = useState<string | null>(null);
  const [mesgul, setMesgul] = useState(false);

  /** Kasa değişince paket korunur; yeni kasanın verisi gelince paket o kasada yoksa sıfırlanır */
  const kasaDegisti = useRef<string | null>(null);
  const [paketUyari, setPaketUyari] = useState<string | null>(null);

  const yukle = useCallback(() => {
    const q = new URLSearchParams();
    if (/^\d{4}$/.test(yilBas)) q.set('yilBas', yilBas);
    if (/^\d{4}$/.test(yilSon)) q.set('yilSon', yilSon);
    if (paket) q.set('paket', paket);
    if (vites) q.set('vites', vites);
    if (govde) q.set('govde', govde);
    const kasaAnahtari = `${yilBas}|${yilSon}|${govde}`;
    yonetim<ModelVerisi>(`catalog/teknik/model/${modelId}?${q}`)
      .then((v) => {
        setVeri(v);
        if (kasaDegisti.current !== kasaAnahtari) return;
        kasaDegisti.current = null;
        if (paket && !v.paketKasada) {
          const ad = v.paketler.find((p) => p.id === paket)?.ad;
          setPaket('');
          setPaketUyari(
            `${ad ? `"${ad}" paketi` : 'Seçili paket'} bu kasada satılmıyor; paket "Bütün paketler" yapıldı.`,
          );
        }
      })
      .catch((e: Error) => setHata(e.message));
  }, [modelId, yilBas, yilSon, paket, vites, govde]);
  useEffect(yukle, [yukle]);

  /** Seçili kasa: yıl aralığı ve kasa tipi bir kasaya uyuyorsa onun değeri; uymuyorsa (eski kayıt) "ozel" */
  const kasaUyan = veri?.kasalar.find(
    (k) => String(k.ilk) === yilBas && (k.son ? String(k.son) : '') === yilSon && (k.govde ?? '') === govde,
  );
  const kasaSecili = !!(yilBas || yilSon || govde);
  const kasaDegeri = kasaUyan?.value ?? (kasaSecili ? 'ozel' : '');
  // Paket sıfırlanmaz (sahip isteği, 8 Aralık 2026: önce paket seçilip sonra kasa seçilince kayıt bütün paketlere
  // gidiyordu); yalnızca paket yeni kasada satılmıyorsa yukle() sıfırlar ve söyler
  function kasaSec(v: string) {
    const k = veri?.kasalar.find((x) => x.value === v);
    const ilk = k ? String(k.ilk) : '';
    const son = k?.son ? String(k.son) : '';
    const g = k?.govde ?? '';
    setPaketUyari(null);
    if (paket) kasaDegisti.current = `${ilk}|${son}|${g}`;
    setYilBas(ilk);
    setYilSon(son);
    setGovde(g);
  }
  const GOVDE_AD = Object.fromEntries(
    TEKNIK_ALANLARI.find((a) => a.key === 'govdeler')?.secenekler ?? [],
  ) as Record<string, string>;
  /** Kayıt satırında "Sedan · 2016–2020" ya da yıllar */
  const kayitKasasi = (d: ModelVerisi['duzeltmeler'][number]) => {
    const k = veri?.kasalar.find(
      (x) => x.ilk === d.yillar[0] && x.son === d.yillar[1] && (x.govde ?? null) === d.govde,
    );
    if (k) return `${k.ad} · ${k.yillar}`;
    const yil = d.yillar[0] || d.yillar[1] ? `${d.yillar[0] ?? '…'}–${d.yillar[1] ?? '…'}` : 'Bütün kasalar';
    return d.govde ? `${GOVDE_AD[d.govde] ?? d.govde} · ${yil}` : yil;
  };

  /** Yapay zekânın önerip metinde ya da listede karşılığı olmadığı için alınmayanlar */
  const [reddedilen, setReddedilen] = useState<string[]>([]);
  const [okunuyor, setOkunuyor] = useState(false);

  /** Metni API'de kurallar ve yapay zekâ okur; API'ye ulaşılamazsa yalnızca kurallar (tarayıcıda) */
  async function metniOku() {
    setHata(null);
    setMesaj(null);
    setOkunuyor(true);
    let r: TeknikMetinYzSonucu & { durum?: string };
    try {
      r = await yonetim<TeknikMetinYzSonucu & { durum: string }>('catalog/teknik/metin-oku', {
        method: 'POST',
        body: { metin },
      });
    } catch {
      r = { ...teknikMetniOku(metin), kaynak: 'kural', reddedilen: [], durum: 'hata' };
    } finally {
      setOkunuyor(false);
    }
    setReddedilen(r.reddedilen);
    const okuyan =
      r.kaynak === 'yz'
        ? 'Yapay zekâ okudu'
        : `Kurallarla okundu (yapay zekâ ${r.durum === 'kapali' ? 'görevi kapalı' : r.durum === 'butce' ? 'bütçesi doldu' : r.durum === 'yok' ? 'bağlı değil' : 'yanıt vermedi'})`;
    const alan = Object.keys(r.degerler).filter((k) => TEKNIK_GUNCEL_ALANLAR.some((a) => a.key === k)).length;
    const d = donanimDuzenle(r.donanim);
    const oge = ogeSayisi(d.liste);
    if (!alan && !oge && !r.yillar) {
      setOkunamayan(r.okunamayan);
      setAdaylar(r.ekAdaylari);
      if (r.ekAdaylari.length)
        return setMesaj(
          `Tanınan alan yok; ${r.ekAdaylari.length} satırı aşağıdan teknik tabloya ek satır olarak ekleyebilirsin.`,
        );
      return setHata(
        'Metinden hiçbir değer okunamadı. Her satıra bir özellik yaz (ör. "Motor Gücü: 140 hp").',
      );
    }
    setForm((f) => ({ ...f, ...formaYaz(r.degerler) }));
    // Kasa seçilmediyse metindeki ilk üretim yılı ve kasa tipi tek bir kasaya uyuyorsa o kasa seçilir
    const metinGovde = r.degerler.govdeler?.length === 1 ? r.degerler.govdeler[0] : null;
    const adaylar = !kasaSecili
      ? (veri?.kasalar ?? []).filter(
          (k) => r.yillar?.[0] === k.ilk && (!metinGovde || !k.govde || k.govde === metinGovde),
        )
      : [];
    const secilenKasa = adaylar.length === 1 ? adaylar[0] : undefined;
    if (secilenKasa) kasaSec(secilenKasa.value);
    if (oge) setDonanim(anahtarlar(d.liste));
    setDisarida(d.disarida);
    // Metindeki vites türü bu sürümde satılıyorsa kayıt o vitese bağlanır (değiştirilebilir)
    const tur = r.degerler.vitesler?.length === 1 ? (r.degerler.vitesler[0] as string).split(':')[0] : null;
    const vitesSecildi = !vites && tur && veri?.vitesler.includes(tur) && (veri?.vitesler.length ?? 0) > 1;
    if (vitesSecildi) setVites(tur);
    setOkunamayan(r.okunamayan);
    setAdaylar(r.ekAdaylari);
    if (vites && tur && tur !== vites)
      setHata(
        `Metin ${VITES_AD[tur] ?? tur} vitesli aracı anlatıyor ama yukarıda "${VITES_AD[vites] ?? vites}" seçili. Kaydetmeden önce vitesi düzelt.`,
      );
    setMesaj(
      `${okuyan}: ${alan} alan ve ${oge} donanım öğesi dolduruldu${d.disarida.length ? ` (${d.disarida.length} öğenin listede karşılığı yok)` : ''}${secilenKasa ? `; kasa "${secilenKasa.ad} · ${secilenKasa.yillar}" seçildi` : ''}${vitesSecildi ? `; vites "${VITES_AD[tur] ?? tur}" seçildi` : ''}. Kaydetmeden önce hangi araçlara uygulanacağını ve değerleri kontrol et.`,
    );
  }

  async function kaydet(e: React.FormEvent) {
    e.preventDefault();
    setHata(null);
    setMesaj(null);
    const degerler: Record<string, [number, number] | string[]> = {};
    for (const a of TEKNIK_GUNCEL_ALANLAR) {
      const v = form[a.key];
      if (v === undefined || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && !v.length))
        continue;
      if (a.tur === 'aralik') {
        const r = aralikOku(v as string);
        if (!r) return setHata(`${a.ad}: sayı ya da "en az–en çok" yaz (ör. 150 ya da 150–170)`);
        degerler[a.key] = r;
      } else if (a.tur === 'liste') {
        const l = (v as string)
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean);
        // Vites kutusunda "manuel", "otomatik:7" yazılır; saklanan biçim "manuel:", "otomatik:7"
        degerler[a.key] = a.key === 'vitesler' ? [...new Set(l.map(vitesKutuOku))] : l;
      } else degerler[a.key] = v as string[];
    }
    // Kayıt bir vitese bağlıysa değerlerdeki vites türü aynı olmalı (sahip bildirimi, 8 Aralık 2026: otomatik aracın
    // metni Manuel seçiliyken kaydedilmiş, manuel sekmesinde otomatiğin değerleri ve donanımı görünmüştü)
    const baskaVites = vites
      ? (degerler.vitesler as string[] | undefined)?.map((v) => v.split(':')[0]).find((t) => t && t !== vites)
      : undefined;
    if (baskaVites)
      return setHata(
        `Değerlerde vites "${VITES_AD[baskaVites] ?? baskaVites}" yazıyor ama kayıt "${VITES_AD[vites] ?? vites}" vitese uygulanacak. Yukarıdan doğru vitesi seç ya da vites alanını düzelt.`,
      );
    const donanimListe = donanim ? donanimListesi(donanim) : [];
    const ekler = ekSatirlar
      .map((e) => ({ bolum: e.bolum.trim(), etiket: e.etiket.trim(), deger: e.deger.trim() }))
      .filter((e) => e.etiket || e.deger);
    const yarim = ekler.find((e) => !e.bolum || !e.etiket || !e.deger);
    if (yarim)
      return setHata(`Ek satır "${yarim.etiket || yarim.deger}": bölüm, etiket ve değer dolu olmalı`);
    // Donanım zorunlu değil (sahip isteği, 8 Aralık 2026); yalnızca tamamen boş kayıt anlamsız
    if (!Object.keys(degerler).length && !donanim && !gizli.length && !ekler.length)
      return setHata(
        yerine
          ? 'Kayıtta hiçbir şey kalmadı. Kaydı tamamen kaldırmak için listedeki "Kaldır" düğmesini kullan.'
          : 'Kaydedilecek bir şey yok: en az bir değer, gizlenen ya da eklenen satır yaz',
      );
    setMesgul(true);
    try {
      await yonetim(`catalog/teknik/model/${modelId}`, {
        method: 'POST',
        body: {
          yilBas: /^\d{4}$/.test(yilBas) ? Number(yilBas) : null,
          yilSon: /^\d{4}$/.test(yilSon) ? Number(yilSon) : null,
          paket: paket || null,
          vites: vites || null,
          govde: govde || null,
          yerine,
          degerler,
          // İşaretsiz liste [] olarak gider: paketin önceki donanım listesini kaldırır
          donanim: donanim ? donanimListe : null,
          gizli,
          ekSatirlar: ekler,
          not: not.trim() || null,
          bildirim: bildirim ?? null,
        },
      });
      setForm({});
      setNot('');
      setMetin('');
      setDonanim(null);
      setDisarida([]);
      setOkunamayan([]);
      setAdaylar([]);
      setReddedilen([]);
      setGizli([]);
      setEkSatirlar([]);
      const m = yerine
        ? 'Kayıt güncellendi (eskisi kaldırıldı); talep sayfasında hemen görünür.'
        : 'Kaydedildi; talep sayfasında ve sihirbazda hemen görünür.';
      setYerine(null);
      setMesaj(m);
      yukle();
      bitti?.(m);
    } catch (err) {
      setHata((err as Error).message);
    } finally {
      setMesgul(false);
    }
  }

  /** Kaydı forma yükler; kaydedince yenisi onun yerine geçer */
  function duzenle(d: ModelVerisi['duzeltmeler'][number]) {
    setYerine(d.id);
    // Eski kayıt olduğu gibi yüklenir: paketi kasada olmasa da sıfırlanmaz
    kasaDegisti.current = null;
    setPaketUyari(null);
    setYilBas(d.yillar[0] ? String(d.yillar[0]) : '');
    setYilSon(d.yillar[1] ? String(d.yillar[1]) : '');
    setPaket(d.paketId ?? '');
    setVites(d.vites ?? '');
    setGovde(d.govde ?? '');
    setForm(formaYaz(d.degerler));
    const dd = donanimDuzenle(d.donanim);
    // Boş liste (sahip donanımı boşaltmış) da bir seçimdir; null "donanıma dokunma"
    setDonanim(dd.liste.length || d.donanim?.length === 0 ? anahtarlar(dd.liste) : null);
    setDisarida(dd.disarida);
    setGizli(d.gizli);
    setEkSatirlar(d.ekSatirlar);
    setNot(d.not ?? '');
    setOkunamayan([]);
    setAdaylar([]);
    setHata(null);
    setMesaj(null);
    document.getElementById(`hedef-${modelId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function vazgec() {
    setYerine(null);
    setForm({});
    setDonanim(null);
    setDisarida([]);
    setGizli([]);
    setEkSatirlar([]);
    setNot('');
  }

  const gizleDegistir = (k: string) =>
    setGizli((g) => (g.includes(k) ? g.filter((x) => x !== k) : [...g, k]));
  const ekGuncelle = (i: number, alan: keyof EkSatir, v: string) =>
    setEkSatirlar((l) => l.map((e, j) => (j === i ? { ...e, [alan]: v } : e)));
  const adayEkle = (a: EkSatir[]) => {
    setEkSatirlar((l) => [
      ...l,
      ...a.filter((x) => !l.some((e) => e.etiket === x.etiket && e.bolum === x.bolum)),
    ]);
    setAdaylar((l) => l.filter((x) => !a.includes(x)));
  };

  const donanimDegistir = (k: string) =>
    setDonanim((d) => {
      const yeni = new Set(d ?? []);
      if (yeni.has(k)) yeni.delete(k);
      else yeni.add(k);
      return yeni;
    });

  async function kaldir(id: string) {
    if (!window.confirm('Kayıt kaldırılsın mı? Kayıt silinmez; kaynaktaki değer yeniden gösterilir.')) return;
    setHata(null);
    try {
      await yonetim(`catalog/teknik/duzeltme/${id}/kaldir`, { method: 'POST', body: {} });
      setMesaj('Kayıt kaldırıldı.');
      yukle();
    } catch (err) {
      setHata((err as Error).message);
    }
  }

  if (!veri) return <div className="k-panel k-empty">{hata ?? 'Yükleniyor…'}</div>;
  const simdikiDonanim = anahtarlar(donanimDuzenle(veri.donanim).liste);
  const kapsamlar = veri.duzeltmeler.map((d) => `${d.yillar.join('-')}|${d.paketId}|${d.vites}|${d.govde}`);
  const ayniKapsam = new Set(kapsamlar).size < kapsamlar.length;
  return (
    <section className={`k-panel ${stil.kutu1}`} aria-label={`${veri.ad} teknik değerleri ve donanımı`}>
      <strong className={stil.metin1}>
        {veri.arac} {veri.ad}
      </strong>
      <p className={stil.metin2}>
        Yalnızca değiştirmek ya da eklemek istediğin alanı doldur; boş alan kaynaklardan (ADEME,
        vehicle-makes-models, TSB) gelmeye devam eder. Aralık için "150–170", liste için virgül kullan.
      </p>

      <div id={`hedef-${modelId}`} className={cx(stil.kutu2, yerine ? stil.kutu3 : stil.kutu4)}>
        <p className={stil.metin3}>
          {yerine ? 'Kaydı düzenliyorsun: hangi araçlara uygulanacak?' : '1. Hangi araçlara uygulanacak?'}
        </p>
        {yerine ? (
          <p className={stil.metin4}>
            Değerler ve donanım aşağıya yüklendi. Kaydedince bu kayıt eskisinin yerine geçer (eskisi silinmez,
            kaldırılır).{' '}
            <button type="button" className={`k-btn-line ${stil.dugme1}`} onClick={vazgec}>
              Düzenlemeyi bırak
            </button>
          </p>
        ) : null}
        <div className={stil.kutu5}>
          <label className={`k-field ${stil.etiket2}`}>
            Kasa
            <select value={kasaDegeri} onChange={(e) => kasaSec(e.target.value)}>
              <option value="">Bütün kasalar</option>
              {veri.kasalar.map((k) => (
                <option key={k.value} value={k.value}>
                  {k.ad} · {k.yillar}
                </option>
              ))}
              {kasaDegeri === 'ozel' ? (
                <option value="ozel">
                  {yilBas || '…'}–{yilSon || 'devam'}
                  {govde ? ` · ${GOVDE_AD[govde] ?? govde}` : ''} (kayıttaki yıllar)
                </option>
              ) : null}
            </select>
          </label>
          <label className={`k-field ${stil.etiket2}`}>
            Paket
            <select
              value={paket}
              onChange={(e) => {
                setPaketUyari(null);
                setPaket(e.target.value);
              }}
            >
              <option value="">Bütün paketler</option>
              {veri.paketler.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.ad}
                  {p.yillar ? ` (${p.yillar[0]}–${p.yillar[1]})` : ''}
                </option>
              ))}
            </select>
            {paketUyari ? (
              <span className="k-error" role="status">
                {paketUyari}
              </span>
            ) : null}
          </label>
          <label className={`k-field ${stil.etiket3}`}>
            Vites
            <select value={vites} onChange={(e) => setVites(e.target.value)}>
              <option value="">Bütün vitesler</option>
              {[...new Set([...veri.vitesler, ...(vites ? [vites] : [])])].map((v) => (
                <option key={v} value={v}>
                  {VITES_AD[v] ?? v}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className={stil.metin5}>
          {veri.tipler.length
            ? `Bu kayıt Türkiye'de satılan şu ${veri.tipler.length} tipe uygulanır:`
            : 'Bu kasa, paket ve vitesle satılan tip yok; seçimi değiştir.'}
        </p>
        {veri.tipler.length ? (
          <ul className={stil.liste1}>
            {(tumTipler ? veri.tipler : veri.tipler.slice(0, 10)).map((t) => (
              <li key={`${t.ad}-${t.paket}-${t.vites}`}>
                {t.ad}
                <span className={stil.metin6}>
                  {' '}
                  · {t.vites ? (VITES_AD[t.vites] ?? t.vites) : 'vites belirtilmemiş'}
                  {t.yillar ? ` · ${t.yillar[0]}–${t.yillar[1]}` : ''}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        {veri.tipler.length > 10 ? (
          <button
            type="button"
            className={`k-btn-line ${stil.dugme2}`}
            onClick={() => setTumTipler((v) => !v)}
          >
            {tumTipler ? 'Daha az göster' : `Hepsini göster (${veri.tipler.length})`}
          </button>
        ) : null}
        <p className={stil.metin7}>
          Kasalar ilan açarken sihirbazda çıkanlarla aynıdır. Talep açan kişi bu kasayı, paketi ve vitesi
          seçtiğinde teknik sekmesinde bu kaydı görür; başka kasa, paket ya da vites seçene başka kayıt
          girebilirsin. Vitesi TSB adında yazmayan tipler yalnızca "Bütün vitesler" kaydını alır.
        </p>
      </div>

      <div className={stil.kutu6}>
        <label className={`k-field ${stil.etiket4}`}>
          2. Metinden doldur (isteğe bağlı)
          <textarea
            value={metin}
            rows={10}
            placeholder={
              'Genel Bakış\nMotor Gücü\t140 hp\nŞanzıman / Çekiş\tEDC / 7 Vites / Önden Çekiş\n…\nGüvenlik\nABS\nİç Donanım\nKlima'
            }
            onChange={(e) => setMetin(e.target.value)}
            className={stil.girdi1}
          />
        </label>
        <p className={stil.metin8}>
          Aracın teknik özelliklerini ve donanımını istediğin düzende yaz ya da yapıştır; satırlar araçtan
          araca değişebilir. Yapay zekâ metni anlamlandırır: değerler aşağıdaki alanlara, üretim yılı yıl
          aralığına, donanım satırları donanım listesindeki karşılığına yerleşir. Yalnızca metinde yazanı
          alır: metinde geçmeyen sayı ya da listede olmayan öğe alınmaz. Hiçbir şey kaydedilmez; kontrol edip
          kaydet.
        </p>
        <button
          type="button"
          className="k-btn-ok"
          disabled={!metin.trim() || okunuyor}
          onClick={() => void metniOku()}
        >
          {okunuyor ? 'Okunuyor…' : 'Metni oku ve doldur'}
        </button>
        {reddedilen.length ? (
          <div className={stil.kutu7}>
            <p className={stil.metin9}>
              Metinde ya da listede karşılığı olmadığı için alınmayanlar ({reddedilen.length}): gerekirse elle
              gir
            </p>
            <ul className={stil.liste2}>
              {reddedilen.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {okunamayan.length ? (
          <div className={stil.kutu7}>
            <p className={stil.metin9}>Okunamayan satırlar ({okunamayan.length}): gerekirse elle gir</p>
            <ul className={stil.liste2}>
              {okunamayan.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {adaylar.length ? (
          <div className={stil.kutu7}>
            <p className={stil.metin10}>
              Bunları teknik tabloya ek satır olarak ekleyebilirsin:{' '}
              <button type="button" className={`k-btn-line ${stil.dugme1}`} onClick={() => adayEkle(adaylar)}>
                Hepsini ekle ({adaylar.length})
              </button>
            </p>
            <div className={stil.kutu8}>
              {adaylar.map((a) => (
                <button
                  key={`${a.bolum}|${a.etiket}`}
                  type="button"
                  className={`k-btn-line ${stil.dugme3}`}
                  title={`${a.bolum} bölümüne eklenir`}
                  onClick={() => adayEkle([a])}
                >
                  + {a.etiket}: {a.deger}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      <form onSubmit={kaydet}>
        <div className={stil.kutu9}>
          <label className={`k-field ${stil.etiket5}`}>
            Not (isteğe bağlı, kaynak ya da gerekçe)
            <input value={not} maxLength={500} onChange={(e) => setNot(e.target.value)} />
          </label>
        </div>
        <div className={stil.kutu10}>
          <table className={stil.tablo1}>
            <thead>
              <tr className={stil.tablo2}>
                <th className={stil.tablo3}>Alan</th>
                <th className={stil.tablo3}>Şu an gösterilen</th>
                <th className={stil.tablo3}>Kaynaktaki</th>
                <th className={stil.tablo4}>Yeni değer</th>
                <th className={stil.tablo5}>Talep sayfasında</th>
              </tr>
            </thead>
            <tbody>
              {TEKNIK_GUNCEL_ALANLAR.map((a) => {
                const simdi = oku(veri.sonuc, a);
                const kaynak = oku(veri.kaynak, a);
                const yeni = form[a.key];
                const dolu = Array.isArray(yeni) ? yeni.length > 0 : !!yeni?.trim();
                const satirVar = TEKNIK_SATIR_ANAHTARLARI.has(a.key);
                const buKayit = gizli.includes(a.key);
                // Düzenlenen kayıt dışındaki, bu seçime uyan bir kayıt gizliyorsa
                const baskaKayit =
                  !buKayit &&
                  !!veri.sonuc?.gizli?.includes(a.key) &&
                  veri.duzeltmeler.some((d) => d.id !== yerine && d.gizli.includes(a.key));
                return (
                  <tr
                    key={a.key}
                    className={stil.tablo6}
                    style={{ background: buKayit ? '#FFF4F4' : dolu ? '#F2FBF6' : undefined }}
                  >
                    <td className={stil.tablo7}>
                      {a.ad}
                      {a.birim ? <span className={stil.metin11}> ({a.birim})</span> : null}
                    </td>
                    <td className={cx(stil.tablo3, simdi !== kaynak ? stil.tablo8 : undefined)}>
                      {simdi || '—'}
                    </td>
                    <td className={stil.tablo9}>{kaynak || '—'}</td>
                    <td className={stil.tablo3}>
                      {a.tur === 'secim' ? (
                        <span className={stil.metin12}>
                          {a.secenekler?.map(([v, ad]) => {
                            const secili = ((form[a.key] as string[] | undefined) ?? []).includes(v);
                            return (
                              <label key={v} className={stil.etiket6}>
                                <input
                                  type="checkbox"
                                  checked={secili}
                                  onChange={() =>
                                    setForm((f) => {
                                      const l = (f[a.key] as string[] | undefined) ?? [];
                                      return { ...f, [a.key]: secili ? l.filter((x) => x !== v) : [...l, v] };
                                    })
                                  }
                                />
                                {ad}
                              </label>
                            );
                          })}
                        </span>
                      ) : (
                        <input
                          aria-label={`${a.ad} yeni değer`}
                          value={(form[a.key] as string | undefined) ?? ''}
                          placeholder={a.ipucu ?? (a.tur === 'aralik' ? 'ör. 150 ya da 150–170' : '')}
                          onChange={(e) => setForm((f) => ({ ...f, [a.key]: e.target.value }))}
                          className={stil.girdi2}
                        />
                      )}
                    </td>
                    <td className={stil.tablo10}>
                      {satirVar ? (
                        <label
                          className={stil.etiket7}
                          title="İşareti kaldırırsan bu satır bu araçta gösterilmez"
                        >
                          <input
                            type="checkbox"
                            aria-label={`${a.ad} satırını göster`}
                            checked={!buKayit && !baskaKayit}
                            disabled={baskaKayit}
                            onChange={() => gizleDegistir(a.key)}
                          />
                          {buKayit ? (
                            <span className={stil.metin13}>Gizlenecek</span>
                          ) : baskaKayit ? (
                            <span className={stil.metin14}>Başka kayıtta gizli</span>
                          ) : (
                            'Göster'
                          )}
                        </label>
                      ) : (
                        <span className={stil.metin6}>—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className={stil.kutu11}>
          <p className={stil.metin15}>Ek satırlar</p>
          <p className={stil.metin16}>
            Tabloda olmayan bir bilgiyi ekle (ör. Genel Bilgiler › Garanti: 5 yıl). Var olan bir bölümü
            seçebilir ya da yeni bölüm adı yazabilirsin; aynı bölümde aynı adlı satır varsa onun yerine geçer.
          </p>
          <datalist id={`bolumler-${modelId}`}>
            {TEKNIK_BOLUMLER.map((b) => (
              <option key={b} value={b} />
            ))}
          </datalist>
          {ekSatirlar.map((e, i) => (
            <div
              // biome-ignore lint/suspicious/noArrayIndexKey: satırlar yalnızca sırayla düzenlenir
              key={i}
              className={stil.kutu12}
            >
              <input
                aria-label="Bölüm"
                list={`bolumler-${modelId}`}
                value={e.bolum}
                placeholder="Bölüm"
                maxLength={60}
                onChange={(x) => ekGuncelle(i, 'bolum', x.target.value)}
                className={stil.girdi3}
              />
              <input
                aria-label="Etiket"
                value={e.etiket}
                placeholder="Etiket (ör. Garanti)"
                maxLength={80}
                onChange={(x) => ekGuncelle(i, 'etiket', x.target.value)}
                className={stil.girdi3}
              />
              <input
                aria-label="Değer"
                value={e.deger}
                placeholder="Değer (ör. 5 yıl)"
                maxLength={200}
                onChange={(x) => ekGuncelle(i, 'deger', x.target.value)}
                className={stil.girdi4}
              />
              <button
                type="button"
                className={`k-btn-line ${stil.dugme4}`}
                onClick={() => setEkSatirlar((l) => l.filter((_, j) => j !== i))}
              >
                Sil
              </button>
            </div>
          ))}
          <button
            type="button"
            className={`k-btn-line ${stil.dugme5}`}
            onClick={() => setEkSatirlar((l) => [...l, { bolum: 'Genel Bilgiler', etiket: '', deger: '' }])}
          >
            + Satır ekle
          </button>
          {veri.sonuc?.ekSatirlar?.length && !yerine ? (
            <p className={stil.metin17}>
              Şu an eklenmiş:{' '}
              {veri.sonuc.ekSatirlar.map((e) => `${e.bolum} › ${e.etiket}: ${e.deger}`).join(' · ')}
            </p>
          ) : null}
        </div>

        <div className={stil.kutu13}>
          <div className={stil.etiket8}>
            <p className={stil.metin19}>
              Donanım
              {paket ? ` (${veri.paketler.find((p) => p.id === paket)?.ad} paketi)` : ' (bütün paketler)'}
            </p>
            <p className={stil.metin18}>
              {donanim
                ? donanim.size
                  ? `${donanim.size} öğe işaretli. Kaydedilen liste bu paketin önceki listesinin yerine geçer.`
                  : 'Hiç öğe işaretli değil: kaydedince bu paketin önceki donanım listesi kaldırılır (donanım girmek zorunlu değil).'
                : 'Bu kayıt donanıma dokunmuyor. Bir öğeyi işaretlersen liste bu paketin önceki listesinin yerine geçer.'}{' '}
              {simdikiDonanim.size && !donanim ? (
                <button
                  type="button"
                  className={`k-btn-line ${stil.dugme1}`}
                  onClick={() => setDonanim(new Set(simdikiDonanim))}
                >
                  Şu an gösterilenle başla ({simdikiDonanim.size})
                </button>
              ) : null}
              {donanim ? (
                <button
                  type="button"
                  className={`k-btn-line ${stil.dugme1}`}
                  onClick={() => {
                    setDonanim(null);
                    setDisarida([]);
                  }}
                >
                  Donanıma dokunma
                </button>
              ) : null}
            </p>
            {DONANIM_LISTESI.map((g) => (
              <fieldset key={g.ad} className={stil.kutu16}>
                <legend className={stil.metin21}>{g.ad}</legend>
                {g.ogeler.map((o) => {
                  const k = `${g.ad}|${o.ad}`;
                  return (
                    <label
                      key={k}
                      className={stil.etiket6}
                      title={simdikiDonanim.has(k) ? 'Talep sayfasında şu an gösteriliyor' : undefined}
                    >
                      <input
                        type="checkbox"
                        checked={donanim?.has(k) ?? false}
                        onChange={() => donanimDegistir(k)}
                      />
                      {o.ad}
                      {!donanim && simdikiDonanim.has(k) ? <span className={stil.metin6}> ✓</span> : null}
                    </label>
                  );
                })}
              </fieldset>
            ))}
            {disarida.length ? (
              <p className={stil.metin18}>
                Listede karşılığı olmayan, kaydedilmeyecek öğeler: {disarida.join(', ')}
              </p>
            ) : null}
          </div>
        </div>

        {hata ? (
          <p className={`k-error ${stil.metin22}`} role="alert">
            {hata}
          </p>
        ) : null}
        {mesaj ? (
          <p className={`k-ok ${stil.metin22}`} role="status">
            {mesaj}
          </p>
        ) : null}
        <button type="submit" className={`k-btn-ok ${stil.metin22}`} disabled={mesgul}>
          {mesgul
            ? 'Kaydediliyor…'
            : yerine
              ? 'Değişikliği kaydet'
              : bildirim
                ? 'Kaydet ve bildirimi kapat'
                : 'Kaydet'}
        </button>
      </form>

      <h3 className={stil.baslik1}>Etkin kayıtlar</h3>
      {ayniKapsam ? (
        <p className={`k-note ${stil.metin23}`}>
          Aynı araçlar (kasa, paket ve vites) için birden çok etkin kayıt var. Hepsi birlikte uygulanır: aynı
          alanda en yeni kaydın değeri, donanımda en yeni donanımlı kayıt geçerli. Eskisini istemiyorsan
          kaldır.
        </p>
      ) : null}
      {veri.duzeltmeler.length === 0 ? (
        <p className={stil.metin23}>Bu sürümde elle girilmiş kayıt yok.</p>
      ) : (
        veri.duzeltmeler.map((d) => (
          <div key={d.id} className={stil.kutu15}>
            <span className={stil.metin24}>
              <strong>
                {kayitKasasi(d)}
                {d.paket ? ` · ${d.paket} paketi` : ' · bütün paketler'}
                {d.vites ? ` · ${VITES_AD[d.vites] ?? d.vites}` : ' · bütün vitesler'}
              </strong>
              {Object.keys(d.degerler).length ? ` · ${yaz(d.degerler)}` : ''}
              {d.donanim?.length
                ? ` · Donanım: ${ogeSayisi(d.donanim)} öğe`
                : d.donanim
                  ? ' · Donanım listesi boşaltıldı'
                  : ''}
              {d.gizli.length ? ` · Gizli: ${d.gizli.map(satirAdi).join(', ')}` : ''}
              {d.ekSatirlar.length
                ? ` · Ek: ${d.ekSatirlar.map((e) => `${e.etiket}: ${e.deger}`).join(', ')}`
                : ''}
              {d.not ? <span className={stil.metin6}> · {d.not}</span> : null}
              <span className={stil.metin6}> · {tarih(d.zaman)}</span>
            </span>
            <span className={stil.metin25}>
              <button
                type="button"
                className={`k-btn-line ${stil.dugme5}`}
                disabled={yerine === d.id}
                onClick={() => duzenle(d)}
              >
                {yerine === d.id ? 'Düzenleniyor' : 'Düzenle'}
              </button>
              <button type="button" className={`k-btn-line ${stil.dugme6}`} onClick={() => kaldir(d.id)}>
                Kaldır
              </button>
            </span>
          </div>
        ))
      )}
      <details className={stil.gecmis}>
        <summary>Bu sürümün işlem geçmişi (kaldırılan kayıtları geri getir)</summary>
        <Gecmis modelId={modelId} degisti={yukle} />
      </details>
    </section>
  );
}
