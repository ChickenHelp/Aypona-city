#!/usr/bin/env python3
"""Assemble les apps de l'ancien AypStore dans le dépôt Aypona City.
Sortie : os/apps/<id>/, netlify/functions (enveloppes), netlify/functions-src/<id>/,
netlify.toml, package.json, os/aypstore/catalogue.json, os/aypstore/icones/."""
import os, re, json, shutil, sys
sys.path.insert(0, '/home/claude/work')
from map import M
import fixes
from desc import D as DESC

W = '/home/claude/work'
PROJ = f'{W}/proj'
OLD = '/home/claude/src/aypona/aypona/AYP/Aypona OS/ios-home-netlify'
REPO = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/aypona-city'
APPS = f'{REPO}/os/apps'
FN = f'{REPO}/netlify/functions'
FNSRC = f'{REPO}/netlify/functions-src'
STORE = f'{REPO}/os/aypstore'

cls = json.load(open(f'{W}/classify.json'))
cat = json.load(open(f'{W}/catalog.json'))
status = {l.split()[1]: l.split()[0] for l in open(f'{W}/logs/_status') if l.strip()}

def norm_id(i):
    i = re.sub(r'[^a-z0-9-]', '-', i.lower()).strip('-')
    if not re.match(r'^[a-z]', i): i = 'a' + i
    return i[:32]

# ---------- studios (règles de l'ancien OS) ----------
NEURAL = {'Aperture','Big Gate','Blocked Ai','Close Source','Cyberine','Direct','O Rider','Oracle','Proton',
          'Steack Industrie','Tokan','Xavier Research','Anchor','AyLens','AyMaster Studio','AyMind','AyOffice',
          'Aysana','Aytrousse','Bizlab','Bricolab','Civic','Convogue','DailyLab','Daydeal','EcoWise','Familia',
          'GarageLab','Heartbeat Lab','Hireup','Inkubator','LensCraft','Mode','Pulse','TableLab','Vaultys','Wakad',
          'Zentry','Cortex'}
NATIVUS = {'Aymap Labs','Aytravel','Nest+','Telek+','AyShot','Vinyl Lab','Aypona Core','AyLand Bank','Diveus',
           'Celsius Now','PipeLight','Outzone','Beam','Sound Forge'}
EIGHT = {'3K','AirOct','Flipendo','Gamasda','Geam','Monoscreen','Stash','Klassik','GameVerse'}
def studio(dev):
    if dev in NEURAL: return 'Neural Pro'
    if dev in NATIVUS or dev.startswith('Nativus'): return 'Nativus'
    if dev == 'BroNet': return 'BroNet'
    if dev in EIGHT: return '8Pool'
    return 'Devea'

def etat(a):
    if a.get('alpha'): return 'alpha'
    if a.get('beta'): return 'beta'
    return a.get('state') or 'live'

# ---------- source publiée de chaque app ----------
def out_dir(k):
    c = cls[k]; d = f'{PROJ}/{k}'
    if k == 'stapona': return f'{d}/out'
    if c.get('tool') == 'vite': return f'{d}/dist' if status.get(k) == 'OK' else None
    pub = c.get('pub') or '.'
    return os.path.normpath(f'{d}/{pub}')

SKIP_TOP = {'netlify','node_modules','package.json','package-lock.json','netlify.toml','.git','.gitignore',
            '.netlify','src','README.md','readme.md','.env','.env.example','tsconfig.json','vite.config.js',
            'vite.config.ts','tailwind.config.js','postcss.config.js','postcss.config.cjs','eslint.config.js'}

TEXT = ('.html','.htm','.js','.mjs','.css','.json','.webmanifest','.svg','.txt')

