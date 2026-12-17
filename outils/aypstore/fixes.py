"""Correctifs des apps de l'AypStore, appliqués après la copie (assemble.py)."""
import os, re, shutil
NM = '/home/claude/work/vendor/node_modules'
# bibliothèques servies par le site au lieu des CDN tiers (plus robuste, hors ligne possible)
VENDOR = {
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css': ('leaflet/dist/leaflet.css', 'leaflet/leaflet.css'),
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js': ('leaflet/dist/leaflet.js', 'leaflet/leaflet.js'),
  'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js': ('html2canvas/dist/html2canvas.min.js', 'html2canvas/html2canvas.min.js'),
  'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js': ('jszip/dist/jszip.min.js', 'jszip/jszip.min.js'),
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js': ('pdfjs-dist/build/pdf.min.js', 'pdfjs-3/pdf.min.js'),
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js': ('pdfjs-dist/build/pdf.worker.min.js', 'pdfjs-3/pdf.worker.min.js'),
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.0.379/pdf.min.mjs': ('pdfjs4/build/pdf.min.mjs', 'pdfjs-4/pdf.min.mjs'),
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.0.379/pdf.worker.min.mjs': ('pdfjs4/build/pdf.worker.min.mjs', 'pdfjs-4/pdf.worker.min.mjs'),
  'https://cdn.jsdelivr.net/npm/marked/marked.min.js': ('marked/marked.min.js', 'marked/marked.min.js'),
  'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js': ('peerjs/dist/peerjs.min.js', 'peerjs/peerjs.min.js'),
  'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js': ('qrcodejs/qrcode.min.js', 'qrcodejs/qrcode.min.js'),
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js': ('jspdf/dist/jspdf.umd.min.js', 'jspdf/jspdf.umd.min.js'),
  'https://unpkg.com/globe.gl': ('globe.gl/dist/globe.gl.min.js', 'globe.gl/globe.gl.min.js'),
  'https://unpkg.com/three-globe/example/img/earth-night.jpg': ('three-globe/example/img/earth-night.jpg', 'three-globe/earth-night.jpg'),
  'https://unpkg.com/three-globe/example/img/earth-topology.png': ('three-globe/example/img/earth-topology.png', 'three-globe/earth-topology.png'),
  'https://unpkg.com/three-globe/example/img/night-sky.png': ('three-globe/example/img/night-sky.png', 'three-globe/night-sky.png'),
  'https://cdnjs.cloudflare.com/ajax/libs/color-thief/2.3.2/color-thief.umd.js': ('colorthief/dist/color-thief.umd.js', 'colorthief/color-thief.umd.js'),
  'https://cdn.jsdelivr.net/npm/epubjs/dist/epub.min.js': ('epubjs/dist/epub.min.js', 'epubjs/epub.min.js'),
  'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js': ('pdf-lib/dist/pdf-lib.min.js', 'pdf-lib/pdf-lib.min.js'),
  'https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js': ('mammoth/mammoth.browser.min.js', 'mammoth/mammoth.browser.min.js'),
  'https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js': ('chart.js/dist/chart.umd.js', 'chartjs/chart.umd.js'),
  'https://cdnjs.cloudflare.com/ajax/libs/qrious/4.0.2/qrious.min.js': ('qrious/dist/qrious.min.js', 'qrious/qrious.min.js'),
}
OVERFLOW_X = {'aycar', 'aypermis', 'ayversa', 'cerebri', 'cs2pro', 'dbquickcon', 'x1lab'}
EXTRA_CSS = {
  'cs2pro': '.panel{min-width:0;max-width:100%}',
  'x1lab': 'header,header>div{flex-wrap:wrap;min-width:0}',
}
# (fichier, ancien, nouveau)
PATCHES = {
  'ayreader': [('js/library.js', "('requestIdleCallback' in window ? requestIdleCallback : setTimeout)(() => { getPdfJs().catch(() => {}); }, 100);",
                "('requestIdleCallback' in window ? (f => requestIdleCallback(f, { timeout: 1000 })) : (f => setTimeout(f, 100)))(() => { getPdfJs().catch(() => {}); });")],
}
LINK_FILE = re.compile(r'<link\b[^>]*\brel=["\'](?:icon|shortcut icon|apple-touch-icon|manifest|mask-icon)["\'][^>]*>', re.I)

