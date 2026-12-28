"""Faz as peças pintadas dos golpes especiais (MonCards2/art/golpes/*.webp): relevo -> luz -> cores -> contorno.
Uso: python scripts/golpes-pecas.py   (precisa de pillow, numpy e scipy)"""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.spatial import cKDTree
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'MonCards2', 'art', 'golpes')
SS = 3
rgb = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)
RAMPS = {
    'terra': ['#2e1a10', '#6b4226', '#a8733f', '#dba868', '#ffe6b0'], 'pedra': ['#262b38', '#525c70', '#8b97a8', '#c3ccd6', '#ffffff'],
    'bloco': ['#33261f', '#70594a', '#a99078', '#dcc7a2', '#fff3d2'], 'gelo': ['#1c5fa5', '#3aa0dc', '#83d8f8', '#cdf5ff', '#ffffff'],
    'lava': ['#140a10', '#35191d', '#5e3231', '#8f5a4c', '#d49a78'], 'metal': ['#1f2a40', '#4d6280', '#93a9c2', '#dce8f4', '#ffffff'],
    'verde': ['#0f3b26', '#1f6e34', '#4aa53d', '#9bd84f', '#edffa8'], 'casca': ['#27130c', '#56301b', '#8d5a30', '#c48d4c', '#f6d08a'],
    'rosa': ['#8b2468', '#d2478f', '#ff83b8', '#ffbfdc', '#ffffff'], 'ouro': ['#6b3506', '#b86d0c', '#f0aa22', '#ffdc62', '#fffbdc'],
    'pena': ['#b9791c', '#efc056', '#fff0bd', '#fffdf2', '#ffffff'], 'nevoa': ['#4c74b8', '#86aee0', '#bfdaf6', '#e9f5ff', '#ffffff'], 'poeira': ['#7d5a3a', '#b48a5c', '#dbb988', '#f3deb6', '#fffaea'],
    'agua': ['#0d3f8f', '#1b78d0', '#3cb2f2', '#9be4ff', '#ffffff'],
}
FOGO = [(0, '#7d0f0a'), (.13, '#d8300f'), (.32, '#ff7a14'), (.56, '#ffc533'), (.8, '#fff3a6'), (1, '#ffffff')]

def noise(h, w, cell, seed, octaves=4, wrap=False):
    r = np.random.default_rng(seed); out = np.zeros((h, w)); total = 0
    for o in range(octaves):
        c = max(2, cell / 2 ** o); cw = cell if np.isscalar(cell) else cell[1]
        gh, gw = int(h / c) + 3, max(2, round(w / c)); g = r.random((gh, gw)) if wrap else r.random((gh, gw + 3))
        y = np.arange(h) / c + 1; x = np.arange(w) / (w / gw if wrap else c)
        Y, X = np.meshgrid(y, x, indexing='ij'); out += nd.map_coordinates(g, [Y, X], order=2, mode='grid-wrap') / 2 ** o; total += 1 / 2 ** o
    return out / total
def grid(w, h):  # x de -1 a 1; y para cima, na mesma escala
    W, H = w * SS, h * SS; x = (np.arange(W) + .5) / W * 2 - 1; y = (H / W) - (np.arange(H) + .5) / W * 2
    return np.meshgrid(x, y)
