import { createHash, randomBytes } from 'node:crypto';
import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { uuidv7 } from '@rengarenk/db';
import { AuditService } from '../audit/audit.service.js';
import { type Db, PRISMA, type Tx } from '../database/prisma.js';
import {
  type AracSonucu,
  EidsFactory,
  type EidsProvider,
  EidsUlasilamadi,
  type KimlikSonucu,
} from './eids-provider.js';

/** Kimlik doğrulaması bir yıl geçerlidir (Bakanlık esası: yılda bir yenilenir) */
export const EIDS_KIMLIK_GUN = 365;
/** e-Devlet'e gidip dönme süresi */
const OTURUM_DK = 15;

const ULASILAMADI = 'e-Devlet doğrulamasına şu an ulaşılamıyor; lütfen biraz sonra yeniden deneyin';

/** Bakanlığın Faz 1 hata kodlarının kullanıcıya söylenişi */
const KIMLIK_HATASI: Record<string, string> = {
  'TB-0002': 'e-Devlet doğrulamasının süresi doldu; lütfen yeniden başlatın',
  'TB-0003': "e-Devlet'e giren kişinin bu galeriyi (vergi numarasını) temsil yetkisi yok",
  'TB-0005':
    'Vergi numarası ile e-Devlet’e giren kişinin T.C. kimlik numarası eşleşmiyor; galeriyi temsile yetkili kişi doğrulamalı',
};

const ozet = (t: string) => createHash('sha256').update(t).digest('hex');
/** Bakanlığa telefon "5XXXXXXXXX" biçiminde gider (10 hane, başında 0 ve +90 yok) */
export const gsmBicimi = (e164: string) => e164.replace(/^\+90/, '');
/** Dönülecek sayfa yalnızca sitenin kendi yolu olabilir */
const guvenliHedef = (h: string | undefined | null) =>
  h?.startsWith('/') && !h.startsWith('//') && !h.includes('\\') ? h.slice(0, 200) : null;

export interface DonusSonucu {
  platform: 'web' | 'mobil';
  hedef: string;
  sonuc: 'tamam' | 'hata';
  mesaj: string;
}

/**
 * e-Devlet ile kimlik doğrulaması (EİDS Faz 1) ve aracın ilan yetkisi (Faz 2; Karar 17, 60). Bireysel hesapta kişi
 * kendisini, galeride yetkili kişi vergi numarasıyla galeriyi doğrular; kayıt bir yıl geçerlidir ve hesabın bütün araç
 * sorgularında kullanılır.
 *
 * Bakanlığın giriş adresi durum değeri taşımaz: oturum jetonu tarayıcı çerezinde (web `/eids/baslat`) durur, dönüşte
 * (`/eids/donus`) web sunucusu jetonla bu servise gelir. Mobilde e-Devlet uygulama içi tarayıcıda açılır ve dönüş
 * sayfası sonucu `rengarenk://eids` ile uygulamaya iletir.
 */
@Injectable()
export class EidsService {
  private readonly log = new Logger(EidsService.name);
  readonly saglayici: EidsProvider;

  constructor(
    @Inject(PRISMA) private readonly db: Db,
    private readonly audit: AuditService,
    factory: EidsFactory,
  ) {
    this.saglayici = factory.create();
  }

  get acik() {
    return this.saglayici.ad !== 'none';
  }

  /** Doğrulamanın yapılacağı hesap: verilmezse kişinin bireysel hesabı; galeride sahip ya da yönetici */
  private async hesap(userId: string, hesap: string | null | undefined, baslat: boolean) {
    if (!hesap) {
      const m = await this.db.accountMember.findFirst({
        where: { userId, role: 'OWNER', account: { kind: 'INDIVIDUAL' } },
        select: { accountId: true },
      });
      if (!m) throw new ForbiddenException('Bireysel hesap bulunamadı');
      return { accountId: m.accountId, vergiNo: null, galeri: false };
    }
    const m = await this.db.accountMember.findUnique({
      where: { accountId_userId: { accountId: hesap, userId } },
      include: { account: { include: { gallery: { select: { taxNo: true } } } } },
    });
    if (!m) throw new NotFoundException('Hesap bulunamadı');
    const g = m.account.gallery;
    if (!g) return { accountId: hesap, vergiNo: null, galeri: false };
    if (baslat && m.role === 'SALES')
      throw new ForbiddenException('Galeriyi e-Devlet ile galeri sahibi ya da yönetici doğrular');
    return { accountId: hesap, vergiNo: g.taxNo, galeri: true };
  }

