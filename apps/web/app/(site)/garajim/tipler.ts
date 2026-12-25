import type { Damage, GarageVehicleInput } from '@rengarenk/shared';

/** Formdaki araç verisi (sayılar sayı olarak) */
export type GarajVeri = Omit<GarageVehicleInput, 'yil' | 'km' | 'beklenenFiyat' | 'hasar'> & {
  yil: number;
  km: number;
  beklenenFiyat?: number | null;
  hasar: Damage;
};

/** Garajım API yanıtları (apps/api/src/garage/garage.service.ts) */
export interface GarajArac {
  id: string;
  ad: string;
  kisaAd: string;
  kategori: { slug: string; ad: string };
  durum: 'AKTIF' | 'BEKLEMEDE' | 'CIKARILDI';
  durumAd: string;
  dogrulama: 'TASLAK' | 'BEKLIYOR' | 'DOGRULANDI' | 'REDDEDILDI';
  dogrulamaAd: string;
  eidsNot: string | null;
  /** EİDS'ten gelen, değiştirilemeyen bilgiler */
  eids: { marka: string | null; model: string | null; yil: string | null; bitis: string | null } | null;
  /** Rengarenksite ekibi beklemeye aldıysa gerekçe: sahibi etkin yapamaz */
  yonetimNotu?: string | null;
  ozet: string;
  veri: GarajVeri;
  fotolar: { id: string; url: string }[];
  ekspertiz: { ad: string; tarih: string | null; url: string } | null;
  hatirlatmalar: {
    tur: string;
    ad: string;
    tarih: string | null;
    yazi: string | null;
    kalan: number | null;
  }[];
  talip?: { sayi: number; butceMin: number | null; butceMax: number | null };
}

export interface GarajOzet {
  kapasite: { toplam: number; etkin: number; ucretsiz: number; ekler: { bitis: string }[] };
  urun: { key: string; tl: number; mobil: number };
  profil: { il: string | null; ilce: string | null };
  fotoSinir: { min: number; max: number };
  araclar: GarajArac[];
}

export interface Talipler {
  sayi: number;
  butceMin: number | null;
  butceMax: number | null;
  liste: {
    no: number;
    baslik: string;
    il: string | null;
    ilce: string | null;
    yayin: string | null;
    butce: string;
    takas: boolean;
    skor: number;
    /** Bütçe içinde "tam", pazarlık payı içinde "yakin" */
    uyum?: 'tam' | 'yakin';
    /** TL; artı = beklenen fiyat bütçenin üstünde, eksi = altında */
    fark?: number;
    iletildi: boolean;
  }[];
}
