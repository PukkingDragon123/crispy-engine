#!/usr/bin/env python3.13
"""THE MAIN MENU SET (dustUP): the revolver menu and the ruined temple stair it plays over, carved headless in
Blender and exported as one glTF of named pieces (src/game/scenes/menu/MenuSet.ts reads them by name).

  python3.13 tools/blender/menu_set.py            -> public/models/ui/menu_set.glb

Reuses the UI kit's painters, atlas and geometry kit (tools/blender/ui_kit.py, itself on bazaar_set.py) with its own
atlas for the gun pieces (crisp, limited-palette pixel art at 256 texels a metre) and big tiling stone, sand and relief
textures for the set (64 texels a metre: big blocks, detail in the pixel art).

The revolver (metres; the menu scales it to the screen):
  ms_case          a long rimmed brass cartridge case along +x (head at x = 0, mouth at CL): rim, extractor step,
                   primer and headstamp rings, chased border lines either side of the label band, a crimp ring
  ms_bul_<kind>    its bullet (base at the case mouth, nose along +x): lead (lube grooves), copper (soft point),
                   lapis (gilt-banded lapis enamel), nickel
  ms_cyl           the cylinder (axis +z, front face toward +z): fluted blued steel, gilt scroll bands, a front face
                   with six countersunk chambers, a lead nose in each, a knurled centre pin
  ms_frame         the frame round it: the recoil shield behind, the hammer's tang, the top strap with a scroll finial
  ms_hammer        the hammer (cocked; origin on its pivot, the nose toward +z): checkered spur, pivot boss
  ms_chain         a chain binding a case either side of its word (the locked rounds), ms_lock / ms_shackle a padlock hung from it
  ms_slash         a crimson ink brush slash (a thick, tapered stroke with bristle splits and spatters) along +x
The set (world metres, x right, y up, z toward the camera):
  ms_stair         the temple stair: five worn steps of dressed blocks, the landing, sloped side walls with a torus
  ms_pylon         a ruined pylon tower: battered walls, corner torus, cavetto cornice broken off to the left, a carved
                   and painted relief panel (Anubis and Thoth facing a cartouche under a winged sun)
  ms_column        a broken papyrus-bundle column on its base; ms_drum a fallen drum; ms_blocks tumbled blocks
  ms_sand          sand drifted over the ground and the lower steps; ms_far the dunes out to the horizon
  ms_pyramid, ms_obelisk   far silhouettes in the haze
  ms_fallen        a papyrus column fallen down the stair (its shaft on the step nosings), its top drum in the sand
  ms_standard      a war standard planted on the landing: a gilt-banded staff, a crossbar for the banner (cloth at
                   runtime), a lotus-bud finial, a cairn of broken stone round its foot
  ms_wipe          a dry-brush ink stroke (alpha-cut texture, grey: tinted at runtime) for the menu's way out
  ms_meta          an empty whose extras hold the dimensions (JSON)
"""
import sys, os, math, time, json, tempfile, shutil

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import ui_kit as U  # noqa: E402
import bazaar_set as B  # noqa: E402
from bazaar_set import hsh, vn, fbm, ramp, obj, at, emit, loft, sheet, cbox, boxuv, circle  # noqa: E402
from ui_kit import K, put, pal, grid, slab, zlathe, tube2, stud, signed_area  # noqa: E402

OUT = os.path.join(U.ROOT, 'public', 'models', 'ui', 'menu_set.glb')

# the gun pieces' own atlas (the UVs are laid out against these)
U.AW, U.AH = 1024, 512
U.ATL = np.zeros((U.AH, U.AW, 3), np.uint8)
U.ATL[:] = (96, 64, 40)
U.AMR = np.zeros((U.AH, U.AW, 3), np.uint8)
U.AMR[..., 1] = 205
U.AGL = np.zeros((U.AH, U.AW, 3), np.uint8)
D = U.D
BRASSC, GILTC, IRONC, DARK, ENAMEL, STONEC = U.BRASSC, U.GILTC, U.IRONC, U.DARK, U.ENAMEL, U.STONE

CASEB = ramp(0x2a1806, 0x5e3c10, 0x94661c, 0xc08c2a, 0xdcaa3e, 0xf0c862, 0xfff0b4)
LEAD = ramp(0x1c1e24, 0x343840, 0x4c5260, 0x666e7c, 0x8a92a0, 0xaab2be, 0xd2d8e0)
COPP = ramp(0x2a0e06, 0x5a2410, 0x8a3c1a, 0xb05a28, 0xd07a3a, 0xea9e58, 0xffcc94)
NICK = ramp(0x23262e, 0x40444e, 0x606672, 0x868c98, 0xaab0ba, 0xcfd4dc, 0xf4f6fa)
BLUED = ramp(0x07080e, 0x0e1220, 0x182036, 0x24304e, 0x34466a, 0x4c6490, 0x7a94bc)
CASEH = [0x8a6a3a, 0x6a4a7a, 0x3a5a8a]  # case-hardening colours (straw, purple, blue)
INKC = ramp(0x0c0204, 0x24060a, 0x420c10, 0x641414, 0x8a1e18, 0xae2c1e, 0xd0442a)
SANDST = ramp(0x3c2614, 0x6a4628, 0x8e663c, 0xac8250, 0xc69c64, 0xdab47a, 0xeccc96)
SANDG = ramp(0x6a4a2c, 0x9a7448, 0xb88c58, 0xcca468, 0xdcb87c, 0xeacc92, 0xf6e0b0)


# =============================================================================== the case's profile (r, x)
CL = 0.40  # the case: head to mouth
R_RIM, R_B0, R_B1 = 0.041, 0.0356, 0.0343
R_BUL = 0.0328
BL = 0.135  # the bullet's exposed length
LABEL = (0.072, 0.352)  # the label band along the case (x from the head)
CASE_PROF = [(0.0, 0.0), (0.0062, 0.0), (0.0071, -0.0006), (0.0118, -0.0006), (0.0124, 0.0), (0.0385, 0.0), (R_RIM, 0.0018), (R_RIM, 0.0072),
             (0.0396, 0.0088), (0.0352, 0.0094), (0.0349, 0.0112), (R_B0, 0.0128), (0.0353, 0.30), (R_B1, CL - 0.016), (0.0336, CL - 0.0105),
             (0.0336, CL - 0.0075), (R_B1, CL - 0.004), (R_B1, CL), (R_BUL + 0.0002, CL)]