def fix_abs(text, root, fpath):
    # chemins absolus vers des fichiers de l'app ("/sounds/x.mp3") -> relatifs à la page ou au fichier CSS
    def sub(m):
        q, path = m.group(1), m.group(2)
        clean = path.split('?')[0].split('#')[0]
        if not clean or clean.startswith(('os/', 'api/', '.netlify')) or not os.path.isfile(os.path.join(root, clean)): return m.group(0)
        if fpath.endswith('.css'):
            rel = os.path.relpath(os.path.join(root, clean), os.path.dirname(fpath))
            return q + rel + path[len(clean):]
        return q + './' + path
    return re.sub(r'([\'"`(])/(?!/)([A-Za-z0-9_][A-Za-z0-9_\-./%]*(?:\?[^\'"`)\s]*)?)', sub, text)

def rewrite(text, aid, has_fn, is_html):
    if has_fn:
        text = text.replace('/.netlify/functions/', f'/.netlify/functions/{aid}-')
        text = re.sub(r'([\'"`])/api/', lambda m: f'{m.group(1)}/os/apps/{aid}/api/', text)
    text = re.sub(r'serviceWorker\.register\(\s*([\'"`])/', r'serviceWorker.register(\1', text)
    if is_html:
        text = re.sub(r'\b(src|href|action|poster)=(["\'])/(?!/|os/)', r'\1=\2./', text)
        text = re.sub(r'(<meta[^>]+http-equiv=["\']Content-Security-Policy["\'][^>]*>)', '', text, flags=re.I)
    return text

def copy_app(k, aid, has_fn):
    src = out_dir(k)
    if not src or not os.path.isdir(src) or not os.path.exists(f'{src}/index.html'): return False
    dst = f'{APPS}/{aid}'
    shutil.rmtree(dst, ignore_errors=True)
    top_static = src == os.path.normpath(f'{PROJ}/{k}')
    def ign(d, names):
        if os.path.normpath(d) == os.path.normpath(src) and top_static:
            return [n for n in names if n in SKIP_TOP or n.endswith('.zip') or n.endswith('.md')]
        return [n for n in names if n in ('node_modules', '.git', '.DS_Store') or n.endswith('.map')]
    shutil.copytree(src, dst, ignore=ign)
    for d, _, fs in os.walk(dst):
        for f in fs:
            p = os.path.join(d, f)
            if f.endswith(TEXT) and os.path.getsize(p) < 8_000_000:
                try: t = open(p, encoding='utf-8').read()
                except UnicodeDecodeError: continue
                n = rewrite(t, aid, has_fn, f.endswith(('.html', '.htm')))
                if k != 'stapona' and f.endswith(('.html', '.htm', '.js', '.mjs', '.css')): n = fix_abs(n, dst, p)
                if f in ('manifest.json', 'manifest.webmanifest', 'site.webmanifest'):
                    n = re.sub(r'"(start_url|scope)"\s*:\s*"/[^"]*"', r'"\1": "./"', n)
                if n != t: open(p, 'w', encoding='utf-8').write(n)
    if aid in ROUTER_SHIM:
        ip = f'{dst}/index.html'; t = open(ip, encoding='utf-8').read()
        shim = ('<script>/* AypStore : routeur compilé pour la racine du site */(function(){var d=location.pathname.replace(/[^\\/]*$/,"");'
                'document.write(\'<base href="\'+d+\'">\');history.replaceState(history.state,"","/"+location.search+location.hash);})();</script>')
        t = t.replace('<head>', '<head>' + shim, 1); open(ip, 'w', encoding='utf-8').write(t)
    return True

ROUTER_SHIM = {'pokereno'}
FIXLOG = []
NODE_BUILTINS = {'fs','path','crypto','http','https','url','util','stream','zlib','os','buffer','events','querystring','child_process','net','tls','dns','assert'}