def vendor_files(repo):
    out = f'{repo}/os/vendor'
    shutil.rmtree(out, ignore_errors=True)
    for url, (src, dst) in VENDOR.items():
        os.makedirs(os.path.dirname(f'{out}/{dst}'), exist_ok=True)
        shutil.copy(f'{NM}/{src}', f'{out}/{dst}')
    shutil.copytree(f'{NM}/leaflet/dist/images', f'{out}/leaflet/images')

def apply(aid, dst, log):
    n = 0
    for d, _, fs in os.walk(dst):
        for f in fs:
            if not f.endswith(('.html', '.js', '.mjs', '.css')): continue
            p = os.path.join(d, f)
            try: t = open(p, encoding='utf-8').read()
            except UnicodeDecodeError: continue
            o = t
            for url, (_, local) in sorted(VENDOR.items(), key=lambda x: -len(x[0])):
                t = re.sub(re.escape(url) + r'(?![\w@.-])', '/os/vendor/' + local, t)
            if f.endswith('.html'):
                def keep(m):
                    href = re.search(r'href=["\']([^"\']+)', m.group(0))
                    if not href or re.match(r'(https?:|data:|//)', href.group(1)): return m.group(0)
                    target = os.path.normpath(os.path.join(d, href.group(1).split('?')[0]))
                    return m.group(0) if os.path.exists(target) else ''
                t = LINK_FILE.sub(keep, t)
            if t != o: open(p, 'w', encoding='utf-8').write(t); n += 1
    for rel, old, new in PATCHES.get(aid, []):
        p = f'{dst}/{rel}'; t = open(p, encoding='utf-8').read()
        if old in t: open(p, 'w', encoding='utf-8').write(t.replace(old, new)); log.append(f'{aid}: correctif {rel}')
        else: log.append(f'{aid}: CORRECTIF NON APPLIQUÉ {rel}')
    css = ''
    if aid in OVERFLOW_X: css += 'html,body{overflow-x:hidden;max-width:100%}'
    css += EXTRA_CSS.get(aid, '')
    if css:
        ip = f'{dst}/index.html'; t = open(ip, encoding='utf-8').read()
        t = re.sub(r'</head>', f'<style data-aypstore="mobile">{css}</style></head>', t, count=1, flags=re.I)
        open(ip, 'w', encoding='utf-8').write(t); log.append(f'{aid}: CSS mobile')
    if aid == 'homeforg':
        ip = f'{dst}/index.html'; t = open(ip, encoding='utf-8').read()
        t2 = re.sub(r'<script src="https://cdn\.tailwindcss\.com"></script>\s*<script>\s*tailwind\.config\s*=.*?</script>', '<link rel="stylesheet" href="tailwind.css">', t, count=1, flags=re.S)
        if t2 != t:
            open(ip, 'w', encoding='utf-8').write(t2); shutil.copy('/home/claude/work/tw/tailwind.css', f'{dst}/tailwind.css'); log.append('homeforg: Tailwind compilé (plus de CDN)')
    if aid == 'nihongo':
        ip = f'{dst}/index.html'; t = open(ip, encoding='utf-8').read()
        t2 = re.sub(r'\bconst Map = \{', 'const GameMap = {', t)
        t2 = re.sub(r'(?<![\w.])Map\.(?=[a-zA-Z_])', 'GameMap.', t2)
        if t2 != t: open(ip, 'w', encoding='utf-8').write(t2); log.append('nihongo: Map renommé GameMap (ne masque plus le Map natif)')
    return n
