import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { maskPii, TEKNIK_ALANLARI } from '@rengarenk/shared';
import { AdsService } from './ads/ads.service.js';
import { AgentService } from './agent/agent.service.js';
import { AnalyticsService } from './analytics/analytics.service.js';
import { ApprovalService } from './approvals/approval.service.js';
import { ApprovalExecutor } from './approvals/approval-executor.js';
import { createAppleTokens } from './auth/apple-tokens.js';
import { CampaignService } from './campaigns/campaign.service.js';
import { CatalogPhotoService } from './catalog/catalog-photo.service.js';
import { gorselsizTalep } from './catalog/talep-foto.js';
import { ENV, type Env } from './config/env.js';
import { ScheduledReportService } from './dashboard/scheduled-report.service.js';
import { type Db, PRISMA } from './database/prisma.js';
import { DemandService } from './demands/demand.service.js';
import { EidsService } from './eids/eids.service.js';
import { GalleryService } from './galleries/gallery.service.js';
import { GalleryApplicationService } from './galleries/gallery-application.service.js';
import { GarageService } from './garage/garage.service.js';
import { SystemHealthService } from './health/system-health.service.js';
import { MatchingService } from './matching/matching.service.js';
import { MessageSafety } from './messages/message-safety.js';
import { ModerationService } from './moderation/moderation.service.js';
import { AutomationService } from './notifications/automations.js';
import { CommercialService, IYS, type IysProvider } from './notifications/commercial.js';
import { DeliveryService } from './notifications/delivery.service.js';
import { FlowService } from './notifications/flows.js';
import { NOTIFY_EVENTS, NotificationEvents } from './notifications/notification-events.js';
import { ReputationService } from './notifications/reputation.js';
import { OutboxService } from './outbox/outbox.service.js';
import { ContractMailService } from './payments/contract-mail.service.js';
import { OrdersService } from './payments/orders.service.js';
import { SubscriptionsService } from './payments/subscriptions.service.js';
import { PortfolioService } from './portfolio/portfolio.service.js';
import { PrivacyService } from './privacy/privacy.service.js';
import { RetentionService } from './privacy/retention.service.js';
import { QueueService } from './queue/queue.service.js';
import { DemandSearchService } from './search/demand-search.service.js';
import { SecretBox } from './staff/secret-box.js';
import { STAFF_ALERT_EVENTS, StaffAlertService } from './staff-alerts/staff-alert.service.js';
import { SupportService } from './support/support.service.js';
import { SupportAgent } from './support/support-agent.js';
import { TrustService } from './trust/trust.service.js';
import { WorkerModule } from './worker.module.js';

const log = new Logger('worker');
const app = await NestFactory.createApplicationContext(WorkerModule);
app.enableShutdownHooks();
const outbox = app.get(OutboxService);
const queue = app.get(QueueService);
const approvals = app.get(ApprovalService);
const executor = app.get(ApprovalExecutor);
const db = app.get<Db>(PRISMA);
const demands = app.get(DemandService);
const search = app.get(DemandSearchService);
const galleryApps = app.get(GalleryApplicationService);
const galleries = app.get(GalleryService);
const portfolio = app.get(PortfolioService);
const matching = app.get(MatchingService);
const trust = app.get(TrustService);
const orders = app.get(OrdersService);
const subscriptions = app.get(SubscriptionsService);
const bildirimOlaylari = app.get(NotificationEvents);
const teslim = app.get(DeliveryService);
const kampanyalar = app.get(CampaignService);
const zamanliRaporlar = app.get(ScheduledReportService);
const reklam = app.get(AdsService);
const analitik = app.get(AnalyticsService);
const saglik = app.get(SystemHealthService);
let lastSaglik = 0;
let lastAnalitik = 0;
const ticari = app.get(CommercialService);
const akislar = app.get(AutomationService);
const akisAdimlari = app.get(FlowService);
const moderasyon = app.get(ModerationService);
const itibar = app.get(ReputationService);
const destek = app.get(SupportService);
const destekAjani = app.get(SupportAgent);
const gizlilik = app.get(PrivacyService);
const imha = app.get(RetentionService);
const ajan = app.get(AgentService);
const uyarilar = app.get(StaffAlertService);
const mesajGuvenligi = app.get(MessageSafety);
const iys = app.get<IysProvider>(IYS);
const garaj = app.get(GarageService);
const eidsOturum = app.get(EidsService);
await queue.start();

