#!/usr/bin/env bash
# Canlı sırların şifreli kopyasını yeniler (SOPS + age; CLAUDE.md kural 6). Sahibin bilgisayarında, depo kökünden
# Git Bash ile: bash deploy/sirlar/guncelle.sh
# Sunucudaki dosyalar geçici klasöre iner, şifrelenip deploy/sirlar/ altına yazılır, düz kopya hemen silinir;
# sonra şifreli kopya açılıp sunucudakiyle (biçimden bağımsız) karşılaştırılır. Değerler ekrana basılmaz.
# .env.prod, .env.iade, .env.yedek ya da seaweedfs.s3.json sunucuda her değiştiğinde çalıştır ve commit et.
set -euo pipefail
ARAC="${SOPS_ARAC:-/c/Users/kemal/Desktop/Rengarenk Proje Harici/araclar}"
GIZLI="${SOPS_GIZLI:-/c/Users/kemal/Desktop/Rengarenk Proje Harici/gizli}"
SUNUCU="${SUNUCU:-deploy@63.184.9.173}"
ANAHTAR="${SSH_ANAHTAR:-$HOME/.ssh/rengarenk_lightsail}"
export SOPS_AGE_KEY_FILE="$GIZLI/sops-age-anahtari.txt"
SOPS="$ARAC/sops.exe"
[ -x "$SOPS" ] || SOPS=sops

T=$(mktemp -d)
trap 'rm -rf "$T"' EXIT
ozet() { python -I -c '
import sys, json, hashlib
veri = sys.stdin.read().replace("\r", "")
if sys.argv[1] == "json":
    veri = json.dumps(json.loads(veri), sort_keys=True)
else:
    veri = "\n".join(sorted(l for l in veri.split("\n") if l.strip() and not l.lstrip().startswith("#")))
print(hashlib.sha256(veri.encode()).hexdigest()[:12])' "$1"; }

for satir in .env.prod:env.prod.sops.env:dotenv .env.iade:env.iade.sops.env:dotenv \
  .env.yedek:env.yedek.sops.env:dotenv seaweedfs.s3.json:seaweedfs.s3.sops.json:json; do
  IFS=: read -r kaynak hedef tur <<<"$satir"
  scp -i "$ANAHTAR" -q "$SUNUCU:/srv/rengarenk/$kaynak" "$T/$hedef"
  uzak=$(ozet "$tur" <"$T/$hedef")
  "$SOPS" encrypt --input-type "$tur" --output-type "$tur" --filename-override "deploy/sirlar/$hedef" \
    "$T/$hedef" >"$T/$hedef.sifreli"
  rm -f "$T/$hedef"
  yerel=$("$SOPS" decrypt --input-type "$tur" --output-type "$tur" "$T/$hedef.sifreli" | ozet "$tur")
  if [ "$yerel" = "$uzak" ]; then
    mv "$T/$hedef.sifreli" "deploy/sirlar/$hedef"
    echo "$hedef: güncel"
  else
    echo "$hedef: şifreli kopya sunucudakiyle uyuşmadı, yazılmadı" >&2
    exit 1
  fi
done