# ---------- fonctions serveur ----------
redirects, deps, fn_count = [], {}, 0
def handle_functions(k, aid):
    global fn_count
    d = f'{PROJ}/{k}'; fdir = f'{d}/netlify/functions'
    if not os.path.isdir(fdir): return False
    base = f'{FNSRC}/{aid}'
    shutil.rmtree(base, ignore_errors=True)
    dst = f'{base}/netlify/functions'
    shutil.copytree(fdir, dst, ignore=shutil.ignore_patterns('node_modules'))
    # dossiers de l'app importés par les fonctions ("../../lib/store.js")
    for root_, _, fs_ in os.walk(dst):
        for f_ in fs_:
            if not f_.endswith(('.js','.mjs','.cjs','.ts','.mts')): continue
            for imp in re.findall(r"""(?:from|require\()\s*['"]((?:\.\./)+[^'"]+)['"]""", open(os.path.join(root_, f_), errors='ignore').read()):
                target = os.path.normpath(os.path.join(root_, imp))
                if target.startswith(dst): continue
                relapp = os.path.relpath(target, base)
                top = relapp.split(os.sep)[0]
                if top in ('..', 'netlify', 'node_modules') or not os.path.isdir(f'{d}/{top}'): continue
                if not os.path.exists(f'{base}/{top}'):
                    shutil.copytree(f'{d}/{top}', f'{base}/{top}', ignore=shutil.ignore_patterns('node_modules'))
    # modules npm importés par les fonctions
    allv = {}
    for pj in (f'{d}/package.json', f'{fdir}/package.json'):
        if os.path.exists(pj):
            try: pp = json.load(open(pj)); allv.update({**pp.get('devDependencies', {}), **pp.get('dependencies', {})})
            except Exception: pass
    for root_, _, fs_ in os.walk(base):
        for f_ in fs_:
            if not f_.endswith(('.js','.mjs','.cjs','.ts','.mts')): continue
            for mod in re.findall(r"""(?:from|require\(|import\()\s*['"]([^'"./][^'"]*)['"]""", open(os.path.join(root_, f_), errors='ignore').read()):
                if mod.startswith('node:'): continue
                name = '/'.join(mod.split('/')[:2]) if mod.startswith('@') else mod.split('/')[0]
                import sys as _s
                if name in _s.stdlib_module_names or name in NODE_BUILTINS or not re.match(r'^(@[a-z0-9-~][a-z0-9-._~]*/)?[a-z0-9-~][a-z0-9-._~]*$', name): continue
                deps.setdefault(name, allv.get(name, '*'))
    for pj in (f'{d}/package.json', f'{fdir}/package.json'):
        if os.path.exists(pj):
            try: p = json.load(open(pj))
            except Exception: continue
            for dep, v in {**p.get('dependencies', {})}.items():
                if dep.startswith('@types/'): continue
                deps.setdefault(dep, v)
            if pj == f'{d}/package.json' and p.get('type') == 'module':
                json.dump({'type': 'module'}, open(f'{base}/package.json', 'w'))
    # magasins Netlify Blobs propres à chaque app
    for root, _, fs in os.walk(base):
        for f in fs:
            if not f.endswith(('.js', '.mjs', '.cjs', '.ts', '.mts')): continue
            p = os.path.join(root, f); t = open(p, errors='ignore').read()
            n = re.sub(r'getStore\(\s*([\'"])', lambda m: f'getStore({m.group(1)}{aid}-', t)
            n = re.sub(r'(getStore\(\s*\{[^}]*?name\s*:\s*)([\'"])', lambda m: f'{m.group(1)}{m.group(2)}{aid}-', n)
            if n != t: open(p, 'w').write(n)
    # enveloppes
    names = []
    for f in sorted(os.listdir(dst)):
        p = f'{dst}/{f}'
        if f.startswith(('_', '.')) or f == 'package.json': continue
        if os.path.isdir(p):
            entry = next((f'{f}/{c}' for c in (f'{f}.js', f'{f}.mjs', f'{f}.ts', 'index.js', 'index.mjs', 'index.ts') if os.path.exists(f'{p}/{c}')), None)
            name = f
        else:
            m = re.match(r'^(.+)\.(js|mjs|cjs|ts|mts)$', f)
            if not m: continue
            entry, name = f, m.group(1)
        if not entry: continue
        t = open(f'{dst}/{entry}', errors='ignore').read()
        rel = f'../functions-src/{aid}/netlify/functions/{entry}'
        wname = f'{aid}-{name}'
        if re.search(r'export\s+default', t):
            code = f"export {{ default }} from '{rel}';\n"; ext = 'mjs'
        elif re.search(r'export\s+(const|async\s+function|function)\s+handler', t):
            code = f"export {{ handler }} from '{rel}';\n"; ext = 'mjs'
        elif re.search(r'exports\.handler|module\.exports', t):
            code = f"module.exports = require('{rel}');\n"; ext = 'js'
        else: continue
        open(f'{FN}/{wname}.{ext}', 'w').write('// Enveloppe AypStore : fonction de ' + aid + '\n' + code)
        names.append(name); fn_count += 1
        # anciens chemins v2 (config.path) -> redirections
        for pth in re.findall(r"path\s*:\s*['\"](/[^'\"]+)['\"]", t):
            pth = pth.replace('/.netlify/functions/', '/api/')
            if pth.startswith('/api/'):
                redirects.append((f'/os/apps/{aid}{pth}', f'/.netlify/functions/{wname}'))
            else:
                redirects.append((f'/os/apps/{aid}{pth}', f'/.netlify/functions/{wname}'))
    # redirections de l'ancien netlify.toml de l'app
    toml = f'{d}/netlify.toml'
    if os.path.exists(toml):
        tt = open(toml).read()
        for blk in re.findall(r'\[\[redirects\]\](.*?)(?=\[\[|\[[a-z]|\Z)', tt, flags=re.S):
            fr = re.search(r'from\s*=\s*"([^"]+)"', blk); to = re.search(r'to\s*=\s*"([^"]+)"', blk)
            if not fr or not to: continue
            fr, to = fr.group(1), to.group(1)
            if to.startswith('/.netlify/functions/'):
                redirects.append((f'/os/apps/{aid}{fr}', to.replace('/.netlify/functions/', f'/.netlify/functions/{aid}-')))
    for n in names:
        redirects.append((f'/os/apps/{aid}/api/{n}', f'/.netlify/functions/{aid}-{n}'))
    redirects.append((f'/os/apps/{aid}/api/*', f'/.netlify/functions/{aid}-:splat'))
    return bool(names)