await queue.consume<{ approvalId: string }>('onay.onaylandi', 'onay-yurut', async ({ approvalId }) => {
  const r = await executor.execute(approvalId);
  log.log(`onay ${approvalId}: ${r}`);
});

// Galeri başvurusu (Karar 03): beş kontrol; hepsi geçerse ajan onaylar, değilse konsoldaki kuyruğa düşer
await queue.consume<{ applicationId: string }>(
  'galeri.basvuru_alindi',
  'galeri-kontrol',
  async ({ applicationId }) => {
    const r = await galleryApps.runChecks(applicationId);
    if (r) log.log(`galeri başvurusu ${applicationId}: ${r.hepsi ? 'ajan onayladı' : 'incelemeye düştü'}`);
  },
);

// EİDS (Karar 17): araç sorgusu artık anında yanıt verir; eski "istek aç, bekle" kuyruğu kaldırıldı
await queue.retire('portfoy.eids_istendi', 'portfoy-eids');

// Talep araması: talep olaylarında indeks güncellenir (Teknik tasarım §12)
for (const event of [
  'talep.yayinlandi',
  'talep.guncellendi',
  'talep.pasife_alindi',
  'talep.suresi_doldu',
  'talep.uzatildi',
  'talep.kapandi',
  'arac.bulundu',
]) {
  await queue.consume<{ demandId: string }>(event, `arama-${event.replace('.', '-')}`, ({ demandId }) =>
    search.sync(demandId),
  );
}
// Talep görseli (Karar 34): fotoğraf yüklenince ya da kaldırılınca serinin yayındaki
// talepleri arama dizininde yenilenir (liste ve vitrin kartı)
await queue.consume<{ seriesId: string }>(
  'katalog.fotograf_degisti',
  'arama-katalog-fotograf',
  async ({ seriesId }) => {
    const s = await db.catalogSeries.findUnique({ where: { id: seriesId }, select: { key: true } });
    if (!s) return;
    const ds = await db.demand.findMany({
      where: { status: 'PUBLISHED', seriesKey: s.key },
      select: { id: true },
    });
    for (const d of ds) await search.sync(d.id);
  },
);
// Araç görseli stüdyo görünümü (Karar 34; sahip isteği, 2 Ocak 2027): arka plan kaldırılır, araç logolu zemine
// ortalanır. Model işçide ilk işte yüklenir; başarısızsa fotoğraf konsolda "Yeniden dene" ile bekler.
const katalogFoto = app.get(CatalogPhotoService);
await queue.consume<{ id: string }>('katalog.foto_isle', 'katalog-foto-isle', async ({ id }) => {
  const r = await katalogFoto.arkaPlanIsle(id);
  log.log(`katalog fotoğrafı ${id}: ${r}`);
});
// Görselsiz yayına giren talep: konsolda uyarı; talep o sürede marka ve model kapağıyla görünür
await queue.consume<{ demandId: string }>(
  'talep.yayinlandi',
  'gorsel-talep-yayinlandi',
  async ({ demandId }) => {
    const g = await gorselsizTalep(db, demandId);
    if (!g) return;
    await uyarilar.raise('talep_gorseli', {
      dedupe: demandId,
      title: `Talep #${g.no} görselsiz yayına girdi: ${g.arac}`,
      body: `${g.arac} için katalogda fotoğraf yok; talep şimdilik marka ve model kapağıyla görünüyor. Katalog › Araç görselleri bölümünden bu model için fotoğraf yükle.`,
    });
  },
);
// Teknik özellik "yanlış" bildirimi: katalog sorumlusuna uyarı (Katalog › Teknik özellikler)
await queue.consume<{ reportId: string }>(
  'katalog.teknik_bildirildi',
  'uyari-teknik-bildirim',
  async ({ reportId }) => {
    const r = await db.catalogSpecReport.findUnique({
      where: { id: reportId },
      select: {
        motor: true,
        field: true,
        demand: { select: { no: true } },
        model: { select: { series: { select: { name: true, make: { select: { name: true } } } } } },
      },
    });
    if (!r) return;
    const arac = [r.model?.series?.make.name, r.model?.series?.name, r.motor].filter(Boolean).join(' ');
    const alan = TEKNIK_ALANLARI.find((a) => a.key === r.field)?.ad;
    await uyarilar.raise('teknik_hata', {
      dedupe: reportId,
      title: `Teknik özellik bildirimi: ${arac}`,
      // Kullanıcının yazdığı açıklama uyarıya yazılmaz (kişisel veri olabilir); konsolda okunur
      body: `Talep #${Number(r.demand.no)} sayfasında ${arac}${alan ? ` için "${alan}"` : ''} değerinin yanlış olduğu bildirildi. Katalog › Teknik özellikler bölümünden bakıp düzeltebilir ya da reddedebilirsin.`,
      link: '/teknik-ozellikler',
    });
  },
);
// "Aradığım araç burada yok" bildirimi: katalog sorumlusuna uyarı (Katalog › Eksik araç bildirimleri)
await queue.consume<{ reportId: string }>(
  'katalog.eksik_arac_bildirildi',
  'uyari-eksik-arac',
  async ({ reportId }) => {
    const r = await db.catalogMissingReport.findUnique({
      where: { id: reportId },
      select: { category: true, make: true, series: true, year: true },
    });
    if (!r) return;
    // Marka ve model kullanıcının yazdığı metin: telefon, e-posta gibi bir şey yazılmışsa maskelenir (uyarı e-postayla gider)
    const arac = maskPii(`${r.make} ${r.series}${r.year ? ` (${r.year})` : ''}`).text;
    await uyarilar.raise('eksik_arac', {
      dedupe: reportId,
      // Kullanıcının notu ve kimliği uyarıya yazılmaz, konsolda okunur
      title: `Katalogda bulunamayan araç: ${arac}`.slice(0, 200),
      body: `Bir kullanıcı ${r.category} kategorisinde talep oluştururken "${arac}" aracını katalogda bulamadığını bildirdi. Katalog › Eksik araç bildirimleri bölümünden bakıp "Eklendi" ya da "Reddet" ile kapatabilirsin.`,
      link: '/katalog/eksik-araclar',
    });
  },
);
// Garajım: kapanan hesabın garaj fotoğrafları ve raporları depodan silinir (kayıtlar kapanışta anonimleşti)
await queue.consume<{ userId: string }>('hesap.kapatildi', 'garaj-dosya-sil', ({ userId }) =>
  garaj.dosyalariSil({ userId }),
);
// Garajım (Karar 63): yeni talebe uyan garaj aracının sahibine "alıcı var" (haftada en çok 3)
await queue.consume<{ demandId: string }>('talep.yayinlandi', 'garaj-alici', async ({ demandId }) => {
  const n = await garaj.talepYayinlandi(demandId);
  if (n) log.log(`garaj: ${n} araç sahibine alıcı bildirimi`);
});
// Eşleştirme (Teknik tasarım §6): talep ve araç olaylarında yeniden skorlanır
for (const event of [
  'talep.yayinlandi',
  'talep.guncellendi',
  'talep.pasife_alindi',
  'talep.suresi_doldu',
  'talep.uzatildi',
  'talep.kapandi',
  'arac.bulundu',
]) {
  await queue.consume<{ demandId: string }>(event, `eslesme-${event.replace('.', '-')}`, ({ demandId }) =>
    matching.onDemand(demandId),
  );
}
for (const event of ['portfoy.yayinlandi', 'portfoy.guncellendi', 'portfoy.kalkti']) {
  await queue.consume<{ vehicleId: string }>(event, `eslesme-${event.replace('.', '-')}`, ({ vehicleId }) =>
    matching.onVehicle(vehicleId),
  );
}
// Ödeme alındı: e-Arşiv fatura (Karar 12.7); başarısızsa beş dakikada bir yeniden denenir
await queue.consume<{ orderId: string }>('odeme.alindi', 'odeme-fatura', ({ orderId }) =>
  orders.issueInvoice(orderId),
);
// Ön bilgilendirme formu ve sözleşme PDF'i fatura e-postasına (Karar 39); geçici hatada olay yeniden denenir
const sozlesmeEpostasi = app.get(ContractMailService);
await queue.consume<{ orderId: string }>('odeme.alindi', 'odeme-sozlesme', async ({ orderId }) => {
  await sozlesmeEpostasi.gonder(orderId);
});
// Ajan (Karar 41): satıcı mesajında açık kapora ve ödeme isteği varsa mesajı gizler, 24 saat askı, karar insana
await queue.consume<{ messageId?: string }>('mesaj.uyari', 'moderasyon-ajan', async ({ messageId }) => {
  if (!messageId) return;
  const r = await moderasyon.ajanMesajKontrolu(messageId);
  if (r !== 'islem_yok') log.log(`ajan mesaj kontrolü: ${r}`);
});
// Ajan (Karar 41): talep metninde telefon, IBAN, e-posta, bağlantı ya da yasaklı ifade varsa düzeltme ister
for (const event of ['talep.yayinlandi', 'talep.guncellendi']) {
  await queue.consume<{ demandId: string }>(
    event,
    `ajan-talep-${event.replace('.', '-')}`,
    async ({ demandId }) => {
      const r = await moderasyon.ajanTalepKontrolu(demandId);
      if (r !== 'islem_yok') log.log(`ajan talep kontrolü: ${r}`);
      // Başlık ve açıklamada küfür, hakaret, alay: yapay zekâ ve küfür kuralı şikâyet açar (sahip isteği, 7 Aralık 2026)
      const ic = await moderasyon.ajanTalepIcerik(demandId);
      if (ic === 'sikayet') log.log('ajan talep metnini moderasyona gönderdi');
    },
  );
}
// Teknik özellikleri ajanın web araştırması kaldırıldı (sahip kararı, 7 Aralık 2026: bilgiler elle girilir);
// eski abonelikler ve kuyruklar silinir
await queue.retire('talep.yayinlandi', 'teknik-ajan-talep');
await queue.retire('katalog.teknik_kontrol', 'teknik-ajan-kontrol');
// Ajan (Karar 41, 54): yeni destek talebini sınıflandırır; basit olanları yanıtlar, diğerlerinde taslak ya da insana
await queue.consume<{ ticketId: string }>('destek.acildi', 'ajan-destek', async ({ ticketId }) => {
  const r = await destekAjani.isle(ticketId);
  if (r !== 'islem_yok') log.log(`ajan destek: ${r}`);
});
// Ajan (Karar 41): spam hesap kısıtlama (aynı ilk mesajı çok sayıda talebe gönderen ya da çok şikâyet alan hesap)
await queue.consume<{ conversationId: string }>(
  'mesaj.ilk',
  'ajan-spam-mesaj',
  async ({ conversationId }) => {
    const c = await db.conversation.findUnique({
      where: { id: conversationId },
      select: { sellerUserId: true },
    });
    if (!c) return;
    const r = await moderasyon.ajanSpamKontrolu(c.sellerUserId);
    if (r !== 'islem_yok') log.log(`ajan spam kontrolü: ${r}`);
  },
);
await queue.consume<{ reportId: string }>('sikayet.acildi', 'ajan-spam-sikayet', async ({ reportId }) => {
  const r = await db.report.findUnique({
    where: { id: reportId },
    select: { source: true, targetUserId: true },
  });
  if (r?.source !== 'kullanici') return;
  const s = await moderasyon.ajanSpamKontrolu(r.targetUserId);
  if (s !== 'islem_yok') log.log(`ajan spam kontrolü: ${s}`);
});
// Yapay zekâ destekli mesaj güvenliği (Karar 42): satıcı mesajı şüpheliyse alıcıya uyarı bandı
for (const event of ['mesaj.ilk', 'mesaj.geldi']) {
  await queue.consume<{ messageId?: string; side?: string }>(
    event,
    `mesaj-guvenligi-${event.replace('.', '-')}`,
    async ({ messageId, side }) => {
      if (!messageId || side === 'alici' || side === 'sistem') return;
      const r = await mesajGuvenligi.kontrol(messageId);
      if (r === 'supheli') log.log('mesaj güvenliği: şüpheli mesaj işaretlendi');
    },
  );
}
// KVKK (Karar 58): veri kopyası hazırlanır, hazır olunca bildirim gider
await queue.consume<{ exportId: string }>('veri.indirme_istendi', 'veri-indirme', async ({ exportId }) => {
  log.log(`veri kopyası ${exportId}: ${await gizlilik.buildExport(exportId)}`);
});
// Bildirim katmanı (Karar 48): olaylar alıcı ve şablona çevrilir; teslimleri döngü gönderir
for (const event of NOTIFY_EVENTS) {
  await queue.consume<Record<string, unknown>>(event, `bildirim-${event.replace('.', '-')}`, (payload) =>
    bildirimOlaylari.handle(event, payload),
  );
}
// Çalışan uyarıları (Karar 40, 41, 57, 58, 59): olay → uyarı → Sahip ve ilgili çalışanlar (konsol ve e-posta)
for (const event of STAFF_ALERT_EVENTS) {
  await queue.consume<Record<string, unknown>>(event, `uyari-${event.replace('.', '-')}`, async (payload) => {
    await uyarilar.onEvent(event, payload);
  });
}
// Çalışan daveti (Karar 40): davet edilen şirket adresine giriş bağlantısı
await queue.consume<{ staffId: string }>(
  'calisan.davet_edildi',
  'calisan-davet-eposta',
  async ({ staffId }) => {
    log.log(`çalışan daveti e-postası: ${await uyarilar.davetGonder(staffId)}`);
  },
);
// Ticari ileti onayı, kampanya kanalı, adres ya da hesap değişti: İYS kaydı yazılır (konsoldan CSV ile yüklenir)
await queue.consume<{ userId: string; onay?: boolean }>(
  'iys.izin_degisti',
  'iys-esitle',
  ({ userId, onay }) => ticari.iysEsitle(iys, userId, onay),
);
// Numara değişti ya da hesap kapandı: eski adrese İYS reti yazılır (yeni numarada onay sürüyorsa yeni adrese onay)
for (const [olay, kuyruk] of [
  ['hesap.telefon_degisti', 'iys-telefon'],
  ['hesap.kapatildi', 'iys-kapanis'],
] as const) {
  await queue.consume<{ userId: string }>(olay, kuyruk, ({ userId }) => ticari.iysEsitle(iys, userId));
}
// Apple ile giren kişi hesabını kapattı: Apple'daki uygulama bağlantısı kesilir; geçici hatada olay yeniden denenir
const ortam = app.get<Env>(ENV);
const appleBaglanti = createAppleTokens(ortam);
const appleKutu = SecretBox.forApple(ortam);
await queue.consume<{ anahtar: string }>('hesap.apple_kes', 'apple-kes', async ({ anahtar }) => {
  if (!appleBaglanti) throw new Error('Apple giriş anahtarı yok; bağlantı kesilemedi');
  await appleBaglanti.revoke(appleKutu.open(anahtar));
});
// İade yürütüldü (iade yürütücü süreci): e-Arşiv iptal edilir ya da belge konsoldan beklenir
await queue.consume<{ refundId: string }>('iade.yurutuldu', 'iade-fatura', ({ refundId }) =>
  orders.issueRefundInvoice(refundId),
);
// Abonelik kartı kaydedildi: kartın gösterim adı ödeme kuruluşundan alınır
await queue.consume<{ accountId: string }>('abonelik.kart_kaydedildi', 'abonelik-kart', ({ accountId }) =>
  subscriptions.refreshCard(accountId),
);
// Açılışta ve her gece indeks veritabanıyla eşitlenir (artakalan kayıt kalmaz)
const REINDEX_MS = 24 * 3600_000;
let lastReindex = 0;

