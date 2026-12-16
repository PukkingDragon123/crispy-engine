#!/usr/bin/env python3
"""THE TITLE LOGO (dustUP): "dust" sculpted out of billowing desert dust cloud, "UP" cast in molten sun gold in front
of a rising sun, built headless in Blender and exported as one glTF of named pieces (src/game/ui/Logo3D.ts reads
them by name, shades and animates them).

  python3 tools/blender/logo.py            -> public/models/ui/logo.glb

Units: the cloud letters' x-height is 1. Coordinates are given as the game sees them (x right, y up, z toward the
viewer); the export turns them back from Blender's z-up.

  lg_dust    the four cloud letters, one mesh: each letter a family of metaball puffs (a fat core along a hand-drawn
             stroke, cumulus billows heaped on its outer and upper side, cauliflower knobs on the billows, a few
             puffs bulging toward the viewer, streamers trailing downwind), fused, with a flattened cumulus base
  lg_wisps   dust wisps trailing downwind (-x) off the cloud: tapered, lumpy tendrils ending in a curled scroll
  lg_up      the molten U and P: Alagard letterforms with molten drips hanging off them, fused in a voxel remesh,
             softened and swollen so the pixel steps flow like poured metal
  lg_disc    the sun disc: a hammered dome, its edge a little uneven, a raised lip round it
  lg_ray_a   a long ray: a tapered blade with a raised ridge and a slight sway (root at the origin, pointing +x)
  lg_ray_b   a short wavy flame ray (root at the origin, pointing +x)
  lg_flame   a corona tongue: a curling flame lick (root at the origin, licking +y)
  lg_meta    an empty whose extras hold the layout (JSON): the puffs (for the billow and breath), the wisps' paths,
             the letters' boxes, the sun
"""
import os, sys, math, json

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, 'public', 'models', 'ui', 'logo.glb')
FONT = os.path.join(ROOT, 'src', 'assets', 'fonts', 'alagard.ttf')

RNG = np.random.default_rng(1977)
# a metaball of radius R (stiffness 2, threshold 0.6) stands 0.575 R from its centre
BALL = 0.575
STROKE = 0.2        # the cloud stroke's half width
GAP = 0.09          # between the cloud letters' puffs
CAP = 1.78          # the gold capitals' height
UP_GAP = 0.34       # between "dust" and "UP"
RES = 0.03          # metaball polygonisation step
DUST_KEEP = 0.22    # the cloud's share of its polygons kept (decimated: soft puffs need few)


def rnd(a, b):
    return float(RNG.uniform(a, b))


# ============================================================================ the strokes (x-height 1)
def arc(cx, cy, rx, ry, a0, a1, n=40):
    a = np.radians(np.linspace(a0, a1, n))
    return np.stack([cx + rx * np.cos(a), cy + ry * np.sin(a)], 1)


def line(p0, p1, n=12):
    t = np.linspace(0, 1, n)[:, None]
    return np.asarray(p0) * (1 - t) + np.asarray(p1) * t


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


# each letter: strokes (polyline, the counters it must keep open, which ends get a heaped cap)
LETTERS = {
    'd': [
        dict(p=arc(0.46, 0.5, 0.44, 0.47, 20, 340, 60), away=[(0.46, 0.5)], caps=()),
        dict(p=line((0.93, -0.02), (0.93, 1.6)), away=[(0.46, 0.5)], caps=(1,)),
    ],
    'u': [
        dict(p=np.vstack([line((0.03, 1.0), (0.03, 0.44), 8), arc(0.4, 0.44, 0.37, 0.44, 180, 360, 30)[1:]]), away=[(0.4, 0.66)], caps=(0,)),
        dict(p=line((0.78, 1.0), (0.78, -0.02)), away=[(0.4, 0.66)], caps=(0,)),
    ],
    's': [
        dict(p=spline([(0.71, 0.84), (0.52, 0.99), (0.27, 0.98), (0.07, 0.81), (0.13, 0.6), (0.37, 0.5), (0.6, 0.41), (0.72, 0.22),
                       (0.57, 0.03), (0.3, -0.01), (0.03, 0.15)], 90), away=[(0.47, 0.75), (0.27, 0.25)], caps=()),
    ],
    't': [
        dict(p=spline([(0.31, 1.44), (0.31, 0.9), (0.31, 0.36), (0.37, 0.1), (0.53, 0.0), (0.72, 0.08)], 50), away=[(0.6, 0.45)], caps=(0,)),
        dict(p=line((-0.02, 0.98), (0.74, 0.98)), away=[], caps=()),
    ],
}


