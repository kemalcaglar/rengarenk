import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { CategoriesWorkerModule } from '../categories/categories.module.js';
import { CategoryService } from '../categories/category.service.js';
import { DatabaseModule } from '../database/database.module.js';

/**
 * Var olan kategori ağacını sahibin 14 kategorisine ve akış görsellerine eşitler (25 Aralık 2026): eksik kategoriler
 * açılır, ağaç ve sıra düzelir, listede olmayanlar kapanır; şeması değişen kategoriler Sahip adına Onay kuyruğuna
 * düşer (yayına Sahip onaylayınca girer).
 *
 *   pnpm --filter @rengarenk/api kategori:esitle            (onayda bekleyen taslağa dokunmaz)
 *   pnpm --filter @rengarenk/api kategori:esitle --yenile   (Sahip adına bekleyen eski taslağı güncel tanımla yeniler)
 *   sunucuda: docker compose ... run --rm --no-deps api node dist/cli/kategori-esitle.js
 */
@Module({ imports: [DatabaseModule, CategoriesWorkerModule] })
class CliModule {}

const app = await NestFactory.createApplicationContext(CliModule, { logger: ['error', 'warn'] });
const r = await app
  .get(CategoryService)
  .varsayilanlaraEsitle(undefined, { yenile: process.argv.includes('--yenile') });
console.log(JSON.stringify(r, null, 2));
await app.close();
process.exit(0);
