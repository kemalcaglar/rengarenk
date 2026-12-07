import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/client.js';

export * from './generated/client.js';
export { uuidv7 } from './uuid.js';

/** Uygulamanın tek veritabanı istemcisi. Bağlantı havuzu `pg` sürücüsündedir. */
export function createPrismaClient(databaseUrl = process.env.DATABASE_URL): PrismaClient {
  if (!databaseUrl) throw new Error('DATABASE_URL tanımlı değil');
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
}