let stopping = false;
process.on('SIGTERM', () => {
  stopping = true;
});

const HOUSEKEEPING_MS = 5 * 60_000;
let lastHousekeeping = 0;
const TESLIM_MS = 5_000;
let lastTeslim = 0;
// Zamanı gelen kampanyalar dakikada bir (Karar 51)
const KAMPANYA_MS = 60_000;
let lastKampanya = 0;
let lastZamanliRapor = 0;
let lastAkisAdimi = 0;
const ITIBAR_MS = 3_600_000;
let lastItibar = 0;
const UYARI_DENETIM_MS = 3_600_000;
let lastUyariDenetim = 0;
const UYARI_TESLIM_MS = 30_000;
let lastUyariTeslim = 0;
let sonOzetGunu = '';
let sonAkisGunu = '';
let sonImhaSayimi = '';
let sonAjanGunu = '';
let lastReklam = 0;
let sonHarcamaGunu = '';

log.log('outbox aktarıcısı çalışıyor');
while (!stopping) {
  const sent = await outbox.relayBatch((type, payload) => queue.publish(type, payload as object));
  if (Date.now() - lastHousekeeping > HOUSEKEEPING_MS) {
    lastHousekeeping = Date.now();
    try {
      const expired = await approvals.expireDue();
      if (expired) log.log(`${expired} onay isteğinin süresi doldu`);
      // Talep süreleri (Karar 10): dolanlar pasife düşer, 7/3/1 gün kala hatırlatma olayı
      const passive = await demands.expireDue();
      const reminded = await demands.remindDue();
      if (passive || reminded) log.log(`talepler: ${passive} süresi doldu, ${reminded} hatırlatma`);
      // Galeri denemesi (Karar 12.5): bitişe 7/3/1 gün kala ve bitince olay
      // EİDS (Karar 17): ilan süresi dolan yayındaki araçlar yeniden sorulur, yetki yoksa yayından kalkar
      const eids = await portfolio.eidsSuresi();
      if (eids) log.log(`EİDS: ${eids} aracın ilan yetkisi sona erdi`);
      await eidsOturum.temizle();
      const trials = await galleries.remindTrials();
      if (trials) log.log(`galeri denemesi: ${trials} hatırlatma`);
      // Ödemeler: bekleyen e-Arşiv faturaları yeniden denenir, süresi geçen ödenmemiş siparişler iptal sayılır
      const od = await orders.housekeeping();
      if (od.iptal) log.log(`ödemeler: ${od.iptal} sipariş süresi doldu`);
      if (od.iyzico) log.log(`ödemeler: ${od.iyzico} iyzico sonucu dönüşsüz alındı`);
      if (od.sessiz) log.warn(`ödemeler: ${od.sessiz} otomatik çekimin bildirimi gelmedi`);
      // Galeri abonelikleri (Karar 12.2, 12.7): dönem sonu yenileme ve yeniden deneme, hatırlatma, aylık hak döngüsü
      const ab = await subscriptions.renewDue();
      const abHat = await subscriptions.remindDue();
      const abDongu = await subscriptions.cycleDue();
      if (ab.yenilenen || ab.biten || ab.basarisiz || abHat || abDongu) {
        log.log(
          `abonelikler: ${ab.yenilenen} yenileme, ${ab.basarisiz} başarısız, ${ab.biten} bitti, ${abHat} hatırlatma, ${abDongu} hak döngüsü`,
        );
      }
      // Yarım kalmış yönetim girişi adımları bir gün sonra silinir.
      await db.staffLoginChallenge.deleteMany({
        where: { expiresAt: { lt: new Date(Date.now() - 86_400_000) } },
      });
    } catch (err) {
      log.error(err);
    }
  }
  if (Date.now() - lastReindex > REINDEX_MS) {
    lastReindex = Date.now();
    await search
      .reindexAll()
      .then((n) => log.log(`arama indeksi yenilendi: ${n} talep`))
      .catch((err: Error) => log.error(`arama indeksi: ${err.message}`));
    await matching
      .rebuildAll()
      .then((r) => log.log(`eşleştirme yenilendi: ${r.arac} araç, ${r.talep} talep`))
      .catch((err: Error) => log.error(`eşleştirme: ${err.message}`));
    // Satıcı göstergeleri ve rozetler her gece (Karar 55); takip edilen galerilerin günlük özeti (Karar 28)
    await trust
      .recomputeAll()
      .then((n) => log.log(`satıcı göstergeleri yenilendi: ${n} hesap`))
      .catch((err: Error) => log.error(`satıcı göstergeleri: ${err.message}`));
    await trust
      .followDigest()
      .then((n) => log.log(`takip özeti: ${n} kişi`))
      .catch((err: Error) => log.error(`takip özeti: ${err.message}`));
  }
  // Kampanyalar: zamanı gelen kampanya segmenti yeniden hesaplanıp gönderilir (Karar 51)
  if (Date.now() - lastKampanya > KAMPANYA_MS) {
    lastKampanya = Date.now();
    await kampanyalar.dispatchDue().catch((err: Error) => log.error(`kampanya: ${err.message}`));
  }
  // Zamanlanmış raporlar: haftalık, aylık, eklenen raporlar ve galerilere aranan modeller (Karar 44)
  if (Date.now() - lastZamanliRapor > KAMPANYA_MS) {
    lastZamanliRapor = Date.now();
    await zamanliRaporlar
      .dispatchDue()
      .then((n) => {
        if (n) log.log(`zamanlanmış rapor: ${n} gönderim`);
      })
      .catch((err: Error) => log.error(`zamanlanmış rapor: ${err.message}`));
  }
  // Otomatik akışların eklenen adımları (Karar 51): bekleme süresi dolan kişiler
  if (Date.now() - lastAkisAdimi > KAMPANYA_MS) {
    lastAkisAdimi = Date.now();
    await akisAdimlari
      .tick()
      .then((n) => {
        if (n) log.log(`akış adımı: ${n} kişi`);
      })
      .catch((err: Error) => log.error(`akış adımı: ${err.message}`));
  }
  // Teslim: zamanı gelen push, e-posta ve SMS (gecikmeli e-posta, ticari iletide sessiz saat)
  if (Date.now() - lastTeslim > TESLIM_MS) {
    lastTeslim = Date.now();
    await teslim.dispatchDue().catch((err: Error) => log.error(`teslim: ${err.message}`));
  }
  // Çalışan uyarıları: e-posta teslimi (30 sn) ve dönemsel denetimler (saatte bir: KVKK süresi, imha onayı, VERBİS,
  // ödeme hatası oranı, ajanın geri alınan işlemleri)
  if (Date.now() - lastUyariTeslim > UYARI_TESLIM_MS) {
    lastUyariTeslim = Date.now();
    await uyarilar.teslim().catch((err: Error) => log.error(`çalışan uyarısı teslimi: ${err.message}`));
  }
  if (Date.now() - lastUyariDenetim > UYARI_DENETIM_MS) {
    lastUyariDenetim = Date.now();
    await uyarilar
      .denetle()
      .then((r) => {
        const n = r.kvkk + r.imha + r.verbis + r.odeme + r.ajan + r.olcu;
        if (n) log.log(`çalışan uyarısı denetimi: ${n} uyarı`);
      })
      .catch((err: Error) => log.error(`çalışan uyarısı denetimi: ${err.message}`));
  }
  // E-posta itibarı: sınır aşılırsa ticari e-posta kendiliğinden durur (saatte bir)
  if (Date.now() - lastItibar > ITIBAR_MS) {
    lastItibar = Date.now();
    await itibar.denetle().catch((err: Error) => log.error(`itibar: ${err.message}`));
    // Destek: çözümden 24 saat sonra memnuniyet sorusu (Karar 54)
    await destek
      .askRatings()
      .then((n) => n && log.log(`destek memnuniyet sorusu: ${n}`))
      .catch((err: Error) => log.error(`destek memnuniyet: ${err.message}`));
    // Periyodik imha (Karar 59): günü gelmiş onaylı liste imha edilir; süresi dolan veri kopyası dosyaları silinir
    await imha
      .runDue()
      .then((r) => r && log.log(`imha ${r.no} yapıldı`))
      .catch((err: Error) => log.error(`imha: ${err.message}`));
    await imha.expireExports().catch((err: Error) => log.error(`veri kopyası süresi: ${err.message}`));
  }
  // Kayıtlı aramaların günlük özeti: İstanbul saatiyle 09.00'dan sonra günde bir (Karar 30)
  const trSaat = new Date(Date.now() + 3 * 3600_000);
  const gun = trSaat.toISOString().slice(0, 10);
  if (trSaat.getUTCHours() >= 9 && sonOzetGunu !== gun) {
    sonOzetGunu = gun;
    // Garajım (Karar 60, 64): süresi dolan ek yer, muayene/sigorta ve ek yer hatırlatmaları
    await garaj
      .gunluk()
      .then(
        (r) =>
          (r.beklemede || r.hatirlatma || r.eidsDustu) &&
          log.log(
            `garaj: ${r.beklemede} beklemeye, ${r.hatirlatma} hatırlatma, ${r.eidsDustu} EİDS yetkisi sona erdi`,
          ),
      )
      .catch((err: Error) => log.error(`garaj günlük: ${err.message}`));
    await bildirimOlaylari
      .dailyDigest()
      .then((n) => n && log.log(`kayıtlı arama özeti: ${n} kişi`))
      .catch((err: Error) => log.error(`kayıtlı arama özeti: ${err.message}`));
  }
  // Sistem sağlığı (Karar 56): servisler dakikada bir yoklanır; çalışma süresi ve kesintiler buradan
  if (Date.now() - lastSaglik > 60_000) {
    lastSaglik = Date.now();
    await saglik.yokla().catch((err: Error) => log.error(`sağlık yoklaması: ${err.message}`));
    // Servis 3 dakikadır yanıt vermiyorsa, 5xx oranı arttıysa ya da disk %85'i aştıysa sahibe kritik uyarı
    await saglik
      .sonIstekler()
      .then((istekler) => uyarilar.sistem(new Date(), istekler))
      .catch((err: Error) => log.error(`sistem uyarısı: ${err.message}`));
  }
  // Web analitiği ve arama günlüğü: Redis'teki günlük sayılar beş dakikada bir veritabanına
  if (Date.now() - lastAnalitik > 5 * 60_000) {
    lastAnalitik = Date.now();
    await analitik.aktar().catch((err: Error) => log.error(`analitik aktarımı: ${err.message}`));
  }
  // Reklam ölçümü (Karar 35): izinli olaylar dakikada bir Meta ve Google'a; harcama her gece 03.00'ten sonra
  if (Date.now() - lastReklam > KAMPANYA_MS) {
    lastReklam = Date.now();
    await reklam
      .gonder()
      .then((n) => {
        if (n) log.log(`reklam ölçümü: ${n} olay gönderildi`);
      })
      .catch((err: Error) => log.error(`reklam ölçümü: ${err.message}`));
  }
  if (trSaat.getUTCHours() >= 3 && sonHarcamaGunu !== gun) {
    sonHarcamaGunu = gun;
    await reklam
      .harcamaCek()
      .then((n) => n && log.log(`reklam harcaması: ${n} satır`))
      .catch((err: Error) => log.error(`reklam harcaması: ${err.message}`));
  }
  // Rengarenk Ajanı (Karar 41): 09.00'dan sonra günlük özet (kendisi günde bir kez yazar) ve kural önerileri
  if (trSaat.getUTCHours() >= 9 && sonAjanGunu !== gun) {
    sonAjanGunu = gun;
    await ajan
      .ozet()
      .then((a) => a && log.log('ajan günlük özeti yazıldı'))
      .catch((err: Error) => log.error(`ajan özeti: ${err.message}`));
    await ajan
      .oneriUret()
      .then((n) => n && log.log(`ajan önerisi: ${n}`))
      .catch((err: Error) => log.error(`ajan önerisi: ${err.message}`));
  }
  // Ajanın imha sayımı (Karar 59): günde bir, İstanbul saatiyle 04.00'ten sonra
  if (trSaat.getUTCHours() >= 4 && sonImhaSayimi !== gun) {
    sonImhaSayimi = gun;
    await imha.countDue().catch((err: Error) => log.error(`imha sayımı: ${err.message}`));
  }
  // Zamanlı akışlar (Karar 51): İstanbul saatiyle 09.30'dan sonra günde bir
  if (
    (trSaat.getUTCHours() > 9 || (trSaat.getUTCHours() === 9 && trSaat.getUTCMinutes() >= 30)) &&
    sonAkisGunu !== gun
  ) {
    sonAkisGunu = gun;
    await akislar
      .runDaily()
      .then((r) => log.log(`otomatik akışlar: ${JSON.stringify(r)}`))
      .catch((err: Error) => log.error(`otomatik akışlar: ${err.message}`));
  }
  if (sent === 0) await new Promise((r) => setTimeout(r, 500));
}
await app.close();
