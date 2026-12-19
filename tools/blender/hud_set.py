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
  hs_ingot      three gold deben ingots, stamped (the purse's icon in the first slot's well; origin: its centre)
  hs_plinth     the vitals' stepped sandstone plinth (origin: its bottom left)
  hs_hp         the stepped onyx plate for the soul's figure (origin: its bottom left)
  hs_stopper    the soul reliquary's canopic lid: a falcon head (Qebehsenuef), a lapis wig, a gilt collar
                (origin: the glass's mouth, on its axis; built toward -x)
  hs_endcap     the reliquary's far end: a gilt collar and a pyramidion (origin: the glass's end; toward +x)
  hs_tseg       one segment of Serket's tail: bone-chitin plates, a keel and two spines (origin: its rear joint)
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
        ('vglass', lambda: pt_vglass(32, 62)), ('cornice', lambda: pt_cornice(32, 63)), ('sand', lambda: BB.pt_stone2(32, 64, U.SAND)),
    )
    for nm, fn in tiles:
        rgb, cls = fn()
        put(nm, rgb, cls, 'tile')
    rgb, cls, gl = BB.pt_molten(32, 60)
    put('molten', rgb, cls, 'tile', glow=gl)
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


def capital():
    with obj('hs_capital', extras=dict(role='capital')):
        # the abacus block, then the umbel flaring up from the bound neck
        pslab([(-10, 0), (10, 0), (10, 2.4), (-10, 2.4)], 0, 6.4, 'sand', bev=0.5)
        bell = [(-6.2, -11), (6.2, -11), (7.4, -8), (9.2, -4), (11, -0.2), (-11, -0.2), (-9.2, -4), (-7.4, -8)]
        pslab(bell, 0, 5.4, 'pale', bev=0.7)
        # the umbel's ribs fanning out, gilt
        for k in range(-3, 4):
            x0, x1 = k * 1.65, k * 3.0
            tube2([(q(x0), q(-10.6), q(5.0)), (q(x1), q(-0.8), q(5.6))], np.array([q(0.55), q(0.75)]), K('gilt'), n=3)
        # the binding at its neck
        for i, (y0, mat) in enumerate(((-13.6, 'gilt'), (-12.4, 'lapis'), (-11.2, 'gilt'))):
            pslab([(-6.6, y0), (6.6, y0), (6.6, y0 + 1.2), (-6.6, y0 + 1.2)], 0, 6.2 + (i % 2) * 0.3, mat, bev=0.3)


def column_seg():
    with obj('hs_colseg', extras=dict(role='column')):
        pslab([(-6, -SEG), (6, -SEG), (6, 0), (-6, 0)], 0, 2.0, 'stone', bev=0.2)
        # four papyrus stems, triangular in section, bundled
        for i, x in enumerate((-4.5, -1.5, 1.5, 4.5)):
            tube2([(q(x), q(-SEG), q(2.6)), (q(x + 0.15 * (i - 1.5) * 0.2), q(-SEG * 0.5), q(3.0)), (q(x), q(0), q(2.6))],
                  np.array([q(1.75), q(1.9), q(1.75)]), K('stone'), n=3, twist=0.3 * (i - 1.5))
        # the binding at the top of every segment: gilt, lapis, gilt
        for i, (y0, mat) in enumerate(((-3.6, 'gilt'), (-2.4, 'lapis'), (-1.2, 'gilt'))):
            pslab([(-7, y0), (7, y0), (7, y0 + 1.2), (-7, y0 + 1.2)], 0, 5.4 + (i % 2) * 0.4, mat, bev=0.3)


def column_foot():
    with obj('hs_foot', extras=dict(role='foot')):
        for i, (y0, mat) in enumerate(((-3.6, 'gilt'), (-2.4, 'carn'), (-1.2, 'gilt'))):
            pslab([(-7, y0), (7, y0), (7, y0 + 1.2), (-7, y0 + 1.2)], 0, 5.4 + (i % 2) * 0.4, mat, bev=0.3)
        pslab([(-9.5, -8), (9.5, -8), (9.5, -3.6), (-9.5, -3.6)], 0, 6.0, 'sand', bev=0.6)
        pslab([(-12, -12.5), (12, -12.5), (12, -8), (-12, -8)], 0, 7.0, 'stone', bev=0.6)
        lozenge(0, -5.8, 2.0, 1.5, 6.0, 1.5, 'lapis')