def ramp(colors, t):
    t = np.clip(t, 0, 1); stops = colors if isinstance(colors[0], tuple) else [(i / (len(colors) - 1), c) for i, c in enumerate(colors)]
    ks = [k for k, _ in stops]; cs = np.array([rgb(c) for _, c in stops]); return np.stack([np.interp(t, ks, cs[:, i]) for i in range(3)], -1)
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def finish(col, alpha, name, line='#1a1018', width=3.2, quality=88):
    a = alpha
    if width:
        solid = a > .2; dist = nd.distance_transform_edt(~solid); o = np.clip(width * SS - dist + .5, 0, 1) * ~solid; near = solid & (nd.distance_transform_edt(solid) <= 1.5 * SS)
        col = np.where(solid[..., None], col, rgb(line)); a = np.where(solid, np.where(near, 1, a), o)
    p = np.dstack([col * a[..., None], a * 255]); H, W = a.shape; p = p.reshape(H // SS, SS, W // SS, SS, 4).mean((1, 3))
    al = p[..., 3:] / 255; p[..., :3] = p[..., :3] / np.maximum(al, 1e-4)
    im = Image.fromarray(p.clip(0, 255).astype('uint8'), 'RGBA'); im.save(f'{OUT}/{name}.webp', quality=quality, method=6); return im
L = np.array([-.5, .66, .56]); L /= np.linalg.norm(L)
def light(h, mask, colors, tex=0, spec=.5, shine=28, bounce=.18, band=.45, gain=1., bias=0., edge=.35):
    gy, gx = np.gradient(h); s = h.shape[1] / 2; n = np.dstack([-gx * s, gy * s, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    d = n @ L; t = .5 + .5 * d; t = np.clip((t - .32) / .68, 0, 1) * gain + bias + tex
    # degraus macios, como pincel
    q = np.floor(t * 5) / 5 + smooth(.3, .7, t * 5 % 1) / 5; t = t * (1 - band) + q * band
    dist = nd.distance_transform_edt(mask) / s; t = t - edge * .5 * (1 - smooth(0, .12, dist)) * (d < .55)
    curve = nd.gaussian_filter(h, 1.2 * SS) - nd.gaussian_filter(h, 3.2 * SS); t = t + np.clip(curve * 9, -.16, .22)  # quinas claras, vãos escuros
    col = ramp(colors, t); half = L + np.array([0, 0, 1]); half /= np.linalg.norm(half)
    col = col + 255 * spec * (np.clip(n @ half, 0, 1) ** shine)[..., None]
    back = np.clip(n @ np.array([.75, -.5, .2]), 0, 1); col = col + (rgb('#7fb4ff') - col) * (bounce * back)[..., None]
    return col, n, t
def hull(X, Y, planes, k):
    z = np.stack([(d - n[0] * X - n[1] * Y) / max(n[2], .06) for n, d in planes]); m = z.min(0); return m - np.log(np.exp(-(z - m) * k).sum(0)) / k
def unit(*v): v = np.array(v, float); return v / np.linalg.norm(v)

def rock(name, colors, seed, w=150, h=150, flat=1.):
    X, Y = grid(w, h); r = np.random.default_rng(seed); planes = [(unit(.05, .15, 1), .5)]
    for i in range(9): a = i / 9 * 6.283 + r.uniform(-.25, .25); planes.append((unit(np.cos(a), np.sin(a) / flat, .1), r.uniform(.72, .86)))
    for i in range(6): a = i / 6 * 6.283 + r.uniform(-.4, .4); planes.append((unit(np.cos(a), np.sin(a) / flat, r.uniform(.55, 1.1)), r.uniform(.6, .72)))
    z = hull(X, Y, planes, 34); m = z > 0; n = noise(*X.shape, 26 * SS, seed) - .5
    c, _, _ = light(np.where(m, z, 0) + n * .05, m, colors, tex=n * .34, spec=.12, shine=14); finish(c, m.astype(float), name)
def spike(name, colors, seed, w=130, h=290, ice=False, lean=0.):
    X, Y = grid(w, h); top = h / w; Y = Y + top; r = np.random.default_rng(seed); X = X - lean * Y * .25; R, H = .78, top * 2 - .16; planes = []
    if ice:
        for i in range(6): a = i / 6 * 6.283 + .35 + r.uniform(-.1, .1); planes += [(unit(np.cos(a), -.05, np.sin(a)), R * .62), (unit(np.cos(a), .4, np.sin(a)), (H * .4 + r.uniform(-.12, .03)) / np.hypot(1, .4))]
    else:
        for i in range(7): a = i / 7 * 6.283 + r.uniform(-.25, .25); b = R / H * r.uniform(.9, 1.1); planes += [(unit(np.cos(a), b, np.sin(a)), H * b / np.hypot(1, b) * r.uniform(.94, 1)), (unit(np.cos(a), -.05, np.sin(a)), R * r.uniform(.72, .85))]
    planes = [(n, d) for n, d in planes if n[2] > -.05]; planes = [(unit(n[0], n[1], max(n[2], .05)), d) for n, d in planes]
    z = hull(X, Y, planes, 60 if ice else 26); m = (z > 0) & (Y > .04); n = noise(*X.shape, 24 * SS, seed) - .5
    if ice:
        c, nn, t = light(np.where(m, z, 0), m, colors, tex=n * .12, spec=.55, shine=20, band=.2, edge=.1)
        veins = np.abs(noise(*X.shape, 34 * SS, seed + 5, 2) - .5) < .012; c = c + 70 * veins[..., None]; c = c + (rgb('#eaffff') - c) * (smooth(H * .55, H, Y) * .45)[..., None]; c = c + (rgb('#1a62b5') - c) * ((1 - smooth(0, H * .35, Y)) * .35)[..., None]
        finish(c, m * .96, name, '#123a72')
    else:
        layer = np.sin((Y * 7 + n * 5 + X * 1.5)) * .02; c, _, _ = light(np.where(m, z, 0) + n * .06 + layer, m, colors, tex=n * .34 - .1, spec=.08, shine=12); finish(c, m.astype(float), name)
def block(name, seed, w=170, h=128):
    X, Y = grid(w, h); r = np.random.default_rng(seed); top = h / w
    j = lambda: r.uniform(-.02, .02); planes = [(unit(j(), j(), 1), .42), (unit(0, 1, .62), .545), (unit(1, 0, .12), .93), (unit(-1, 0, .12), .93), (unit(0, -1, .12), .68), (unit(.7, .7, .25), 1.1), (unit(-.7, .7, .25), 1.1), (unit(.7, -.7, .2), 1.11), (unit(-.7, -.7, .2), 1.11)]
    z = hull(X, Y, planes, 46); m = z > 0; n = noise(*X.shape, 30 * SS, seed) - .5; pits = np.clip(noise(*X.shape, 12 * SS, seed + 3, 2) - .68, 0, 1); crack = np.exp(-((np.abs(noise(*X.shape, 60 * SS, seed + 7, 4) - .5)) / .008) ** 2) * (noise(*X.shape, 70 * SS, seed + 8, 1) > .55)
    c, _, _ = light(np.where(m, z, 0) + n * .05 - pits * .17 - crack * .03, m, RAMPS['bloco'], tex=n * .34 - crack * .22 - .13, spec=.04, shine=12); finish(c, m.astype(float), name)
def lava(name, seed, w=170, h=150):
    X, Y = grid(w, h); r = np.random.default_rng(seed); planes = [(unit(0, .1, 1), .34)]
    for i in range(8): a = i / 8 * 6.283 + r.uniform(-.2, .2); planes += [(unit(np.cos(a), np.sin(a) * 1.35, .1), r.uniform(.8, .9)), (unit(np.cos(a), np.sin(a) * 1.35, .7), r.uniform(.68, .74))]
    z = hull(X, Y, planes, 30); m = z > 0; n = noise(*X.shape, 24 * SS, seed) - .5
    pts = np.array([[(i - 1.5) * .56 + (j % 2) * .28, (j - 1.5) * .5] for i in range(4) for j in range(4)]) + r.uniform(-.13, .13, (16, 2)); q = np.dstack([X + n * .22, Y + n * .22]).reshape(-1, 2); d, _ = cKDTree(pts).query(q, 2); e = (d[:, 1] - d[:, 0]).reshape(X.shape)
    c, _, _ = light(np.where(m, z, 0) + n * .06 - .05 * np.exp(-(e / .05) ** 2), m, RAMPS['lava'], tex=n * .3, spec=.12, shine=12)
    hot = np.exp(-(e / .055) ** 2) * m; wide = np.exp(-(e / .16) ** 2) * m; c = c + (rgb('#ff4a0c') - c) * (wide * .55)[..., None]; c = c * (1 - hot[..., None]) + ramp(FOGO, .25 + hot * .55) * hot[..., None]; finish(c, m.astype(float), name)
def flames(name, seed, frames=10, w=120, h=190):
    X, Y = grid(w, h); H = X.shape[0]; v = (Y + h / w) / (2 * h / w); big = noise(H * 2, X.shape[1], 46 * SS, seed, 3); big = big - .5
    fine = noise(H * 2, X.shape[1], 24 * SS, seed + 1, 3) - .5; strip = []
    # repete sem emenda: mistura o fim com o começo
    ease = smooth(0, 1, np.linspace(0, 1, H))[:, None]; tile = lambda n: n[:H] * ease + n[H:] * (1 - ease)
    big, fine = tile(big), tile(fine)
    for f in range(frames):
        s = int(H * f / frames); a, b = np.roll(big, -s, 0), np.roll(fine, -2 * s, 0)
        x = X + a * 1.5 * v ** .8 + .1 * np.sin(6.283 * (f / frames) + v * 5) * v; half = .8 * (1 - v) ** .72 * (v + .06) ** .28 * 1.22 * np.sqrt(smooth(-.06, .2, v)); F = 1 - np.abs(x) / np.maximum(half, 1e-3) + b * 1.1 * v ** .6 - .06 - .75 * smooth(.66, 1, v); F = np.where(v > .97, -1, F) - (1 - smooth(0, .035, v))
        heat = F * (1.12 - .62 * v); q = np.floor(heat * 7) / 7 + smooth(.55, .95, heat * 7 % 1) / 7; c = ramp(FOGO, heat * .4 + q * .6); a = smooth(0, .07, F); strip.append(np.array(finish(c, a, '_', '#5a0a08', 1.4)))
    os.remove(f'{OUT}/_.webp'); Image.fromarray(np.concatenate(strip, 1)).save(f'{OUT}/{name}.webp', quality=84, method=6)
def slash(name='corte', w=420, h=170):
    X, Y = grid(w, h); n = noise(*X.shape, 40 * SS, 5) - .5; fine = noise(*X.shape, 16 * SS, 6, 3) - .5; arc = Y + .1 - .3 * (1 - X ** 2); t = np.clip(1 - np.abs(X) / .97, 0, 1) ** .6
    up = arc / np.maximum(.17 * t, 1e-3); down = -arc / np.maximum(.09 * t, 1e-3); F = np.where(arc > 0, 1 - up + (n * 1.6 + fine * 1.4) * np.clip(up, 0, 1), 1 - down); c = ramp(FOGO, F * 1.15); finish(c, smooth(0, .1, F) * (t > 0), name, '#5a0a08', 1.6)
def puff(name, colors, seed, w=220, h=170):
    X, Y = grid(w, h); r = np.random.default_rng(seed); z = np.full(X.shape, -9.)
    for i in range(13): a = r.uniform(0, 6.283); k = r.uniform(0, .52); q = r.uniform(.2, .38); cx, cy = np.cos(a) * k * 1.1, np.sin(a) * k * .62 - .06; z = np.maximum(z, np.sqrt(np.maximum(q * q - (X - cx) ** 2 - (Y - cy) ** 2, 0)) - (((X - cx) ** 2 + (Y - cy) ** 2) > q * q) * 9)
    m = z > 0; n = noise(*X.shape, 30 * SS, seed) - .5; z = nd.gaussian_filter(np.where(m, z, 0), 3 * SS); c, _, _ = light(z + n * .05, m, colors, tex=n * .2 + .1, spec=0, bounce=.1, edge=0, band=.6); d = nd.distance_transform_edt(m) / (X.shape[1] / 2); finish(c, smooth(0, .11, d) * .95, name, width=0)
def ribbon(name='agua', w=480, h=72):
    X, Y = grid(w, h); v = Y / (h / w); H, W = X.shape; st = noise(H, W, 16 * SS, 3, 2, True); long = nd.zoom(noise(H, 24 * SS, 8 * SS, 9, 3, True), (1, W / (24 * SS)), order=1, mode='grid-wrap')[:H, :W]; long = long - .5; wave = .1 * np.sin((X + 1) * np.pi * 3) + .06 * np.sin((X + 1) * np.pi * 7 + 1)
    e = np.abs(v + wave) / .84; m = e < 1; z = np.sqrt(np.clip(1 - e ** 2, 0, 1)); t = .32 + .34 * (v * .7) + long * 1.25 + z * .12; t = t + (e > .78) * -.12; foam = smooth(.6, .66, v + wave + (st - .5) * .95); c = ramp(RAMPS['agua'], np.floor(t * 6) / 6 * .55 + t * .45); c = c + (255 - c) * (foam * .95)[..., None]
    glint = smooth(.62, .7, long + .5) * (np.abs(v - .15) < .3); c = c + (255 - c) * (glint * .75)[..., None]; a = m * 1.; o = smooth(.86, .95, e); c = c * (1 - o[..., None]) + rgb('#0a2f74') * o[..., None]; finish(c, a, name, width=0)
def root(name, seed, w=150, h=330):
    X, Y = grid(w, h); top = h / w; r = np.random.default_rng(seed); k = np.linspace(0, 1, 260); p = r.uniform(0, 6)
    cx = -.35 + .32 * np.sin(k * 4.6 + p) * (.3 + k) + .3 * k; cy = -top + .04 + k * (top * 2 - .75); curl = k > .8; q = np.clip((k - .8) / .2, 0, 1); base = np.array([np.interp(.8, k, cx), np.interp(.8, k, cy)]); rr = .3 * (1 - q * .55); cx = np.where(curl, base[0] + .3 - np.cos(q * 4.4) * rr, cx); cy = np.where(curl, base[1] + np.sin(q * 4.4) * rr, cy)
    size = .2 * (1 - k) ** .7 + .045; tree = cKDTree(np.c_[cx, cy]); d, i = tree.query(np.dstack([X, Y]).reshape(-1, 2)); d = d.reshape(X.shape); i = i.reshape(X.shape); rad = size[i] * (1 + .12 * np.sin(i * .16 + p)); m = d < rad; z = np.sqrt(np.clip(rad ** 2 - d ** 2, 0, None)); dx, dy = np.gradient(cx)[i], np.gradient(cy)[i]; ln = np.hypot(dx, dy); side = ((X - cx[i]) * dy - (Y - cy[i]) * dx) / ln / rad
    bark = np.sin(side * 7 + np.sin(i * .07 + p) * 1.6 + noise(*X.shape, 20 * SS, seed) * 3) ; c, _, _ = light(z * 1.1 + bark * .012, m, RAMPS['casca'], tex=bark * .1, spec=.1, shine=14, bounce=.1); finish(c, m.astype(float), name, '#1c0c08')
def leaf(name='folha', w=110, h=64):
    X, Y = grid(w, h); half = .46 * np.clip(1 - X ** 2 / .88, 0, 1) ** .8 * (1 - .25 * X); m = np.abs(Y) < half; e = np.abs(Y) / np.maximum(half, 1e-3); z = .16 * (1 - e ** 2) * m - .05 * np.exp(-(Y / .025) ** 2); vein = np.exp(-((np.abs(Y) * 1.1 - X) % .28 - .14) ** 2 / .0012) * .02; c, _, _ = light(z - vein * m, m, RAMPS['verde'], tex=.12, spec=.25, bounce=.05); finish(c, m.astype(float), name, '#0c2c1c', 2.4)
def flower(name='flor', w=100, h=100):
    X, Y = grid(w, h); z = np.zeros(X.shape); m = np.zeros(X.shape, bool)
    for i in range(5): a = i / 5 * 6.283 + 1.57; u, v = X * np.cos(a) + Y * np.sin(a) - .5, -X * np.sin(a) + Y * np.cos(a); q = 1 - (u / .42) ** 2 - (v / .31) ** 2; z = np.maximum(z, np.sqrt(np.clip(q, 0, 1)) * .22 - .06 * np.exp(-(v / .04) ** 2)); m |= q > 0
    c, _, _ = light(z, m, RAMPS['rosa'], tex=.1, spec=.1, bounce=.05); d = np.hypot(X, Y); core = d < .24; cc, _, _ = light(np.sqrt(np.clip(.24 ** 2 - d ** 2, 0, 1)), core, RAMPS['ouro'], spec=.3); c = np.where(core[..., None], cc, c); finish(c, (m | core).astype(float), name, '#5a1546', 2.4)
def shell(name='casco', w=360, h=330):
    X, Y = grid(w, h); y = (Y + .62) / 1.42; R = np.sqrt(X ** 2 / .9 + np.where(y > 0, y, 0) ** 2 / 1.02); base = -.62 - .2 * (1 - X ** 2); m = (R < .97) & (Y > base); dome = np.sqrt(np.clip(1 - R ** 2, 0, 1)) * .75
    bx, by = X * (1 + .25 * R ** 2) / .3, (Y - .06) * (1 + .25 * R ** 2) / .3; best = np.full(X.shape, 9.); second = best.copy()
    for a in range(-6, 7):
        for b in range(-6, 7): d = np.hypot(bx - (a + b / 2) * 1.732, by - b * 1.5); second, best = np.where(d < best, best, np.minimum(second, d)), np.minimum(best, d)
    e = second - best; n = noise(*X.shape, 30 * SS, 4) - .5; z = dome + .06 * smooth(0, .34, e) + .012 * np.cos(np.clip(best, 0, .9) * 17) + n * .02; rim = nd.distance_transform_edt(m) / (X.shape[1] / 2); z = z + .07 * np.sin(np.clip(rim / .09, 0, 1) * np.pi); c, _, _ = light(z, m, RAMPS['verde'], tex=n * .2 - .16 * (1 - smooth(0, .12, e)), spec=.3, shine=22, bounce=.12)
    band = rim < .085; cg, _, _ = light(z, m, RAMPS['ouro'], tex=n * .2, spec=.35); c = np.where(band[..., None], cg, c); a = np.where(band, 1, .34 + .56 * smooth(.35, .98, np.hypot(X * 1.05, (Y + .05) * 1.1)) + .25 * (1 - smooth(0, .14, e))); finish(c, np.clip(a, 0, 1) * m, name, '#0c2c1c', 4)
def gem(name='escudo', w=320, h=380):
    X, Y = grid(w, h); rim = np.array([[0, 1.08], [.72, .86], [.9, .1], [.56, -.62], [0, -1.1], [-.56, -.62], [-.9, .1], [-.72, .86]]); ds = []
    for i in range(8): p, q = rim[i], rim[(i + 1) % 8]; t = q - p; nn = np.array([-t[1], t[0]]) / np.hypot(*t); nn = nn if nn @ -p > 0 else -nn; ds.append((X - p[0]) * nn[0] + (Y - p[1]) * nn[1])
    d = np.min(ds, 0); m = d > 0; z = np.minimum(np.minimum(d * 1.0, .07 + d * .5), .26) + .05 * np.minimum(np.abs(X) + np.abs(Y) * .5, .3); n = noise(*X.shape, 50 * SS, 8) - .5; c, _, t = light(z, m, RAMPS['gelo'], tex=n * .22, spec=.6, shine=26, band=.2, edge=0)
    streak = smooth(.62, .7, noise(*X.shape, 60 * SS, 12, 2)) * .25; frost = np.exp(-(np.abs(noise(*X.shape, 46 * SS, 14, 3) - .5) / .01) ** 2) * .5; c = c + (255 - c) * np.clip(streak + frost, 0, 1)[..., None]; c = c + (rgb('#8fe6ff') - c) * (smooth(.12, .4, d) * .55)[..., None]; a = .3 + .62 * (1 - smooth(.08, .36, d)) + frost * .3; finish(c, np.clip(a, 0, .97) * m, name, '#123a72', 4.5)
def feather(name='pena', w=84, h=300):
    X, Y = grid(w, h); top = h / w; v = (Y + top) / (2 * top); half = .8 * np.clip(v * 3.2, 0, 1) ** .6 * np.clip((1 - v) * 1.9, 0, 1) ** .55; n = noise(*X.shape, 10 * SS, 2, 2) - .5; half = half * (1 - .1 * smooth(.55, .7, noise(*X.shape, 26 * SS, 6, 1)) * (np.abs(X) > .3)); bend = .16 * np.sin(v * 3); x = X - bend + .08; m = np.abs(x) < half; e = np.abs(x) / np.maximum(half, 1e-3); barb = np.sin((v * 62 - np.abs(x) * 9)) ; z = .26 * (1 - e ** 2) + barb * .012 + .07 * np.exp(-(x / .07) ** 2); c, _, _ = light(z * m, m, RAMPS['pena'], tex=-.06 + barb * .09 + n * .16 - .3 * (1 - v) ** 2 + .12 * v, spec=0, bounce=.08, edge=.25); finish(c, m.astype(float), name, '#8a560e', 2.6)
def halo(name='aureola', w=300, h=110):
    X, Y = grid(w, h); a, b, q = .82, .2, .1; th = np.linspace(0, 6.283, 900); P = np.c_[a * np.cos(th), b * np.sin(th)]; d, i = cKDTree(P).query(np.dstack([X, Y]).reshape(-1, 2)); d = d.reshape(X.shape); i = i.reshape(X.shape); rad = q * (1 - .22 * np.sin(th[i])); m = d < rad; z = np.sqrt(np.clip(rad ** 2 - d ** 2, 0, 1)); c, _, _ = light(z, m, RAMPS['ouro'], tex=.12, spec=.8, shine=30, bounce=0); finish(c, m.astype(float), name, '#6b3506', 2.6)
def frost(name='geada', w=300, h=110):
    X, Y = grid(w, h); y = Y / (h / w); n = noise(*X.shape, 40 * SS, 21) - .5; R = np.hypot(X, y) + n * .55; m = R < .82; pts = np.random.default_rng(4).uniform(-1, 1, (46, 2)); d, _ = cKDTree(pts).query(np.dstack([X * 1.0, y]).reshape(-1, 2), 2); e = (d[:, 1] - d[:, 0]).reshape(X.shape); z = .05 * smooth(0, .12, e) + n * .04; c, _, _ = light(z, m, RAMPS['gelo'], tex=.12 + n * .3, spec=.3, band=.3); c = c + (255 - c) * (.75 * (1 - smooth(0, .05, e)))[..., None]; finish(c, smooth(.82, .6, R) * .95, name, width=0)
def rift(name='fenda', w=520, h=90):
    X, Y = grid(w, h); H, W = X.shape; r = np.random.default_rng(8); xs = np.linspace(-1, 1, 27); mid = np.interp(X[0], xs, r.uniform(-.05, .05, 27)); hw = np.interp(X[0], xs, r.uniform(.025, .06, 27)) * np.clip((1 - np.abs(X[0])) * 14, 0, 1); d = np.abs(Y - mid) - hw; n = noise(H, W, 14 * SS, 3) - .5; d = d + n * .025; hole = d < 0; lip = (d < .035) & ~hole; c = ramp(FOGO, np.clip(-d / .05, 0, 1) * .75); wall = (Y - mid) > hw * .1; c = np.where((hole & wall)[..., None], ramp(RAMPS['terra'], np.clip(.08 + n * .3, 0, 1)), c); ll, _, _ = light(-d * .8 + n * .03, lip | hole, RAMPS['terra'], tex=.15 + n * .5, spec=0); c = np.where(lip[..., None], ll, c); finish(c, (hole | lip).astype(float), name, '#2a150a', 1.8)

jobs = [lambda: [rock(f'pedra-{i}', RAMPS['pedra'], 10 + i, flat=1 - .08 * i) for i in range(3)], lambda: [rock(f'rocha-{i}', RAMPS['terra'], 20 + i, flat=.95) for i in range(3)], lambda: [rock(f'metal-{i}', RAMPS['metal'], 30 + i, 90, 90, .7) for i in range(2)],
        lambda: [spike(f'pico-{i}', RAMPS['terra'], 40 + i, lean=(i - 1) * .5) for i in range(3)], lambda: [spike(f'cristal-{i}', RAMPS['gelo'], 50 + i, 110, 270, True, (i - 1) * .4) for i in range(3)], lambda: [block(f'bloco-{i}', 60 + i) for i in range(3)], lambda: [lava(f'lava-{i}', 70 + i) for i in range(3)],
        lambda: flames('chama', 3), slash, lambda: [puff(f'nevoa-{i}', RAMPS['nevoa'], 80 + i) for i in range(3)], lambda: [puff(f'poeira-{i}', RAMPS['poeira'], 90 + i, 150, 120) for i in range(2)], ribbon, lambda: [root(f'raiz-{i}', 100 + i) for i in range(3)], leaf, flower, shell, gem, feather, halo, frost, rift]
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); part = [int(a) for a in sys.argv[1:3]] or [0, 1]
    for i, job in enumerate(jobs):
        if i % part[1] == part[0]: job()
