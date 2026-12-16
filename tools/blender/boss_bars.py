#!/usr/bin/env python3.13
"""THE BOSS BARS (dustUP): one hand-made health bar per boss family, carved headless in Blender and exported as one
glTF of named pieces (src/game/ui/BossBar3D.ts reads it by those names and assembles a bar per boss).

  python3.13 tools/blender/boss_bars.py          -> public/models/ui/boss_bars.glb

Reuses the UI kit's painters, atlas and geometry kit (tools/blender/ui_kit.py, itself on bazaar_set.py), with its
own atlas: crisp, limited-palette pixel art at 256 texels a metre (ink lines, hatching, worn highlights).

The pieces (kit metres, x right, y up, the face toward +z):
  bb_<fam>_m        a body segment 0.2 long (x 0..0.2, centred on y = 0): two moulded rails round the glass tube's
                    channel (a rope or bead torus, an inlay band of cells or rivets, a lip over the glass), a dark
                    floor behind the glass. The same shape for every family, dressed in the family's materials
                    (and teeth on the lips for the crocodile, thorns on the rails for the lizard, rivets for iron)
  bb_<fam>_medal    the portrait medallion at the bar's left end (centred on its origin): a turned ring round the
                    portrait well and the family's crest round it
  bb_<fam>_cap      the bar's right end (origin at the body's end): a collar and the family's finial
  bb_<fam>_seal     a phase seal clamped across the tube (centred on its threshold): a band and a lozenge stone
  bb_<fam>_stub     what a shattered seal leaves on the rails
  bb_meta           an empty whose extras hold the dimensions and each piece's bounds (JSON)
Families: sun (Ra), moon (Khonsu), cobra (Cleopatra), croc (Sebek), set (Sethos), sphinx, iron (the Ironclad and
the warship), cave (the Olm), thorn (Thornback), oasis (the Oasis King), mini (the minibosses, a smaller bar).
"""
import sys, os, math, time, json, tempfile, shutil

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import ui_kit as U  # noqa: E402
import bazaar_set as B  # noqa: E402
from bazaar_set import hsh, vn, fbm, ramp, at, obj  # noqa: E402
from ui_kit import K, put, pal, grid, slab, rail, zlathe, tube2, gem, stud, offset_poly, signed_area, petal, wing  # noqa: E402

OUT = os.path.join(U.ROOT, 'public', 'models', 'ui', 'boss_bars.glb')

# a smaller atlas than the kit's (the UVs are laid out against these)
U.AW, U.AH = 512, 512
U.ATL = np.zeros((U.AH, U.AW, 3), np.uint8)
U.ATL[:] = (96, 64, 40)
U.AMR = np.zeros((U.AH, U.AW, 3), np.uint8)
U.AMR[..., 1] = 205
U.AGL = np.zeros((U.AH, U.AW, 3), np.uint8)

GILTC, BRASSC, IRONC, STONE, ENAMEL, DARK, CLOTH, LEATHC = U.GILTC, U.BRASSC, U.IRONC, U.STONE, U.ENAMEL, U.DARK, U.CLOTH, U.LEATHC

SILVER = ramp(0x121420, 0x2a2e3c, 0x464c60, 0x6a7288, 0x96a0b6, 0xc6ccdc, 0xf6f8ff)
BRONZE = ramp(0x0e1208, 0x1e2a14, 0x32441e, 0x4c622a, 0x6e8236, 0x98a24a, 0xc8c674)
VERD = ramp(0x0c2620, 0x1a5446, 0x328a6e, 0x5cb898)
GRAN = ramp(0x180604, 0x36100a, 0x5c1a12, 0x80281a, 0xa23c26, 0xc05a3a, 0xe08a66)
PALE = ramp(0x2e2a34, 0x524e5a, 0x7a7682, 0xa09ca6, 0xc2bec4, 0xdcd8dc, 0xf4f2f2)
CRYST = ramp(0x0e1636, 0x1a346a, 0x2a5ea4, 0x4494d0, 0x76c6ec, 0xb2eafa, 0xf0fcff)
HORN = ramp(0x160c06, 0x362010, 0x5a3a1e, 0x845c32, 0xac8450, 0xd0ae78, 0xf0dcac)
HIDE = ramp(0x1a0c06, 0x3a1c0c, 0x603416, 0x885022, 0xaa6e34, 0xc8904c, 0xe4b46c)
PEARL = ramp(0x464a5e, 0x70768e, 0x9aa2ba, 0xbec6da, 0xdadeee, 0xeef0f8, 0xffffff)
LOTUS = ramp(0x48182a, 0x782c46, 0xa64864, 0xca6c88, 0xe494aa, 0xf4bccc, 0xfde6ec)
MOLT = ramp(0x2a0a02, 0x6a2006, 0xb0480c, 0xe8801c, 0xffb83a, 0xffe07a, 0xfff6cc)
EMBERS = np.array([[0, 0, 0], [110, 22, 2], [200, 70, 8], [255, 140, 30], [255, 210, 90]], np.uint8)


# =============================================================================== textures (32-texel tiles)
def pt_metal2(T, seed, P, cls, stipple=True):
    """polished metal: soft mottling, diagonal burnish streaks, a few dark pits"""
    tx, ty = grid(T, T)
    n = fbm(tx, ty, 8, seed, 3, T, T)
    t = 3 + (n > 0.58).astype(int) - (n < 0.4).astype(int)
    if stipple:
        st = (((tx * 2 + ty) % 13) == 0) & (vn(tx, ty, 8, 8, seed + 3, T, T) > 0.5)
        t += st.astype(int) * 2
    t -= (hsh(tx, ty, seed + 4) < 0.03).astype(int) * 2
    return pal(P, np.clip(t, 1, 6)), np.full((T, T), cls)


def pt_rope_of(T, seed, P, cls):
    tx, ty = grid(T, T)
    t = np.choose((tx + ty * 2) % 8, [1, 6, 5, 5, 4, 4, 3, 2])
    t -= (hsh(tx, ty, seed) < 0.04).astype(int)
    return pal(P, t), np.full((T, T), cls)


def pt_molten(T, seed):
    """gold cooling over a molten core: dark crust plates, glowing veins between them"""
    tx, ty = grid(T, T)
    n = fbm(tx, ty, 8, seed, 3, T, T)
    v = np.abs(vn(tx, ty, 7, 7, seed + 1, T, T) - 0.5)
    vein = v < 0.05
    t = 3 + (n > 0.6).astype(int) - (n < 0.38).astype(int)
    t += ((((tx * 2 + ty) % 11) == 0) & (n > 0.5)).astype(int) * 2
    rgb = pal(U.GILT, np.clip(t, 1, 6))
    cls = np.full((T, T), GILTC)
    glow = np.zeros((T, T, 3), np.uint8)
    rgb[vein] = pal(MOLT, 4 + (v[vein] < 0.025).astype(int))
    glow[vein] = EMBERS[3 + (v[vein] < 0.025).astype(int)]
    edge = (v >= 0.05) & (v < 0.08)
    rgb[edge] = MOLT[1]
    cls[vein | edge] = U.DARK
    return rgb, cls, glow


