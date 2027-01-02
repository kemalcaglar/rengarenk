# API ve işçi aynı imajdan çalışır: `node dist/main.js` veya `node dist/worker.js`.
FROM node:22-slim AS build
RUN corepack enable
WORKDIR /repo
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm turbo run build --filter=@rengarenk/api...
RUN pnpm --filter @rengarenk/api deploy --prod --legacy /out
# Göç imajı için yalnızca db paketi: Prisma CLI, şema, göçler (geliştirme bağımlılıklarıyla, Prisma CLI orada).
RUN pnpm --filter @rengarenk/db deploy --legacy /out-db

FROM node:22-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /out ./
# Katalog fotoğrafında arka plan kaldırma modeli (BiRefNet lite, MIT lisansı; yalnızca işçi kullanır, Karar 34).
# Sürüm ve sağlama değeri sabit: değişirse imaj derlenmez. Model depoya girmez.
ADD --checksum=sha256:5600024376f572a557870a5eb0afb1e5961636bef4e1e22132025467d0f03333 --chown=node:node \
  https://huggingface.co/onnx-community/BiRefNet_lite-ONNX/resolve/de15b22ba131738a16dff04aab8bdf8dc32e3ac1/onnx/model.onnx \
  /app/modeller/birefnet-lite.onnx
USER node
EXPOSE 4000
CMD ["node", "dist/main.js"]

# Veritabanı göçleri için tek seferlik imaj: `docker compose run --rm migrate`
FROM node:22-slim AS migrate
ENV NODE_ENV=production
WORKDIR /db
COPY --from=build --chown=node:node /out-db ./
USER node
CMD ["node_modules/.bin/prisma", "migrate", "deploy"]
