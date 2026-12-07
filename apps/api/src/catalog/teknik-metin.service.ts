import { Injectable } from '@nestjs/common';
import {
  TEKNIK_METIN_ISTEMI,
  type TeknikMetinYzSonucu,
  teknikMetinTalimati,
  teknikMetinTaslagi,
  teknikMetniOku,
  teknikYzBirlestir,
} from '@rengarenk/shared';
import { AiGateway } from '../ai/ai-gateway.service.js';

/**
 * Konsol › Katalog › Teknik özellikler › "Metinden doldur" (sahip isteği, 8 Aralık 2026): sahibin yazdığı teknik özellik
 * ve donanım metnini önce kurallar, sonra yapay zekâ okur (görev `teknik_metin`); yapay zekânın çıktısı metne ve
 * listelere göre doğrulanır (`teknikYzBirlestir`). Hiçbir şey kaydedilmez: sonuç düzenleyicideki alanlara dolar, sahip
 * kontrol edip kaydeder. Yapay zekâ araştırma yapmaz, metinde olmayanı eklemez.
 */
@Injectable()
export class TeknikMetinService {
  constructor(private readonly ai: AiGateway) {}

  async oku(metin: string): Promise<TeknikMetinYzSonucu & { durum: string }> {
    const kural = teknikMetniOku(metin);
    const r = await this.ai.run({
      task: 'teknik_metin',
      promptVersion: TEKNIK_METIN_ISTEMI,
      size: 'kucuk',
      system: teknikMetinTalimati(),
      prompt: `Metin:\n${metin}\n\nTaslak kurallarla okundu; eksik ya da yanlış olabilir. Metne göre düzelt ve tamamla.`,
      taslak: teknikMetinTaslagi(kural),
      maxOutputTokens: 4000,
    });
    if (r.kaynak !== 'yz') return { ...kural, kaynak: 'kural', reddedilen: [], durum: r.durum };
    return { ...teknikYzBirlestir(r.text, metin, kural), durum: r.durum };
  }
}