def prof_v(prof):
    """texel row (v) of each profile point along a lathe's profile"""
    P = np.asarray(prof, float)
    return np.concatenate([[0.0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]) * D


def xlathe(prof, mp, n=24, p=(0.0, 0.0, 0.0), caps=None):
    """a turned piece along +x: prof [(r, x)] (the lathe's seam faces -z, away from the camera)"""
    with at(p, yaw=math.pi / 2):
        zlathe((0.0, 0.0, 0.0), [(r, x) for r, x in prof], mp, n=n, caps=caps)


# =============================================================================== painters
def pt_case(w, rows):
    """the cartridge case along its profile (v rows: face centre -> mouth): primer cup, headstamp ring of punch marks,
    bright rim, drawn brass with long draw lines and tarnish, chased lines round the label band, the crimp"""
    h = int(rows[-1]) + 2
    tx, ty = grid(w, h)
    n = fbm(tx, ty, 7, 11, 3, w, None)
    t = 4 + (n > 0.6).astype(int) - (n < 0.36).astype(int)
    # draw lines down the case (columns), a broad polished band
    t += ((hsh(tx, 3, 12) < 0.14) & (ty > rows[11])).astype(int) - ((hsh(tx, 5, 13) < 0.1) & (ty > rows[11])).astype(int)
    rgb = pal(CASEB, np.clip(t, 1, 6))
    cls = np.full((h, w), BRASSC)
    # primer: copper cup with a struck-looking ring
    pr = ty < rows[1]
    rgb[pr] = pal(COPP, np.clip(4 + (ty < 2).astype(int) - (hsh(tx, ty, 14) < 0.2).astype(int), 1, 6))[pr]
    ring = (ty >= rows[1]) & (ty < rows[4])
    rgb[ring] = CASEB[1]
    cls[ring] = DARK
    # the headstamp: punch marks round the head
    hs = (ty >= rows[4] + 2) & (ty < rows[5] - 2)
    mark = hs & ((tx % 9) < 4) & ((ty - rows[4] - 2) % 3 != 2) & (hsh(tx // 9, 1, 15) < 0.8)
    rgb[hs] = pal(CASEB, np.clip(t + 1, 1, 6))[hs]
    rgb[mark] = CASEB[1]
    rim = (ty >= rows[5]) & (ty < rows[8])
    rgb[rim] = pal(CASEB, np.clip(5 + (ty == int(rows[6])).astype(int) - (hsh(tx, ty, 16) < 0.12).astype(int), 1, 6))[rim]
    step = (ty >= rows[8]) & (ty < rows[11])
    rgb[step] = CASEB[1]
    cls[step] = DARK

    def line(v, kind):
        v = int(round(v))
        if kind == 'cut':
            rgb[ty == v] = CASEB[0]
            rgb[ty == v + 1] = CASEB[6]
            cls[ty == v] = DARK
        else:
            rgb[ty == v] = CASEB[2]

    vL0 = rows[11] + (LABEL[0] - 0.0128) * D
    vL1 = rows[11] + (LABEL[1] - 0.0128) * D
    for v in (vL0 - 3, vL1 + 2):
        line(v, 'cut')
    for v in (vL0 - 6, vL1 + 5):
        line(v, 'chase')
    # a band of knurled diamonds between the head and the label
    kb = (ty >= vL0 - 12) & (ty < vL0 - 8)
    kd = kb & (((tx + ty) % 4) == 0) | kb & (((tx - ty) % 4) == 0)
    rgb[kb] = CASEB[5]
    rgb[kd] = CASEB[2]
    # tarnish: a few soft dark blotches and the odd green spot
    tar = (fbm(tx, ty, 9, 17, 3, w, None) > 0.7) & (ty > rows[11])
    rgb[tar] = pal(CASEB, np.clip(t - 2, 1, 6))[tar]
    grn = tar & (hsh(tx, ty, 18) < 0.08)
    rgb[grn] = (74, 104, 72)
    cls[grn] = DARK
    # the crimp and the mouth
    cr = (ty >= rows[13]) & (ty < rows[16])
    rgb[cr] = pal(CASEB, np.clip(3 + (ty == int(rows[14])).astype(int) * 3, 1, 6))[cr]
    rgb[ty >= rows[17] - 1] = CASEB[6]
    return rgb, cls


BUL_PROF = [(0.0, -0.03), (R_BUL - 0.001, -0.03), (R_BUL, -0.028), (R_BUL, 0.012), (R_BUL - 0.0012, 0.014), (R_BUL - 0.0012, 0.019), (R_BUL, 0.021), (R_BUL, 0.035),
            (0.0318, 0.05), (0.0296, 0.066), (0.026, 0.082), (0.0212, 0.097), (0.0156, 0.111), (0.0108, 0.122), (0.0086, 0.128), (0.0062, BL - 0.0015),
            (0.0, BL)]


def pt_bullet(kind, w, rows):
    h = int(rows[-1]) + 2
    rows = rows[1:]  # (the closed base's centre point first)
    tx, ty = grid(w, h)
    n = fbm(tx, ty, 6, 21, 3, w, None)
    t = 4 + (n > 0.62).astype(int) - (n < 0.36).astype(int)
    ogive = ty >= rows[6]
    P = dict(lead=LEAD, copper=COPP, lapis=U.LAPIS, nickel=NICK)[kind]
    rgb = pal(P, np.clip(t, 1, 6))
    cls = np.full((h, w), BRASSC if kind != 'lead' else IRONC)
    if kind == 'lead':
        # lube grooves on the bearing band, a soft dull nose
        for v in (rows[3], rows[4]):
            rgb[(ty >= v - 1) & (ty < v + 1)] = LEAD[1]
            rgb[ty == int(v + 1)] = LEAD[5]
        cls[:] = U.STONE
    elif kind == 'copper':
        rgb[(ty >= rows[3]) & (ty < rows[5])] = COPP[1]
        tip = ty >= rows[11]
        rgb[tip] = pal(LEAD, np.clip(t + 1, 1, 6))[tip]
        cls[tip] = U.STONE
        # a serrated jacket mouth at the tip
        ser = (ty >= rows[11] - 1) & (ty < rows[11] + 1) & ((tx % 4) < 2)
        rgb[ser] = COPP[6]
    elif kind == 'lapis':
        rgb[~ogive] = pal(U.GILT, np.clip(t + 1, 1, 6))[~ogive]
        cls[~ogive] = GILTC
        cls[ogive] = ENAMEL
        for v in (rows[8], rows[11]):
            b = (ty >= v - 1) & (ty < v + 2)
            rgb[b] = pal(U.GILT, np.clip(t + 1, 1, 6))[b]
            cls[b] = GILTC
        # a fine crackle in the enamel, stars of gold dust
        c = ogive & (np.abs(vn(tx, ty, 5, 5, 22, w, None) - 0.5) < 0.03)
        rgb[c] = U.LAPIS[1]
        st = ogive & (hsh(tx, ty, 23) < 0.03)
        rgb[st] = U.GILT[5]
    else:
        rgb[(ty >= rows[3]) & (ty < rows[5])] = NICK[1]
        tip = ty >= rows[13]
        rgb[tip] = pal(COPP, np.clip(t, 1, 6))[tip]
    return rgb, cls


def pt_blued(T, seed):
    """blued steel, case-hardened: deep blue-black, mottled straw / purple / blue, fine polish streaks"""
    tx, ty = grid(T, T)
    n = fbm(tx, ty, 8, seed, 3, T, T)
    t = 3 + (n > 0.6).astype(int) - (n < 0.36).astype(int)
    t += ((((tx * 3 + ty) % 17) == 0) & (vn(tx, ty, 8, 8, seed + 1, T, T) > 0.5)).astype(int) * 2
    rgb = pal(BLUED, np.clip(t, 1, 6))
    m = fbm(tx, ty, 6, seed + 2, 3, T, T)
    for k, c in enumerate(CASEH):
        zone = (m > 0.56 + k * 0.05) & (m < 0.6 + k * 0.05)
        rgb[zone] = (np.asarray(rgb[zone], float) * 0.55 + np.array(B.hexc(c), float) * 0.45).astype(np.uint8)
    return rgb, np.full((T, T), IRONC)


def scroll_mask(w, h, seed, period=40):
    """running C-scrolls (a vine of curls) for the engraved bands: True on the cut lines"""
    tx, ty = grid(w, h)
    cy = (h - 1) / 2
    ph = (tx % period) / period * 2 * math.pi
    stem = np.abs(ty - cy - np.sin(ph) * (h * 0.22)) < 0.8
    out = stem.copy()
    for k in range(2):
        cx = (np.floor(tx / period) * period + period * (0.25 + 0.5 * k)) % w
        sy = cy + (h * 0.22) * (1 if k == 0 else -1)
        dx, dy = tx - cx, ty - sy
        r = np.hypot(dx, dy)
        a = np.arctan2(dy, dx)
        spiral = np.abs(r - (1.2 + (a + math.pi) / (2 * math.pi) * h * 0.24)) < 0.7
        out |= spiral & (r < h * 0.3)
    return out


def pt_cylbody(w, rows, bands):
    """the cylinder's outer surface along its profile: gilt scroll bands at the ends, blued steel between, bright
    chamfers"""
    h = int(rows[-1]) + 2
    rgbT, _ = pt_blued(32, 31)
    rgb = np.tile(rgbT, (h // 32 + 1, w // 32 + 1, 1))[:h, :w].copy()
    cls = np.full((h, w), IRONC)
    tx, ty = grid(w, h)
    for v0, v1 in bands:
        b = (ty >= v0) & (ty < v1)
        rgb[b] = pal(BLUED, np.clip(2 + (hsh(tx, ty, 32) < 0.2).astype(int), 1, 6))[b]
        sm = np.zeros((h, w), bool)
        sm[int(v0):int(v1)] = scroll_mask(w, int(v1) - int(v0), 33)
        gl = b & sm
        rgb[gl] = pal(U.GILT, 4 + (hsh(tx, ty, 34) < 0.3).astype(int))[gl]
        cls[gl] = GILTC
        for v in (v0, v1 - 1):
            rgb[ty == int(v)] = U.GILT[5]
            cls[ty == int(v)] = GILTC
    for v in (rows[1], rows[-2]):
        e = (ty >= v - 1) & (ty < v + 1)
        rgb[e] = BLUED[6]
    return rgb, cls


CYL_R, CYL_HZ = 0.245, 0.17
CH_R, CH_BORE, CH_CS = 0.142, 0.05, 0.057
CH_ANG = [math.pi / 2 + k * math.pi / 3 for k in range(6)]


def pt_cylface(S):
    """the cylinder's front face (planar, S texels across): blued steel, a gilt engraved band following the facets
    with a vine, bright octagonal countersink lips round the chambers, a six-point star round the pin (no rings)"""
    tx, ty = grid(S, S)
    x = (tx + 0.5) / D - S / D / 2
    y = (ty + 0.5) / D - S / D / 2
    a = np.arctan2(y, x)
    r = np.hypot(x, y) / cyl_gauge(a)  # the prism's own "radius": the engraving follows its facets
    rgbT, _ = pt_blued(32, 41)
    rgb = np.tile(rgbT, (S // 32 + 1, S // 32 + 1, 1))[:S, :S].copy()
    cls = np.full((S, S), IRONC)
    band = (r > CYL_R - 0.036) & (r < CYL_R - 0.012)
    rgb[band] = BLUED[2]
    vine = band & (np.abs((r - (CYL_R - 0.024)) * D - np.sin(a * 18) * 1.6) < 0.8)
    leaf = band & (np.abs(np.sin(a * 36)) > 0.96) & (np.abs((r - (CYL_R - 0.024)) * D) < 2.6)
    gl = vine | leaf | (np.abs((r - (CYL_R - 0.036)) * D) < 0.6) | (np.abs((r - (CYL_R - 0.012)) * D) < 0.6)
    rgb[gl] = pal(U.GILT, 4 + (hsh(tx, ty, 42) < 0.3).astype(int))[gl]
    cls[gl] = GILTC
    for ang in CH_ANG:
        cx, cy = math.cos(ang) * CH_R, math.sin(ang) * CH_R
        # the octagon the bore is turned to (corners on the axes): its corner "radius"
        u, v = x - cx, y - cy
        c8, s8 = math.cos(math.pi / 8), math.sin(math.pi / 8)
        ru, rv = np.abs(u * c8 + v * s8), np.abs(-u * s8 + v * c8)
        d = np.maximum(np.maximum(ru, rv), (ru + rv) * math.sqrt(0.5)) / c8
        lip = (d > CH_CS) & (d < CH_CS + 0.006)
        rgb[lip] = BLUED[5]
        ring = np.abs(d - (CH_CS + 0.011)) * D < 0.6
        rgb[ring] = U.GILT[5]
        cls[ring] = GILTC
    rr = np.hypot(x, y)
    hx = rr * np.cos(np.mod(a, math.pi / 3) - math.pi / 6) / math.cos(math.pi / 6)  # the hexagon's corner "radius"
    pk = 1.0 - np.abs(np.mod(a * 6 / (2 * math.pi), 1.0) * 2 - 1)  # pointed star rays on the hexagon's corners
    ros = (hx > 0.03) & (rr < 0.032 + 0.018 * (1 - pk))
    rgb[ros] = U.GILT[4]
    cls[ros] = GILTC
    return rgb, cls


def pt_checker(T, seed):
    tx, ty = grid(T, T)
    d = ((tx + ty) % 4 == 0) | ((tx - ty) % 4 == 0)
    t = np.where(d, 1, 4) + (hsh(tx, ty, seed) < 0.1).astype(int)
    return pal(U.IRON, t), np.full((T, T), IRONC)


def pt_bore(T, seed):
    tx, ty = grid(T, T)
    n = fbm(tx, ty, 6, seed, 2, T, T)
    t = 1 + (n > 0.6).astype(int) + (((tx * 2 + ty) % 11) == 0).astype(int)
    return pal(BLUED, np.clip(t, 0, 3)), np.full((T, T), DARK)


def pt_ink(w, h, seed):
    """a dry-brush stroke of crimson ink along u: wet dark core, bristle streaks, the paper showing through near the
    edges and the tail"""
    tx, ty = grid(w, h)
    k = tx / w
    edge = np.minimum(ty, h - 1 - ty) / (h / 2)
    streak = vn(tx * 0.08, ty, 1, 1, seed, None, None)
    t = 3 + (streak > 0.6).astype(int) - (streak < 0.3).astype(int) + (edge > 0.5).astype(int) - (edge < 0.18).astype(int)
    t += ((ty % 3) == 0).astype(int) * (hsh(tx // 6, ty, seed + 1) < 0.3)
    dry = (edge < 0.3 + k * 0.4) & (hsh(tx // 2, ty, seed + 2) < 0.18 + k * 0.4)
    t[dry] = 1
    rgb = pal(INKC, np.clip(t, 0, 6))
    return rgb, np.full((h, w), ENAMEL)


def paint_all():
    tiles = (('iron', lambda: U.pt_metal(32, 3, 'iron')), ('gilt', lambda: U.pt_metal(32, 7, 'gilt')), ('brass', lambda: U.pt_metal(32, 5, 'brass')),
             ('blued', lambda: pt_blued(32, 51)), ('checker', lambda: pt_checker(32, 52)), ('bore', lambda: pt_bore(32, 53)))
    for nm, fn in tiles:
        rgb, cls = fn()
        put(nm, rgb, cls, 'tile')
    cw = int(math.ceil(2 * math.pi * R_RIM * D))
    rgb, cls = pt_case(cw, prof_v(CASE_PROF))
    put('case', rgb, cls)
    bw = int(math.ceil(2 * math.pi * R_BUL * D))
    for k in ('lead', 'copper', 'lapis', 'nickel'):
        rgb, cls = pt_bullet(k, bw, prof_v(BUL_PROF))
        put('bul_' + k, rgb, cls)
    w = int(math.ceil(2 * math.pi * CYL_R * D))
    rows = prof_v(CYL_PROF)
    rgb, cls = pt_cylbody(w, rows, [(rows[2] + 1, rows[3] - 1), (rows[8] + 1, rows[9] - 1)])
    put('cylbody', rgb, cls)
    rgb, cls = pt_cylface(CYL_FS)
    put('cylface', rgb, cls)
    rgb, cls = pt_ink(240, 24, 61)
    put('ink', rgb, cls)


# =============================================================================== the set's textures (64 texels a metre)
SETFILL = {}


def setfill(name, img, ppm=64, rough=0.92, metal=0.0, alpha=False):
    SETFILL[name] = dict(img=img, ppm=ppm, rough=rough, metal=metal, alpha=alpha)


def SF(name, off=(0.0, 0.0)):
    return B.Mp(name, 'set', None, off)


def _uv(mp, um, vm, fidx, nf):
    if mp.kind == 'set':
        f = SETFILL[mp.mat]
        H_, W_ = f['img'].shape[:2]
        return (um + mp.off[0]) * f['ppm'] / W_, (vm + mp.off[1]) * f['ppm'] / H_
    return U.uvc(mp, um, vm, fidx, nf)


B.uv_convert = _uv


def tex_ashlar(W=512, H=512, seed=101):
    """big dressed sandstone blocks: courses, worn and chipped arrises, wind-cut tafoni, cracks, desert varnish"""
    y, x = np.mgrid[0:H, 0:W]
    sid, lx, ly, L, Hh = B.courses(W, H, [26, 28, 30, 32], [40, 48, 56, 64, 74, 86], seed)
    t = 3 + np.floor(hsh(sid, 1, seed + 1) * 2.4).astype(int)
    n = fbm(x, y, 14, seed + 2, 4, W, H)
    t += (n > 0.64).astype(int) - (n < 0.32).astype(int)
    # the top of each block catches the light, its foot sits in shadow
    t += (ly == 1).astype(int) + ((ly == 2) & (hsh(x, sid, seed + 3) < 0.5)).astype(int)
    t -= (ly == Hh - 1).astype(int) + (lx == L - 1).astype(int)
    # claw-chisel tooling in diagonal rows
    tool = ((x + y) % 5 == 0) & (hsh(x // 4, y // 4, seed + 4) < 0.35)
    t -= tool.astype(int)
    pit = (hsh(x // 2, y // 2, seed + 5) < 0.04) & (hsh(sid, 2, seed + 6) < 0.6)
    t -= pit.astype(int)
    taf = (fbm(x, y, 7, seed + 7, 2, W, H) < 0.28) & (hsh(sid, 3, seed + 8) < 0.35)
    t -= 2 * taf.astype(int)
    t = np.clip(t, 1, 6)
    corner = ((lx <= 2) | (lx >= L - 3)) & ((ly <= 2) | (ly >= Hh - 3))
    t[corner & (hsh(sid, (lx < 3) * 2 + (ly < 3), seed + 9) < 0.45)] = 1
    t[(lx == 0) | (ly == 0)] = 0
    B.crack_walks(t, sid, 0.42, seed + 10, 1, 52)
    B.crack_walks(t, sid, 0.2, seed + 13, 1, 30, vertical=True)
    img = SANDST[t]
    vs = (vn(x, y, 3, 30, seed + 11, W, H) > 0.78) & (hsh(sid, 6, seed + 12) < 0.3)
    img[vs] = (img[vs].astype(int) * 0.78).astype(np.uint8)
    # desert varnish run down from the blocks' tops in thin dark streaks, longest where the rain once ran
    run = (hsh(x // 2, sid, seed + 14) < 0.1) & (ly < 4 + (hsh(x // 2, sid, seed + 15) * Hh * 0.8).astype(int))
    img[run] = (img[run].astype(int) * 0.8).astype(np.uint8)
    # sand caught in the joints and the chisel pits
    sj = ((ly == 0) | (lx == 0)) & (hsh(x, y, seed + 16) < 0.35)
    img[sj] = SANDG[4]
    return img


def tex_frieze(W=288, H=24, seed=151):
    """a riser's carved band: a row of signs sunk between two incised lines, traces of paint in the cuts, the stone
    weathered and chipped round them"""
    R = B.Relief(H, W)
    BLU, RED, GRN, YEL, BLK = B.BLU, B.RED, B.GRN, B.YEL, B.BLK
    R.rect(0, 2, W, 1, BLK)
    R.rect(0, H - 3, W, 1, BLK)
    rng = np.random.default_rng(seed)
    COL = ['reed', 'water', 'loaf', 'owl', 'chick', 'mouth', 'hand', 'neb', 'djed', 'was', 'ankh', 'sun', 'basket', 'viper', 'duck', 'house', 'shen',
           'eye', 'star', 'falcon', 'scarab', 'jackal', 'ibis', 'cobra']
    pigs = [BLU, RED, GRN, YEL]
    x = 4
    while True:
        nm = str(rng.choice(COL))
        F, _ = B.glyph(nm, 15, 16)
        if x + F.shape[1] > W - 4:
            break
        R.sign(nm, x, H - 5, 15, 16, pig=pigs[int(rng.integers(4))], flip=bool(rng.random() < 0.2))
        x += F.shape[1] + 3 + int(rng.integers(0, 4))
        # a column stop now and then
        if rng.random() < 0.12 and x < W - 12:
            R.rect(x, 5, 1, H - 9, BLK)
            x += 4
    face = B.stone_face(H, W, seed + 100) * np.array([1.02, 0.94, 0.82])
    return R.cut(np.clip(face, 0, 255), seed + 200)


def tex_wipe(W=512, H=96, seed=161):
    """a dry-brush stroke of ink, u from its head to its tail, v across; grey (tinted at runtime), the alpha its marks:
    a round loaded head with a pooled rim and spatter, a full body with glossy bristle streaks and grain in the ink,
    the rows of bristles running dry one by one toward the ragged, split tail"""
    y, x = np.mgrid[0:H, 0:W]
    u = (x + 0.5) / W
    vv = (y + 0.5) / H - 0.5
    z0 = 0 * y
    hw = np.interp(u, [0.0, 0.015, 0.06, 0.45, 0.78, 1.0], [0.08, 0.36, 0.47, 0.45, 0.33, 0.16])
    hw = hw + (vn(x, z0, 23, 1, seed) - 0.5) * 0.05
    lean = (vn(x, z0, 61, 1, seed + 1) - 0.5) * 0.06
    d = np.abs(vv - lean)
    rag = (hsh(x, y, seed + 2) - 0.5) * 0.035 + (vn(x, y, 3, 2, seed + 3) - 0.5) * 0.05
    e = d / np.maximum(hw, 1e-3)
    ink = (d + rag) < hw
    # each row of bristles holds its own load and runs dry at its own point along the stroke
    load = vn(0 * x, y, 1, 3, seed + 4)
    dry_at = 0.32 + load * 0.85 - (e > 0.7) * 0.22
    run = np.clip((u - dry_at) * 2.6, 0, 0.93)
    gaps = (u > dry_at) & (hsh(x // (2 + (load * 5).astype(int)), y, seed + 5) < run)
    ink &= ~gaps
    split = (u > 0.68) & (vn(0 * x, y, 1, 5, seed + 6) < 0.28 + (u - 0.68))
    ink &= ~split
    ink &= ~((e > 0.82) & (hsh(x // 2, y, seed + 7) < 0.45))
    sp = (hsh(x, y, seed + 8) < 0.014) & (((u < 0.05) & (d < 0.5)) | ((e > 1.02) & (e < 1.4) & (u < 0.6)))
    ink |= sp
    t = np.full((H, W), 4)
    t += (vn(x, y, 9, 2, seed + 9) > 0.62).astype(int)
    t -= ((u < 0.08) & (e > 0.55)).astype(int) * 2
    t -= (u < 0.04).astype(int)
    t += ((u > dry_at - 0.12) & (u < dry_at)).astype(int)
    g = hsh(x, y, seed + 10)
    t += (g > 0.86).astype(int) - (g < 0.1).astype(int)
    G = np.array([62, 96, 132, 170, 204, 232, 255], np.uint8)
    gv = G[np.clip(t, 0, 6)]
    img = np.zeros((H, W, 4), np.uint8)
    img[..., 0] = gv
    img[..., 1] = gv
    img[..., 2] = gv
    img[..., 3] = np.where(ink, 255, 0)
    return img


WIPE_T = (512, 96)


def wipe():
    with obj('ms_wipe', extras=dict(role='slash')):
        hm = WIPE_T[1] / WIPE_T[0]
        sheet(48, 3, lambda u, v: np.stack([u, (v - 0.5) * hm + 0.025 * np.sin(u * math.pi), 0.012 * np.sin(u * math.pi * 2) * (v * 0 + 1)], 2), SF('wipe'),
              uvfn=lambda U_, V_, P: (U_ * 1.0, V_ * hm))


def tex_sand(W=256, H=256, seed=121):
    """wind ripples on fine sand: lit crests, shaded troughs, scattered dark grains and pebbles"""
    y, x = np.mgrid[0:H, 0:W]
    w = fbm(x, y, 32, seed, 3, W, H)
    ph = (y + x * 0.18 + w * 14) % 9.0
    t = 3 + (ph < 1.5).astype(int) * 2 - ((ph > 5.5) & (ph < 7.5)).astype(int)
    n = fbm(x, y, 10, seed + 1, 3, W, H)
    t += (n > 0.66).astype(int) - (n < 0.3).astype(int)
    img = pal(SANDG, np.clip(t, 1, 6))
    g = hsh(x, y, seed + 2)
    img[g < 0.012] = SANDG[1]
    img[(g > 0.993)] = (116, 92, 72)
    return img


def tex_relief(W=320, H=448, seed=131):
    """the pylon's carved and painted panel: a block border and banded dado round Anubis (left) and Thoth (right)
    facing a royal cartouche, columns of signs between them, a winged sun across the top"""
    R = B.Relief(H, W)
    BLU, RED, GRN, YEL, BLK = B.BLU, B.RED, B.GRN, B.YEL, B.BLK
    cyc = [BLU, RED, GRN, YEL]
    R.rect(0, 1, W, 1, BLK)
    for bx in range(2, W - 8, 8):
        R.rect(bx + 1, 4, 6, 9, cyc[(bx // 8) % 4])
    R.rect(2, 16, W - 4, 2, RED)
    mid = W // 2
    # the winged sun: a disc between two uraei, feather rows tapering out to either side
    R.sign('sun', mid, 64, 34, 34, cx=True, pig=RED)
    for sd in (-1, 1):
        R.sign('cobra', mid + sd * 26, 66, 26, 14, cx=True, flip=sd < 0)
        for row in range(4):
            y0 = 34 + row * 7
            L = 118 - row * 22
            for k in range(0, L, 5):
                x0 = mid + sd * (34 + k) - (2 if sd < 0 else 0)
                R.rect(x0, y0 + (k * row) // 60, 3, 5, [BLU, GRN, BLU, RED][row])
    R.rect(2, 84, W - 4, 2, YEL)
    # the cartouche in the middle
    cw, chh, cy0 = 46, 150, 112
    R.put(B.ring_mask(cw, chh, 4, 22), mid - cw // 2, cy0, RED)
    R.rect(mid - 18, cy0 + chh + 3, 36, 4, RED)
    for k, nm in enumerate(('sun', 'scarab', 'was', 'maat', 'neb')):
        R.sign(nm, mid, cy0 + 36 + k * 25, 20, 18, cx=True)
    # Anubis and Thoth, tall, facing in
    R.sign('jackal', mid - 84, 304, 120, 64, cx=True)
    R.sign('ibis', mid + 84, 304, 120, 60, cx=True, flip=True, pig=BLU)
    for sd in (-1, 1):
        R.sign('ankh', mid + sd * 40, 300, 46, 20, cx=True)
    # columns of signs under them, facing the cartouche
    rng = np.random.default_rng(seed)
    COL = ['reed', 'water', 'loaf', 'owl', 'chick', 'mouth', 'hand', 'neb', 'djed', 'was', 'ankh', 'sun', 'basket', 'viper', 'duck', 'house', 'shen',
           'eye', 'star', 'falcon']
    for c in [mid + sd * (18 + 26 * j) for sd in (-1, 1) for j in range(5)]:
        sd = 1 if c > mid else -1
        R.rect(c + 13 * sd, 318, 1, 96, BLK)
        yb = 324
        while True:
            nm = rng.choice(COL)
            F, _ = B.glyph(nm, 24, 18)
            if yb + F.shape[0] + 3 > 412:
                break
            R.sign(nm, c, yb + F.shape[0], 24, 18, flip=sd < 0, cx=True)
            yb += F.shape[0] + 4
    R.rect(2, 418, W - 4, 2, RED)
    R.rect(2, 423, W - 4, 3, YEL)
    R.rect(2, 429, W - 4, 6, BLU)
    R.rect(2, 438, W - 4, 1, BLK)
    face = B.stone_face(H, W, seed + 100)
    # the face takes the sandstone's colour
    face = face * np.array([1.02, 0.94, 0.82])
    return R.cut(np.clip(face, 0, 255), seed + 200)


def tex_column(W, H, seed=141):
    """the papyrus column: limestone, painted bands of the binding near the top, faded paint and chips"""
    y, x = np.mgrid[0:H, 0:W]
    img = B.stone_face(H, W, seed, wrap=True)
    img = (img * np.array([1.02, 0.95, 0.84])).astype(np.uint8)
    for k, (yy, c) in enumerate(((22, 3), (28, 1), (34, 4), (40, 1), (46, 3))):
        band = (y >= yy - 2) & (y < yy + 2) & (fbm(x, y, 5, seed + k, 2, W, None) > 0.3)
        img[band] = B.PIGS[c][1 + (hsh(x, y, seed + 9 + k) < 0.3).astype(int)][band]
    # lobe seams down the shaft
    seam = ((x % (W // 8)) == 0) & (y > 50)
    img[seam] = (img[seam].astype(int) * 0.72).astype(np.uint8)
    return img


# =============================================================================== the revolver
CYL_PROF = [(0.0, -CYL_HZ), (CYL_R - 0.012, -CYL_HZ), (CYL_R, -CYL_HZ + 0.012), (CYL_R, -0.10), (CYL_R, -0.085), (CYL_R, -0.06),
            (CYL_R, 0.06), (CYL_R, 0.085), (CYL_R, 0.10), (CYL_R, CYL_HZ - 0.012), (CYL_R - 0.012, CYL_HZ)]
CYL_FS = int(math.ceil(2 * CYL_R * D)) + 2  # the front face's texels across


# ANGULAR (docs/STYLE.md, no round UI): the cylinder is a faceted six-sided prism, a broad flat over each chamber and
# a narrow chamfer at each corner between them, a sharp V-flute sunk in every chamfer (six-fold, so it still clicks
# round one chamber at a time and reads as a revolver at a glance)
CYL_CHAMF = 1.0 / math.cos(math.pi / 6) - 0.1  # the chamfers' distance (the flats' is 1)
FLUTE_W = math.radians(6.5)  # the V-flute's half-width (angle)


def cyl_gauge(t):
    """the prism's radius by angle (flats at 1): flats over the chambers, chamfers between them"""
    t = np.asarray(t, float)
    out = np.full(t.shape, 1e9)
    for k in range(6):
        for a, d in ((math.pi / 2 + k * math.pi / 3, 1.0), (math.pi / 2 + math.pi / 6 + k * math.pi / 3, CYL_CHAMF)):
            c = np.cos(t - a)
            out = np.minimum(out, np.where(c > 1e-6, d / np.maximum(c, 1e-6), 1e9))
    return out


def cyl_angles(n):
    """the turning's angles: an even spread plus every facet corner and flute edge, so they stay crisp"""
    j = math.atan((CYL_CHAMF - math.cos(math.pi / 6)) / math.sin(math.pi / 6))  # flat / chamfer junction from a flat's middle
    ex = []
    for k in range(6):
        a0 = math.pi / 2 + k * math.pi / 3
        fl = a0 + math.pi / 6
        ex += [a0 + j, a0 + math.pi / 3 - j, fl - FLUTE_W, fl, fl + FLUTE_W]
    t = np.concatenate([np.arange(n) / n * 2 * math.pi, np.mod(ex, 2 * math.pi)])
    t = np.unique(np.round(t, 9))
    return np.append(t, t[0] + 2 * math.pi)


def flute_lathe(prof, mp, n, flute, rref):
    """the cylinder's body round +z, V-fluted between the chambers on its middle rings (flute: depth per ring)"""
    prof = np.asarray(prof, float)
    t = cyl_angles(n)
    n = len(t) - 1
    gk = cyl_gauge(t)
    rings = []
    for (r, z), fd in zip(prof, flute):
        # six sharp V-flutes, one down each chamfer
        ph = np.abs(np.mod(t - math.pi / 2, math.pi / 3) - math.pi / 6)  # the angle off the nearest flute's line
        cut = np.maximum(0.0, 1.0 - ph / FLUTE_W) * fd
        rr = r * gk - cut
        rings.append(np.stack([rr * np.cos(t), rr * np.sin(t), np.full(n + 1, z)], 1))
    V = np.array(rings).reshape(-1, 3)
    vc = np.concatenate([[0.0], np.cumsum(np.linalg.norm(np.diff(prof, axis=0), axis=1))])
    F, UV = [], []
    m = n + 1
    for i in range(len(prof) - 1):
        for j in range(n):
            if prof[i][0] < 1e-6 and prof[i + 1][0] < 1e-6:
                continue
            F.append((i * m + j, i * m + j + 1, (i + 1) * m + j + 1, (i + 1) * m + j))
            UV.append(((t[j] * rref, vc[i]), (t[j + 1] * rref, vc[i]), (t[j + 1] * rref, vc[i + 1]), (t[j] * rref, vc[i + 1])))
    emit(V, F, UV, mp)


def face_with_holes(z, R, holes, mp, n=96, nh=28):
    """a flat face at z (toward +z) cut to the prism's outline (radius R on the flats) with angular holes
    [(cx, cy, r, sides)], planar UVs centred on the axis"""
    import bpy  # noqa: F401  (brings mathutils in)
    from mathutils.geometry import tessellate_polygon
    from mathutils import Vector
    ta = cyl_angles(n)[:-1]
    gk = cyl_gauge(ta)
    outer = [Vector((math.cos(a) * R * g, math.sin(a) * R * g, z)) for a, g in zip(ta, gk)]
    loops = [outer]
    for cx, cy, r, sides in holes:
        # the same corners as the bores' turnings (zlathe puts its first vertex on +x)
        loops.append([Vector((cx + math.cos(a) * r, cy + math.sin(a) * r, z)) for a in np.linspace(2 * math.pi, 0, sides, endpoint=False)])
    tris = tessellate_polygon(loops)
    V = np.array([[v.x, v.y, v.z] for lp in loops for v in lp])
    F, UV = [], []
    off = CYL_FS / 2 / D
    for a, b, c in tris:
        f = (a, b, c)
        n_ = np.cross(V[b] - V[a], V[c] - V[a])
        if n_[2] < 0:
            f = (a, c, b)
        F.append(f)
        UV.append(tuple((V[i][0] + off, V[i][1] + off) for i in f))
    emit(V, F, UV, mp)


def cylinder():
    with obj('ms_cyl', extras=dict(role='cyl')):
        n = 72
        flute = [0, 0, 0, 0, 0.012, 0.026, 0.026, 0.012, 0, 0, 0]
        flute_lathe(CYL_PROF, K('cylbody'), n, flute, CYL_R)
        holes = [(math.cos(a) * CH_R, math.sin(a) * CH_R, CH_CS, 8) for a in CH_ANG] + [(0.0, 0.0, 0.026, 6)]
        face_with_holes(CYL_HZ, CYL_R - 0.012, holes, K('cylface'))
        # each chamber: an octagonal countersink and bore (angular chambers), a lead nose seated in it
        for a in CH_ANG:
            c = (math.cos(a) * CH_R, math.sin(a) * CH_R, 0.0)
            zlathe(c, [(CH_CS, CYL_HZ), (CH_BORE, CYL_HZ - 0.008), (CH_BORE, CYL_HZ - 0.07)], K('bore'), n=8, caps=(False, False))
            zlathe((c[0], c[1], CYL_HZ - 0.07), [(CH_BORE - 0.002, 0.0), (CH_BORE - 0.003, 0.012), (0.04, 0.026), (0.028, 0.038), (0.014, 0.046), (0.0, 0.049)],
                   K('bul_lead'), n=20)
        # the centre pin: a knurled hexagonal head standing proud of the face
        zlathe((0.0, 0.0, CYL_HZ - 0.03), [(0.026, 0.0), (0.024, 0.03), (0.024, 0.036), (0.021, 0.04), (0.021, 0.05), (0.024, 0.052), (0.024, 0.066),
                                          (0.019, 0.072), (0.0, 0.074)], K('checker'), n=6)


FRAME_Z0 = -CYL_HZ - 0.012  # the recoil shield's face
PIVOT = (0.0, CYL_R + 0.004, FRAME_Z0 - 0.09)  # the hammer's pivot (cylinder space)


def frame():
    with obj('ms_frame', extras=dict(role='frame')):
        # the recoil shield: a plate cut to the cylinder's facets behind it, with a tang rising to the hammer
        ta = [a for a in cyl_angles(72)[:-1] if math.radians(110) <= (a if a >= math.radians(70) else a + 2 * math.pi) <= math.radians(430)]
        ta = sorted(a if a >= math.radians(70) else a + 2 * math.pi for a in ta)
        sh = [(math.cos(a) * (CYL_R + 0.022) * g, math.sin(a) * (CYL_R + 0.022) * g) for a, g in zip(ta, cyl_gauge(np.array(ta)))]
        sh += [(0.06, CYL_R + 0.12), (0.02, CYL_R + 0.15), (-0.02, CYL_R + 0.15), (-0.06, CYL_R + 0.12)]
        P = np.array(sh)
        with at((0.0, 0.0, 0.0), yaw=0.0):
            slab(P, FRAME_Z0 - 0.07, FRAME_Z0, K('iron'), bev=0.006, back=True)
        # the hammer's slot in the tang (a dark recess), the pivot pin
        slab(np.array([(-0.02, CYL_R + 0.015), (0.02, CYL_R + 0.015), (0.02, CYL_R + 0.145), (-0.02, CYL_R + 0.145)]), FRAME_Z0 - 0.0005, FRAME_Z0 + 0.002,
             K('bore'), bev=0.0)
        with at((0.0, PIVOT[1], PIVOT[2]), yaw=math.pi / 2):
            zlathe((0.0, 0.0, -0.07), [(0.012, 0.0), (0.014, 0.004), (0.014, 0.136), (0.012, 0.14)], K('gilt'), n=14)
        # the top strap over the cylinder, a scroll finial at its front
        ts = [(0.0, CYL_R + 0.034, FRAME_Z0 - 0.02), (0.0, CYL_R + 0.04, 0.0), (0.0, CYL_R + 0.036, CYL_HZ + 0.03)]
        B.timber(ts, 0.058, 0.04, K('iron'), c=0.01, jit=0.0, endmp=False)
        tube2([(0.0, CYL_R + 0.058, FRAME_Z0), (0.0, CYL_R + 0.06, CYL_HZ + 0.02)], 0.006, K('gilt'), n=8)
        sc = [(0.0, CYL_R + 0.036 + 0.026 * math.sin(a) * (1 - a / 10), CYL_HZ + 0.03 + 0.026 * math.cos(a) * (1 - a / 10)) for a in np.linspace(0, 7.5, 22)]
        tube2(sc, np.linspace(0.016, 0.005, 22), K('gilt'), n=8)


def hammer():
    """cocked; origin on the pivot, its nose toward +z, the spur up and back (-z)"""
    with obj('ms_hammer', extras=dict(role='hammer')):
        prof = np.array([(0.075, 0.02), (0.062, -0.02), (0.02, -0.04), (-0.03, -0.035), (-0.06, 0.0), (-0.09, 0.07), (-0.13, 0.13), (-0.155, 0.15),
                         (-0.15, 0.172), (-0.12, 0.168), (-0.085, 0.13), (-0.045, 0.08), (0.0, 0.055), (0.05, 0.05)])
        with at((0.0, 0.0, 0.0), yaw=-math.pi / 2):
            slab(prof, -0.017, 0.017, K('iron'), side=K('iron'), bev=0.005, back=True)
            # the checkered spur pad
            pad = np.array([(-0.158, 0.146), (-0.152, 0.176), (-0.118, 0.172), (-0.106, 0.15)])
            slab(pad, -0.021, 0.021, K('checker'), bev=0.003, back=True)
            # the firing nose
            slab(np.array([(0.07, 0.0), (0.098, 0.006), (0.098, 0.016), (0.07, 0.022)]), -0.006, 0.006, K('gilt'), bev=0.002, back=True)
        # the pivot boss, both sides
        with at((0.0, 0.0, 0.0), yaw=math.pi / 2):
            zlathe((0.0, 0.0, -0.024), [(0.026, 0.0), (0.028, 0.004), (0.028, 0.044), (0.026, 0.048)], K('iron'), n=8)
            for s in (-1, 1):
                stud((0.0, 0.0, s * 0.024), r=0.012, h=0.004, mp=K('gilt'), n=10)


def cartridge():
    with obj('ms_case', extras=dict(role='case')):
        xlathe(CASE_PROF, K('case'), n=28, caps=(False, False))
        # the inside of the mouth (dark), seen when the bullet has gone
        xlathe([(R_BUL + 0.0002, CL), (R_BUL - 0.001, CL - 0.03), (0.0, CL - 0.032)], K('bore'), n=20)
    for kind in ('lead', 'copper', 'lapis', 'nickel'):
        with obj('ms_bul_' + kind, extras=dict(role='bullet', kind=kind)):
            xlathe(BUL_PROF, K('bul_' + kind), n=24, caps=(True, False))


def helix_chain(x0, x1, r, turns, link=0.024, wire=0.0034, ph=0.0):
    """oval links following a helix round the x axis, every other link turned a quarter round"""
    s = np.linspace(0, 1, 400)
    P = np.stack([x0 + (x1 - x0) * s, r * np.sin(ph + s * turns * 2 * math.pi), r * np.cos(ph + s * turns * 2 * math.pi)], 1)
    al = np.concatenate([[0.0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    pitch = link * 0.72
    k = 0
    for d in np.arange(link / 2, al[-1] - link / 2, pitch):
        i = int(np.searchsorted(al, d))
        c = P[min(i, len(P) - 1)]
        T_ = P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]
        T_ = T_ / np.linalg.norm(T_)
        radial = np.array([0.0, c[1], c[2]])
        radial = radial / max(1e-6, np.linalg.norm(radial))
        side = np.cross(T_, radial)
        ax = radial if k % 2 else side
        ring = [c + T_ * math.cos(a) * link / 2 + ax * math.sin(a) * link * 0.3 for a in np.linspace(0, 2 * math.pi, 13)]
        tube2(ring, wire, K('iron'), n=5, caps=(False, False))
        k += 1


def lock():
    # the chain binds the case either side of its word and runs along its back, never across the letters: a
    # wrap just past each end of the label band, tied by a straight run behind the case (the word faces +z)
    with obj('ms_chain', extras=dict(role='chain')):
        helix_chain(LABEL[0] - 0.03, LABEL[0] - 0.008, R_B0 + 0.0058, 1.0, ph=math.pi * 0.85)
        helix_chain(LABEL[1] + 0.008, LABEL[1] + 0.03, R_B0 + 0.0058, -1.0, ph=-math.pi * 0.85)
        helix_chain(LABEL[0] - 0.012, LABEL[1] + 0.012, R_B0 + 0.0058, 0.0, ph=math.pi)
    with obj('ms_lock', extras=dict(role='lock')):
        body = np.array([(-0.026, 0.0), (0.026, 0.0), (0.03, -0.012), (0.03, -0.04), (0.022, -0.054), (0.0, -0.06), (-0.022, -0.054), (-0.03, -0.04),
                         (-0.03, -0.012)])
        slab(body, -0.011, 0.011, K('brass'), bev=0.004, back=True)
        slab(np.array([(-0.004, -0.024), (0.004, -0.024), (0.0025, -0.042), (-0.0025, -0.042)]), 0.0105, 0.013, K('bore'), bev=0.0)
        zlathe((0.0, -0.022, 0.011), [(0.008, 0.0), (0.0075, 0.002), (0.0, 0.0025)], K('bore'), n=12)
        for x in (-0.02, 0.02):
            stud((x, -0.008, 0.011), r=0.0036, h=0.0025, mp=K('iron'), n=8)
    with obj('ms_shackle', extras=dict(role='shackle')):
        U_ = [(-0.017, -0.002, 0.0)] + [(math.cos(a) * 0.017, 0.022 + math.sin(a) * 0.017, 0.0) for a in np.linspace(math.pi, 0, 12)] + [(0.017, -0.002, 0.0)]
        tube2(U_, 0.0045, K('iron'), n=8)


def ink_slash():
    """a brush slash along +x (0 .. 1): a fat, tapering stroke, bristle splits at its tail, spatters at its head"""
    with obj('ms_slash', extras=dict(role='slash')):
        xs = np.linspace(0.0, 1.0, 40)
        wid = np.where(xs < 0.08, 0.02 + xs / 0.08 * 0.07, 0.09 * (1 - (xs - 0.08) / 0.92) ** 0.7 + 0.008)
        bend = np.sin(xs * math.pi) * 0.035
        top = [(x, b + w / 2 + 0.004 * math.sin(x * 37)) for x, b, w in zip(xs, bend, wid)]
        bot = [(x, b - w / 2 - 0.004 * math.sin(x * 29 + 1)) for x, b, w in zip(xs, bend, wid)]
        P = np.array(top + bot[::-1])
        slab(P, -0.006, 0.006, K('ink'), bev=0.003, uvo=(0.0, -0.047))
        rng = np.random.default_rng(5)
        for k in range(5):
            y0 = (k - 2) * 0.012
            x0 = 0.55 + rng.random() * 0.1
            x1 = 1.02 + rng.random() * 0.12
            xx = np.linspace(x0, x1, 10)
            yy = y0 + np.sin(np.linspace(0, math.pi, 10)) * 0.03 + (xx - x0) * (k - 2) * 0.03
            ww = np.linspace(0.009, 0.0015, 10)
            Q = np.array([(x, y + w / 2) for x, y, w in zip(xx, yy, ww)] + [(x, y - w / 2) for x, y, w in zip(xx[::-1], yy[::-1], ww[::-1])])
            slab(Q, -0.004, 0.004, K('ink'), bev=0.0015, uvo=(0.0, -0.047))
        for k in range(9):
            r = 0.004 + rng.random() * 0.01
            p = (-0.02 - rng.random() * 0.12, (rng.random() - 0.5) * 0.14, 0.0)
            zlathe(p, [(r, -0.004), (r * 0.9, 0.003), (r * 0.5, 0.006), (0.0, 0.007)], K('ink'), n=10)


# =============================================================================== the set
LAND_Y, STEP_R, STEP_T, NSTEP = 1.8, 0.3, 0.42, 5
LAND_Z = 0.3  # the landing's front edge
HALF_W = 1.5
WALL_W = 0.62


def stone_block(p0, p1, seed, c=0.05, jit=0.018, mp=None):
    """a dressed block between two corners, its arrises worn and chipped"""
    p0, p1 = np.asarray(p0, float), np.asarray(p1, float)
    h = (p1 - p0) / 2
    B.block(tuple((p0 + p1) / 2), abs(h[0]), abs(h[1]), abs(h[2]), mp or SF('ashlar'), c=c, jit=jit, seed=seed)


def stair():
    with obj('ms_stair', extras=dict(role='set')):
        # the landing: a massive base, its top in big flags
        stone_block((-HALF_W - WALL_W, -0.6, -3.2), (HALF_W + WALL_W, LAND_Y - 0.12, LAND_Z), 1, c=0.04, jit=0.01)
        xs = [-HALF_W - WALL_W, -1.05, 0.15, 1.2, HALF_W + WALL_W]
        for i in range(len(xs) - 1):
            for j, (z0, z1) in enumerate(((-3.2, -1.9), (-1.9, -0.7), (-0.7, LAND_Z))):
                stone_block((xs[i] + 0.01, LAND_Y - 0.14, z0 + 0.01), (xs[i + 1] - 0.01, LAND_Y, z1 - 0.01), 10 + i * 3 + j, c=0.035, jit=0.012)
        # the steps: each a row of blocks, their nosings worn by feet (the middle most)
        for k in range(1, NSTEP + 1):
            y1 = LAND_Y - STEP_R * k
            z0 = LAND_Z + STEP_T * (k - 1)
            z1 = z0 + STEP_T
            rng = np.random.default_rng(40 + k)
            cuts = np.sort(rng.uniform(-HALF_W + 0.4, HALF_W - 0.4, 2))
            edges = [-HALF_W, *cuts, HALF_W]
            for i in range(len(edges) - 1):
                wear = 0.05 + 0.04 * (abs((edges[i] + edges[i + 1]) / 2) < 0.6)
                stone_block((edges[i] + 0.008, y1 - STEP_R - 0.25, z0 - 0.3), (edges[i + 1] - 0.008, y1, z1), 50 + k * 5 + i, c=wear, jit=0.02)
                if k in (2, 4):
                    frieze(edges[i] + 0.07, edges[i + 1] - 0.07, y1, z1, k * 1.3 + i * 0.9)
        frieze(-HALF_W + 0.05, HALF_W - 0.05, LAND_Y, LAND_Z, 0.0)
        # the side walls: sloped blocks stepping down beside the stair, a torus coping on top
        for sx in (-1, 1):
            xa, xb = sorted((sx * HALF_W, sx * (HALF_W + WALL_W)))
            prof = [(-3.2, -0.6), (-3.2, LAND_Y + 0.62), (LAND_Z, LAND_Y + 0.62), (LAND_Z + STEP_T * NSTEP + 0.2, 0.78), (LAND_Z + STEP_T * NSTEP + 0.2, -0.6)]
            P = np.array([(-z, y) for z, y in prof])
            with at((xa, 0.0, 0.0), yaw=math.pi / 2):
                slab(P, 0.0, xb - xa, SF('ashlar', (sx * 3.1, 0.0)), bev=0.04, back=True)
            cop = [(0.0, LAND_Y + 0.66, -3.2), (0.0, LAND_Y + 0.66, LAND_Z), (0.0, 0.82, LAND_Z + STEP_T * NSTEP + 0.2)]
            with at(((xa + xb) / 2, 0.0, 0.0)):
                B.tube(np.array(cop), 0.11, SF('ashlar', (1.3, 0.7)), n=10, caps=(True, True))
            # a chip knocked out of the coping, a block fallen from the wall's foot
            stone_block(((xa + xb) / 2 + sx * 0.9 - 0.3, 0.0, LAND_Z + 1.6), ((xa + xb) / 2 + sx * 0.9 + 0.3, 0.34, LAND_Z + 2.3), 90 + sx, c=0.06, jit=0.04)


FRIEZE_H = 0.25


def frieze(x0, x1, ytop, z, off):
    """a carved band of signs on a riser, a hair proud of the block's face"""
    y0 = ytop - 0.03 - FRIEZE_H
    sheet(max(2, int((x1 - x0) * 6)), 1, lambda u, v: np.stack([x0 + (x1 - x0) * u, y0 + FRIEZE_H * v, z + 0.024 + 0.0 * u], 2), SF('frieze', (off, 0.0)))


PYL = dict(x0=1.3, x1=7.6, z0=-5.0, z1=-2.0, h=9.6, h0=7.0, bat=0.55, pw=4.43, ph=6.2)


def pylon():
    """a battered tower: the lower body whole, its upper courses fallen away in steps toward the left, the right part
    still under its cornice; the carved and painted panel on its face"""
    x0, x1, z0, z1, H, H0, bat = PYL['x0'], PYL['x1'], PYL['z0'], PYL['z1'], PYL['h'], PYL['h0'], PYL['bat']

    def ins(y):
        return bat * y / H

    def ring(y):
        i = ins(y)
        return [(x0 + i, y, z1 - i), (x1 - i, y, z1 - i), (x1 - i, y, z0 + i), (x0 + i, y, z0 + i)]
    with obj('ms_pylon', extras=dict(role='set')):
        V, F, UV, c0, c1 = loft(np.array([ring(0.0), ring(H0)]), closed=True)
        F, UV = U.fix_facing(V, F, UV, (0, 0, 1), 0)
        emit(V, F, [tuple((b, a) for a, b in uv) for uv in UV], SF('ashlar'))
        emit(V, [c1 if np.asarray(B.face_normal(V, c1))[1] > 0 else c1[::-1]], [tuple((V[i][0], V[i][2]) for i in c1)], SF('ashlar'))
        # the upper courses: blocks, the broken edge stepping down to the left
        ch = (H - H0) / 3
        rng = np.random.default_rng(7)
        for k in range(3):
            yA, yB = H0 + ch * k, H0 + ch * (k + 1)
            i = ins((yA + yB) / 2)
            xl = x0 + i + 1.3 + k * 1.15 + rng.uniform(-0.25, 0.25)
            xs = [xl, *np.sort(rng.uniform(xl + 0.8, x1 - i - 0.8, 2)), x1 - i]
            for a in range(len(xs) - 1):
                stone_block((xs[a] + 0.012, yA + 0.01, z0 + i), (xs[a + 1] - 0.012, yB - 0.01, z1 - i + 0.01), 200 + k * 7 + a, c=0.06, jit=0.035)
            # a lone block left teetering on the step below the break
            if k < 2:
                stone_block((xl - 0.95, yB + 0.005, z1 - i - 1.1), (xl - 0.2, yB + ch * 0.7, z1 - i - 0.05), 230 + k, c=0.08, jit=0.05)
        # the relief panel on the battered face, a hair proud of it
        pw, ph = PYL['pw'], PYL['ph']
        px0 = (x0 + x1) / 2 - pw / 2 + 0.25
        sheet(1, 6, lambda u, v: np.stack([px0 + pw * u, 0.8 + ph * v, z1 - ins(0.8 + ph * v) + 0.012], 2), SF('relief'))
        # the corner torus up the right edge, the cornice over the right part (cavetto flare and torus)
        tube2([(x1 - 0.04, 0.0, z1 - 0.04), (x1 - bat - 0.04, H, z1 - bat - 0.04)], 0.15, SF('ashlar', (2.0, 0.0)), n=10)
        xc0 = x0 + ins(H) + 1.3 + 2 * 1.15 + 0.6
        tube2([(xc0, H - 0.06, z1 - bat + 0.06), (x1 - bat + 0.12, H - 0.06, z1 - bat + 0.06)], 0.15, SF('ashlar', (0.3, 0.2)), n=10)
        cav = [(0.0, 0.0), (0.0, 0.16), (0.06, 0.4), (0.2, 0.62), (0.42, 0.78), (0.5, 0.82), (0.5, 0.9), (-0.4, 0.9), (-0.4, 0.0)]
        with at((xc0, H, z1 - bat), yaw=math.pi / 2):
            slab(np.array([(-z, y) for z, y in cav]), 0.0, x1 - bat + 0.2 - xc0, SF('ashlar', (0.0, 0.5)), bev=0.03, back=True)
        # fallen blocks at its foot, right of the stair
        for k, (x, z, s, yaw) in enumerate(((2.9, -1.3, 0.55, 0.3), (3.9, -0.9, 0.42, 1.1), (5.2, -1.5, 0.62, -0.4), (2.7, 0.4, 0.34, 0.8))):
            with at((x, s * 0.5 - 0.06, z), yaw=yaw, pitch=0.12 * (k - 1.5)):
                stone_block((-s * 1.2, -s * 0.5, -s * 0.7), (s * 1.2, s * 0.5, s * 0.7), 300 + k, c=0.08, jit=0.05)


COL_AT = (-2.75, 0.0, 2.3)


def column():
    with obj('ms_column', p=COL_AT, extras=dict(role='set')):
        B.lathe([(0.72, 0.0), (0.72, 0.18), (0.66, 0.26), (0.0, 0.26)], SF('ashlar', (0.2, 0.0)), n=24, caps=(False, False))
        # the papyrus bundle: eight round stems, bulging at the foot, broken off ragged
        H = 2.55
        prof = [(0.5, 0.26), (0.6, 0.5), (0.58, 1.2), (0.54, 1.9), (0.5, 2.2), (0.5, H)]
        n = 64
        t = np.arange(n + 1) / n * 2 * math.pi
        rings = []
        for k, (r, y) in enumerate(prof):
            rr = r * (1 + 0.07 * np.abs(np.cos(4 * t)) ** 0.5 - 0.035)
            yy = np.full(n + 1, y)
            if k == len(prof) - 1:
                yy = y - 0.35 * (np.sin(t * 2 + 1) * 0.5 + 0.5) - 0.12 * np.abs(np.sin(t * 7)) - 0.25 * (np.cos(t) > 0.4)
            rings.append(np.stack([rr * np.cos(t), yy, -rr * np.sin(t)], 1))
        rings = np.array(rings)
        V, F, UV, c0, c1 = loft(rings, closed=False)
        UV = [tuple((b, a) for a, b in uv) for uv in UV]
        emit(V, F, UV, SF('colm'))
        # the break: a rough fan of facets down into a low point off centre
        top = rings[-1][:-1]
        cen = np.array([0.08, float(top[:, 1].min()) - 0.06, -0.05])
        Vc = np.vstack([top, cen])
        m = len(top)
        Fc = [(i, m, (i + 1) % m) for i in range(m)]
        Fc, _ = U.fix_facing(Vc, Fc, [((0, 0),) * 3] * m, (0, 1, 0), 0)
        emit(Vc, Fc, [tuple((Vc[i][0], Vc[i][2]) for i in f) for f in Fc], SF('ashlar', (0.4, 0.4)))


def papyrus(H, base_break=False, seed=0, mp=None):
    """a papyrus-bundle shaft round +y from 0 to H: eight round stems, broken off ragged at the top (and the foot)"""
    prof = [(0.56, 0.0), (0.58, H * 0.3), (0.55, H * 0.7), (0.52, H)]
    n = 48
    t = np.arange(n + 1) / n * 2 * math.pi
    rings = []
    for k, (r, y) in enumerate(prof):
        rr = r * (1 + 0.07 * np.abs(np.cos(4 * t)) ** 0.5 - 0.035)
        yy = np.full(n + 1, y)
        if k == len(prof) - 1:
            yy = y - 0.3 * (np.sin(t * 2 + 1 + seed) * 0.5 + 0.5) - 0.1 * np.abs(np.sin(t * 7 + seed)) - 0.2 * (np.cos(t + seed) > 0.4)
        if k == 0 and base_break:
            yy = y + 0.22 * (np.sin(t * 3 + seed) * 0.5 + 0.5) + 0.08 * np.abs(np.sin(t * 5 + seed))
        rings.append(np.stack([rr * np.cos(t), yy, -rr * np.sin(t)], 1))
    rings = np.array(rings)
    V, F, UV, c0, c1 = loft(rings, closed=False)
    emit(V, F, [tuple((b, a) for a, b in uv) for uv in UV], mp or SF('colm'))
    # the ends: a rough fan of facets into the break, or the drum's flat bed
    for ring, up, brk in ((rings[-1][:-1], 1, True), (rings[0][:-1], -1, base_break)):
        m = len(ring)
        cen = np.array([0.06, (float(ring[:, 1].min()) - 0.05) if up > 0 else (float(ring[:, 1].max()) + 0.04 if brk else float(ring[0, 1])), -0.04])
        Vc = np.vstack([ring, cen])
        Fc = [(i, m, (i + 1) % m) for i in range(m)]
        Fc, _ = U.fix_facing(Vc, Fc, [((0, 0),) * 3] * m, (0, up, 0), 0)
        emit(Vc, Fc, [tuple((Vc[i][0], Vc[i][2]) for i in f) for f in Fc], SF('ashlar', (0.4 + seed, 0.4)))


def fallen():
    """a papyrus column toppled across the sand at the foot of the stair: the long lower shaft and its broken-off
    drum, both half buried"""
    with obj('ms_fallen', p=(-2.3, 0.0, 3.35), extras=dict(role='set')):
        # the shaft came down the stair: it lies on the step nosings along the left of the lower flight, its broken
        # top at the foot
        sl = math.atan2(STEP_R, STEP_T)
        r = 0.36
        z0 = LAND_Z + STEP_T * 1.6
        y0 = LAND_Y + (LAND_Z - z0) * STEP_R / STEP_T + r / math.cos(sl)
        with at((-1.1 + 2.3, y0, z0 - 3.35), pitch=math.pi / 2 + sl, sc=(0.62, 1.0, 0.62)):
            papyrus(1.55, base_break=False, seed=1)
        with at((-1.55, 0.28, -1.2), yaw=-0.5, roll=-math.pi / 2):
            papyrus(0.85, base_break=True, seed=3)
        # chips knocked off where it struck
        for k, (x, z, s) in enumerate(((-0.1, 0.75, 0.1), (0.3, 0.65, 0.07), (-1.4, 0.2, 0.08))):
            with at((x, s * 0.5, z), yaw=k * 1.7):
                stone_block((-s * 1.3, -s * 0.5, -s), (s * 1.3, s * 0.5, s), 640 + k, c=0.03, jit=0.025)


STD_AT = (-1.45, LAND_Y, -0.9)
STD_H = 2.75
STD_BAR = (-0.4, 0.4, STD_H - 0.2)  # the crossbar (standard space): x0, x1, y


def standard():
    """a war standard: a bronze staff shod and banded in gilt, a crossbar with turned knob ends (the banner hangs
    from it at runtime), a lotus-bud finial, a cairn of broken stone round its foot"""
    with obj('ms_standard', p=STD_AT, extras=dict(role='set')):
        B.lathe([(0.0, -0.05), (0.05, -0.05), (0.048, 0.1), (0.034, 0.16), (0.03, STD_H - 0.1), (0.034, STD_H - 0.06), (0.0, STD_H - 0.05)], K('iron'), n=10)
        for yb in (0.14, 1.1, 2.0, STD_H - 0.32):
            B.lathe([(0.0, yb - 0.035), (0.038, yb - 0.032), (0.046, yb - 0.01), (0.046, yb + 0.01), (0.038, yb + 0.032), (0.0, yb + 0.035)], K('gilt'), n=12)
        x0, x1, yb = STD_BAR
        tube2([(x0 - 0.03, yb, 0.0), (x1 + 0.03, yb, 0.0)], 0.017, K('iron'), n=8)
        for sx in (-1, 1):
            with at((x0 - 0.03 if sx < 0 else x1 + 0.03, yb, 0.0), roll=-sx * math.pi / 2):
                B.lathe([(0.0, 0.0), (0.022, 0.0), (0.016, 0.02), (0.03, 0.045), (0.024, 0.075), (0.0, 0.085)], K('gilt'), n=10)
        # the lotus bud: six lobed petals closing over a gilt knop
        B.lathe([(0.0, STD_H - 0.08), (0.04, STD_H - 0.07), (0.03, STD_H - 0.03), (0.07, STD_H + 0.04), (0.068, STD_H + 0.12), (0.035, STD_H + 0.2), (0.0, STD_H + 0.24)],
                K('gilt'), n=18, lobes=6, lobe_amp=0.14)
        for k, (x, z, sc) in enumerate(((0.17, 0.06, 0.12), (-0.15, 0.1, 0.1), (0.03, -0.17, 0.11), (-0.11, -0.1, 0.08), (0.14, -0.12, 0.07))):
            with at((x, sc * 0.55, z), yaw=k * 1.3):
                stone_block((-sc * 1.2, -sc * 0.55, -sc), (sc * 1.2, sc * 0.55, sc), 600 + k, c=0.03, jit=0.02)


def drum():
    with obj('ms_drum', p=(2.35, 0.47, 3.4), extras=dict(role='set')):
        with at((0.0, 0.0, 0.0), yaw=0.5, roll=math.pi / 2):
            B.lathe([(0.0, -0.42), (0.5, -0.42), (0.52, -0.36), (0.53, 0.3), (0.5, 0.42), (0.0, 0.42)], SF('colm', (0.5, 0.3)), n=48, lobes=8, lobe_amp=0.05,
                    caps=(False, False), jit=0.012, seed=8)


def blocks():
    with obj('ms_blocks', extras=dict(role='set')):
        for k, (x, z, sx, sy, sz, yaw) in enumerate(((-3.0, 3.9, 0.5, 0.36, 0.4, 0.4), (3.3, 4.6, 0.42, 0.3, 0.5, -0.3), (-3.9, 1.1, 0.6, 0.5, 0.45, 0.9),
                                                    (3.6, 2.4, 0.36, 0.28, 0.3, 1.2))):
            with at((x, sy - 0.08, z), yaw=yaw):
                stone_block((-sx, -sy, -sz), (sx, sy, sz), 400 + k, c=0.09, jit=0.07)


FOOT = LAND_Z + STEP_T * NSTEP


def sand():
    with obj('ms_sand', extras=dict(role='set')):
        # the ground round the stair: low ripples, drifts banked against the steps and the walls' feet
        def hgt(x, z):
            h = 0.06 * np.sin(x * 0.7 + z * 0.3) + 0.05 * np.sin(z * 1.1 - x * 0.4)
            near = np.clip(1 - np.abs(z - FOOT) / 1.6, 0, 1) * (np.abs(x) < HALF_W + WALL_W + 0.6)
            h += near ** 2 * (0.3 + 0.16 * np.sin(x * 1.7))
            h += np.exp(-((np.abs(x) - HALF_W - WALL_W - 0.1) ** 2) / 0.3) * np.clip(1 - (z - 1.0) / 4.0, 0, 1) * 0.45
            h += np.clip(np.abs(x) - 3.2, 0, None) ** 1.5 * 0.07
            return h - 0.04
        x0, x1, z0, z1 = -10.0, 10.0, -6.0, 12.0
        sheet(60, 54, lambda u, v: np.stack([x0 + (x1 - x0) * u, hgt(x0 + (x1 - x0) * u, z0 + (z1 - z0) * v), z0 + (z1 - z0) * v], 2), SF('sand'), flip=True,
              keep=lambda u, v, i, j: not (abs(x0 + (x1 - x0) * u) < HALF_W + WALL_W - 0.15 and z0 + (z1 - z0) * v < FOOT - 0.15))
        # sand lying on the steps: drifted against each riser, heavier to the left
        for k in range(1, NSTEP + 1):
            y1 = LAND_Y - STEP_R * k
            z0s = LAND_Z + STEP_T * (k - 1)
            amt = 0.07 + 0.04 * k

            def drift(u, v, y1=y1, z0s=z0s, amt=amt, k=k):
                x = -HALF_W + 2 * HALF_W * u
                z = z0s - 0.03 + STEP_T * 0.85 * v
                pile = amt * (1 - v) ** 1.6 * (0.6 + 0.4 * np.cos(x * 1.3 + k)) * np.clip(1.2 - (x + HALF_W) / (2 * HALF_W) * 0.8, 0, 1)
                return np.stack([x, y1 + 0.004 + pile, z], 2)
            sheet(16, 4, drift, SF('sand', (k * 0.37, 0.0)), flip=True)


def far():
    with obj('ms_far', extras=dict(role='far')):
        def hgt(x, z):
            d = np.clip((-z - 6) / 60, 0, 1)
            return d * (2.5 * np.sin(x * 0.05 + 1.3) + 1.8 * np.sin(x * 0.11 - z * 0.03) + 3.2 * d) - 0.3
        sheet(40, 24, lambda u, v: np.stack([-120 + 240 * u, hgt(-120 + 240 * u, -5 - 150 * v), -5 - 150 * v], 2), SF('sand'))
    with obj('ms_pyramid', p=(-46.0, 0.0, -110.0), extras=dict(role='far')):
        for k in range(9):
            s = 14 - k * 1.5
            jag = 0.25 * hsh(k, 3, 4)
            stone_block((-s, k * 1.6, -s), (s - jag * 2, (k + 1) * 1.6 - 0.05, s - jag), 500 + k, c=0.3, jit=0.25)
    with obj('ms_obelisk', p=(-11.0, 0.0, -24.0), extras=dict(role='far')):
        stone_block((-1.1, 0.0, -1.1), (1.1, 0.8, 1.1), 520, c=0.12, jit=0.04)
        B.lathe([(0.0, 0.8), (0.62, 0.8), (0.5, 9.5), (0.0, 10.6)], SF('ashlar', (0.0, 0.3)), n=4, caps=(False, False))


def build():
    cylinder()
    frame()
    hammer()
    cartridge()
    lock()
    ink_slash()
    wipe()
    stair()
    pylon()
    column()
    drum()
    blocks()
    fallen()
    standard()
    sand()
    far()
    meta = dict(STD_AT=STD_AT, STD_BAR=STD_BAR, CL=CL, R_RIM=R_RIM, R_B0=R_B0, R_B1=R_B1, R_BUL=R_BUL, BL=BL, LABEL=LABEL, CYL_R=CYL_R, CYL_HZ=CYL_HZ, CH_R=CH_R, PIVOT=PIVOT,
                FRAME_Z0=FRAME_Z0, COL_AT=COL_AT, FOOT=FOOT, LAND_Y=LAND_Y, LAND_Z=LAND_Z, STEP_R=STEP_R, STEP_T=STEP_T, NSTEP=NSTEP, HALF_W=HALF_W, WALL_W=WALL_W, PYL=PYL)
    B.empty('ms_meta', kit=json.dumps(meta))
    return meta


# =============================================================================== assembly (the kit's, with the set's materials)
def assemble(tex, out):
    import bpy
    import bmesh
    from mathutils import Vector
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS = {}

    def image(path, nonColor=False):
        im = bpy.data.images.load(path)
        if nonColor:
            im.colorspace_settings.name = 'Non-Color'
        return im

    atl, mr = image(tex['kit']), image(tex['kit_mr'], True)
    for name in ['kit', *SETFILL]:
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        m.use_backface_culling = True
        nt = m.node_tree
        bsdf = nt.nodes.get('Principled BSDF')
        img = nt.nodes.new('ShaderNodeTexImage')
        img.image = atl if name == 'kit' else image(tex[name])
        img.interpolation = 'Closest'
        img.extension = 'EXTEND' if name == 'kit' or SETFILL.get(name, {}).get('alpha') else 'REPEAT'
        nt.links.new(img.outputs['Color'], bsdf.inputs['Base Color'])
        if SETFILL.get(name, {}).get('alpha'):
            # cut out at half alpha (glTF MASK)
            rnd = nt.nodes.new('ShaderNodeMath')
            rnd.operation = 'ROUND'
            nt.links.new(img.outputs['Alpha'], rnd.inputs[0])
            nt.links.new(rnd.outputs[0], bsdf.inputs['Alpha'])
            m.use_backface_culling = False
            for at_, v in (('blend_method', 'CLIP'), ('surface_render_method', 'DITHERED')):
                try:
                    setattr(m, at_, v)
                except Exception:
                    pass
        if name == 'kit':
            mn = nt.nodes.new('ShaderNodeTexImage')
            mn.image = mr
            mn.interpolation = 'Closest'
            mn.extension = 'EXTEND'
            sep = nt.nodes.new('ShaderNodeSeparateColor')
            nt.links.new(mn.outputs['Color'], sep.inputs['Color'])
            nt.links.new(sep.outputs['Green'], bsdf.inputs['Roughness'])
            nt.links.new(sep.outputs['Blue'], bsdf.inputs['Metallic'])
        else:
            bsdf.inputs['Roughness'].default_value = SETFILL[name]['rough']
            bsdf.inputs['Metallic'].default_value = SETFILL[name]['metal']
        MATS[name] = m

    def to_b(V):
        V = np.asarray(V, float)
        return np.stack([V[:, 0], -V[:, 2], V[:, 1]], 1)

    def mesh_of(name, bufs, smooth_deg):
        names = sorted(bufs)
        verts, faces, uvs, mids = [], [], [], []
        base = 0
        for mi, k in enumerate(names):
            b = bufs[k]
            if not b.F:
                continue
            V = np.concatenate(b.V)
            verts.append(V)
            for f, u in zip(b.F, b.U):
                faces.append([base + i for i in f])
                uvs.append(u)
                mids.append(mi)
            base += len(V)
        V = to_b(np.concatenate(verts))
        me = bpy.data.meshes.new(name)
        me.from_pydata(V.tolist(), [], faces)
        uvl = me.uv_layers.new(name='UVMap')
        uvl.data.foreach_set('uv', np.concatenate(uvs).astype(np.float32).ravel())
        me.polygons.foreach_set('material_index', np.array(mids, np.int32))
        for k in names:
            me.materials.append(MATS[k])
        me.update()
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
        bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-7)
        bm.to_mesh(me)
        bm.free()
        me.shade_smooth()
        if hasattr(me, 'set_sharp_from_angle'):
            me.set_sharp_from_angle(angle=math.radians(smooth_deg))
        return me

    col = bpy.context.scene.collection
    tris = {}
    for d in B.OBJS:
        me = mesh_of(d['name'], d['bufs'], 30 if d['extras'].get('role') in ('set', 'far') else 40)
        ob = bpy.data.objects.new(d['name'], me)
        col.objects.link(ob)
        ob.location = Vector(to_b([d['pos']])[0])
        for k, v in d['extras'].items():
            ob[k] = v
        tris[d['name']] = U.tri_count(d['bufs'])
    for e in B.EMPT:
        ob = bpy.data.objects.new(e['name'], None)
        col.objects.link(ob)
        for k, v in e['extras'].items():
            ob[k] = v
    os.makedirs(os.path.dirname(out), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_extras=True, export_lights=False, export_cameras=False,
                              export_animations=False, export_apply=False, export_image_format='AUTO', export_materials='EXPORT')
    return tris


def main():
    t0 = time.time()
    paint_all()
    setfill('ashlar', tex_ashlar())
    setfill('sand', tex_sand(), rough=0.97)
    setfill('relief', tex_relief(), ppm=448 / PYL['ph'])
    setfill('colm', tex_column(int(2 * math.pi * 0.58 * 64), 176), ppm=64)
    setfill('frieze', tex_frieze(), ppm=24 / FRIEZE_H)
    setfill('wipe', tex_wipe(*WIPE_T), ppm=WIPE_T[0], rough=0.6, alpha=True)
    tmp = tempfile.mkdtemp(prefix='menuset_tex_')
    try:
        tex = U.write_textures(tmp)
        for nm, f in SETFILL.items():
            p = os.path.join(tmp, nm + '.png')
            Image.fromarray(np.asarray(f['img'], np.uint8)).save(p, optimize=True)
            tex[nm] = p
        if '--tex' in sys.argv:
            d = sys.argv[sys.argv.index('--tex') + 1]
            os.makedirs(d, exist_ok=True)
            for nm, p in tex.items():
                if isinstance(p, str):
                    shutil.copy(p, os.path.join(d, os.path.basename(p)))
        build()
        tris = assemble(tex, OUT)
        print('pieces:', len(B.OBJS), 'tris:', sum(tris.values()), 'atlas rows', U._SH['y'] + U._SH['rowh'])
        print('heaviest:', sorted(tris.items(), key=lambda kv: -kv[1])[:10])
        print('wrote', OUT, '%.2f MB' % (os.path.getsize(OUT) / 1e6), '%.1fs' % (time.time() - t0))
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == '__main__':
    main()