  /** Hesabın geçerli kimlik kaydı (en yenisi) */
  async kimlik(accountId: string, tx: Tx | Db = this.db) {
    return tx.eidsIdentity.findFirst({
      where: { accountId, revokedAt: null, expiresAt: { gt: new Date() }, userCode: { not: null } },
      orderBy: { verifiedAt: 'desc' },
    });
  }

  /** Ekran: hesabın doğrulama durumu */
  async durum(userId: string, hesap?: string | null) {
    const h = await this.hesap(userId, hesap, false);
    const k = await this.kimlik(h.accountId);
    return {
      acik: this.acik,
      galeri: h.galeri,
      gecerli: !!k,
      adSoyad: k ? `${k.firstName ?? ''} ${k.lastName ?? ''}`.trim() : null,
      dogrulama: k?.verifiedAt ?? null,
      bitis: k?.expiresAt ?? null,
    };
  }

  /** "e-Devlet ile doğrula": oturum açar; istemci `/eids/baslat?t=…` adresine gider */
  async oturumAc(
    userId: string,
    b: { hesap?: string | null; platform: 'web' | 'mobil'; hedef?: string | null },
  ) {
    if (!this.acik) throw new ServiceUnavailableException('e-Devlet doğrulaması henüz açılmadı');
    const h = await this.hesap(userId, b.hesap, true);
    const u = await this.db.user.findUniqueOrThrow({
      where: { id: userId },
      select: { phoneVerifiedAt: true },
    });
    if (!u.phoneVerifiedAt)
      throw new ConflictException(
        'Önce telefon numaranızı doğrulamanız gerekiyor (Ayarlar › İletişim ve Profil)',
      );
    const token = randomBytes(24).toString('base64url');
    await this.db.eidsSession.create({
      data: {
        id: uuidv7(),
        tokenHash: ozet(token),
        userId,
        accountId: h.accountId,
        platform: b.platform,
        target: guvenliHedef(b.hedef),
        expiresAt: new Date(Date.now() + OTURUM_DK * 60_000),
      },
    });
    return { yol: `/eids/baslat?t=${token}` };
  }

  private async bekleyen(token: string) {
    if (!token || token.length > 100) return null;
    const s = await this.db.eidsSession.findUnique({ where: { tokenHash: ozet(token) } });
    if (s?.status !== 'bekliyor' || s.expiresAt < new Date()) return null;
    return s;
  }

  /** Web sunucusu: jeton geçerliyse e-Devlet giriş adresi */
  async yonlendir(token: string) {
    const s = await this.bekleyen(token);
    const adres = this.saglayici.oturumAdresi();
    if (!s || !adres) throw new NotFoundException('Doğrulama oturumu bulunamadı ya da süresi doldu');
    return { adres, platform: s.platform };
  }

  /** Bakanlığın dönüşü: yetki koduyla kullanıcı kodunu alır ve kimliği kaydeder */
  async donus(token: string, yetkiKodu: string | null, durum: string | null): Promise<DonusSonucu> {
    const s = await this.bekleyen(token);
    if (!s) {
      return {
        platform: 'web',
        hedef: '/eids/sonuc',
        sonuc: 'hata',
        mesaj: 'Doğrulama oturumu bulunamadı ya da süresi doldu; lütfen yeniden başlatın',
      };
    }
    const platform = s.platform === 'mobil' ? 'mobil' : 'web';
    const hedef = s.target ?? '/eids/sonuc';
    const bitir = async (sonuc: 'tamam' | 'hata', mesaj: string) => {
      await this.db.eidsSession.update({
        where: { id: s.id },
        data: { status: sonuc, note: mesaj.slice(0, 300), doneAt: new Date() },
      });
      return { platform, hedef, sonuc, mesaj } as DonusSonucu;
    };
    const kod = (yetkiKodu ?? '').trim();
    if (!kod || kod.length > 100) {
      const d = (durum ?? '').trim().slice(0, 150);
      return bitir('hata', `e-Devlet doğrulaması tamamlanmadı${d ? `: ${d}` : ''}`);
    }
    const u = await this.db.user.findUniqueOrThrow({
      where: { id: s.userId },
      select: { phone: true, phoneVerifiedAt: true, status: true },
    });
    if (!u.phoneVerifiedAt || u.status !== 'ACTIVE') return bitir('hata', 'Hesap doğrulamaya uygun değil');
    const g = await this.db.gallery.findUnique({
      where: { accountId: s.accountId },
      select: { taxNo: true },
    });
    const vergiNo = g?.taxNo ?? null;
    const gsm = gsmBicimi(u.phone);
    let r: KimlikSonucu;
    try {
      r = await this.saglayici.kullaniciKodu({ yetkiKodu: kod, gsmNo: gsm, vergiNo });
    } catch (e) {
      this.log.warn(`EİDS kullanıcı kodu: ${(e as Error).message}`);
      return bitir('hata', ULASILAMADI);
    }
    if (!r.ok) {
      return bitir('hata', (r.kod && KIMLIK_HATASI[r.kod]) || r.mesaj || 'e-Devlet doğrulaması başarısız');
    }
    const now = new Date();
    const yeni = r;
    await this.db.$transaction(async (tx) => {
      await tx.eidsIdentity.updateMany({
        where: { userId: s.userId, accountId: s.accountId, revokedAt: null },
        data: { revokedAt: now, revokeReason: 'yenilendi' },
      });
      const id = uuidv7();
      await tx.eidsIdentity.create({
        data: {
          id,
          userId: s.userId,
          accountId: s.accountId,
          taxNo: vergiNo,
          userCode: yeni.kullaniciKodu,
          firstName: yeni.ad,
          lastName: yeni.soyad,
          phone: u.phone,
          provider: this.saglayici.ad,
          verifiedAt: now,
          expiresAt: new Date(now.getTime() + EIDS_KIMLIK_GUN * 86_400_000),
        },
      });
      await tx.eidsSession.update({
        where: { id: s.id },
        data: { status: 'tamam', note: null, doneAt: now },
      });
      await this.audit.record(
        {
          actorType: 'USER',
          actorId: s.userId,
          action: 'eids_kimlik_dogrulandi',
          entityType: 'eids_identity',
          entityId: id,
          after: { hesap: s.accountId, galeri: !!vergiNo, saglayici: this.saglayici.ad },
        },
        tx,
      );
    });
    return { platform, hedef, sonuc: 'tamam', mesaj: 'e-Devlet ile doğrulandı' };
  }