def slot():
    with obj('hs_slot', extras=dict(role='slot')):
        # the corbel off the column: two stepped courses, a gilt band
        pslab([(0, -7), (6, -7), (6, 7), (0, 7)], 0, 4.6, 'sand', bev=0.5)
        pslab([(0, -4.5), (4, -4.5), (4, 4.5), (0, 4.5)], 4.6, 6.2, 'stone', bev=0.4)
        pslab([(0, -1), (6, -1), (6, 1), (0, 1)], 4.6, 5.6, 'gilt', bev=0.2)
        # the cartouche plate: a square stepped end, a cut end beyond the tie bar
        plate = [(5, -12.5), (77, -12.5), (83, -6.5), (83, 6.5), (77, 12.5), (5, 12.5)]
        pslab(plate, 0, 5, 'sand', bev=0.7)
        rim(plate, 'gilt', w=1.8, h=2.2, z0=5.0)
        # the icon well: a raised stepped gilt frame round a dark floor
        well = crect(19.5, 0, 10, 10, 2.2)
        pslab(well, 4.8, 5.4, 'onyx', bev=0.1)
        rim(well, 'gilt', w=2.0, h=3.2, z0=5.0)
        rim(crect(19.5, 0, 12.2, 12.2, 3.0), 'stone', w=2.0, h=1.4, z0=5.0)
        # the onyx figure strip, a thin bead round it
        strip = crect(52, 0, 18, 8.5, 2.0)
        pslab(strip, 4.6, 5.5, 'onyx', bev=0.2)
        rim(strip, 'gilt', w=1.0, h=1.2, z0=5.2)
        # the tie bar and its lapis inlay
        pslab([(73, -11), (76.6, -11), (76.6, 11), (73, 11)], 5, 8.2, 'gilt', bev=0.6)
        pslab([(74.0, -9.2), (75.6, -9.2), (75.6, 9.2), (74.0, 9.2)], 7.8, 8.7, 'lapis', bev=0.2)
        lozenge(80.2, 0, 1.6, 2.4, 5.2, 1.4, 'carn')


def ingots():
    with obj('hs_ingot', extras=dict(role='ingot')):
        # three gold deben bars, battered trapezoids, a stamp pressed in each
        for (cx, cy, w, z, tilt) in ((-3.6, -4.2, 6.6, 0.0, 0.04), (3.8, -4.4, 6.4, 0.3, -0.05), (0.2, 1.4, 6.2, 2.2, 0.06)):
            hw = w / 2
            P = np.array([(-hw, -2.6), (hw, -2.6), (hw - 1.3, 2.6), (-hw + 1.3, 2.6)])
            c, s_ = math.cos(tilt), math.sin(tilt)
            P = P @ np.array([[c, s_], [-s_, c]]) + [cx, cy]
            pslab(P, z, z + 4.2, 'gilt', bev=1.0)
            pslab(crect(cx, cy, 1.6, 0.9, 0.4), z + 3.9, z + 4.5, 'brass', bev=0.2)


# =============================================================================== the vitals
VIT_W = 232


