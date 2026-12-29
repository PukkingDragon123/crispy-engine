#!/usr/bin/env python3
"""THE TITLE LOGO (dustUP): "dust" sculpted out of billowing desert dust cloud, "UP" cast in molten sun gold in front
of a rising sun, built headless in Blender and exported as one glTF of named pieces (src/game/ui/Logo3D.ts reads
them by name, shades and animates them).

The letters are the title's own display face: an original Egyptian face drawn on a fine pixel grid (24 art pixels to
the cloud's x-height, 42 to a capital) with reed-pen and lotus-bud terminals, tapered wedge serifs and hieroglyph
construction (the d's bowl a shen ring on its bar, the u and U the cupped ka arms, the s a reared cobra, the t a
papyrus stem with a lotus bud and ankh arms, the P's bowl a sun ring round a round sun counter), inlay bands of gold
wire, lapis and carnelian, an engraved inner line and a little wear. The glyphs are data (strokes, rings and wedges
rasterised with supersampling into a per-pixel class map, hand-placed anti-alias steps included), raised into solids
with crisp pixel-stepped walls; the map ships with the logo so the shaders paint the inlays on the same pixel grid.

  python3 tools/blender/logo.py            -> public/models/ui/logo.glb

Units: the cloud letters' x-height is 1. Coordinates are given as the game sees them (x right, y up, z toward the
viewer); the export turns them back from Blender's z-up.

  lg_dust    the four cloud letters, one mesh: each glyph raised into a solid whose face billows in heaped puffs (big
             puffs deep in the stroke, cauliflower knobs along the upper contours), its outline the face's pixel steps
  lg_wisps   dust wisps trailing downwind (-x) off the cloud: chains of puffs shrinking along a curling path
  lg_up      the molten U and P: the face's capitals domed like poured gold, molten drips hanging off their feet
  lg_disc    the sun-stone: an octagon raised in stepped courses round a hammered boss, a raised lip round it
  lg_ray_a   a long ray: a tapered blade with a raised ridge and a slight sway (root at the origin, pointing +x)
  lg_ray_b   a short wavy flame ray (root at the origin, pointing +x)
  lg_flame   a corona tongue: a curling flame lick (root at the origin, licking +y)
  lg_meta    an empty whose extras hold the layout (JSON): the puffs (for the billow and breath), the wisps' paths,
             the letters' boxes, the sun, and the face's pixel class map (base64, one byte a pixel)
"""
import os, sys, math, json, base64

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, 'public', 'models', 'ui', 'logo.glb')

RNG = np.random.default_rng(1977)
# a metaball of radius R (stiffness 2, threshold 0.6) stands 0.575 R from its centre
BALL = 0.575
CAP = 42 / 24       # the gold capitals' height
RES = 0.03          # metaball polygonisation step


def rnd(a, b):
    return float(RNG.uniform(a, b))


