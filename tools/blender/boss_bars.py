#!/usr/bin/env python3.13
"""THE BOSS BARS (dustUP): one hand-made health bar per boss family, carved headless in Blender and exported as one
glTF of named pieces (src/game/ui/BossBar3D.ts reads it by those names and assembles a bar per boss).

  python3.13 tools/blender/boss_bars.py          -> public/models/ui/boss_bars.glb

Reuses the UI kit's painters, atlas and geometry kit (tools/blender/ui_kit.py, itself on bazaar_set.py), with its
own atlas: crisp, limited-palette pixel art at 256 texels a metre (ink lines, hatching, worn highlights).

A boss's bar is a slim, long casing with a living, sculpted finial at each end, no crest and no portrait: the name
stands over it in 3D letters. The pieces (kit metres, x right, y up, the face toward +z):
  bb_<fam>_m        a casing segment BS long (x 0..BS, centred on y = 0): a bead and a moulded lip along each edge
                    round the glass tube's channel, an inlay band between them in the family's materials (scutes for
                    the crocodile, thorns for the lizard, rivets for iron), a dark floor behind the glass
  bb_<fam>_r        the right-hand finial (origin at the casing's end, built toward +x): a turned ferrule capping the
                    casing and the family's motif; mirrored for the left end unless bb_<fam>_l exists
  bb_<fam>_l        (the crocodile, the warships) a left-hand finial of its own, built toward -x
  bb_<fam>_{r,l}_a / _b / _c
                    a finial's living parts (each turns and scales round its extras.pivot in the HUD's vertex shader:
                    Ra's falcon wings and sun rays, Sebek's jaw and tail, the anchor, Khonsu's crescent and moon, the
                    rearing cobra, the Set beast's head, the sphinx's toes, the Olm's crystals, the thorns, the lotus)
  bb_<fam>_seal     a phase gem across the casing (centred on its threshold): a cut stone in a clasp
  bb_<fam>_stub     the broken clasp a shattered gem leaves
  bb_star_*         the HUD's bounty rail (not a boss): the older, taller body, its star medallion and its cap
  bb_meta           an empty whose extras hold the dimensions, each piece's bounds and the living parts' pivots (JSON)
Families: sun (Ra), moon (Khonsu), cobra (Cleopatra), croc (Sebek), set (Sethos), sphinx, iron (the Ironclad and
the warship), cave (the Olm), thorn (Thornback), oasis (the Oasis King), mini (every other boss, a plainer casing).
"""
import sys, os, math, time, json, tempfile, shutil

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import ui_kit as U  # noqa: E402
import bazaar_set as B  # noqa: E402
from bazaar_set import hsh, vn, fbm, ramp, at, obj  # noqa: E402
from ui_kit import K, put, pal, grid, slab, rail, zlathe, tube2, gem, stud, offset_poly, signed_area, petal, wing, g_oct, g_hex  # noqa: E402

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
# rope: the outer bead; rail: the ferrules and mouldings; lip: the moulded lip over the glass; cells / band: the
# inlay band (alternating cells, or one band); gem: the small stones; floor: behind the glass; seal: the phase gems;
# bezel: their clasps
FAM = {
    'sun': dict(rope='gilt_rope', rail='gilt', lip='gilt', cells=('carn', 'molten'), gem='carn', floor='onyx', seal='carn', bezel='gilt'),
    'moon': dict(rope='silver_rope', rail='silver', lip='silver', cells=('lapis', 'pearl'), gem='pearl', floor='onyx', seal='lapis', bezel='silver'),
    'cobra': dict(rope='gilt_rope', rail='gilt', lip='gilt', cells=('lapis', 'carn', 'turq'), gem='turq', floor='onyx', seal='turq', bezel='gilt'),
    'croc': dict(rope='bronze', rail='bronze', lip='bronze', band='scales', gem='carn', floor='onyx', seal='carn', bezel='bronze', scutes=True),
    'set': dict(rope='gilt_rope', rail='granite', lip='granite', cells=('onyx', 'gilt'), gem='carn', floor='onyx', seal='blood', bezel='gilt'),
    'sphinx': dict(rope='stone', rail='stone', lip='stone', band='nemes', gem='lapis', floor='onyx', seal='lapis', bezel='gilt'),
    'iron': dict(rope='rope', rail='iron', lip='iron', band='iron', gem='brass', floor='onyx', seal='carn', bezel='brass', rivets=True),
    'cave': dict(rope='pale_rope', rail='pale', lip='pale', cells=('crystal', 'pale'), gem='crystal', floor='onyx', seal='crystal', bezel='silver'),
    'thorn': dict(rope='horn_rope', rail='hide', lip='horn', band='hide', gem='blood', floor='onyx', seal='blood', bezel='horn', thorns=True),
    'oasis': dict(rope='gilt_rope', rail='stone', lip='gilt', cells=('turq', 'lotus'), gem='turq', floor='onyx', seal='turq', bezel='gilt'),
    'mini': dict(rope='brass_rope', rail='iron', lip='brass', band='iron', gem='brass', floor='onyx', seal='carn', bezel='brass', rivets=True),
    # the HUD's bounty rail (not a boss): a carved gilt plank, the sheriff's star pinned on its medallion
    'star': dict(rope='gilt_rope', rail='gilt', band='brass', cells=('lapis', 'carn'), gem='carn', floor='onyx', seal='carn', lip='gilt'),
}

# the bounty rail's dimensions (kit metres; the older, taller body)
H = 0.078  # the body's outer half height
TH = 0.04  # the glass channel's half height
S = 0.2  # a body segment
PR = 0.1  # the medallion well's radius
MR = 0.13  # the medallion ring's outer radius
LIP = [(0.014, 0.015), (0.022, 0.015), (0.023, 0.02), (0.027, 0.026), (0.032, 0.028), (0.036, 0.024), (0.038, 0.016), (0.038, 0.004)]
ROPE = [(0.0, 0.0), (0.0, 0.012), (0.002, 0.02), (0.007, 0.025), (0.012, 0.021), (0.014, 0.015)]

# a boss's casing: slim and long
BH = 0.046  # the casing's outer half height
BTH = 0.025  # the glass channel's half height
BS = 0.2  # a casing segment
BEAD = [(0.0, 0.0), (0.0, 0.007), (0.0012, 0.0114), (0.0038, 0.0138), (0.0066, 0.0124), (0.0085, 0.0088)]
MOLD = [(0.0085, 0.0088), (0.0092, 0.0108), (0.0106, 0.0113), (0.0154, 0.0113), (0.0168, 0.0124), (0.0188, 0.0142), (0.0203, 0.0137), (0.0211, 0.0096),
        (0.0211, 0.002)]
RIG = {}  # living part -> its pivot [x, y] (the piece's own frame)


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
    P = [base, base + d * 0.7, tip]
    prof = B.circle(1.0, 6, ph=hsh(seed, 1, 3) * 1.0)
    rings, T_, N_, B_ = B.sweep(np.array(P), prof, (0, 0, 1), [r, r * 0.92, 0.0005])
    V, F, UV, c0, c1 = B.loft(rings)
    B.emit(V, F, UV, mp)
    B.emit(V, [c0], [B.planar(V, c0, P[0], N_[0], B_[0])], mp)