# ---------- icônes ----------
def icon_assets():
    os.makedirs(f'{STORE}/icones', exist_ok=True)
    os.system(f'cd "{OLD}" && node -e \'global.window={{}};eval(require("fs").readFileSync("catalog.js","utf8"));'
              f'const o={{}};window.APPS_CATALOG.forEach(a=>o[a.id]=a.iconHTML||"");require("fs").writeFileSync("{W}/icons.json",JSON.stringify(o));\'')
    icons = json.load(open(f'{W}/icons.json'))
    out = {}
    for k, html in icons.items():
        aid = norm_id(k)
        m = re.search(r'<img[^>]+src="([^"]+)"', html)
        if m and os.path.exists(f'{OLD}/{m.group(1)}'):
            fn = os.path.basename(m.group(1))
            shutil.copy(f'{OLD}/{m.group(1)}', f'{STORE}/icones/{fn}')
            out[aid] = {'image': f'aypstore/icones/{fn}'}
        elif html:
            h = re.sub(r'<script.*?</script>', '', html, flags=re.S | re.I)
            h = re.sub(r'\son[a-z]+\s*=\s*"[^"]*"', '', h)
            h = re.sub(r'^<div class="icon[^"]*"', '<div class="ic"', h)
            out[aid] = {'html': h}
    return out

def color_of(html):
    m = re.search(r'#([0-9a-fA-F]{6})', html or '')
    return '#' + m.group(1) if m else '#636366'

