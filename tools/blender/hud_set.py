#!/usr/bin/env python3.13
"""THE HUD SET (dustUP): the run HUD's frame, carved headless in Blender and exported as one glTF of named pieces
(src/game/ui/HudSet3D.ts reads them by name, merges them into two meshes and springs each piece on its own).

  python3.13 tools/blender/hud_set.py                 -> public/models/ui/hud_set.glb
  python3.13 tools/blender/hud_set.py --preview PNG   -> a quick software render of every piece

The same language as the boss bars (tools/blender/boss_bars.py, whose painters and tiles it reuses): chipped
sandstone, gilt, lapis, carnelian and onyx, crisp limited-palette pixel art at 256 texels a metre. No round shape
faces the viewer anywhere: cartouches have cut ends, wells are stepped squares, gems are cut lozenges.

Units: every piece is drawn in HUD pixels through q() (PXM HUD px a kit metre), x right, y up, the face toward +z.
  hs_rank       the header's rank block: a battered sandstone pylon block, a cavetto cornice with painted leaf
                cells, gilt torus rolls down its corners, a sunk lapis panel for the rank (origin: its top left)
  hs_bar        the bounty bar: an onyx cartouche in a gilt rim with an obelisk-tip end, a shen tie bar, and the
                progress channel under it (origin: its left end, on the bar's centre line)
  hs_fill       the molten-gold progress inlay in the channel (origin: its left end; scaled along x)
  hs_wing       a falcon's wing hanging under the bar (origin: its root)
  hs_capital    the papyrus-umbel capital under the rank block (origin: the column's top centre)
  hs_colseg     one bundled-papyrus column segment, SEG tall, its binding at the top (origin: its top centre)
  hs_foot       the column's foot: a binding and a stepped base (origin: its top centre)
  hs_slot       a stepped cartouche slot on a corbel: a square stepped well, an onyx figure strip, a tie bar
                (origin: its left end at the column's face, on its centre line)
  hs_ingot      a pyramid of three gold deben bars with lit top faces, stamped (the purse's icon in the first
                slot's well; origin: its centre)
  hs_cylmount   the revolver cylinder's seat: a hexagonal sandstone sun-seal, a sunk lapis well, six stepped
                obelisk rays (origin: the cylinder's axis; built for a 19 px cylinder)
  hs_plinth     the vitals' carved base: a stepped footing with a lapis inlay, battered end blocks, a sunk band of
                hieroglyphs in a gilt bead and a cap course with a gilt roll (origin: its bottom left)
  hs_hp         the stepped onyx plate for the soul's figure (origin: its bottom left)
  hs_stopper    the soul reliquary's canopic lid: a falcon head (Qebehsenuef), a lapis wig, a gilt collar
                (origin: the glass's mouth, on its axis; built toward -x)
  hs_endcap     the reliquary's far end: a gilt collar, a pyramidion and the stepped socket Serket's tail rises out
                of (origin: the glass's end; toward +x)
  hs_heart      the heart: a stylized anatomical heart in banded carnelian (ventricles tapering to a gilt apex, two
                atrial lobes), the gilt aortic arch with three branch stubs, the pulmonary trunk and vena cava banded
                in lapis, a gilt coronary band set with stones and a gilt fillet between the ventricles, in an ink hull
  hs_heartv     its chambers' windows: four lens-shaped cuts the soul light shows through (lit by the beat)
  hs_aorta      the banded gilt soul vessel from the heart's flank into the reliquary's mouth collar
  hs_seal_l/_r  the seal binding a tarot card's skill until it is learned: a lapis strap in gilt and a carnelian
                clay seal with a gilt djed, in two halves along a jagged crack (origin: the card's centre)
  hs_tseg       one segment of Serket's tail: bone-chitin plates, a keel and two spines (origin: its rear joint;
                built curling anticlockwise, spines and sting on the +y side, the inside of the curl)
  hs_twin       its venom window, a cut hexagonal glass (lit from the HUD by stamina)
  hs_tsting     the telson and its hooked stinger (origin: its rear joint)
  hs_tswin      the telson's venom bladder window
  hs_pylon      the top-right pylon lintel: a cavetto cornice, the DAY cartouche, the lapis countdown strip and
                a stepped niche for the soul hourglass (origin: its top right)
  hs_well       a hanging angular well for the omen and the road (origin: its top left)
  hs_meta       an empty whose extras hold PXM and the pieces' bounds (JSON)
"""
import sys, os, math, time, json, tempfile, shutil

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import boss_bars as BB  # noqa: E402  (sets the 512 atlas, its painters and the falcon wing)
import ui_kit as U  # noqa: E402
import bazaar_set as B  # noqa: E402
from bazaar_set import hsh, vn, fbm, ramp, at, obj  # noqa: E402
from ui_kit import K, put, pal, grid, slab, rail, tube2, offset_poly, signed_area  # noqa: E402

OUT = os.path.join(U.ROOT, 'public', 'models', 'ui', 'hud_set.glb')
PXM = 160.0  # HUD px a kit metre (the boss bars use 165)
SEG = 24  # a column segment's height (px)


def q(v):
    return v / PXM


def Q(pts):
    return np.asarray(pts, float) / PXM


U.AW, U.AH = 512, 512
U.ATL = np.zeros((U.AH, U.AW, 3), np.uint8)
U.ATL[:] = (96, 64, 40)
U.AMR = np.zeros((U.AH, U.AW, 3), np.uint8)
U.AMR[..., 1] = 205
U.AGL = np.zeros((U.AH, U.AW, 3), np.uint8)

STONE, ENAMEL, DARK, GILTC = U.STONE, U.ENAMEL, U.DARK, U.GILTC
CHIT = ramp(0x3a2c1e, 0x6a5840, 0x988466, 0xbcaa88, 0xd8caa8, 0xeee2c6, 0xfcf6e6)
VGL = ramp(0x020804, 0x06160a, 0x0c2a12, 0x16441c, 0x24622a, 0x3a8a34, 0x66b048)
HEART = ramp(0x1a0408, 0x3c0a14, 0x661424, 0x942232, 0xbc3a40, 0xe0665a, 0xffae96)
SOULV = ramp(0x0a1a3a, 0x163a6e, 0x2a6aa8, 0x46a2d6, 0x7ad2f0, 0xb8f0fa, 0xf0ffff)
INK = ramp(0x0a0604, 0x100a06, 0x160e08, 0x1c120a, 0x22160c, 0x2a1c10, 0x342414)


# =============================================================================== textures
def pt_chitin(T, seed):
    """bone-chitin: polished pale plates, fine growth lines across them, dark pores and a worn edge"""
    tx, ty = grid(T, T)
    n = fbm(tx, ty, 8, seed, 3, T, T)
    t = 4 + (n > 0.6).astype(int) - (n < 0.38).astype(int)
    g = ((ty + (fbm(tx, ty, 6, seed + 1, 2, T, T) * 4).astype(int)) % 6) == 0
    t -= g.astype(int)
    t -= (hsh(tx, ty, seed + 2) < 0.035).astype(int) * 2
    t += (hsh(tx, ty, seed + 3) > 0.985).astype(int) * 2
    return pal(CHIT, np.clip(t, 1, 6)), np.full((T, T), ENAMEL)


def pt_vglass(T, seed):
    """venom glass, dark until the HUD lights it: deep green, a few streaks and seeds in the glass"""
    tx, ty = grid(T, T)
    n = fbm(tx, ty, 6, seed, 3, T, T)
    t = 2 + (n > 0.6).astype(int) - (n < 0.35).astype(int)
    st = ((tx + ty * 2) % 11) == 0
    t += (st & (n > 0.5)).astype(int) * 2
    t += (hsh(tx, ty, seed + 1) > 0.97).astype(int) * 3
    return pal(VGL, np.clip(t, 0, 6)), np.full((T, T), ENAMEL)