def plinth():
    with obj('hs_plinth', extras=dict(role='plinth')):
        pslab([(0, 0), (VIT_W, 0), (VIT_W, 6.4), (0, 6.4)], 0, 7.0, 'stone', bev=0.7)
        pslab([(2, 2.4), (VIT_W - 2, 2.4), (VIT_W - 2, 4.2), (2, 4.2)], 6.6, 7.4, 'lapis', bev=0.2)
        for x in range(10, VIT_W - 4, 26):
            lozenge(x, 3.3, 1.5, 1.2, 7.0, 1.2, 'carn' if (x // 26) % 2 else 'turq')
        # the upper course, set back: the tail lies along its face
        pslab([(3, 6.4), (VIT_W - 3, 6.4), (VIT_W - 3, 15.4), (3, 15.4)], 0, 3.6, 'sand', bev=0.5)
        pslab([(4, 7.8), (VIT_W - 4, 7.8), (VIT_W - 4, 13.8), (4, 13.8)], 2.6, 3.0, 'onyx', bev=0.1)
        tube2([(q(1.5), q(15.8), q(3.4)), (q(VIT_W - 1.5), q(15.8), q(3.4))], np.array([q(1.2), q(1.2)]), K('gilt_rope'), n=5)


def hp_plate():
    with obj('hs_hp', extras=dict(role='hp')):
        body = [(0, 0), (58, 0), (56.6, 19.5), (1.4, 19.5)]
        pslab(body, 0, 6, 'sand', bev=0.8)
        cornice(1.0, 57.0, 25.0, 5.0, h=5.0)
        face = crect(29, 10, 25, 7.2, 2.4)
        pslab(face, 5.4, 6.6, 'onyx', bev=0.25)
        rim(face, 'gilt', w=1.4, h=1.8, z0=6.0)


def stopper():
    """the canopic lid: Qebehsenuef, the falcon son of Horus, facing away from the glass"""
    with obj('hs_stopper', extras=dict(role='stopper')):
        # the collar round the glass's mouth: gilt, a lapis band, a stepped lip
        pslab([(-4.2, -9.6), (0.6, -9.6), (0.6, 9.6), (-4.2, 9.6)], -3.0, 9.4, 'gilt', bev=0.8)
        pslab([(-3.3, -8.0), (-1.6, -8.0), (-1.6, 8.0), (-3.3, 8.0)], 9.0, 10.0, 'lapis', bev=0.25)
        pslab([(-7.2, -7.4), (-4.2, -7.4), (-4.2, 7.4), (-7.2, 7.4)], -2.0, 7.6, 'sand', bev=0.6)
        # the wig: lapis and gilt stripes falling behind the head
        for i in range(6):
            y0 = -10.5 + i * 2.6
            pslab([(-17.5, y0), (-6.8, y0 + 0.4), (-6.8, y0 + 2.2), (-17.5, y0 + 1.8)], -1.0, 3.6 + (i % 2) * 0.4, 'lapis' if i % 2 else 'gilt', bev=0.35)
        # the head: a gilt loft from the crown to the brow
        # (a cut, faceted silhouette: straight planes from the crown to the brow, never a ball)
        xs = [-21.5, -18.6, -11.5, -6.8]
        bot = [-0.6, -5.8, -6.8, -5.0]
        top = [3.0, 8.8, 9.4, 6.0]
        dep = [2.4, 5.4, 5.8, 4.0]
        BB.ell_loft(Q(xs)[:].tolist(), Q(bot).tolist(), Q(top).tolist(), Q(dep).tolist(), K('gilt'), n=6, zc=q(3.0))
        # the hooked beak
        BB.cone((q(-20.0), q(1.6), q(4.0)), (q(-26.6), q(-2.8), q(3.6)), q(2.5), K('horn'), n=5, bend=(q(-0.6), q(1.4), 0.0))
        pslab([(-22.2, 0.4), (-19.4, 0.4), (-19.4, 2.8), (-22.2, 2.8)], 4.8, 6.4, 'onyx', bev=0.3)
        # the eye: a cut onyx in a gilt lid, the falcon's mark falling from it
        lozenge(-15.6, 3.8, 2.2, 1.5, 8.4, 1.6, 'gilt', tk=0.6)
        lozenge(-15.6, 3.8, 1.5, 1.0, 9.4, 1.4, 'onyx', tk=0.5)
        pslab([(-16.4, -3.8), (-14.6, -3.8), (-14.2, 2.4), (-15.8, 2.4)], 8.0, 9.0, 'lapis', bev=0.25)
        pslab([(-13.0, 3.4), (-9.4, 3.0), (-9.4, 4.2), (-13.0, 4.6)], 8.2, 9.0, 'lapis', bev=0.2)


def endcap():
    with obj('hs_endcap', extras=dict(role='endcap')):
        pslab([(-0.6, -9.6), (3.6, -9.6), (3.6, 9.6), (-0.6, 9.6)], -3.0, 9.4, 'gilt', bev=0.8)
        pslab([(1.0, -8.0), (2.6, -8.0), (2.6, 8.0), (1.0, 8.0)], 9.0, 10.0, 'lapis', bev=0.25)
        pslab([(3.6, -6.6), (5.6, -6.6), (5.6, 6.6), (3.6, 6.6)], -1.5, 7.8, 'sand', bev=0.5)
        pyramidion(5.6, 14.0, 6.0, -1.0, 7.4, 'gilt', tip_z=3.6)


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
        rim([(12.2, -0.4), (7.0, 1.9), (2.2, -0.4), (7.0, -2.7)], 'horn', w=0.8, h=0.9, z0=5.2)


def tail_window():
    """its venom window: a long cut diamond of green glass in a horn rim (lit from the HUD by stamina)"""
    with obj('hs_twin', extras=dict(role='twin')):
        lozenge(7.0, -0.4, 4.8, 1.9, 5.0, 1.2, 'vglass', tk=0.55, sides=4)


def tail_sting():
    """the telson: a cut, faceted venom bladder and its hooked aculeus raised up and forward"""
    with obj('hs_tsting', extras=dict(role='tsting')):
        pslab([(-1.0, -3.4), (0.8, -3.4), (0.8, 3.2), (-1.0, 3.2)], 0.6, 3.8, 'horn', bev=0.4)
        pslab([(0.0, -4.2), (2.2, -6.6), (9.0, -7.0), (12.6, -4.8), (14.0, -1.0), (12.2, 3.6), (8.0, 5.8), (2.0, 5.4), (0.0, 3.8)], 0.0, 5.6, 'chitin', bev=1.0)
        pslab([(2.4, 5.2), (8.0, 5.6), (7.0, 7.0), (3.4, 6.6)], 1.4, 4.4, 'horn', bev=0.4)
        BB.cone((q(11.8), q(2.2), q(2.8)), (q(16.6), q(11.2), q(2.8)), q(2.4), K('horn'), n=4, bend=(q(2.2), q(-0.6), 0.0))
        BB.cone((q(16.2), q(10.2), q(2.8)), (q(13.4), q(15.6), q(2.8)), q(1.1), K('vglass'), n=4, bend=(q(0.8), q(0.6), 0.0))
        rim([(11.2, -0.6), (6.2, 2.0), (1.2, -0.6), (6.2, -3.2)], 'horn', w=0.8, h=0.9, z0=5.8)


def tail_sting_window():
    with obj('hs_tswin', extras=dict(role='tswin')):
        lozenge(6.2, -0.6, 5.0, 2.6, 5.6, 1.2, 'vglass', tk=0.5, sides=4)


# =============================================================================== the top-right pylon
PY_W, PY_H = 160, 52


def pylon():
    with obj('hs_pylon', extras=dict(role='pylon')):
        W = PY_W
        # the main face (battered on its free left side) and the niche's jambs and lintel round a dark recess
        pslab([(-W, -PY_H), (-46, -PY_H), (-46, -6.5), (-W + 3.2, -6.5)], 0, 6, 'sand', bev=0.8)
        pslab([(-46, -PY_H), (-41, -PY_H), (-41, -6.5), (-46, -6.5)], 0, 7.4, 'stone', bev=0.7)
        pslab([(-9, -PY_H), (0, -PY_H), (0, -6.5), (-9, -6.5)], 0, 7.4, 'stone', bev=0.7)
        pslab([(-41, -13.5), (-9, -13.5), (-9, -6.5), (-41, -6.5)], 0, 6.8, 'stone', bev=0.6)
        pslab([(-41, -PY_H), (-9, -PY_H), (-9, -13.5), (-41, -13.5)], 0, 1.2, 'onyx', bev=0.1)
        # the niche's stepped gilt reveal
        rim([(-41, -PY_H + 0.5), (-9, -PY_H + 0.5), (-9, -13.5), (-41, -13.5)], 'gilt', w=1.6, h=2.2, z0=5.6, closed=True)
        lozenge(-25, -10.0, 3.0, 2.2, 6.6, 1.6, 'carn')
        for x in (-34, -16):
            lozenge(x, -10.0, 1.6, 1.3, 6.6, 1.2, 'lapis')
        cornice(-W + 1.0, 0.0, 0.0, 5.6)
        tube2([(q(-W + 3.2), q(-7.0), q(6.2)), (q(-W + 0.4), q(-PY_H + 0.4), q(6.2))], np.array([q(1.1), q(1.1)]), K('gilt_rope'), n=5)
        # the DAY cartouche: pale stone with cut ends, a gilt bead, the shen bar at its right
        cart = [(-W + 7, -21.5), (-W + 12, -9.2), (-57, -9.2), (-52, -21.5), (-57, -33.6), (-W + 12, -33.6)]
        pslab(cart, 5.4, 6.8, 'pale', bev=0.3)
        rim(cart, 'gilt', w=1.6, h=2.0, z0=6.2)
        pslab([(-63.6, -32), (-60.6, -32), (-60.6, -10.8), (-63.6, -10.8)], 6.4, 8.6, 'gilt', bev=0.5)
        # the countdown's lapis strip
        strip = crect((-W + 7 - 52) / 2, -42.6, (-52 - (-W + 7)) / 2, 6.2, 2.2)
        pslab(strip, 5.4, 6.6, 'lapis', bev=0.25)
        rim(strip, 'gilt', w=1.3, h=1.6, z0=6.0)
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
    capital()
    column_seg()
    column_foot()
    slot()
    ingots()
    plinth()
    hp_plate()
    stopper()
    endcap()
    tail_seg()
    tail_window()
    tail_sting()
    tail_sting_window()
    pylon()
    well()
    meta = dict(PXM=PXM, SEG=SEG, TSEG=TSEG, VIT_W=VIT_W, PY_W=PY_W, PY_H=PY_H, bounds={d['name']: bounds_of(d) for d in B.OBJS})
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
