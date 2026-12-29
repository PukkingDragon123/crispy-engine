#!/usr/bin/env python3.13
"""THE UI KIT (dustUP): every frame, plank, plaque and fitting of the game's UI, carved headless in Blender
and exported as one glTF of named pieces (src/game/ui/kit/UiKit.ts reads it by those names).

  python3.13 tools/blender/ui_kit.py                  -> public/models/ui/ui_kit.glb
  python3.13 tools/blender/ui_kit.py --tex-only DIR   -> just the pixel-art textures (for a look)
  python3.13 tools/blender/ui_kit.py --sheet PNG      -> also render a contact sheet of the kit (Cycles, CPU)

Needs the pip Blender wheel for Python 3.13 (bpy==5.3.1), numpy and Pillow; reuses the noise, hieroglyph
masks and geometry kit of tools/blender/bazaar_set.py.

The pieces (kit metres, x right, y up, the face toward +z; one node each):
  pw_corner, pw_edge_0..2, pw_fill      carved walnut frame: a moulding stepped three times (a worn bead, a flat
                                        with a row of forged nail heads, a bead and gilt fillet), carved corner
                                        blocks (a turned rosette, C-scrolls along both arms, brass pins), a
                                        leather strap wrapped round one edge; parchment inset
  pw_title                              the wood frame's brass title plate (engraved border, two screws)
  ps_corner, ps_edge_[b_|l_|r_]0..2, ps_fill   Egyptian gilt stone: a gilt rope torus, a deep band of sunk-relief
                                        hieroglyphs (carved per side so every sign stands upright), stone ribs
                                        set with gems; lotus-capital pilaster corners (a fluted shaft, an inlaid
                                        collar, lapis, carnelian and turquoise petals); papyrus inset
  ps_crest                              a winged sun for the stone frame's top centre (uraei, four feather rows)
      (9-slice: a corner is the top-left one, mirrored for the others; an edge is a top-edge segment
       S long, mirrored for the bottom and rotated for the sides; the fill is 1 x 1 and its UVs scale with it,
       though UiKit.ts rebuilds it at size with a burnt edge, as burn_fill here does)
  btn_<idle|hover|press>_l, _m_0..1, _tip  a pine plank button (3-slice) with a carved, walnut-stained letter bed,
                                        forged fittings (a ferrule, a fleur-de-lis finial, a band; brass, a gilt
                                        inlay and ember-glowing edges when hovered, darker and dusty when
                                        pressed); _tip is an arrow end with an iron shoe
  rib_l, rib_m_0..1                     a red ribbon banner with gold cord hems and a swallowtail (3-slice)
  plq_l, plq_m_0..1                     a title plaque: dark walnut, gilt beads, gilt scroll volutes (3-slice)
  tarot_frame                           the hero card frame: a double filigree border (a gilt wire vine with curls,
                                        a lapis channel set with carnelians), an arched top under a winged sun
                                        (the number's well, a stepped sun-stone), four suit seals cut square
                                        with stepped corners (wedjat eye, scarab, ankh, revolver cylinder),
                                        mid-side lozenges, a raised cartouche nameplate
  medallion, coin_rim                   an icon seal (rope rim, studs, enamel well) and a studded rim, both cut to a
                                        chamfered square (no round UI)
  sld_l, sld_m_0..1, sld_lever          a slotted plank with a brass rod, and a brass lever with a turned grip
  tgl_frame, tgl_cyl                    a hexagonal revolver-cylinder toggle under a stepped hood: three chambers
                                        loaded, three empty
  tip_l, tip_m_0..1, tip_tack           a torn paper tooltip slip and its brass tack
  div_gilt_m_0..1, div_gilt_mid, div_gilt_end, div_rope_m_0..1, div_rope_end   dividers
  gl_<code>, go_<code>                  Alagard letterforms, extruded and bevelled (extras: adv), and their flat
                                        ink outlines
  logo                                  the "dustUP" logo: gilt and enamel letters on a walnut silhouette board
                                        on an iron backing
  ld_track, ld_band_lit, ld_sand        the loading screen's cartouche track (lapis sign register and channel, gilt
                                        rope, lotus capitals, stepped obelisk tips, the tie-bar knot), its register
                                        with the signs blazing, and the glowing sand heaped in its channel
  cart_l, cart_m_0..1                   a slim lapis cartouche tab for the run HUD's notes: gilt ropes, banded collars,
                                        stepped obelisk tips (3-slice)
  kit_meta                              an empty whose extras hold the kit's dimensions (JSON)
Textures are crisp, limited-palette pixel art at 256 texels a metre (ink lines, hatching in the hollows,
worn highlights), nearest-filtered, one atlas plus a metal / roughness map and an emissive map (the ember
edges), and two tiling insets.
"""
import sys, os, math, argparse, time, json

import numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bazaar_set as B  # noqa: E402
from bazaar_set import hsh, vn, fbm, ramp, hexc, loft, emit, at, obj, empty, lathe, face_normal  # noqa: E402

ROOT = B.ROOT
FONT = B.FONT
OUT = os.path.join(ROOT, 'public', 'models', 'ui', 'ui_kit.glb')
D = 256  # texels a metre on every kit surface

# =============================================================================== palettes
INK = hexc(0x1a0e08)
WAL = ramp(0x1c0e07, 0x3a2112, 0x58351c, 0x784b27, 0x986432, 0xb88244, 0xd6a35e)
PINE = ramp(0x2a170c, 0x5c3b20, 0x8a5e34, 0xae7e48, 0xcc9c60, 0xe4ba7c, 0xf6d8a0)
IRON = ramp(0x0e0e12, 0x1c1c22, 0x2c2c34, 0x404048, 0x585862, 0x787882, 0xa2a2aa)
BRASS = ramp(0x2a1806, 0x5a3a10, 0x8a601c, 0xb8862c, 0xdcaa40, 0xf2cc66, 0xfff0b0)
GILT = ramp(0x3a1c06, 0x7a4a10, 0xb0781c, 0xdaa42e, 0xf4c84a, 0xffe27e, 0xfff8d6)
BOLE = hexc(0x8a2c18)
RUST = ramp(0x4a200e, 0x7a3a1a, 0xa05a2a)
SAND = ramp(0x3a2614, 0x6a4a2c, 0x8e6a44, 0xb08c5c, 0xcca874, 0xe2c494, 0xf4e0bc)
RED = ramp(0x2a0608, 0x5a0e10, 0x861a18, 0xaa2a22, 0xcc4430, 0xe46a48, 0xf89a70)
LAPIS = ramp(0x080c22, 0x121c44, 0x1c2e6a, 0x2a4690, 0x4064b4, 0x6a8cd0, 0x9ab4e6)
PARCH = ramp(0x8a6a44, 0xb89a6c, 0xd2b688, 0xe2caa0, 0xecd8b2, 0xf5e6c8, 0xfcf2de)
ROPE = ramp(0x2e1e0e, 0x5a4024, 0x7e6036, 0x9c7c4a, 0xbc9a60, 0xd6b87c, 0xeed49c)
CARN = ramp(0x2a0804, 0x561608, 0x822810, 0xac3e18, 0xd25e26, 0xec8640, 0xffb878)
TURQ = ramp(0x06241e, 0x0e4a3c, 0x1a6e58, 0x2a9478, 0x46b496, 0x74d0b4, 0xa8e8d2)
ONYX = ramp(0x040408, 0x0a0c14, 0x141a28, 0x22304a, 0x34507a, 0x5478a8, 0x86a8d4)
IVORY = ramp(0x5a4c38, 0x8a7a5e, 0xb4a484, 0xd2c4a4, 0xe6dcc2, 0xf2ead6, 0xfcf8ec)
LEATH = ramp(0x120804, 0x24120a, 0x3a1e10, 0x542c18, 0x6e3e22, 0x8a5430, 0xa86e42)
# the ember glow (the emissive atlas): off, a dull coal, a red glow, orange, a hot yellow core
EMBER = np.array([[0, 0, 0], [96, 14, 2], [176, 34, 6], [236, 72, 12], [255, 124, 32]], np.uint8)
PIGS = [p for p in B.PIGS if p is not None]

# material classes -> (roughness, metalness)
WOOD, IRONC, BRASSC, GILTC, STONE, CLOTH, PAPER, ENAMEL, DARK, LEATHC = range(10)
RM = {WOOD: (0.8, 0.0), IRONC: (0.48, 0.85), BRASSC: (0.3, 1.0), GILTC: (0.22, 1.0), STONE: (0.92, 0.0), CLOTH: (0.95, 0.0),
      PAPER: (0.9, 0.0), ENAMEL: (0.26, 0.0), DARK: (0.7, 0.0), LEATHC: (0.62, 0.0)}


def grid(w, h):
    ty, tx = np.mgrid[0:h, 0:w]
    return tx, ty


def pal(P, t):
    return P[np.clip(t, 0, len(P) - 1)]


# =============================================================================== the atlas
AW, AH = 1024, 1024
ATL = np.zeros((AH, AW, 3), np.uint8)
ATL[:] = (96, 64, 40)
AMR = np.zeros((AH, AW, 3), np.uint8)
AMR[..., 1] = 205
AGL = np.zeros((AH, AW, 3), np.uint8)  # the emissive atlas: black but for the hover planks' ember edges
REG = {}
PAD = 2
_SH = dict(x=0, y=0, rowh=0)


def alloc(w, h):
    s = _SH
    if s['x'] + w + 2 * PAD > AW:
        s['x'], s['y'], s['rowh'] = 0, s['y'] + s['rowh'], 0
    x0, y0 = s['x'] + PAD, s['y'] + PAD
    if y0 + h + PAD > AH:
        raise RuntimeError('ui kit atlas is full')
    s['x'] += w + 2 * PAD
    s['rowh'] = max(s['rowh'], h + 2 * PAD)
    return x0, y0


def put(key, rgb, cls, kind='rect', glow=None):
    """a painted region (rows v-up: row 0 is v = 0); a 'tile' is stored 2 x 2 so a face up to a tile wide fits;
    glow: an emissive image the same size (ember edges)"""
    rgb = np.asarray(rgb, np.uint8)
    cls = np.asarray(cls, np.int64)
    th, tw = rgb.shape[:2]
    if glow is not None:
        glow = np.asarray(glow, np.uint8)
    if kind == 'tile':
        rgb, cls = np.tile(rgb, (2, 2, 1)), np.tile(cls, (2, 2))
        if glow is not None:
            glow = np.tile(glow, (2, 2, 1))
    h, w = rgb.shape[:2]
    x0, y0 = alloc(w, h)
    rough = np.array([RM[i][0] for i in range(len(RM))])[cls]
    metal = np.array([RM[i][1] for i in range(len(RM))])[cls]
    sl = (slice(y0 - PAD, y0 + h + PAD), slice(x0 - PAD, x0 + w + PAD))
    ATL[sl] = np.pad(rgb[::-1], ((PAD, PAD), (PAD, PAD), (0, 0)), mode='edge')
    AMR[sl + (1,)] = np.pad((rough[::-1] * 255).astype(np.uint8), PAD, mode='edge')
    AMR[sl + (2,)] = np.pad((metal[::-1] * 255).astype(np.uint8), PAD, mode='edge')
    if glow is not None:
        AGL[sl] = np.pad(glow[::-1], ((PAD, PAD), (PAD, PAD), (0, 0)), mode='edge')
    REG[key] = dict(x0=x0, y0=y0, w=tw, h=th, H=h, kind=kind)


FILLS = {}  # name -> (rgb image, size texels)


def uvc(mp, um, vm, fidx, nf):
    """metres on a surface -> atlas UVs (patched into bazaar_set's buffers)"""
    if mp.kind == 'rep':
        S = FILLS[mp.mat][1]
        return um * D / S, vm * D / S
    r = REG[mp.key]
    d = D * mp.k
    tx = (um + mp.off[0]) * d
    ty = (vm + mp.off[1]) * d
    if r['kind'] == 'tile':
        mnx = np.full(nf, 1e9)
        mny = np.full(nf, 1e9)
        np.minimum.at(mnx, fidx, tx)
        np.minimum.at(mny, fidx, ty)
        tx = np.clip(tx - np.floor(mnx / r['w'])[fidx] * r['w'], 0.25, 2 * r['w'] - 0.25)
        ty = np.clip(ty - np.floor(mny / r['h'])[fidx] * r['h'], 0.25, 2 * r['h'] - 0.25)
    else:
        tx = np.clip(tx, 0.25, r['w'] - 0.25)
        ty = np.clip(ty, 0.25, r['h'] - 0.25)
    return (r['x0'] + tx) / AW, 1 - (r['y0'] + r['H'] - ty) / AH


B.uv_convert = uvc


def K(key, off=(0.0, 0.0), ds=False, k=1.0):
    """map onto a kit region (ds: the double-sided material, for cloth and paper)"""
    return B.Mp('kit_ds' if ds else 'kit', 'r', key, off, k)


def FILL(name):
    return B.Mp(name, 'rep')


# =============================================================================== painters
def grain(tx, ty, seed, W=None):
    """wood grain running along u: streaks, wavy dark lines, flecks (tone offsets)"""
    s = fbm(tx * 0.25, ty, 4, seed, 3, W=(W * 0.25 if W else None))
    w = fbm(tx * 0.125, ty * 0.5, 4, seed + 5, 2, W=(W * 0.125 if W else None))
    line = ((ty + w * 6.0) % 3.7) < 0.85
    t = (s > 0.62).astype(int) - (s < 0.36).astype(int) - line.astype(int)
    t += (hsh(tx % (W or 100000), ty, seed + 9) < 0.012).astype(int)
    return t


