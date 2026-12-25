/** e-Devlet doğrulama oturumunun jetonu (httpOnly, 15 dakika). Bakanlığın dönüş adresi durum değeri taşımaz. */
export const EIDS_COOKIE = 'rr_eids';

export interface EidsDonus {
  platform: 'web' | 'mobil';
  hedef: string;
  sonuc: 'tamam' | 'hata';
  mesaj: string;
}