# ============================================================================ the strokes (x-height 1)
def spline(pts, n=80):
    """Catmull-Rom through the points"""
    P = np.asarray(pts, float)
    P = np.vstack([P[0] * 2 - P[1], P, P[-1] * 2 - P[-2]])
    out = []
    seg = len(P) - 3
    for i in range(seg):
        p0, p1, p2, p3 = P[i], P[i + 1], P[i + 2], P[i + 3]
        for t in np.linspace(0, 1, max(2, n // seg), endpoint=i == seg - 1):
            t2, t3 = t * t, t * t * t
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
    return np.array(out)


def resample(P, step):
    P = np.asarray(P, float)
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    n = max(2, int(round(d[-1] / step)) + 1)
    s = np.linspace(0, d[-1], n)
    return np.stack([np.interp(s, d, P[:, 0]), np.interp(s, d, P[:, 1])], 1)


# ============================================================================ the face: dustUP display pixels
# An original Egyptian display face drawn on a fine pixel grid (24 art pixels to the cloud's x-height, 42 to a
# capital). Each glyph is built from hand-set strokes, rings and wedges in art-pixel coordinates (baseline y = 0),
# rasterised with 6x6 supersampling, then classed per pixel: the body, a hand-placed anti-alias step where a curve
# cuts a pixel, an engraved inner line, inlay bands (gold wire, lapis, carnelian), and a little wear (bites out of the
# edge, pits in the face).
PXU = 24.0          # art pixels to one logo unit (the cloud's x-height)
SS = 6              # supersamples per pixel side
M_BODY, M_AA, M_LINE, M_GOLD, M_LAPIS, M_CARN, M_PIT = 1, 2, 3, 4, 5, 6, 7


class Canvas:
    """a glyph's sample field: x0..x1, y0..y1 in art pixels"""

    def __init__(self, x0, y0, x1, y1):
        self.x0, self.y0, self.w, self.h = x0, y0, x1 - x0, y1 - y0
        xs = x0 + (np.arange(self.w * SS) + 0.5) / SS
        ys = y0 + (np.arange(self.h * SS) + 0.5) / SS
        self.X, self.Y = np.meshgrid(xs, ys)
        self.ink = np.zeros(self.X.shape, bool)

    # ---- primitives (boolean fields)
    def ell(self, cx, cy, rx, ry, rot=0.0):
        c, s = math.cos(rot), math.sin(rot)
        dx, dy = self.X - cx, self.Y - cy
        u, v = dx * c + dy * s, -dx * s + dy * c
        return (u / rx) ** 2 + (v / ry) ** 2 <= 1.0

    def poly(self, pts):
        P = np.asarray(pts, float)
        inside = np.zeros(self.X.shape, bool)
        for i in range(len(P)):
            (xa, ya), (xb, yb) = P[i], P[(i + 1) % len(P)]
            cond = (ya > self.Y) != (yb > self.Y)
            xc = xa + (self.Y - ya) * (xb - xa) / ((yb - ya) if yb != ya else 1e-9)
            inside ^= cond & (self.X < xc)
        return inside

    def rrect(self, x0, y0, x1, y1, bl=0.0, br=0.0, tl=0.0, tr=0.0):
        f = (self.X >= x0) & (self.X <= x1) & (self.Y >= y0) & (self.Y <= y1)
        for r, cx, cy, sx, sy in ((bl, x0 + bl, y0 + bl, -1, -1), (br, x1 - br, y0 + br, 1, -1), (tl, x0 + tl, y1 - tl, -1, 1), (tr, x1 - tr, y1 - tr, 1, 1)):
            if r <= 0:
                continue
            corner = ((self.X - cx) * sx > 0) & ((self.Y - cy) * sy > 0)
            f &= ~(corner & ((self.X - cx) ** 2 + (self.Y - cy) ** 2 > r * r))
        return f

    def stroke(self, pts, hw):
        """a tapered stroke along a polyline: half width per point"""
        P = np.asarray(pts, float)
        H = np.broadcast_to(np.asarray(hw, float), (len(P),))
        f = np.zeros(self.X.shape, bool)
        for i in range(len(P) - 1):
            a, b = P[i], P[i + 1]
            ab = b - a
            L2 = float(ab @ ab) or 1e-9
            t = np.clip(((self.X - a[0]) * ab[0] + (self.Y - a[1]) * ab[1]) / L2, 0, 1)
            d = np.hypot(self.X - (a[0] + t * ab[0]), self.Y - (a[1] + t * ab[1]))
            f |= d <= H[i] + (H[i + 1] - H[i]) * t
        return f

    def add(self, f):
        self.ink |= f

    def cut(self, f):
        self.ink &= ~f

    def coverage(self):
        return self.ink.reshape(self.h, SS, self.w, SS).mean(axis=(1, 3))

    def at_px(self, f):
        """a field reduced to pixels (majority)"""
        return f.reshape(self.h, SS, self.w, SS).mean(axis=(1, 3)) >= 0.5


def curve(pts, hw, n=60):
    """a Catmull-Rom spine with its half widths interpolated along it"""
    P = spline(pts, n)
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    s = np.linspace(0, d[-1], len(hw))
    return P, np.interp(d, s, hw)


def g_d(c):
    # the bowl: a shen ring resting on its bar
    c.add(c.ell(12.0, 13.2, 11.3, 11.0) & ~c.ell(12.2, 13.4, 4.3, 5.0))
    c.add(c.poly([(-4.5, 0), (33.5, 0), (31.0, 3.6), (-2.0, 3.6)]))
    # the stem: a papyrus stalk, slimming as it rises, crowned with a flared umbel
    c.add(c.stroke([(26.6, 0.5), (26.6, 20), (26.4, 35)], [3.9, 3.7, 3.0]))
    c.add(c.poly([(23.4, 34.0), (29.4, 34.0), (31.4, 38.0), (33.2, 41.2), (29.4, 40.0), (26.4, 39.4), (23.4, 40.0), (19.6, 41.2), (21.4, 38.0)]))
    marks = dict(line=[c.stroke([(1.5, 4.1), (22.5, 4.1)], 0.45) & ~c.ell(12.2, 13.4, 5.2, 5.9)],
                 bands=[(M_GOLD, 29.0, 30.0, 22, 31), (M_LAPIS, 30.0, 32.0, 22, 31), (M_GOLD, 32.0, 33.0, 22, 31)])
    return marks


def g_u(c):
    # the cupped ka arms: palms open at the top, bracelets on the forearms, a reed foot
    c.add(c.rrect(0.6, 0.0, 24.2, 22.0, bl=10.5, br=3.0))
    c.cut(c.rrect(7.6, 7.2, 17.2, 40.0, bl=4.8, br=4.8))
    c.add(c.poly([(0.6, 19.0), (7.6, 19.0), (8.9, 25.2), (-1.6, 26.0)]))
    c.add(c.poly([(17.2, 19.0), (24.2, 19.0), (26.4, 26.0), (15.9, 25.2)]))
    c.add(c.poly([(22.0, 0.0), (29.2, 0.0), (24.2, 3.8)]))
    marks = dict(line=[], bands=[(M_GOLD, 12.0, 13.0, 0, 8), (M_CARN, 13.0, 15.0, 0, 8), (M_GOLD, 15.0, 16.0, 0, 8),
                                 (M_GOLD, 12.0, 13.0, 17, 25), (M_CARN, 13.0, 15.0, 17, 25), (M_GOLD, 15.0, 16.0, 17, 25)])
    return marks


def g_s(c):
    # a reared cobra: hood at the head, the body one sinuous reed, the tail flicking up
    P, H = curve([(18.6, 18.6), (15.6, 22.6), (9.4, 23.4), (4.2, 20.6), (3.8, 15.4), (8.6, 12.6), (14.8, 10.6), (18.8, 7.2),
                  (17.6, 2.2), (11.6, 0.2), (5.0, 1.0), (1.2, 4.2), (0.6, 7.2)], [2.6, 3.4, 3.6, 3.6, 3.6, 3.8, 4.0, 3.8, 3.6, 3.4, 2.6, 1.6, 0.8], 120)
    c.add(c.stroke(P, H))
    c.add(c.ell(19.2, 18.6, 3.5, 4.6, -0.25))
    c.add(c.poly([(16.4, 16.6), (21.6, 15.0), (22.4, 12.6), (19.4, 14.2)]))
    marks = dict(line=[c.stroke(P[18:96], 0.42)], bands=[])
    return marks


def g_t(c):
    # a papyrus stem with a lotus bud for its head, ankh arms for its bar, a reed-cut hook for its foot
    c.add(c.stroke([(7.2, 6.0), (7.2, 22.0), (7.2, 28.6)], [3.6, 3.4, 2.4]))
    P, H = curve([(7.2, 8.0), (7.6, 3.4), (10.8, 0.6), (15.4, 0.8), (18.8, 4.6)], [3.6, 3.5, 3.2, 2.4, 1.0], 40)
    c.add(c.stroke(P, H))
    c.add(c.ell(7.2, 32.0, 4.3, 4.6))
    c.add(c.poly([(3.0, 32.6), (11.4, 32.6), (7.2, 39.6)]))
    c.add(c.poly([(-2.4, 17.2), (3.8, 19.6), (10.6, 19.6), (16.8, 17.2), (16.8, 25.6), (10.6, 23.8), (3.8, 23.8), (-2.4, 25.6)]))
    marks = dict(line=[c.stroke([(7.2, 28.4), (7.2, 37.6)], 0.42)], bands=[(M_GOLD, 15.0, 16.0, 3, 12)])
    return marks


def g_U(c):
    # the ka arms raised: open palms, a lapis and carnelian bracelet on each forearm
    c.add(c.rrect(0.0, 0.0, 32.0, 38.0, bl=13.0, br=13.0))
    c.cut(c.rrect(9.4, 9.0, 22.6, 60.0, bl=6.6, br=6.6))
    c.add(c.poly([(0.0, 35.0), (9.4, 35.0), (11.2, 42.4), (-2.2, 43.2)]))
    c.add(c.poly([(22.6, 35.0), (32.0, 35.0), (34.2, 43.2), (20.8, 42.4)]))
    c.cut(c.poly([(2.6, 44.0), (4.6, 40.6), (6.6, 44.0)]))
    c.cut(c.poly([(25.4, 44.0), (27.4, 40.6), (29.4, 44.0)]))
    bands = []
    for x0, x1 in ((-3, 10), (22, 35)):
        bands += [(M_GOLD, 22.0, 23.0, x0, x1), (M_LAPIS, 23.0, 26.0, x0, x1), (M_GOLD, 26.0, 27.0, x0, x1), (M_CARN, 27.0, 29.0, x0, x1), (M_GOLD, 29.0, 30.0, x0, x1)]
    return dict(line=[], bands=bands, inset=True)


def g_P(c):
    # a reed stem on a wedge foot, the bowl a sun ring round a round sun counter
    c.add(c.rrect(0.0, 0.0, 9.2, 42.0))
    c.add(c.poly([(-4.0, 0.0), (13.2, 0.0), (9.2, 3.8), (0.0, 3.8)]))
    c.add(c.poly([(-2.8, 42.0), (0.0, 42.0), (0.0, 38.4)]))
    c.add(c.ell(16.8, 29.6, 13.6, 12.4))
    c.cut(c.ell(17.6, 29.6, 6.0, 6.0))
    ring = c.ell(17.6, 29.6, 7.3, 7.3) & ~c.ell(17.6, 29.6, 6.0, 6.0)
    bands = [(M_GOLD, 8.0, 9.0, -3, 9.5), (M_LAPIS, 9.0, 12.0, -3, 9.5), (M_GOLD, 12.0, 13.0, -3, 9.5), (M_CARN, 13.0, 15.0, -3, 9.5), (M_GOLD, 15.0, 16.0, -3, 9.5)]
    return dict(line=[], bands=bands, ring=ring, inset=True)


GLYPHS = {'d': (g_d, -5, 34), 'u': (g_u, -2, 30), 's': (g_s, -1, 23), 't': (g_t, -3, 19), 'U': (g_U, -3, 35), 'P': (g_P, -5, 31)}


def shift(a, dy, dx):
    out = np.zeros_like(a)
    H, W = a.shape
    out[max(0, dy):H + min(0, dy), max(0, dx):W + min(0, dx)] = a[max(0, -dy):H + min(0, -dy), max(0, -dx):W + min(0, -dx)]
    return out


def erode(m, n):
    for _ in range(n):
        m = m & shift(m, 1, 0) & shift(m, -1, 0) & shift(m, 0, 1) & shift(m, 0, -1)
    return m


def raster(ch, seed):
    fn, xa, xb = GLYPHS[ch]
    top = 46
    c = Canvas(xa - 2, -2, xb + 3, top)
    marks = fn(c)
    cov = c.coverage()
    mask = cov >= 0.45
    mat = np.where(mask, M_BODY, 0).astype(np.uint8)
    # the anti-alias steps: pixels the curve only part fills (straight edges land on whole pixels and get none)
    mat[mask & (cov < 0.72)] = M_AA
    rng = np.random.default_rng(seed)
    # wear: a few bites out of the edge where the stroke is thick enough to take them
    edge = mask & ~erode(mask, 1)
    thick = erode(mask, 3)
    near = np.zeros_like(mask)
    for dy in range(-3, 4):
        for dx in range(-3, 4):
            near |= shift(thick, dy, dx)
    cand = np.argwhere(edge & near)
    for k in rng.choice(len(cand), size=min(len(cand), 2), replace=False):
        y, x = cand[k]
        for dy, dx in ((0, 0), (0, 1), (1, 0), (0, -1), (-1, 0))[:int(rng.integers(2, 5))]:
            yy, xx = y + dy, x + dx
            if 0 <= yy < mask.shape[0] and 0 <= xx < mask.shape[1] and not thick[yy, xx]:
                mask[yy, xx] = False
                mat[yy, xx] = 0
    # the engraved inner line
    for f in marks.get('line', []):
        mat[c.at_px(f) & erode(mask, 1)] = M_LINE
    if marks.get('inset'):
        de = edt(mask)
        deep = np.zeros_like(mask)
        core = de >= 4.0
        for dy in range(-2, 3):
            for dx in range(-2, 3):
                deep |= shift(core, dy, dx)
        mat[(de >= 2.0) & (de < 3.0) & deep] = M_LINE
    if 'ring' in marks:
        mat[c.at_px(marks['ring']) & mask] = M_GOLD
    # the inlay bands
    ys = c.y0 + np.arange(c.h) + 0.5
    xs = c.x0 + np.arange(c.w) + 0.5
    for m, y0, y1, x0, x1 in marks.get('bands', []):
        sel = ((ys >= y0) & (ys < y1))[:, None] & ((xs >= x0) & (xs < x1))[None, :] & mask
        mat[sel & (mat != M_AA)] = m
    # pits in the face
    body = np.argwhere(erode(mask, 2) & (mat == M_BODY))
    for k in rng.choice(len(body), size=min(len(body), 3), replace=False):
        y, x = body[k]
        mat[y, x] = M_PIT
        if rng.random() < 0.5 and x + 1 < mat.shape[1] and mat[y, x + 1] == M_BODY:
            mat[y, x + 1] = M_PIT
    return dict(mask=mask, mat=mat, x0=c.x0, y0=c.y0, xa=xa, xb=xb)


def set_word():
    """the whole title on one pixel grid: (map, origin px, the letters' spans in px)"""
    lay = []
    x = 0
    for i, ch in enumerate('dustUP'):
        g = raster(ch, 31 + i)
        if ch == 'U':
            x += 6
        off = x - g['xa']
        lay.append((ch, g, off))
        x = off + g['xb'] + (2 if ch in 'dus' else 3)
    X0 = min(off + g['x0'] for _, g, off in lay)
    X1 = max(off + g['x0'] + g['mat'].shape[1] for _, g, off in lay)
    Y0, Y1 = -2, 46
    mat = np.zeros((Y1 - Y0, X1 - X0), np.uint8)
    spans = []
    for ch, g, off in lay:
        gx = off + g['x0'] - X0
        gy = g['y0'] - Y0
        h, w = g['mat'].shape
        sub = mat[gy:gy + h, gx:gx + w]
        sub[g['mat'] > 0] = g['mat'][g['mat'] > 0]
        cols = np.where(g['mat'].any(0))[0]
        spans.append((ch, off + g['x0'] + cols.min(), off + g['x0'] + cols.max() + 1))
    return mat, (X0, Y0), spans


PAL = {0: (40, 26, 36), M_BODY: (246, 222, 180), M_AA: (196, 156, 140), M_LINE: (150, 100, 110), M_GOLD: (255, 200, 80), M_LAPIS: (52, 86, 180), M_CARN: (196, 70, 44), M_PIT: (110, 70, 90)}


def preview(path, scale=6):
    from PIL import Image
    mat, o, spans = set_word()
    img = np.zeros(mat.shape + (3,), np.uint8)
    for k, c in PAL.items():
        img[mat == k] = c
    im = Image.fromarray(img[::-1]).resize((mat.shape[1] * scale, mat.shape[0] * scale), Image.NEAREST)
    im.save(path)
    print('map', mat.shape, 'origin', o, 'spans', spans)


# ============================================================================ blender
def bl():
    import bpy
    return bpy


def to_b(V):
    V = np.asarray(V, float)
    return np.stack([V[:, 0], -V[:, 2], V[:, 1]], 1)


def from_b(V):
    V = np.asarray(V, float)
    return np.stack([V[:, 0], V[:, 2], -V[:, 1]], 1)


def link(ob):
    bl().context.scene.collection.objects.link(ob)
    return ob


def evaluated_mesh(ob, name):
    bpy = bl()
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    me.name = name
    return me


def mesh_arrays(me):
    V = np.zeros(len(me.vertices) * 3)
    me.vertices.foreach_get('co', V)
    me.calc_loop_triangles()
    F = np.zeros(len(me.loop_triangles) * 3, np.int64)
    me.loop_triangles.foreach_get('vertices', F)
    return V.reshape(-1, 3), F.reshape(-1, 3)


def mesh_from(name, V, F):
    bpy = bl()
    me = bpy.data.meshes.new(name)
    me.from_pydata(np.asarray(V, float).tolist(), [], np.asarray(F, int).tolist())
    me.update()
    return me


def modded(me, mods, name):
    """run a mesh through a modifier stack, return the result"""
    bpy = bl()
    ob = link(bpy.data.objects.new(name + '_tmp', me))
    for kind, kw in mods:
        m = ob.modifiers.new(kind.lower(), kind)
        for k, v in kw.items():
            setattr(m, k, v)
    out = evaluated_mesh(ob, name)
    bpy.data.objects.remove(ob)
    return out


def metaballs(name, balls):
    """balls: (x, y, z, visual r[, stretch x]) in game coords -> a fused mesh (game coords)"""
    bpy = bl()
    mb = bpy.data.metaballs.new(name)
    mb.resolution = RES
    mb.render_resolution = RES
    mb.threshold = 0.6
    ob = link(bpy.data.objects.new(name, mb))
    for b in balls:
        e = mb.elements.new()
        x, y, z, r = b[:4]
        e.co = (x, -z, y)
        e.radius = r / BALL
        e.stiffness = 2.0
        if len(b) > 4 and b[4] != 1.0:
            e.type = 'ELLIPSOID'
            e.size_x, e.size_y, e.size_z = b[4], 1.0, 1.0
    me = evaluated_mesh(ob, name + '_m')
    bpy.data.objects.remove(ob)
    V, F = mesh_arrays(me)
    return from_b(V), F


def decimate(V, F, ratio, name):
    me = mesh_from(name, to_b(V), F)
    me2 = modded(me, [('DECIMATE', dict(ratio=ratio))], name + '_d')
    V2, F2 = mesh_arrays(me2)
    return from_b(V2), F2


def weld(V, F, eps=1e-5):
    q = np.round(V / eps).astype(np.int64)
    _, idx, inv = np.unique(q, axis=0, return_index=True, return_inverse=True)
    inv = inv.reshape(-1)
    F2 = inv[F]
    keep = (F2[:, 0] != F2[:, 1]) & (F2[:, 1] != F2[:, 2]) & (F2[:, 0] != F2[:, 2])
    return V[idx], F2[keep]


def edt(mask):
    """each inside pixel's distance (art pixels) from its centre to the outline"""
    H, W = mask.shape
    out = np.zeros(mask.shape)
    seg = boundary_segments(mask, 0, 0)
    pts = np.argwhere(mask)
    if not len(pts) or not len(seg):
        return out
    P = np.stack([pts[:, 1] + 0.5, pts[:, 0] + 0.5], 1)
    out[pts[:, 0], pts[:, 1]] = seg_dist(P, seg)
    return out


def boundary_segments(mask, ox, oy):
    """the outline as unit segments [x0, y0, x1, y1] in art pixels, each run so the inside lies on its left"""
    H, W = mask.shape
    pad = np.pad(mask, 1)
    m = pad[1:-1, 1:-1]
    S = []
    r, c = np.nonzero(m & ~pad[:-2, 1:-1])
    S.append(np.stack([c, r, c + 1, r], 1))
    r, c = np.nonzero(m & ~pad[1:-1, 2:])
    S.append(np.stack([c + 1, r, c + 1, r + 1], 1))
    r, c = np.nonzero(m & ~pad[2:, 1:-1])
    S.append(np.stack([c + 1, r + 1, c, r + 1], 1))
    r, c = np.nonzero(m & ~pad[1:-1, :-2])
    S.append(np.stack([c, r + 1, c, r], 1))
    S = np.concatenate(S).astype(float)
    S[:, [0, 2]] += ox
    S[:, [1, 3]] += oy
    return S


def seg_dist(P, S, chunk=4096):
    out = np.empty(len(P))
    A, B = S[:, :2], S[:, 2:]
    D = B - A
    L2 = (D * D).sum(1)
    for i in range(0, len(P), chunk):
        p = P[i:i + chunk, None, :]
        t = np.clip(((p - A) * D).sum(2) / L2, 0, 1)
        q = A + t[..., None] * D
        out[i:i + chunk] = np.sqrt(((p - q) ** 2).sum(2)).min(1)
    return out


def relief(mask, ox, oy, zfront, zback):
    """a pixel glyph raised into a solid: the face over every inside pixel (its height from zfront(x, y, d) in logo
    units, d the corner's distance to the outline in art pixels), crisp pixel-stepped walls down to a flat back"""
    H, W = mask.shape
    used = np.zeros((H + 1, W + 1), bool)
    for dy in (0, 1):
        for dx in (0, 1):
            used[dy:dy + H, dx:dx + W] |= mask
    cy, cx = np.nonzero(used)
    idx = -np.ones(used.shape, np.int64)
    idx[cy, cx] = np.arange(len(cy))
    n = len(cy)
    xs, ys = (cx + ox).astype(float), (cy + oy).astype(float)
    d = seg_dist(np.stack([xs, ys], 1), boundary_segments(mask, ox, oy))
    zf = zfront(xs / PXU, ys / PXU, d)
    V = np.concatenate([np.stack([xs / PXU, ys / PXU, zf], 1), np.stack([xs / PXU, ys / PXU, np.full(n, zback)], 1)])
    r, c = np.nonzero(mask)
    a, b, cc, dd = idx[r, c], idx[r, c + 1], idx[r + 1, c + 1], idx[r + 1, c]
    # alternate the diagonals so the face has no grain
    flip = ((r + c) & 1).astype(bool)
    F = [np.where(flip[:, None], np.stack([a, b, dd], 1), np.stack([a, b, cc], 1)),
         np.where(flip[:, None], np.stack([b, cc, dd], 1), np.stack([a, cc, dd], 1))]
    F += [np.stack([a, cc, b], 1) + n, np.stack([a, dd, cc], 1) + n]
    seg = boundary_segments(mask, 0, 0).astype(np.int64)
    p = idx[seg[:, 1], seg[:, 0]]
    q = idx[seg[:, 3], seg[:, 2]]
    F += [np.stack([p, q + n, q], 1), np.stack([p, p + n, q + n], 1)]
    return V, np.concatenate(F), d


# ============================================================================ the cloud word
def build_dust(mat, org, spans):
    """the four cloud letters: the face's pixel shapes raised into solids whose fronts billow in heaped puffs"""
    X0, Y0 = org
    mask = (mat > 0)
    rng = np.random.default_rng(2024)
    lobes, boxes = [], []
    cols = np.arange(mat.shape[1]) + X0
    for li, (ch, a, b) in enumerate(spans[:4]):
        m = mask & ((cols >= a) & (cols < b))[None, :]
        de = edt(m)
        boxes.append([round(a / PXU, 4), round(b / PXU, 4)])
        pts = np.argwhere(m)
        order = rng.permutation(len(pts))
        # big puffs first (deep in the stroke), then the rest
        order = order[np.argsort(-de[pts[order, 0], pts[order, 1]] - rng.uniform(0, 1.5, len(order)), kind='stable')]
        mine = []
        for k in order:
            y, x = pts[k]
            R = float(np.clip(de[y, x] * 1.2 + rng.uniform(0.5, 1.6), 2.6, 5.4))
            px_, py_ = x + X0 + 0.5, y + Y0 + 0.5
            if any(math.hypot(px_ - q[0], py_ - q[1]) < 0.8 * max(R, q[2]) for q in mine):
                continue
            mine.append((px_, py_, R, 1))
        # cauliflower knobs along the upper contours
        up_edge = m & ~np.roll(m, -3, 0) & (de < 2.2)
        for y, x in np.argwhere(up_edge)[rng.permutation(int(up_edge.sum()))]:
            R = float(rng.uniform(1.5, 2.3))
            px_, py_ = x + X0 + 0.5, y + Y0 + 0.5
            if any(math.hypot(px_ - q[0], py_ - q[1]) < (0.75 * max(R, q[2]) if q[3] == 1 else 1.7 * R) for q in mine):
                continue
            mine.append((px_, py_, R, 2))
        for (x, y, R, kind) in mine:
            Ru = R / PXU
            cz = -Ru * (0.42 if kind == 1 else 0.2) + float(rng.uniform(-0.008, 0.018)) + 0.01 * (y / PXU)
            lobes.append([round(x / PXU, 4), round(y / PXU, 4), round(cz, 4), round(Ru, 4), li, kind])
    L = np.array(lobes)

    def zfront(x, y, d):
        h = np.full(len(x), 0.02 / 0.018)
        acc = np.exp(h)
        for l in L:
            dd = (x - l[0]) ** 2 + (y - l[1]) ** 2
            ok = dd < l[3] ** 2
            hh = l[2] + np.sqrt(np.maximum(l[3] ** 2 - dd, 0))
            acc += np.where(ok, np.exp(np.minimum(hh, 0.6) / 0.018), 0)
        z = 0.018 * np.log(acc)
        e = 1 - (1 - np.clip(d / 2.4, 0, 1)) ** 2
        return z * e

    V, F, _ = relief(mask & (cols < spans[3][2])[None, :], X0, Y0, zfront, -0.12)
    return V, F, lobes, boxes, spans[3][2] / PXU


# ============================================================================ wisps
def build_wisps(boxes):
    d0, d1 = boxes[0]
    u0, u1 = boxes[1]
    s0, s1 = boxes[2]
    t0, t1 = boxes[3]
    paths = [
        # off the d's belly: the longest, low along the ground, lifting a little as it thins
        dict(p=[(d0 + 0.2, 0.06), (d0 - 0.2, -0.05), (d0 - 0.55, -0.07), (d0 - 0.85, -0.02), (d0 - 1.05, 0.08)], r0=0.15),
        # off the d's ascender, streaming back over the bowl
        dict(p=[(d1 - 0.15, 1.66), (d1 - 0.4, 1.76), (d1 - 0.68, 1.74), (d1 - 0.84, 1.62), (d1 - 0.78, 1.52)], r0=0.12),
        # along the ground under the u and s
        dict(p=[(s0 + 0.3, -0.1), (s0 - 0.1, -0.16), (u0 + 0.5, -0.18), (u0 + 0.15, -0.12), (u0 + 0.05, -0.02)], r0=0.1),
        # off the t's foot
        dict(p=[(t0 + 0.45, -0.07), (t0 + 0.1, -0.14), (s1 - 0.2, -0.15), (s1 - 0.36, -0.06)], r0=0.09),
        # off the top of the t
        dict(p=[(t0 + 0.36, 1.52), (t0 + 0.1, 1.62), (t0 - 0.15, 1.58), (t0 - 0.25, 1.47)], r0=0.09),
    ]
    Vs, Fs, base, meta = [], [], 0, []
    for k, w in enumerate(paths):
        P = resample(spline(w['p'], 90), 0.01)
        d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
        T = np.gradient(P, axis=0)
        T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-9
        # a chain of puffs shrinking toward the tail, each a little off the line
        balls, at = [], 0.0
        while at < d[-1]:
            i = min(len(P) - 1, int(np.searchsorted(d, at)))
            s = at / d[-1]
            r = w['r0'] * (1 - s) ** 0.8 + 0.028
            nrm = np.array([-T[i, 1], T[i, 0]])
            c = P[i] + nrm * rnd(-0.3, 0.3) * r
            balls.append((c[0], c[1], rnd(-0.03, 0.03) - 0.02 * (k % 2), r * rnd(0.88, 1.12)))
            at += r * rnd(0.55, 0.75)
        V, F = metaballs('wsp_%d' % k, balls)
        V, F = decimate(V, F, 0.22, 'wspd_%d' % k)
        Vs.append(V)
        Fs.append(F + base)
        base += len(V)
        Q = resample(P, 0.06)
        meta.append([[round(float(a), 4), round(float(b), 4)] for a, b in Q])
    return np.concatenate(Vs), np.concatenate(Fs), meta


# ============================================================================ the molten capitals
def build_up(mat, org, spans):
    """U and P: the face's capitals raised and domed like poured gold, molten drips hanging off their feet"""
    X0, Y0 = org
    cols = np.arange(mat.shape[1]) + X0
    mask = (mat > 0) & (cols >= spans[4][1])[None, :]

    def zfront(x, y, d):
        # domed like a cast bar, a slow ripple where the metal settled
        z = 0.12 * (1 - np.exp(-d / 2.4))
        return z + 0.006 * np.sin(x * 9.0 + y * 3.0) * np.sin(y * 7.0 - x * 2.0) * np.clip(d / 3, 0, 1)

    V, F, _ = relief(mask, X0, Y0, zfront, -0.1)
    (_, u0, u1), (_, p0, p1) = spans[4], spans[5]
    u0, u1, p0, p1 = u0 / PXU, u1 / PXU, p0 / PXU, p1 / PXU
    px = 1 / PXU
    drips = [(u0 + px * 4.5, 0.32, 0.07), (u1 - px * 5.0, 0.22, 0.06), ((u0 + u1) / 2 - px * 1.5, 0.14, 0.052),
             (p0 + px * 4.0, 0.36, 0.075), (p0 + px * 9.5, 0.16, 0.05)]
    balls, drip_meta = [], []
    for (dx, ln, r) in drips:
        drip_meta.append([round(float(dx), 4), round(float(ln + r), 4)])
        balls += [(dx, 0.05, 0.0, r * 1.15), (dx, -ln * 0.35, 0.0, r * 0.72), (dx, -ln * 0.7, 0.0, r * 0.8), (dx, -ln, 0.01, r * 1.08)]
    DV, DF = metaballs('drips', balls)
    DV, DF = decimate(DV, DF, 0.35, 'dripsd')
    V2 = np.concatenate([V, DV])
    F2 = np.concatenate([F, DF + len(V)])
    boxes = [[round(u0, 4), round(u1, 4)], [round(p0, 4), round(p1, 4)]]
    return V2, F2, boxes, px, drip_meta


# ============================================================================ the sun
def build_disc(R):
    """the sun as an Egyptian sun-stone, not a round disc: an octagon (flats on the axes and the diagonals, R its
    inradius) raised in stepped terraces like a pylon's courses: a hammered domed boss, two stepped courses, a sunk
    channel and a raised lip round the edge (centre at the origin, facing +z)"""
    na = 96  # 12 steps an edge: a ring vertex on every corner (22.5 + 45k degrees), so each edge stays straight
    # (t, z): t the octagonal radius over R; doubled rings make the risers crisp
    prof = [(0.0, 0.16)]
    for i in range(1, 9):
        t = 0.46 * i / 8
        prof.append((t, 0.105 + 0.055 * math.sqrt(max(0.0, 1 - (t / 0.47) ** 2)) ** 0.8))
    prof += [(0.475, 0.098), (0.49, 0.078), (0.6, 0.075), (0.68, 0.072), (0.695, 0.05), (0.79, 0.046), (0.8, 0.03), (0.82, 0.03),
             (0.835, 0.07), (0.86, 0.088), (0.94, 0.088), (0.965, 0.07), (0.985, 0.03), (1.0, 0.012)]
    V, F = [], []
    V.append((0, 0, prof[0][1]))
    rng = np.random.default_rng(7)
    ph = rng.uniform(0, 6.28, 4)
    nr = len(prof) - 1
    for i in range(1, nr + 1):
        t, z0 = prof[i]
        for j in range(na):
            a = 2 * math.pi * j / na
            g = 1.0 / math.cos((a + math.pi / 8) % (math.pi / 4) - math.pi / 8)
            r = R * t * g * (1 + 0.004 * math.sin(a * 5 + ph[0]))
            # a hammered dimpling on the boss and the courses, never on the lip
            z = z0 + (0.01 * math.sin(a * 9 + t * 14 + ph[2]) * math.sin(t * 9) if t < 0.8 else 0.0)
            V.append((r * math.cos(a), r * math.sin(a), z))
    for j in range(na):
        F.append((0, 1 + j, 1 + (j + 1) % na))
    for i in range(nr - 1):
        for j in range(na):
            a = 1 + i * na + j
            b = 1 + i * na + (j + 1) % na
            c, d = a + na, b + na
            F += [(a, c, b), (b, c, d)]
    # the back: a shallow cap so the rim has thickness
    ring = [1 + (nr - 1) * na + j for j in range(na)]
    bi = len(V)
    for j in range(na):
        x, y, z = V[ring[j]]
        V.append((x * 0.98, y * 0.98, -0.05))
    ci = len(V)
    V.append((0, 0, -0.08))
    for j in range(na):
        a, b = ring[j], ring[(j + 1) % na]
        c, d = bi + j, bi + (j + 1) % na
        F += [(a, b, c), (b, d, c)]
        F.append((ci, d, c))
    return np.array(V), np.array(F)


def build_ray(length, width, wave=0.0, waves=2.0, ridge=0.045, n=28):
    """a blade along +x from the origin: tapered, a raised spine, an optional serpentine sway"""
    V, F = [], []
    for i in range(n):
        s = i / (n - 1)
        x = s * length
        y0 = wave * math.sin(s * waves * 2 * math.pi) * s ** 0.6
        hw = width * 0.5 * (1 - s) ** 0.85 * (1 + 0.15 * math.sin(s * math.pi))
        # four points across: the two edges, the spine front, the spine back
        V += [(x, y0 + hw, 0.0), (x, y0, ridge * (1 - s * 0.7)), (x, y0 - hw, 0.0), (x, y0, -ridge * 0.4 * (1 - s))]
    for i in range(n - 1):
        a = i * 4
        b = a + 4
        for k in range(4):
            p, q = a + k, a + (k + 1) % 4
            r, t = b + k, b + (k + 1) % 4
            F += [(p, r, q), (q, r, t)]
    # cap the root
    F += [(0, 1, 2), (0, 2, 3)]
    return np.array(V, float), np.array(F)


def build_flame(h=0.34, w=0.16, n=18):
    """a flame tongue: a teardrop sheet curling over at its tip, thick in the middle (root at the origin, up +y)"""
    V, F = [], []
    for i in range(n):
        s = i / (n - 1)
        y = s * h
        bend = 0.12 * h * s ** 2
        hw = w * 0.5 * math.sin(math.pi * min(1.0, 0.18 + s * 0.95)) * (1 - s) ** 0.35
        th = 0.03 * (1 - s)
        V += [(bend - hw, y, 0.0), (bend, y, th), (bend + hw, y, 0.0), (bend, y, -th)]
    for i in range(n - 1):
        a, b = i * 4, i * 4 + 4
        for k in range(4):
            p, q = a + k, a + (k + 1) % 4
            r, t = b + k, b + (k + 1) % 4
            F += [(p, r, q), (q, r, t)]
    F += [(0, 2, 1), (0, 3, 2)]
    return np.array(V, float), np.array(F)


# ============================================================================ export
def main():
    bpy = bl()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    col = bpy.context.scene.collection
    gmap, org, spans = set_word()
    dV, dF, lobes, boxes, width = build_dust(gmap, org, spans)
    wV, wF, wisps = build_wisps(boxes)
    uV, uF, up_boxes, px, drips = build_up(gmap, org, spans)
    up0, up1 = up_boxes[0][0], up_boxes[1][1]
    sun_c = [round((up0 + up1) * 0.5 + 0.02, 4), round(CAP * 0.52, 4), -0.42]
    sun_r = CAP * 0.69
    sV, sF = build_disc(sun_r)
    raV, raF = build_ray(0.85, 0.19, wave=0.0)
    rbV, rbF = build_ray(0.62, 0.15, wave=0.045, waves=2.0, ridge=0.035)
    fV, fF = build_flame()
    pieces = [('lg_dust', dV, dF, 'cloud'), ('lg_wisps', wV, wF, 'wisp'), ('lg_up', uV, uF, 'gold'), ('lg_disc', sV, sF, 'disc'),
              ('lg_ray_a', raV, raF, 'ray'), ('lg_ray_b', rbV, rbF, 'ray'), ('lg_flame', fV, fF, 'flame')]
    tris = {}
    for name, V, F, role in pieces:
        V, F = weld(np.asarray(V, float), np.asarray(F, int))
        me = mesh_from(name, to_b(V), F)
        me.shade_smooth()
        ob = bpy.data.objects.new(name, me)
        col.objects.link(ob)
        ob['role'] = role
        tris[name] = len(F)
    allx = np.concatenate([dV[:, 0], wV[:, 0], uV[:, 0], [sun_c[0] + sun_r + 1.0]])
    ally = np.concatenate([dV[:, 1], wV[:, 1], uV[:, 1], [sun_c[1] + sun_r + 1.0]])
    meta = dict(
        lobes=lobes, wisps=wisps, letters=boxes, up=up_boxes, drips=drips, px=round(px, 4), cap=CAP,
        sun=dict(c=sun_c, r=round(sun_r, 4), rayA=0.85, rayB=0.62, root=round(sun_r * 1.04, 4)),
        bounds=[round(float(allx.min()), 3), round(float(ally.min()), 3), round(float(allx.max()), 3), round(float(ally.max()), 3)],
        word=[boxes[0][0], round(float(up1), 4)],
        glyph=dict(o=[org[0] / PXU, org[1] / PXU], w=int(gmap.shape[1]), h=int(gmap.shape[0]), px=1 / PXU,
                   data=base64.b64encode(np.ascontiguousarray(gmap).tobytes()).decode('ascii')),
    )
    m = bpy.data.objects.new('lg_meta', None)
    col.objects.link(m)
    m['kit'] = json.dumps(meta)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_extras=True, export_lights=False, export_cameras=False,
                              export_animations=False, export_apply=False, export_materials='NONE', export_normals=True,
                              export_texcoords=False)
    print('tris', tris, 'total', sum(tris.values()))
    print('bounds', meta['bounds'], 'letters', boxes, 'up', up_boxes, 'sun', meta['sun'])
    print('wrote', OUT, os.path.getsize(OUT) // 1024, 'KB')


if __name__ == '__main__':
    if len(sys.argv) > 2 and sys.argv[1] == '--preview':
        preview(sys.argv[2])
    else:
        main()