def pt_scales(T, seed):
    """crocodile scutes in green bronze: rows of rounded plates, verdigris in the seams"""
    tx, ty = grid(T, T)
    row = ty // 6
    x = (tx + (row % 2) * 4) % 8
    y = ty % 6
    d = np.hypot((x - 3.5) / 4.2, (y - 1.0) / 5.0)
    t = 4 - (y >= 4).astype(int) - (y >= 5).astype(int) + ((x < 3) & (y < 3)).astype(int)
    t += (fbm(tx, ty, 6, seed, 2, T, T) > 0.62).astype(int)
    rgb = pal(BRONZE, np.clip(t, 1, 6))
    cls = np.full((T, T), BRASSC)
    seam = (y == 5) | (x == 0) | (d > 1.05)
    rgb[seam] = BRONZE[0]
    cls[seam] = DARK
    vg = seam & (fbm(tx, ty, 5, seed + 3, 2, T, T) > 0.5)
    rgb[vg] = VERD[1 + (hsh(tx, ty, seed + 4) < 0.4).astype(int)][vg]
    return rgb, cls


def pt_granite(T, seed):
    tx, ty = grid(T, T)
    n = fbm(tx, ty, 6, seed, 3, T, T)
    t = 3 + (n > 0.6).astype(int) - (n < 0.36).astype(int)
    rgb = pal(GRAN, t)
    h = hsh(tx, ty, seed + 1)
    rgb[h < 0.09] = (24, 10, 8)
    rgb[(h > 0.93) & (h < 0.97)] = (236, 200, 176)
    rgb[h >= 0.985] = (250, 236, 222)
    return rgb, np.full((T, T), STONE)


def pt_stone2(T, seed, P):
    tx, ty = grid(T, T)
    n = fbm(tx, ty, 8, seed, 3, T, T)
    t = 4 + (n > 0.6).astype(int) - (n < 0.38).astype(int)
    ch = (((tx + ty * 2) % 7) == 0) & (vn(tx, ty, 6, 6, seed + 1, T, T) > 0.55)
    t -= ch.astype(int)
    t -= (hsh(tx, ty, seed + 2) < 0.04).astype(int) * 2
    return pal(P, np.clip(t, 0, 6)), np.full((T, T), STONE)


