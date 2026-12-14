import 'reflect-metadata';
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { CatalogImportModule } from '../catalog/catalog.module.js';
import { CatalogImportService } from '../catalog/catalog-import.service.js';
import { DatabaseModule } from '../database/database.module.js';

/**
 * Sahibin katalog dosyasını komut satırından yükler (konsoldaki "Katalog dosyası" yüklemesiyle aynı iş; sahip kararı,
 * 14 Aralık 2026; docs/KATALOG-YENI.md).
 *
 *   pnpm --filter @rengarenk/api katalog:yukle "C:\yol\Otomobil-full-excel-14122026.csv"
 *   sunucuda: docker compose ... run --rm -v /yol:/veri api node dist/cli/katalog-yukle.js /veri/dosya.csv
 */
@Module({ imports: [DatabaseModule, CatalogImportModule] })
class CliModule {}

const yol = process.argv[2];
if (!yol) {
  console.error('Kullanım: katalog:yukle <dosya.csv>');
  process.exit(1);
}
const app = await NestFactory.createApplicationContext(CliModule, { logger: ['error', 'warn'] });
const bas = Date.now();
const r = await app.get(CatalogImportService).dosyaYukle(new Uint8Array(readFileSync(yol)), {
  dosyaAdi: basename(yol),
  trigger: 'komut',
});
console.log(JSON.stringify({ ...r, hatalar: r.hatalar?.slice(0, 10) }, null, 2));
console.log(`${((Date.now() - bas) / 1000).toFixed(1)} sn`);
await app.close();
process.exit(r.durum === 'FAILED' ? 1 : 0);
