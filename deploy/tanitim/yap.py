"""Tanıtım sitesini üretir (rengarenksite.com, Güzel Hosting).

Yasal sayfalar (künye, sözleşmeler, gizlilik, teslimat ve iade) şirket bilgisi içerdiği için depoda tutulmaz: dolu yasal
metin dosyasından (gizli klasördeki yasal-metinler-dolu.md, biçimi docs/kapsam/06-yasal-metin-taslaklari.md ile aynı)
üretilir. Çıktı ve yükleme paketi depo dışına yazılır.

    python deploy/tanitim/yap.py <yasal-metinler-dolu.md> <çıktı klasörü>

Çıktı klasörünün içine site/ (yüklenecek dosyalar) ve rengarenksite-tanitim.zip yazılır.
"""

import html
import re
import shutil
import sys
import zipfile
from pathlib import Path

KOK = Path(__file__).resolve().parent / 'kaynak'

# Bölüm numarası → (dosya, sayfa başlığı, açıklama). Gizlilik politikası KVKK aydınlatma + çerez politikasıdır.
YASAL = {
    'kullanim-kosullari.html': ([1], 'Kullanım koşulları', 'Rengarenksite kullanım koşulları.'),
    'gizlilik.html': ([2, 5], 'Gizlilik politikası', 'Rengarenksite gizlilik politikası: KVKK aydınlatma metni ve çerez politikası.'),
    'on-bilgilendirme.html': ([6], 'Ön bilgilendirme formu', 'Rengarenksite ücretli hizmetleri için ön bilgilendirme formu.'),
    'mesafeli-satis-sozlesmesi.html': ([7], 'Mesafeli satış sözleşmesi', 'Rengarenksite mesafeli hizmet (satış) sözleşmesi.'),
    'galeri-sozlesmesi.html': ([8], 'Galeri hizmet sözleşmesi', 'Rengarenksite galeri hizmet sözleşmesi.'),
    'kunye.html': ([9], 'Künye', 'Rengarenksite hizmet sağlayıcı bilgileri.'),
    'teslimat-ve-iade.html': ([10], 'Teslimat ve iade şartları', 'Rengarenksite dijital hizmetlerinin teslimatı, cayma ve iade şartları.'),
}


def bolumler(md: str) -> dict[int, tuple[str, str]]:
    out = {}
    for parca in re.split(r'^## ', md.replace('\r\n', '\n'), flags=re.M)[1:]:
        bas, _, govde = parca.partition('\n')
        m = re.match(r'(\d+)\.\s+(.+)$', bas.strip())
        if m:
            out[int(m.group(1))] = (m.group(2).strip(), govde)
    return out


def satir_ici(t: str) -> str:
    t = t.replace('&#91;', '[').replace('&#93;', ']')
    t = re.sub(r'\\([\[\]_*#>-])', r'\1', t)
    t = html.escape(t, quote=False)
    t = re.sub(r'\*\*([^*]+)\*\*', r'<b>\1</b>', t)
    t = re.sub(r'\[([^\]]+)\]\(((?:https?://|mailto:)[^)\s]+)\)', r'<a href="\2">\1</a>', t)
    t = re.sub(r'([\w.+-]+@[\w-]+\.[\w.]+)', r'<a href="mailto:\1">\1</a>', t)
    return t


def md_html(govde: str) -> str:
    """Belgede kullanılan küçük Markdown: ###, paragraf, (iç içe) madde ve sıra listesi, tablo."""
    out = []
    bloklar = [b for b in re.split(r'\n{2,}', govde.strip()) if b.strip()]
    for b in bloklar:
        if re.match(r'\s*(\*\*)?(Avukat notu|İç süreç notu)', b, re.I):
            continue
        satirlar = b.split('\n')
        if b.startswith('### '):
            out.append(f'<h3>{satir_ici(b[4:].strip())}</h3>')
        elif b.lstrip().startswith('|'):
            satirlar = [s for s in satirlar if s.strip()]
            hucre = lambda s: [h.strip() for h in s.strip().strip('|').split('|')]
            bas = hucre(satirlar[0])
            govde_s = [hucre(s) for s in satirlar[2:]]
            t = '<div class="tablo"><table><thead><tr>' + ''.join(f'<th>{satir_ici(h)}</th>' for h in bas) + '</tr></thead><tbody>'
            for s in govde_s:
                t += '<tr>' + ''.join(f'<td>{satir_ici(h)}</td>' for h in s) + '</tr>'
            out.append(t + '</tbody></table></div>')
        elif re.match(r'\s*(-|\d+\.)\s', satirlar[0]):
            out.append(liste(satirlar))
        else:
            out.append(f'<p>{satir_ici(" ".join(s.strip() for s in satirlar))}</p>')
    return '\n'.join(out)