def main():
    for d in (APPS, FNSRC, FN, STORE): shutil.rmtree(d, ignore_errors=True); os.makedirs(d, exist_ok=True)
    icons = icon_assets()
    fixes.vendor_files(REPO)
    raw_icons = json.load(open(f'{W}/icons.json'))
    alias = {'aychat': 'aymessage'}
    built = {}
    for k in M:
        aid = norm_id(k)
        has_fn = os.path.isdir(f'{PROJ}/{k}/netlify/functions')
        if copy_app(k, aid, has_fn):
            fixes.apply(aid, f'{APPS}/{aid}', FIXLOG)
            fn = handle_functions(k, aid) if has_fn else False
            built[k] = {'id': aid, 'fonctions': fn}
    entries = []
    for a in cat:
        k = a['id']; aid = norm_id(k); href = a.get('href') or ''
        src = alias.get(k, k)
        e = {
            'id': aid, 'nom': (a['label'] or aid)[:24].replace('<', '').replace('>', ''),
            'studio': studio(a.get('developer', '')), 'equipe': a.get('developer', ''),
            'version': (a.get('version') if re.match(r'^\d+\.\d+\.\d+$', str(a.get('version') or '')) else '1.0.0'),
            'etat': etat(a), 'type': a.get('type', 'app'), 'categorie': a.get('category', ''),
            'icone': {'couleur': color_of(raw_icons.get(k)), 'glyphe': (a['label'] or '?')[0].upper()},
            'permissions': ['notifications', 'fichiers'],
            'description': re.sub(r'[<>]', '', a.get('tagline') or a.get('subtitle') or a.get('category') or '')[:140],
            'tags': a.get('tags', []),
        }
        if (not e['description'] or e['description'] == e['categorie']) and k in DESC:
            e['description'] = DESC[k][:140]
        if src in built:
            e.update(domicile='public', entree=f'apps/{built[src]["id"]}/index.html', disponible=True,
                     fonctions=built[src]['fonctions'])
        elif href.startswith('http') and '.netlify.app' not in href:
            e.update(domicile='service', entree=href.replace('http://', 'https://', 1), disponible=True, externe=True)
        else:
            e.update(domicile='public', entree='', disponible=False,
                     raison=('Module de l’ancien système (hub ou app intégrée) : archivé.' if href.startswith('#')
                             else 'Code introuvable dans l’archive.' if href else 'Jamais sorti : pas de code.'))
        entries.append(e)
    meta = {'format': 'aypstore-1', 'source': 'catalogue de l’ancien Aypona OS (347 apps)', 'genere': '2026-12-17',
            'apps': entries}
    json.dump(meta, open(f'{STORE}/catalogue.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    json.dump(icons, open(f'{STORE}/icones.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    # netlify.toml
    lines = ['# Aypona City + Aypona OS + apps de l’AypStore (généré par la relance du 17 déc. 2026)',
             '[build]', '  publish = "."', '  functions = "netlify/functions"', '',
             '[functions]', '  node_bundler = "esbuild"', '']
    seen = set()
    for fr, to in redirects:
        if fr in seen: continue
        seen.add(fr)
        lines += ['[[redirects]]', f'  from = "{fr}"', f'  to = "{to}"', '  status = 200', '']
    if os.path.isdir(f'{APPS}/stapona'): pass
    lines += ['[[headers]]', '  for = "/os/sw.js"', '  [headers.values]', '    Cache-Control = "no-cache"', '',
              '[[headers]]', '  for = "/os/manifest.webmanifest"', '  [headers.values]', '    Content-Type = "application/manifest+json"', '']
    lines += ['[[headers]]', '  for = "/os/apps/*"', '  [headers.values]',
              '    X-Content-Type-Options = "nosniff"', '    Referrer-Policy = "strict-origin-when-cross-origin"', '']
    open(f'{REPO}/netlify.toml', 'w').write('\n'.join(lines))
    for k_, v_ in {'stripe': '^23.3.0', 'resend': '^6.48.0'}.items():
        if deps.get(k_) == '*': deps[k_] = v_
    pkg = {'name': 'aypona-city', 'private': True, 'description': 'Aypona City, Aypona OS et les apps de l’AypStore',
           'dependencies': dict(sorted(deps.items()))}
    json.dump(pkg, open(f'{REPO}/package.json', 'w'), indent=2, ensure_ascii=False)
    n_ok = sum(1 for e in entries if e['disponible'])
    print(f'apps assemblées : {len(built)} / {len(M)} ; fiches : {len(entries)} ; disponibles : {n_ok} ; fonctions : {fn_count} ; redirections : {len(seen)}')
    print('non assemblées :', sorted(set(M) - set(built)))
    print('dépendances :', len(deps))
    print('\n'.join(FIXLOG))

main()
