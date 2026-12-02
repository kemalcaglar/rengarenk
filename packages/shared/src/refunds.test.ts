import { describe, expect, it } from 'vitest';
import { refundDocumentKind, refundDocumentNoSchema } from './refunds.js';

describe('iade belgesi (sahip onayı 2 Aralık 2026)', () => {
  const simdi = new Date('2026-12-10T12:00:00Z');
  const gun = (n: number) => new Date(simdi.getTime() - n * 86_400_000);
  const t = { kurumsal: false, tamIade: true, kullanilmadi: true, faturaTarihi: gun(6), simdi };
  it('tür seçimi', () => {
    expect(refundDocumentKind(t)).toBe('iptal');
    expect(refundDocumentKind({ ...t, faturaTarihi: gun(7) })).toBe('gider_pusulasi');
    expect(refundDocumentKind({ ...t, tamIade: false })).toBe('gider_pusulasi');
    expect(refundDocumentKind({ ...t, kullanilmadi: false })).toBe('gider_pusulasi');
    expect(refundDocumentKind({ ...t, kurumsal: true })).toBe('alici_faturasi');
  });
  it('belge no', () => {
    expect(refundDocumentNoSchema.parse(' rgg2026000000001 ')).toBe('RGG2026000000001');
    expect(refundDocumentNoSchema.safeParse('a b').success).toBe(false);
  });
});
