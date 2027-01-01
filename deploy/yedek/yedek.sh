#!/usr/bin/env bash
# Veritabanı yedeği (Karar 56). Sunucuda deploy kullanıcısının cron'u çalıştırır (deploy/yedek/crontab):
#   gunluk   her gece tam yedek (repo1, 30 gün); ayın 1'inde ayrıca aylık tam yedek (repo2, 12 ay)
#   artimli  sürekli artımlı yedeğin (WAL arşivi) durumunu backup_runs'a yazar (günde bir satır, güncellenir)
#   istek    konsoldan istenen geri yükleme testini çalıştırır (Sistem sağlığı › "Geri yükleme testini şimdi başlat")
#   test     geri yükleme testi: son yedek ayrı bir kapsayıcıya geri yüklenir, açılır, sayılır; canlıya dokunmaz
# Her iş backup_runs'a kişisel veri içermeyen bir satır yazar; konsol oradan okur, aksarsa sahibe kritik uyarı gider.
# Sırlar .env.yedek'te (postgres kapsayıcısının ortamı); betik hiçbirini yazdırmaz.
set -euo pipefail
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
cd /srv/rengarenk

C=(docker compose -f compose.prod.yml --env-file .env.prod)
YER='AWS İrlanda (eu-west-1) · şifreli'
IMAJ=rengarenk-postgres:16-pgbackrest
TEST_BIRIM=rengarenk-geri-yukleme-testi

sql() { "${C[@]}" exec -T postgres psql -U rengarenk -d rengarenk -v ON_ERROR_STOP=1 -Atq -c "$1"; }
pgbr() { "${C[@]}" exec -T -u postgres postgres pgbackrest --stanza=rengarenk "$@"; }
log() { echo "$(date '+%F %T') $*"; }

# Uzun işler (tam yedek, geri yükleme testi) aynı anda çalışmaz; "istek" kilit doluysa o turu atlar
exec 9>/tmp/rengarenk-yedek.lock

gunluk() {
  local id boyut
  flock -w 3600 9
  id=$(sql "insert into backup_runs (id, kind, status, location, started_at)
            values (gen_random_uuid(), 'tam', 'calisiyor', '$YER', now()) returning id")
  log "tam yedek başladı ($id)"
  if pgbr --repo=1 --type=full backup && { [ "$(date +%d)" != 01 ] || pgbr --repo=2 --type=full backup; }; then
    boyut=$(pgbr --repo=1 --output=json info | jq '[.[0].backup[] | select(.type == "full")] | last | .info.repository.delta // 0')
    sql "update backup_runs set status = 'basarili', size_bytes = ${boyut:-0}, finished_at = now() where id = '$id'"
    log "tam yedek bitti (${boyut} bayt)"
  else
    sql "update backup_runs set status = 'hata', finished_at = now(), note = 'pgBackRest tam yedekte hata verdi' where id = '$id'"
    log "tam yedek HATA"
    return 1
  fi
}

artimli() {
  sql "
    with a as (
      select last_archived_time as t,
             (last_failed_time is not null and last_failed_time > coalesce(last_archived_time, 'epoch')) as hata
      from pg_stat_archiver
    ), bugun as (
      select id from backup_runs where kind = 'artimli' and created_at >= date_trunc('day', now())
      order by created_at desc limit 1
    ), guncel as (
      update backup_runs r
         set status = case when a.hata then 'hata' else 'basarili' end,
             finished_at = coalesce(a.t, r.finished_at),
             note = case when a.hata then 'WAL arşivi yazılamıyor' end
        from a where r.id = (select id from bugun)
      returning r.id
    )
    insert into backup_runs (id, kind, status, location, started_at, finished_at, note)
    select gen_random_uuid(), 'artimli', case when a.hata then 'hata' else 'basarili' end, '$YER', now(), a.t,
           case when a.hata then 'WAL arşivi yazılamıyor' end
    from a where not exists (select 1 from bugun)"
}

test_yap() {
  local id="${1:-}" sonuc
  flock -w 3600 9
  if [ -z "$id" ]; then
    id=$(sql "insert into backup_runs (id, kind, status, location, started_at)
              values (gen_random_uuid(), 'geri_yukleme_testi', 'calisiyor', '$YER', now()) returning id")
  else
    sql "update backup_runs set status = 'calisiyor', started_at = now() where id = '$id'"
  fi
  log "geri yükleme testi başladı ($id)"
  docker rm -f rengarenk-geri-yukleme >/dev/null 2>&1 || true
  docker volume rm -f "$TEST_BIRIM" >/dev/null 2>&1 || true
  # Ayrı kapsayıcı ve ayrı birim, uygulamanın ağında değil (canlı veritabanına ulaşamaz); arşivleme kapalı, canlının
  # yedek deposuna hiçbir şey yazılmaz
  if sonuc=$(docker run --rm --name rengarenk-geri-yukleme --env-file .env.yedek \
      -v "$TEST_BIRIM":/var/lib/postgresql/data --entrypoint bash "$IMAJ" -c '
        set -e
        D=/var/lib/postgresql/data
        chown postgres:postgres $D && chmod 700 $D
        gosu postgres pgbackrest --stanza=rengarenk --repo=1 --archive-mode=off restore >/dev/null
        gosu postgres postgres -D $D -c archive_mode=off -c listen_addresses="" >/tmp/pg.log 2>&1 &
        for i in $(seq 1 300); do
          if [ "$(gosu postgres psql -U rengarenk -d rengarenk -Atc "select pg_is_in_recovery()" 2>/dev/null)" = f ]; then break; fi
          sleep 2
        done
        q() { gosu postgres psql -U rengarenk -d rengarenk -v ON_ERROR_STOP=1 -Atc "$1"; }
        u=$(q "select count(*) from users")
        t=$(q "select count(*) from demands")
        d=$(q "select coalesce(round(extract(epoch from now() - max(created_at)) / 60)::int, -1) from audit_log")
        echo "$u üye, $t talep; son işlem kaydı $d dk önce"
      ' 2>/dev/null); then
    sql "update backup_runs set status = 'basarili', finished_at = now(), note = \$\$Geri yüklendi ve açıldı: ${sonuc}\$\$ where id = '$id'"
    log "geri yükleme testi bitti: $sonuc"
  else
    sql "update backup_runs set status = 'hata', finished_at = now(), note = 'Geri yükleme ya da açılış hata verdi' where id = '$id'"
    log "geri yükleme testi HATA"
  fi
  docker volume rm -f "$TEST_BIRIM" >/dev/null 2>&1 || true
}

istek() {
  local id
  flock -n 9 || return 0
  flock -u 9
  id=$(sql "select id from backup_runs where kind = 'geri_yukleme_testi' and status = 'istendi' order by created_at limit 1")
  [ -n "$id" ] && test_yap "$id"
  return 0
}

case "${1:-}" in
  gunluk) gunluk ;;
  artimli) artimli ;;
  istek) istek ;;
  test) test_yap ;;
  *) echo "kullanım: $0 gunluk|artimli|istek|test" >&2; exit 2 ;;
esac