def pt_nemes(T, seed):
    """the sphinx's nemes cut in sandstone: gold and lapis stripes, the paint flaking off the stone"""
    tx, ty = grid(T, T)
    band = (ty // 4) % 2
    n = fbm(tx, ty, 6, seed, 3, T, T)
    t = 4 + (n > 0.6).astype(int) - (n < 0.38).astype(int)
    rgb = pal(U.SAND, t)
    lap = band == 1
    rgb[lap] = pal(U.LAPIS, np.clip(t - 1, 1, 5))[lap]
    gold = (band == 0) & (n > 0.42)
    rgb[gold] = pal(U.SAND, np.clip(t + 1, 1, 6))[gold]
    rgb[(ty % 4) == 0] = U.SAND[1]
    flake = fbm(tx, ty, 5, seed + 2, 2, T, T) > 0.64
    rgb[flake] = pal(U.SAND, np.clip(t - 1, 1, 5))[flake]
    return rgb, np.full((T, T), STONE)


def pt_hide(T, seed):
    """thorny-devil hide: knobbed tubercles, dark rims, sandy and rust blotches"""
    tx, ty = grid(T, T)
    row = ty // 5
    x = (tx + (row % 2) * 3) % 6
    y = ty % 5
    d = np.hypot(x - 2.5, y - 2.0)
    t = 3 + (d < 1.6).astype(int) + ((d < 1.0) & (x < 3) & (y < 2)).astype(int) - (d > 2.3).astype(int)
    bl = fbm(tx, ty, 8, seed, 3, T, T)
    t += (bl > 0.6).astype(int)
    rgb = pal(HIDE, np.clip(t, 0, 6))
    return rgb, np.full((T, T), LEATHC)


def pt_horn(T, seed):
    tx, ty = grid(T, T)
    s = fbm(tx * 0.25, ty, 4, seed, 3, W=T * 0.25)
    t = 4 + (s > 0.6).astype(int) - (s < 0.38).astype(int) - (((ty + (s * 5).astype(int)) % 6) == 0).astype(int)
    return pal(HORN, np.clip(t, 1, 6)), np.full((T, T), U.ENAMEL)


def pt_crystal(T, seed):
    tx, ty = grid(T, T)
    n = fbm(tx, ty, 8, seed, 3, T, T)
    t = 3 + (n > 0.58).astype(int) - (n < 0.38).astype(int)
    facet = (((tx + ty) % 9) == 0) | (((tx - ty) % 13) == 0)
    t[facet] += 2
    t += (hsh(tx, ty, seed + 2) < 0.02).astype(int) * 2
    rgb = pal(CRYST, np.clip(t, 1, 6))
    glow = (pal(CRYST, np.clip(t - 1, 0, 6)).astype(np.float32) * 0.22).astype(np.uint8)
    return rgb, np.full((T, T), ENAMEL), glow


def paint_all():
    tiles = (
        ('gilt', lambda: U.pt_metal(32, 7, 'gilt')), ('brass', lambda: U.pt_metal(32, 5, 'brass')), ('iron', lambda: U.pt_metal(32, 3, 'iron')),
        ('gilt_rope', lambda: U.pt_gilt_rope(32, 26)), ('rope', lambda: U.pt_rope(32, 16)), ('stone', lambda: U.pt_stone(32, 15)),
        ('lapis', lambda: U.pt_enamel(32, 17, U.LAPIS)), ('carn', lambda: U.pt_enamel(32, 22, U.CARN)), ('turq', lambda: U.pt_enamel(32, 23, U.TURQ)),
        ('onyx', lambda: U.pt_enamel(32, 24, U.ONYX)), ('ivory', lambda: U.pt_enamel(32, 25, U.IVORY)),
        ('silver', lambda: pt_metal2(32, 41, SILVER, BRASSC)), ('silver_rope', lambda: pt_rope_of(32, 42, SILVER, BRASSC)),
        ('bronze', lambda: pt_metal2(32, 43, BRONZE, BRASSC)), ('scales', lambda: pt_scales(32, 44)), ('granite', lambda: pt_granite(32, 45)),
        ('pale', lambda: pt_stone2(32, 46, PALE)), ('nemes', lambda: pt_nemes(32, 47)), ('hide', lambda: pt_hide(32, 48)),
        ('horn', lambda: pt_horn(32, 49)), ('pearl', lambda: U.pt_enamel(32, 50, PEARL)), ('lotus', lambda: U.pt_enamel(32, 51, LOTUS)),
        ('blood', lambda: U.pt_enamel(32, 52, U.RED)), ('brass_rope', lambda: pt_rope_of(32, 53, U.BRASS, BRASSC)),
        ('horn_rope', lambda: pt_rope_of(32, 54, HORN, U.ENAMEL)), ('pale_rope', lambda: pt_rope_of(32, 55, PALE, STONE)),
    )
    for nm, fn in tiles:
        rgb, cls = fn()
        put(nm, rgb, cls, 'tile')
    rgb, cls, gl = pt_molten(32, 60)
    put('molten', rgb, cls, 'tile', glow=gl)
    rgb, cls, gl = pt_crystal(32, 61)
    put('crystal', rgb, cls, 'tile', glow=gl)
    # the stand-in fills the kit's assembler expects (no piece uses them)
    for nm in ('parch', 'papyrus'):
        U.FILLS[nm] = (np.full((8, 8, 3), 200, np.uint8), 8)


# =============================================================================== the families' materials
# rope: the outer torus; rail: the mouldings; band: the inlay band's ground; cells: its inlays (alternating);
# gem: the stones; floor: behind the glass; seal: the seal stones
FAM = {
    'sun': dict(rope='gilt_rope', rail='gilt', band='gilt', cells=('carn', 'molten'), gem='carn', floor='onyx', seal='molten', lip='molten'),
    'moon': dict(rope='silver_rope', rail='silver', band='silver', cells=('lapis', 'pearl'), gem='pearl', floor='onyx', seal='lapis', lip='silver'),
    'cobra': dict(rope='gilt_rope', rail='gilt', band='gilt', cells=('lapis', 'carn'), gem='turq', floor='onyx', seal='carn', lip='gilt'),
    'croc': dict(rope='bronze', rail='bronze', band='scales', cells=None, gem='carn', floor='onyx', seal='turq', lip='bronze', teeth=True),
    'set': dict(rope='gilt_rope', rail='granite', band='granite', cells=('onyx', 'gilt'), gem='carn', floor='onyx', seal='blood', lip='gilt'),
    'sphinx': dict(rope='stone', rail='stone', band='nemes', cells=None, gem='lapis', floor='onyx', seal='lapis', lip='stone'),
    'iron': dict(rope='rope', rail='iron', band='iron', cells=None, gem='brass', floor='onyx', seal='brass', lip='brass', rivets=True),
    'cave': dict(rope='pale_rope', rail='pale', band='pale', cells=('crystal', 'pale'), gem='crystal', floor='onyx', seal='crystal', lip='pale'),
    'thorn': dict(rope='horn_rope', rail='hide', band='hide', cells=None, gem='blood', floor='onyx', seal='blood', lip='horn', thorns=True),
    'oasis': dict(rope='gilt_rope', rail='stone', band='turq', cells=('turq', 'lotus'), gem='turq', floor='onyx', seal='turq', lip='gilt'),
    'mini': dict(rope='brass_rope', rail='iron', band='iron', cells=None, gem='brass', floor='onyx', seal='carn', lip='brass', rivets=True),
    # the HUD's bounty rail (not a boss): a carved gilt plank, the sheriff's star pinned on its medallion
    'star': dict(rope='gilt_rope', rail='gilt', band='brass', cells=('lapis', 'carn'), gem='carn', floor='onyx', seal='carn', lip='gilt'),
}

# dimensions (kit metres)
H = 0.078  # the body's outer half height
TH = 0.04  # the glass channel's half height
S = 0.2  # a body segment
PR = 0.1  # the portrait's radius
MR = 0.13  # the medallion ring's outer radius
LIP = [(0.014, 0.015), (0.022, 0.015), (0.023, 0.02), (0.027, 0.026), (0.032, 0.028), (0.036, 0.024), (0.038, 0.016), (0.038, 0.004)]
ROPE = [(0.0, 0.0), (0.0, 0.012), (0.002, 0.02), (0.007, 0.025), (0.012, 0.021), (0.014, 0.015)]


def poly(pts):
    P = np.asarray(pts, float)
    return P if signed_area(P) > 0 else P[::-1]


def cone(base, tip, r0, mp, n=6, bend=(0.0, 0.0, 0.0), k=5):
    """a tapered horn / thorn / tooth from base to tip, bowed a little (bend: the mid point's offset)"""
    base, tip, bend = np.asarray(base, float), np.asarray(tip, float), np.asarray(bend, float)
    pts = [base + (tip - base) * u + bend * math.sin(math.pi * u) for u in np.linspace(0, 1, k)]
    rr = [r0 * (1 - u) ** 0.85 + 0.0004 for u in np.linspace(0, 1, k)]
    tube2(pts, np.array(rr), mp, n=n, caps=(True, False))


def crystal(base, tip, r, mp, seed=0):
    """a hexagonal crystal: a prism with a pointed termination, a little skewed"""
    base, tip = np.asarray(base, float), np.asarray(tip, float)
    d = tip - base
    L = float(np.linalg.norm(d))
    P = [base, base + d * 0.7, tip]
    prof = B.circle(1.0, 6, ph=hsh(seed, 1, 3) * 1.0)
    rings, T_, N_, B_ = B.sweep(np.array(P), prof, (0, 0, 1), [r, r * 0.92, 0.0005])
    V, F, UV, c0, c1 = B.loft(rings)
    B.emit(V, F, UV, mp)
    B.emit(V, [c0], [B.planar(V, c0, P[0], N_[0], B_[0])], mp)
    return L


# =============================================================================== the body
def body_seg(fam):
    M = FAM[fam]
    with obj('bb_%s_m' % fam, extras=dict(role='body', fam=fam)):
        # the floor behind the glass
        slab([(0.0, -TH - 0.004), (S, -TH - 0.004), (S, TH + 0.004), (0.0, TH + 0.004)], -0.006, 0.002, K(M['floor']), bev=0.0)
        for sg in (1, -1):
            y = sg * H
            P = [(0.0, y), (S, y)] if sg > 0 else [(S, y), (0.0, y)]
            rail(P, ROPE, K(M['rope']))
            rail(P, LIP, K(M['lip'] if M.get('lip') else M['rail']))
            # the inlay band (s 0.0145 .. 0.0215 in from the edge)
            yb = sg * (H - 0.018)
            if M.get('cells'):
                n = 10
                for i in range(n):
                    a, b = i * S / n + 0.0016, (i + 1) * S / n - 0.0016
                    if i == 0:
                        continue
                    slab([(a, yb - 0.0032), (b, yb - 0.0032), (b, yb + 0.0032), (a, yb + 0.0032)], 0.013, 0.0188, K(M['cells'][(i + (sg > 0)) % 2]), bev=0.0007)
                gem((0.0, yb, 0.0135), 0.0052, M['gem'])
            elif M.get('rivets'):
                for i in range(5):
                    stud((i * S / 5 + S / 10, yb, 0.0135), r=0.0042, h=0.0042, mp=K(M['gem']), n=8)
                gem((0.0, yb, 0.0135), 0.0048, M['gem'])
            else:
                gem((0.0, yb, 0.0135), 0.0052, M['gem'])
            if M.get('teeth'):
                # crocodile teeth biting down over the glass, each its own size and lean
                for i in range(9):
                    x = i * S / 9 + S / 18
                    j = float(hsh(i, sg + 3, 77))
                    L = 0.009 + 0.006 * j
                    w = 0.0036 + 0.0014 * j
                    lean = (float(hsh(i, sg, 78)) - 0.5) * 0.004
                    ys = sg * (TH + 0.002)
                    slab(poly([(x - w, ys), (x + w, ys), (x + lean + w * 0.25, ys - sg * L * 0.7), (x + lean, ys - sg * L)]), 0.012, 0.0185, K('ivory'), bev=0.0012)
            if M.get('thorns'):
                for i in range(4):
                    x = i * S / 4 + S / 8 + (float(hsh(i, sg, 80)) - 0.5) * 0.02
                    j = float(hsh(i, sg, 81))
                    cone((x, sg * (H - 0.006), 0.012), (x + 0.012 + 0.006 * j, sg * (H + 0.016 + 0.01 * j), 0.006), 0.0062, K('horn'), n=5,
                         bend=(-0.003, sg * 0.002, 0.003))


# =============================================================================== the medallions (the crests)
def medal_ring(M, bezel=None):
    """the portrait well and the turned ring round it (outer to inner, so the faces look at the viewer)"""
    slab(B.circle(PR + 0.006, 40), -0.006, 0.0, K(M['floor']), bev=0.0)
    zlathe((0.0, 0.0, 0.0), [(MR, 0.0), (MR, 0.012), (MR - 0.002, 0.02), (MR - 0.007, 0.026), (MR - 0.012, 0.024), (MR - 0.015, 0.019)], K(M['rope']), n=48)
    zlathe((0.0, 0.0, 0.0), [(MR - 0.015, 0.019), (MR - 0.017, 0.021), (PR + 0.012, 0.021), (PR + 0.009, 0.025), (PR + 0.004, 0.024), (PR + 0.001, 0.016),
                             (PR, 0.003)], K(bezel or M['lip']), n=48)


def ring_gems(M, n, r, skip=None, mat=None):
    for i in range(n):
        a = math.pi / 2 + i * 2 * math.pi / n
        if skip and skip(a):
            continue
        gem((math.cos(a) * r, math.sin(a) * r, 0.021), 0.0052, mat or M['gem'])


def right_side(a):
    a = (a + math.pi) % (2 * math.pi) - math.pi
    return abs(a) < math.radians(38)


def medal_sun():
    M = FAM['sun']
    with obj('bb_sun_medal', extras=dict(role='medal', fam='sun')):
        medal_ring(M)
        # sun rays behind the disc, long and short, molten at the core
        for i in range(20):
            a = math.pi / 2 + i * 2 * math.pi / 20
            if right_side(a):
                continue
            L = 0.192 if i % 2 == 0 else 0.162
            w = 0.017 if i % 2 == 0 else 0.012
            c, s_ = math.cos(a), math.sin(a)
            nx, ny = -s_, c
            r0 = MR - 0.012
            pts = [(c * r0 + nx * w, s_ * r0 + ny * w), (c * (L * 0.82) + nx * w * 0.42, s_ * (L * 0.82) + ny * w * 0.42), (c * L, s_ * L),
                   (c * (L * 0.82) - nx * w * 0.42, s_ * (L * 0.82) - ny * w * 0.42), (c * r0 - nx * w, s_ * r0 - ny * w)]
            slab(poly(pts), -0.012, -0.002 + (0.004 if i % 2 == 0 else 0.0), K('gilt' if i % 2 else 'molten'), bev=0.002)
            tube2([(c * (r0 + 0.006), s_ * (r0 + 0.006), 0.0), (c * (L * 0.86), s_ * (L * 0.86), -0.004)], np.array([0.0028, 0.0009]), K('gilt'), n=4)
        # the falcon's wings swept back from behind the disc
        for sg in (1, -1):
            with at((-0.03, sg * 0.05, -0.016), roll=-sg * 0.5):
                with at((0.0, 0.0, 0.0), sc=(-1.0, sg * 1.0, 1.0)):
                    wing()
        # a crown of the sun on the disc's brow: a small uraeus with a molten disc
        with at((0.0, MR - 0.004, 0.01)):
            zlathe((0.0, 0.016, 0.0), [(0.017, 0.0), (0.017, 0.004), (0.015, 0.008), (0.0, 0.011)], K('molten'), n=20)
            zlathe((0.0, 0.016, 0.0), [(0.021, -0.002), (0.021, 0.003), (0.017, 0.006)], K('gilt_rope'), n=20, caps=(False, False))


def medal_moon():
    M = FAM['moon']
    with obj('bb_moon_medal', extras=dict(role='medal', fam='moon')):
        medal_ring(M)
        ring_gems(M, 6, MR - 0.0075, skip=right_side, mat='lapis')
        # the crescent cradling the portrait from the left, a lapis inlay along it
        ri, tip = MR + 0.004, math.radians(68)
        tp = np.array([math.cos(tip), math.sin(tip)]) * ri
        cx = -0.042
        ro = float(np.hypot(tp[0] - cx, tp[1]))
        a0 = math.atan2(tp[1], tp[0] - cx)
        outer = [(cx + math.cos(a) * ro, math.sin(a) * ro) for a in np.linspace(a0, 2 * math.pi - a0, 30)]
        inner = [(math.cos(a) * ri, math.sin(a) * ri) for a in np.linspace(2 * math.pi - tip, tip, 30)]
        cres = poly(outer + inner[1:-1])
        slab(cres, -0.012, 0.01, K('silver'), bev=0.004)
        inl = [(cx + math.cos(a) * (ro - 0.012), math.sin(a) * (ro - 0.012)) for a in np.linspace(a0 + 0.22, 2 * math.pi - a0 - 0.22, 24)]
        inl += [(math.cos(a) * (ri + 0.01), math.sin(a) * (ri + 0.01)) for a in np.linspace(2 * math.pi - tip - 0.12, tip + 0.12, 24)]
        slab(poly(inl), 0.006, 0.0125, K('lapis'), bev=0.0012)
        for k, a in enumerate(np.linspace(a0 + 0.5, 2 * math.pi - a0 - 0.5, 5)):
            gem((cx + math.cos(a) * (ro - 0.0185), math.sin(a) * (ro - 0.0185), 0.011), 0.004, 'pearl')
        # stars of the night he wanders
        for (x, y, r) in ((-0.17, 0.15, 0.024), (-0.22, 0.04, 0.016), (-0.2, -0.13, 0.02), (-0.11, 0.2, 0.013)):
            pts = []
            for i in range(8):
                a = i * math.pi / 4 + 0.2
                rr = r if i % 2 == 0 else r * 0.32
                pts.append((x + math.cos(a) * rr, y + math.sin(a) * rr))
            slab(poly(pts), -0.004, 0.006, K('silver'), bev=0.0018)
            gem((x, y, 0.0055), r * 0.22, 'pearl')


def medal_cobra():
    M = FAM['cobra']
    with obj('bb_cobra_medal', extras=dict(role='medal', fam='cobra')):
        medal_ring(M, bezel='lapis')
        ring_gems(M, 8, MR - 0.0075, skip=right_side, mat='carn')
        # the uraeus: the body rises behind the disc from a coil below, the hood spreads over its brow
        body = [(-0.05, -0.16, -0.012), (-0.13, -0.15, -0.012), (-0.17, -0.07, -0.012), (-0.155, 0.04, -0.012), (-0.11, 0.12, -0.01), (-0.05, 0.165, -0.008)]
        tube2(body, np.array([0.011, 0.016, 0.019, 0.02, 0.019, 0.017]), K('gilt'), n=8)
        coil = [(-0.05 + math.cos(a) * r, -0.19 + math.sin(a) * r * 0.55, -0.014) for a, r in zip(np.linspace(0.3, 4.6, 14), np.linspace(0.05, 0.02, 14))]
        tube2(coil, np.linspace(0.011, 0.004, 14), K('gilt'), n=6)
        hood = poly([(0.0, 0.11), (0.06, 0.125), (0.085, 0.17), (0.07, 0.22), (0.03, 0.245), (0.0, 0.25), (-0.03, 0.245), (-0.07, 0.22), (-0.085, 0.17),
                     (-0.06, 0.125)])
        with at((-0.03, 0.0, 0.0)):
            slab(hood, -0.008, 0.012, K('gilt'), bev=0.003)
            # the hood's inlay: lapis wings either side of a carnelian spine, gilt cells between
            for sg in (1, -1):
                for j, (y0, y1) in enumerate(((0.135, 0.16), (0.163, 0.188), (0.191, 0.214), (0.217, 0.236))):
                    w0 = 0.072 - abs(j - 1) * 0.008
                    cell = [(sg * 0.012, y0), (sg * w0, y0 + 0.004), (sg * (w0 - 0.006), y1), (sg * 0.012, y1)]
                    slab(poly(cell), 0.009, 0.0145, K('lapis' if j % 2 == 0 else 'turq'), bev=0.0008)
            slab(poly([(-0.008, 0.13), (0.008, 0.13), (0.006, 0.24), (-0.006, 0.24)]), 0.009, 0.016, K('carn'), bev=0.001)
            # the head over the hood's crown: a gilt dome, modelled eyes
            zlathe((0.0, 0.252, 0.006), [(0.022, 0.0), (0.021, 0.006), (0.016, 0.011), (0.008, 0.014), (0.0, 0.015)], K('gilt'), n=16)
            for sg in (1, -1):
                gem((sg * 0.009, 0.256, 0.017), 0.0032, 'carn')


def medal_croc():
    M = FAM['croc']
    with obj('bb_croc_medal', extras=dict(role='medal', fam='croc')):
        medal_ring(M, bezel='bronze')
        # Sebek holds the portrait in his jaws: the head behind on the left, the jaws closing round it
        skull = poly([(-0.2, 0.12), (-0.14, 0.15), (-0.06, 0.15), (-0.02, 0.13), (-0.02, -0.13), (-0.06, -0.15), (-0.14, -0.15), (-0.2, -0.12), (-0.225, 0.0)])
        slab(skull, -0.02, -0.004, K('scales'), bev=0.004)
        for sg in (1, -1):
            jaw = [(-0.13, sg * 0.105), (-0.02, sg * 0.118), (0.06, sg * 0.118), (0.13, sg * 0.11), (0.175, sg * 0.098), (0.19, sg * 0.112), (0.185, sg * 0.135),
                   (0.15, sg * 0.152), (0.06, sg * 0.16), (-0.04, sg * 0.168), (-0.13, sg * 0.165)]
            slab(poly(jaw), -0.006, 0.026, K('scales'), bev=0.005)
            # teeth along the jaw's inner edge, pointing at the portrait
            for i in range(9):
                x = -0.08 + i * 0.03
                j = float(hsh(i, sg + 5, 91))
                L = 0.016 + 0.01 * j + (0.008 if i in (2, 6) else 0.0)
                yb = sg * (0.118 - 0.002 + (0.0 if x < 0.13 else -0.01))
                slab(poly([(x - 0.006, yb), (x + 0.006, yb), (x + 0.002 * (j - 0.5), yb - sg * L)]), 0.006, 0.02, K('ivory'), bev=0.0015)
            # scutes along the top of the snout
            for i in range(6):
                x = -0.09 + i * 0.045
                cone((x, sg * 0.158, 0.012), (x + 0.012, sg * (0.176 + 0.004 * (i % 2)), 0.016), 0.008, K('bronze'), n=5)
            # nostril knob at the snout tip
            zlathe((0.17, sg * 0.13, 0.024), [(0.012, 0.0), (0.011, 0.004), (0.006, 0.008), (0.0, 0.009)], K('bronze'), n=10)
        # his eye on the brow: a raised lid, an amber eye with a slit pupil
        zlathe((-0.1, 0.152, 0.02), [(0.024, 0.0), (0.023, 0.008), (0.018, 0.014), (0.012, 0.016)], K('bronze'), n=16, caps=(False, False))
        zlathe((-0.1, 0.152, 0.02), [(0.012, 0.016), (0.011, 0.019), (0.006, 0.022), (0.0, 0.023)], K('carn'), n=16)
        slab([(-0.1015, 0.141), (-0.0985, 0.141), (-0.098, 0.163), (-0.102, 0.163)], 0.038, 0.0445, K('onyx'), bev=0.0006)


def set_head(sc=1.0):
    """the Set beast's head in profile, looking right: a long down-curved snout, tall square-topped ears"""
    with at((0.0, 0.0, 0.0), sc=(sc, sc, sc)):
        head = poly([(-0.035, -0.03), (0.0, -0.032), (0.03, -0.02), (0.07, -0.022), (0.1, -0.036), (0.112, -0.03), (0.1, -0.012), (0.06, 0.006),
                     (0.03, 0.02), (0.0, 0.03), (-0.03, 0.022), (-0.045, 0.0)])
        slab(head, 0.0, 0.016, K('granite'), bev=0.004)
        for dx, h in ((-0.026, 0.085), (-0.004, 0.094)):
            ear = poly([(dx - 0.008, 0.016), (dx + 0.008, 0.02), (dx + 0.012, h - 0.012), (dx + 0.018, h), (dx - 0.01, h), (dx - 0.006, h - 0.014)])
            slab(ear, -0.004 if dx < 0 else 0.002, 0.012 if dx < 0 else 0.018, K('granite'), bev=0.003)
            slab(poly([(dx - 0.009, h - 0.006), (dx + 0.016, h - 0.006), (dx + 0.017, h + 0.001), (dx - 0.009, h + 0.001)]), 0.012 if dx < 0 else 0.017,
                 0.02 if dx < 0 else 0.024, K('gilt'), bev=0.001)
        # a gilt collar, the carnelian eye in a gilt socket
        slab(poly([(-0.046, -0.034), (-0.02, -0.038), (-0.016, 0.026), (-0.04, 0.026)]), 0.012, 0.022, K('gilt'), bev=0.002)
        gem((0.018, 0.006, 0.0155), 0.0068, 'carn')
        slab(poly([(0.03, -0.012), (0.098, -0.03), (0.1, -0.024), (0.034, -0.006)]), 0.014, 0.0185, K('gilt'), bev=0.001)


def medal_set():
    M = FAM['set']
    with obj('bb_set_medal', extras=dict(role='medal', fam='set')):
        medal_ring(M)
        ring_gems(M, 6, MR - 0.0075, skip=right_side, mat='carn')
        # the was-sceptre behind the portrait: a gilt staff, a forked foot, the Set beast for its head
        tube2([(-0.15, -0.2, -0.014), (-0.15, 0.13, -0.014)], np.array([0.009, 0.009]), K('gilt'), n=8)
        for y in (-0.06, 0.02, 0.1):
            zlathe((-0.15, y, -0.026), [(0.014, 0.0), (0.014, 0.008), (0.011, 0.012)], K('gilt_rope'), n=12, caps=(False, False))
        for sg in (1, -1):
            cone((-0.15, -0.2, -0.014), (-0.15 + sg * 0.03, -0.25, -0.01), 0.008, K('gilt'), n=6, bend=(sg * 0.006, 0.006, 0.0))
        with at((-0.15, 0.17, -0.006)):
            set_head(1.25)
        # a red granite ground behind the ring (a stele): chipped at the edges
        st = []
        for a in np.linspace(math.radians(50), math.radians(310), 22):
            r = MR + 0.03 + 0.006 * float(hsh(int(a * 100), 3, 93))
            st.append((math.cos(a) * r - 0.01, math.sin(a) * r))
        slab(poly(st + [(MR * 0.5, -MR * 0.6), (MR * 0.5, MR * 0.6)]), -0.02, -0.006, K('granite'), bev=0.004)


def medal_sphinx():
    M = FAM['sphinx']
    with obj('bb_sphinx_medal', extras=dict(role='medal', fam='sphinx')):
        medal_ring(M, bezel='stone')
        # the nemes: the striped hood over the brow, the lappets hanging either side of the face
        hood = [(-0.16, 0.02)]
        for a in np.linspace(math.radians(168), math.radians(12), 18):
            r = 0.186 + 0.012 * math.sin(a)
            hood.append((math.cos(a) * r, math.sin(a) * r * 0.98 + 0.008))
        hood += [(0.16, 0.02), (0.12, 0.08), (0.0, MR + 0.004), (-0.12, 0.08)]
        slab(poly(hood), -0.014, 0.004, K('nemes'), bev=0.004)
        for sg in (1, -1):
            x = sg * 0.148
            lap = [(x - 0.03, 0.04), (x + 0.03, 0.04), (x + 0.032, -0.17), (x + 0.02, -0.205), (x - 0.02, -0.205), (x - 0.032, -0.17)]
            slab(poly(lap), -0.01 if sg < 0 else 0.03, 0.006 if sg < 0 else 0.046, K('nemes'), bev=0.004)
        # the brow band and the uraeus on it
        slab(poly([(-0.11, MR - 0.012), (0.11, MR - 0.012), (0.1, MR + 0.008), (-0.1, MR + 0.008)]), 0.004, 0.02, K('stone'), bev=0.003)
        tube2([(0.0, MR - 0.006, 0.02), (0.006, MR + 0.012, 0.024), (0.0, MR + 0.03, 0.026)], np.array([0.006, 0.008, 0.006]), K('gilt'), n=6)
        slab(poly([(-0.014, MR + 0.022), (0.014, MR + 0.022), (0.01, MR + 0.046), (0.0, MR + 0.05), (-0.01, MR + 0.046)]), 0.02, 0.028, K('gilt'), bev=0.0015)
        gem((0.0, MR + 0.034, 0.028), 0.0045, 'lapis')


def medal_iron():
    M = FAM['iron']
    with obj('bb_iron_medal', extras=dict(role='medal', fam='iron')):
        medal_ring(M, bezel='brass')
        for i in range(12):
            a = math.pi / 2 + i * 2 * math.pi / 12 + math.pi / 12
            stud((math.cos(a) * (MR - 0.0075), math.sin(a) * (MR - 0.0075), 0.021), r=0.0048, h=0.005, mp=K('iron'), n=8)
        # a hemp rope coiled round the flange
        circ = [(math.cos(a) * (MR + 0.011), math.sin(a) * (MR + 0.011), 0.006) for a in np.linspace(0, 2 * math.pi, 49)]
        tube2(circ, 0.0105, K('rope'), n=7, twist=48 * math.pi, caps=(False, False))
        # the ship's wheel behind it: eight spokes with turned handles
        for i in range(8):
            a = math.pi / 2 + i * math.pi / 4 + math.pi / 8
            if right_side(a):
                continue
            c, s_ = math.cos(a), math.sin(a)
            pts = [(c * r, s_ * r, -0.012) for r in (MR, MR + 0.025, MR + 0.034, MR + 0.044, MR + 0.056, MR + 0.066, MR + 0.072)]
            tube2(pts, np.array([0.009, 0.008, 0.0115, 0.0085, 0.011, 0.0075, 0.003]), K('brass' if i % 2 else 'iron'), n=8)
        circ2 = [(math.cos(a) * (MR + 0.024), math.sin(a) * (MR + 0.024), -0.014) for a in np.linspace(math.radians(40), math.radians(320), 33)]
        tube2(circ2, 0.0075, K('iron'), n=6)


def medal_cave():
    M = FAM['cave']
    with obj('bb_cave_medal', extras=dict(role='medal', fam='cave')):
        slab(B.circle(PR + 0.006, 40), -0.006, 0.0, K(M['floor']), bev=0.0)
        zlathe((0.0, 0.0, 0.0), [(MR + 0.008, 0.0), (MR + 0.008, 0.012), (MR + 0.002, 0.024), (MR - 0.01, 0.028), (MR - 0.02, 0.022), (PR + 0.006, 0.02),
                                 (PR + 0.001, 0.012), (PR, 0.003)], K('pale'), n=40, lobes=7, lobe_amp=0.045)
        # crystals breaking out of the rock
        for i, (a, L, r) in enumerate(((112, 0.11, 0.022), (138, 0.08, 0.016), (165, 0.12, 0.024), (196, 0.075, 0.015), (228, 0.1, 0.02), (252, 0.07, 0.014),
                                       (86, 0.06, 0.012))):
            a = math.radians(a)
            c, s_ = math.cos(a), math.sin(a)
            r0 = MR - 0.01
            crystal((c * r0, s_ * r0, 0.002), (c * (r0 + L), s_ * (r0 + L), 0.012 + 0.008 * (i % 2)), r, K('crystal'), seed=i)
        # dripstones hanging from the ring
        for x, L in ((-0.05, 0.05), (-0.018, 0.032), (0.03, 0.04)):
            cone((x, -MR + 0.006, 0.01), (x + 0.004, -MR - L, 0.012), 0.009, K('pale'), n=6)


def medal_thorn():
    M = FAM['thorn']
    with obj('bb_thorn_medal', extras=dict(role='medal', fam='thorn')):
        medal_ring(M, bezel='horn')
        # a crown of thorns, each curved its own way, a few weeping blood
        for i in range(17):
            a = math.pi / 2 + i * 2 * math.pi / 17
            if right_side(a):
                continue
            c, s_ = math.cos(a), math.sin(a)
            j = float(hsh(i, 2, 95))
            L = 0.055 + 0.04 * j
            r0 = MR - 0.004
            tw = 0.012 * (1 if i % 2 else -1)
            cone((c * r0, s_ * r0, 0.004), (c * (r0 + L) - s_ * tw, s_ * (r0 + L) + c * tw, -0.004), 0.0125 + 0.004 * j, K('horn'), n=6,
                 bend=(-s_ * tw * 0.5, c * tw * 0.5, 0.006))
            if i % 4 == 1:
                gem((c * (r0 + L * 0.45), s_ * (r0 + L * 0.45), 0.006), 0.0045, 'blood')
        ring_gems(M, 6, MR - 0.0075, skip=right_side, mat='blood')


def medal_oasis():
    M = FAM['oasis']
    with obj('bb_oasis_medal', extras=dict(role='medal', fam='oasis')):
        medal_ring(M, bezel='turq')
        ring_gems(M, 8, MR - 0.0075, skip=right_side, mat='lotus')
        # a lotus opening behind the portrait: broad turquoise petals, ivory and pink between
        for i in range(12):
            a = math.pi / 2 + i * 2 * math.pi / 12
            if right_side(a):
                continue
            with at((math.cos(a) * (MR - 0.04), math.sin(a) * (MR - 0.04), -0.014), roll=a - math.pi / 2):
                petal(0.11, 0.06, 'turq', t=0.006)
            b = a + math.pi / 12
            if right_side(b):
                continue
            with at((math.cos(b) * (MR - 0.03), math.sin(b) * (MR - 0.03), -0.02), roll=b - math.pi / 2):
                petal(0.085, 0.046, 'lotus', t=0.005)


def medal_mini():
    M = FAM['mini']
    with obj('bb_mini_medal', extras=dict(role='medal', fam='mini')):
        medal_ring(M, bezel='brass')
        for i in range(8):
            a = math.pi / 2 + i * 2 * math.pi / 8 + math.pi / 8
            stud((math.cos(a) * (MR - 0.0075), math.sin(a) * (MR - 0.0075), 0.021), r=0.0046, h=0.0048, mp=K('brass'), n=8)
        # four forged spear points round the ring (none toward the bar)
        for a in (90, 180, 270, 135, 225):
            a = math.radians(a)
            c, s_ = math.cos(a), math.sin(a)
            L = 0.05 if a in (math.radians(90), math.radians(180), math.radians(270)) else 0.03
            nx, ny = -s_, c
            r0 = MR - 0.004
            pts = [(c * r0 + nx * 0.014, s_ * r0 + ny * 0.014), (c * (r0 + L * 0.55) + nx * 0.011, s_ * (r0 + L * 0.55) + ny * 0.011),
                   (c * (r0 + L), s_ * (r0 + L)), (c * (r0 + L * 0.55) - nx * 0.011, s_ * (r0 + L * 0.55) - ny * 0.011),
                   (c * r0 - nx * 0.014, s_ * r0 - ny * 0.014)]
            slab(poly(pts), -0.008, 0.008, K('iron'), bev=0.003)
            gem((c * (r0 + L * 0.3), s_ * (r0 + L * 0.3), 0.0075), 0.0042, 'carn')


def star_pts(ro, ri, n=6, rot=math.pi / 2, cx=0.0, cy=0.0):
    out = []
    for i in range(2 * n):
        a = rot + i * math.pi / n
        r = ro if i % 2 == 0 else ri
        out.append((cx + math.cos(a) * r, cy + math.sin(a) * r))
    return out


def sheriff_star(R, z, mat='gilt', boss='onyx'):
    """a pressed six-point star: a bevelled plate, a raised ridge star on it, a ball on each tip and a sunk boss
    with a rope rim at its heart (the rank goes on the boss)"""
    slab(poly(star_pts(R, R * 0.52)), z, z + 0.008, K(mat), bev=0.003)
    slab(poly(star_pts(R * 0.8, R * 0.4)), z + 0.008, z + 0.012, K(mat), bev=0.002)
    for i in range(6):
        a = math.pi / 2 + i * math.pi / 3
        c, s_ = math.cos(a), math.sin(a)
        zlathe((c * R, s_ * R, z + 0.002), [(0.0105, 0.0), (0.0105, 0.004), (0.009, 0.009), (0.005, 0.012), (0.0, 0.013)], K(mat), n=12)
    rb = R * 0.44
    zlathe((0.0, 0.0, z + 0.008), [(rb, 0.0), (rb, 0.006), (rb - 0.003, 0.008), (rb - 0.006, 0.006)], K('gilt_rope'), n=32, caps=(False, False))
    zlathe((0.0, 0.0, z + 0.008), [(rb - 0.006, 0.006), (rb - 0.008, 0.003), (0.0, 0.002)], K(boss), n=32)


def medal_star():
    M = FAM['star']
    with obj('bb_star_medal', extras=dict(role='medal', fam='star')):
        medal_ring(M, bezel='gilt')
        ring_gems(M, 6, MR - 0.0075, skip=right_side, mat='lapis')
        # the tin star itself pinned over the well, its points over the ring
        sheriff_star(0.118, 0.014, mat='silver')
        # two revolver barrels crossed behind the ring, muzzles out to the upper and lower left
        for sg in (1, -1):
            a = math.pi + sg * 0.62
            c, s_ = math.cos(a), math.sin(a)
            p0 = (c * 0.06, s_ * 0.06, -0.01)
            p1 = (c * 0.2, s_ * 0.2, -0.01)
            tube2([p0, p1], np.array([0.0115, 0.0105]), K('iron'), n=8)
            zlathe(p1, [(0.0125, -0.004), (0.0125, 0.004)], K('brass'), n=10, caps=(False, False))
            for t in (0.45, 0.7):
                q = (p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t, 0.002)
                stud(q, r=0.0042, h=0.004, mp=K('brass'), n=8)


# =============================================================================== the end caps
def collar(M):
    slab(B.chamfer_rect(0.025, H + 0.01, 0.012) + [0.008, 0.0], -0.006, 0.032, K(M['rail']), bev=0.005)
    slab(B.chamfer_rect(0.006, H + 0.012, 0.004) + [0.0, 0.0], -0.004, 0.036, K(M['rope']), bev=0.002)
    gem((0.016, H - 0.016, 0.031), 0.0056, M['gem'])
    gem((0.016, -H + 0.016, 0.031), 0.0056, M['gem'])


def cap(fam):
    M = FAM[fam]
    with obj('bb_%s_cap' % fam, extras=dict(role='cap', fam=fam)):
        collar(M)
        X = 0.034
        if fam == 'sun':
            zlathe((X + 0.04, 0.0, 0.0), [(0.04, 0.0), (0.04, 0.01), (0.036, 0.018), (0.03, 0.02), (0.026, 0.016)], K('gilt_rope'), n=28, caps=(False, False))
            zlathe((X + 0.04, 0.0, 0.0), [(0.026, 0.016), (0.022, 0.022), (0.012, 0.027), (0.0, 0.028)], K('molten'), n=28)
            for i in range(12):
                a = i * math.pi / 6
                if abs(((a + math.pi) % (2 * math.pi)) - math.pi) > math.radians(130):
                    continue
                c, s_ = math.cos(a), math.sin(a)
                L = 0.072 if i % 2 == 0 else 0.058
                cone((X + 0.04 + c * 0.036, s_ * 0.036, -0.004), (X + 0.04 + c * L, s_ * L, -0.006), 0.009, K('gilt' if i % 2 else 'molten'), n=5)
        elif fam == 'moon':
            ri, tip = 0.03, math.radians(60)
            cx = X + 0.036
            pts = [(cx - 0.012 + math.cos(a) * 0.04, math.sin(a) * 0.04) for a in np.linspace(math.radians(70), math.radians(290), 20)]
            pts += [(cx + math.cos(a) * ri, math.sin(a) * ri) for a in np.linspace(math.radians(300), math.radians(60), 18)]
            with at((0.0, 0.0, 0.0), roll=0.0):
                slab(poly(pts), -0.006, 0.014, K('silver'), bev=0.004)
            gem((cx + 0.012, 0.0, 0.006), 0.009, 'pearl')
            for (x, y, r) in ((cx + 0.04, 0.05, 0.014), (cx + 0.05, -0.04, 0.01)):
                st = [(x + math.cos(i * math.pi / 4) * (r if i % 2 == 0 else r * 0.33), y + math.sin(i * math.pi / 4) * (r if i % 2 == 0 else r * 0.33)) for i in range(8)]
                slab(poly(st), -0.002, 0.006, K('silver'), bev=0.0015)
        elif fam == 'cobra':
            pts = [(X - 0.004 + math.cos(a) * r, math.sin(a) * r * 0.9, 0.004) for a, r in zip(np.linspace(math.pi, 4.4 * math.pi, 26), np.linspace(0.05, 0.006, 26))]
            pts = [(p[0] + 0.05, p[1], p[2]) for p in pts]
            tube2(pts, np.linspace(0.013, 0.003, 26), K('gilt'), n=7)
            for k in range(0, 24, 4):
                p = pts[k]
                gem((p[0], p[1], p[2] + 0.009), 0.004, 'lapis' if k % 8 else 'carn')
        elif fam == 'croc':
            tail = [(X - 0.01, 0.0, 0.004), (X + 0.03, 0.004, 0.006), (X + 0.07, 0.016, 0.006), (X + 0.1, 0.04, 0.004), (X + 0.112, 0.07, 0.002), (X + 0.1, 0.09, 0.0)]
            tube2(tail, np.array([0.05, 0.042, 0.03, 0.02, 0.011, 0.003]), K('scales'), n=8)
            for i in range(5):
                p = np.array(tail[i])
                q = np.array(tail[i + 1])
                m = (p + q) / 2
                d = q - p
                nrm = np.array([-d[1], d[0], 0.0]) / max(1e-6, np.hypot(d[0], d[1]))
                rr = [0.05, 0.042, 0.03, 0.02, 0.011][i] * 0.8
                cone(m + nrm * rr * 0.6 + [0, 0, 0.01], m + nrm * (rr + 0.016) + [0, 0, 0.012], 0.007, K('bronze'), n=5)
        elif fam == 'set':
            tube2([(X - 0.004, 0.0, 0.006), (X + 0.06, 0.01, 0.006), (X + 0.1, 0.03, 0.006)], np.array([0.016, 0.012, 0.01]), K('granite'), n=8)
            zlathe((X + 0.03, 0.0062, 0.006), [(0.0185, -0.004), (0.0185, 0.005)], K('gilt'), n=12, caps=(False, False))
            for sg in (1, -1):
                cone((X + 0.1, 0.03, 0.006), (X + 0.13 + 0.004 * sg, 0.03 + sg * 0.026 + 0.012, 0.006), 0.0095, K('granite'), n=6, bend=(0.0, sg * 0.006, 0.0))
        elif fam == 'sphinx':
            tail = [(X - 0.004, -0.02, 0.0), (X + 0.04, -0.04, 0.004), (X + 0.075, -0.02, 0.006), (X + 0.085, 0.02, 0.006), (X + 0.07, 0.05, 0.006)]
            tube2(tail, np.array([0.012, 0.01, 0.009, 0.008, 0.007]), K('stone'), n=7)
            for k in range(5):
                a = k * 1.25
                zlathe((X + 0.07 + math.cos(a) * 0.008, 0.06 + math.sin(a) * 0.01, 0.006), [(0.014, 0.0), (0.012, 0.008), (0.0, 0.012)], K('stone'), n=8, lobes=3,
                       lobe_amp=0.2)
        elif fam in ('iron', 'mini'):
            for y in (H - 0.012, -H + 0.012, 0.0):
                stud((X + 0.002, y, 0.028), r=0.0055, h=0.005, mp=K('iron'), n=8)
            hub = (X + 0.05, 0.0)
            circ = [(hub[0] + math.cos(a) * 0.038, math.sin(a) * 0.038, 0.012) for a in np.linspace(0, 2 * math.pi, 29)]
            tube2(circ, 0.0065, K('brass'), n=6, caps=(False, False))
            for i in range(6):
                a = i * math.pi / 3 + 0.3
                tube2([(hub[0], hub[1], 0.012), (hub[0] + math.cos(a) * 0.036, math.sin(a) * 0.036, 0.012)], np.array([0.0045, 0.004]), K('brass'), n=5)
            zlathe((hub[0], hub[1], 0.004), [(0.014, 0.0), (0.014, 0.012), (0.011, 0.018), (0.0, 0.02)], K('iron'), n=14)
            if fam == 'iron':
                tube2([(X - 0.006, 0.05, 0.016), (X + 0.02, 0.07, 0.02), (X + 0.012, 0.03, 0.024), (X - 0.004, -0.03, 0.022), (X + 0.016, -0.07, 0.02)],
                      0.0065, K('rope'), n=6, twist=10 * math.pi)
        elif fam == 'cave':
            for i, (dx, dy, L, r) in enumerate(((0.01, 0.01, 0.1, 0.022), (0.0, -0.02, 0.07, 0.016), (0.02, 0.03, 0.06, 0.013), (0.0, 0.0, 0.05, 0.012))):
                a = [0.25, -0.45, 0.85, -0.05][i]
                crystal((X + dx, dy, 0.004), (X + dx + math.cos(a) * L, dy + math.sin(a) * L, 0.012), r, K('crystal'), seed=10 + i)
        elif fam == 'thorn':
            zlathe((X + 0.04, 0.0, 0.0), [(0.036, -0.004), (0.036, 0.012), (0.03, 0.024), (0.016, 0.032), (0.0, 0.034)], K('hide'), n=18, lobes=5, lobe_amp=0.08)
            for i in range(9):
                a = i * 2 * math.pi / 9 + 0.3
                if abs(((a + math.pi) % (2 * math.pi)) - math.pi) > math.radians(140):
                    continue
                c, s_ = math.cos(a), math.sin(a)
                cone((X + 0.04 + c * 0.03, s_ * 0.03, 0.012), (X + 0.04 + c * 0.066, s_ * 0.066, 0.016), 0.009, K('horn'), n=5, bend=(-s_ * 0.004, c * 0.004, 0.0))
        elif fam == 'star':
            with at((X + 0.042, 0.0, 0.0)):
                sheriff_star(0.04, 0.0, mat='gilt', boss='carn')
        elif fam == 'oasis':
            tube2([(X - 0.004, 0.0, 0.006), (X + 0.03, 0.004, 0.006), (X + 0.05, 0.0, 0.006)], np.array([0.008, 0.007, 0.007]), K('turq'), n=6)
            for k, a in enumerate((-0.5, 0.0, 0.5)):
                with at((X + 0.048, 0.0, 0.002 + 0.004 * (k == 1)), roll=-math.pi / 2 + a):
                    petal(0.07, 0.036, 'lotus' if k == 1 else 'turq', t=0.006)
            gem((X + 0.062, 0.0, 0.016), 0.006, 'carn')


# =============================================================================== the seals
def seal(fam):
    M = FAM[fam]
    with obj('bb_%s_seal' % fam, extras=dict(role='seal', fam=fam)):
        slab(B.chamfer_rect(0.0085, H + 0.008, 0.004), 0.0, 0.032, K(M['lip'] if M['lip'] != 'molten' else 'gilt'), bev=0.003)
        dia = poly([(0.0, 0.047), (0.026, 0.0), (0.0, -0.047), (-0.026, 0.0)])
        slab(dia, 0.026, 0.038, K('gilt' if fam not in ('iron', 'mini', 'moon', 'cave') else ('silver' if fam == 'moon' else 'pale' if fam == 'cave' else 'brass')),
             bev=0.0025)
        slab(offset_poly(dia, 0.0055), 0.034, 0.043, K(M['seal']), bev=0.0028)
        for sg in (1, -1):
            stud((0.0, sg * (H - 0.004), 0.031), r=0.0045, h=0.004, mp=K('iron' if fam in ('iron', 'mini') else 'gilt'), n=8)


def stub(fam):
    M = FAM[fam]
    with obj('bb_%s_stub' % fam, extras=dict(role='stub', fam=fam)):
        for sg in (1, -1):
            y0 = sg * (H + 0.004)
            y1 = sg * (TH + 0.004)
            jag = [(-0.0085, y0), (0.0085, y0), (0.0085, y1 + sg * 0.008), (0.004, y1 + sg * 0.002), (0.0, y1 + sg * 0.009), (-0.004, y1), (-0.0085, y1 + sg * 0.006)]
            slab(poly(jag), 0.0, 0.03, K(M['lip'] if M['lip'] != 'molten' else 'gilt'), bev=0.002)


FAMS = ['sun', 'moon', 'cobra', 'croc', 'set', 'sphinx', 'iron', 'cave', 'thorn', 'oasis', 'mini', 'star']
MEDALS = dict(sun=medal_sun, moon=medal_moon, cobra=medal_cobra, croc=medal_croc, set=medal_set, sphinx=medal_sphinx, iron=medal_iron, cave=medal_cave,
              thorn=medal_thorn, oasis=medal_oasis, mini=medal_mini, star=medal_star)


def bounds_of(d):
    vs = [np.concatenate(b.V) for b in d['bufs'].values() if b.V]
    V = np.concatenate(vs)
    return [round(float(v), 4) for v in (V[:, 0].min(), V[:, 1].min(), V[:, 0].max(), V[:, 1].max())]


def build():
    for f in FAMS:
        body_seg(f)
        MEDALS[f]()
        cap(f)
        seal(f)
        stub(f)
    bounds = {d['name']: bounds_of(d) for d in B.OBJS}
    meta = dict(H=H, TH=TH, S=S, PR=PR, MR=MR, fams=FAMS, bounds=bounds)
    B.empty('bb_meta', kit=json.dumps(meta))
    return meta


def main():
    t0 = time.time()
    paint_all()
    tmp = tempfile.mkdtemp(prefix='bossbar_tex_')
    try:
        tex = U.write_textures(tmp)
        build()
        tot = sum(U.tri_count(d['bufs']) for d in B.OBJS)
        print('pieces:', len(B.OBJS), 'tris (before welding):', tot, 'atlas rows', U._SH['y'] + U._SH['rowh'])
        tris, byname, MATS = U.assemble(tex, OUT)
        big = sorted(tris.items(), key=lambda kv: -kv[1])[:8]
        print('heaviest:', big)
        print('wrote', OUT, '%.2f MB' % (os.path.getsize(OUT) / 1e6), '%.1fs' % (time.time() - t0))
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == '__main__':
    main()
