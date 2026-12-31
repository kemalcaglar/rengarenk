import { describe, expect, it } from 'vitest';
import { adBuyut } from './auth.js';
import { demandOwnerName } from './demand.js';

describe('adBuyut', () => {
  it('ad ve soyadın baş harfini Türkçe büyük yazar', () => {
    expect(adBuyut('kemal çağlar')).toBe('Kemal Çağlar');
    expect(adBuyut('ismail ılgaz')).toBe('İsmail Ilgaz');
    expect(adBuyut('  ayşe   nur ')).toBe('Ayşe Nur');
    expect(adBuyut('ali-rıza')).toBe('Ali-Rıza');
  });

  it('tamamı büyük sözcüğü küçültür, karışık yazıma dokunmaz', () => {
    expect(adBuyut('AHMET YILMAZ')).toBe('Ahmet Yılmaz');
    expect(adBuyut('McLaren')).toBe('McLaren');
    expect(adBuyut('Ö')).toBe('Ö');
  });

  it('talep sahibinin görünen adı baş harfi büyük', () => {
    expect(demandOwnerName('kemal', 'çağlar', 'kisa')).toBe('Kemal Ç.');
    expect(demandOwnerName('kemal', 'çağlar', 'tam')).toBe('Kemal Çağlar');
    expect(demandOwnerName('', 'x', 'kisa')).toBe('Rengarenksite üyesi');
  });
});