def lobes_for(strokes):
    """the puffs of one letter: (x, y, z, r visual, kind) with kind 0 core, 1 billow, 2 knob, 3 front, 4 streamer"""
    L = []
    for st in strokes:
        P = resample(st['p'], 0.15)
        T = np.gradient(P, axis=0)
        T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-9
        N = np.stack([-T[:, 1], T[:, 0]], 1)
        for i, (p, n) in enumerate(zip(P, N)):
            # the outer side: away from the counters, else up
            if st['away']:
                c = min(st['away'], key=lambda q: np.hypot(*(p - q)))
                if np.dot(n, p - np.asarray(c)) < 0:
                    n = -n
                inner = np.hypot(*(p - np.asarray(c)))
            else:
                if n[1] < 0:
                    n = -n
                inner = 9
            L.append((p[0] + rnd(-0.015, 0.015), p[1] + rnd(-0.015, 0.015), rnd(-0.04, 0.04), STROKE * rnd(0.93, 1.08), 0))
            up = max(0.0, n[1])
            if RNG.random() < 0.3 + 0.55 * up:
                r = rnd(0.11, 0.165) * (1 + 0.35 * up)
                off = rnd(0.1, 0.15)
                c = p + n * off + np.array([-n[1], n[0]]) * rnd(-0.05, 0.05)
                L.append((c[0], c[1], rnd(-0.09, 0.07), r, 1))
                # cauliflower knobs on the sunny billows
                if up > 0.35 and RNG.random() < 0.65:
                    a = math.atan2(n[1], n[0]) + rnd(-0.8, 0.8)
                    k = c + np.array([math.cos(a), math.sin(a)]) * r * 0.82
                    L.append((k[0], k[1], rnd(-0.05, 0.08), rnd(0.055, 0.085), 2))
            if RNG.random() < 0.28:
                L.append((p[0] + n[0] * 0.04, p[1] + n[1] * 0.04, rnd(0.1, 0.14), rnd(0.1, 0.13), 3))
        for e in st['caps']:
            p = P[0] if e == 0 else P[-1]
            t = (P[0] - P[1]) if e == 0 else (P[-1] - P[-2])
            t /= np.linalg.norm(t) + 1e-9
            c = p + t * 0.07 + np.array([0, 0.05])
            L.append((c[0], c[1], rnd(-0.03, 0.04), STROKE * 1.12, 1))
            k = c + np.array([rnd(-0.12, 0.12), 0.16])
            L.append((k[0], k[1], rnd(-0.03, 0.06), rnd(0.075, 0.1), 2))
    return L


def streamers(L):
    """dust streaming off the letter's lower left, downwind"""
    A = np.array([l[:4] for l in L])
    low = A[A[:, 1] < 0.35]
    if not len(low):
        return []
    p = low[np.argmin(low[:, 0] - low[:, 1] * 0.5)]
    out = []
    for j in range(3):
        out.append((p[0] - 0.12 - j * 0.11, p[1] - 0.06 - j * 0.015, rnd(-0.02, 0.04), 0.14 - j * 0.035, 4))
    return out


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


# ============================================================================ the cloud word
def build_dust():
    word = []
    x = 0.0
    boxes = []
    for i, ch in enumerate('dust'):
        L = lobes_for(LETTERS[ch])
        L += streamers(L) if ch != 'd' else []
        A = np.array([l[:4] for l in L])
        lo = (A[:, 0] - A[:, 3] * 1.08).min()
        hi = (A[:, 0] + A[:, 3] * 1.08).max()
        dx = x - lo
        L = [(l[0] + dx, l[1], l[2], l[3], l[4]) for l in L]
        boxes.append([round(float(x), 4), round(float(hi + dx), 4)])
        word.append((ch, L))
        x = hi + dx + GAP
    width = x - GAP
    Vs, Fs, base = [], [], 0
    lobes = []
    for i, (ch, L) in enumerate(word):
        balls = []
        for l in L:
            stretch = 2.2 if l[4] == 4 else 1.0
            balls.append((l[0], l[1], l[2], l[3], stretch))
            lobes.append([round(l[0], 4), round(l[1], 4), round(l[2], 4), round(l[3] * (1.6 if l[4] == 4 else 1), 4), i, l[4]])
        V, F = metaballs('cl_' + ch, balls)
        V, F = decimate(V, F, DUST_KEEP, 'cld_' + ch)
        # a cumulus base: flat underneath
        low = V[:, 1] < -0.09
        V[low, 1] = -0.09 + (V[low, 1] + 0.09) * 0.35
        Vs.append(V)
        Fs.append(F + base)
        base += len(V)
    V, F = np.concatenate(Vs), np.concatenate(Fs)
    return V, F, lobes, boxes, width