def liste(satirlar: list[str]) -> str:
    sirali = bool(re.match(r'\s*\d+\.\s', satirlar[0]))
    html_ = ['<ol>' if sirali else '<ul>']
    acik_alt = False
    for s in satirlar:
        m = re.match(r'(\s*)(-|\d+\.)\s+(.*)$', s)
        if not m:
            html_[-1] = html_[-1].removesuffix('</li>') + ' ' + satir_ici(s.strip()) + '</li>'
            continue
        girinti = len(m.group(1))
        if girinti >= 2:
            if not acik_alt:
                html_[-1] = html_[-1].removesuffix('</li>')
                html_.append('<ul>')
                acik_alt = True
            html_.append(f'<li>{satir_ici(m.group(3))}</li>')
        else:
            if acik_alt:
                html_.append('</ul></li>')
                acik_alt = False
            html_.append(f'<li>{satir_ici(m.group(3))}</li>')
    if acik_alt:
        html_.append('</ul></li>')
    html_.append('</ol>' if sirali else '</ul>')
    return '\n'.join(html_)


def sayfa(sablon: str, dosya: str, baslik: str, aciklama: str, icerik: str) -> str:
    s = sablon.replace('{{BASLIK}}', html.escape(baslik)).replace('{{ACIKLAMA}}', html.escape(aciklama))
    s = s.replace('{{DOSYA}}', '' if dosya == 'index.html' else dosya)
    s = re.sub(r' data-aktif="(\w+)"', lambda m: ' aria-current="page"' if dosya == f'{m.group(1)}.html' else '', s)
    return s.replace('{{ICERIK}}', icerik)


def main() -> None:
    dolu, cikti = Path(sys.argv[1]), Path(sys.argv[2])
    md = dolu.read_text(encoding='utf-8')
    b = bolumler(md)
    for no in (1, 2, 5, 6, 7, 8, 9, 10):
        if no not in b:
            sys.exit(f'{dolu}: {no}. bölüm yok')
    if 'Şirket unvanı' in b[9][1]:
        sys.exit('Künye doldurulmamış (köşeli parantezli yer tutucu var): dolu dosyayı ver')
    sablon = (KOK / 'sablon.html').read_text(encoding='utf-8')
    site = cikti / 'site'
    if site.exists():
        shutil.rmtree(site)
    site.mkdir(parents=True)
    for klasor in ('fonts', 'gorseller', 'odeme'):
        shutil.copytree(KOK / klasor, site / klasor)
    shutil.copy(KOK / 'stil.css', site / 'stil.css')

    # Künyedeki "Hizmet sağlayıcı" satırı Hakkımızda'ya yazılır
    m = re.search(r'\*\*Hizmet sağlayıcı:\*\*\s*([^\n]+)', b[9][1])
    satir = m.group(1) if m else 'hizmet sağlayıcı'
    isleten = satir.split('(')[0].strip() + (' şahıs işletmesi' if 'şahıs işletmesi' in satir else '')

    for f in sorted((KOK / 'sayfalar').glob('*.html')):
        t = f.read_text(encoding='utf-8')
        baslik = re.search(r'<!--BASLIK: (.*?)-->', t).group(1)
        aciklama = re.search(r'<!--ACIKLAMA: (.*?)-->', t).group(1)
        govde = re.sub(r'<!--(BASLIK|ACIKLAMA): .*?-->\n?', '', t).replace('{{ISLETEN}}', html.escape(isleten))
        (site / f.name).write_text(sayfa(sablon, f.name, baslik, aciklama, govde), encoding='utf-8')

    for dosya, (nolar, baslik, aciklama) in YASAL.items():
        parcalar = []
        for i, no in enumerate(nolar):
            ad, govde = b[no]
            if len(nolar) > 1:
                parcalar.append(f'<h2 id="{("kvkk", "cerez")[i]}">{html.escape(ad[0].upper() + ad[1:])}</h2>')
            parcalar.append(md_html(govde))
        icerik = (
            '<main class="kap">\n  <article class="kart metin" aria-labelledby="baslik">\n'
            f'    <h1 id="baslik">{html.escape(baslik)}</h1>\n'
            '    <p class="surum">Son güncelleme: 8 Aralık 2026</p>\n'
            + '\n'.join(parcalar)
            + '\n  </article>\n</main>'
        )
        (site / dosya).write_text(sayfa(sablon, dosya, f'{baslik} · Rengarenksite', aciklama, icerik), encoding='utf-8')

    paket = cikti / 'rengarenksite-tanitim.zip'
    with zipfile.ZipFile(paket, 'w', zipfile.ZIP_DEFLATED) as z:
        for p in sorted(site.rglob('*')):
            if p.is_file():
                z.write(p, p.relative_to(site).as_posix())
    print(f'{len(list(site.glob("*.html")))} sayfa: {site}\npaket: {paket}')


if __name__ == '__main__':
    main()