def pt_carnelian(T, seed):
    """carnelian: polished agate banding in the stone's own red-orange, warped and wavy, milky inclusions, glints"""
    tx, ty = grid(T, T)
    w = fbm(tx, ty, 10, seed, 3, T, T)
    n = fbm(tx, ty, 6, seed + 1, 2, T, T)
    band = np.sin(2 * math.pi * (ty * 3 + tx) / T + w * 5.0)
    t = 3 + (band > 0.6).astype(int) - (band < -0.55).astype(int) + (n > 0.7).astype(int) - (n < 0.3).astype(int)
    t += (hsh(tx, ty, seed + 2) > 0.988).astype(int) * 2
    t -= (hsh(tx, ty, seed + 3) < 0.014).astype(int)
    return pal(U.CARN, np.clip(t, 1, 6)), np.full((T, T), ENAMEL)


def pt_gilt_eng(T, seed):
    """engraved gilt: the kit's gold with incised zigzags, each groove dark with a lit lip under it"""
    rgb, cls = U.pt_metal(T, seed, 'gilt')
    tx, ty = grid(T, T)
    g = ((ty + np.abs((tx % 6) - 3)) % 6) == 0
    lip = np.roll(g, 1, axis=0) & ~g
    rgb = rgb.copy()
    rgb[g] = U.GILT[1]
    rgb[lip] = U.GILT[5]
    return rgb, cls


def pt_flat(P, lv):
    def f(T, seed):
        tx, ty = grid(T, T)
        n = fbm(tx, ty, 6, seed, 2, T, T)
        t = lv + (n > 0.62).astype(int) - (n < 0.34).astype(int)
        return pal(P, np.clip(t, 0, 6)), np.full((T, T), ENAMEL)
    return f