# ============================================================================ wisps
def tube(path, radii, seg=10, flat=0.62, lump=0.0, seed=0):
    """a tapered tube along a 2D path (z = 0), its cross-section an upright ellipse (flattened toward the viewer)"""
    P = np.asarray(path, float)
    n = len(P)
    T = np.gradient(P, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-9
    N = np.stack([-T[:, 1], T[:, 0]], 1)
    V, F = [], []
    rng = np.random.default_rng(seed)
    bumps = rng.uniform(0, 2 * math.pi, 3)
    for i in range(n):
        s = i / (n - 1)
        r = radii[i] * (1 + lump * (0.5 * math.sin(s * 23 + bumps[0]) + 0.3 * math.sin(s * 41 + bumps[1])))
        for j in range(seg):
            a = 2 * math.pi * j / seg
            off = N[i] * math.cos(a) * r
            V.append((P[i, 0] + off[0], P[i, 1] + off[1], math.sin(a) * r * flat))
    for i in range(n - 1):
        for j in range(seg):
            a, b = i * seg + j, i * seg + (j + 1) % seg
            c, d = a + seg, b + seg
            F += [(a, c, b), (b, c, d)]
    # close both ends with a fan
    for end, rows in ((0, range(0, seg)), (n - 1, range((n - 1) * seg, n * seg))):
        ci = len(V)
        V.append((P[end, 0], P[end, 1], 0.0))
        rows = list(rows)
        for j in range(seg):
            a, b = rows[j], rows[(j + 1) % seg]
            F.append((ci, b, a) if end == 0 else (ci, a, b))
    return np.array(V), np.array(F)


def build_wisps(boxes):
    d0, d1 = boxes[0]
    u0, u1 = boxes[1]
    s0, s1 = boxes[2]
    t0, t1 = boxes[3]
    paths = [
        # off the d's belly: the longest, curling up at its end like a scroll
        dict(p=[(d0 + 0.18, 0.1), (d0 - 0.25, 0.0), (d0 - 0.7, 0.02), (d0 - 1.02, 0.14), (d0 - 1.14, 0.33), (d0 - 1.02, 0.46), (d0 - 0.88, 0.4), (d0 - 0.9, 0.3)], r0=0.13),
        # off the d's ascender, streaming back over the bowl
        dict(p=[(d1 - 0.2, 1.62), (d1 - 0.45, 1.7), (d1 - 0.8, 1.68), (d1 - 1.06, 1.56), (d1 - 1.1, 1.42), (d1 - 0.98, 1.37)], r0=0.1),
        # along the ground under the u and s
        dict(p=[(s0 + 0.25, -0.1), (s0 - 0.2, -0.17), (u0 + 0.35, -0.2), (u0 - 0.02, -0.14), (u0 - 0.12, -0.04), (u0 - 0.04, 0.02)], r0=0.085),
        # off the t's foot
        dict(p=[(t0 + 0.4, -0.08), (t0 + 0.05, -0.15), (s1 - 0.25, -0.16), (s1 - 0.42, -0.08), (s1 - 0.38, 0.0)], r0=0.075),
        # off the top of the t
        dict(p=[(t0 + 0.32, 1.5), (t0 + 0.1, 1.58), (t0 - 0.22, 1.55), (t0 - 0.34, 1.44), (t0 - 0.26, 1.38)], r0=0.07),
    ]
    Vs, Fs, base, meta = [], [], 0, []
    for k, w in enumerate(paths):
        P = spline(w['p'], 70)
        P = resample(P, 0.045)
        n = len(P)
        s = np.linspace(0, 1, n)
        radii = w['r0'] * (1 - s) ** 0.75 + 0.012
        V, F = tube(P, radii, seg=8, lump=0.12, seed=k)
        V[:, 2] += 0.02 - 0.03 * (k % 2)
        Vs.append(V)
        Fs.append(F + base)
        base += len(V)
        meta.append([[round(float(a), 4), round(float(b), 4)] for a, b in P[::2]] + [[round(float(P[-1, 0]), 4), round(float(P[-1, 1]), 4)]])
    return np.concatenate(Vs), np.concatenate(Fs), meta


# ============================================================================ the molten capitals
def build_up(x0):
    bpy = bl()
    font = bpy.data.fonts.load(FONT)
    px = CAP / 11.0          # Alagard's pixel at this size (the capitals stand 11 pixels)
    em = px * 15.0
    out_V, out_F, base = [], [], 0
    boxes, drip_meta = [], []
    x = x0
    for li, ch in enumerate('UP'):
        cu = bpy.data.curves.new('tx_' + ch, 'FONT')
        cu.body = ch
        cu.font = font
        cu.size = em
        cu.extrude = 0.11
        cu.bevel_depth = 0.02
        cu.bevel_resolution = 1
        ob = link(bpy.data.objects.new('tx_' + ch, cu))
        me = evaluated_mesh(ob, 'txm_' + ch)
        bpy.data.objects.remove(ob)
        V, F = mesh_arrays(me)        # text space: x right, y up, z toward the viewer: the game's frame already
        lo, hi = V.min(0), V.max(0)
        V[:, 0] += x - lo[0]
        V[:, 1] -= lo[1]
        w = hi[0] - lo[0]
        # molten drips hanging off the bottom
        drips = []
        if ch == 'U':
            drips = [(x + px * 1.0, 0.0, 0.32, 0.075), (x + w - px * 1.2, 0.0, 0.22, 0.062), (x + w * 0.5 - px * 0.3, 0.0, 0.14, 0.055)]
        else:
            drips = [(x + px * 1.1, 0.0, 0.36, 0.08), (x + px * 2.2, 0.0, 0.16, 0.05)]
        balls = []
        for (dx, dy, ln, r) in drips:
            drip_meta.append([round(float(dx), 4), round(float(ln + r), 4)])
            balls += [(dx, dy + 0.06, 0.0, r * 1.25), (dx, dy - ln * 0.35, 0.0, r * 0.72), (dx, dy - ln * 0.7, 0.0, r * 0.8), (dx, dy - ln, 0.01, r * 1.08)]
        DV, DF = metaballs('drip_' + ch, balls)
        V2 = np.concatenate([V, DV])
        F2 = np.concatenate([F, DF + len(V)])
        me2 = mesh_from('up_' + ch, to_b(V2), F2)
        # fuse, then let it flow: the pixel steps melt into poured metal, a little swollen
        me3 = modded(me2, [
            ('REMESH', dict(mode='VOXEL', voxel_size=0.022)),
            ('SMOOTH', dict(factor=0.75, iterations=14)),
            ('DISPLACE', dict(mid_level=0.0, strength=0.028)),
            ('DECIMATE', dict(ratio=0.16)),
        ], 'upm_' + ch)
        V3, F3 = mesh_arrays(me3)
        V3 = from_b(V3)
        out_V.append(V3)
        out_F.append(F3 + base)
        base += len(V3)
        boxes.append([round(float(V3[:, 0].min()), 4), round(float(V3[:, 0].max()), 4)])
        x = x + w + px * 1.3
    return np.concatenate(out_V), np.concatenate(out_F), boxes, px, drip_meta


# ============================================================================ the sun
def build_disc(R):
    """a hammered dome, the edge a touch uneven, a raised lip just inside it (centre at the origin, facing +z)"""
    na, nr = 72, 16
    V, F = [], []
    V.append((0, 0, 0.16))
    rng = np.random.default_rng(7)
    ph = rng.uniform(0, 6.28, 4)
    for i in range(1, nr + 1):
        t = i / nr
        for j in range(na):
            a = 2 * math.pi * j / na
            edge = 1 + 0.012 * math.sin(a * 5 + ph[0]) + 0.008 * math.sin(a * 11 + ph[1])
            r = R * t * edge
            # the dome, a hammered dimpling, and the lip
            z = 0.16 * math.sqrt(max(0.0, 1 - t * t)) ** 0.8
            z += 0.012 * math.sin(a * 9 + t * 14 + ph[2]) * math.sin(t * 9) * (t < 0.86)
            z += 0.05 * math.exp(-((t - 0.9) / 0.045) ** 2)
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
    dV, dF, lobes, boxes, width = build_dust()
    wV, wF, wisps = build_wisps(boxes)
    uV, uF, up_boxes, px, drips = build_up(width + UP_GAP)
    up0, up1 = up_boxes[0][0], up_boxes[1][1]
    sun_c = [round((up0 + up1) * 0.5 + 0.02, 4), round(CAP * 0.54, 4), -0.42]
    sun_r = CAP * 0.6
    sV, sF = build_disc(sun_r)
    raV, raF = build_ray(0.95, 0.19, wave=0.0)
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
        sun=dict(c=sun_c, r=round(sun_r, 4), rayA=0.95, rayB=0.62, root=round(sun_r * 1.04, 4)),
        bounds=[round(float(allx.min()), 3), round(float(ally.min()), 3), round(float(allx.max()), 3), round(float(ally.max()), 3)],
        word=[0.0, round(float(up1), 4)],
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
    main()