def emit_cap(V, cap, want, mp):
    f = tuple(cap)
    if np.asarray(B.face_normal(V, f)) @ np.asarray(want, float) < 0:
        f = f[::-1]
    B.emit(V, [f], [tuple((float(V[i][2]), float(V[i][1])) for i in f)], mp)


def ell_loft(xs, bot, top, dep, mp, n=10, zc=0.0, caps=(True, True)):
    """a sculpted body lofted along +x: at each station an ellipse spanning bot..top (the side view) and dep deep
    (toward the viewer and away): skulls, jaws, snouts, rams, forearms"""
    t = np.arange(n) / n * 2 * math.pi
    rings = []
    for x, b, tp, d in zip(xs, bot, top, dep):
        cy, ry = (b + tp) / 2, max(2e-4, (tp - b) / 2)
        rings.append(np.stack([np.full(n, float(x)), cy + ry * np.cos(t), zc + d * np.sin(t)], 1))
    V, F, UV, c0, c1 = B.loft(np.array(rings))
    F, UV = U.fix_facing(V, F, UV, (0, 0, 1), n // 4)
    B.emit(V, F, UV, mp)
    if caps[0]:
        emit_cap(V, c0, (-1, 0, 0), mp)
    if caps[1]:
        emit_cap(V, c1, (1, 0, 0), mp)
    return V


def etube(P, ry, rz, mp, n=8, caps=(True, True), z=0.0):
    """a tube along a path in the xy plane, its section an ellipse (ry across the path in the plane, rz deep): necks,
    tails, coils. Returns the path's frames (T, N, B) for whatever rides on it"""
    P = np.asarray(P, float)
    if P.shape[1] == 2:
        P = np.c_[P, np.full(len(P), z)]
    rings, T_, N_, B_ = B.sweep(P, B.circle(1.0, n), (0, 0, 1), [(a, b) for a, b in zip(ry, rz)])
    V, F, UV, c0, c1 = B.loft(rings)
    B.emit(V, F, UV, mp)
    for on, cap, o, n_, b_ in ((caps[0], c0, P[0], N_[0], B_[0]), (caps[1], c1, P[-1], N_[-1], B_[-1])):
        if on:
            B.emit(V, [cap], [B.planar(V, cap, o, n_, b_)], mp)
    return T_, N_, B_


def ferrule(mat, R=None, L=0.0275):
    """the ferrule capping the casing's end (an eight-faced sleeve round the bar's axis, squashed in depth so it sits
    flush): a stepped collar, a waist, a second step and an obelisk point (no round beads or domes: docs/STYLE.md)"""
    R = R or BH + 0.006
    prof = [(R * 0.9, -0.006), (R, -0.003), (R, 0.004), (R * 0.84, 0.0055), (R * 0.84, 0.012), (R * 0.95, 0.0135), (R * 0.95, 0.019),
            (R * 0.82, 0.0215), (R * 0.56, L - 0.004), (R * 0.2, L - 0.0006), (0.0, L)]
    with at((0.0, 0.0, 0.003), roll=-math.pi / 2, sc=(1.0, 1.0, 0.44)):
        B.lathe(prof, K(mat), n=8, caps=(True, False))


def cut_gem(outline, z0, zg, zt, tk, mat):
    """a cut stone: its girdle (outline) from z0 to zg, a ring of crown facets, a table (the outline scaled by tk) at zt"""
    P = poly(outline)
    c = P.mean(0)
    zm = zg + (zt - zg) * 0.55
    rings = [np.c_[P, np.full(len(P), z0)], np.c_[P, np.full(len(P), zg)], np.c_[c + (P - c) * (0.5 + tk * 0.5), np.full(len(P), zm)],
             np.c_[c + (P - c) * tk, np.full(len(P), zt)]]
    V, F, UV, c0, c1 = B.loft(np.array(rings), closed=True)
    B.emit(V, F, UV, K(mat))
    B.emit(V, [c1], [tuple((V[i][0], V[i][1]) for i in c1)], K(mat))


def feather(L, w, inl, seed):
    """one flight feather along +x: a tapered gilt vane (the trailing vane a little broader), an enamel inlay down it
    and a raised quill, its tip rounded"""
    j = float(hsh(seed, 3, 11))
    up = [(0.0, w * 0.2), (L * 0.16, w * 0.4), (L * 0.42, w * 0.48), (L * 0.7, w * 0.44), (L * 0.86, w * 0.3), (L * 0.95, w * 0.14)]
    dn = [(x, -y * (1.18 + 0.1 * j)) for x, y in up]
    P = poly(up + [(L, -w * 0.02)] + dn[::-1])
    slab(P, 0.0, 0.0028, K('gilt'), bev=0.0011)
    slab(offset_poly(P, 0.0021), 0.0018, 0.0038, K(inl), bev=0.0005)
    tube2([(L * 0.02, 0.0, 0.0038), (L * 0.5, w * 0.02, 0.0044), (L * 0.88, 0.0, 0.0042)], np.array([0.0012, 0.0009, 0.0005]), K('gilt'), n=4)


def falcon_wing(L, seed=0):
    """a falcon's wing along +x from its root (the origin), its leading edge on top: a gilt arm with a rope edge,
    rows of covert scales (enamel in gilt cells) and the primaries fanned out behind and below, the outer ones
    longest, each its own feather"""
    arm = np.array([(0.0, 0.0), (L * 0.3, L * 0.055), (L * 0.62, L * 0.075), (L * 0.9, L * 0.058)])
    # the primaries (laid first, deepest): root ones sweep back and down, the tip ones point out
    nP = 7
    for i in range(nP):
        k = i / (nP - 1)
        u = 0.18 + 0.74 * k
        seg = min(2, int(u * 3))
        f = u * 3 - seg
        bx, by = arm[seg] + (arm[seg + 1] - arm[seg]) * f
        ang = -0.82 + 0.66 * k + (float(hsh(i, seed, 5)) - 0.5) * 0.06
        Lf = L * (0.3 + 0.27 * k)
        with at((bx, by - 0.006, -0.012 + 0.0016 * (nP - i)), roll=ang):
            feather(Lf, 0.0165, ('turq', 'lapis')[i % 2], seed * 10 + i)
    # the coverts: two rows of scales over the primaries' roots
    for r, (dy, n, ln, inl) in enumerate(((-0.006, 6, 0.019, 'carn'), (-0.017, 5, 0.017, 'lapis'))):
        for i in range(n):
            u = 0.06 + 0.8 * (i + 0.5 * (r % 2)) / n
            seg = min(2, int(u * 3))
            f = u * 3 - seg
            bx, by = arm[seg] + (arm[seg + 1] - arm[seg]) * f
            with at((bx, by + dy + 0.006, 0.0005 + 0.0012 * (2 - r) + 0.0004 * i), roll=math.pi + 0.42 - 0.3 * u):
                petal(ln * (1.0 - 0.25 * u), 0.0125 * (1.0 - 0.2 * u), inl, t=0.0026)
    # the arm: a gilt band along the leading edge, a rope bead along its top
    top = arm + [0.0, 0.004]
    bot = (arm + [0.0, -0.007])[::-1]
    slab(poly(np.vstack([top, [arm[-1] + [0.012, -0.002]], bot])), 0.002, 0.0075, K('gilt'), bev=0.0018)
    tube2([(x, y + 0.0045, 0.0072) for x, y in arm] + [(arm[-1][0] + 0.011, arm[-1][1] - 0.0005, 0.0066)], np.array([0.0026, 0.0028, 0.0024, 0.0019, 0.0009]),
          K('gilt_rope'), n=5)


def star4(x, y, r, z, mat='silver', k=0.3):
    pts = []
    for i in range(8):
        a = i * math.pi / 4 + math.pi / 2
        rr = r if i % 2 == 0 else r * k
        pts.append((x + math.cos(a) * rr, y + math.sin(a) * rr))
    slab(poly(pts), z, z + 0.007, K(mat), bev=0.0022)
    gem((x, y, z + 0.0055), r * 0.24, 'pearl')


def living(name, pivot):
    RIG[name] = [round(float(pivot[0]), 4), round(float(pivot[1]), 4)]
    return obj(name, extras=dict(role='part', pivot=RIG[name]))


# =============================================================================== the casing
def seg(fam):
    M = FAM[fam]
    with obj('bb_%s_m' % fam, extras=dict(role='body', fam=fam)):
        slab([(0.0, -BTH - 0.004), (BS, -BTH - 0.004), (BS, BTH + 0.004), (0.0, BTH + 0.004)], -0.006, 0.0015, K(M['floor']), bev=0.0)
        for sg in (1, -1):
            y = sg * BH
            P = [(0.0, y), (BS, y)] if sg > 0 else [(BS, y), (0.0, y)]
            rail(P, BEAD, K(M['rope']))
            rail(P, MOLD, K(M['lip']))
            yb = sg * (BH - 0.013)
            if M.get('cells'):
                cs = M['cells']
                n = 8
                for i in range(n):
                    a, b = i * BS / n + 0.0018, (i + 1) * BS / n - 0.0018
                    slab([(a, yb - 0.0023), (b, yb - 0.0023), (b, yb + 0.0023), (a, yb + 0.0023)], 0.0106, 0.0142, K(cs[(i + (sg > 0)) % len(cs)]), bev=0.0006)
            else:
                slab([(0.0, yb - 0.0024), (BS, yb - 0.0024), (BS, yb + 0.0024), (0.0, yb + 0.0024)], 0.0106, 0.0136, K(M.get('band', M['rail'])), bev=0.0005)
            if M.get('rivets'):
                for i in range(5):
                    stud((i * BS / 5 + BS / 10, yb, 0.0134), r=0.0031, h=0.0034, mp=K(M['gem']), n=8)
            if M.get('scutes') and sg > 0:
                for i in range(6):
                    x = i * BS / 6 + BS / 12 + (float(hsh(i, 4, 70)) - 0.5) * 0.01
                    cone((x - 0.004, BH - 0.004, 0.006), (x + 0.004, BH + 0.0075 + 0.002 * (i % 2), 0.007), 0.0052, K('bronze'), n=4)
            if M.get('thorns'):
                for i in range(3):
                    x = i * BS / 3 + BS / 6 + (float(hsh(i, sg, 80)) - 0.5) * 0.02
                    j = float(hsh(i, sg, 81))
                    cone((x, sg * (BH - 0.004), 0.008), (x + 0.008 + 0.004 * j, sg * (BH + 0.011 + 0.006 * j), 0.006), 0.0048, K('horn'), n=5,
                         bend=(-0.002, sg * 0.0015, 0.002))


# =============================================================================== the finials (built toward +x)
def end_sun():
    M = FAM['sun']
    D = (0.054, 0.0)
    with obj('bb_sun_r', extras=dict(role='end', fam='sun')):
        ferrule(M['rail'])
        # the sun between the wings, cut as an octagonal stone: a rope-gilt octagon, a faceted molten table
        zlathe((D[0], D[1], 0.004), [(0.029, -0.004), (0.029, 0.006), (0.026, 0.012), (0.021, 0.0145), (0.0185, 0.011)], K('gilt_rope'), n=96, caps=(False, False),
               gauge=g_oct)
        zlathe((D[0], D[1], 0.004), [(0.0185, 0.011), (0.0165, 0.017), (0.009, 0.021), (0.0, 0.022)], K('molten'), n=16, gauge=g_oct)
    # the falcon's wings: one sweeping up and out, one down and out (they flare)
    with living('bb_sun_r_a', (0.04, 0.016)):
        with at((0.04, 0.016, -0.004), roll=0.4):
            falcon_wing(0.165, seed=1)
    with living('bb_sun_r_b', (0.04, -0.016)):
        with at((0.04, -0.016, -0.0045), roll=-0.4, sc=(1.0, -1.0, 1.0)):
            falcon_wing(0.15, seed=2)
    # the sun's rays fanned behind the disc (they burst out)
    with living('bb_sun_r_c', D):
        n = 13
        for i in range(n):
            a = -math.radians(118) + i * math.radians(236) / (n - 1)
            c, s_ = math.cos(a), math.sin(a)
            L = 0.079 if i % 2 == 0 else 0.062
            w = 0.0105 if i % 2 == 0 else 0.0075
            nx, ny = -s_, c
            r0 = 0.024
            pts = [(D[0] + c * r0 + nx * w, s_ * r0 + ny * w), (D[0] + c * L * 0.8 + nx * w * 0.42, s_ * L * 0.8 + ny * w * 0.42), (D[0] + c * L, s_ * L),
                   (D[0] + c * L * 0.8 - nx * w * 0.42, s_ * L * 0.8 - ny * w * 0.42), (D[0] + c * r0 - nx * w, s_ * r0 - ny * w)]
            slab(poly(pts), -0.026, -0.019 + (0.002 if i % 2 == 0 else 0.0), K('molten' if i % 2 == 0 else 'gilt'), bev=0.0018)


def croc_head():
    """Sebek's head in profile, looking along +x: a scute-backed skull and a long snout over a hinged jaw"""
    xs = [0.012, 0.028, 0.044, 0.06, 0.08, 0.1, 0.12, 0.14, 0.16, 0.178, 0.192, 0.204, 0.213]
    top = [0.046, 0.05, 0.051, 0.044, 0.036, 0.031, 0.028, 0.026, 0.026, 0.029, 0.029, 0.024, 0.013]
    bot = [-0.014, -0.01, -0.006, -0.004, -0.003, -0.002, -0.003, -0.002, -0.001, 0.0, 0.001, 0.002, 0.004]
    dep = [0.028, 0.028, 0.027, 0.024, 0.021, 0.019, 0.018, 0.017, 0.016, 0.016, 0.015, 0.012, 0.006]
    ell_loft(xs, bot, top, dep, K('scales'), n=12, caps=(True, False))
    # osteoderms along the neck and the skull's crown
    for i, x in enumerate((0.004, 0.016, 0.028, 0.062, 0.078)):
        y = 0.046 if x < 0.04 else (0.043 if x < 0.07 else 0.035)
        cone((x - 0.003, y - 0.006, 0.012), (x + 0.004, y + 0.006 + 0.002 * (i % 2), 0.014), 0.0055, K('bronze'), n=4)
    # the eye on the brow: a heavy bronze socket, an amber stone with a slit pupil, a lid over it
    zlathe((0.038, 0.046, 0.016), [(0.0125, 0.0), (0.012, 0.005), (0.0095, 0.0085), (0.0078, 0.0095)], K('bronze'), n=14, lobes=3, lobe_amp=0.08, caps=(False, False))
    gem((0.038, 0.046, 0.024), 0.0066, 'carn')
    slab([(0.0372, 0.0405), (0.0388, 0.0405), (0.039, 0.0515), (0.037, 0.0515)], 0.0282, 0.0302, K('onyx'), bev=0.0004)
    tube2([(0.028, 0.051, 0.022), (0.036, 0.0565, 0.026), (0.046, 0.053, 0.024)], np.array([0.0028, 0.0034, 0.0024]), K('bronze'), n=5)
    # the nostril knob at the snout's tip
    zlathe((0.197, 0.027, 0.008), [(0.0095, 0.0), (0.009, 0.004), (0.006, 0.0075), (0.0, 0.0085)], K('bronze'), n=12, lobes=2, lobe_amp=0.15)
    # the upper teeth, each its own length and lean, one big one before the snout's notch
    for i, x in enumerate(np.arange(0.05, 0.205, 0.0155)):
        j = float(hsh(i, 9, 77))
        L = 0.0075 + 0.004 * j + (0.0055 if i == 7 else 0.0)
        cone((x, 0.0015, 0.0115), (x + 0.0012 * (j - 0.5), -L, 0.012), 0.0031 + 0.0008 * j, K('ivory'), n=5)


def croc_jaw():
    xs = [0.008, 0.024, 0.045, 0.07, 0.095, 0.12, 0.145, 0.168, 0.188, 0.203, 0.211]
    top = [-0.01, -0.008, -0.006, -0.005, -0.005, -0.004, -0.004, -0.003, -0.002, -0.001, 0.0]
    bot = [-0.044, -0.042, -0.033, -0.026, -0.022, -0.02, -0.019, -0.018, -0.016, -0.012, -0.006]
    dep = [0.025, 0.025, 0.022, 0.019, 0.017, 0.016, 0.015, 0.014, 0.013, 0.011, 0.006]
    ell_loft(xs, bot, top, dep, K('bronze'), n=12, caps=(True, False))
    # the lower teeth, and the big fourth tooth that shows outside the closed mouth
    for i, x in enumerate(np.arange(0.058, 0.205, 0.0165)):
        j = float(hsh(i, 5, 79))
        L = 0.007 + 0.004 * j + (0.008 if i == 6 else 0.0)
        cone((x, -0.0055, 0.0105), (x + 0.001 * (j - 0.5), -0.0055 + L, 0.0112), 0.003 + 0.0008 * j, K('ivory'), n=5)
    # a row of keeled scales along the jaw's underside
    for i, x in enumerate((0.03, 0.06, 0.09, 0.12)):
        cone((x, -0.03 + 0.03 * x, 0.016), (x + 0.008, -0.035 + 0.03 * x, 0.019), 0.0042, K('scales'), n=4)


def end_croc():
    M = FAM['croc']
    # the head on the left, looking out of the bar
    with obj('bb_croc_l', extras=dict(role='end', fam='croc')):
        with at((0.0, 0.0, 0.0), sc=(-1.0, 1.0, 1.0)):
            ferrule(M['rail'])
            croc_head()
    with living('bb_croc_l_a', (-0.014, -0.008)):
        with at((0.0, 0.0, 0.0), sc=(-1.0, 1.0, 1.0)):
            croc_jaw()
    # the tail on the right, curling up, a saw of scutes along its back
    with obj('bb_croc_r', extras=dict(role='end', fam='croc')):
        ferrule(M['rail'])
    with living('bb_croc_r_a', (0.018, 0.0)):
        P = [(0.012, 0.0), (0.04, 0.002), (0.07, 0.006), (0.1, 0.013), (0.128, 0.024), (0.15, 0.04), (0.164, 0.06), (0.168, 0.078), (0.162, 0.093)]
        ry = [0.034, 0.03, 0.025, 0.02, 0.016, 0.012, 0.008, 0.0052, 0.0022]
        T_, N_, B_ = etube(P, ry, [r * 0.62 for r in ry], K('scales'), n=10, caps=(True, False))
        for i in range(1, 8):
            p = np.asarray(P[i] + (0.0,), float)
            nrm = N_[i]
            h = 0.012 * (1 - i / 9) + 0.003
            for dz in (0.0045, -0.0045):
                cone(p + nrm * ry[i] * 0.7 + [0, 0, dz], p + nrm * (ry[i] + h) + T_[i] * 0.004 + [0, 0, dz], 0.0045 * (1 - i / 10), K('bronze'), n=4)


def end_iron():
    M = FAM['iron']
    # the left: a cast bronze ram, three blades along it, riveted to the casing
    with obj('bb_iron_l', extras=dict(role='end', fam='iron')):
        with at((0.0, 0.0, 0.0), sc=(-1.0, 1.0, 1.0)):
            ferrule(M['rail'])
            xs = [0.018, 0.04, 0.07, 0.1, 0.13, 0.155, 0.17]
            hw = [0.047, 0.04, 0.03, 0.022, 0.016, 0.013, 0.008]
            ell_loft(xs, [-h for h in hw], hw, [0.024, 0.022, 0.018, 0.015, 0.012, 0.01, 0.006], K('bronze'), n=12, caps=(True, True))
            for yk in (0.62, 0.0, -0.62):
                pts = []
                for x, h in zip(xs, hw):
                    pts.append((x, yk * h + 0.0028 * (1 - x / 0.2)))
                pts.append((0.182, yk * 0.006))
                for x, h in zip(xs[::-1], hw[::-1]):
                    pts.append((x, yk * h - 0.0028 * (1 - x / 0.2)))
                slab(poly(pts), 0.0, 0.016 + 0.006 * (1 - abs(yk)), K('brass'), bev=0.0022)
            # the flange where it meets the casing, riveted
            slab(B.chamfer_rect(0.006, 0.05, 0.004) + [0.032, 0.0], -0.004, 0.026, K('iron'), bev=0.003)
            for y in (-0.038, -0.013, 0.013, 0.038):
                stud((0.032, y, 0.026), r=0.0038, h=0.0036, mp=K('brass'), n=8)
    # the right: an anchor on a ring, swinging, a coil of rope round its shank
    with obj('bb_iron_r', extras=dict(role='end', fam='iron')):
        ferrule(M['rail'])
        zlathe((0.03, 0.0, 0.004), [(0.008, 0.0), (0.008, 0.008), (0.006, 0.013), (0.0, 0.015)], K('brass'), n=12, gauge=g_hex)
    with living('bb_iron_r_a', (0.036, 0.0)):
        ring = [(0.046 + math.cos(a) * 0.0115, math.sin(a) * 0.0115, 0.012) for a in np.linspace(0, 2 * math.pi, 5)]  # a forged lozenge shackle (no rings in the UI)
        tube2(ring, 0.0032, K('iron'), n=4, caps=(False, False))
        tube2([(0.056, 0.0, 0.01), (0.11, 0.0, 0.011), (0.162, 0.0, 0.01)], np.array([0.0058, 0.0052, 0.0066]), K('iron'), n=8)
        tube2([(0.068, -0.043, 0.017), (0.068, 0.0, 0.019), (0.068, 0.043, 0.017)], np.array([0.0046, 0.0052, 0.0046]), K('iron'), n=8)
        for sg in (1, -1):
            zlathe((0.068, sg * 0.045, 0.017), [(0.0062, -0.004), (0.0062, 0.002), (0.004, 0.005), (0.0, 0.006)], K('iron'), n=4)
            arm = [(0.163, 0.0, 0.01), (0.161, sg * 0.021, 0.011), (0.151, sg * 0.039, 0.012), (0.134, sg * 0.051, 0.012), (0.116, sg * 0.055, 0.011)]
            tube2(arm, np.array([0.0062, 0.0056, 0.005, 0.0046, 0.004]), K('iron'), n=7)
            fl = [(0.1, sg * 0.056), (0.112, sg * 0.046), (0.128, sg * 0.043), (0.134, sg * 0.05), (0.13, sg * 0.064), (0.116, sg * 0.068)]
            slab(poly(fl), 0.004, 0.017, K('iron'), bev=0.0035)
        zlathe((0.166, 0.0, 0.008), [(0.0085, -0.004), (0.0085, 0.004), (0.006, 0.009), (0.0, 0.011)], K('brass'), n=12, gauge=g_hex)
        coil = [(x, 0.0085 * math.cos(x * 520), 0.011 + 0.0085 * math.sin(x * 520)) for x in np.linspace(0.078, 0.132, 40)]
        tube2(coil, 0.0026, K('rope'), n=5, twist=24 * math.pi)


def end_moon():
    M = FAM['moon']
    with obj('bb_moon_r', extras=dict(role='end', fam='moon')):
        ferrule(M['rail'])
        star4(0.142, -0.046, 0.011, 0.0, k=0.32)
    # the crescent, its horns curving out round the moon (it rocks)
    with living('bb_moon_r_a', (0.03, 0.0)):
        C1, R1 = (0.095, 0.0), 0.07
        C2 = (0.148, 0.0)
        tip = np.array([C1[0] + math.cos(math.radians(112)) * R1, math.sin(math.radians(112)) * R1])
        R2 = float(np.hypot(tip[0] - C2[0], tip[1] - C2[1]))
        t2 = math.atan2(tip[1], tip[0] - C2[0])
        outer = [(C1[0] + math.cos(a) * R1, math.sin(a) * R1) for a in np.linspace(math.radians(112), math.radians(248), 28)]
        inner = [(C2[0] + math.cos(a) * R2, math.sin(a) * R2) for a in np.linspace(2 * math.pi - t2, t2, 28)][1:-1]
        cres = poly(outer + inner)
        slab(cres, -0.004, 0.011, K('silver'), bev=0.0042)
        inl = [(C1[0] + math.cos(a) * (R1 - 0.006), math.sin(a) * (R1 - 0.006)) for a in np.linspace(math.radians(122), math.radians(238), 22)]
        inl += [(C2[0] + math.cos(a) * (R2 + 0.0055), math.sin(a) * (R2 + 0.0055)) for a in np.linspace(2 * math.pi - t2 - 0.12, t2 + 0.12, 22)]
        slab(poly(inl), 0.006, 0.0125, K('lapis'), bev=0.001)
        for a in (150, 180, 210):
            r = (R1 - 0.0105)
            gem((C1[0] + math.cos(math.radians(a)) * r, math.sin(math.radians(a)) * r, 0.0105), 0.0032, 'pearl')
    # the full moon in its cup (it breathes)
    with living('bb_moon_r_b', (0.083, 0.0)):
        # an octagonal moonstone in a rope-silver octagon (no round discs on the bars)
        zlathe((0.083, 0.0, 0.0), [(0.0295, -0.004), (0.0295, 0.006), (0.027, 0.0105), (0.0245, 0.0095)], K('silver_rope'), n=96, caps=(False, False),
               gauge=g_oct)
        zlathe((0.083, 0.0, 0.0), [(0.0245, 0.0095), (0.022, 0.015), (0.012, 0.019), (0.0, 0.0205)], K('pearl'), n=16, gauge=g_oct)
    with living('bb_moon_r_c', (0.138, 0.047)):
        star4(0.138, 0.047, 0.016, 0.0, k=0.3)


def end_cobra():
    M = FAM['cobra']
    with obj('bb_cobra_r', extras=dict(role='end', fam='cobra')):
        ferrule(M['rail'])
        # the tail's coil round the ferrule's end
        coil = [(0.042 + math.cos(a) * r, -0.016 + math.sin(a) * r * 0.62, 0.008) for a, r in zip(np.linspace(0.6 * math.pi, 3.0 * math.pi, 22), np.linspace(0.028, 0.013, 22))]
        tube2(coil, np.linspace(0.0085, 0.0035, 22), K('gilt'), n=7)
        for k in range(2, 20, 4):
            p = coil[k]
            gem((p[0], p[1], p[2] + 0.0062), 0.0028, 'lapis' if k % 8 == 2 else 'carn')
    # the cobra rearing out of the coil, its hood spread (it rears and strikes)
    with living('bb_cobra_r_a', (0.05, 0.0)):
        body = [(0.044, -0.008, 0.009), (0.057, 0.005, 0.0095), (0.063, 0.021, 0.01), (0.057, 0.035, 0.0105), (0.058, 0.048, 0.011), (0.065, 0.057, 0.011)]
        tube2(body, np.array([0.0108, 0.0106, 0.0102, 0.0097, 0.0092, 0.0086]), K('gilt'), n=9)
        # the belly scales down the front of the rising body
        for k in range(1, 5):
            p0, p1 = np.array(body[k]), np.array(body[k + 1])
            gem(tuple((p0 + p1) / 2 + [0.0, 0.0, 0.0085]), 0.0026, 'turq' if k % 2 else 'lapis')
        with at((0.068, 0.058, 0.0), roll=-0.14, sc=(0.5, 0.5, 0.7)):
            hood = poly([(0.0, -0.035), (0.05, -0.02), (0.07, 0.018), (0.058, 0.068), (0.026, 0.094), (0.0, 0.1), (-0.026, 0.094), (-0.058, 0.068), (-0.07, 0.018),
                         (-0.05, -0.02)])
            slab(hood, 0.004, 0.017, K('gilt'), bev=0.0045)
            for sg in (1, -1):
                for j, (y0, y1) in enumerate(((-0.012, 0.014), (0.017, 0.042), (0.045, 0.068), (0.071, 0.088))):
                    w0 = 0.056 - abs(j - 1) * 0.009 - (0.012 if j == 3 else 0.0)
                    cell = [(sg * 0.011, y0), (sg * w0, y0 + 0.005), (sg * (w0 - 0.008), y1), (sg * 0.011, y1)]
                    slab(poly(cell), 0.013, 0.0195, K('lapis' if j % 2 == 0 else 'turq'), bev=0.0009)
            slab(poly([(-0.0075, -0.02), (0.0075, -0.02), (0.006, 0.09), (-0.006, 0.09)]), 0.013, 0.021, K('carn'), bev=0.0012)
            # the head over the hood's crown: a gilt dome, carnelian eyes, a brow ridge
            zlathe((0.0, 0.104, 0.008), [(0.024, 0.0), (0.023, 0.008), (0.018, 0.014), (0.009, 0.0175), (0.0, 0.0185)], K('gilt'), n=16)
            for sg in (1, -1):
                gem((sg * 0.0095, 0.109, 0.022), 0.0042, 'carn')
            tube2([(-0.017, 0.115, 0.021), (0.0, 0.12, 0.025), (0.017, 0.115, 0.021)], np.array([0.0028, 0.0032, 0.0028]), K('gilt'), n=5)


def set_head():
    """the Set beast's head in profile, looking along +x: a rounded skull, a long snout curving down to a blunt
    tip, tall ears with squared, flared tops"""
    xs = [0.026, 0.036, 0.048, 0.06, 0.072, 0.084, 0.095, 0.104, 0.111, 0.117, 0.12]
    top = [0.068, 0.081, 0.087, 0.085, 0.078, 0.071, 0.063, 0.056, 0.049, 0.043, 0.038]
    bot = [0.042, 0.039, 0.042, 0.047, 0.05, 0.048, 0.044, 0.039, 0.034, 0.031, 0.03]
    ell_loft(xs, bot, top, [0.017, 0.022, 0.022, 0.019, 0.016, 0.014, 0.012, 0.0105, 0.009, 0.0072, 0.004], K('granite'), n=12)
    # the ears, rising from the back of the skull and leaning back a little, gilt on their squared tops
    for dx, h, z0, lean in ((0.033, 0.14, -0.007, -0.009), (0.05, 0.134, 0.009, -0.005)):
        ear = poly([(dx - 0.009, 0.074), (dx + 0.0085, 0.077), (dx + 0.0055 + lean * 0.6, h - 0.02), (dx + 0.0115 + lean, h), (dx - 0.0105 + lean, h + 0.0018),
                    (dx - 0.0062 + lean * 0.6, h - 0.02)])
        slab(ear, z0, z0 + 0.012, K('granite'), bev=0.0032)
        slab(poly([(dx - 0.0115 + lean, h - 0.007), (dx + 0.0122 + lean, h - 0.008), (dx + 0.0126 + lean, h + 0.0012), (dx - 0.0115 + lean, h + 0.003)]),
             z0 + 0.0085, z0 + 0.016, K('gilt'), bev=0.0012)
    # the eye in a gilt socket, the line of the mouth in gilt
    zlathe((0.064, 0.071, 0.017), [(0.0074, 0.0), (0.0072, 0.003), (0.0056, 0.0046)], K('gilt'), n=12, caps=(False, False))
    gem((0.064, 0.071, 0.0205), 0.0047, 'carn')
    tube2([(0.072, 0.052, 0.0145), (0.09, 0.0495, 0.0122), (0.106, 0.042, 0.0098), (0.117, 0.034, 0.0072)], np.array([0.0017, 0.0016, 0.0013, 0.0009]),
          K('gilt'), n=4)


def end_set():
    M = FAM['set']
    with obj('bb_set_r', extras=dict(role='end', fam='set')):
        ferrule('gilt')
    with living('bb_set_r_a', (0.028, 0.012)):
        etube([(0.016, -0.004), (0.028, 0.018), (0.038, 0.038), (0.044, 0.056)], [0.019, 0.017, 0.015, 0.014], [0.014, 0.013, 0.012, 0.011], K('granite'), n=9,
              caps=(True, False))
        # a gilt collar inlaid with onyx and carnelian
        etube([(0.026, 0.012), (0.031, 0.022), (0.035, 0.03)], [0.0215, 0.0205, 0.0195], [0.0165, 0.0158, 0.015], K('gilt'), n=10)
        for k, y in enumerate((0.014, 0.021, 0.028)):
            gem((0.031 + (y - 0.014) * 0.35, y, 0.0168), 0.0026, 'carn' if k % 2 == 0 else 'onyx')
        set_head()


def end_sphinx():
    M = FAM['sphinx']
    with obj('bb_sphinx_r', extras=dict(role='end', fam='sphinx')):
        ferrule('gilt')
        # the foreleg in a nemes-striped cuff, the palm of the paw
        ell_loft([0.018, 0.03, 0.046, 0.062, 0.074], [-0.042, -0.038, -0.034, -0.032, -0.03], [0.036, 0.032, 0.028, 0.028, 0.03], [0.024, 0.023, 0.022, 0.022, 0.022],
                 K('stone'), n=12, caps=(True, False))
        ell_loft([0.022, 0.03, 0.038], [-0.045, -0.044, -0.043], [0.039, 0.039, 0.038], [0.026, 0.0265, 0.026], K('nemes'), n=12)
        zlathe((0.08, -0.002, 0.0), [(0.034, -0.006), (0.034, 0.01), (0.029, 0.019), (0.018, 0.025), (0.0, 0.027)], K('stone'), n=18, lobes=4, lobe_amp=0.06)
    # the toes, spread on the palm's outer edge, claws out (they flex)
    with living('bb_sphinx_r_a', (0.08, -0.002)):
        for i, a in enumerate((-62, -22, 18, 58)):
            ar = math.radians(a)
            c, s_ = math.cos(ar), math.sin(ar)
            p = (0.08 + c * 0.034, -0.002 + s_ * 0.034)
            r = 0.0128 - 0.0016 * abs(i - 1.5)
            zlathe((p[0], p[1], 0.004), [(r, -0.004), (r, 0.006), (r * 0.82, 0.0125), (r * 0.45, 0.0165), (0.0, 0.0175)], K('stone'), n=12, lobes=2, lobe_amp=0.1)
            base = np.array([p[0] + c * r * 0.7, p[1] + s_ * r * 0.7, 0.012])
            tip = base + [c * 0.016 + 0.002, s_ * 0.016 - 0.006, 0.0]
            cone(base, tip, 0.0042, K('ivory'), n=5, bend=(s_ * 0.003, -c * 0.003, 0.0))


def end_cave():
    with obj('bb_cave_r', extras=dict(role='end', fam='cave')):
        ferrule('pale')
        zlathe((0.042, 0.0, 0.0), [(0.034, -0.006), (0.034, 0.008), (0.028, 0.017), (0.016, 0.023), (0.0, 0.025)], K('pale'), n=16, lobes=5, lobe_amp=0.12)
        for x, L in ((0.03, 0.034), (0.046, 0.05), (0.06, 0.028)):
            cone((x, -0.026, 0.006), (x + 0.004, -0.026 - L, 0.008), 0.0075, K('pale'), n=6, bend=(0.002, 0.0, 0.0))
    with living('bb_cave_r_a', (0.05, 0.0)):
        for i, (a, L, r) in enumerate(((-50, 0.058, 0.0115), (-22, 0.094, 0.017), (4, 0.116, 0.02), (30, 0.088, 0.0155), (56, 0.058, 0.011), (-36, 0.04, 0.0085),
                                       (16, 0.05, 0.009), (44, 0.036, 0.0075))):
            ar = math.radians(a)
            c, s_ = math.cos(ar), math.sin(ar)
            crystal((0.048 + c * 0.01, s_ * 0.01, 0.004 + 0.003 * (i % 3)), (0.048 + c * (0.01 + L), s_ * (0.01 + L), 0.01 + 0.006 * (i % 2)), r, K('crystal'),
                    seed=20 + i)


def end_thorn():
    with obj('bb_thorn_r', extras=dict(role='end', fam='thorn')):
        ferrule('horn')
        zlathe((0.044, 0.0, 0.0), [(0.034, -0.006), (0.034, 0.01), (0.028, 0.02), (0.016, 0.027), (0.0, 0.029)], K('hide'), n=18, lobes=6, lobe_amp=0.09)
    with living('bb_thorn_r_a', (0.044, 0.0)):
        for i in range(11):
            a = -math.radians(112) + i * math.radians(224) / 10
            c, s_ = math.cos(a), math.sin(a)
            j = float(hsh(i, 2, 95))
            L = 0.03 + 0.03 * j + (0.012 if i in (4, 6) else 0.0)
            r0 = 0.026
            tw = 0.008 * (1 if i % 2 else -1)
            cone((0.044 + c * r0, s_ * r0, 0.008), (0.044 + c * (r0 + L) - s_ * tw, s_ * (r0 + L) + c * tw, 0.004), 0.0085 + 0.003 * j, K('horn'), n=6,
                 bend=(-s_ * tw * 0.5, c * tw * 0.5, 0.004))
            if i % 4 == 1:
                gem((0.044 + c * (r0 + L * 0.35), s_ * (r0 + L * 0.35), 0.011), 0.0034, 'blood')


def end_oasis():
    with obj('bb_oasis_r', extras=dict(role='end', fam='oasis')):
        ferrule('gilt')
        zlathe((0.04, 0.0, 0.0), [(0.016, -0.004), (0.016, 0.008), (0.012, 0.014), (0.0, 0.016)], K('gilt_rope'), n=16, gauge=g_oct)
    with living('bb_oasis_r_a', (0.04, 0.0)):
        for i, a in enumerate((-78, -52, -26, 0, 26, 52, 78)):
            with at((0.04, 0.0, -0.012 + 0.0012 * abs(i - 3)), roll=math.radians(a) - math.pi / 2):
                petal(0.07 - 0.008 * abs(i - 3) / 3, 0.034, 'turq', t=0.005)
    with living('bb_oasis_r_b', (0.04, 0.0)):
        for i, a in enumerate((-48, -16, 16, 48)):
            with at((0.042, 0.0, -0.002 + 0.001 * i), roll=math.radians(a) - math.pi / 2):
                petal(0.05, 0.028, 'lotus', t=0.005)
        zlathe((0.05, 0.0, 0.006), [(0.0105, 0.0), (0.0105, 0.005), (0.0075, 0.009), (0.0, 0.011)], K('gilt'), n=16, gauge=g_oct)
        for k in range(5):
            a = k * 2 * math.pi / 5
            gem((0.05 + math.cos(a) * 0.006, math.sin(a) * 0.006, 0.0155), 0.0018, 'carn')


def end_mini():
    with obj('bb_mini_r', extras=dict(role='end', fam='mini')):
        ferrule('iron')
        etube([(0.024, 0.0), (0.04, 0.0)], [0.012, 0.01], [0.008, 0.007], K('brass'), n=10)
        blade = poly([(0.038, 0.009), (0.058, 0.022), (0.08, 0.026), (0.104, 0.018), (0.128, 0.006), (0.138, 0.0), (0.128, -0.006), (0.104, -0.018), (0.08, -0.026),
                      (0.058, -0.022), (0.038, -0.009)])
        slab(blade, -0.002, 0.009, K('iron'), bev=0.0042)
        slab(poly([(0.042, 0.0025), (0.12, 0.0012), (0.13, 0.0), (0.12, -0.0012), (0.042, -0.0025)]), 0.006, 0.0115, K('iron'), bev=0.0015)
        for x in (0.026, 0.036):
            zlathe((x, 0.0, 0.004), [(0.0035, 0.0), (0.0035, 0.004), (0.0, 0.0062)], K('brass'), n=4)
    with living('bb_mini_r_a', (0.03, -0.034)):
        # a swinging lozenge tab, not a ring (no circles in the UI): a stepped brass bail, a bevelled lozenge plate
        # and a cut carnelian lozenge set in it, its point hanging down like an obelisk tip
        tube2([(0.03, -0.03, 0.008), (0.03, -0.039, 0.008)], np.array([0.003, 0.003]), K('iron'), n=6)
        slab(B.chamfer_rect(0.0062, 0.0021, 0.0012) + [0.03, -0.0405], 0.004, 0.0115, K('brass'), bev=0.0012)
        slab(B.chamfer_rect(0.0042, 0.0016, 0.0009) + [0.03, -0.0372], 0.005, 0.0105, K('brass'), bev=0.001)
        loz = [(0.03, -0.0425), (0.0405, -0.0535), (0.03, -0.0685), (0.0195, -0.0535)]
        slab(poly(loz), 0.0035, 0.0105, K('brass'), bev=0.0022)
        cut_gem([(0.03, -0.0458), (0.0362, -0.0535), (0.03, -0.0632), (0.0238, -0.0535)], 0.0095, 0.0118, 0.0152, 0.5, FAM['mini']['seal'])


# =============================================================================== the phase gems
def seal(fam):
    M = FAM[fam]
    dia = [(0.0, 0.032), (0.0072, 0.0215), (0.0112, 0.0), (0.0072, -0.0215), (0.0, -0.032), (-0.0072, -0.0215), (-0.0112, 0.0), (-0.0072, 0.0215)]
    with obj('bb_%s_seal' % fam, extras=dict(role='seal', fam=fam)):
        # the clasp across the casing, the setting's rim round the stone, four claws gripping it
        slab(B.chamfer_rect(0.0042, BH + 0.0035, 0.0025), 0.0, 0.0165, K(M['bezel']), bev=0.0022)
        slab(offset_poly(poly(dia), -0.0026), 0.011, 0.0195, K(M['bezel']), bev=0.0016)
        cut_gem(dia, 0.016, 0.0205, 0.0285, 0.48, M['seal'])
        for x, y in ((0.0, 0.031), (0.0, -0.031), (0.0108, 0.0), (-0.0108, 0.0)):
            zlathe((x * 1.05, y * 1.05, 0.0175), [(0.0021, 0.0), (0.0019, 0.0035), (0.0, 0.0055)], K(M['bezel']), n=6)


def stub(fam):
    M = FAM[fam]
    with obj('bb_%s_stub' % fam, extras=dict(role='stub', fam=fam)):
        for sg in (1, -1):
            y0 = sg * (BH + 0.0035)
            y1 = sg * (BTH + 0.002)
            jag = [(-0.0042, y0), (0.0042, y0), (0.0042, y1 + sg * 0.006), (0.0018, y1 + sg * 0.0015), (0.0, y1 + sg * 0.0068), (-0.002, y1), (-0.0042, y1 + sg * 0.004)]
            slab(poly(jag), 0.0, 0.0165, K(M['bezel']), bev=0.0018)


# =============================================================================== the bounty rail (the star family)
def rail_seg(fam):
    M = FAM[fam]
    with obj('bb_%s_m' % fam, extras=dict(role='body', fam=fam)):
        slab([(0.0, -TH - 0.004), (S, -TH - 0.004), (S, TH + 0.004), (0.0, TH + 0.004)], -0.006, 0.002, K(M['floor']), bev=0.0)
        for sg in (1, -1):
            y = sg * H
            P = [(0.0, y), (S, y)] if sg > 0 else [(S, y), (0.0, y)]
            rail(P, ROPE, K(M['rope']))
            rail(P, LIP, K(M['lip'] if M.get('lip') else M['rail']))
            yb = sg * (H - 0.018)
            n = 10
            for i in range(1, n):
                a, b = i * S / n + 0.0016, (i + 1) * S / n - 0.0016
                slab([(a, yb - 0.0032), (b, yb - 0.0032), (b, yb + 0.0032), (a, yb + 0.0032)], 0.013, 0.0188, K(M['cells'][(i + (sg > 0)) % 2]), bev=0.0007)
            gem((0.0, yb, 0.0135), 0.0052, M['gem'])


def medal_ring(M, bezel=None):
    """the medallion's well and the turned ring round it (outer to inner, so the faces look at the viewer)"""
    slab(B.circle(PR + 0.006, 40), -0.006, 0.0, K(M['floor']), bev=0.0)
    zlathe((0.0, 0.0, 0.0), [(MR, 0.0), (MR, 0.012), (MR - 0.002, 0.02), (MR - 0.007, 0.026), (MR - 0.012, 0.024), (MR - 0.015, 0.019)], K(M['rope']), n=48)
    zlathe((0.0, 0.0, 0.0), [(MR - 0.015, 0.019), (MR - 0.017, 0.021), (PR + 0.012, 0.021), (PR + 0.009, 0.025), (PR + 0.004, 0.024), (PR + 0.001, 0.016),
                             (PR, 0.003)], K(bezel or M['lip']), n=48)


def right_side(a):
    a = (a + math.pi) % (2 * math.pi) - math.pi
    return abs(a) < math.radians(38)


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
        for i in range(6):
            a = math.pi / 2 + i * 2 * math.pi / 6
            if right_side(a):
                continue
            gem((math.cos(a) * (MR - 0.0075), math.sin(a) * (MR - 0.0075), 0.021), 0.0052, 'lapis')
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


def cap_star():
    M = FAM['star']
    with obj('bb_star_cap', extras=dict(role='cap', fam='star')):
        slab(B.chamfer_rect(0.025, H + 0.01, 0.012) + [0.008, 0.0], -0.006, 0.032, K(M['rail']), bev=0.005)
        slab(B.chamfer_rect(0.006, H + 0.012, 0.004) + [0.0, 0.0], -0.004, 0.036, K(M['rope']), bev=0.002)
        gem((0.016, H - 0.016, 0.031), 0.0056, M['gem'])
        gem((0.016, -H + 0.016, 0.031), 0.0056, M['gem'])
        with at((0.034 + 0.042, 0.0, 0.0)):
            sheriff_star(0.04, 0.0, mat='gilt', boss='carn')


BOSS_FAMS = ['sun', 'moon', 'cobra', 'croc', 'set', 'sphinx', 'iron', 'cave', 'thorn', 'oasis', 'mini']
ENDS = dict(sun=end_sun, moon=end_moon, cobra=end_cobra, croc=end_croc, set=end_set, sphinx=end_sphinx, iron=end_iron, cave=end_cave, thorn=end_thorn,
            oasis=end_oasis, mini=end_mini)


def bounds_of(d):
    vs = [np.concatenate(b.V) for b in d['bufs'].values() if b.V]
    V = np.concatenate(vs)
    return [round(float(v), 4) for v in (V[:, 0].min(), V[:, 1].min(), V[:, 0].max(), V[:, 1].max())]


def build():
    for f in BOSS_FAMS:
        seg(f)
        ENDS[f]()
        seal(f)
        stub(f)
    rail_seg('star')
    medal_star()
    cap_star()
    bounds = {d['name']: bounds_of(d) for d in B.OBJS}
    meta = dict(H=H, TH=TH, S=S, PR=PR, MR=MR, BH=BH, BTH=BTH, BS=BS, fams=BOSS_FAMS + ['star'], bounds=bounds, rig=RIG)
    B.empty('bb_meta', kit=json.dumps(meta))
    return meta


def preview(path):
    """a quick software render of every finial and gem (front view, the atlas's colours, a soft key light)"""
    from PIL import Image, ImageDraw
    names = [d['name'] for d in B.OBJS if d['name'].endswith(('_r', '_l', '_seal'))]
    groups = {}
    for d in B.OBJS:
        base = d['name'][:-2] if d['name'][-2:] in ('_a', '_b', '_c') else d['name']
        groups.setdefault(base, []).append(d)
    cell, sc = 200, 820
    cols = 6
    img = Image.new('RGB', (cols * cell, ((len(names) + cols - 1) // cols) * cell), (40, 34, 30))
    dr = ImageDraw.Draw(img)
    atl = U.ATL
    L = np.array([-0.4, 0.6, 0.7])
    L /= np.linalg.norm(L)
    for k, nm in enumerate(names):
        ox, oy = (k % cols) * cell + cell // 2, (k // cols) * cell + cell // 2
        x0 = 0.0
        if nm.endswith('_r'):
            ox -= 70
        if nm.endswith('_l'):
            ox += 70
        tris = []
        for d in groups.get(nm, []):
            for b in d['bufs'].values():
                if not b.V:
                    continue
                V = np.concatenate(b.V)
                for f, uv in zip(b.F, b.U):
                    p = V[f]
                    n = np.cross(p[1] - p[0], p[2] - p[0])
                    if np.linalg.norm(n) < 1e-12:
                        continue
                    n = n / np.linalg.norm(n)
                    u = np.mean(uv, 0)
                    tx = int(np.clip(u[0] * U.AW, 0, U.AW - 1))
                    ty = int(np.clip((1 - u[1]) * U.AH, 0, U.AH - 1))
                    c = atl[ty, tx].astype(float)
                    sh = 0.45 + 0.75 * max(0.0, float(n @ L))
                    if n[2] < -0.2:
                        continue
                    tris.append((float(p[:, 2].mean()), [(ox + (q[0] - x0) * sc, oy - q[1] * sc) for q in p], tuple(int(min(255, v * sh)) for v in c)))
        tris.sort(key=lambda t: t[0])
        for _, pts, c in tris:
            dr.polygon(pts, fill=c)
        dr.text((k % cols * cell + 4, k // cols * cell + 4), nm, fill=(255, 240, 200))
    img.save(path)


def main():
    t0 = time.time()
    paint_all()
    tmp = tempfile.mkdtemp(prefix='bossbar_tex_')
    try:
        tex = U.write_textures(tmp)
        build()
        tot = sum(U.tri_count(d['bufs']) for d in B.OBJS)
        print('pieces:', len(B.OBJS), 'tris (before welding):', tot, 'atlas rows', U._SH['y'] + U._SH['rowh'])
        if '--preview' in sys.argv:
            preview(sys.argv[sys.argv.index('--preview') + 1])
            return
        tris, byname, MATS = U.assemble(tex, OUT)
        big = sorted(tris.items(), key=lambda kv: -kv[1])[:8]
        print('heaviest:', big)
        print('wrote', OUT, '%.2f MB' % (os.path.getsize(OUT) / 1e6), '%.1fs' % (time.time() - t0))
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == '__main__':
    main()
