# Canlı veritabanı: PostgreSQL 16 + pgBackRest (Karar 56). Yedek ayarı pgbackrest.conf'ta, sırlar (depolama
# anahtarı, şifreleme parolası) .env.yedek'ten PGBACKREST_* ortam değişkenleriyle gelir; depoya girmez.
FROM postgres:16
RUN apt-get update \
  && apt-get install -y --no-install-recommends pgbackrest ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && mkdir -p /var/log/pgbackrest /var/lib/pgbackrest /var/spool/pgbackrest \
  && chown -R postgres:postgres /var/log/pgbackrest /var/lib/pgbackrest /var/spool/pgbackrest
COPY pgbackrest.conf /etc/pgbackrest/pgbackrest.conf
