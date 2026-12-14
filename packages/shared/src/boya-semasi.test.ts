import { describe, expect, it } from 'vitest';
import { BOYA_SEMA_GENISLIK, BOYA_SEMA_PARCALARI, boyaKabulMetni, boyaYazisi } from './boya-semasi.js';

const parca = (key: string) => {
  const p = BOYA_SEMA_PARCALARI.find((x) => x.key === key);
  if (!p) throw new Error(key);
  return p;
};

describe('boya şeması yazıları (sahip isteği, 14 Aralık 2026)', () => {
  it('işlemli parçada B, LB, D; orijinal parçada "Orijinal"', () => {
    expect(boyaYazisi(parca('tavan'), 'boya').yazi).toBe('B');
    expect(boyaYazisi(parca('tavan'), 'lokal').yazi).toBe('LB');
    expect(boyaYazisi(parca('tavan'), 'degisen').yazi).toBe('D');
    expect(boyaYazisi(parca('tavan'), 'orijinal').yazi).toBe('Orijinal');
    // Değeri olmayan parça da orijinaldir
    expect(boyaYazisi(parca('tavan'), undefined).yazi).toBe('Orijinal');
  });

  it('yanlarda "Orijinal" dik yazılır, sağ yan sol yanın aynasıdır', () => {
    const sol = boyaYazisi(parca('solOnKapi'), undefined);
    const sag = boyaYazisi(parca('sagOnKapi'), undefined);
    expect(sol.dik).toBe(true);
    expect(sag.x).toBe(BOYA_SEMA_GENISLIK - sol.x);
    expect(boyaYazisi(parca('solOnKapi'), 'boya').dik).toBe(false);
  });
});

describe('boya kabul özeti', () => {
  it('parça sınırı yoksa yalnızca parça başına kabul yazar', () => {
    expect(boyaKabulMetni({ parts: {} })).toBe('Bütün parçalar orijinal olmalı.');
    expect(boyaKabulMetni({ parts: { tavan: 'lokal', onTampon: 'boya' } })).toBe(
      '2 parçada işlem kabul; değişen parça kabul edilmez.',
    );
    expect(boyaKabulMetni({ parts: { tavan: 'degisen' } })).toBe(
      '1 parçada işlem kabul; bazı parçalarda değişen kabul.',
    );
  });

  it('eski talepte daha dar parça sınırı yazar', () => {
    expect(boyaKabulMetni({ limit: 1, parts: { tavan: 'lokal', onTampon: 'boya' } })).toBe(
      '2 parçada işlem kabul (toplamda en fazla 1 parça); değişen parça kabul edilmez.',
    );
  });
});
