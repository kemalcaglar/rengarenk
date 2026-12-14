import type { NestFastifyApplication } from '@nestjs/platform-fastify';

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
/** Katalog dosyası kendi türüyle gelir: portföy toplu yüklemesinin CSV'si (`text/csv`, 5 MB) etkilenmez */
export const CSV_MIME = 'application/vnd.rengarenk.katalog+csv';
const MAX_XLSX = 30 * 1024 * 1024;
/** Katalog dosyası (sahibin CSV'si; otomobil dosyası 33 MB) */
const MAX_CSV = 120 * 1024 * 1024;

/**
 * Dosyaların istek gövdesi olarak gelebilmesi için: Excel (portföy toplu yükleme) ve katalog dosyası (konsoldan CSV).
 * Gövde ham bayt olarak okunur; büyük sınır yalnızca bu türler içindir, diğer istekler Fastify'ın varsayılan 1 MB
 * sınırında kalır. Uygulama başlatılmadan önce çağrılır (bootstrap ve testler).
 */
export function registerXlsxBody(app: NestFastifyApplication) {
  const fastify = app.getHttpAdapter().getInstance();
  if (!fastify.hasContentTypeParser(XLSX_MIME)) {
    fastify.addContentTypeParser(XLSX_MIME, { parseAs: 'buffer', bodyLimit: MAX_XLSX }, (_req, body, done) =>
      done(null, body),
    );
  }
  if (!fastify.hasContentTypeParser(CSV_MIME)) {
    fastify.addContentTypeParser(CSV_MIME, { parseAs: 'buffer', bodyLimit: MAX_CSV }, (_req, body, done) =>
      done(null, body),
    );
  }
}