def pt_metal(T, seed, kind):
    tx, ty = grid(T, T)
    P = dict(iron=IRON, brass=BRASS, gilt=GILT)[kind]
    n = fbm(tx, ty, 8, seed, 3, T, T)
    t = 3 + (n > 0.58).astype(int) - (n < 0.4).astype(int)
    if kind == 'iron':
        # hammer dimples on a jittered grid
        cx, cy = tx // 8, ty // 8
        jx = 2 + (hsh(cx % (T // 8), cy % (T // 8), seed + 1) * 4).astype(int)
        jy = 2 + (hsh(cx % (T // 8), cy % (T // 8), seed + 2) * 4).astype(int)
        d = np.hypot(tx % 8 - jx, ty % 8 - jy)
        t += (d < 1.3).astype(int) - ((d >= 1.3) & (d < 2.4) & (ty % 8 > jy)).astype(int)
    else:
        st = (((tx * 2 + ty) % 13) == 0) & (vn(tx, ty, 8, 8, seed + 3, T, T) > 0.5)
        t += st.astype(int) * 2
        t += (((tx * 2 + ty) % 13) == 1).astype(int) * (vn(tx, ty, 8, 8, seed + 3, T, T) > 0.5)
    t -= (hsh(tx, ty, seed + 4) < 0.03).astype(int) * 2
    rgb = pal(P, np.clip(t, 1, 6))
    cls = np.full((T, T), dict(iron=IRONC, brass=BRASSC, gilt=GILTC)[kind])
    if kind == 'iron':
        r = fbm(tx, ty, 6, seed + 5, 3, T, T) > 0.68
        rgb[r] = RUST[(hsh(tx, ty, seed + 6) * 2.99).astype(int)][r]
        cls[r] = DARK
    elif kind == 'brass':
        p = fbm(tx, ty, 6, seed + 5, 3, T, T) > 0.72
        rgb[p] = ramp(0x2e5a4a, 0x4a8070)[(hsh(tx, ty, seed + 6) * 1.99).astype(int)][p]
        cls[p] = DARK
    else:
        b = fbm(tx, ty, 5, seed + 5, 3, T, T) > 0.74
        rgb[b] = BOLE
        cls[b] = DARK
    return rgb, cls


def pt_wood(T, seed, P=WAL, end=False, base=3):
    tx, ty = grid(T, T)
    if end:
        d = np.hypot(tx - T * 0.3, ty + T * 0.6)
        t = base + (((d + fbm(tx, ty, 6, seed, 2, T, T) * 3) % 3.2) < 0.9).astype(int) * -1
        t += (hsh(tx, ty, seed) < 0.05).astype(int)
        cr = (np.abs(tx - T * 0.5 - (ty * 0.2)) < 0.6) & (ty > T * 0.3)
        t[cr] = 0
    else:
        t = base + grain(tx, ty, seed, T)
    return pal(P, t), np.full((T, T), WOOD)


def pt_stone(T, seed, P=SAND):
    tx, ty = grid(T, T)
    n = fbm(tx, ty, 8, seed, 3, T, T)
    t = 4 + (n > 0.6).astype(int) - (n < 0.38).astype(int)
    ch = (((tx + ty * 2) % 7) == 0) & (vn(tx, ty, 6, 6, seed + 1, T, T) > 0.55)
    t -= ch.astype(int)
    t -= (hsh(tx, ty, seed + 2) < 0.04).astype(int) * 2
    return pal(P, t), np.full((T, T), STONE)


def pt_rope(T, seed, P=ROPE):
    tx, ty = grid(T, T)
    ph = (tx + ty) % 8
    t = np.choose(ph, [0, 5, 4, 4, 4, 3, 3, 2])
    t += (hsh(tx, ty, seed) < 0.1).astype(int) - (hsh(tx, ty, seed + 1) < 0.08).astype(int)
    t[ph == 0] = 0
    return pal(P, t), np.full((T, T), CLOTH)


def pt_enamel(T, seed, P):
    tx, ty = grid(T, T)
    n = fbm(tx, ty, 8, seed, 3, T, T)
    t = 3 + (n > 0.6).astype(int) - (n < 0.36).astype(int)
    # a fine crackle in the glaze
    c = np.abs(vn(tx, ty, 6, 6, seed + 1, T, T) - 0.5) < 0.025
    t[c] = 1
    t += (hsh(tx, ty, seed + 2) < 0.015).astype(int) * 2
    return pal(P, t), np.full((T, T), ENAMEL)


def bands_of(prof, closed=False):
    """[((s, z), kind)] -> [(t0, t1, kind)] in texels along the profile"""
    pts = [np.array(p) for p, _ in prof]
    kinds = [k for _, k in prof]
    if closed:
        pts.append(pts[0])
        kinds = kinds + [None]
    out, v = [], 0.0
    for i in range(len(pts) - 1):
        L = float(np.linalg.norm(pts[i + 1] - pts[i])) * D
        out.append((int(round(v)), int(round(v + L)), kinds[i]))
        v += L
    return out


def pt_molding(L, bands, seed, P=WAL, tileW=None, notch=16):
    """a carved wooden moulding: across v its profile's faces (side, lip, groove, bead, gilt fillet, inner)"""
    h = max(b[1] for b in bands)
    tx, ty = grid(L, h)
    t = 3 + grain(tx, ty, seed, tileW)
    cls = np.full((h, L), WOOD)
    gold = np.zeros((h, L), bool)
    for a, b, kind in bands:
        if b <= a:
            continue
        m = (ty >= a) & (ty < b)
        r = ty - a
        if kind == 'side':
            t[m] -= 1
            t[m & (r == 0)] = 0
        elif kind == 'cham':
            t[m] += 1
        elif kind == 'lip':
            t[m] += 1
            wear = fbm(tx, ty, 6, seed + 3, 2, W=tileW) > 0.55
            t[m & wear] += 1
        elif kind == 'lipd':
            pass
        elif kind == 'riser':
            t[m] = 1
            t[m & (r == 0)] = 0
        elif kind == 'flat':
            t[m & (hsh(tx, ty, seed + 4) < 0.08)] += 1
        elif kind == 'groove':
            t[m] = 1
            t[m & (((tx + ty) % 3) == 0)] = 0
            t[m & ((r == 0) | (ty == b - 1))] = 0
        elif kind == 'bead':
            t[m] += 1
            k = tx % notch
            t[m & (k == 0)] = 1
            t[m & (k == 1)] = 5
        elif kind == 'beadd':
            k = tx % notch
            t[m & (k == 0)] = 1
        elif kind == 'gilt':
            gold |= m
        elif kind == 'inner':
            t[m] -= 2
    # chips knocked out of the lip: a bright scar with a dark lower lip
    for a, b, kind in bands:
        if kind != 'lip':
            continue
        rng = np.random.default_rng(seed)
        for _ in range(max(1, L // 40)):
            x = int(rng.integers(2, L - 4))
            y = int(rng.integers(a, max(a + 1, b)))
            t[y:y + 1, x:x + 3] = 6
            if y - 1 >= 0:
                t[y - 1, x:x + 3] = 1
    rgb = pal(P, t)
    if gold.any():
        g = 4 + (((tx + ty * 2) % 9) == 0).astype(int) * 2 - (hsh(tx, ty, seed + 7) < 0.1).astype(int)
        rgb[gold] = pal(GILT, g)[gold]
        bl = gold & (hsh(tx, ty, seed + 8) < 0.06)
        rgb[bl] = BOLE
        cls[gold] = GILTC
    return rgb, cls


def glyph_patch(nm, gh, gw):
    """one sunk-relief sign, upright: pigment inside, a two-pixel shadow under its top and left rims (light from the
    upper left), its lower and right rims lit, the inner ink lines; returns (rgb, mask)"""
    F, Lm = B.glyph(nm, h=gh, w=gw)
    h_, w_ = F.shape
    P = B.PIGS[B.GCOL.get(nm, 1)]
    img = np.zeros((h_, w_, 3), np.uint8)
    img[F] = P[1]
    zr, zc = np.zeros((1, w_), bool), np.zeros((h_, 1), bool)
    up1 = F & ~np.vstack([zr, F[:-1]])
    up2 = F & ~np.vstack([zr, zr, F[:-2]]) & ~up1
    lf = F & ~np.hstack([zc, F[:, :-1]])
    lo = F & ~np.vstack([F[1:], zr])
    rt = F & ~np.hstack([F[:, 1:], zc])
    img[up2] = P[0]
    img[lf] = SAND[1]
    img[up1] = SAND[0]
    img[rt & ~up1] = SAND[5]
    img[lo & ~lf] = SAND[6]
    img[Lm & ~up1 & ~lo & ~lf] = INK
    return img, F


def orient_patch(img, F, orient):
    """turn an upright sign for an edge: 't' top (as painted), 'b' bottom (mirrored in y by the frame), 'l' / 'r' the
    sides (rotated a quarter turn by the frame), so every sign stands upright and unmirrored on screen"""
    if orient == 'b':
        return img[::-1], F[::-1]
    if orient == 'l':
        return img[::-1].transpose(1, 0, 2), F[::-1].T
    if orient == 'r':
        return img[:, ::-1].transpose(1, 0, 2), F[:, ::-1].T
    return img, F


def pt_hiero(L, bands, seed, names, orient='t'):
    """the stone band: a gilt rope torus, a deep cavetto, sunk-relief hieroglyphs in faded pigment, a gilt bead"""
    h = max(b[1] for b in bands)
    tx, ty = grid(L, h)
    n = fbm(tx, ty, 8, seed, 3, W=L)
    t = 4 + (n > 0.62).astype(int) - (n < 0.36).astype(int)
    t -= (hsh(tx, ty, seed + 2) < 0.03).astype(int)
    rgb = pal(SAND, t)
    cls = np.full((h, L), STONE)
    for a, b, kind in bands:
        if b <= a:
            continue
        m = (ty >= a) & (ty < b)
        r = ty - a
        if kind in ('torus', 'gbead'):
            ph = (tx + r * 2) % 8 if kind == 'torus' else (tx % 6)
            g = np.choose(ph, [1, 6, 5, 5, 4, 4, 3, 2]) if kind == 'torus' else np.choose(ph, [2, 5, 6, 5, 4, 3])
            rgb[m] = pal(GILT, g)[m]
            cls[m] = GILTC
            bl = m & (hsh(tx, ty, seed + 5) < 0.05)
            rgb[bl] = BOLE
        elif kind in ('scav', 'sin', 'sside'):
            rgb[m] = pal(SAND, t - 2)[m]
            if kind == 'scav':
                rgb[m & (((tx + ty) % 2) == 0)] = SAND[0]
        elif kind == 'band':
            # the sunk floor: a shade under each wall, register lines, then the signs
            rgb[m] = pal(SAND, t - 1)[m]
            rgb[m & ((r == 0) | (ty == b - 1))] = SAND[1]
            hb = b - a
            gh = hb - 5
            x = 4
            k = 0
            rng = np.random.default_rng(seed)
            while True:
                nm = names[(k + seed) % len(names)]
                img, F = orient_patch(*(glyph_patch(nm, gh, gh + 2) if orient in ('t', 'b') else glyph_patch(nm, gh, gh)), orient)
                ph_, pw_ = F.shape
                if x + pw_ > L - 3:
                    break
                y0 = a + (hb - ph_) // 2
                sub = (slice(y0, y0 + ph_), slice(x, x + pw_))
                region = rgb[sub]
                region[F] = img[F]
                rgb[sub] = region
                x += pw_ + 3 + int(rng.integers(0, 2))
                k += 1
    return rgb, cls


def outline_mask(w, h, poly_tex, width=1):
    """a polygon outline rasterised into a v-up (h, w) mask (poly in texels, v up)"""
    im = Image.new('L', (w, h), 0)
    pts = [(float(x), float(h - 1 - y)) for x, y in poly_tex]
    ImageDraw.Draw(im).line(pts + [pts[0]], fill=255, width=width)
    return (np.asarray(im) > 0)[::-1]


def poly_mask(w, h, poly_tex):
    im = Image.new('L', (w, h), 0)
    pts = [(float(x), float(h - 1 - y)) for x, y in poly_tex]
    ImageDraw.Draw(im).polygon(pts, fill=255)
    return (np.asarray(im) > 0)[::-1]


STATE_TONE = dict(idle=0, hover=1, press=-1)


def plank_face(tx, ty, seed, state, W=None, knot=False):
    """the pine face of a button (tone indices)"""
    t = 3 + STATE_TONE[state] + grain(tx, ty, seed, W)
    if knot:
        cx, cy = 22, 8
        d = np.hypot((tx - cx) * 0.6, ty - cy)
        t[d < 3.4] = 1 + STATE_TONE[state]
        t[(d >= 3.4) & (d < 4.6)] = 2 + STATE_TONE[state]
        t[d < 1.2] = 0
    if state == 'press':
        dust = fbm(tx, ty, 5, seed + 11, 2, W=W) > 0.66
        t[dust] += 1
    return t


def ember_of(level, tx, ty, seed):
    """ember glow levels (0..4) flickered per texel -> rgb"""
    lv = np.clip(level - (hsh(tx, ty, seed + 31) < 0.28).astype(int) + (hsh(tx, ty, seed + 32) < 0.08).astype(int) * (level > 0), 0, 4)
    return EMBER[lv]


def pt_plank(L, bands, seed, state, knot=False):
    """the plank's loop: top, chamfer, face, the carved letter bed (a dark-stained walnut channel under the label),
    face, chamfer, underside, back. Hovered: a gilt inlay frames the bed and the chamfers glow like embers."""
    h = max(b[1] for b in bands)
    tx, ty = grid(L, h)
    t = plank_face(tx, ty, seed, state, L, knot)
    cls = np.full((h, L), WOOD)
    gold = np.zeros((h, L), bool)
    lvl = np.zeros((h, L), int)
    bed = np.zeros((h, L), bool)
    bedr = np.zeros((h, L), int)
    for a, b, kind in bands:
        m = (ty >= a) & (ty < b)
        r = ty - a
        if kind in ('top', 'bot'):
            t[m] -= 1
            if state == 'hover':
                # the edges char where the embers eat in
                e = m & ((r <= 1) if kind == 'bot' else (ty >= b - 2))
                t[e] = 0
                lvl[e] = 2
        elif kind == 'chamH':
            t[m] += 2
            if state == 'hover':
                t[m] = 0
                lvl[m] = 3
                lvl[m & (ty == b - 1)] = 4
        elif kind == 'chamL':
            t[m] -= 1
            if state == 'hover':
                t[m] = 0
                lvl[m] = 3
                lvl[m & (r == 0)] = 4
        elif kind in ('back', 'backc'):
            t[m] = 1
        elif kind == 'face':
            for k in range(2):
                x = int(hsh(seed, k + a, 3) * (L - 6)) + 3
                t[(ty == a + 1) & (tx == x)] = 0
        elif kind == 'bedw':
            t[m] = 1
            t[m & (r == 0)] = 6 if state != 'press' else 5
        elif kind == 'bedw2':
            t[m] = 5
            t[m & (ty == b - 1)] = 6
        elif kind == 'bed':
            bed |= m
            bedr[m] = r[m]
    # the gilt inlay round the bed (hover): the face rows that meet its walls
    if state == 'hover':
        for a, b, kind in bands:
            if kind == 'bedw':
                gold |= ty == a - 1
            elif kind == 'bedw2':
                gold |= ty == b
    rgb = pal(PINE, t)
    # the bed: walnut stain, a shadow under the upper wall, faint gouge marks along it
    bt = 2 + grain(tx, ty, seed + 40, L) - (bedr == 0).astype(int) * 2 + (((tx + bedr * 3) % 11) == 0).astype(int)
    if state == 'press':
        bt -= 1
    rgb[bed] = pal(WAL, bt)[bed]
    if gold.any():
        rgb[gold] = pal(GILT, 5 + (tx % 5 == 0).astype(int))[gold]
        cls[gold] = GILTC
    glow = ember_of(lvl, tx, ty, seed) if state == 'hover' else None
    return rgb, cls, glow


def pt_front(w, h, seed, state, poly, groove_in, P=PINE, W=None):
    """a front face cut to a polygon (texels, v up): pine with the border groove following its outline (hovered:
    the groove gilt and the cut edge glowing like an ember)"""
    tx, ty = grid(w, h)
    t = plank_face(tx, ty, seed, state, W)

    def groove(d):
        # the border groove follows the cut edge and stays open where the cap meets the plank (the closing edge)
        P = np.asarray(poly, float)
        if signed_area(P) < 0:
            P = P[::-1]
        off = offset_poly(P, d)
        off[0][0], off[-1][0] = P[0][0], P[-1][0]
        im = Image.new('L', (w, h), 0)
        ImageDraw.Draw(im).line([(float(x), float(h - 1 - y)) for x, y in off], fill=255, width=1)
        return (np.asarray(im) > 0)[::-1]
    gl = groove(groove_in)
    hl = groove(groove_in + 1)
    t[hl & ~gl] += 2
    t[gl] = 0
    if state == 'hover':
        t[groove(0.6) | groove(1.6)] = 0
    rgb = pal(P, t)
    cls = np.full((h, w), WOOD)
    glow = None
    if state == 'hover':
        rgb[gl] = GILT[5]
        cls[gl] = GILTC
        lvl = np.zeros((h, w), int)
        lvl[groove(0.6)] = 4
        lvl[groove(1.6) & (lvl == 0)] = 3
        lvl[groove(2.6) & (lvl == 0)] = 1
        glow = ember_of(lvl, tx, ty, seed)
    return rgb, cls, glow


def offset_tex(poly, d):
    P = np.asarray(poly, float)
    if signed_area(P) < 0:
        P = P[::-1]
    return offset_poly(P, d)


def pt_ribbon(L, h, seed):
    tx, ty = grid(L, h)
    t = 3 + ((tx + ty) % 2 == 0).astype(int) * 0 + (fbm(tx * 0.5, ty, 6, seed, 2, W=L * 0.5) > 0.6).astype(int)
    # folds: soft bands of shade along u
    f = np.sin((tx / L) * 2 * math.pi * 2 + 0.6)
    t += (f > 0.55).astype(int) - (f < -0.55).astype(int)
    t -= ((tx + ty) % 2 == 0).astype(int) * (hsh(tx, ty, seed) < 0.3)
    rgb = pal(RED, t)
    cls = np.full((h, L), CLOTH)
    # gold hem stripes with an ink line inside
    for r in (2, 3, h - 4, h - 3):
        rgb[ty == r] = GILT[5 if r in (2, h - 4) else 4]
        cls[ty == r] = GILTC
    rgb[(ty == 4) | (ty == h - 5)] = RED[0]
    rgb[(ty == 0) | (ty == h - 1)] = RED[1]
    return rgb, cls


def pt_paper(w, h, seed, W=None):
    tx, ty = grid(w, h)
    n = fbm(tx, ty, 10, seed, 3, W=W)
    t = 5 + (n > 0.62).astype(int) - (n < 0.36).astype(int)
    fib = (vn(tx * 0.2, ty, 2, 1, seed + 1, W=(W * 0.2 if W else None)) > 0.82)
    t -= fib.astype(int)
    t -= (hsh(tx, ty, seed + 2) < 0.012).astype(int) * 2
    # foxing
    fx = fbm(tx, ty, 4, seed + 3, 2, W=W) > 0.76
    t[fx] = 3
    return pal(PARCH, t), np.full((h, w), PAPER)


def pt_fill_parch(S, seed):
    """a calm, bright parchment: soft two-tone mottling, hair fibres, a few foxing specks (tiles S x S)"""
    tx, ty = grid(S, S)
    n = fbm(tx, ty, 64, seed, 4, S, S)
    t = 5 - (n < 0.4).astype(int) + (n > 0.66).astype(int)
    fine = fbm(tx, ty, 6, seed + 5, 2, S, S)
    t -= ((fine < 0.3) & (n < 0.5)).astype(int)
    fib = (vn(tx * 0.2, ty, 2, 1, seed + 1, S * 0.2, S) > 0.9) & (hsh(tx // 7, ty, seed + 6) < 0.5)
    t -= fib.astype(int)
    t -= (hsh(tx, ty, seed + 2) < 0.006).astype(int)
    fox = (fbm(tx, ty, 5, seed + 3, 2, S, S) > 0.78) & (hsh(tx, ty, seed + 7) < 0.6)
    t[fox] = 3
    return pal(PARCH, np.clip(t, 3, 6))


def pt_fill_papyrus(S, seed):
    """papyrus: wide pith strips laid side by side (soft tone steps), long fibre lines along them, a few dark knots"""
    tx, ty = grid(S, S)
    strip = (hsh(tx // 24, 0, seed) * 3).astype(int)  # S is a multiple of 24 texels
    t = 3 + (strip > 0).astype(int) + (strip > 1).astype(int) * ((tx + ty) % 2)
    fib = vn(tx, ty * 0.15, 1, 2, seed + 1, S, S * 0.15) > 0.8
    t[fib] -= 1
    t[(vn(tx, ty * 0.15, 1, 2, seed + 2, S, S * 0.15) > 0.86)] += 1
    t[(tx % 24) == 0] -= 1
    t -= (hsh(tx, ty, seed + 4) < 0.006).astype(int) * 2
    P = ramp(0x7a6236, 0xa08650, 0xbea064, 0xd2b678, 0xe2c88e, 0xeed8a4, 0xf8e8c0)
    return pal(P, np.clip(t, 1, 6))


def pt_filigree(L, bands, seed):
    """the tarot border round its profile: a gilt rope, a dark step, a filigree band (scrolls engraved on a darker
    gilt ground, a 3D wire vine lies over it), a bead row, a deep lapis channel, an inner gilt rope"""
    h = max(b[1] for b in bands)
    tx, ty = grid(L, h)
    t = 3 + (fbm(tx, ty, 6, seed, 2) > 0.6).astype(int)
    rgb = np.zeros((h, L, 3), np.uint8)
    cls = np.full((h, L), GILTC)
    for a, b, kind in bands:
        m = (ty >= a) & (ty < b)
        r = ty - a
        if kind == 'out':
            t[m] = 2
            t[m & (r == 0)] = 0
        elif kind == 'rope':
            t[m] = np.choose((tx + r * 2) % 8, [1, 6, 5, 5, 4, 4, 3, 2])[m]
        elif kind == 'step':
            t[m] = 1
        elif kind == 'band':
            hb = max(1, b - a)
            c = a + hb / 2
            yv = c + (hb * 0.3) * np.sin(tx * 2 * math.pi / 18)
            d = np.abs(ty - yv)
            t[m] = 2
            t[m & (d < 1.0)] = 4
            for k in range(L // 9 + 1):
                cx = k * 9 + 4.5
                cy = c + (hb * 0.28) * (1 if k % 2 == 0 else -1)
                dd = np.hypot(tx - cx, ty - cy)
                t[m & (dd > 1.2) & (dd < 2.2)] = 4
            t[m & (((tx + ty) % 4) == 0) & (d >= 1.0)] = 1
        elif kind == 'bead':
            t[m] = np.choose(tx % 4, [2, 5, 6, 4])[m]
            t[m & (r == 0)] = 2
        elif kind == 'chan':
            e = 2 + (fbm(tx, ty, 5, seed + 4, 2) > 0.6).astype(int) - ((r == 0) | (ty == b - 1)).astype(int)
            rgb[m] = pal(LAPIS, e)[m]
            cls[m] = ENAMEL
        elif kind == 'inner':
            t[m] = 3
            t[m & (ty == b - 1)] = 0
    g = cls == GILTC
    rgb[g] = pal(GILT, t)[g]
    return rgb, cls


def pt_gilt_rope(T, seed):
    tx, ty = grid(T, T)
    t = np.choose((tx + ty * 2) % 8, [1, 6, 5, 5, 4, 4, 3, 2])
    t -= (hsh(tx, ty, seed) < 0.04).astype(int)
    return pal(GILT, t), np.full((T, T), GILTC)


def pt_leather(L, h, seed):
    """a leather strap: dark oiled hide, creases across it, a pale stitch down both edges"""
    tx, ty = grid(L, h)
    n = fbm(tx, ty, 6, seed, 3)
    t = 3 + (n > 0.6).astype(int) - (n < 0.36).astype(int)
    cr = (hsh(tx, 0, seed + 1) < 0.07)
    t[cr] -= 1
    t[(ty == 0) | (ty == h - 1)] = 1
    st = ((ty == 1) | (ty == h - 2)) & ((tx % 3) != 2)
    rgb = pal(LEATH, t)
    rgb[st] = ROPE[5]
    rgb[((ty == 1) | (ty == h - 2)) & ((tx % 3) == 2)] = LEATH[0]
    return rgb, np.full((h, L), LEATHC)


def pt_engraved(w, h, poly_tex, seed, P=BRASS, rings=(2, 4), hatch=10):
    """a metal plate with engraved border lines following its outline (a lit lip under each cut) and hatched ends"""
    tx, ty = grid(w, h)
    n = fbm(tx, ty, 8, seed, 3)
    t = 4 + (n > 0.62).astype(int) - (n < 0.36).astype(int)
    t += (((tx * 2 + ty) % 13) == 0).astype(int)
    for d in rings:
        cut = outline_mask(w, h, offset_tex(poly_tex, d))
        lip = outline_mask(w, h, offset_tex(poly_tex, d + 1)) & ~cut
        t[lip] = 6
        t[cut] = 1
    inner = poly_mask(w, h, offset_tex(poly_tex, rings[-1] + 1))
    ends = inner & ((tx < hatch) | (tx > w - 1 - hatch)) & (((tx + ty) % 3) == 0)
    t[ends] = 2
    t -= (hsh(tx, ty, seed + 3) < 0.02).astype(int) * 2
    return pal(P, t), np.full((h, w), BRASSC if P is BRASS else GILTC)


def pt_block(T, seed):
    """the walnut corner block's top: a sunken carved panel, a gilt bead round it, C-scrolls cut in its corners"""
    tx, ty = grid(T, T)
    t = 3 + grain(tx, ty, seed, T)
    cls = np.full((T, T), WOOD)
    e = np.minimum(np.minimum(tx, ty), np.minimum(T - 1 - tx, T - 1 - ty))
    t[e == 0] = 1
    t[e == 1] += 1
    gold = e == 4
    t[(e >= 5)] -= 1
    t[e == 5] = 0
    for cx, cy in ((9, 9), (T - 10, 9), (9, T - 10), (T - 10, T - 10)):
        d = np.hypot(tx - cx, ty - cy)
        t[(d > 2.2) & (d < 3.4)] = 1
        t[(d >= 3.4) & (d < 4.2)] = 5
    rgb = pal(WAL, t)
    rgb[gold] = pal(GILT, 5 - (hsh(tx, ty, seed + 1) < 0.2).astype(int))[gold]
    cls[gold] = GILTC
    return rgb, cls


def pt_panel(w, h, seed, flutes=False):
    """stone panels of the pilaster: a dressed face (fluted for the shaft), a cut line round it"""
    tx, ty = grid(w, h)
    n = fbm(tx, ty, 8, seed, 3, W=w)
    t = 4 + (n > 0.62).astype(int) - (n < 0.36).astype(int)
    if flutes:
        k = tx % 4
        t[k == 0] = 1
        t[k == 1] = 2
        t[k == 3] = 6
    e = np.minimum(np.minimum(tx, ty), np.minimum(w - 1 - tx, h - 1 - ty))
    t[e == 0] = 2
    if not flutes:
        t[e == 1] = 6
    t -= (hsh(tx, ty, seed + 2) < 0.03).astype(int)
    return pal(SAND, t), np.full((h, w), STONE)


def pt_spandrel(w, h, seed):
    """the tarot arch's spandrels: a gilt plate chased with scrolls and a lapis ground showing between them"""
    tx, ty = grid(w, h)
    t = np.full((h, w), 3)
    cls = np.full((h, w), GILTC)
    blue = np.ones((h, w), bool)
    for k in range(w // 12 + 2):
        for row, (cy, sgn) in enumerate(((h * 0.62, 1), (h * 0.3, -1))):
            cx = k * 12 + (6 if row else 0)
            d = np.hypot(tx - cx, ty - cy)
            ring = (d > 2.4) & (d < 4.4)
            t[ring] = 5
            t[ring & ((ty - cy) * sgn > 1)] = 6
            blue &= ~(d < 5.4)
            t[d <= 1.4] = 5
    vine = np.abs(ty - (h * 0.46 + h * 0.2 * np.sin(tx * 2 * math.pi / 24))) < 1.1
    t[vine] = 5
    blue &= ~vine
    rgb = pal(GILT, t)
    rgb[blue] = pal(LAPIS, 2 + (hsh(tx, ty, seed) < 0.2).astype(int))[blue]
    cls[blue] = ENAMEL
    return rgb, cls


def pt_medal(L, bands, seed):
    """the medallion's turned face round u: a gilt rope rim, polished bands, a lapis enamel well"""
    h = max(b[1] for b in bands)
    tx, ty = grid(L, h)
    rgb = np.zeros((h, L, 3), np.uint8)
    cls = np.full((h, L), GILTC)
    for a, b, kind in bands:
        m = (ty >= a) & (ty < b)
        if kind == 'rope':
            g = np.choose((tx + (ty - a) * 2) % 8, [1, 6, 5, 5, 4, 4, 3, 2])
            rgb[m] = pal(GILT, g)[m]
        elif kind == 'band':
            g = 4 + ((tx % 7) == 0).astype(int) - (hsh(tx, ty, seed) < 0.05).astype(int)
            rgb[m] = pal(BRASS, g)[m]
            cls[m] = BRASSC
        elif kind == 'step':
            rgb[m] = pal(GILT, 2 + (ty - a))[m]
        elif kind == 'well':
            n = fbm(tx, ty, 6, seed + 2, 2)
            e = 2 + (n > 0.6).astype(int) - (n < 0.35).astype(int)
            rgb[m] = pal(LAPIS, e)[m]
            cls[m] = ENAMEL
        else:
            rgb[m] = pal(GILT, 3)[m]
    return rgb, cls


def pt_logo(w, h, seed, kind):
    tx, ty = grid(w, h)
    if kind == 'gilt':
        n = fbm(tx, ty, 10, seed, 3)
        t = 4 + (n > 0.6).astype(int) - (n < 0.34).astype(int)
        # engraved hatching in the lower half of each stroke row, a burnished band high up
        hatch = (((tx + ty) % 4) == 0) & (ty < h * 0.42)
        t[hatch] = 2
        t[(ty > h * 0.62) & (ty < h * 0.7)] += 1
        t -= (hsh(tx, ty, seed + 1) < 0.02).astype(int) * 2
        rgb = pal(GILT, t)
        bl = fbm(tx, ty, 4, seed + 2, 2) > 0.8
        rgb[bl] = BOLE
        cls = np.full((h, w), GILTC)
        cls[bl] = DARK
    elif kind == 'enamel':
        n = fbm(tx, ty, 10, seed, 3)
        t = 3 + (n > 0.6).astype(int) - (n < 0.34).astype(int)
        t[ty > h * 0.6] += 1
        c = np.abs(vn(tx, ty, 9, 9, seed + 1) - 0.5) < 0.02
        t[c] = 1
        t += (hsh(tx, ty, seed + 2) < 0.01).astype(int) * 2
        rgb = pal(RED, t)
        cls = np.full((h, w), ENAMEL)
        fl = hsh(tx, ty, seed + 3) < 0.006
        rgb[fl] = GILT[5]
    else:  # the walnut silhouette board
        t = 2 + grain(tx, ty, seed)
        t[((tx % 37) == 0)] = 0  # board joints
        rgb = pal(WAL, t)
        cls = np.full((h, w), WOOD)
    return rgb, cls


# =============================================================================== geometry helpers
def signed_area(P):
    P = np.asarray(P, float)
    return 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])


def rot_ccw(t):
    return np.array([-t[1], t[0]])


def rot_cw(t):
    return np.array([t[1], -t[0]])


def offset_poly(P, d):
    """offset a CCW polygon inward by d (mitred)"""
    P = np.asarray(P, float)
    n = len(P)
    out = []
    for i in range(n):
        a = P[i] - P[i - 1]
        b = P[(i + 1) % n] - P[i]
        na = rot_ccw(a / max(1e-9, np.linalg.norm(a)))
        nb = rot_ccw(b / max(1e-9, np.linalg.norm(b)))
        m = (na + nb) / max(0.25, 1 + na @ nb)
        out.append(P[i] + m * d)
    return np.array(out)


def fix_facing(V, F, UV, want, test):
    """flip every face when face `test` does not face `want`"""
    if np.asarray(face_normal(V, F[test])) @ np.asarray(want, float) < 0:
        F = [tuple(reversed(f)) for f in F]
        UV = [tuple(reversed(u)) for u in UV]
    return F, UV


def rail(P2, prof, mp, inward='cw', closed=False, z0=0.0, ring_closed=False, want=(0, 0, 1), test=None):
    """a moulding swept along a 2D polyline (its outer edge) in the xy plane, mitred at every turn.
    prof: [(s, z)] (s in from the outer edge, z up toward the viewer). u runs along the path, v along the profile."""
    P2 = np.asarray(P2, float)
    prof = np.asarray(prof, float)
    n = len(P2)
    rot = rot_cw if inward == 'cw' else rot_ccw
    segs = [P2[(i + 1) % n] - P2[i] for i in range(n if closed else n - 1)]
    N = [rot(s / np.linalg.norm(s)) for s in segs]
    rings = []
    for i in (range(n + 1) if closed else range(n)):
        k = i % n
        if closed:
            a, b = N[(k - 1) % n], N[k]
        else:
            a, b = N[max(0, k - 1)], N[min(k, n - 2)]
        m = (a + b) / (1 + a @ b)
        rings.append([(P2[k][0] + m[0] * s, P2[k][1] + m[1] * s, z0 + z) for s, z in prof])
    V, F, UV, c0, c1 = loft(np.array(rings), closed=ring_closed)
    # the face over the highest profile point must face the viewer
    j = min(int(np.argmax(prof[:, 1])), len(prof) - 2) if test is None else test
    F, UV = fix_facing(V, F, UV, want, j)
    emit(V, F, UV, mp)
    return V


def slab(poly, z0, z1, top, side=None, bev=0.002, uvo=(0.0, 0.0), back=False):
    """an extruded polygon (xy, any winding), its front edge bevelled; top UVs planar from uvo"""
    P = np.asarray(poly, float)
    if signed_area(P) < 0:
        P = P[::-1]
    side = side or top
    bev = min(bev, (z1 - z0) * 0.45)
    rings = [np.c_[P, np.full(len(P), z0)], np.c_[P, np.full(len(P), z1 - bev)], np.c_[offset_poly(P, bev), np.full(len(P), z1)]]
    V, F, UV, c0, c1 = loft(np.array(rings), closed=True)
    emit(V, F, UV, side)
    emit(V, [c1], [tuple((V[i][0] - uvo[0], V[i][1] - uvo[1]) for i in c1)], top)
    if back:
        emit(V, [c0], [tuple((V[i][0] - uvo[0], V[i][1] - uvo[1]) for i in c0)], side)
    return V


def zlathe(p, prof, mp, n=12, lobes=0, lobe_amp=0.0, caps=None, rref=None, gauge=None):
    """a turned piece round +z (toward the viewer) standing on p: prof [(r, z)];
    u runs round it (at the widest radius), v along the profile; gauge(t): a radius multiplier that cuts the
    turning to an angular outline (chamfered square, hexagon: docs/STYLE.md, no round UI)"""
    prof = np.asarray(prof, float)
    t = np.arange(n + 1) / n * 2 * math.pi
    if getattr(gauge, 'ts', None) is not None:
        # a polygon gauge brings its own corners: one ring vertex on each, so every edge stays dead straight
        t = gauge.ts
        n = len(t) - 1
    rref = rref or float(prof[:, 0].max())
    gk = gauge(t) if gauge is not None else 1.0
    rings = []
    for r, z in prof:
        rr = (r * (1 + lobe_amp * np.cos(lobes * t)) if lobes else np.full(n + 1, r)) * gk
        rings.append(np.stack([p[0] + rr * np.cos(t), p[1] + rr * np.sin(t), np.full(n + 1, p[2] + z)], 1))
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
    return V


# the angular outlines a seal, rim or lasso is cut to (no circles in the UI): radius multipliers by angle
CHAMF = 1.0 - math.tan(9 * math.pi / 48)  # the chamfer that puts the corners on a 96-step turning's vertices


def g_chamf(t):
    """a square (flats on the axes, half-width 1) with its corners cut at 45 degrees"""
    c, s_ = np.abs(np.cos(t)), np.abs(np.sin(t))
    return 1.0 / np.maximum(np.maximum(c, s_), (c + s_) / (2.0 - CHAMF))


def g_hex(t):
    """a hexagon, corners at 0, 60, 120 ... degrees, corner radius 1"""
    return math.cos(math.pi / 6) / np.cos(np.mod(t, math.pi / 3) - math.pi / 6)


def g_oct(t):
    """a regular octagon, flats on the axes and the diagonals, inradius 1 (a sun-stone, a boss, a socket)"""
    return 1.0 / np.cos(np.mod(np.asarray(t) + math.pi / 8, math.pi / 4) - math.pi / 8)


def g_poly(Q):
    """a gauge for a star-shaped polygon Q (first-quadrant corners from +x round to +y, mirrored into all four):
    the radius multiplier at each corner's own angle, which zlathe turns through instead of even steps"""
    Q = np.asarray(Q, float)
    P = np.vstack([Q, Q[-2::-1] * (-1, 1), Q[1:] * (-1, -1), Q[-2:0:-1] * (1, -1)])
    a = np.mod(np.arctan2(P[:, 1], P[:, 0]), 2 * math.pi)
    o = np.argsort(a, kind='stable')
    a, r = a[o], np.hypot(P[o, 0], P[o, 1])
    ts = np.concatenate([a, [a[0] + 2 * math.pi]])
    rs = np.concatenate([r, [r[0]]])

    def g(t):
        return np.interp(np.mod(t, 2 * math.pi), ts, rs)
    g.ts = ts
    return g


# a stepped cartouche seal: a square, flats on the axes, each corner cut back in two steps like a pylon's batter
g_step = g_poly([(1.0, 0.0), (1.0, 0.6), (0.86, 0.6), (0.86, 0.86), (0.6, 0.86), (0.6, 1.0), (0.0, 1.0)])


def stud(p, r=0.008, h=0.006, mp=None, n=4):
    """a pin or rivet head cut as a stepped four-sided lozenge (no round rivets: docs/STYLE.md); n is ignored"""
    r *= 1.2
    zlathe(p, [(r, 0.0), (r, h * 0.3), (r * 0.8, h * 0.55), (r * 0.62, h * 0.72), (r * 0.3, h * 0.95), (0.0, h)], mp or K('brass'), n=4)


def tube2(P, r, mp, n=6, twist=0.0, caps=(True, True)):
    B.tube(np.asarray(P, float), r, mp, n=n, caps=caps, twist=twist, up=(0, 0, 1))


def rounded_rect(w, h, r, n=4, cx=0.0, cy=0.0):
    pts = []
    for qx, qy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        ccx, ccy = cx + qx * (w / 2 - r), cy + qy * (h / 2 - r)
        for k in range(n + 1):
            a = math.radians(a0 + 90 * k / n)
            pts.append((ccx + math.cos(a) * r, ccy + math.sin(a) * r))
    return np.array(pts)


def arc(c, r, a0, a1, n):
    return np.array([(c[0] + math.cos(a) * r, c[1] + math.sin(a) * r) for a in np.linspace(a0, a1, n)])


# =============================================================================== the kit's dimensions
FRAME_W = dict(C=0.2, R=0.1, S=0.25, inset=0.09, fz=0.012)
FRAME_S = dict(C=0.2, R=0.12, S=0.25, inset=0.11, fz=0.012)
BTN = dict(H=0.2, Z=0.05, S=0.2, cap=0.07, tip=0.11, ch=0.012)
RIB = dict(H=0.16, S=0.25, tail=0.2)
PLQ = dict(H=0.14, S=0.2, end=0.09)
SLD = dict(H=0.07, S=0.2, end=0.035, rodY=-0.035, rodZ=0.018)
TIP = dict(H=0.14, S=0.2, end=0.05)
DIV = dict(S=0.25)
CARD = dict(W=0.62, H=1.0, R=0.045)
FILL_TILE = 1.5  # metres one inset texture covers (384 texels: a multiple of 24)

# the walnut moulding steps down three times: a worn outer bead, a flat with a nail-head row, a bead and gilt fillet
PROF_W = [((0.000, 0.000), 'side'), ((0.000, 0.040), 'cham'), ((0.005, 0.051), 'lip'), ((0.013, 0.056), 'lip'), ((0.021, 0.053), 'lipd'),
          ((0.025, 0.046), 'riser'), ((0.027, 0.044), 'flat'), ((0.048, 0.044), 'riser'), ((0.050, 0.038), 'groove'), ((0.054, 0.036), 'bead'),
          ((0.058, 0.041), 'bead'), ((0.063, 0.041), 'beadd'), ((0.066, 0.036), 'fillet'), ((0.078, 0.034), 'gilt'), ((0.084, 0.030), 'inner'),
          ((0.092, 0.024), 'inner'), ((0.100, 0.014), 'inner'), ((0.100, 0.004), None)]
NAIL_S, NAIL_Z = 0.0375, 0.044
# the stone band is sunk deep between its gilt torus and bead
PROF_S = [((0.0, 0.0), 'sside'), ((0.0, 0.03), 'torus'), ((0.004, 0.041), 'torus'), ((0.012, 0.047), 'torus'), ((0.02, 0.043), 'torus'),
          ((0.024, 0.036), 'scav'), ((0.026, 0.024), 'band'), ((0.096, 0.024), 'scav'), ((0.098, 0.036), 'gbead'), ((0.104, 0.043), 'gbead'),
          ((0.11, 0.04), 'sin'), ((0.114, 0.03), 'sin'), ((0.12, 0.02), 'sin'), ((0.12, 0.004), None)]
_c = BTN['ch']
BED = (0.044, 0.156, 0.006)  # the letter bed: from, to (down the face), depth
_Z = BTN['Z']
PROF_B = [((0.0, 0.004), 'top'), ((0.0, _Z - _c), 'chamH'), ((_c, _Z), 'face'), ((BED[0] - 0.006, _Z), 'bedw'), ((BED[0], _Z - BED[2]), 'bed'),
          ((BED[1], _Z - BED[2]), 'bedw2'), ((BED[1] + 0.006, _Z), 'face'), ((BTN['H'] - _c, _Z), 'chamL'),
          ((BTN['H'], _Z - _c), 'bot'), ((BTN['H'], 0.004), 'backc'), ((BTN['H'] - 0.004, 0.0), 'back'), ((0.004, 0.0), 'backc')]
PROF_P = [((0.0, 0.0), 'side'), ((0.0, 0.02), 'gb'), ((0.004, 0.028), 'gb'), ((0.01, 0.03), 'gb'), ((0.016, 0.026), 'gb'), ((0.018, 0.022), 'face'),
          ((PLQ['H'] - 0.018, 0.022), 'gb'), ((PLQ['H'] - 0.016, 0.026), 'gb'), ((PLQ['H'] - 0.01, 0.03), 'gb'), ((PLQ['H'] - 0.004, 0.028), 'gb'),
          ((PLQ['H'], 0.02), 'side'), ((PLQ['H'], 0.0), None)]
PROF_SL = [((0.0, 0.0), 'top'), ((0.0, 0.024), 'chamH'), ((0.006, 0.03), 'face'), ((0.022, 0.03), 'gw'), ((0.026, 0.022), 'gw'), ((0.026, 0.012), 'gb'),
           ((0.044, 0.012), 'gw'), ((0.044, 0.022), 'gw'), ((0.048, 0.03), 'face'), ((0.064, 0.03), 'chamL'), ((0.07, 0.024), 'bot'), ((0.07, 0.0), None)]
# the tarot border: a double filigree band with real depth (gilt ropes high, a lapis channel sunk between)
PROF_T = [((0.0, 0.0), 'out'), ((0.0, 0.014), 'out'), ((0.002, 0.021), 'rope'), ((0.008, 0.027), 'rope'), ((0.014, 0.022), 'rope'),
          ((0.016, 0.017), 'step'), ((0.018, 0.019), 'band'), ((0.034, 0.019), 'step'), ((0.036, 0.017), 'bead'), ((0.038, 0.021), 'bead'),
          ((0.042, 0.023), 'bead'), ((0.046, 0.021), 'step'), ((0.048, 0.01), 'chan'), ((0.054, 0.01), 'step'), ((0.056, 0.019), 'rope'),
          ((0.06, 0.023), 'rope'), ((0.064, 0.019), 'inner'), ((0.064, 0.004), None)]
TB = 0.064  # the tarot border's width
TITLE = dict(w=0.34, h=0.07, cy=-0.05, z=0.062)  # the wood frame's brass title plate (cy below the top edge)
CREST = dict(w=0.6, h=0.16, cy=-0.045, z=0.045)  # the stone frame's winged sun


def prof_pts(prof):
    return [p for p, _ in prof]


# =============================================================================== textures
def paint_all():
    t0 = time.time()
    for nm, fn in (('iron', lambda: pt_metal(32, 3, 'iron')), ('brass', lambda: pt_metal(32, 5, 'brass')), ('gilt', lambda: pt_metal(32, 7, 'gilt')),
                   ('walnut', lambda: pt_wood(32, 11, WAL)), ('walnut_end', lambda: pt_wood(32, 12, WAL, end=True)),
                   ('pine', lambda: pt_wood(32, 13, PINE, base=4)), ('pine_end', lambda: pt_wood(32, 14, PINE, end=True, base=4)),
                   ('stone', lambda: pt_stone(32, 15)), ('rope', lambda: pt_rope(32, 16)), ('lapis', lambda: pt_enamel(32, 17, LAPIS)),
                   ('enamel_red', lambda: pt_enamel(32, 18, RED)), ('paper', lambda: pt_paper(32, 32, 19, W=32)),
                   ('hole', lambda: (np.tile(INK, (16, 16, 1)), np.full((16, 16), DARK))),
                   ('glyph_face', lambda: pt_metal(64, 21, 'gilt')), ('glyph_side', lambda: (pal(GILT, 2 + (grid(32, 32)[1] % 4 == 0)), np.full((32, 32), GILTC))),
                   ('carn', lambda: pt_enamel(32, 22, CARN)), ('turq', lambda: pt_enamel(32, 23, TURQ)), ('onyx', lambda: pt_enamel(32, 24, ONYX)),
                   ('ivory', lambda: pt_enamel(32, 25, IVORY)), ('gilt_rope', lambda: pt_gilt_rope(32, 26))):
        rgb, cls = fn()
        put(nm, rgb, cls, 'tile')
    # wood frame: the corner's L of rail and three edge segments
    bw = bands_of(PROF_W)
    Lc = int(math.ceil(2 * FRAME_W['C'] * D)) + 4
    put('pw_c', *pt_molding(Lc, bw, 31))
    for k in range(3):
        put(f'pw_e{k}', *pt_molding(int(FRAME_W['S'] * D), bw, 31 + 7 * (k + 1), tileW=int(FRAME_W['S'] * D)))
    put('pw_blk', *pt_block(int(BLK * D) + 2, 33))
    put('leath', *pt_leather(60, 8, 34))
    tp = title_poly()
    put('title', *pt_engraved(int(TITLE['w'] * D) + 2, int(TITLE['h'] * D) + 2, (tp - tp.min(0)) * D, 35, BRASS, rings=(2, 4), hatch=12))
    # stone frame: hieroglyph band segments for each side (the signs stand upright on all four), the corner pilaster
    bs = bands_of(PROF_S)
    names = ['ankh', 'djed', 'eye', 'was', 'scarab', 'falcon', 'sun', 'nefer', 'ibis', 'shen', 'cobra', 'maat', 'reed', 'water', 'star', 'jackal']
    for o in ('t', 'b', 'l', 'r'):
        for k in range(3):
            put('ps_e%s%d' % ('' if o == 't' else o, k), *pt_hiero(int(FRAME_S['S'] * D), bs, 5 * k + 2 + 'tblr'.index(o) * 17, names, orient=o))
    T = int(FRAME_S['C'] * D)
    tx, ty = grid(T, T)
    rgb, cls = pt_stone(T, 41)
    c = (T - 1) / 2
    rgb[(np.abs(tx - c) > c - 3) | (np.abs(ty - c) > c - 3)] = SAND[3]
    rgb[(np.abs(tx - c) > c - 1) | (np.abs(ty - c) > c - 1)] = SAND[1]
    put('ps_c', rgb, cls)
    put('ps_pan', *pt_panel(int(0.168 * D) + 2, int(0.168 * D) + 2, 42))
    put('ps_shaft', *pt_panel(int(0.052 * D) + 2, int(0.046 * D) + 2, 43, flutes=True))
    # buttons: the plank loop, the end caps, the arrow tips, three states each
    bb = bands_of(PROF_B, closed=True)
    capP, tipP = cap_poly(), tip_poly()
    for st in ('idle', 'hover', 'press'):
        for k in range(2):
            rgb, cls, gl = pt_plank(int(BTN['S'] * D), bb, 51 + k, st, knot=(k == 1))
            put(f'b_{st}_m{k}', rgb, cls, glow=gl)
        w, h = int(BTN['cap'] * D) + 2, int(BTN['H'] * D) + 2
        rgb, cls, gl = pt_front(w, h, 55, st, (capP - capP.min(0)) * D, BTN['ch'] * D + 3)
        put(f'b_{st}_cap', rgb, cls, glow=gl)
        w = int(BTN['tip'] * D) + 2
        rgb, cls, gl = pt_front(w, h, 57, st, (tipP - tipP.min(0)) * D, BTN['ch'] * D + 3)
        put(f'b_{st}_tip', rgb, cls, glow=gl)
    # ribbon, plaque, slider, tooltip, tarot, medallion, logo
    put('rib', *pt_ribbon(int(RIB['S'] * D), int(RIB['H'] * D) + 2, 61))
    put('rib_tail', *pt_ribbon(int(RIB['tail'] * D) + 2, int(RIB['H'] * D) + 2, 62))
    bp = bands_of(PROF_P)
    h = max(b[1] for b in bp)
    tx, ty = grid(int(PLQ['S'] * D), h)
    t = 2 + grain(tx, ty, 71, int(PLQ['S'] * D))
    rgb = pal(WAL, t)
    cls = np.full(t.shape, WOOD)
    for a, b, kind in bp:
        m = (ty >= a) & (ty < b)
        if kind == 'gb':
            g = np.choose(tx % 6, [2, 5, 6, 5, 4, 3])
            rgb[m] = pal(GILT, g)[m]
            cls[m] = GILTC
        elif kind == 'side':
            rgb[m] = pal(WAL, t - 1)[m]
    put('plq', rgb, cls)
    put('plq_end', *pt_wood(32, 72, WAL, base=2), kind='tile')
    bsl = bands_of(PROF_SL)
    h = max(b[1] for b in bsl)
    tx, ty = grid(int(SLD['S'] * D), h)
    t = 3 + grain(tx, ty, 81, int(SLD['S'] * D))
    for a, b, kind in bsl:
        m = (ty >= a) & (ty < b)
        if kind == 'gw':
            t[m] = 1
        elif kind == 'gb':
            t[m] = 0
            t[m & (((tx + ty) % 3) == 0)] = 1
        elif kind == 'chamH':
            t[m] += 2
        elif kind in ('top', 'bot'):
            t[m] -= 1
    put('sld', pal(PINE, t), np.full(t.shape, WOOD))
    put('tip_paper', *pt_paper(int(TIP['S'] * D), int(TIP['H'] * D) + 8, 91, W=int(TIP['S'] * D)))
    put('key', *pt_key(int(KEY['S'] * D) + int(0.05 * D) + 2, bands_of(PROF_K), 93))
    perim = card_perimeter()
    put('tarot', *pt_filigree(int(math.ceil(perim * D)) + 2, bands_of(PROF_T), 101))
    npl = name_poly()
    put('tplate', *pt_engraved(int(NAME['w'] * D) + 2, int(NAME['h'] * D) + 2, (npl - npl.min(0)) * D, 102, GILT, rings=(2, 4), hatch=10))
    put('tspan', *pt_spandrel(int((CARD['W'] - 2 * TB) * D) + 2, int(0.1 * D) + 2, 103))
    put('medal', *pt_medal(int(2 * math.pi * 0.12 * D) + 2, medal_bands(), 111))
    lw = logo_dims()
    put('logo_gilt', *pt_logo(min(1000, int(lw[0] * 150)), int(lw[1] * 150), 121, 'gilt'))
    put('logo_enamel', *pt_logo(int(lw[2] * 150), int(lw[1] * 150), 122, 'enamel'))
    put('logo_wood', *pt_logo(int((lw[0] + lw[2] + 0.5) * 120), int((lw[1] + 0.4) * 120), 123, 'wood'))
    put('logo_iron', *pt_metal(48, 124, 'iron'), kind='tile')
    # the loading track: the sign register (dull, and blazing), the channel floor, the soul sand
    put('ld_band', *pt_ld_band(0)[:2])
    rgb, cls, gl = pt_ld_band(1)
    put('ld_band_lit', rgb, cls, glow=gl)
    put('ld_chan', *pt_ld_chan())
    rgb, cls, gl = pt_ld_sand()
    put('ld_sand', rgb, cls, glow=gl)
    # the insets (their own tiling textures)
    S = int(FILL_TILE * D)
    FILLS['parch'] = (pt_fill_parch(S, 131), S)
    FILLS['papyrus'] = (pt_fill_papyrus(S, 132), S)
    print('textures: %d regions, atlas rows used %d, %.1fs' % (len(REG), _SH['y'] + _SH['rowh'], time.time() - t0))


def write_textures(d):
    os.makedirs(d, exist_ok=True)
    used = _SH['y'] + _SH['rowh']
    hh = 1 << int(math.ceil(math.log2(max(used, 64))))
    out = {}
    # the atlas keeps its full height (UVs were laid out against AH)
    for nm, im in (('kit', ATL), ('kit_mr', AMR), ('kit_glow', AGL)):
        p = os.path.join(d, nm + '.png')
        Image.fromarray(im).save(p, optimize=True)
        out[nm] = p
    for nm, (im, _) in FILLS.items():
        p = os.path.join(d, nm + '.png')
        Image.fromarray(im).save(p, optimize=True)
        out[nm] = p
    out['_used'] = hh
    return out


# =============================================================================== the pieces
def cap_poly():
    c, H = BTN['cap'], BTN['H']
    return np.array([(0.0, 0.0), (-c + 0.026, 0.0), (-c + 0.004, -0.016), (-c, -0.05), (-c + 0.002, -H + 0.05), (-c + 0.008, -H + 0.012), (-c + 0.03, -H),
                     (0.0, -H)])


def tip_poly():
    t, H = BTN['tip'], BTN['H']
    return np.array([(0.0, 0.0), (0.024, 0.0), (t - 0.008, -H / 2 + 0.012), (t, -H / 2), (t - 0.008, -H / 2 - 0.012), (0.024, -H), (0.0, -H)])


def card_outline():
    W, H, c = CARD['W'], CARD['H'], 0.035
    return np.array([(-W / 2 + c, H / 2), (-W / 2, H / 2 - c), (-W / 2, -H / 2 + c), (-W / 2 + c, -H / 2), (W / 2 - c, -H / 2), (W / 2, -H / 2 + c),
                     (W / 2, H / 2 - c), (W / 2 - c, H / 2)])


def card_perimeter():
    P = card_outline()
    return float(np.sum(np.linalg.norm(np.roll(P, -1, 0) - P, axis=1))) + 0.05


MEDAL = [((0.12, 0.0), 'rope'), ((0.12, 0.012), 'rope'), ((0.116, 0.022), 'rope'), ((0.106, 0.024), 'step'), ((0.1, 0.02), 'band'), ((0.09, 0.018), 'step'),
         ((0.088, 0.024), 'step'), ((0.08, 0.024), 'step'), ((0.078, 0.012), 'well'), ((0.0, 0.01), None)]


def medal_bands():
    return bands_of([((r, z), k) for (r, z), k in MEDAL])


BLK = 0.13
NAME = dict(w=0.38, h=0.085, cy=-CARD['H'] / 2 + 0.072, z=0.03)


def notched_rect(w, h, r, n=4):
    """a plate with its corners cut in quarter-circle notches (CCW)"""
    x0, x1, y0, y1 = -w / 2, w / 2, -h / 2, h / 2
    pts = []
    for C, A, Bp in (((x1, y1), (x1, y1 - r), (x1 - r, y1)), ((x0, y1), (x0 + r, y1), (x0, y1 - r)),
                     ((x0, y0), (x0, y0 + r), (x0 + r, y0)), ((x1, y0), (x1 - r, y0), (x1, y0 + r))):
        a0 = math.atan2(A[1] - C[1], A[0] - C[0])
        a1 = math.atan2(Bp[1] - C[1], Bp[0] - C[0])
        d = (a1 - a0 + math.pi) % (2 * math.pi) - math.pi
        for k in range(n + 1):
            a = a0 + d * k / n
            pts.append((C[0] + math.cos(a) * r, C[1] + math.sin(a) * r))
    return np.array(pts)


def title_poly():
    return notched_rect(TITLE['w'], TITLE['h'], 0.014)


def name_poly():
    return rounded_rect(NAME['w'], NAME['h'], NAME['h'] / 2 - 0.002, n=6)


def gem(p, r, mat):
    """a faceted lozenge (a tall table-cut diamond) in a gilt lozenge bezel: no round cabochons (docs/STYLE.md)"""
    k = r / 0.006
    R = r * 1.3  # a lozenge's corner reach, so it holds the old cabochon's presence
    with at(p, sc=(0.8, 1.2, 1.0)):
        zlathe((0.0, 0.0, 0.0), [(R, 0.0), (R, 0.0015 * k), (R * 0.86, 0.0024 * k), (R * 0.78, 0.0018 * k)], K('gilt'), n=4, caps=(False, False))
        zlathe((0.0, 0.0, 0.0), [(R * 0.78, 0.0018 * k), (R * 0.66, 0.0036 * k), (R * 0.34, 0.0048 * k), (R * 0.3, 0.0049 * k), (0.0, 0.0049 * k)], K(mat), n=4,
               caps=(False, True))


def nail(p, seed, mp=None):
    """a worn forged nail head, each a little different"""
    j = float(hsh(int(p[0] * 1000) + 7, int(-p[1] * 1000) + 3, seed))
    h = 0.003 + 0.0014 * j
    zlathe((p[0], p[1] + (j - 0.5) * 0.002, p[2]), [(0.0047, 0.0), (0.0047, h * 0.35), (0.0039, h * 0.75), (0.0021, h * 0.96), (0.0, h)], mp or K('iron'), n=4,
           caps=(False, True))


def c_scroll(x0, s, z, L=0.026, R0=0.0095, turns=1.35, n=22):
    """a carved C-scroll lying along +x from x0 (s in from the outer edge): a stem that rolls into a spiral"""
    pts, rad = [], []
    for k in range(6):
        u = k / 5
        pts.append((x0 + u * L, -s + 0.003 * math.sin(u * math.pi), z + 0.0055 - 0.001 * u))
        rad.append(0.0058 - 0.0012 * u)
    cx, cy = x0 + L, -s - R0
    T = turns * 2 * math.pi
    for k in range(1, n):
        a = k / (n - 1) * T
        r = R0 * (1 - 0.68 * a / T)
        th = math.pi / 2 - a
        pts.append((cx + math.cos(th) * r, cy + math.sin(th) * r, z + 0.0045 - 0.0015 * a / T))
        rad.append(0.0046 - 0.0024 * a / T)
    return np.array(pts), np.array(rad)


def leather_wrap(x, w=0.024):
    """a leather strap buckled round the rail at x, following its moulding; two brass rivets"""
    o = 0.0028
    path = [(0.0, o), (0.036, o), (0.046 + o, -0.004), (0.056 + o, -0.013), (0.054 + o, -0.022), (0.046 + o, -0.027), (0.044 + o, -0.048),
            (0.041 + o, -0.058), (0.036 + o, -0.066), (0.034 + o, -0.078), (0.028 + o, -0.088), (0.016 + o, -0.1 - o), (0.006, -0.1 - o)]
    prof = [(0.0, 0.0), (-0.0025, 0.0006), (-0.003, 0.002), (-0.003, w - 0.002), (-0.0025, w - 0.0006), (0.0, w)]
    with at((x + w / 2, 0.0, 0.0), yaw=-math.pi / 2):
        rail(path, prof, K('leath'), inward='cw', closed=False, want=(1, 0, 0), test=5 * 5 + 2)
    for (y, z) in ((-NAIL_S, NAIL_Z + o + 0.003), (-0.013, 0.056 + o + 0.003)):
        stud((x, y, z), r=0.0042, h=0.0035, mp=K('brass'))


def frame_wood():
    C, R, S = FRAME_W['C'], FRAME_W['R'], FRAME_W['S']
    prof = prof_pts(PROF_W)
    with obj('pw_corner', extras=dict(role='corner')):
        rail([(C, 0.0), (0.0, 0.0), (0.0, -C)], prof, K('pw_c'), inward='ccw')
        # a carved walnut block over the mitre: a sunken panel, a turned rosette, brass pins at its corners
        o, b, ch, Bz = 0.006, BLK, 0.012, 0.068
        blk = [(-o + ch, o), (b - o - ch, o), (b - o, o - ch), (b - o, -b + o + ch), (b - o - ch, -b + o), (-o + ch, -b + o), (-o, -b + o + ch), (-o, o - ch)]
        slab(blk, 0.0, Bz, K('pw_blk'), K('walnut'), bev=0.005, uvo=(-o, -b + o))
        c = (b / 2 - o, -b / 2 + o)
        zlathe((c[0], c[1], Bz - 0.002), [(0.037, 0.0), (0.037, 0.004), (0.034, 0.009), (0.027, 0.012), (0.021, 0.010), (0.017, 0.013), (0.011, 0.017),
                                          (0.006, 0.018), (0.0, 0.0185)], K('walnut'), n=48, caps=(False, True), gauge=g_oct)
        stud((c[0], c[1], Bz + 0.0155), r=0.0075, h=0.007, mp=K('brass'))
        for (x, y) in ((0.008, -0.008), (b - 0.02, -0.008), (0.008, -b + 0.02), (b - 0.02, -b + 0.02)):
            stud((x, y, Bz), r=0.0045, h=0.004, mp=K('brass'))
        # acanthus C-scrolls carved along both arms, rolling out over the flat of the moulding
        P3, rad = c_scroll(b - o - 0.004, NAIL_S, NAIL_Z)
        tube2(P3, rad, K('walnut'), n=6)
        tube2(np.stack([-P3[:, 1], -P3[:, 0], P3[:, 2]], 1), rad, K('walnut'), n=6)
    xs = (0.031, 0.094, 0.156, 0.219)
    for k in range(3):
        with obj(f'pw_edge_{k}', extras=dict(role='edge')):
            rail([(0.0, 0.0), (S, 0.0)], prof, K(f'pw_e{k}'), inward='cw')
            for i, x in enumerate(xs):
                if k == 2 and i == 2:
                    # a nail lost long ago: just its hole
                    zlathe((x, -NAIL_S, NAIL_Z), [(0.0028, 0.0), (0.0028, 0.0004), (0.0, 0.0004)], K('hole'), n=8, caps=(False, True))
                    continue
                nail((x, -NAIL_S, NAIL_Z), 11 * k + i)
            if k == 1:
                leather_wrap(S / 2)
    with obj('pw_title', extras=dict(role='title')):
        tp = title_poly()
        with at((0.0, TITLE['cy'], 0.0)):
            slab(tp, 0.034, TITLE['z'], K('title'), K('brass'), bev=0.002, uvo=tuple(tp.min(0)))
            for sx in (-1, 1):
                stud((sx * (TITLE['w'] / 2 - 0.022), 0.0, TITLE['z']), r=0.0048, h=0.0032, mp=K('iron'))
    fill('pw_fill', 'parch', FRAME_W['fz'])


def fill(name, tex, z):
    """a 1 x 1 inset, gently cushioned (its UVs: metres); a frame rebuilds it at its size with a burnt edge"""
    with obj(name, extras=dict(role='fill')):
        def fn(U, Vv):
            x, y = U - 0.5, Vv - 0.5
            bump = 0.0015 * (1 - (2 * x) ** 4) * (1 - (2 * y) ** 4)
            return np.stack([x, y, z + bump + np.zeros_like(x)], -1)

        B.sheet(8, 8, fn, FILL(tex), uvfn=lambda U, Vv, P: (U, Vv))


def petal(L, wd, inl, t=0.005):
    """a lotus petal along +y from the origin: a gilt cell with an enamel inlay set in it"""
    hw = wd / 2
    vs = (0.0, 0.18, 0.45, 0.7, 0.88, 1.0)
    fs = (0.32, 0.8, 1.0, 0.86, 0.5, 0.0)
    right = [(hw * f, v * L) for v, f in zip(vs, fs)]
    P = np.array(right + [(-x, y) for x, y in right[-2::-1]])
    slab(P, 0.0, t, K('gilt'), bev=0.0012)
    Pc = P if signed_area(P) > 0 else P[::-1]
    slab(offset_poly(Pc, 0.0034), t - 0.001, t + 0.0012, K(inl), bev=0.0006)


WROWS = ((0.016, 0.040, 0.13, 0.017, 'carn'), (0.0, 0.044, 0.165, 0.016, 'lapis'), (-0.015, 0.048, 0.2, 0.015, 'turq'), (-0.029, 0.052, 0.235, 0.014, 'lapis'))


def wing():
    """one wing of the winged sun (along +x): four rows of feathers, upswept, gilt cells with enamel inlays"""
    for i, (yt, x0, L, hh, inl) in enumerate(WROWS):
        lift = lambda x: 0.03 * np.clip((x - x0) / L, 0, 1) ** 2
        z = 0.0042 * (len(WROWS) - 1 - i)
        xs = np.linspace(x0, x0 + L, 10)
        top = [(x, yt + lift(x)) for x in xs]
        cy = yt - hh / 2 + lift(x0 + L)
        tip = [(x0 + L + math.cos(a) * hh / 2, cy + math.sin(a) * hh / 2) for a in np.linspace(math.pi / 2, -math.pi / 2, 7)[1:-1]]
        bot = [(x, yt - hh + lift(x)) for x in xs[::-1]]
        slab(np.array(top + tip + bot), z, z + 0.004, K('gilt'), bev=0.001)
        nf = max(3, int(round(L / 0.022)))
        for f in range(nf):
            a = x0 + 0.004 + f * (L - 0.006) / nf + 0.0011
            b = x0 + 0.004 + (f + 1) * (L - 0.006) / nf - 0.0011
            xx = np.linspace(a, b, 3)
            cell = [(x, yt - 0.0026 + lift(x)) for x in xx] + [(x, yt - hh + 0.0026 + lift(x)) for x in xx[::-1]]
            slab(np.array(cell), z + 0.003, z + 0.0054, K(inl), bev=0.0005)


def uraeus():
    """a rearing cobra beside the disk: an S-curved body, a spread hood with a carnelian inlay"""
    tube2([(0.03, -0.047, 0.02), (0.042, -0.04, 0.021), (0.046, -0.026, 0.022), (0.05, -0.014, 0.022), (0.052, -0.004, 0.022)],
          np.array([0.0026, 0.0034, 0.0036, 0.0034, 0.003]), K('gilt'), n=5)
    hood = [(0.052, 0.012), (0.046, 0.006), (0.0445, -0.004), (0.048, -0.012), (0.056, -0.012), (0.0595, -0.004), (0.058, 0.006)]
    slab(hood, 0.02, 0.0245, K('gilt'), bev=0.001)
    slab(offset_poly(np.array(hood)[::-1] if signed_area(hood) < 0 else np.array(hood), 0.0022), 0.0235, 0.0255, K('carn'), bev=0.0005)
    zlathe((0.052, 0.013, 0.021), [(0.0038, 0.0), (0.0036, 0.002), (0.0022, 0.0038), (0.0, 0.0042)], K('gilt'), n=4, caps=(False, True))


def winged_sun(sc=1.0, well='carn', flat=False, cobras=True):
    """the winged sun disk (Behdety): a gilt rope-rimmed disk with an enamel well, two uraei, wings of four feather
    rows in gilt cells with lapis, carnelian and turquoise inlays (built round the disk's centre at scale sc)"""
    with at((0.0, 0.0, 0.0), sc=(sc, sc, sc)):
        # the sun cut as a stepped sun-stone in a rope-gilt stepped cartouche (no round discs in the UI: docs/STYLE.md)
        zlathe((0.0, 0.0, 0.012), [(0.047, -0.012), (0.047, 0.004), (0.044, 0.009), (0.039, 0.011), (0.036, 0.008), (0.033, 0.008)], K('gilt_rope'), n=96,
               caps=(False, False), gauge=g_step)
        if flat:
            zlathe((0.0, 0.0, 0.012), [(0.033, 0.008), (0.032, 0.011), (0.0, 0.011)], K(well), n=16, caps=(False, True), gauge=g_step)
        else:
            zlathe((0.0, 0.0, 0.012), [(0.033, 0.008), (0.031, 0.014), (0.022, 0.02), (0.012, 0.023), (0.0, 0.024)], K(well), n=16, caps=(False, True), gauge=g_step)
        for sg in (-1, 1):
            with at((0.0, 0.0, 0.0), sc=(sg, 1, 1)):
                wing()
                if cobras:
                    uraeus()


def frame_stone():
    C, R, S = FRAME_S['C'], FRAME_S['R'], FRAME_S['S']
    prof = prof_pts(PROF_S)
    with obj('ps_corner', extras=dict(role='corner')):
        sq = [(0.0, 0.0), (C, 0.0), (C, -C), (0.0, -C)]
        slab(sq, 0.0, 0.048, K('ps_c'), K('stone'), bev=0.004, uvo=(0.0, -C))
        rail([(0.0, 0.0), (C, 0.0), (C, -C), (0.0, -C)], [(0.0, 0.044), (0.002, 0.052), (0.006, 0.054), (0.01, 0.05), (0.012, 0.046)], K('gilt_rope'),
             inward='cw', closed=True)
        # the pilaster: a dressed panel, a fluted shaft, an inlaid collar and a lotus capital fanning out of it
        px = C / 2
        pan = rounded_rect(0.168, 0.168, 0.01, n=3, cx=px, cy=-C / 2)
        slab(pan, 0.046, 0.053, K('ps_pan'), K('stone'), bev=0.002, uvo=(px - 0.084, -C / 2 - 0.084))
        shaft = [(px - 0.026, -0.152), (px + 0.026, -0.152), (px + 0.026, -C + 0.004), (px - 0.026, -C + 0.004)]
        slab(shaft, 0.05, 0.06, K('ps_shaft'), K('stone'), bev=0.003, uvo=(px - 0.026, -C + 0.004))
        for (y0, y1, mat) in ((-0.124, -0.131, 'gilt'), (-0.131, -0.138, 'lapis'), (-0.138, -0.145, 'carn'), (-0.145, -0.152, 'gilt')):
            slab([(px - 0.036, y0), (px + 0.036, y0), (px + 0.036, y1), (px - 0.036, y1)], 0.052, 0.063, K(mat), bev=0.0012)
        for ang, L, wd, inl, z in ((58, 0.058, 0.026, 'turq', 0.0), (-58, 0.058, 0.026, 'turq', 0.0), (29, 0.072, 0.031, 'carn', 0.002),
                                   (-29, 0.072, 0.031, 'carn', 0.002), (0, 0.086, 0.036, 'lapis', 0.004)):
            with at((px, -0.128, 0.053 + z), roll=-math.radians(ang)):
                petal(L, wd, inl)
    for o in ('t', 'b', 'l', 'r'):
        for k in range(3):
            nm = 'ps_edge_%d' % k if o == 't' else 'ps_edge_%s_%d' % (o, k)
            with obj(nm, extras=dict(role='edge', side=o)):
                rail([(0.0, 0.0), (S, 0.0)], prof, K('ps_e%s%d' % ('' if o == 't' else o, k)), inward='cw')
                # a stone rib across the sunk band at the segment's head, a gem set in it
                slab([(0.0, -0.025), (0.007, -0.025), (0.007, -0.097), (0.0, -0.097)], 0.022, 0.04, K('stone'), bev=0.0015)
                gem((0.0035, -0.061, 0.04), 0.0056, 'carn' if k % 2 == 0 else 'lapis')
    with obj('ps_crest', extras=dict(role='crest')):
        with at((0.0, CREST['cy'], CREST['z'])):
            winged_sun(1.0)
    fill('ps_fill', 'papyrus', FRAME_S['fz'])


def strap_ring(x, z_front, mp, w=0.014):
    """an iron band wrapped round the plank at x (built in the yz plane, turned into place)"""
    H, Z = BTN['H'], BTN['Z']
    o = 0.0035
    path = [(-o, 0.0 + o), (Z + o, 0.0 + o), (Z + o, -H - o), (-o, -H - o)]
    prof = [(0.0, 0.0), (-0.0035, 0.0006), (-0.0045, 0.003), (-0.0045, w - 0.003), (-0.0035, w - 0.0006), (0.0, w)]
    with at((x + w / 2, 0.0, 0.0), yaw=-math.pi / 2):
        rail(path, prof, mp, inward='cw', closed=True, want=(0, 1, 0), test=2)


def fleur(cx, cy, z, mp):
    """a forged fleur-de-lis finial pointing out along -x from (cx, cy): a spear petal, two petals rolling into
    curls, a collar, a stem back toward the label"""
    with at((cx, cy, z)):
        slab([(0.0, 0.0), (-0.006, 0.0062), (-0.019, 0.0045), (-0.03, 0.0), (-0.019, -0.0045), (-0.006, -0.0062)], 0.0, 0.0048, mp, bev=0.0012)
        slab([(0.002, 0.012), (0.007, 0.012), (0.007, -0.012), (0.002, -0.012)], 0.0, 0.0058, mp, bev=0.001)
        slab([(0.007, 0.0028), (0.016, 0.0018), (0.016, -0.0018), (0.007, -0.0028)], 0.0, 0.0038, mp, bev=0.0008)
        for sg in (1, -1):
            with at((0.0, 0.0, 0.0), sc=(1, sg, 1)):
                c = np.array([-0.01, 0.014])
                a0 = math.atan2(0.006 - c[1], 0.002 - c[0])
                r0 = float(np.hypot(0.012, 0.008))
                T = 1.55 * math.pi
                pts = []
                for k in range(16):
                    a = a0 + T * k / 15
                    r = r0 * (1 - 0.55 * k / 15)
                    pts.append((c[0] + math.cos(a) * r, c[1] + math.sin(a) * r, 0.0026))
                tube2(pts, np.linspace(0.0027, 0.0013, 16), mp, n=5)


def buttons():
    H, Z, S, c = BTN['H'], BTN['Z'], BTN['S'], BTN['ch']
    prof = prof_pts(PROF_B)
    capP, tipP = cap_poly(), tip_poly()
    fer = [(0.0, -0.003), (0.0, 0.004), (0.002, 0.0066), (0.007, 0.0066), (0.009, 0.004), (0.009, 0.0)]
    for st in ('idle', 'hover', 'press'):
        metal = K('brass') if st == 'hover' else K('iron')
        for k in range(2):
            with obj(f'btn_{st}_m_{k}', extras=dict(role='mid')):
                rail([(0.0, 0.0), (S, 0.0)], prof, K(f'b_{st}_m{k}'), inward='cw', ring_closed=True)
        with obj(f'btn_{st}_l', extras=dict(role='cap')):
            slab(capP, 0.0, Z, K(f'b_{st}_cap'), K('pine_end'), bev=c, uvo=tuple(capP.min(0)), back=True)
            # a forged ferrule round the end, a fleur-de-lis finial on the face, an iron band at the joint
            rail(capP[1:-1], fer, metal, inward='ccw', z0=Z - 0.0025)
            fleur(-0.031, -H / 2, Z, metal)
            strap_ring(-0.012, Z, metal)
        with obj(f'btn_{st}_tip', extras=dict(role='tip')):
            slab(tipP, 0.0, Z, K(f'b_{st}_tip'), K('pine_end'), bev=c, uvo=tuple(tipP.min(0)), back=True)
            # an iron chevron shoe on the point, a rosette rivet
            rail(tipP[1:-1], fer, metal, inward='cw', z0=Z - 0.0025)
            zlathe((BTN['tip'] - 0.03, -H / 2, Z), [(0.0105, 0.0), (0.0105, 0.0018), (0.0084, 0.0036), (0.0044, 0.0052), (0.0, 0.0058)], metal, n=4,
                   caps=(False, True))


def ribbon():
    H, S, T = RIB['H'], RIB['S'], RIB['tail']
    wave = lambda x: 0.01 * np.sin(x / S * 2 * math.pi)
    for k in range(2):
        with obj(f'rib_m_{k}', extras=dict(role='mid')):
            B.sheet(12, 4, lambda U, Vv: np.stack([U * S, -Vv * H, wave(U * S) + 0.004 * np.sin(Vv * math.pi)], -1), K('rib', ds=True),
                    uvfn=lambda U, Vv, P: (U * S, (1 - Vv) * H + 0.004), flip=True)
            for y in (-0.003, -H + 0.003):
                xs = np.linspace(0, S, 13)
                tube2(np.stack([xs, np.full(13, y), wave(xs) + 0.002], 1), 0.0042, K('gilt'), n=5, twist=6.0, caps=(False, False))
    with obj('rib_l', extras=dict(role='cap')):
        # the fold: the band turns back and down behind itself, then a swallowtail
        def fold(U, Vv):
            x = -0.016 * np.sin(U * math.pi)
            y = -Vv * H - U * 0.045
            z = -U * 0.03
            return np.stack([x, y, z], -1)
        B.sheet(6, 4, fold, K('rib', ds=True), uvfn=lambda U, Vv, P: (U * 0.05, (1 - Vv) * H + 0.004), flip=True)

        def tail(U, Vv):
            x = -U * T
            y = -0.045 - Vv * H + 0.01 * np.sin(U * math.pi)
            z = -0.03 + 0.008 * np.sin(U * 2.6)
            return np.stack([x, y, z], -1)

        def keep(u, v, i, j):
            # the swallowtail notch: cut a V into the free end
            return not (u > 0.72 and abs(v - 0.5) < (u - 0.72) * 1.9)

        B.sheet(10, 6, tail, K('rib_tail', ds=True), keep=keep, uvfn=lambda U, Vv, P: (U * T, (1 - Vv) * H + 0.004))


def plaque():
    H, S, E = PLQ['H'], PLQ['S'], PLQ['end']
    prof = prof_pts(PROF_P)
    for k in range(2):
        with obj(f'plq_m_{k}', extras=dict(role='mid')):
            rail([(0.0, 0.0), (S, 0.0)], prof, K('plq', off=(k * 0.07, 0.0)), inward='cw')
    with obj('plq_l', extras=dict(role='cap')):
        # a rounded cartouche end with a gilt bead, a gilt volute curling out of it
        P = arc((0.0, -H / 2), H / 2, math.pi / 2, 3 * math.pi / 2, 14)
        P = np.vstack([[(0.004, 0.0)], P, [(0.004, -H)]])
        slab(P, 0.0, 0.022, K('plq_end'), K('plq_end'), bev=0.003)
        rail(P[1:-1], [(0.0, 0.0), (0.0, 0.02), (0.004, 0.028), (0.01, 0.03), (0.016, 0.026), (0.018, 0.022)], K('gilt'), inward='ccw')
        for sgn in (1, -1):
            t = np.linspace(0, 2.4 * math.pi, 40)
            r = 0.034 * np.exp(-t * 0.22)
            cx, cy = -E + 0.03, -H / 2 + sgn * 0.034
            pts = np.stack([cx + np.cos(t + math.pi * 0.5) * r * -1, cy + sgn * np.sin(t + math.pi * 0.5) * r, 0.024 + t * 0.001], 1)
            tube2(pts, np.linspace(0.0075, 0.0035, 40), K('gilt'), n=7)


def resample(P, step):
    """a closed polyline resampled every ~step: points, their arc length, tangents, inward (left) normals, length"""
    P = np.asarray(P, float)
    Q = np.vstack([P, P[:1]])
    cum = np.concatenate([[0.0], np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))])
    L = float(cum[-1])
    n = max(8, int(round(L / step)))
    s = np.arange(n) * L / n
    X = np.stack([np.interp(s, cum, Q[:, 0]), np.interp(s, cum, Q[:, 1])], 1)
    T = np.roll(X, -1, 0) - np.roll(X, 1, 0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    N = np.stack([-T[:, 1], T[:, 0]], 1)
    return X, s, T, N, L


def emb_eye():
    """the wedjat: an ivory eye with an onyx pupil, gilt lids, brow, the falcon's drop and spiral"""
    g = K('gilt')
    u = np.linspace(0, 1, 12)
    xs = -0.024 + u * 0.046
    upper = np.stack([xs, 0.0115 * np.sin(u * math.pi) ** 0.8, np.full(12, 0.0042)], 1)
    lower = np.stack([xs, -0.0085 * np.sin(u * math.pi) ** 0.9, np.full(12, 0.0042)], 1)
    almond = np.vstack([upper[:, :2], lower[::-1][1:-1, :2]])
    slab(almond, 0.0, 0.0034, K('ivory'), bev=0.0008)
    zlathe((-0.001, 0.0012, 0.0028), [(0.0075, 0.0), (0.0074, 0.0016), (0.0058, 0.0042), (0.003, 0.0058), (0.0, 0.0062)], K('onyx'), n=14, caps=(False, True))
    tube2(np.vstack([upper, [(0.034, 0.0045, 0.0042)]]), 0.0021, g, n=5)
    tube2(lower, 0.0019, g, n=5)
    ub = np.linspace(0, 1, 10)
    tube2(np.stack([-0.026 + ub * 0.054, 0.019 + 0.006 * np.sin(ub * math.pi) - 0.003 * ub, np.full(10, 0.0042)], 1), np.linspace(0.0029, 0.002, 10), g, n=5)
    tube2([(-0.004, -0.008, 0.0042), (-0.006, -0.02, 0.0042), (-0.007, -0.031, 0.0042)], np.array([0.0021, 0.0021, 0.0034]), g, n=5)
    c = (0.021, -0.026)
    sp = [(0.004, -0.0085, 0.0042), (0.011, -0.014, 0.0042)]
    for k in range(12):
        a = math.radians(135) - k / 11 * math.radians(290)
        r = 0.0072 * (1 - 0.6 * k / 11)
        sp.append((c[0] + math.cos(a) * r, c[1] + math.sin(a) * r, 0.0042))
    tube2(sp, np.linspace(0.0021, 0.0013, len(sp)), g, n=5)


def emb_scarab():
    """Khepri: a domed scarab rolling a carnelian sun, its six legs raised and spread"""
    g = K('gilt')
    with at((0.0, -0.003, 0.0)):
        with at((0.0, -0.014, 0.0), sc=(1.0, 1.28, 1.0)):
            zlathe((0, 0, 0), [(0.019, 0.0), (0.0188, 0.003), (0.016, 0.0068), (0.011, 0.0092), (0.0, 0.0102)], g, n=20, caps=(False, True))
        tube2([(0.0, -0.037, 0.0058), (0.0, -0.026, 0.0098), (0.0, -0.012, 0.0108), (0.0, 0.0015, 0.0096)], 0.001, K('iron'), n=4)
        with at((0.0, 0.0115, 0.0), sc=(1.3, 0.72, 1.0)):
            zlathe((0, 0, 0), [(0.0128, 0.0), (0.0126, 0.003), (0.01, 0.0062), (0.0, 0.0074)], g, n=16, caps=(False, True))
        head = [(-0.007, 0.017), (0.007, 0.017), (0.0085, 0.0225), (0.0055, 0.0265), (0.0025, 0.0245), (0.0, 0.0275), (-0.0025, 0.0245), (-0.0055, 0.0265),
                (-0.0085, 0.0225)]
        slab(head, 0.0, 0.0052, g, bev=0.0009)
        for sx in (-1, 1):
            for P2 in (((0.009, 0.014), (0.017, 0.022), (0.013, 0.031), (0.0075, 0.0345)), ((0.012, 0.004), (0.024, 0.006), (0.03, -0.004)),
                       ((0.014, -0.016), (0.024, -0.024), (0.026, -0.036))):
                tube2([(sx * x, y, 0.0035) for x, y in P2], 0.0017, g, n=4)
        zlathe((0.0, 0.037, 0.0), [(0.008, 0.0), (0.0079, 0.002), (0.006, 0.0055), (0.0032, 0.0072), (0.0, 0.0076)], K('carn'), n=16, caps=(False, True),
               gauge=g_oct)


def emb_ankh():
    g = K('gilt')
    t = np.linspace(0, 2 * math.pi, 22)
    tube2(np.stack([0.0095 * np.cos(t), 0.0175 + 0.0125 * np.sin(t), np.full(22, 0.0045)], 1), 0.0036, g, n=6, caps=(False, False))
    slab([(-0.026, -0.0055), (-0.004, -0.0032), (0.004, -0.0032), (0.026, -0.0055), (0.026, 0.0055), (0.004, 0.0032), (-0.004, 0.0032), (-0.026, 0.0055)],
         0.0, 0.0078, g, bev=0.0014)
    slab([(-0.0042, 0.0), (0.0042, 0.0), (0.0095, -0.038), (-0.0095, -0.038)], 0.0, 0.0072, g, bev=0.0014)


def emb_cylinder():
    """a gilt revolver cylinder: six fluted chambers, three loaded (brass heads), a centre pin"""
    zlathe((0, 0, 0), [(0.029, 0.0), (0.03, 0.003), (0.03, 0.008), (0.028, 0.011), (0.009, 0.011), (0.007, 0.0125), (0.0, 0.0125)], K('gilt'), n=12,
           caps=(False, True), gauge=g_hex)
    for i in range(6):
        a = i * math.pi / 3
        p = (math.cos(a) * 0.019, math.sin(a) * 0.019, 0.011)
        if i % 2 == 0:
            zlathe(p, [(0.0072, 0.0), (0.0072, 0.0012), (0.006, 0.0018), (0.0025, 0.0018), (0.0025, 0.0024), (0.0, 0.0024)], K('brass'), n=16, caps=(False, True),
                   gauge=g_oct)
        else:
            zlathe(p, [(0.0068, 0.0), (0.0068, 0.0004), (0.0, 0.0004)], K('hole'), n=16, caps=(False, True), gauge=g_oct)
    stud((0, 0, 0.0125), r=0.0045, h=0.003, mp=K('iron'))


EMBLEMS = dict(eye=emb_eye, scarab=emb_scarab, ankh=emb_ankh, cylinder=emb_cylinder)


def tarot_dims():
    W, H = CARD['W'], CARD['H']
    xw, yw = W / 2 - TB, H / 2 - TB
    ys, ya = yw - 0.082, yw - 0.006
    return xw, yw, ys, ya


def tarot():
    """the hero frame: a double filigree border (a gilt wire vine with curls over it, a lapis channel set with
    carnelian gems), an arched top under a winged sun that carries the number, four large suit bosses (eye,
    scarab, ankh, revolver cylinder), lozenges mid-side, a raised cartouche nameplate with an engraved border"""
    W, H = CARD['W'], CARD['H']
    xw, yw, ys, ya = tarot_dims()
    boss = [(-1, 1, 'eye'), (1, 1, 'scarab'), (-1, -1, 'ankh'), (1, -1, 'cylinder')]
    bc = [(sx * (W / 2 - 0.05), sy * (H / 2 - 0.05)) for sx, sy, _ in boss]
    loz = [(sx * (W / 2 - 0.032), 0.0) for sx in (-1, 1)]
    crest_y = H / 2 - 0.042

    def free(p, pad=0.0):
        x, y = p
        if any(math.hypot(x - c[0], y - c[1]) < 0.068 + pad for c in bc):
            return False
        if any(abs(x - c[0]) < 0.04 + pad and abs(y) < 0.075 + pad for c in loz):
            return False
        if abs(x) < 0.22 + pad and y > crest_y - 0.05:
            return False
        if abs(x) < 0.2 + pad and y < NAME['cy'] + NAME['h'] / 2 + 0.01:
            return False
        return True

    with obj('tarot_frame', extras=dict(role='tarot')):
        P = card_outline()
        rail(P, prof_pts(PROF_T), K('tarot'), inward='ccw', closed=True)
        # the wire vine over the outer filigree band: a sine with a curl tucked under each crest
        X, s, T, N, L = resample(offset_poly(P, 0.026), 0.008)
        lam = L / max(1, round(L / 0.07))
        A = 0.0045
        off = A * np.sin(2 * math.pi * s / lam)
        V = X + N * off[:, None]
        keep = np.array([free(p) for p in X])
        runs, cur = [], []
        for i in range(len(X)):
            if keep[i]:
                cur.append(i)
            elif cur:
                runs.append(cur)
                cur = []
        if cur:
            if runs and runs[0][0] == 0:
                runs[0] = cur + runs[0]
            else:
                runs.append(cur)
        for run in runs:
            if len(run) < 3:
                continue
            pts = [(V[i][0], V[i][1], 0.0212) for i in run]
            tube2(pts, 0.0022, K('gilt'), n=5)
        j = 0
        sc = lam / 4
        while sc < L:
            i = int(round(sc / L * len(X))) % len(X)
            sg = 1 if j % 2 == 0 else -1
            if keep[i] and keep[(i + 2) % len(X)] and keep[(i - 2) % len(X)]:
                e1, e2 = N[i] * sg, T[i] * (1 if (j // 2) % 2 == 0 else -1)
                pts = []
                for k in range(10):
                    a = -k / 9 * 1.6 * math.pi
                    r = A * (1 - 0.62 * k / 9)
                    q = X[i] + r * (math.cos(a) * e1 + math.sin(a) * e2)
                    pts.append((q[0], q[1], 0.0208))
                tube2(pts, np.linspace(0.0017, 0.001, 10), K('gilt'), n=4)
            sc += lam / 2
            j += 1
        # carnelian gems along the lapis channel
        Xg, sg_, _, _, Lg = resample(offset_poly(P, 0.051), 0.085)
        for p in Xg:
            if free(p, 0.01):
                gem((p[0], p[1], 0.0095), 0.0046, 'carn')
        # the arch: spandrels chased in gilt over lapis, a gilt rope moulding along the curve, small imposts
        hh = ya - ys
        Ra = (xw ** 2 + hh ** 2) / (2 * hh)
        cyA = ya - Ra
        a0, a1 = math.atan2(ys - cyA, -xw), math.atan2(ys - cyA, xw)
        arcP = np.array([(math.cos(a) * Ra, cyA + math.sin(a) * Ra) for a in np.linspace(a0, a1, 25)])
        for half in (arcP[:13], arcP[12:]):
            if half[0][0] < 0:
                sp = np.vstack([half, [(0.0, yw + 0.004), (-xw, yw + 0.004)]])
            else:
                sp = np.vstack([half, [(xw, yw + 0.004), (0.0, yw + 0.004)]])
            slab(sp, 0.004, 0.012, K('tspan'), K('gilt'), bev=0.0012, uvo=(-xw, ys))
        rail(arcP, [(-0.004, 0.006), (-0.004, 0.012), (-0.001, 0.0165), (0.004, 0.0185), (0.009, 0.0155), (0.011, 0.01), (0.011, 0.005)], K('gilt_rope'),
             inward='cw')
        for sx in (-1, 1):
            slab([(sx * xw, ys + 0.004), (sx * (xw - 0.016), ys + 0.004), (sx * (xw - 0.012), ys - 0.012), (sx * xw, ys - 0.016)], 0.0, 0.017, K('gilt'),
                 bev=0.0015)
            gem((sx * (xw - 0.007), ys - 0.004, 0.017), 0.004, 'lapis')
        # the suit seals, raised clear of the border: a rope-rimmed gilt cartouche cut square with stepped corners
        # (no round bosses), a lapis well with the emblem in it, a lozenge stud on each flat
        for (sx, sy, emb), c in zip(boss, bc):
            zlathe((c[0], c[1], 0.0), [(0.052, 0.0), (0.052, 0.027), (0.049, 0.035), (0.044, 0.04), (0.04, 0.037), (0.039, 0.033)], K('gilt_rope'),
                   caps=(False, False), gauge=g_step)
            zlathe((c[0], c[1], 0.0), [(0.039, 0.033), (0.038, 0.031), (0.0, 0.031)], K('lapis'), caps=(False, True), gauge=g_step)
            for k in range(4):
                a = k * math.pi / 2
                stud((c[0] + math.cos(a) * 0.0465, c[1] + math.sin(a) * 0.0465, 0.04), r=0.0034, h=0.003, mp=K('gilt'))
            with at((c[0], c[1], 0.031)):
                EMBLEMS[emb]()
        # lozenges mid-side, a carnelian in each, C-scrolls above and below
        for (x, y) in loz:
            dia = np.array([(x, 0.052), (x - 0.03, 0.0), (x, -0.052), (x + 0.03, 0.0)])
            slab(dia, 0.0, 0.034, K('gilt'), bev=0.003)
            slab(offset_poly(dia, 0.0075), 0.033, 0.0355, K('lapis'), bev=0.0008)
            gem((x, 0.0, 0.0355), 0.0085, 'carn')
            for sy in (-1, 1):
                t_ = np.linspace(0, 1.5 * math.pi, 10)
                pts = [(x + math.sin(a) * 0.009 * (1 - 0.5 * a / 4.7) * (1 if x > 0 else -1), sy * (0.07 + math.cos(a) * 0.009 * (1 - 0.5 * a / 4.7)), 0.031)
                       for a in t_]
                tube2(pts, np.linspace(0.0028, 0.0014, 10), K('gilt'), n=5)
        # the crest: a winged sun over the arch, its well the number's ground
        with at((0.0, crest_y, 0.022)):
            winged_sun(0.75, well='carn', flat=True, cobras=False)
        # the nameplate: a raised gilt cartouche, its border engraved, a lapis field, a gem at each end
        npl = name_poly()
        with at((0.0, NAME['cy'], 0.0)):
            slab(npl, 0.0, NAME['z'], K('tplate'), K('gilt'), bev=0.004, uvo=tuple(npl.min(0)))
            Pc = npl if signed_area(npl) > 0 else npl[::-1]
            slab(offset_poly(Pc, 0.02), NAME['z'] - 0.002, NAME['z'] + 0.0015, K('lapis'), bev=0.0008)
            for sx in (-1, 1):
                gem((sx * (NAME['w'] / 2 - 0.011), 0.0, NAME['z']), 0.0058, 'carn')
    return crest_y


def medallion():
    # an angular seal, not a disc: the turning cut to a chamfered square (flats on the axes, cut corners)
    with obj('medallion', extras=dict(role='medallion')):
        prof = [(r, z) for (r, z), _ in MEDAL]
        zlathe((0.0, 0.0, 0.0), prof, K('medal'), n=96, caps=(False, False), gauge=g_chamf)
        for i in range(8):
            a = i * math.pi / 4
            g = float(g_chamf(np.array([a]))[0])
            stud((math.cos(a) * 0.095 * g, math.sin(a) * 0.095 * g, 0.019), r=0.0055, h=0.005, mp=K('gilt'))
    with obj('coin_rim', extras=dict(role='coin')):
        zlathe((0.0, 0.0, 0.0), [(0.1, 0.0), (0.1, 0.012), (0.096, 0.014), (0.084, 0.012), (0.08, 0.008), (0.08, 0.0)], K('gilt'), n=96,
               caps=(False, False), gauge=g_chamf)
        for i in range(24):
            a = i * math.pi / 12
            g = float(g_chamf(np.array([a]))[0])
            stud((math.cos(a) * 0.09 * g, math.sin(a) * 0.09 * g, 0.013), r=0.0036, h=0.003, mp=K('gilt'), n=6)


def slider():
    H, S, E = SLD['H'], SLD['S'], SLD['end']
    prof = prof_pts(PROF_SL)
    for k in range(2):
        with obj(f'sld_m_{k}', extras=dict(role='mid')):
            rail([(0.0, 0.0), (S, 0.0)], prof, K('sld', off=(k * 0.05, 0.0)), inward='cw')
            tube2([(0.0, SLD['rodY'], SLD['rodZ']), (S, SLD['rodY'], SLD['rodZ'])], 0.0055, K('brass'), n=8, caps=(False, False))
    with obj('sld_l', extras=dict(role='cap')):
        slab([(0.0, 0.0), (-E + 0.006, 0.0), (-E, -0.006), (-E, -H + 0.006), (-E + 0.006, -H), (0.0, -H)], 0.0, 0.036, K('brass'), bev=0.003)
        for y in (-0.016, -H + 0.016):
            stud((-E / 2, y, 0.036), r=0.0045, h=0.0035, mp=K('iron'))
    with obj('sld_lever', extras=dict(role='lever')):
        zlathe((0.0, 0.0, 0.012), [(0.02, 0.0), (0.02, 0.008), (0.016, 0.014), (0.006, 0.016), (0.0, 0.016)], K('brass'), n=12, caps=(False, True), gauge=g_hex)
        slab([(-0.008, 0.0), (0.008, 0.0), (0.0055, 0.1), (-0.0055, 0.1)], 0.02, 0.032, K('brass'), bev=0.002)
        with at((0.0, 0.098, 0.026)):
            B.lathe([(0.007, 0.0), (0.009, 0.004), (0.007, 0.008), (0.012, 0.016), (0.016, 0.03), (0.014, 0.042), (0.008, 0.05), (0.0, 0.052)], K('walnut'),
                    n=8, caps=(True, True))  # an eight-faced knob, whittled, not turned round
            B.lathe([(0.0085, -0.004), (0.0095, -0.002), (0.0095, 0.004), (0.0085, 0.006)], K('brass'), n=8, caps=(False, False))


def toggle():
    with obj('tgl_cyl', extras=dict(role='cylinder')):
        prof = [(0.064, -0.06), (0.07, -0.054), (0.07, -0.006), (0.066, 0.0), (0.024, 0.0), (0.02, 0.004), (0.0, 0.004)]
        zlathe((0.0, 0.0, 0.0), [(r * 1.08, z) for r, z in prof], K('iron'), n=36, caps=(False, True), gauge=g_hex)
        for i in range(6):
            a = math.pi / 2 + i * math.pi / 3
            p = (math.cos(a) * 0.042, math.sin(a) * 0.042)
            if i % 2 == 0:
                zlathe((p[0], p[1], 0.0), [(0.016, 0.0), (0.016, 0.003), (0.0145, 0.0045), (0.0052, 0.0045), (0.0052, 0.0052), (0.0, 0.0052)],
                       K('brass'), n=16, caps=(False, True), gauge=g_oct)
            else:
                zlathe((p[0], p[1], 0.0), [(0.0155, 0.0), (0.0155, 0.0008), (0.0, 0.0008)], K('hole'), n=16, caps=(False, True), gauge=g_oct)
    with obj('tgl_frame', extras=dict(role='frame')):
        P = arc((0.0, 0.0), 0.088, math.radians(160), math.radians(20), 4)  # a stepped hood of three faces
        rail(P, [(0.0, 0.0), (0.0, 0.01), (0.003, 0.016), (0.012, 0.016), (0.015, 0.01), (0.015, 0.0)], K('iron'), inward='cw')
        slab([(-0.012, 0.104), (0.012, 0.104), (0.0, 0.084)], 0.012, 0.024, K('gilt'), bev=0.002)
        for a in (160, 20):
            stud((math.cos(math.radians(a)) * 0.096, math.sin(math.radians(a)) * 0.096, 0.016), r=0.007, h=0.006, mp=K('brass'))


def tooltip():
    H, S, E = TIP['H'], TIP['S'], TIP['end']
    rag = lambda x, s: 0.0035 * np.sin(x / S * 2 * math.pi * 5 + s) + 0.002 * np.sin(x / S * 2 * math.pi * 11 + s * 2)
    for k in range(2):
        with obj(f'tip_m_{k}', extras=dict(role='mid')):
            def fn(U, Vv):
                x = U * S
                top, bot = rag(x, 1.0 + k), -H + rag(x, 4.0 + k)
                y = top + (bot - top) * Vv
                return np.stack([x, y, 0.004 * np.sin(Vv * math.pi) + 0.002 * np.cos(U * 2 * math.pi)], -1)
            B.sheet(10, 4, fn, K('tip_paper', ds=True, off=(k * 0.03, 0.0)), uvfn=lambda U, Vv, P: (U * S, (1 - Vv) * H + 0.004), flip=True)
    with obj('tip_l', extras=dict(role='cap')):
        def fn(U, Vv):
            x = -U * E
            y = -Vv * H
            x = x - (U > 0.98) * 0.0 + (U ** 3) * (0.006 * np.sin(Vv * 19.0) + 0.004 * np.sin(Vv * 41.0))
            z = 0.004 * np.sin(Vv * math.pi) + 0.012 * np.clip(U - 0.6, 0, 1) ** 2 * (Vv > 0.7)
            return np.stack([x, y, z], -1)
        B.sheet(4, 6, fn, K('tip_paper', ds=True), uvfn=lambda U, Vv, P: (0.02 + (1 - U) * E * 0.6, (1 - Vv) * H + 0.004))
    with obj('tip_tack', extras=dict(role='tack')):
        zlathe((0.0, 0.0, 0.0), [(0.016, 0.0), (0.016, 0.002), (0.0132, 0.004), (0.007, 0.007), (0.0, 0.0075)], K('brass'), n=4, caps=(False, True))


def dividers():
    S = DIV['S']
    gp = [(0.0, 0.0), (0.0, 0.004), (0.003, 0.009), (0.008, 0.011), (0.013, 0.009), (0.016, 0.004), (0.016, 0.0)]
    for k in range(2):
        with obj(f'div_gilt_m_{k}', extras=dict(role='mid')):
            rail([(0.0, 0.008), (S, 0.008)], gp, K('gilt', off=(k * 0.05, 0.0)), inward='cw')
            if k == 1:
                stud((S / 2, 0.0, 0.011), r=0.0045, h=0.004, mp=K('gilt'))
        with obj(f'div_rope_m_{k}', extras=dict(role='mid')):
            xs = np.linspace(0, S, 9)
            tube2(np.stack([xs, 0.003 * np.sin(xs / S * 2 * math.pi * 2), np.full(9, 0.008)], 1), 0.0075, K('rope', off=(k * 0.03, 0.0)), n=7,
                  caps=(False, False))
    with obj('div_gilt_mid', extras=dict(role='mid')):
        dia = [(-0.05, 0.0), (0.0, 0.026), (0.05, 0.0), (0.0, -0.026)]
        slab(dia, 0.0, 0.012, K('gilt'), bev=0.003)
        with at((0.0, 0.0, 0.0), sc=(1.35, 0.8, 1.0)):
            zlathe((0.0, 0.0, 0.012), [(0.0145, 0.0), (0.0145, 0.002), (0.011, 0.006), (0.0, 0.008)], K('lapis'), n=4, caps=(False, True))
        for sx in (-1, 1):
            stud((sx * 0.03, 0.0, 0.009), r=0.004, h=0.0035, mp=K('gilt'))
    with obj('div_gilt_end', extras=dict(role='cap')):
        with at((0.0, 0.0, 0.008), roll=math.pi / 2):
            B.lathe([(0.0, 0.0), (0.008, 0.004), (0.006, 0.01), (0.011, 0.018), (0.008, 0.026), (0.003, 0.034), (0.0, 0.04)], K('gilt'), n=8, caps=(False, False))
    with obj('div_rope_end', extras=dict(role='cap')):
        with at((0.0, 0.0, 0.008), roll=math.pi / 2):
            B.lathe([(0.0, -0.002), (0.0085, 0.0), (0.014, 0.006), (0.015, 0.014), (0.012, 0.02), (0.008, 0.024), (0.0, 0.026)], K('rope'), n=8, lobes=3,
                    lobe_amp=0.15, caps=(False, False))
            for i in range(5):
                a = i * 2 * math.pi / 5
                tube2([(0.0, 0.024, 0.0), (math.cos(a) * 0.006, 0.04, math.sin(a) * 0.006), (math.cos(a) * 0.01, 0.05 + 0.004 * (i % 2), math.sin(a) * 0.01)],
                      0.0022, K('rope'), n=4)


# =============================================================================== Blender type: glyphs and the logo
GL_CHARS = [chr(c) for c in range(0x41, 0x5B)] + [chr(c) for c in range(0x61, 0x7B)] + [chr(c) for c in range(0x30, 0x3A)] + list(".,:;'!?-+%/&()#\"")
GLYPH = {}
TEXT_MESHES = {}
TEXT_OUT = {}
LOGO = {}
OUTLINE = 0.04  # the letters' ink outline, em


def blender_type():
    """Alagard set in Blender: every glyph extruded and bevelled, the logo's layers (verts in em, +z the face)"""
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    font = bpy.data.fonts.load(FONT)
    cu = bpy.data.curves.new('t', 'FONT')
    cu.font = font
    cu.size = 1.0
    ob = bpy.data.objects.new('t', cu)
    bpy.context.scene.collection.objects.link(ob)

    def mesh(body, extrude, bevel, res, offset=0.0):
        cu.body = body
        cu.extrude = extrude
        cu.bevel_depth = bevel
        cu.bevel_resolution = res
        cu.offset = offset
        dg = bpy.context.evaluated_depsgraph_get()
        dg.update()
        me = ob.evaluated_get(dg).to_mesh()
        V = np.array([v.co[:] for v in me.vertices], float)
        F = [tuple(p.vertices) for p in me.polygons]
        ob.evaluated_get(dg).to_mesh_clear()
        return V, F

    def width(body):
        V, _ = mesh(body, 0.0, 0.0, 0)
        return float(V[:, 0].max() - V[:, 0].min()) if len(V) else 0.0

    # Blender lays the font at its own scale: calibrate the advances against Pillow's
    adv_H = width('HH') - width('H')
    pf = ImageFont.truetype(FONT, 1000)
    k = adv_H / (pf.getlength('H') / 1000)
    Vh, _ = mesh('H', 0.0, 0.0, 0)
    cap = float(Vh[:, 1].max() - Vh[:, 1].min())
    base = float(Vh[:, 1].min())
    GLYPH['cap'], GLYPH['base'] = cap, base
    GLYPH['space'] = pf.getlength(' ') / 1000 * k
    for ch in GL_CHARS:
        V, F = mesh(ch, 0.05, 0.012, 0)
        if not len(V):
            continue
        V[:, 2] += 0.05  # the back face at z = 0, the face at +0.112
        TEXT_MESHES['gl_%d' % ord(ch)] = (V, F, pf.getlength(ch) / 1000 * k)
        # the ink outline: the letter grown by OUTLINE, flat, laid just behind it
        Vo, Fo = mesh(ch, 0.0, 0.0, 0, offset=OUTLINE)
        if len(Vo):
            Vo[:, 2] = 0.0
            TEXT_OUT['go_%d' % ord(ch)] = (Vo, Fo)
    # the logo: gilt "dust", enamel "UP", on a walnut silhouette board on an iron backing
    adv_dust = pf.getlength('dust') / 1000 * k
    Vd, Fd = mesh('dust', 0.07, 0.022, 1)
    Vu, Fu = mesh('UP', 0.07, 0.022, 1)
    Vu[:, 0] += adv_dust + 0.03
    Vb, Fb = mesh('dustUP', 0.03, 0.012, 0, offset=0.07)
    Vi, Fi = mesh('dustUP', 0.02, 0.008, 0, offset=0.1)
    LOGO.update(dust=(Vd, Fd), up=(Vu, Fu), board=(Vb, Fb), iron=(Vi, Fi), adv_dust=adv_dust)
    print('type: %d glyphs, cap %.3f em, k %.3f' % (len(TEXT_MESHES), cap, k))


def logo_dims():
    # (dust width, letter height, UP width) before Blender has set them: generous estimates for the textures
    return (2.3, 0.9, 1.3)


def emit_text(V, F, front, side, uvo, d_front=1.0, sidez=None, back=True):
    """a Blender type mesh: faces toward +z take the front map (planar), the rest the side map (back: keep the faces
    that look away, which a UI piece never shows)"""
    V = np.asarray(V, float)
    Ff, Uf, Fs, Us = [], [], [], []
    for f in F:
        n = face_normal(V, f)
        p = V[list(f)]
        if not back and n[2] < -0.55:
            continue
        if n[2] > 0.55:
            Ff.append(f)
            Uf.append(tuple(((q[0] - uvo[0]) * d_front, (q[1] - uvo[1]) * d_front) for q in p))
        else:
            Fs.append(f)
            ax = 0 if abs(n[0]) < abs(n[1]) else 1
            Us.append(tuple((q[ax], q[2]) for q in p))
    if Ff:
        emit(V, Ff, Uf, front)
    if Fs:
        emit(V, Fs, Us, side)


def glyphs():
    for nm, (V, F, adv) in TEXT_MESHES.items():
        with obj(nm, extras=dict(role='glyph', adv=round(float(adv), 5))):
            emit_text(V, F, K('glyph_face'), K('glyph_side'), (0.0, 0.0), d_front=0.5, back=False)
    for nm, (V, F) in TEXT_OUT.items():
        with obj(nm, extras=dict(role='outline')):
            V = np.asarray(V, float)
            F = [tuple(f) if face_normal(V, f)[2] >= 0 else tuple(reversed(f)) for f in F]
            emit(V, F, [tuple((q[0], q[1]) for q in V[list(f)]) for f in F], K('hole'))


def logo():
    with obj('logo', extras=dict(role='logo')):
        Vd, Fd = LOGO['dust']
        Vu, Fu = LOGO['up']
        Vb, Fb = LOGO['board']
        Vi, Fi = LOGO['iron']
        allx = np.concatenate([Vd[:, 0], Vu[:, 0]])
        x0 = float(allx.min())
        y0 = float(min(Vd[:, 1].min(), Vu[:, 1].min()))
        x1 = float(allx.max())
        y1 = float(max(Vd[:, 1].max(), Vu[:, 1].max()))
        cx = (x0 + x1) / 2
        sh = np.array([-cx, -y0, 0.0])
        # the board behind (z 0.03..0.06 + its bevel), the iron under it, the letters in front
        emit_text(Vi + sh + [0, 0, -0.02], Fi, K('logo_iron', k=60 / D), K('iron'), (x0 - cx - 0.2, -0.2), back=False)
        emit_text(Vb + sh + [0, 0, 0.0], Fb, K('logo_wood', k=120 / D), K('walnut'), (x0 - cx - 0.2, -0.2), back=False)
        emit_text(Vd + sh + [0, 0, 0.03], Fd, K('logo_gilt', k=150 / D), K('glyph_side'), (x0 - cx, 0.0), back=False)
        emit_text(Vu + sh + [0, 0, 0.03], Fu, K('logo_enamel', k=150 / D), K('glyph_side'), (LOGO['adv_dust'] + 0.03 - cx + x0 * 0, 0.0), back=False)
        LOGO['w'], LOGO['h'] = x1 - x0, y1 - y0
    empty('logo_sweep', parent='logo', p=(0.0, (y1 - y0) / 2, 0.15))


KEY = dict(H=0.14, S=0.1, end=0.05, Z=0.035)
_kh = KEY['H']
# the key cap across its height: a brass bezel, an ivory cap rising out of it, its face a shallow dish
PROF_K = [((0.0, 0.0), 'bz'), ((0.0, 0.016), 'bz'), ((0.004, 0.024), 'bzt'), ((0.01, 0.025), 'bzt'), ((0.013, 0.02), 'bzi'), ((0.015, 0.021), 'ivb'),
          ((0.024, 0.031), 'ivb'), ((0.031, 0.035), 'ivt'), ((_kh / 2, 0.0335), 'iv'), ((_kh - 0.031, 0.035), 'ivd'), ((_kh - 0.024, 0.031), 'ivd'),
          ((_kh - 0.015, 0.021), 'bzi'), ((_kh - 0.013, 0.02), 'bzt'), ((_kh - 0.01, 0.025), 'bzt'), ((_kh - 0.004, 0.024), 'bz'), ((_kh, 0.016), 'bz'),
          ((_kh, 0.0), None)]


def pt_key(L, bands, seed):
    """the key cap's band texture: worn brass bezel (bright lip, dark inner step), ivory cap with a fine grain, its
    lit upper bevel and its shaded, hatched lower one"""
    h = max(b[1] for b in bands)
    tx, ty = grid(L, h)
    n = fbm(tx, ty, 6, seed, 3, L, None)
    rgb = np.zeros((h, L, 3), np.uint8)
    cls = np.full((h, L), ENAMEL)
    for a, b, kind in bands:
        m = (ty >= a) & (ty < b)
        if kind is None or not m.any():
            continue
        if kind.startswith('bz'):
            t = {'bz': 3, 'bzt': 5, 'bzi': 1}[kind] + (n > 0.62).astype(int) - (n < 0.34).astype(int)
            if kind == 'bzt':
                t += ((tx % 9) == (seed % 9)).astype(int)
            rgb[m] = pal(BRASS, np.clip(t, 1, 6))[m]
            cls[m] = BRASSC
        else:
            base = {'ivb': 5, 'ivt': 5, 'iv': 4, 'ivd': 2}[kind]
            t = base + (n > 0.66).astype(int) - (n < 0.3).astype(int)
            # a long grain in the bone and a few dark flecks
            t -= ((np.abs(vn(tx * 0.25, ty * 2.0, 4, 4, seed + 3, None, None) - 0.5) < 0.03) & (kind == 'iv')).astype(int)
            if kind == 'ivd':
                t -= (((tx + ty) % 3) == 0).astype(int)
            t -= (hsh(tx, ty, seed + 7) < 0.012).astype(int) * 2
            rgb[m] = pal(IVORY, np.clip(t, 0, 6))[m]
    return rgb, cls


def keycaps():
    """a carved key cap (3-slice): an ivory cap set in a worn brass bezel, its face dished; key_l is its left end
    (mirrored for the right), key_m_0..1 tile between"""
    H, S, E = KEY['H'], KEY['S'], KEY['end']
    prof = prof_pts(PROF_K)
    for k in range(2):
        with obj(f'key_m_{k}', extras=dict(role='mid')):
            rail([(0.0, 0.0), (S, 0.0)], prof, K('key', off=(k * 0.05, 0.0)), inward='cw')
    with obj('key_l', extras=dict(role='cap')):
        R = 0.042
        P = [(0.004, 0.0)]
        P += [tuple(p) for p in arc((-E + R, -R), R, math.pi / 2, math.pi, 7)]
        P += [tuple(p) for p in arc((-E + R, -H + R), R, math.pi, 3 * math.pi / 2, 7)]
        P += [(0.004, -H)]
        P = np.array(P)
        rail(P[1:-1], [(0.0, 0.0), (0.0, 0.016), (0.004, 0.024), (0.01, 0.025), (0.013, 0.02), (0.015, 0.021)], K('brass'), inward='ccw')
        cap = offset_poly(P if signed_area(P) > 0 else P[::-1], 0.013)
        slab(cap, 0.0, 0.0345, K('ivory'), K('ivory'), bev=0.01)


def back_scarab(wsx=0.8, wings=True, shen=True):
    """Khepri for the card back: a domed gilt scarab (ribbed wing cases, an onyx seam, a lapis-inlaid pronotum, a
    toothed head) lifting a carnelian sun in a rope-rimmed gilt disk with its fore legs, a shen ring in its hind legs
    (wings / shen off: the walking token the loading track and the empty pages use)"""
    g = K('gilt')
    # the wings, behind the body: four feather rows each side, gilt cells with enamel inlays (the winged sun's)
    if wings:
        with at((0.0, 0.012, 0.0), sc=(wsx, 0.86, 0.8)):
            for sg in (-1, 1):
                with at((0.0, 0.0, 0.0), sc=(sg, 1, 1)):
                    wing()
    with at((0.0, 0.0, 0.02)):
        # the wing cases: two domes, a seam between them, two gilt ribs along each
        for sg in (-1, 1):
            with at((sg * 0.0215, -0.032, 0.0), sc=(1.0, 1.55, 1.0)):
                zlathe((0, 0, 0), [(0.0215, 0.0), (0.0212, 0.004), (0.018, 0.0098), (0.012, 0.0136), (0.0, 0.015)], g, n=22, caps=(False, True))
            # two ribs along each case, riding its dome
            for dx in (-0.008, 0.008):
                dys = np.linspace(0.026, -0.027, 9)
                rho = np.sqrt(dx ** 2 + (dys / 1.55) ** 2)
                zs = 0.015 * np.sqrt(np.clip(1 - (rho / 0.0215) ** 2, 0, 1)) + 0.0006
                xs = np.full(9, sg * (0.0215 + dx)) + sg * 0.0016 * np.sin(np.linspace(0, math.pi, 9))
                tube2(np.stack([xs, -0.032 + dys, zs], 1), 0.0011, g, n=4)
        tube2([(0.0, -0.063, 0.003), (0.0, -0.045, 0.0046), (0.0, -0.02, 0.0046), (0.0, -0.002, 0.0036)], 0.0019, K('onyx'), n=5)
        # the pronotum: a broad gilt shield with a lapis inlay
        with at((0.0, 0.012, 0.0), sc=(1.32, 0.66, 1.0)):
            zlathe((0, 0, 0), [(0.03, 0.0), (0.0296, 0.004), (0.025, 0.0094), (0.015, 0.0124), (0.0, 0.0132)], g, n=24, caps=(False, True))
        with at((0.0, 0.014, 0.0123), sc=(1.32, 0.6, 1.0)):
            zlathe((0, 0, 0), [(0.02, 0.0), (0.019, 0.0016), (0.012, 0.0026), (0.0, 0.0029)], K('lapis'), n=20, caps=(False, True))
        # the toothed head (clypeus): six teeth fanned forward
        head = [(-0.017, 0.026), (0.017, 0.026)]
        for i in range(7):
            a = math.radians(-12 + i * (204 / 6.0))
            r = 0.021 if i % 2 == 0 else 0.016
            head.insert(1 + i, (math.cos(math.pi - a) * r * 1.0, 0.03 + math.sin(math.pi - a) * r * 0.82))
        slab(np.array(head), 0.0, 0.0092, g, bev=0.0016)
        for sg in (-1, 1):
            gem((sg * 0.0085, 0.036, 0.0092), 0.0028, 'onyx')
        # six legs: the fore pair lifts the sun, the middle pair braces outward, the hind pair holds the shen ring
        for sg in (-1, 1):
            for P2, r in ((((0.012, 0.036), (0.026, 0.05), (0.03, 0.066), (0.026, 0.082), (0.02, 0.09)), 0.0026),
                          (((0.024, 0.0), (0.04, 0.006), (0.052, -0.004), (0.058, -0.016)), 0.0024),
                          (((0.024, -0.07), (0.036, -0.086), (0.038, -0.104), (0.028, -0.118)), 0.0026)):
                pts = [(sg * x, y, 0.006) for x, y in P2]
                tube2(pts, np.linspace(r, r * 0.7, len(pts)), g, n=5)
                # a little spur at each joint
                x, y = P2[1]
                tube2([(sg * x, y, 0.006), (sg * (x + 0.006), y + 0.005, 0.007)], 0.0013, g, n=4)
        # the sun: a carnelian dome in a gilt rope ring, held up between the fore legs
        with at((0.0, 0.118, 0.0)):
            # cut as an octagonal sun-stone in a rope-gilt octagon (no round discs in the UI: docs/STYLE.md)
            zlathe((0, 0, 0), [(0.038, -0.004), (0.038, 0.008), (0.0355, 0.013), (0.0315, 0.0145), (0.029, 0.012), (0.026, 0.012)], K('gilt_rope'), n=96,
                   caps=(False, False), gauge=g_oct)
            zlathe((0, 0, 0), [(0.026, 0.012), (0.0245, 0.018), (0.016, 0.0225), (0.009, 0.0245), (0.0, 0.0248)], K('carn'), n=16, caps=(False, True),
                   gauge=g_oct)
        # the shen ring: a gilt torus, its bar under it
        if not shen:
            return
        with at((0.0, -0.142, 0.0)):
            # an octagonal loop (no round rings)
            t = np.linspace(0, 2 * math.pi, 9) + math.pi / 8
            tube2(np.stack([0.023 * np.cos(t), 0.023 * np.sin(t), np.full(9, 0.006)], 1), 0.0048, g, n=4, caps=(False, False))
            slab([(-0.03, -0.026), (0.03, -0.026), (0.03, -0.034), (-0.03, -0.034)], 0.0, 0.009, g, bev=0.002)


def lotus(sc, flip=False):
    """a small lotus fan for the card back: five enamelled petals over a gilt calyx (opening upward; flip: downward)"""
    with at((0.0, 0.0, 0.0), sc=(sc, -sc if flip else sc, sc)):
        for ang, L, wd, inl, z in ((60, 0.05, 0.022, 'turq', 0.0), (-60, 0.05, 0.022, 'turq', 0.0), (30, 0.062, 0.026, 'carn', 0.0016),
                                   (-30, 0.062, 0.026, 'carn', 0.0016), (0, 0.074, 0.03, 'lapis', 0.0032)):
            with at((0.0, 0.0, z), roll=-math.radians(ang)):
                petal(L, wd, inl)
        zlathe((0.0, 0.0, 0.0), [(0.015, 0.0), (0.015, 0.004), (0.012, 0.0085), (0.0065, 0.0108), (0.0, 0.0112)], K('gilt'), n=16, caps=(False, True), gauge=g_oct)


def scarab_token():
    """Khepri walking, wings folded, rolling the carnelian sun ahead of him (the loading track's runner, the soul
    book's empty-page ornament)"""
    with obj('scarab_tok', extras=dict(role='token')):
        back_scarab(wings=False, shen=False)



# =============================================================================== the loading track
# One long cartouche the loading screen lays under the hourglass: a gilt plate cut to an elongated octagon inside a
# gilt rope, its raised rim round two sunk wells. The upper well is a lapis register of sixteen sunk cells, one
# hieroglyph inlaid in each; the lower well is the night-lapis channel Khepri rolls the sun along. Lotus capitals
# bound the two ends, each carrying a stepped obelisk-tip finial; three gilt tie bars close the right end (the
# cartouche's knot: the finish). ld_band_lit is the same register with its signs blazing soul-gold (emissive), and
# ld_sand the glowing gold sand heaped in the channel; the loading screen reveals both by the progress.
LD = dict(x0=-0.8, x1=0.8, b0=0.012, b1=0.084, c0=-0.084, c1=-0.002, R=0.108, E=0.88, cells=16)
LD_NAMES = ['ankh', 'falcon', 'scarab', 'ibis', 'djed', 'jackal', 'star', 'owl', 'bee', 'lion', 'was', 'vulture', 'duck', 'nefer', 'chick', 'water']


def _ld_dims():
    L = int(round((LD['x1'] - LD['x0']) * D))
    return L, int(round((LD['b1'] - LD['b0']) * D)), int(round((LD['c1'] - LD['c0']) * D))


def _dil(m):
    o = m.copy()
    o[1:] |= m[:-1]
    o[:-1] |= m[1:]
    o[:, 1:] |= m[:, :-1]
    o[:, :-1] |= m[:, 1:]
    return o


def pt_ld_band(lit):
    """the register: lapis cells, a sign inlaid in each (dull bronze, or blazing gilt when lit); v up"""
    L, H, _ = _ld_dims()
    N = LD['cells']
    tx, ty = grid(L, H)
    n = fbm(tx, ty, 8, 151, 3, W=L)
    t = 2 + (n > 0.6).astype(int) - (n < 0.36).astype(int) + lit
    t += (hsh(tx, ty, 152) < 0.012).astype(int) * 2
    rgb = pal(LAPIS, t)
    cls = np.full((H, L), ENAMEL)
    glow = np.zeros((H, L, 3), np.uint8)
    cw = L / N
    # each cell sunk: a shadow under its top and left walls, a lit lip along its bottom and right
    cx = tx - np.floor(tx / cw) * cw
    top, bot = ty == H - 1, ty == 0
    rgb[(cx < 1) | top] = LAPIS[0]
    rgb[((ty == H - 2) & (cx >= 1)) | ((cx >= 1) & (cx < 2) & (ty < H - 1))] = LAPIS[1]
    rgb[(bot | (cx > cw - 1.5)) & ~((cx < 1) | top)] = LAPIS[4 + lit]
    gh = H - 5
    for i in range(N):
        F, Lm = B.glyph(LD_NAMES[i % len(LD_NAMES)], h=gh, w=int(cw) - 8)
        F, Lm = F[::-1], Lm[::-1]  # rows v up
        h_, w_ = F.shape
        x = int(round(i * cw + (cw - w_) / 2 + 0.5))
        y = (H - h_) // 2
        sub = (slice(y, y + h_), slice(x, x + w_))
        zr, zc = np.zeros((1, w_), bool), np.zeros((h_, 1), bool)
        upper = F & ~np.vstack([F[1:], zr])  # the sign's top rim (v up: the row above is empty)
        lower = F & ~np.vstack([zr, F[:-1]])
        left = F & ~np.hstack([zc, F[:, :-1]])
        right = F & ~np.hstack([F[:, 1:], zc])
        reg, rc, rg = rgb[sub], cls[sub], glow[sub]
        if lit:
            halo = _dil(_dil(F)) & ~F
            reg[halo] = LAPIS[5]
            rg[halo] = (70, 44, 8)
            reg[F] = GILT[4]
            reg[upper | left] = GILT[6]
            reg[(lower | right) & ~(upper | left)] = GILT[3]
            reg[Lm & ~upper & ~left] = GILT[2]
            rc[F] = GILTC
            rg[F] = (255, 186, 70)
            rg[upper | left] = (255, 226, 140)
            rg[Lm & ~upper & ~left] = (150, 90, 20)
        else:
            sh = _dil(F) & ~F
            reg[sh & np.vstack([F[1:], zr]) | (sh & np.hstack([F[:, 1:], zc]))] = LAPIS[0]
            reg[F] = GILT[1]
            reg[(lower | right)] = GILT[2]
            reg[Lm & ~lower & ~right] = INK
            rc[F] = GILTC
        rgb[sub], cls[sub], glow[sub] = reg, rc, rg
    return rgb, cls, glow


def pt_ld_chan():
    """the channel floor: deep night lapis, a faint carved water-ripple frieze, shade under its top wall"""
    L, _, H = _ld_dims()
    tx, ty = grid(L, H)
    n = fbm(tx, ty, 8, 161, 3, W=L)
    t = 1 + (n > 0.62).astype(int) - (n < 0.34).astype(int)
    zig = ((tx + np.abs((ty % 8) - 4) * 2) % 12) == 0
    t += (zig & (ty > 2) & (ty < H - 4)).astype(int)
    rgb = pal(LAPIS, t)
    rgb[ty >= H - 3] = ONYX[1]
    rgb[ty == H - 1] = INK
    rgb[ty == 0] = LAPIS[3]
    rgb[(hsh(tx, ty, 162) < 0.01) & (ty < H - 3)] = GILT[2]
    return rgb, np.full((H, L), ENAMEL)


def pt_ld_sand():
    """the soul sand heaped in the channel: fine gold grains, lit along its crest, sparkles that burn (emissive)"""
    L, _, H = _ld_dims()
    tx, ty = grid(L, H)
    n = fbm(tx, ty, 4, 171, 3, W=L)
    t = 3 + (n > 0.6).astype(int) - (n < 0.38).astype(int)
    t += (ty > H * 0.55).astype(int) + (ty > H * 0.8).astype(int) - (ty < 3).astype(int)
    w = (fbm(tx, ty, 6, 173, 2, W=L) * 7).astype(int)
    t -= ((((tx + w) % 13) == 0) & (ty < H - 3)).astype(int)
    sp = hsh(tx, ty, 172) < 0.012
    t[sp] = 6
    rgb = pal(GILT, t)
    glow = np.zeros((H, L, 3), np.uint8)
    k = np.clip(t, 2, 6) - 2
    glow[...] = np.array([[40, 22, 4], [80, 46, 8], [130, 80, 16], [190, 128, 34], [255, 210, 120]], np.uint8)[k]
    return rgb, np.full((H, L), PAPER), glow


def ld_track():
    x0, x1, b0, b1, c0, c1, R, E, N = (LD[k] for k in ('x0', 'x1', 'b0', 'b1', 'c0', 'c1', 'R', 'E', 'cells'))
    g = K('gilt')
    ch = 0.05
    outer = [(-E + ch, R), (E - ch, R), (E, R - ch), (E, -R + ch), (E - ch, -R), (-E + ch, -R), (-E, -R + ch), (-E, R - ch)]
    with obj('ld_track', extras=dict(role='track')):
        slab(outer, 0.0, 0.012, g, bev=0.003)
        # the raised rim round the two wells: the long strips, the divider, the end blocks (cut to the octagon)
        zr = 0.03
        for ya, yb in ((b1, R), (-R, c0), (c1, b0)):
            slab([(x0, ya), (x1, ya), (x1, yb), (x0, yb)], 0.012, zr, g, bev=0.002)
        for sg in (-1, 1):
            blk = [(sg * x1, R), (sg * (E - ch), R), (sg * E, R - ch), (sg * E, -R + ch), (sg * (E - ch), -R), (sg * x1, -R)]
            slab(blk, 0.012, zr + 0.004, g, bev=0.003)
            # an enamel plate set in each end block: lapis at the start, carnelian at the knot
            ins = [(sg * (x1 + 0.012), R - 0.022), (sg * (E - ch * 0.75), R - 0.022), (sg * (E - 0.024), R - ch * 0.9), (sg * (E - 0.024), -R + ch * 0.9),
                   (sg * (E - ch * 0.75), -R + 0.022), (sg * (x1 + 0.012), -R + 0.022)]
            slab(ins, zr + 0.002, zr + 0.007, K('lapis' if sg < 0 else 'carn'), K('gilt'), bev=0.0015)
        # the wells: the sign register and the channel floor
        slab([(x0, b0), (x1, b0), (x1, b1), (x0, b1)], 0.012, 0.018, K('ld_band'), bev=0.0005, uvo=(x0, b0))
        slab([(x0, c0), (x1, c0), (x1, c1), (x0, c1)], 0.012, 0.014, K('ld_chan'), bev=0.0005, uvo=(x0, c0))
        # the cells' gilt walls, a small lozenge gem in every fourth
        L = x1 - x0
        for i in range(1, N):
            x = x0 + i * L / N
            slab([(x - 0.0035, b0), (x + 0.0035, b0), (x + 0.0035, b1), (x - 0.0035, b1)], 0.012, 0.027, g, bev=0.0015)
        # gilt beads along the channel's two lips
        for y, sgn in ((c1, -1), (c0, 1)):
            rail([(x0, y), (x1, y)] if sgn < 0 else [(x1, y), (x0, y)], [(0.0, 0.0), (0.0, 0.004), (0.0025, 0.0075), (0.005, 0.0045), (0.006, 0.0)], g,
                 inward='cw', z0=zr - 0.002)
        # the gilt rope round the cartouche
        rail(outer, [(0.0, 0.0), (0.0, 0.024), (0.003, 0.031), (0.0085, 0.033), (0.0135, 0.028), (0.0155, 0.02)], K('gilt_rope'), inward='cw', closed=True,
             z0=0.012)
        # the knot: three tie bars across the right end, over the rope
        for k, x in enumerate((x1 + 0.006, x1 + 0.022, x1 + 0.038)):
            slab([(x - 0.0045, -R - 0.014), (x + 0.0045, -R - 0.014), (x + 0.0045, R + 0.014), (x - 0.0045, R + 0.014)], 0.03, 0.05, K('gilt' if k != 1 else 'gilt_rope'),
                 g, bev=0.002)
        # the ends: a banded collar, a lotus capital fanning outward, a stepped obelisk tip beyond it
        for sg in (-1, 1):
            for k, (xa, mat) in enumerate(((E - 0.006, 'gilt'), (E + 0.004, 'lapis'), (E + 0.014, 'carn'), (E + 0.024, 'gilt'))):
                h = 0.062 - k * 0.006
                slab([(sg * xa, -h), (sg * (xa + 0.01), -h), (sg * (xa + 0.01), h), (sg * xa, h)], 0.008, 0.04, K(mat), g, bev=0.0015)
            with at((sg * (E + 0.034), 0.0, 0.024), roll=-sg * math.pi / 2):
                lotus(1.05)
            xs = E + 0.034 + 0.066
            for k, (dx, h, z1) in enumerate(((0.022, 0.034, 0.044), (0.016, 0.025, 0.05), (0.012, 0.017, 0.055))):
                slab([(sg * xs, -h), (sg * (xs + dx), -h), (sg * (xs + dx), h), (sg * xs, h)], 0.006, z1, g, bev=0.002)
                xs += dx
            tip = [(sg * xs, -0.017), (sg * (xs + 0.05), 0.0), (sg * xs, 0.017)]
            slab(tip, 0.006, 0.058, g, bev=0.003)
            slab([(sg * (xs + 0.006), -0.0095), (sg * (xs + 0.034), 0.0), (sg * (xs + 0.006), 0.0095)], 0.058, 0.061, K('carn'), bev=0.001)
    with obj('ld_band_lit', extras=dict(role='overlay')):
        slab([(x0, b0), (x1, b0), (x1, b1), (x0, b1)], 0.012, 0.0185, K('ld_band_lit'), bev=0.0005, uvo=(x0, b0))
    with obj('ld_sand', extras=dict(role='overlay')):
        def fn(U, Vv):
            x = x0 + U * (x1 - x0)
            y = c0 + 0.004 + Vv * (c1 - c0 - 0.008)
            z = 0.0145 + 0.0095 * np.sin(np.pi * Vv) ** 0.6 + 0.0016 * np.sin(x * 70 + Vv * 2.0) * np.sin(np.pi * Vv)
            return np.stack([x, y, z], -1)

        B.sheet(200, 6, fn, K('ld_sand'), uvfn=lambda U, Vv, P: (P[..., 0] - x0, P[..., 1] - c0))



CART = dict(H=0.12, S=0.2, end=0.1)


def cartouche_tab():
    """a slim lapis cartouche tab for the run HUD's notes (3-slice: cart_l, cart_m_0..1): a lapis field between gilt
    ropes; each end a banded collar (gilt, carnelian, lapis) and a stepped obelisk tip with a carnelian pyramidion"""
    H, S, E = CART['H'], CART['S'], CART['end']
    rope = [(0.0, 0.0), (0.0, 0.012), (0.003, 0.019), (0.0085, 0.021), (0.0135, 0.017), (0.0155, 0.01), (0.0155, 0.0)]
    for k in range(2):
        with obj(f'cart_m_{k}', extras=dict(role='mid')):
            slab([(0.0, -0.012), (S, -0.012), (S, -H + 0.012), (0.0, -H + 0.012)], 0.0, 0.01, K('lapis', off=(k * 0.09, 0.0)), K('gilt'), bev=0.0015)
            rail([(0.0, 0.0), (S, 0.0)], rope, K('gilt_rope', off=(k * 0.05, 0.0)), inward='cw')
            rail([(S, -H), (0.0, -H)], rope, K('gilt_rope', off=(k * 0.05, 0.0)), inward='cw')
    with obj('cart_l', extras=dict(role='cap')):
        cy = -H / 2
        for x0, x1, h, mat, z1 in ((-0.012, 0.0, H / 2, 'gilt', 0.026), (-0.022, -0.012, H / 2 - 0.006, 'carn', 0.024), (-0.032, -0.022, H / 2 - 0.012, 'lapis', 0.024),
                                   (-0.04, -0.032, H / 2 - 0.016, 'gilt', 0.026)):
            slab([(x0, cy - h), (x1, cy - h), (x1, cy + h), (x0, cy + h)], 0.0, z1, K(mat), K('gilt'), bev=0.0018)
        for x0, x1, h, z1 in ((-0.054, -0.04, 0.032, 0.024), (-0.064, -0.054, 0.024, 0.026)):
            slab([(x0, cy - h), (x1, cy - h), (x1, cy + h), (x0, cy + h)], 0.0, z1, K('gilt'), bev=0.002)
        slab([(-0.064, cy - 0.022), (-E, cy), (-0.064, cy + 0.022)], 0.0, 0.028, K('gilt'), bev=0.0025)
        slab([(-0.067, cy - 0.011), (-E + 0.012, cy), (-0.067, cy + 0.011)], 0.026, 0.03, K('carn'), bev=0.001)


def ring_rope():
    """the QTE's closing frame: a gilt lasso, two strands braided round a chamfered square 0.1 m in half-width, four
    studded clasps on the cut corners"""
    with obj('ring_rope', extras=dict(role='ring')):
        # braided round a chamfered square (half-width R), not a circle; the clasps sit on the cut corners
        R, n = 0.1, 240
        t = np.linspace(0.0, 2 * math.pi, n)
        gk = g_chamf(t)
        for st in range(2):
            a = t * 22 + st * math.pi
            r = R * gk + 0.0052 * np.cos(a)
            pts = np.stack([r * np.cos(t), r * np.sin(t), 0.009 + 0.0052 * np.sin(a)], 1)
            tube2(pts, 0.0049, K('gilt_rope' if st == 0 else 'gilt'), n=6, caps=(False, False))
        for i in range(4):
            q = math.pi / 4 + i * math.pi / 2
            Rq = R * float(g_chamf(np.array([q]))[0])
            cq, sq = math.cos(q), math.sin(q)
            for d in (-0.012, 0.012):
                ox, oy = -sq * d, cq * d
                tube2([(cq * (Rq - 0.009) + ox, sq * (Rq - 0.009) + oy, 0.009),
                       (cq * (Rq + 0.009) + ox, sq * (Rq + 0.009) + oy, 0.009)], 0.0026, K('brass'), n=5)
            stud((cq * Rq, sq * Rq, 0.0165), r=0.0072, h=0.0045, mp=K('gilt'))


def stamp_face():
    """the DONE rubber stamp, face up (MissionPaper photographs it and inks the print): the word in raised Alagard
    between two five-point stars, inside a worn double border"""
    if not TEXT_MESHES:
        return
    em, word = 0.12, 'DONE'
    keys = ['gl_%d' % ord(c) for c in word]
    tw = sum(TEXT_MESHES[k][2] for k in keys) * em
    cap = GLYPH['cap'] * em
    with obj('stamp_done', extras=dict(role='stamp')):
        x = -tw / 2
        for k in keys:
            V, F, adv = TEXT_MESHES[k]
            V2 = np.array(V, float).copy()
            V2[:, :2] *= em
            V2[:, 2] *= em
            V2[:, 0] += x
            V2[:, 1] -= GLYPH['base'] * em + cap / 2
            emit_text(V2, F, K('ivory'), K('ivory'), (0.0, 0.0), back=False)
            x += adv * em
        W2, H2 = tw / 2 + 0.07, cap / 2 + 0.042
        prof = [(0.0, 0.0), (0.0, 0.0085), (0.002, 0.0115), (0.007, 0.0118), (0.0095, 0.0085), (0.0095, 0.0)]
        for ins in (0.0, 0.017):
            w2, h2, rr = W2 - ins, H2 - ins, 0.022 - ins * 0.6
            P = []
            for cx, cy, a0 in ((w2 - rr, h2 - rr, 0.0), (-w2 + rr, h2 - rr, math.pi / 2), (-w2 + rr, -h2 + rr, math.pi), (w2 - rr, -h2 + rr, 1.5 * math.pi)):
                P += [tuple(p) for p in arc((cx, cy), rr, a0, a0 + math.pi / 2, 6)]
            rail(np.array(P), prof if ins == 0.0 else prof[:3] + [(0.005, 0.0105), (0.0065, 0.0075), (0.0065, 0.0)], K('ivory'), inward='ccw', closed=True)
        for sg in (-1, 1):
            cx0 = sg * (tw / 2 + 0.032)
            pts = []
            for k in range(10):
                a = math.pi / 2 + k * math.pi / 5
                rr = 0.016 if k % 2 == 0 else 0.0068
                pts.append((cx0 + math.cos(a) * rr, math.sin(a) * rr))
            slab(np.array(pts), 0.0, 0.0115, K('ivory'), bev=0.0014)


def card_back():
    """the tarot card's back: a starry lapis field (tomb-ceiling stars in gilt) round a winged scarab lifting the
    sun, a lotus fan above and below it with gilt spirals curling out of each, and a gilt rope rule round the field
    (the arch of the window over it). Built facing +z on the field; KitCard turns it onto the card's back."""
    xw, yw, ys, ya = tarot_dims()
    g = K('gilt')
    with obj('card_back', extras=dict(role='back')):
        # the rope rule just inside the frame, following the arched window
        ins = 0.014
        hh = ya - ys
        Ra = (xw ** 2 + hh ** 2) / (2 * hh)
        cyA = ya - Ra
        a0, a1 = math.atan2(ys - cyA, xw - ins), math.atan2(ys - cyA, -(xw - ins))
        top = [(math.cos(a) * (Ra - ins), cyA + math.sin(a) * (Ra - ins)) for a in np.linspace(a0, a1, 23)]
        P = np.array(top + [(-(xw - ins), -yw + ins), (xw - ins, -yw + ins)])
        rail(P, [(0.0, 0.0), (0.0, 0.004), (0.002, 0.0072), (0.0055, 0.0084), (0.009, 0.0072), (0.011, 0.004), (0.011, 0.0)], K('gilt_rope'),
             inward='ccw', closed=True)
        # the winged scarab, the heart of the back: big, so it still reads at pile size (its wings kept to the
        # width they had, inside the rope rule)
        with at((0.0, 0.012, 0.0), sc=(1.3, 1.3, 1.15)):
            back_scarab(wsx=0.58)
        # lotus fans above (opening down toward the sun) and below (up toward the shen ring), a gilt spiral each side
        for y, flip in ((0.292, True), (-0.29, False)):
            with at((0.0, y, 0.0)):
                lotus(0.84, flip)
                for sg in (-1, 1):
                    pts, rad = [], []
                    for k in range(26):
                        u = k / 25
                        a = u * 1.7 * 2 * math.pi
                        r = 0.026 * (1 - 0.72 * u)
                        cx, cy = sg * 0.068, (0.006 if flip else -0.006)
                        x = cx + sg * (math.cos(a + math.pi) * r) - sg * 0.026 * (1 - u) ** 3 * 1.4
                        yy = cy + (-1 if flip else 1) * math.sin(a + math.pi) * r * 0.9
                        pts.append((x, yy, 0.004 + 0.0016 * (1 - u)))
                        rad.append(0.0034 - 0.0022 * u)
                    tube2(pts, np.array(rad), g, n=5)
                    stud((sg * 0.112, (0.006 if flip else -0.006), 0.0), r=0.0052, h=0.0042, mp=g)
        # the stars of Nut: five-pointed gilt stars sprinkled over the lapis, clear of the emblem
        stars = [(-0.17, 0.3), (0.17, 0.3), (-0.2, 0.2), (0.2, 0.2), (-0.13, 0.17), (0.13, 0.17), (-0.19, -0.16), (0.19, -0.16),
                 (-0.13, -0.2), (0.13, -0.2), (-0.2, -0.33), (0.2, -0.33), (-0.165, -0.26), (0.165, -0.26), (0.0, 0.335), (0.0, -0.335)]
        for i, (x, y) in enumerate(stars):
            r = 0.014 if i < 14 else 0.011
            pts = []
            for k in range(10):
                a = math.pi / 2 + k * math.pi / 5 + 0.15 * (i % 3 - 1)
                rr = r if k % 2 == 0 else r * 0.42
                pts.append((x + math.cos(a) * rr, y + math.sin(a) * rr))
            slab(np.array(pts), 0.0, 0.0034, g, bev=0.0012)


def kit_meta():
    xw, yw, ys, ya = tarot_dims()
    cy = CARD['H'] / 2 - 0.042
    meta = dict(
        version=2, D=D,
        wood=dict(FRAME_W, edges=3, fill='pw_fill', tile=FILL_TILE, sides=False, title=[TITLE['w'], TITLE['h'], TITLE['cy'], TITLE['z']],
                  burn=[0.6, 0.4, 0.24]),
        stone=dict(FRAME_S, edges=3, fill='ps_fill', tile=FILL_TILE, sides=True, crest=[CREST['w'], CREST['h']], burn=[0.7, 0.52, 0.32]),
        btn=dict(BTN, mids=2, states=['idle', 'hover', 'press'], bed=list(BED)), rib=dict(RIB, mids=2), plq=dict(PLQ, mids=2), sld=dict(SLD, mids=2),
        tip=dict(TIP, mids=2), div=dict(DIV, mids=2), cart=dict(CART, mids=2),
        tarot=dict(CARD, window=[-xw, -yw, xw, yw], arch=[xw, ys, ya],
                   name=[0.0, NAME['cy'], NAME['w'] - 0.08, NAME['h'] - 0.04, NAME['z'] + 0.0015],
                   num=[0.0, cy, 0.046, 0.026, 0.022 + 0.75 * 0.023 + 0.0008]),
        medallion=dict(r=0.12, well=0.078, z=0.012), coin=dict(r=0.1, inner=0.08),
        toggle=dict(r=0.07, step=60, loaded=[0, 2, 4]),
        key=dict(KEY, mids=2),
        glyph=dict(cap=GLYPH.get('cap', 0.7), base=GLYPH.get('base', 0.0), space=GLYPH.get('space', 0.3), depth=0.112, outline=OUTLINE),
        logo=dict(w=LOGO.get('w', 3.4), h=LOGO.get('h', 0.8)),
    )
    empty('kit_meta', kit=json.dumps(meta))


def build_kit():
    keycaps()
    card_back()
    scarab_token()
    ld_track()
    cartouche_tab()
    ring_rope()
    stamp_face()
    frame_wood()
    frame_stone()
    buttons()
    ribbon()
    plaque()
    tarot()
    medallion()
    slider()
    toggle()
    tooltip()
    dividers()
    if TEXT_MESHES:
        glyphs()
    if LOGO:
        logo()
    kit_meta()


# =============================================================================== Blender: assemble and export
def tri_count(bufs):
    return sum(sum(len(f) - 2 for f in b.F) for b in bufs.values())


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

    atl, mr, glow = image(tex['kit']), image(tex['kit_mr'], True), image(tex['kit_glow'])
    for name in ('kit', 'kit_ds', 'parch', 'papyrus'):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        m.use_backface_culling = name != 'kit_ds'
        nt = m.node_tree
        bsdf = nt.nodes.get('Principled BSDF')
        img = nt.nodes.new('ShaderNodeTexImage')
        img.image = atl if name.startswith('kit') else image(tex[name])
        img.interpolation = 'Closest'
        img.extension = 'EXTEND' if name.startswith('kit') else 'REPEAT'
        nt.links.new(img.outputs['Color'], bsdf.inputs['Base Color'])
        if name.startswith('kit'):
            mn = nt.nodes.new('ShaderNodeTexImage')
            mn.image = mr
            mn.interpolation = 'Closest'
            mn.extension = 'EXTEND'
            sep = nt.nodes.new('ShaderNodeSeparateColor')
            nt.links.new(mn.outputs['Color'], sep.inputs['Color'])
            nt.links.new(sep.outputs['Green'], bsdf.inputs['Roughness'])
            nt.links.new(sep.outputs['Blue'], bsdf.inputs['Metallic'])
            # the ember edges of the hovered planks (black everywhere else)
            gn = nt.nodes.new('ShaderNodeTexImage')
            gn.image = glow
            gn.interpolation = 'Closest'
            gn.extension = 'EXTEND'
            nt.links.new(gn.outputs['Color'], bsdf.inputs['Emission Color'])
            bsdf.inputs['Emission Strength'].default_value = 1.0
        else:
            bsdf.inputs['Roughness'].default_value = 0.92
            bsdf.inputs['Metallic'].default_value = 0.0
        MATS[name] = m

    def to_b(V):
        V = np.asarray(V, float)
        return np.stack([V[:, 0], -V[:, 2], V[:, 1]], 1)

    def mesh_of(name, bufs):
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
            me.set_sharp_from_angle(angle=math.radians(36))
        return me

    col = bpy.context.scene.collection
    byname = {}
    tris = {}

    def link(ob, parent, pos, yaw, sc=(1, 1, 1)):
        col.objects.link(ob)
        if parent:
            ob.parent = byname[parent]
        ob.location = Vector(to_b([pos])[0])
        ob.rotation_euler = (0.0, 0.0, yaw)
        ob.scale = (sc[0], sc[2], sc[1])
        byname[ob.name] = ob

    for d in B.OBJS:
        me = mesh_of(d['name'], d['bufs'])
        ob = bpy.data.objects.new(d['name'], me)
        link(ob, d['parent'], d['pos'], d['yaw'], d['scale'])
        for k, v in d['extras'].items():
            ob[k] = v
        tris[d['name']] = tri_count(d['bufs'])
    for e in B.EMPT:
        ob = bpy.data.objects.new(e['name'], None)
        ob.empty_display_size = 0.05
        link(ob, e['parent'], e['pos'], e['yaw'])
        for k, v in e['extras'].items():
            ob[k] = v
    if out:
        os.makedirs(os.path.dirname(out), exist_ok=True)
        bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_extras=True, export_lights=False, export_cameras=False,
                                  export_animations=False, export_apply=False, export_image_format='AUTO', export_materials='EXPORT')
    return tris, byname, MATS


# =============================================================================== the burnt inset (UiKit.ts builds the same)
def _h1(i):
    return (math.sin(i * 12.9898 + 4.1) * 43758.5453) % 1.0


def burn_axis(L):
    e = [0.0, 0.004, 0.01, 0.018, 0.03, 0.048, 0.072]
    if L < 0.2:
        return np.linspace(0, L, 9)
    n = max(2, int(math.ceil((L - 0.144) / 0.05)))
    return np.unique(np.round(np.concatenate([e, np.linspace(0.072, L - 0.072, n + 1), [L - v for v in e]]), 6))


def burn_col(x, y, fw, fh, burn):
    """an inset's vertex colour: a soft inner shadow under the frame, an edge burnt brown in a ragged band"""
    dx, dy = min(x, fw - x), min(y, fh - y)
    if dx < dy:
        d, a, sd = dx, y, (0 if x < fw / 2 else 1)
    else:
        d, a, sd = dy, x, (2 if y < fh / 2 else 3)
    c = a / 0.04
    i = math.floor(c)
    f = c - i
    f = f * f * (3 - 2 * f)
    w = _h1(i + sd * 17) * (1 - f) + _h1(i + 1 + sd * 17) * f
    b = min(1.0, max(0.0, 1 - max(0.0, d - 0.003) / (0.026 + 0.03 * w))) ** 2
    k = (1 - 0.3 * math.exp(-d / 0.008)) * (1 - 0.14 * math.exp(-(dx + dy) / 0.05))
    return [((1 - b * 0.8) + b * 0.8 * burn[j]) * k for j in range(3)]


def burn_fill(fw, fh, tile, burn, fz):
    xs, ys = burn_axis(fw), burn_axis(fh)
    V, UV, COL = [], [], []
    for y in ys:
        for x in xs:
            u, v = x / fw * 2 - 1, y / fh * 2 - 1
            V.append((x - fw / 2, y - fh / 2, fz + 0.0015 * (1 - u ** 4) * (1 - v ** 4)))
            UV.append((x / tile, y / tile))
            COL.append(burn_col(x, y, fw, fh, burn))
    nx = len(xs)
    F = [(j * nx + i, j * nx + i + 1, (j + 1) * nx + i + 1, (j + 1) * nx + i) for j in range(len(ys) - 1) for i in range(nx - 1)]
    return V, F, UV, np.array(COL)


# =============================================================================== the contact sheet
def contact_sheet(byname, MATS, path, size=(1800, 1100)):
    """the kit laid out on a dark velvet ground, lit like the game's UI, rendered in Cycles (CPU)"""
    import bpy
    from mathutils import Vector
    meta = dict(json.loads(byname['kit_meta']['kit']))
    col = bpy.context.scene.collection
    for ob in list(byname.values()):
        ob.hide_render = True
    made = []

    def put_(name, x, y, sx=1.0, sy=1.0, rot=0.0, s=1.0, z=0.0, data=None):
        src = byname[name]
        ob = bpy.data.objects.new(name + '_s', data or src.data)
        col.objects.link(ob)
        ob.location = (x, -z, y)
        ob.rotation_euler = (0.0, -rot, 0.0)
        ob.scale = (sx * s, s, sy * s)
        made.append(ob)
        return ob

    INKM = {}

    def ink_mat(style):
        if style not in INKM:
            m = bpy.data.materials.new('ink_' + style)
            m.use_nodes = True
            b = m.node_tree.nodes.get('Principled BSDF')
            c, r = dict(bone=((0.82, 0.74, 0.58), 0.55), ink=((0.018, 0.01, 0.006), 0.75))[style]
            b.inputs['Base Color'].default_value = (*c, 1)
            b.inputs['Roughness'].default_value = r
            INKM[style] = m
        return INKM[style]

    def restyle(ob, style):
        if style and style != 'gilt':
            ob.material_slots[0].link = 'OBJECT'
            ob.material_slots[0].material = ink_mat(style)

    VCM = {}

    def vc_mat(tex):
        if tex not in VCM:
            m = MATS[tex].copy()
            nt = m.node_tree
            bsdf = nt.nodes.get('Principled BSDF')
            img = [n for n in nt.nodes if n.type == 'TEX_IMAGE'][0]
            ca = nt.nodes.new('ShaderNodeVertexColor')
            ca.layer_name = 'Col'
            mul = nt.nodes.new('ShaderNodeVectorMath')
            mul.operation = 'MULTIPLY'
            nt.links.new(img.outputs['Color'], mul.inputs[0])
            nt.links.new(ca.outputs['Color'], mul.inputs[1])
            nt.links.new(mul.outputs[0], bsdf.inputs['Base Color'])
            VCM[tex] = m
        return VCM[tex]

    def frame(kind, x, y, w, h, s=1.0, title=None):
        m = meta[kind]
        p = 'pw' if kind == 'wood' else 'ps'
        side = m.get('sides')
        C, S = m['C'], m['S']
        for (sx, sy) in ((1, 1), (-1, 1), (1, -1), (-1, -1)):
            put_(p + '_corner', x + sx * -w / 2 * s, y + sy * h / 2 * s, sx, sy, s=s)
        run = lambda L: (max(1, round(L / S)), L / (max(1, round(L / S)) * S))
        n, k = run(w - 2 * C)
        for i in range(n):
            xx = x + (-w / 2 + C + i * S * k) * s
            put_(p + '_edge_%d' % ((i * 7) % 3), xx, y + h / 2 * s, k, 1, s=s)
            put_(p + ('_edge_b_%d' if side else '_edge_%d') % ((i * 7 + 1) % 3), xx, y - h / 2 * s, k, -1, s=s)
        n, k = run(h - 2 * C)
        for i in range(n):
            put_(p + ('_edge_l_%d' if side else '_edge_%d') % ((i * 7 + 2) % 3), x - w / 2 * s, y + (-h / 2 + C + i * S * k) * s, k, 1, rot=math.pi / 2, s=s)
            put_(p + ('_edge_r_%d' if side else '_edge_%d') % ((i * 7 + 3) % 3), x + w / 2 * s, y + (h / 2 - C - i * S * k) * s, k, 1, rot=-math.pi / 2, s=s)
        if kind == 'wood' and 'pw_title' in byname:
            put_('pw_title', x, y + h / 2 * s, s=s)
            if title:
                tt = m['title']
                text(title, x, y + (h / 2 + tt[2]) * s, 0.03 * s, z=tt[3] * s, style='ink')
        if kind == 'stone' and 'ps_crest' in byname:
            put_('ps_crest', x, y + h / 2 * s, s=s)
        fw, fh = w - 2 * m['inset'], h - 2 * m['inset']
        tex = 'parch' if kind == 'wood' else 'papyrus'
        V, F, UV, COL = burn_fill(fw, fh, m['tile'], m['burn'], m['fz'])
        me = bpy.data.meshes.new(p + '_fill_s')
        me.from_pydata([(v[0], -v[2], v[1]) for v in V], [], F)
        uvl = me.uv_layers.new(name='UVMap')
        uvl.data.foreach_set('uv', np.array([UV[i] for f in F for i in f], np.float32).ravel())
        ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
        ca.data.foreach_set('color', np.c_[COL, np.ones(len(COL))].astype(np.float32).ravel())
        me.materials.append(vc_mat(tex))
        me.shade_smooth()
        ob = bpy.data.objects.new(p + '_fill_s', me)
        col.objects.link(ob)
        ob.location = (x, 0.0, y)
        ob.scale = (s, s, s)
        made.append(ob)

    def text(st, x, y, size, s=1.0, z=0.0, center=True, style=None, outline=False):
        g = meta['glyph']
        k = size / g['cap']
        adv = [byname['gl_%d' % ord(c)]['adv'] if ('gl_%d' % ord(c)) in byname else g['space'] for c in st]
        W = sum(adv) * k
        cx = x - (W / 2 if center else 0)
        for c, a in zip(st, adv):
            if ('gl_%d' % ord(c)) in byname:
                restyle(put_('gl_%d' % ord(c), cx, y - size / 2 - g['base'] * k, s=k, z=z), style)
                if outline and ('go_%d' % ord(c)) in byname:
                    put_('go_%d' % ord(c), cx, y - size / 2 - g['base'] * k, s=k, z=z + 0.0004)
            cx += a * k
        return W

    def strip(prefix, x, y, w, s=1.0, right='mirror', states=None):
        m = meta[{'btn': 'btn', 'rib': 'rib', 'plq': 'plq', 'sld': 'sld', 'tip': 'tip'}[prefix.split('_')[0]]]
        S = m['S']
        n = max(1, round(w / S))
        k = w / (n * S)
        put_(prefix + '_l', x, y, s=s)
        for i in range(n):
            put_(prefix + '_m_%d' % (i % m['mids']), x + i * S * k * s, y, k, s=s)
        if right == 'tip':
            put_(prefix + '_tip', x + w * s, y, s=s)
        else:
            put_(prefix + '_l', x + w * s, y, -1, s=s)

    # ---- layout (kit metres on the sheet)
    frame('wood', -2.05, 0.6, 1.5, 1.05, title='LEDGER')
    frame('stone', -0.35, 0.6, 1.5, 1.05)
    text('THOTH', -0.35, 0.58, 0.11, z=0.016, outline=True)
    bm_ = meta['btn']
    for i, st in enumerate(('idle', 'hover', 'press')):
        y = 0.92 - i * 0.3
        strip('btn_%s' % st, 0.75, y, 0.8, right='tip' if i == 0 else 'mirror')
        text(('NEW RUN', 'SETTINGS', 'BACK')[i], 0.75 + 0.4, y - bm_['H'] / 2, 0.08, z=bm_['Z'] - bm_['bed'][2] + 0.0004,
             style=('gilt', 'bone', 'bone')[i], outline=True)
    strip('rib', 0.85, -0.1, 0.75)
    text('THE NILE', 0.85 + 0.375, -0.18, 0.06, z=0.02, outline=True)
    strip('plq', 1.0, -0.38, 0.6)
    text('HEAT', 1.3, -0.45, 0.06, z=0.024, outline=True)
    tm = meta['tarot']
    for (tx_, ty_, ts) in ((-2.3, -0.62, 1.0), (-1.7, -1.3, 0.4)):
        put_('tarot_frame', tx_, ty_, s=ts)
        text('THE TOWER', tx_ + tm['name'][0] * ts, ty_ + tm['name'][1] * ts, tm['name'][3] * 0.62 * ts, z=tm['name'][4] * ts)
        text('XVI', tx_ + tm['num'][0] * ts, ty_ + tm['num'][1] * ts, tm['num'][3] * 0.62 * ts, z=tm['num'][4] * ts)
    put_('medallion', -1.6, -0.42)
    put_('coin_rim', -1.6, -0.8)
    put_('tgl_cyl', -1.15, -0.42)
    put_('tgl_frame', -1.15, -0.42)
    strip('sld', -1.35, -0.78, 0.6)
    put_('sld_lever', -1.35 + 0.42, -0.78 + meta['sld']['rodY'], z=0.012)
    strip('tip', -0.55, -0.42, 0.55)
    put_('tip_tack', -0.55 - 0.02, -0.42 - 0.07, z=0.01)
    text('A tooltip', -0.55 + 0.275, -0.49, 0.045, z=0.01, style='ink')
    for i in range(3):
        put_('div_gilt_m_%d' % (i % 2), -0.55 + i * 0.25, -0.72)
    put_('div_gilt_mid', -0.55 + 0.375, -0.72 + 0.008, z=0.004)
    put_('div_gilt_end', -0.55, -0.72 + 0.008)
    put_('div_gilt_end', -0.55 + 0.75, -0.72 + 0.008, sx=-1)
    for i in range(3):
        put_('div_rope_m_%d' % (i % 2), -0.55 + i * 0.25, -0.86)
    put_('div_rope_end', -0.55, -0.86)
    put_('div_rope_end', -0.55 + 0.75, -0.86, sx=-1)
    if 'logo' in byname:
        put_('logo', 1.3, -0.95, s=0.28)
    # ---- camera, light, world
    sc = bpy.context.scene
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = 5.3
    cam.location = (-0.42, -6.0, -0.05)
    cam.rotation_euler = (math.pi / 2, 0.0, 0.0)
    col.objects.link(cam)
    sc.camera = cam
    bg = bpy.data.objects.new('bg', bpy.data.meshes.new('bg'))
    bg.data.from_pydata([(-4, 0.05, -3), (4, 0.05, -3), (4, 0.05, 3), (-4, 0.05, 3)], [], [(0, 1, 2, 3)])
    bm = bpy.data.materials.new('bg')
    bm.use_nodes = True
    bs = bm.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value = (0.05, 0.035, 0.03, 1)
    bs.inputs['Roughness'].default_value = 1.0
    bg.data.materials.append(bm)
    col.objects.link(bg)
    for nm, (rx, ry, rz), e, c in (('key', (0.8, 0.0, -0.65), 4.2, (1.0, 0.9, 0.75)), ('fill', (1.2, 0.0, 0.9), 1.2, (0.7, 0.8, 1.0))):
        L = bpy.data.objects.new(nm, bpy.data.lights.new(nm, 'SUN'))
        L.data.energy = e
        L.data.color = c
        L.data.angle = math.radians(12)
        L.rotation_euler = (rx, ry, rz)
        col.objects.link(L)
    w = bpy.data.worlds.new('w')
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.62, 0.52, 0.42, 1)
    w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.9
    sc.world = w
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = 24
    try:
        sc.cycles.use_denoising = True
    except Exception:
        pass
    sc.render.resolution_x, sc.render.resolution_y = size
    sc.render.filepath = path
    sc.view_settings.view_transform = 'Standard'
    os.makedirs(os.path.dirname(path), exist_ok=True)
    t0 = time.time()
    bpy.ops.render.render(write_still=True)
    print('sheet', path, '%.1fs' % (time.time() - t0))


def main():
    ap = argparse.ArgumentParser(description='build the UI kit (glTF) for dustUP')
    ap.add_argument('--out', default=OUT)
    ap.add_argument('--tex-only', metavar='DIR')
    ap.add_argument('--sheet', metavar='PNG', help='also render a contact sheet of the kit')
    ap.add_argument('--no-type', action='store_true', help='skip the Blender glyphs and logo')
    a = ap.parse_args()
    t0 = time.time()
    if not a.no_type:
        blender_type()
    paint_all()
    if a.tex_only:
        write_textures(a.tex_only)
        print('textures in', a.tex_only)
        return
    import tempfile
    import shutil
    tmp = tempfile.mkdtemp(prefix='uikit_tex_')
    try:
        tex = write_textures(tmp)
        build_kit()
        tot = sum(tri_count(d['bufs']) for d in B.OBJS)
        print('pieces:', len(B.OBJS), 'tris (before welding):', tot, '%.1fs' % (time.time() - t0))
        tris, byname, MATS = assemble(tex, a.out)
        big = sorted(tris.items(), key=lambda kv: -kv[1])[:6]
        print('heaviest:', big)
        print('wrote', a.out, '%.2f MB' % (os.path.getsize(a.out) / 1e6), '%.1fs' % (time.time() - t0))
        if a.sheet:
            contact_sheet(byname, MATS, a.sheet)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == '__main__':
    main()