def pt_cornice(T, seed):
    """the cavetto's painted leaves: upright cells of lapis, carnelian and turquoise between gilt ribs, darker up
    in the hollow, chipped"""
    tx, ty = grid(T, T)
    cell = (tx // 4) % 6
    rib = (tx % 4) == 0
    cols = [U.LAPIS, U.GILT, U.CARN, U.GILT, U.TURQ, U.GILT]
    n = fbm(tx, ty, 6, seed, 2, T, T)
    shade = 4 - (ty > T * 0.6).astype(int) + (n > 0.62).astype(int) - (n < 0.34).astype(int)
    rgb = np.zeros((T, T, 3), np.uint8)
    cls = np.full((T, T), ENAMEL)
    for k, P in enumerate(cols):
        m = cell == k
        rgb[m] = pal(P, np.clip(shade, 1, 6))[m]
        if P is U.GILT:
            cls[m] = GILTC
    rgb[rib] = U.GILT[2]
    cls[rib] = DARK
    chip = fbm(tx, ty, 5, seed + 3, 2, T, T) > 0.7
    rgb[chip] = pal(U.SAND, np.clip(shade + 1, 1, 6))[chip]
    cls[chip] = STONE
    return rgb, cls


def paint_all():
    tiles = (
        ('gilt', lambda: U.pt_metal(32, 7, 'gilt')), ('brass', lambda: U.pt_metal(32, 5, 'brass')), ('iron', lambda: U.pt_metal(32, 3, 'iron')),
        ('gilt_rope', lambda: U.pt_gilt_rope(32, 26)), ('stone', lambda: U.pt_stone(32, 15)), ('pale', lambda: BB.pt_stone2(32, 46, BB.PALE)),
        ('lapis', lambda: U.pt_enamel(32, 17, U.LAPIS)), ('carn', lambda: U.pt_enamel(32, 22, U.CARN)), ('turq', lambda: U.pt_enamel(32, 23, U.TURQ)),
        ('onyx', lambda: U.pt_enamel(32, 24, U.ONYX)), ('horn', lambda: BB.pt_horn(32, 49)), ('chitin', lambda: pt_chitin(32, 61)),
        ('vglass', lambda: pt_vglass(32, 62)), ('carn_stone', lambda: pt_carnelian(32, 65)), ('soulv', lambda: pt_flat(SOULV, 4)(32, 66)),
        ('gilt_eng', lambda: pt_gilt_eng(32, 68)),
        ('ink', lambda: pt_flat(INK, 2)(32, 67)), ('cornice', lambda: pt_cornice(32, 63)), ('sand', lambda: BB.pt_stone2(32, 64, U.SAND)),
    )
    for nm, fn in tiles:
        rgb, cls = fn()
        put(nm, rgb, cls, 'tile')
    rgb, cls, gl = BB.pt_molten(32, 60)
    put('molten', rgb, cls, 'tile', glow=gl)
    # the base's band of sunk hieroglyphs (one strip as long as the band: the signs never repeat in step)
    put('hs_hiero', *U.pt_hiero(int(round((BAND[1] - BAND[0]) * U.D / PXM)) + 2, [(0, int(round((BAND[3] - BAND[2]) * U.D / PXM)) + 1, 'band')], 7, GLYPHS))
    for nm in ('parch', 'papyrus'):
        U.FILLS[nm] = (np.full((8, 8, 3), 200, np.uint8), 8)


# =============================================================================== geometry helpers (px in, metres out)
def pslab(pts, z0, z1, mat, bev=0.6, uvo=None):
    P = Q(pts)
    if uvo is None:
        return slab(P, q(z0), q(z1), K(mat), bev=q(bev))
    return slab(P, q(z0), q(z1), K(mat), bev=q(bev), uvo=(q(uvo[0]), q(uvo[1])))


def crect(cx, cy, hw, hh, c):
    return B.chamfer_rect(hw, hh, c) + [cx, cy]


def rim(pts, mat, w=1.6, h=2.0, z0=0.0, closed=True):
    """a gilt bead round a polygon's edge (inward from it), standing h px proud"""
    P = np.asarray(pts, float)
    if signed_area(P) < 0:
        P = P[::-1]
    prof = [(0.0, 0.0), (0.0, h * 0.55), (w * 0.2, h * 0.9), (w * 0.5, h), (w * 0.8, h * 0.85), (w, h * 0.4), (w, 0.0)]
    rail(Q(P), [(q(s), q(z)) for s, z in prof], K(mat), inward='ccw', closed=closed, z0=q(z0))


def xsweep(x0, x1, prof, mat, caps=True):
    """a moulding run straight along x: prof [(y, z)] px; the u of its texture runs along x"""
    rings = [[(q(x), q(y), q(z)) for y, z in prof] for x in (x0, x1)]
    V, F, UV, c0, c1 = B.loft(np.array(rings), closed=False)
    F, UV = U.fix_facing(V, F, UV, (0, 0, 1), min(len(prof) - 2, int(np.argmax([z for _, z in prof]))))
    B.emit(V, F, UV, K(mat))
    if caps:
        for cap, want in ((c0, (-1, 0, 0)), (c1, (1, 0, 0))):
            BB.emit_cap(V, cap, want, K(mat))


def cornice(x0, x1, y_top, z0, mat='cornice', h=6.0, out=1.6):
    """the Egyptian cavetto: a gorge flaring up and out to a flat top, its foot on a torus roll"""
    prof = [(y_top - h, z0 + 0.2), (y_top - h * 0.78, z0 + 1.0), (y_top - h * 0.5, z0 + 2.0), (y_top - h * 0.22, z0 + 3.2), (y_top, z0 + 4.4),
            (y_top + 0.01, z0 + 4.4 - out * 0.4), (y_top + 0.02, z0 - 0.4)]
    xsweep(x0 - out, x1 + out, prof, mat)
    tube2([(q(x0 - out * 0.5), q(y_top - h - 0.6), q(z0 + 0.9)), (q(x1 + out * 0.5), q(y_top - h - 0.6), q(z0 + 0.9))], np.array([q(1.2), q(1.2)]),
          K('gilt_rope'), n=5)


def lozenge(cx, cy, rx, ry, z0, h, mat, tk=0.45, sides=4, rot=0.0):
    """a cut stone: a lozenge (sides 4) or a long hexagon (sides 6), faceted crown and a table"""
    if sides == 4:
        P = [(cx + rx, cy), (cx, cy + ry), (cx - rx, cy), (cx, cy - ry)]
    else:
        P = [(cx + rx, cy), (cx + rx * 0.55, cy + ry), (cx - rx * 0.55, cy + ry), (cx - rx, cy), (cx - rx * 0.55, cy - ry), (cx + rx * 0.55, cy - ry)]
    BB.cut_gem(Q(P), q(z0), q(z0 + h * 0.45), q(z0 + h), tk, mat)


def tri(a, b, c, mat, centre):
    """one flat triangle (px), turned to face away from `centre`"""
    V = Q([a, b, c])
    n = np.cross(V[1] - V[0], V[2] - V[0])
    if n @ (V.mean(0) - np.asarray(centre, float) / PXM) < 0:
        V = V[[0, 2, 1]]
    ax = V[1] - V[0]
    ax = ax / max(1e-9, np.linalg.norm(ax))
    nn = np.cross(V[1] - V[0], V[2] - V[0])
    ay = np.cross(nn / max(1e-9, np.linalg.norm(nn)), ax)
    B.emit(V, [(0, 1, 2)], [B.planar(V, (0, 1, 2), V[0], ax, ay)], K(mat))


def pyramidion(x0, x1, hy, z0, z1, mat, tip_z=None):
    """a four-sided pointed cap from a rectangle at x0 (half height hy, depth z0..z1) to its apex at x1"""
    zc = (z0 + z1) / 2 if tip_z is None else tip_z
    A = (x1, 0.0, zc)
    c = ((x0 + x1) / 2 - 2, 0.0, (z0 + z1) / 2)
    P = [(x0, hy, z1), (x0, -hy, z1), (x0, -hy, z0), (x0, hy, z0)]
    for i in range(4):
        tri(P[i], P[(i + 1) % 4], A, mat, c)


# =============================================================================== the left rail
def rank_block():
    with obj('hs_rank', extras=dict(role='rank')):
        body = [(0, -36), (30, -36), (28.4, -7), (1.6, -7)]
        pslab(body, 0, 6, 'sand', bev=0.8)
        cornice(0.6, 29.4, 0.0, 5.0)
        # torus rolls down the battered corners
        for x0, x1 in ((1.6, 0.2), (28.4, 29.8)):
            tube2([(q(x0), q(-7.4), q(6.2)), (q(x1), q(-35.6), q(6.2))], np.array([q(1.1), q(1.1)]), K('gilt_rope'), n=5)
        # the sunk lapis panel the rank stands on, a gilt bead round it
        panel = crect(15, -21.5, 10.5, 11.5, 2.5)
        pslab(panel, 5.4, 6.6, 'lapis', bev=0.3)
        rim(panel, 'gilt', w=1.5, h=1.8, z0=6.0)
        # a step at its foot
        pslab([(-0.8, -39), (30.8, -39), (30.8, -36), (-0.8, -36)], 0, 7.2, 'stone', bev=0.6)
        for x in (5, 15, 25):
            lozenge(x, -37.5, 1.6, 1.2, 7.0, 1.4, 'carn' if x == 15 else 'turq')


def bounty_bar():
    with obj('hs_bar', extras=dict(role='bar')):
        out = [(0, -8.5), (102, -8.5), (113, 0), (102, 8.5), (0, 8.5)]
        pslab(out, 0, 5, 'sand', bev=0.6)
        rim(out, 'gilt', w=2.2, h=2.6, z0=5.0)
        face = [(2.6, -6), (100.8, -6), (108.4, 0), (100.8, 6), (2.6, 6)]
        pslab(face, 4.4, 5.4, 'onyx', bev=0.25)
        # the shen tie bar near the tip, lapis inlaid
        pslab([(92.5, -8.0), (96.5, -8.0), (96.5, 8.0), (92.5, 8.0)], 5, 8.4, 'gilt', bev=0.6)
        pslab([(93.6, -6.4), (95.4, -6.4), (95.4, 6.4), (93.6, 6.4)], 8.0, 8.9, 'lapis', bev=0.2)
        lozenge(104.5, 0, 2.6, 2.2, 5.6, 1.8, 'carn')
        # the progress channel under the bar: a dark slot between two gilt lips
        pslab([(3, -14.4), (97, -14.4), (97, -10.6), (3, -10.6)], 1.0, 2.2, 'onyx', bev=0.2)
        for y0, y1 in ((-10.6, -9.2), (-15.8, -14.4)):
            pslab([(2, y0), (98, y0), (98, y1), (2, y1)], 1.5, 4.2, 'gilt', bev=0.4)
        pslab([(97, -15.8), (100, -15.8), (100, -9.2), (97, -9.2)], 1.5, 4.6, 'gilt', bev=0.5)


def fill_strip():
    with obj('hs_fill', extras=dict(role='fill')):
        pslab([(0, -1.6), (94, -1.6), (94, 1.6), (0, 1.6)], 0, 1.2, 'molten', bev=0.2)


def falcon():
    with obj('hs_wing', extras=dict(role='wing')):
        with at((0, 0, 0), sc=(1.0, 1.0, 1.0)):
            BB.falcon_wing(q(74), seed=3)


def slot():
    """a compact stepped cartouche cell of the counters' cluster: cut ends, a square stepped well for the picture, an
    onyx figure strip, a carnelian at its tip (origin: its left end, on its centre line)"""
    with obj('hs_slot', extras=dict(role='slot')):
        plate = [(3, -11), (66, -11), (72, -5), (72, 5), (66, 11), (3, 11), (0, 8), (0, -8)]
        pslab(plate, 0, 5, 'sand', bev=0.7)
        rim(plate, 'gilt', w=1.7, h=2.2, z0=5.0)
        # the picture's well: a raised stepped gilt frame round a dark floor
        well = crect(12.5, 0, 9.4, 9.4, 2.2)
        pslab(well, 4.8, 5.4, 'onyx', bev=0.1)
        rim(well, 'gilt', w=1.9, h=3.2, z0=5.0)
        rim(crect(12.5, 0, 11.2, 11.2, 3.0), 'stone', w=1.8, h=1.4, z0=5.0)
        # a lapis tie between the well and the strip
        pslab([(24.6, -8.6), (26.6, -8.6), (26.6, 8.6), (24.6, 8.6)], 5, 7.6, 'gilt', bev=0.5)
        pslab([(25.1, -7.2), (26.1, -7.2), (26.1, 7.2), (25.1, 7.2)], 7.2, 8.0, 'lapis', bev=0.15)
        # the onyx figure strip, a thin bead round it
        strip = crect(46.5, 0, 18.5, 8.2, 2.0)
        pslab(strip, 4.6, 5.5, 'onyx', bev=0.2)
        rim(strip, 'gilt', w=1.0, h=1.2, z0=5.2)
        lozenge(69.0, 0, 1.5, 2.4, 5.2, 1.4, 'carn')


def ingots():
    with obj('hs_ingot', extras=dict(role='ingot')):
        # a pyramid of three gold deben bars that fills the purse's well: two side by side, a third laid on top,
        # each a battered trapezoid seen from a touch above (a front face in shade under a broad lit top face that
        # narrows back to the wall), a carnelian stamp pressed into the top bar
        bars = ((-3.6, -4.2, 7.0, 0.0, 0.03), (3.7, -4.3, 7.0, 0.4, -0.03), (0.1, 1.2, 7.4, 2.6, 0.02))
        for (cx, cy, w, z, tilt) in bars:
            hw = w / 2
            c, s_ = math.cos(tilt), math.sin(tilt)
            R = np.array([[c, s_], [-s_, c]])
            F = np.array([(-hw, -1.9), (hw, -1.9), (hw - 0.6, 1.1), (-hw + 0.6, 1.1)]) @ R + [cx, cy]
            pslab(F, z, z + 3.6, 'gilt', bev=0.5)
            T = np.array([(-hw + 0.6, 1.1), (hw - 0.6, 1.1), (hw - 1.6, 3.6), (-hw + 1.6, 3.6)]) @ R + [cx, cy]
            pslab(T, z - 0.6, z + 3.2, 'brass', bev=0.35)
            # a sunk stamp along the front face
            pslab(crect(cx, cy - 0.4, 1.9, 0.5, 0.25), z + 3.4, z + 3.8, 'gilt', bev=0.1)
        pslab(crect(0.1, 3.2, 1.3, 0.55, 0.3), 2.6 + 3.1, 2.6 + 3.7, 'carn', bev=0.15)


def cyl_mount():
    with obj('hs_cylmount', extras=dict(role='cylmount')):
        # the revolver cylinder's seat (origin: the cylinder's axis; built for a 19 px cylinder): a hexagonal
        # sandstone seal with a gilt bead, a sunk lapis well, and six stepped obelisk rays out of its corners
        # (gilt, a carnelian pyramidion on each), so the floating magazine sits in an angular Egyptian sun-seal
        def hexa(r, rot=0.0):
            return np.array([(r * math.cos(rot + k * math.pi / 3), r * math.sin(rot + k * math.pi / 3)) for k in range(6)])
        out = hexa(26.5)
        pslab(out, 0, 4.0, 'sand', bev=0.8)
        rim(out, 'gilt', w=2.0, h=2.4, z0=4.0)
        inner = hexa(22.0)
        pslab(inner, 3.7, 4.4, 'lapis', bev=0.15)
        rim(inner, 'gilt', w=1.4, h=1.8, z0=4.0)
        for k in range(6):
            a = k * math.pi / 3
            ca, sa = math.cos(a), math.sin(a)
            Rm = np.array([[ca, sa], [-sa, ca]])
            # two steps, then the pointed pyramidion, running out of the corner
            pslab(np.array([(24.5, -3.4), (28.5, -3.4), (28.5, 3.4), (24.5, 3.4)]) @ Rm, 0.5, 5.2, 'gilt', bev=0.5)
            pslab(np.array([(28.5, -2.4), (31.0, -2.4), (31.0, 2.4), (28.5, 2.4)]) @ Rm, 0.5, 5.8, 'gilt', bev=0.45)
            pslab(np.array([(31.0, -2.6), (34.8, 0.0), (31.0, 2.6)]) @ Rm, 0.5, 6.2, 'gilt', bev=0.5)
            pslab(np.array([(31.5, -1.4), (33.6, 0.0), (31.5, 1.4)]) @ Rm, 6.0, 6.6, 'carn', bev=0.15)


# =============================================================================== the vitals
VIT_W = 256


# the base's sunk hieroglyph band (px, the base's frame): x0, x1, y0, y1; and the signs carved in it (no round signs)
BAND = (15.4, VIT_W - 15.4, 4.4, 12.8)
GLYPHS = ['ankh', 'djed', 'eye', 'was', 'scarab', 'falcon', 'nefer', 'ibis', 'cobra', 'maat', 'reed', 'water', 'star', 'jackal']


def plinth():
    """the vitals' one carved base: a stepped footing with a lapis inlay and cut stones, battered end blocks set with a
    carnelian on lapis, the main course with a sunk band of painted hieroglyphs in a gilt bead, and a set-back cap
    course with a gilt roll that the heart, the reliquary's cradles and the soul's plate all stand on"""
    with obj('hs_plinth', extras=dict(role='plinth')):
        W = VIT_W
        # the footing, its ends stepped down
        pslab([(0, 0), (W, 0), (W, 3.2), (0, 3.2)], 0, 8.0, 'stone', bev=0.6)
        pslab([(-1.4, 0), (1.2, 0), (1.2, 1.8), (-1.4, 1.8)], 0, 6.8, 'stone', bev=0.5)
        pslab([(W - 1.2, 0), (W + 1.4, 0), (W + 1.4, 1.8), (W - 1.2, 1.8)], 0, 6.8, 'stone', bev=0.5)
        pslab([(16, 1.0), (W - 16, 1.0), (W - 16, 2.3), (16, 2.3)], 7.6, 8.3, 'lapis', bev=0.15)
        for x in range(22, W - 18, 24):
            lozenge(x, 1.65, 1.5, 0.95, 8.0, 1.0, 'carn' if (x // 24) % 2 else 'turq')
        # the main course round the sunk band
        x0, x1, y0, y1 = BAND
        pslab([(x0 - 0.6, 3.2), (x1 + 0.6, 3.2), (x1 + 0.6, y0), (x0 - 0.6, y0)], 0, 6.6, 'sand', bev=0.5)
        pslab([(x0 - 0.6, y1), (x1 + 0.6, y1), (x1 + 0.6, 13.8), (x0 - 0.6, 13.8)], 0, 6.6, 'sand', bev=0.5)
        pslab([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], 3.8, 5.2, 'hs_hiero', bev=0.1, uvo=(x0, y0))
        rim([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], 'gilt', w=0.9, h=1.2, z0=5.0)
        # battered end blocks, proud of the course, each a carnelian on a lapis panel in a gilt bead
        for bx0, bx1 in ((1.6, x0 - 0.6), (x1 + 0.6, W - 1.6)):
            pslab([(bx0, 3.2), (bx1, 3.2), (bx1 - 0.9, 14.4), (bx0 + 0.9, 14.4)], 0, 8.2, 'stone', bev=0.7)
            cx = (bx0 + bx1) / 2
            pn = crect(cx, 8.8, 3.6, 3.8, 1.3)
            pslab(pn, 7.8, 8.6, 'lapis', bev=0.2)
            rim(pn, 'gilt', w=0.9, h=1.1, z0=8.2)
            lozenge(cx, 8.8, 1.9, 2.5, 8.4, 1.3, 'carn')
            lozenge(cx, 4.6, 1.2, 0.8, 8.0, 0.8, 'turq')
        # the cap course, set back, a gilt roll along its front edge
        pslab([(4.2, 13.8), (W - 4.2, 13.8), (W - 4.2, 15.8), (4.2, 15.8)], 0, 5.2, 'stone', bev=0.5)
        tube2([(q(4.0), q(14.6), q(5.3)), (q(W - 4.0), q(14.6), q(5.3))], np.array([q(0.95), q(0.95)]), K('gilt_rope'), n=5)


def hp_plate():
    with obj('hs_hp', extras=dict(role='hp')):
        body = [(0, 0), (58, 0), (56.6, 19.5), (1.4, 19.5)]
        pslab(body, 0, 6, 'sand', bev=0.8)
        cornice(1.0, 57.0, 25.0, 5.0, h=5.0)
        face = crect(29, 10, 25, 7.2, 2.4)
        pslab(face, 5.4, 6.6, 'onyx', bev=0.25)
        rim(face, 'gilt', w=1.4, h=1.8, z0=6.0)


def body_loft(axis, widths, depths, zc, mat, n=8, grow=0.0, side=None, caps=(True, True)):
    """a sculpted body lofted along a bent axis in the face plane (px): at each station a faceted ring `widths` across
    the axis and `depths` toward the viewer; `side` shifts each ring across the axis (an asymmetric bulge)"""
    A = np.asarray(axis, float)
    t = np.arange(n) / n * 2 * math.pi + math.pi / n
    rings, tans = [], []
    for i in range(len(A)):
        d = A[min(i + 1, len(A) - 1)] - A[max(i - 1, 0)]
        d = d / max(1e-9, np.linalg.norm(d))
        tans.append(d)
        nr = np.array([-d[1], d[0]])
        c = A[i] + nr * (side[i] if side else 0.0)
        w, dp = widths[i] + grow, depths[i] + grow
        rings.append(np.stack([c[0] + nr[0] * w * np.cos(t), c[1] + nr[1] * w * np.cos(t), zc + dp * np.sin(t)], 1) / PXM)
    V, F, UV, c0, c1 = B.loft(np.array(rings))
    F, UV = U.fix_facing(V, F, UV, (0, 0, 1), n // 4)
    B.emit(V, F, UV, K(mat))
    if caps[0]:
        BB.emit_cap(V, c0, (-tans[0][0], -tans[0][1], 0), K(mat))
    if caps[1]:
        BB.emit_cap(V, c1, (tans[-1][0], tans[-1][1], 0), K(mat))


# THE HEART: a stylized anatomical heart carved in banded carnelian, in px from the glass's mouth (on its axis). It
# stands on its gilt apex on the base left of the reliquary: the big tapered ventricle mass, its apex down and to the
# left, the two atrial lobes rounding its shoulders, and the great vessels rising between them (the gilt aortic arch
# with its three branch stubs, the pulmonary trunk, the vena cava), banded in lapis and carnelian; a gilt coronary
# band crosses it, a gilt fillet runs down between the ventricles, and soul light shows through the chambers' cut
# windows. A banded gilt vessel from its right flank feeds the reliquary's mouth (hs_aorta).
HX = -31.0
HZC = 4.0
# its lobes: the axis (bottom to top, px), the half-widths across it, the depth per width, the depth offset
H_LOBES = [
    # the ventricles: a broad tapered mass, the apex down and to the left
    (list(zip(np.linspace(-36.0, -29.6, 12), np.linspace(-17.6, 10.4, 12))), [0.6, 3.4, 6.4, 9.0, 11.0, 12.4, 13.0, 12.8, 11.8, 9.6, 6.2, 2.2], 0.72, 0.0),
    # the right atrium: the viewer's left shoulder
    (list(zip(np.linspace(-38.6, -40.4, 6), np.linspace(-1.0, 14.2, 6))), [3.4, 6.2, 7.2, 6.8, 5.2, 2.0], 0.66, -1.2),
    # the left atrium and its auricle: the viewer's right shoulder
    (list(zip(np.linspace(-24.6, -21.8, 6), np.linspace(2.0, 15.0, 6))), [3.0, 5.6, 6.6, 6.2, 4.6, 1.8], 0.66, -1.2),
]
# the great vessels: (axis px, half-widths, the depth of their axis); each ends in a lapis band
H_VESSELS = [
    # the aortic arch: up out of the heart's top and over to the left, ending clear of the right atrium
    ([(-30.0, 6.5), (-29.8, 11.5), (-30.2, 16.0), (-31.8, 19.4), (-34.4, 21.4), (-37.4, 21.6), (-39.8, 20.4)],
     [3.3, 3.3, 3.2, 3.1, 3.0, 2.9, 2.8], 0.5),
    # the pulmonary trunk, in front, leaning right
    ([(-26.6, 5.0), (-25.4, 10.5), (-23.6, 14.6), (-20.8, 17.6)], [2.9, 2.9, 2.7, 2.6], 1.6),
    # the superior vena cava out of the right atrium
    ([(-42.6, 9.0), (-43.2, 13.6), (-43.6, 17.0)], [2.1, 2.0, 1.9], -0.6),
    # the arch's three branch stubs
    ([(-31.0, 19.6), (-30.6, 22.6), (-30.4, 24.8)], [1.35, 1.3, 1.25], 0.4),
    ([(-34.0, 22.0), (-33.9, 24.4), (-33.8, 26.4)], [1.25, 1.2, 1.15], 0.4),
    ([(-37.0, 22.2), (-37.3, 24.2), (-37.6, 25.8)], [1.15, 1.1, 1.05], 0.4),
]
# the gilt apex finial, the coronary band (across the shoulders), the fillet between the ventricles
H_APEX = ([(-36.3, -19.0), (-36.0, -17.4), (-35.5, -14.8)], [0.5, 1.9, 2.7])
H_CORONARY = [(-46.4, 2.6), (-42.0, 4.6), (-37.0, 6.0), (-31.4, 6.6), (-26.0, 6.0), (-21.0, 4.2), (-18.2, 2.6)]
H_FILLET = [(-31.4, 5.6), (-32.0, 0.0), (-33.0, -6.0), (-34.0, -11.0), (-35.0, -15.0)]


def _lobe_at(A, x, y):
    """the distance of (x, y) from a lobe's axis and its station there (fractional index)"""
    A = np.asarray(A, float)
    best = (1e9, 0.0)
    for i in range(len(A) - 1):
        a, d = A[i], A[i + 1] - A[i]
        t = float(np.clip(((x - a[0]) * d[0] + (y - a[1]) * d[1]) / max(1e-9, d @ d), 0.0, 1.0))
        dist = math.hypot(x - a[0] - d[0] * t, y - a[1] - d[1] * t)
        if dist < best[0]:
            best = (dist, i + t)
    return best


def h_z(x, y, lift=0.0, grow=0.0):
    """the front of the heart's body at (x, y) px (the lobes' faceted lofts' outer envelope), lifted toward the viewer"""
    z = HZC
    for A, W, dk, zo in H_LOBES:
        d, s = _lobe_at(A, x, y)
        w0 = float(np.interp(s, range(len(W)), W))
        w = w0 + grow
        if d < w:
            z = max(z, HZC + zo + (dk * w0 + grow) * math.sqrt(max(0.0, 1.0 - (d / w) ** 2)))
    return z + lift


def _sub(P, step):
    P = np.asarray(P, float)
    out = []
    for i in range(len(P)):
        a, b = P[i], P[(i + 1) % len(P)]
        m = max(1, int(math.ceil(np.linalg.norm(b - a) / step)))
        out += [a + (b - a) * k / m for k in range(m)]
    return np.array(out)


def _face(V, F):
    V = np.asarray(V, float)
    n = np.cross(V[F[0][1]] - V[F[0][0]], V[F[0][2]] - V[F[0][0]])
    if n[2] < 0:
        F = [tuple(reversed(f)) for f in F]
    UV = [tuple((V[i][0], V[i][1]) for i in f) for f in F]
    return F, UV


def drape(poly, lift, mat, grow=0.0, step=1.0):
    """a flat convex shape laid on the heart's curved front, `lift` px proud of it (px in)"""
    P = _sub(poly, step)
    c = np.asarray(poly, float).mean(0)
    V = [(c[0], c[1], h_z(c[0], c[1], lift, grow))] + [(x, y, h_z(x, y, lift, grow)) for x, y in P]
    m = len(P)
    F, UV = _face(np.asarray(V) / PXM, [(0, i + 1, (i + 1) % m + 1) for i in range(m)])
    B.emit(np.asarray(V) / PXM, F, UV, K(mat))


def drape_strip(line, width, lift, mat, step=0.9):
    """a band `width` px wide laid along a polyline on the heart's front, `lift` px proud of it"""
    L = np.asarray(line, float)
    pts = [L[0]]
    for a, b in zip(L[:-1], L[1:]):
        m = max(1, int(math.ceil(np.linalg.norm(b - a) / step)))
        pts += [a + (b - a) * k / m for k in range(1, m + 1)]
    P = np.asarray(pts)
    V = []
    for i, p in enumerate(P):
        d = P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]
        d = d / max(1e-9, np.linalg.norm(d))
        n = np.array([-d[1], d[0]]) * width * 0.5
        for s in (-1, 1):
            x, y = p + n * s
            V.append((x, y, h_z(x, y, lift)))
    F = [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(len(P) - 1)]
    F, UV = _face(np.asarray(V) / PXM, F)
    B.emit(np.asarray(V) / PXM, F, UV, K(mat))


def leaf(top, bot, hw, bulge, n=9):
    """a chamber's window: a long lens from `top` to `bot`, `hw` px half-wide, its middle bowed `bulge` px sideways"""
    a, b = np.asarray(top, float), np.asarray(bot, float)
    d = (b - a) / np.linalg.norm(b - a)
    nr = np.array([-d[1], d[0]])
    R, Lf = [], []
    for k in range(n + 1):
        t = k / n
        c = a + (b - a) * t + nr * bulge * math.sin(math.pi * t)
        h = hw * (0.18 + 0.82 * math.sin(math.pi * t) ** 0.75)
        R.append(tuple(c + nr * h))
        Lf.append(tuple(c - nr * h))
    return R + Lf[::-1]


def heart_windows():
    """the chambers' windows (top, bottom, half-width, bow): the two ventricles either side of the fillet, the atria"""
    return [((-27.8, 2.8), (-31.0, -11.0), 2.2, 0.8), ((-35.8, 3.0), (-36.6, -9.4), 2.2, -0.9),
            ((-39.4, 11.4), (-40.6, 3.6), 1.6, -0.4), ((-22.0, 12.0), (-23.4, 5.2), 1.5, 0.4)]


def heart_forms(grow, zoff, ink):
    """the heart's forms; `ink`: one dark hull of them all, swollen by `grow` and set back by `zoff` (its contour)"""
    for A, W, dk, zo in H_LOBES:
        body_loft(A, W, [w * dk for w in W], HZC + zo + zoff, 'ink' if ink else 'carn_stone', n=14, grow=grow)
    for A, W, zo in H_VESSELS:
        if ink:
            body_loft(A, [w + grow * 0.9 for w in W], [w * 0.9 + grow * 0.9 for w in W], HZC + zo + zoff * 0.6, 'ink', n=8)
        else:
            body_loft(A, W, [w * 0.9 for w in W], HZC + zo, 'gilt', n=8)
    if ink:
        return
    body_loft(H_APEX[0], H_APEX[1], [w * 0.8 for w in H_APEX[1]], HZC, 'gilt', n=10)
    # each vessel's lapis band at its cut end and the aorta's carnelian ring
    for j, (A, W, zo) in enumerate(H_VESSELS):
        P = np.asarray(A, float)
        rings = [(len(P) - 2, 'lapis')] + ([(3, 'carn')] if j == 0 else [])
        for i, m in rings:
            p, d = P[i], P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]
            d = d / np.linalg.norm(d)
            e = 0.4 if W[i] > 2.0 else 0.3
            body_loft([tuple(p - d * 0.6), tuple(p + d * 0.6)], [W[i] + e] * 2, [W[i] * 0.9 + e] * 2, HZC + zo, m, n=8)
    # the gilt coronary band set with three cut stones, the fillet between the ventricles
    drape_strip(H_CORONARY, 2.6, 0.3, 'gilt_eng')
    for (x, y), m in (((-39.6, 5.4), 'lapis'), ((-31.4, 6.6), 'carn'), ((-23.6, 5.2), 'lapis')):
        lozenge(x, y, 1.3, 1.1, h_z(x, y, 0.45) - 0.2, 1.1, m, tk=0.5)
    drape_strip(H_FILLET, 1.5, 0.25, 'gilt')
    # the chambers' gilt bezels (the windows' soul glass is hs_heartv, lit from the HUD)
    for top, bot, hw, bow in heart_windows():
        t, b = np.asarray(top, float), np.asarray(bot, float)
        u = (t - b) / np.linalg.norm(t - b)
        drape(leaf(tuple(t + u * 0.8), tuple(b - u * 0.8), hw + 0.8, bow), 0.35, 'gilt', step=0.8)


def heart():
    """the heart (health): a stylized anatomical heart in an ink hull; it beats (HudSet3D)"""
    with obj('hs_heart', extras=dict(role='heart')):
        heart_forms(0.0, 0.0, False)
        heart_forms(1.3, -3.0, True)


def heart_veins():
    """the chambers' windows' glass, lit from inside with soul light (HudSet3D lights it with the beat)"""
    with obj('hs_heartv', extras=dict(role='heartv')):
        for top, bot, hw, bow in heart_windows():
            drape(leaf(top, bot, hw, bow), 0.75, 'soulv', step=0.8)


def aorta():
    """the gilt soul vessel out of the heart's right flank into the reliquary's mouth collar: a short banded pipe with a
    flange where it leaves the heart, in its ink hull (no arch over the top: that read as a jug's handle); the
    mouth's gilt collar round the glass"""
    with obj('hs_aorta', extras=dict(role='aorta')):
        ax = [(-19.6, 1.9), (-15.6, 1.8), (-12.6, 1.5), (-9.8, 1.0), (-7.4, 0.6), (-5.8, 0.4)]
        W = [2.5, 2.35, 2.2, 2.2, 2.3, 2.45]
        body_loft(ax, W, [w * 0.9 for w in W], 5.2, 'gilt', n=8)
        body_loft(ax[1:], [w + 1.2 for w in W[1:]], [w * 0.9 + 1.2 for w in W[1:]], 2.0, 'ink', n=8)
        A = np.asarray(ax)
        for i, m, e in ((1, 'gilt', 1.0), (2, 'lapis', 0.5), (3, 'carn', 0.45), (4, 'lapis', 0.5)):
            p, d = A[i], A[i + 1] - A[i - 1]
            d = d / np.linalg.norm(d)
            body_loft([tuple(p - d * 0.6), tuple(p + d * 0.6)], [W[i] + e] * 2, [W[i] * 0.9 + e] * 2, 5.2, m, n=8)
        # the collar round the glass's mouth: gilt, a lapis band, a stepped lip
        pslab([(-5.6, -9.8), (1.0, -9.8), (1.0, 9.8), (-5.6, 9.8)], -3.0, 9.4, 'gilt', bev=0.8)
        pslab([(-4.4, -8.2), (-2.2, -8.2), (-2.2, 8.2), (-4.4, 8.2)], 9.0, 10.0, 'lapis', bev=0.25)
        lozenge(-3.3, -6.6, 1.4, 1.1, 9.4, 1.1, 'carn', tk=0.5)
        pslab([(-8.0, -7.6), (-5.6, -7.6), (-5.6, -2.0), (-8.0, -2.0)], -2.0, 7.2, 'sand', bev=0.6)


def endcap():
    with obj('hs_endcap', extras=dict(role='endcap')):
        pslab([(-0.6, -9.6), (3.6, -9.6), (3.6, 9.6), (-0.6, 9.6)], -3.0, 9.4, 'gilt', bev=0.8)
        pslab([(1.0, -8.0), (2.6, -8.0), (2.6, 8.0), (1.0, 8.0)], 9.0, 10.0, 'lapis', bev=0.25)
        pslab([(3.6, -6.6), (5.6, -6.6), (5.6, 6.6), (3.6, 6.6)], -1.5, 7.8, 'sand', bev=0.5)
        pyramidion(5.6, 14.0, 6.0, -1.0, 7.4, 'gilt', tip_z=3.6)
        # the socket Serket's tail rises out of: a stepped gilt shoe on the collar, a lapis band, a horn ferrule
        pslab([(-1.4, 8.6), (5.2, 8.6), (5.8, 11.2), (-0.6, 11.2)], -1.6, 8.8, 'gilt', bev=0.6)
        pslab([(-0.6, 9.4), (5.0, 9.4), (5.1, 10.4), (-0.5, 10.4)], 8.4, 9.3, 'lapis', bev=0.2)
        pslab([(-0.2, 11.0), (4.8, 11.0), (4.3, 13.2), (0.4, 13.2)], -0.6, 7.8, 'horn', bev=0.45)
        lozenge(2.2, 9.9, 1.0, 0.6, 9.2, 0.7, 'carn', tk=0.5)


# =============================================================================== Serket's tail
TSEG = 15.0


def tail_seg():
    """an armoured chitin plate: a chamfered (cut) side profile, a raised keel, two pyramid spines raked back, a
    gilt band on its leading lip; the joint behind it is dark horn"""
    with obj('hs_tseg', extras=dict(role='tseg')):
        pslab([(-1.0, -3.4), (0.8, -3.4), (0.8, 3.2), (-1.0, 3.2)], 0.6, 3.8, 'horn', bev=0.4)
        pslab([(0.0, -4.2), (1.8, -5.2), (12.6, -5.2), (14.4, -3.8), (14.4, 3.4), (12.4, 5.2), (2.0, 5.2), (0.0, 3.8)], 0.0, 5.0, 'chitin', bev=0.9)
        pslab([(2.2, 5.0), (12.2, 5.0), (11.0, 6.9), (3.6, 6.5)], 1.4, 4.4, 'horn', bev=0.4)
        pslab([(11.6, -5.0), (13.2, -4.8), (13.2, 4.6), (11.6, 4.9)], 4.6, 5.8, 'gilt', bev=0.35)
        for x in (4.2, 9.4):
            BB.cone((q(x), q(6.0), q(3.0)), (q(x - 2.6), q(9.0), q(3.0)), q(1.1), K('horn'), n=4)
        # (the venom window's horn rim; the glass itself is hs_twin, lit by the HUD)
        rim([(12.4, -0.4), (7.0, 2.7), (1.6, -0.4), (7.0, -3.5)], 'horn', w=0.8, h=0.9, z0=5.2)


def tail_window():
    """its venom window: a long cut diamond of green glass in a horn rim (lit from the HUD by stamina)"""
    with obj('hs_twin', extras=dict(role='twin')):
        lozenge(7.0, -0.4, 5.0, 2.7, 5.0, 1.3, 'vglass', tk=0.55, sides=4)


def tail_sting():
    """the telson: a cut, faceted venom bladder and its hooked aculeus raised up and forward"""
    with obj('hs_tsting', extras=dict(role='tsting')):
        pslab([(-1.0, -3.4), (0.8, -3.4), (0.8, 3.2), (-1.0, 3.2)], 0.6, 3.8, 'horn', bev=0.4)
        pslab([(0.0, -4.2), (2.2, -6.6), (9.0, -7.0), (12.6, -4.8), (14.0, -1.0), (12.2, 3.6), (8.0, 5.8), (2.0, 5.4), (0.0, 3.8)], 0.0, 5.6, 'chitin', bev=1.0)
        pslab([(2.4, 5.2), (8.0, 5.6), (7.0, 7.0), (3.4, 6.6)], 1.4, 4.4, 'horn', bev=0.4)
        BB.cone((q(11.8), q(2.2), q(2.8)), (q(16.6), q(11.2), q(2.8)), q(2.4), K('horn'), n=4, bend=(q(2.2), q(-0.6), 0.0))
        BB.cone((q(16.2), q(10.2), q(2.8)), (q(13.4), q(15.6), q(2.8)), q(1.1), K('vglass'), n=4, bend=(q(0.8), q(0.6), 0.0))
        rim([(11.4, -0.6), (6.2, 2.8), (1.0, -0.6), (6.2, -4.0)], 'horn', w=0.8, h=0.9, z0=5.8)


def tail_sting_window():
    with obj('hs_tswin', extras=dict(role='tswin')):
        lozenge(6.2, -0.6, 5.2, 3.4, 5.6, 1.3, 'vglass', tk=0.5, sides=4)


# =============================================================================== the tarot pile's seal
SEAL_Y = -24.0  # the binding's line on the card (px; the card is 99.2 x 160 px about its centre)
SEAM = [(0.8, 15.0), (-1.4, 9.5), (1.6, 4.0), (-1.0, -1.5), (1.8, -6.5), (-1.2, -11.0), (0.6, -15.0)]


def seal_half(side):
    """one half of the seal binding a sealed skill card (side -1 left, 1 right): the lapis linen strap in gilt edges,
    wrapped round the card's edge and studded with turquoise, and its half of the carnelian clay seal in a gilt
    cartouche, stamped with a gilt djed, the halves meeting along a jagged crack (they fly apart when it breaks)"""
    with obj('hs_seal_l' if side < 0 else 'hs_seal_r', extras=dict(role='seal')):
        y = SEAL_Y
        xa, xb = side * 3.0, side * 50.4
        pslab([(xa, y - 3.4), (xb, y - 3.4), (xb, y + 3.4), (xa, y + 3.4)], 4.2, 5.4, 'lapis', bev=0.3)
        for y0, y1 in ((y + 3.2, y + 4.4), (y - 4.4, y - 3.2)):
            pslab([(xa, y0), (xb, y0), (xb, y1), (xa, y1)], 4.2, 5.9, 'gilt', bev=0.35)
        pslab([(side * 48.8, y - 4.5), (side * 51.4, y - 4.5), (side * 51.4, y + 4.5), (side * 48.8, y + 4.5)], -1.8, 5.8, 'gilt', bev=0.4)
        for xo in (21.0, 36.0):
            lozenge(side * xo, y, 1.8, 1.5, 5.3, 1.1, 'turq', tk=0.5)
        # the tie into the seal
        pslab([(side * 11.4, y - 5.2), (side * 15.2, y - 4.2), (side * 15.2, y + 4.2), (side * 11.4, y + 5.2)], 4.4, 6.8, 'gilt', bev=0.5)
        lozenge(side * 13.4, y, 0.9, 1.5, 6.6, 0.8, 'carn', tk=0.5)

        def half(hw, hh, c, k):
            sx = [(x * k, yy * hh / 15.0 + y) for x, yy in SEAM]
            out = [(side * (hw - c), y - hh), (side * hw, y - hh + c), (side * hw, y + hh - c), (side * (hw - c), y + hh)]
            return sx + out
        pslab(half(12.2, 15.2, 4.6, 1.0), 4.6, 6.8, 'gilt', bev=0.6)
        pslab(half(9.8, 12.8, 3.6, 0.8), 6.4, 8.4, 'carn_stone', bev=0.5)

        def dj(x0, x1, y0, y1, z0, z1):
            a, b = (min(x0, 0.0), min(x1, 0.0)) if side < 0 else (max(x0, 0.0), max(x1, 0.0))
            if b - a > 0.05:
                pslab([(a, y + y0), (b, y + y0), (b, y + y1), (a, y + y1)], z0, z1, 'gilt', bev=0.3)
        dj(-1.5, 1.5, -8.2, 5.2, 8.0, 9.4)
        dj(-3.8, 3.8, -10.4, -8.2, 8.0, 9.2)
        for yy in (5.2, 6.9, 8.6):
            dj(-4.4, 4.4, yy, yy + 1.1, 8.1, 9.6)
        dj(-2.6, 2.6, 9.9, 10.7, 8.0, 9.2)


def cradle():
    """one of the reliquary's two gilt supports: a stepped foot, a lapis neck, a flaring lotus cup the glass rests
    in (origin: the cup's top centre)"""
    with obj('hs_cradle', extras=dict(role='cradle')):
        pslab([(-8.0, -8.0), (8.0, -8.0), (8.0, -6.6), (-8.0, -6.6)], 0.0, 6.4, 'gilt', bev=0.5)
        pslab([(-6.4, -6.6), (6.4, -6.6), (5.2, -5.2), (-5.2, -5.2)], 0.6, 5.8, 'sand', bev=0.4)
        pslab([(-2.6, -5.2), (2.6, -5.2), (2.0, -2.6), (-2.0, -2.6)], 1.2, 5.0, 'lapis', bev=0.3)
        pslab([(-2.0, -2.6), (2.0, -2.6), (6.8, 0.4), (-6.8, 0.4)], 0.6, 5.6, 'gilt', bev=0.45)
        for sx in (-1, 1):
            tri((sx * 2.0, -2.6, 5.7), (sx * 6.8, 0.4, 5.7), (sx * 3.4, 0.4, 6.6), 'turq', (0, -1, 3))
        lozenge(0.0, -3.9, 1.3, 1.0, 5.0, 1.0, 'carn', tk=0.5)


def venom_drop():
    """a bead of Serket's venom, cut like glass (origin: its top, where it hangs from the stinger)"""
    with obj('hs_drop', extras=dict(role='drop')):
        pslab([(0.0, 0.0), (1.1, -1.4), (0.8, -2.9), (0.0, -3.5), (-0.8, -2.9), (-1.1, -1.4)], 0.0, 1.8, 'vglass', bev=0.35)


def arrow():
    """the shop's pointer: a winged arrow cartouche (an obelisk-tipped lapis cartouche in gilt, a carnelian eye, a
    falcon's stepped wings swept back), pointing +x (origin: its centre)"""
    with obj('hs_arrow', extras=dict(role='arrow')):
        pslab([(-8.0, -4.2), (6.0, -4.2), (12.5, 0.0), (6.0, 4.2), (-8.0, 4.2)], 0.0, 3.2, 'gilt', bev=0.6)
        pslab([(-6.6, -2.8), (5.4, -2.8), (10.0, 0.0), (5.4, 2.8), (-6.6, 2.8)], 2.8, 3.8, 'lapis', bev=0.25)
        lozenge(5.0, 0.0, 2.2, 1.5, 3.8, 1.4, 'carn', tk=0.55)
        pslab([(-5.8, -0.5), (2.2, -0.5), (2.2, 0.5), (-5.8, 0.5)], 3.6, 4.4, 'gilt', bev=0.2)
        for sy in (-1, 1):
            for i, (L, y, m) in enumerate(((12.0, 3.0, 'gilt'), (10.0, 5.4, 'lapis'), (8.0, 7.8, 'turq'))):
                P = [(-3.5, sy * (y - 2.6)), (-3.5 - L * 0.25, sy * (y - 2.6)), (-3.5 - L, sy * (y + 1.2)), (-3.5 + 0.4, sy * (y + 0.2))]
                pslab(P, 0.4 + i * 0.5, 2.6 + i * 0.5, m, bev=0.35)


def stepped_tag():
    """the distance's stepped onyx tag in a gilt frame, hung from a little bar (origin: its centre)"""
    with obj('hs_tag', extras=dict(role='tag')):
        pslab([(-24.0, -8.0), (24.0, -8.0), (24.0, 5.6), (21.6, 8.0), (-21.6, 8.0), (-24.0, 5.6)], 0.0, 3.0, 'gilt', bev=0.6)
        pslab([(-22.0, -6.4), (22.0, -6.4), (22.0, 5.0), (20.0, 6.4), (-20.0, 6.4), (-22.0, 5.0)], 2.6, 3.6, 'onyx', bev=0.2)
        pslab([(-26.0, -9.4), (26.0, -9.4), (24.0, -8.0), (-24.0, -8.0)], 0.4, 3.4, 'sand', bev=0.3)
        pslab([(-3.0, 8.0), (3.0, 8.0), (2.2, 10.4), (-2.2, 10.4)], 0.6, 2.6, 'gilt', bev=0.3)


# =============================================================================== the top-right pylon
PY_W, PY_H = 132, 48
PY_STRIP = (-126.0, -48.0, -27.5, 10.5)  # the countdown cartouche: x0, x1, centre y, half height


def pylon():
    """the dawn piece: a compact stepped lintel under a cavetto cornice, the big lapis countdown cartouche and the
    stepped niche the soul hourglass stands in (origin: its top right)"""
    with obj('hs_pylon', extras=dict(role='pylon')):
        W = PY_W
        pslab([(-W, -PY_H), (-44, -PY_H), (-44, -6.5), (-W + 3.2, -6.5)], 0, 6, 'sand', bev=0.8)
        pslab([(-44, -PY_H), (-39, -PY_H), (-39, -6.5), (-44, -6.5)], 0, 7.4, 'stone', bev=0.7)
        pslab([(-9, -PY_H), (0, -PY_H), (0, -6.5), (-9, -6.5)], 0, 7.4, 'stone', bev=0.7)
        pslab([(-39, -13.5), (-9, -13.5), (-9, -6.5), (-39, -6.5)], 0, 6.8, 'stone', bev=0.6)
        pslab([(-39, -PY_H), (-9, -PY_H), (-9, -13.5), (-39, -13.5)], 0, 1.2, 'onyx', bev=0.1)
        rim([(-39, -PY_H + 0.5), (-9, -PY_H + 0.5), (-9, -13.5), (-39, -13.5)], 'gilt', w=1.6, h=2.2, z0=5.6, closed=True)
        lozenge(-24, -10.0, 3.0, 2.2, 6.6, 1.6, 'carn')
        for x in (-33, -15):
            lozenge(x, -10.0, 1.6, 1.3, 6.6, 1.2, 'lapis')
        cornice(-W + 1.0, 0.0, 0.0, 5.6)
        tube2([(q(-W + 3.2), q(-7.0), q(6.2)), (q(-W + 0.4), q(-PY_H + 0.4), q(6.2))], np.array([q(1.1), q(1.1)]), K('gilt_rope'), n=5)
        # the countdown: one big lapis cartouche with cut ends in a gilt bead, a carnelian at each end
        x0, x1, cy, hh = PY_STRIP
        cart = [(x0, cy), (x0 + 6, cy + hh), (x1 - 6, cy + hh), (x1, cy), (x1 - 6, cy - hh), (x0 + 6, cy - hh)]
        pslab(cart, 5.2, 6.8, 'lapis', bev=0.3)
        rim(cart, 'gilt', w=1.8, h=2.2, z0=6.2)
        for x in (x0 + 3.4, x1 - 3.4):
            lozenge(x, cy, 1.5, 2.6, 6.8, 1.4, 'carn')
        # the foot course
        pslab([(-W - 1.5, -PY_H - 3.2), (0, -PY_H - 3.2), (0, -PY_H), (-W - 1.5, -PY_H)], 0, 7.6, 'stone', bev=0.6)


def well():
    with obj('hs_well', extras=dict(role='well')):
        # the hook it hangs from, then the stepped square well
        pslab([(12.5, -4.2), (17.5, -4.2), (17.5, 0.8), (12.5, 0.8)], 0, 4.2, 'gilt', bev=0.5)
        pslab([(14, -0.4), (16, -0.4), (16, 2.6), (14, 2.6)], 0, 3.0, 'gilt', bev=0.3)
        fr = crect(15, -19, 15, 15, 4.0)
        pslab(fr, 0, 5, 'sand', bev=0.7)
        rim(fr, 'gilt', w=1.8, h=2.2, z0=5.0)
        inner = crect(15, -19, 11.2, 11.2, 2.4)
        pslab(inner, 4.7, 5.3, 'onyx', bev=0.1)
        rim(inner, 'gilt', w=1.4, h=2.4, z0=5.0)


# =============================================================================== build
def bounds_of(d):
    vs = [np.concatenate(b.V) for b in d['bufs'].values() if b.V]
    V = np.concatenate(vs) * PXM
    return [round(float(v), 2) for v in (V[:, 0].min(), V[:, 1].min(), V[:, 0].max(), V[:, 1].max())]


def build():
    rank_block()
    bounty_bar()
    fill_strip()
    falcon()
    slot()
    ingots()
    cyl_mount()
    plinth()
    hp_plate()
    heart()
    heart_veins()
    aorta()
    endcap()
    tail_seg()
    tail_window()
    tail_sting()
    tail_sting_window()
    seal_half(-1)
    seal_half(1)
    pylon()
    well()
    cradle()
    venom_drop()
    arrow()
    stepped_tag()
    meta = dict(PXM=PXM, TSEG=TSEG, VIT_W=VIT_W, SEAL_Y=SEAL_Y, PY_W=PY_W, PY_H=PY_H, bounds={d['name']: bounds_of(d) for d in B.OBJS})
    B.empty('hs_meta', kit=json.dumps(meta))
    return meta


def preview(path):
    """a quick software render of every piece (front view, the atlas's colours, a soft key light), in HUD px x3"""
    from PIL import Image, ImageDraw
    cell_w, cell_h, sc = 520, 200, 3.0 * PXM
    cols = 3
    n = len(B.OBJS)
    img = Image.new('RGB', (cols * cell_w, ((n + cols - 1) // cols) * cell_h), (40, 34, 30))
    dr = ImageDraw.Draw(img)
    atl = U.ATL
    L = np.array([-0.4, 0.6, 0.7])
    L /= np.linalg.norm(L)
    for k, d in enumerate(B.OBJS):
        b = bounds_of(d)
        ox = (k % cols) * cell_w + cell_w // 2 - (b[0] + b[2]) / 2 * 3
        oy = (k // cols) * cell_h + cell_h // 2 + (b[1] + b[3]) / 2 * 3
        tris = []
        for bf in d['bufs'].values():
            if not bf.V:
                continue
            V = np.concatenate(bf.V)
            for f, uv in zip(bf.F, bf.U):
                p = V[f]
                nn = np.cross(p[1] - p[0], p[2] - p[0])
                if np.linalg.norm(nn) < 1e-14:
                    continue
                nn = nn / np.linalg.norm(nn)
                if nn[2] < -0.05:
                    continue
                u = np.mean(uv, 0)
                tx = int(np.clip(u[0] * U.AW, 0, U.AW - 1))
                ty = int(np.clip((1 - u[1]) * U.AH, 0, U.AH - 1))
                c = atl[ty, tx].astype(float)
                sh = 0.5 + 0.7 * max(0.0, float(nn @ L))
                tris.append((float(p[:, 2].mean()), [(ox + q_[0] * sc, oy - q_[1] * sc) for q_ in p], tuple(int(min(255, v * sh)) for v in c)))
        tris.sort(key=lambda t: t[0])
        for _, pts, c in tris:
            dr.polygon(pts, fill=c)
        dr.text(((k % cols) * cell_w + 4, (k // cols) * cell_h + 4), d['name'], fill=(255, 240, 200))
    img.save(path)


def main():
    t0 = time.time()
    paint_all()
    tmp = tempfile.mkdtemp(prefix='hudset_tex_')
    try:
        tex = U.write_textures(tmp)
        build()
        tot = sum(U.tri_count(d['bufs']) for d in B.OBJS)
        print('pieces:', len(B.OBJS), 'tris (before welding):', tot, 'atlas rows', U._SH['y'] + U._SH['rowh'])
        if '--preview' in sys.argv:
            preview(sys.argv[sys.argv.index('--preview') + 1])
            return
        tris, byname, MATS = U.assemble(tex, OUT)
        print('heaviest:', sorted(tris.items(), key=lambda kv: -kv[1])[:6])
        print('wrote', OUT, '%.2f MB' % (os.path.getsize(OUT) / 1e6), '%.1fs' % (time.time() - t0))
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == '__main__':
    main()