  /**
   * Aracın ilan yetkisi (Faz 2). Kimlik yoksa ya da Bakanlık kullanıcı kodunu/vergi numarasını reddederse "kimlik"
   * döner (reddedilen kayıt iptal edilir, kişi yeniden doğrular). Bakanlığa ulaşılamazsa 503.
   */
  async aracSorgula(
    accountId: string,
    plaka: string,
    ilanNo: string | null,
    ipucu?: { marka?: string | null; model?: string | null; yil?: number | null },
  ): Promise<AracSonucu> {
    if (!this.acik) throw new ServiceUnavailableException('e-Devlet doğrulaması henüz açılmadı');
    const k = await this.kimlik(accountId);
    if (!k?.userCode)
      return { durum: 'kimlik', kod: null, mesaj: 'Önce e-Devlet ile kimliğinizi doğrulamanız gerekiyor' };
    let r: AracSonucu;
    try {
      r = await this.saglayici.aracSorgu({
        kullaniciKodu: k.userCode,
        plakaNo: plaka,
        vergiNo: k.taxNo,
        ilanNo,
        ipucu,
      });
    } catch (e) {
      if (e instanceof EidsUlasilamadi) {
        this.log.warn(`EİDS araç sorgusu: ${e.message}`);
        throw new ServiceUnavailableException(ULASILAMADI);
      }
      throw e;
    }
    if (r.durum === 'kimlik') {
      await this.db.eidsIdentity.update({
        where: { id: k.id },
        data: { revokedAt: new Date(), revokeReason: r.kod ?? 'eids_reddetti' },
      });
      return { ...r, mesaj: 'e-Devlet doğrulamanızın yenilenmesi gerekiyor; lütfen yeniden doğrulayın' };
    }
    return r;
  }

  /** İşçi: bir günü geçen oturum satırları silinir (kişisel veri taşımaz, yalnızca akış) */
  async temizle() {
    const r = await this.db.eidsSession.deleteMany({
      where: { createdAt: { lt: new Date(Date.now() - 86_400_000) } },
    });
    return r.count;
  }
}

/** EİDS'te yetki yoksa (ERR-300) gösterilen yol */
export const yetkiYokMetni = (galeri: boolean) =>
  galeri
    ? "Bu araç için e-Devlet'te galerinize verilmiş ilan yetkisi bulunamadı. Araç sahibinin e-Devlet'te Ticaret Bakanlığı › " +
      'Elektronik İlan Doğrulama Sistemi ekranından galerinize yetki vermesi gerekiyor; ardından yeniden deneyebilirsiniz.'
    : "Bu araç için e-Devlet'te ilan yetkiniz bulunamadı. Araç sizin adınıza kayıtlı değilse (eşinizin ya da yakınınızın " +
      "aracıysa), araç sahibinin e-Devlet'te Elektronik İlan Doğrulama Sistemi ekranından size yetki vermesi gerekiyor; ardından yeniden deneyebilirsiniz.";
