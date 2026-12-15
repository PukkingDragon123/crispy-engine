#!/usr/bin/env python3.13
"""THE UI KIT (dustUP): every frame, plank, plaque and fitting of the game's UI, carved headless in Blender
and exported as one glTF of named pieces (src/game/ui/kit/UiKit.ts reads it by those names).

  python3.13 tools/blender/ui_kit.py                  -> public/models/ui/ui_kit.glb
  python3.13 tools/blender/ui_kit.py --tex-only DIR   -> just the pixel-art textures (for a look)
  python3.13 tools/blender/ui_kit.py --sheet PNG      -> also render a contact sheet of the kit (Cycles, CPU)

Needs the pip Blender wheel for Python 3.13 (bpy==5.3.1), numpy and Pillow; reuses the noise, hieroglyph
masks and geometry kit of tools/blender/bazaar_set.py.

The pieces (kit metres, x right, y up, the face toward +z; one node each):
  pw_corner, pw_edge_0..2, pw_fill      carved walnut frame: a moulded rail with a gilt fillet, forged iron
                                        corner brackets, brass studs, an iron strap; parchment inset
  ps_corner, ps_edge_0..2, ps_fill      Egyptian gilt stone: a gilt rope torus, a band of painted sunk-relief
                                        hieroglyphs, a gilt bead; sun-disk corner blocks; papyrus inset
      (9-slice: a corner is the top-left one, mirrored for the others; an edge is a top-edge segment
       S long, rotated for the sides; the fill is 1 x 1 and its UVs scale with it)
  btn_<idle|hover|press>_l, _m_0..1, _tip  a pine plank button (3-slice) with iron straps (brass and a gilt
                                        inlay when hovered, darker and dusty when pressed); _tip is an arrow end
  rib_l, rib_m_0..1                     a red ribbon banner with gold cord hems and a swallowtail (3-slice)
  plq_l, plq_m_0..1                     a title plaque: dark walnut, gilt beads, gilt scroll volutes (3-slice)
  tarot_frame                           gilt filigree card frame, four suit emblems, a nameplate, a number plate
  medallion, coin_rim                   an icon medallion (rope rim, studs, enamel well) and a reeded coin rim
  sld_l, sld_m_0..1, sld_lever          a slotted plank with a brass rod, and a brass lever with a turned grip
  tgl_frame, tgl_cyl                    a revolver-cylinder toggle: three chambers loaded, three empty
  tip_l, tip_m_0..1, tip_tack           a torn paper tooltip slip and its brass tack
  div_gilt_m_0..1, div_gilt_mid, div_gilt_end, div_rope_m_0..1, div_rope_end   dividers
  gl_<code>                             Alagard letterforms, extruded and bevelled (extras: adv)
  logo                                  the "dustUP" logo: gilt and enamel letters on a walnut silhouette board
                                        on an iron backing
  kit_meta                              an empty whose extras hold the kit's dimensions (JSON)
Textures are crisp, limited-palette pixel art at 256 texels a metre (ink lines, hatching in the hollows,
worn highlights), nearest-filtered, one atlas plus a metal / roughness map, and two tiling insets.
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
PIGS = [p for p in B.PIGS if p is not None]

# material classes -> (roughness, metalness)
WOOD, IRONC, BRASSC, GILTC, STONE, CLOTH, PAPER, ENAMEL, DARK = range(9)
RM = {WOOD: (0.8, 0.0), IRONC: (0.48, 0.85), BRASSC: (0.3, 1.0), GILTC: (0.22, 1.0), STONE: (0.92, 0.0), CLOTH: (0.95, 0.0),
      PAPER: (0.9, 0.0), ENAMEL: (0.26, 0.0), DARK: (0.7, 0.0)}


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


def put(key, rgb, cls, kind='rect'):
    """a painted region (rows v-up: row 0 is v = 0); a 'tile' is stored 2 x 2 so a face up to a tile wide fits"""
    rgb = np.asarray(rgb, np.uint8)
    cls = np.asarray(cls, np.int64)
    th, tw = rgb.shape[:2]
    if kind == 'tile':
        rgb, cls = np.tile(rgb, (2, 2, 1)), np.tile(cls, (2, 2))
    h, w = rgb.shape[:2]
    x0, y0 = alloc(w, h)
    rough = np.array([RM[i][0] for i in range(len(RM))])[cls]
    metal = np.array([RM[i][1] for i in range(len(RM))])[cls]
    sl = (slice(y0 - PAD, y0 + h + PAD), slice(x0 - PAD, x0 + w + PAD))
    ATL[sl] = np.pad(rgb[::-1], ((PAD, PAD), (PAD, PAD), (0, 0)), mode='edge')
    AMR[sl + (1,)] = np.pad((rough[::-1] * 255).astype(np.uint8), PAD, mode='edge')
    AMR[sl + (2,)] = np.pad((metal[::-1] * 255).astype(np.uint8), PAD, mode='edge')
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


def pt_hiero(L, bands, seed, names):
    """the stone band: a gilt rope torus, a cavetto, sunk-relief hieroglyphs in faded pigment, a gilt bead"""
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
                rgb[m & (((tx + ty) % 3) == 0)] = SAND[0]
        elif kind == 'band':
            # register lines, then the signs, a divider at the head of each segment
            rgb[m & ((r == 0) | (ty == b - 1))] = SAND[1]
            hb = b - a
            gh = hb - 4
            x = 3
            k = 0
            rng = np.random.default_rng(seed)
            while True:
                nm = names[(k + seed) % len(names)]
                F, Lm = B.glyph(nm, h=gh, w=gh + 2)
                gh_, gw_ = F.shape
                if x + gw_ > L - 2:
                    break
                y0 = a + 2 + (gh - gh_) // 2
                sub = (slice(y0, y0 + gh_), slice(x, x + gw_))
                P = B.PIGS[B.GCOL.get(nm, 1)]
                fill = np.where(F, 1, 0)
                region = rgb[sub]
                region[F] = P[1]
                # sunk relief: the upper rim in shade, the lower rim lit
                up = F & ~np.vstack([np.zeros((1, gw_), bool), F[:-1]])
                lo = F & ~np.vstack([F[1:], np.zeros((1, gw_), bool)])
                region[up] = SAND[1]
                region[lo] = SAND[6]
                region[Lm & ~up] = INK
                rgb[sub] = region
                x += gw_ + 3 + int(rng.integers(0, 2))
                k += 1
            rgb[m & (tx == 0)] = SAND[1]
            rgb[m & (tx == 1)] = SAND[6]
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


def pt_plank(L, bands, seed, state, knot=False):
    """the plank's loop: top, chamfer, face (a border groove 3 px in), chamfer, underside, back"""
    h = max(b[1] for b in bands)
    tx, ty = grid(L, h)
    t = plank_face(tx, ty, seed, state, L, knot)
    cls = np.full((h, L), WOOD)
    gold = np.zeros((h, L), bool)
    for a, b, kind in bands:
        m = (ty >= a) & (ty < b)
        if kind in ('top', 'bot'):
            t[m] -= 1
        elif kind == 'chamH':
            t[m] += 2
        elif kind == 'chamL':
            t[m] -= 1
        elif kind in ('back', 'backc'):
            t[m] = 1
        elif kind == 'face':
            g0, g1 = a + 3, b - 4
            t[m & (ty == g0)] = 0
            t[m & (ty == g1)] = 0
            t[m & (ty == g0 + 1)] += 2
            t[m & (ty == g1 + 1)] += 2
            if state == 'hover':
                gold |= m & ((ty == g0) | (ty == g1))
            # nail holes near the edges
            for k in range(2):
                x = int(hsh(seed, k, 3) * (L - 6)) + 3
                t[(ty == a + 1) & (tx == x)] = 0
    rgb = pal(PINE, t)
    if gold.any():
        rgb[gold] = pal(GILT, 5 + (tx % 5 == 0).astype(int))[gold]
        cls[gold] = GILTC
    return rgb, cls


def pt_front(w, h, seed, state, poly, groove_in, P=PINE, W=None):
    """a front face cut to a polygon (texels, v up): pine with the border groove following its outline"""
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
    rgb = pal(P, t)
    cls = np.full((h, w), WOOD)
    if state == 'hover':
        rgb[gl] = GILT[5]
        cls[gl] = GILTC
    return rgb, cls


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
    """the tarot border: raised gilt scrolls (a vine with curls) over a darker gilt ground, ink edges"""
    h = max(b[1] for b in bands)
    tx, ty = grid(L, h)
    t = 3 + (fbm(tx, ty, 6, seed, 2) > 0.6).astype(int)
    cls = np.full((h, L), GILTC)
    for a, b, kind in bands:
        m = (ty >= a) & (ty < b)
        if kind == 'out':
            t[m] = 2
            t[m & (ty == a)] = 0
        elif kind == 'rim':
            t[m] = 5
            t[m & ((tx % 4) == 0)] = 6
        elif kind == 'band':
            hb = b - a
            c = a + hb / 2
            yv = c + (hb * 0.28) * np.sin(tx * 2 * math.pi / 24)
            d = np.abs(ty - yv)
            t[m] = 2
            t[m & (d < 1.4)] = 5
            t[m & (d >= 1.4) & (d < 2.2) & (ty < yv)] = 6
            # curls at the crests
            for k in range(L // 12 + 1):
                cx = k * 12 + 6
                cy = c + (hb * 0.3) * (1 if k % 2 == 0 else -1)
                dd = np.hypot(tx - cx, ty - cy)
                ring = m & (dd > 1.6) & (dd < 2.8)
                t[ring] = 5
                t[m & (dd <= 1.0)] = 6
            t[m & (hsh(tx, ty, seed + 1) < 0.04)] = 1
        elif kind == 'inner':
            t[m] = 4
            t[m & (ty == b - 1)] = 0
    rgb = pal(GILT, t)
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


def zlathe(p, prof, mp, n=12, lobes=0, lobe_amp=0.0, caps=None, rref=None):
    """a turned piece round +z (toward the viewer) standing on p: prof [(r, z)];
    u runs round it (at the widest radius), v along the profile"""
    prof = np.asarray(prof, float)
    t = np.arange(n + 1) / n * 2 * math.pi
    rref = rref or float(prof[:, 0].max())
    rings = []
    for r, z in prof:
        rr = r * (1 + lobe_amp * np.cos(lobes * t)) if lobes else np.full(n + 1, r)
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


def stud(p, r=0.008, h=0.006, mp=None, n=10):
    zlathe(p, [(r, 0.0), (r, h * 0.3), (r * 0.85, h * 0.72), (r * 0.5, h * 0.95), (0.0, h)], mp or K('brass'), n=n)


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

PROF_W = [((0.000, 0.000), 'side'), ((0.000, 0.034), 'cham'), ((0.006, 0.046), 'lip'), ((0.016, 0.051), 'lip'), ((0.026, 0.046), 'lipd'),
          ((0.031, 0.036), 'groove'), ((0.040, 0.034), 'groove'), ((0.045, 0.040), 'bead'), ((0.052, 0.047), 'bead'), ((0.060, 0.047), 'beadd'),
          ((0.067, 0.040), 'fillet'), ((0.080, 0.040), 'gilt'), ((0.088, 0.036), 'inner'), ((0.094, 0.027), 'inner'), ((0.100, 0.016), 'inner'),
          ((0.100, 0.004), None)]
PROF_S = [((0.0, 0.0), 'sside'), ((0.0, 0.03), 'torus'), ((0.004, 0.04), 'torus'), ((0.012, 0.045), 'torus'), ((0.02, 0.041), 'torus'),
          ((0.024, 0.034), 'scav'), ((0.028, 0.036), 'band'), ((0.094, 0.036), 'scav'), ((0.098, 0.04), 'gbead'), ((0.104, 0.043), 'gbead'),
          ((0.11, 0.04), 'sin'), ((0.114, 0.03), 'sin'), ((0.12, 0.02), 'sin'), ((0.12, 0.004), None)]
_c = BTN['ch']
PROF_B = [((0.0, 0.004), 'top'), ((0.0, BTN['Z'] - _c), 'chamH'), ((_c, BTN['Z']), 'face'), ((BTN['H'] - _c, BTN['Z']), 'chamL'),
          ((BTN['H'], BTN['Z'] - _c), 'bot'), ((BTN['H'], 0.004), 'backc'), ((BTN['H'] - 0.004, 0.0), 'back'), ((0.004, 0.0), 'backc')]
PROF_P = [((0.0, 0.0), 'side'), ((0.0, 0.02), 'gb'), ((0.004, 0.028), 'gb'), ((0.01, 0.03), 'gb'), ((0.016, 0.026), 'gb'), ((0.018, 0.022), 'face'),
          ((PLQ['H'] - 0.018, 0.022), 'gb'), ((PLQ['H'] - 0.016, 0.026), 'gb'), ((PLQ['H'] - 0.01, 0.03), 'gb'), ((PLQ['H'] - 0.004, 0.028), 'gb'),
          ((PLQ['H'], 0.02), 'side'), ((PLQ['H'], 0.0), None)]
PROF_SL = [((0.0, 0.0), 'top'), ((0.0, 0.024), 'chamH'), ((0.006, 0.03), 'face'), ((0.022, 0.03), 'gw'), ((0.026, 0.022), 'gw'), ((0.026, 0.012), 'gb'),
           ((0.044, 0.012), 'gw'), ((0.044, 0.022), 'gw'), ((0.048, 0.03), 'face'), ((0.064, 0.03), 'chamL'), ((0.07, 0.024), 'bot'), ((0.07, 0.0), None)]
PROF_T = [((0.0, 0.0), 'out'), ((0.0, 0.012), 'out'), ((0.004, 0.018), 'rim'), ((0.01, 0.021), 'band'), ((0.034, 0.019), 'rim'), ((0.039, 0.015), 'inner'),
          ((0.045, 0.008), 'inner'), ((0.045, 0.002), None)]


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
                   ('glyph_face', lambda: pt_metal(64, 21, 'gilt')), ('glyph_side', lambda: (pal(GILT, 2 + (grid(32, 32)[1] % 4 == 0)), np.full((32, 32), GILTC)))):
        rgb, cls = fn()
        put(nm, rgb, cls, 'tile')
    # wood frame: the corner's L of rail and three edge segments
    bw = bands_of(PROF_W)
    Lc = int(math.ceil(2 * FRAME_W['C'] * D)) + 4
    put('pw_c', *pt_molding(Lc, bw, 31))
    for k in range(3):
        put(f'pw_e{k}', *pt_molding(int(FRAME_W['S'] * D), bw, 31 + 7 * (k + 1), tileW=int(FRAME_W['S'] * D)))
    # stone frame: three hieroglyph band segments and the corner block's face
    bs = bands_of(PROF_S)
    names = ['ankh', 'djed', 'eye', 'was', 'scarab', 'falcon', 'sun', 'nefer', 'ibis', 'shen', 'cobra', 'maat', 'reed', 'water', 'star', 'jackal']
    for k in range(3):
        put(f'ps_e{k}', *pt_hiero(int(FRAME_S['S'] * D), bs, 5 * k + 2, names))
    T = int(FRAME_S['C'] * D)
    tx, ty = grid(T, T)
    rgb, cls = pt_stone(T, 41)
    c = (T - 1) / 2
    d = np.hypot(tx - c, ty - c)
    ang = np.arctan2(ty - c, tx - c)
    rays = (d > 16) & (d < 23) & ((np.floor((ang + math.pi) / (2 * math.pi) * 16) % 2) == 0)
    rgb[rays] = pal(SAND, 2)
    rgb[(d >= 23) & (d < 24.2)] = SAND[1]
    rgb[(d >= 24.2) & (d < 25.4)] = SAND[6]
    rgb[(np.abs(tx - c) > c - 3) | (np.abs(ty - c) > c - 3)] = SAND[3]
    rgb[(np.abs(tx - c) > c - 1) | (np.abs(ty - c) > c - 1)] = SAND[1]
    put('ps_c', rgb, cls)
    # buttons: the plank loop, the end caps, the arrow tips, three states each
    bb = bands_of(PROF_B, closed=True)
    capP, tipP = cap_poly(), tip_poly()
    for st in ('idle', 'hover', 'press'):
        for k in range(2):
            put(f'b_{st}_m{k}', *pt_plank(int(BTN['S'] * D), bb, 51 + k, st, knot=(k == 1)))
        w, h = int(BTN['cap'] * D) + 2, int(BTN['H'] * D) + 2
        put(f'b_{st}_cap', *pt_front(w, h, 55, st, (capP - capP.min(0)) * D, BTN['ch'] * D + 3))
        w = int(BTN['tip'] * D) + 2
        put(f'b_{st}_tip', *pt_front(w, h, 57, st, (tipP - tipP.min(0)) * D, BTN['ch'] * D + 3))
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
    perim = card_perimeter()
    put('tarot', *pt_filigree(int(math.ceil(perim * D)) + 2, bands_of(PROF_T), 101))
    put('medal', *pt_medal(int(2 * math.pi * 0.12 * D) + 2, medal_bands(), 111))
    lw = logo_dims()
    put('logo_gilt', *pt_logo(min(1000, int(lw[0] * 150)), int(lw[1] * 150), 121, 'gilt'))
    put('logo_enamel', *pt_logo(int(lw[2] * 150), int(lw[1] * 150), 122, 'enamel'))
    put('logo_wood', *pt_logo(int((lw[0] + lw[2] + 0.5) * 120), int((lw[1] + 0.4) * 120), 123, 'wood'))
    put('logo_iron', *pt_metal(48, 124, 'iron'), kind='tile')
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
    for nm, im in (('kit', ATL), ('kit_mr', AMR)):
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


def frame_wood():
    C, R, S = FRAME_W['C'], FRAME_W['R'], FRAME_W['S']
    prof = prof_pts(PROF_W)
    with obj('pw_corner', extras=dict(role='corner')):
        rail([(C, 0.0), (0.0, 0.0), (0.0, -C)], prof, K('pw_c'), inward='ccw')
        # the forged corner bracket over the lip, with spade ends and a flange down the outer side
        a = 0.034
        L = 0.15
        br = [(0.0, 0.0), (L, 0.0), (L + 0.012, -a * 0.5), (L, -a), (a, -a), (a, -L), (a * 0.5, -L - 0.012), (0.0, -L)]
        slab(br, 0.046, 0.054, K('iron'), bev=0.0015)
        slab([(0.0, 0.0), (L, 0.0), (L, 0.006), (-0.006, 0.006), (-0.006, -L), (0.0, -L)], 0.018, 0.054, K('iron'), bev=0.0015)
        for p in ((0.017, -0.017), (0.085, -0.017), (0.017, -0.085), (0.135, -0.017), (0.017, -0.135)):
            stud((p[0], p[1], 0.054), r=0.0075 if p == (0.017, -0.017) else 0.0058, h=0.006, mp=K('brass'))
    for k in range(3):
        with obj(f'pw_edge_{k}', extras=dict(role='edge')):
            rail([(0.0, 0.0), (S, 0.0)], prof, K(f'pw_e{k}'), inward='cw')
            if k == 1:
                # an iron strap round the rail, two rivets
                x0 = S * 0.5
                slab([(x0 - 0.009, 0.004), (x0 + 0.009, 0.004), (x0 + 0.009, -R + 0.004), (x0 - 0.009, -R + 0.004)], 0.046, 0.0545, K('iron'), bev=0.0015)
                for y in (-0.018, -0.07):
                    stud((x0, y, 0.0545), r=0.0045, h=0.004, mp=K('iron'))
            if k == 2:
                stud((S * 0.5, -0.016, 0.05), r=0.006, h=0.006, mp=K('brass'))
    fill('pw_fill', 'parch', FRAME_W['fz'])


def fill(name, tex, z):
    """a 1 x 1 inset, gently cushioned (its UVs: metres)"""
    with obj(name, extras=dict(role='fill')):
        def fn(U, Vv):
            x, y = U - 0.5, Vv - 0.5
            bump = 0.0015 * (1 - (2 * x) ** 4) * (1 - (2 * y) ** 4)
            return np.stack([x, y, z + bump + np.zeros_like(x)], -1)

        B.sheet(8, 8, fn, FILL(tex), uvfn=lambda U, Vv, P: (U, Vv))


def frame_stone():
    C, R, S = FRAME_S['C'], FRAME_S['R'], FRAME_S['S']
    prof = prof_pts(PROF_S)
    with obj('ps_corner', extras=dict(role='corner')):
        sq = [(0.0, 0.0), (C, 0.0), (C, -C), (0.0, -C)]
        slab(sq, 0.0, 0.048, K('ps_c'), K('stone'), bev=0.004, uvo=(0.0, -C))
        # the sun disk: a gilt dome in a ring, and a gilt torus round the block's top
        zlathe((C / 2, -C / 2, 0.048), [(0.05, 0.0), (0.05, 0.004), (0.046, 0.008), (0.04, 0.01), (0.038, 0.006), (0.034, 0.006), (0.032, 0.014),
                                        (0.022, 0.02), (0.0, 0.023)], K('gilt'), n=28, caps=(False, True))
        rail([(0.0, 0.0), (C, 0.0), (C, -C), (0.0, -C)], [(0.0, 0.044), (0.002, 0.052), (0.006, 0.054), (0.01, 0.05), (0.012, 0.046)], K('gilt'),
             inward='cw', closed=True)
    for k in range(3):
        with obj(f'ps_edge_{k}', extras=dict(role='edge')):
            rail([(0.0, 0.0), (S, 0.0)], prof, K(f'ps_e{k}'), inward='cw')
    fill('ps_fill', 'papyrus', FRAME_S['fz'])


def strap_ring(x, z_front, mp, w=0.014):
    """an iron band wrapped round the plank at x (built in the yz plane, turned into place)"""
    H, Z = BTN['H'], BTN['Z']
    o = 0.0035
    path = [(-o, 0.0 + o), (Z + o, 0.0 + o), (Z + o, -H - o), (-o, -H - o)]
    prof = [(0.0, 0.0), (-0.0035, 0.0006), (-0.0045, 0.003), (-0.0045, w - 0.003), (-0.0035, w - 0.0006), (0.0, w)]
    with at((x + w / 2, 0.0, 0.0), yaw=-math.pi / 2):
        rail(path, prof, mp, inward='cw', closed=True, want=(0, 1, 0), test=2)


def buttons():
    H, Z, S, c = BTN['H'], BTN['Z'], BTN['S'], BTN['ch']
    prof = prof_pts(PROF_B)
    capP, tipP = cap_poly(), tip_poly()
    for st in ('idle', 'hover', 'press'):
        metal = K('brass') if st == 'hover' else K('iron')
        for k in range(2):
            with obj(f'btn_{st}_m_{k}', extras=dict(role='mid')):
                rail([(0.0, 0.0), (S, 0.0)], prof, K(f'b_{st}_m{k}'), inward='cw', ring_closed=True)
        with obj(f'btn_{st}_l', extras=dict(role='cap')):
            slab(capP, 0.0, Z, K(f'b_{st}_cap'), K('pine_end'), bev=c, uvo=tuple(capP.min(0)), back=True)
            strap_ring(-0.05, Z, metal)
            for y in (-0.035, -H + 0.035):
                stud((-0.043, y, Z + 0.0045), r=0.005, h=0.004, mp=metal)
        with obj(f'btn_{st}_tip', extras=dict(role='tip')):
            slab(tipP, 0.0, Z, K(f'b_{st}_tip'), K('pine_end'), bev=c, uvo=tuple(tipP.min(0)), back=True)
            stud((0.038, -H / 2, Z), r=0.0075, h=0.006, mp=K('brass') if st == 'hover' else K('iron'))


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


def tarot():
    W, H, R = CARD['W'], CARD['H'], CARD['R']
    with obj('tarot_frame', extras=dict(role='tarot')):
        P = card_outline()
        rail(P, prof_pts(PROF_T), K('tarot'), inward='ccw', closed=True)
        # corner bosses with the suit emblems
        cx, cy = W / 2 - 0.055, H / 2 - 0.055
        for (sx, sy, suit) in ((-1, 1, 'cups'), (1, 1, 'swords'), (-1, -1, 'wands'), (1, -1, 'pents')):
            p = (sx * cx, sy * cy)
            zlathe((p[0], p[1], 0.0), [(0.04, 0.0), (0.04, 0.012), (0.036, 0.02), (0.03, 0.022), (0.028, 0.018), (0.0, 0.018)], K('gilt'), n=24, caps=(False, True))
            with at((p[0], p[1], 0.02)):
                emblem(suit)
        # the nameplate (a cartouche) and the number plate
        for (y, w, h) in ((-H / 2 + 0.055, 0.42, 0.075), (H / 2 - 0.05, 0.14, 0.058)):
            pl = rounded_rect(w, h, h / 2 - 0.002, n=6, cy=y)
            slab(pl, 0.0, 0.022, K('gilt'), bev=0.004)
            slab(offset_poly(pl if signed_area(pl) > 0 else pl[::-1], 0.008), 0.022, 0.024, K('lapis'), bev=0.001)
            for sx in (-1, 1):
                stud((sx * (w / 2 - h / 2 + 0.004) * 0.0 + sx * (w / 2 - 0.012), y, 0.022), r=0.004, h=0.004, mp=K('gilt'))


def emblem(suit):
    g = K('gilt')
    if suit == 'cups':
        with at((0.0, -0.018, 0.0)):
            B.lathe([(0.012, 0.0), (0.012, 0.003), (0.003, 0.006), (0.003, 0.016), (0.008, 0.02), (0.014, 0.03), (0.015, 0.038), (0.013, 0.039)], g, n=10,
                    caps=(True, False))
    elif suit == 'swords':
        with at((0.0, 0.0, 0.0), roll=-math.pi / 4):
            slab([(-0.003, -0.012), (0.003, -0.012), (0.003, 0.026), (0.0, 0.034), (-0.003, 0.026)], 0.0, 0.006, K('iron'), bev=0.001)
            slab([(-0.013, -0.015), (0.013, -0.015), (0.013, -0.011), (-0.013, -0.011)], 0.0, 0.008, g, bev=0.001)
            slab([(-0.0025, -0.03), (0.0025, -0.03), (0.0025, -0.015), (-0.0025, -0.015)], 0.0, 0.006, K('walnut'), bev=0.001)
            stud((0.0, -0.032, 0.0), r=0.004, h=0.006, mp=g)
    elif suit == 'wands':
        P = np.array([(-0.02, -0.022, 0.004), (0.0, 0.0, 0.006), (0.02, 0.022, 0.004)])
        tube2(P, np.array([0.004, 0.0035, 0.003]), K('walnut'), n=6)
        for (x, y, a) in ((-0.004, 0.004, 0.6), (0.008, 0.006, -0.9), (0.014, 0.018, 0.4)):
            with at((x, y, 0.006), roll=a):
                slab([(0.0, 0.0), (0.004, 0.004), (0.0, 0.012), (-0.004, 0.004)], 0.0, 0.003, K('brass'), bev=0.0008)
    else:
        zlathe((0.0, 0.0, 0.0), [(0.019, 0.0), (0.019, 0.004), (0.017, 0.006), (0.0, 0.006)], g, n=20, caps=(False, True))
        star = []
        for i in range(10):
            a = math.pi / 2 + i * math.pi / 5
            r = 0.015 if i % 2 == 0 else 0.0062
            star.append((math.cos(a) * r, math.sin(a) * r))
        slab(star, 0.006, 0.009, K('lapis'), g, bev=0.0008)


def medallion():
    with obj('medallion', extras=dict(role='medallion')):
        prof = [(r, z) for (r, z), _ in MEDAL]
        zlathe((0.0, 0.0, 0.0), prof, K('medal'), n=48, caps=(False, False))
        for i in range(8):
            a = i * math.pi / 4 + math.pi / 8
            stud((math.cos(a) * 0.095, math.sin(a) * 0.095, 0.019), r=0.0055, h=0.005, mp=K('gilt'))
    with obj('coin_rim', extras=dict(role='coin')):
        zlathe((0.0, 0.0, 0.0), [(0.1, 0.0), (0.1, 0.012), (0.096, 0.014), (0.084, 0.012), (0.08, 0.008), (0.08, 0.0)], K('gilt'), n=72, lobes=36,
               lobe_amp=0.012, caps=(False, False))
        for i in range(24):
            a = i * math.pi / 12
            stud((math.cos(a) * 0.09, math.sin(a) * 0.09, 0.013), r=0.0036, h=0.003, mp=K('gilt'), n=6)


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
        zlathe((0.0, 0.0, 0.012), [(0.02, 0.0), (0.02, 0.008), (0.016, 0.014), (0.006, 0.016), (0.0, 0.016)], K('brass'), n=16, caps=(False, True))
        slab([(-0.008, 0.0), (0.008, 0.0), (0.0055, 0.1), (-0.0055, 0.1)], 0.02, 0.032, K('brass'), bev=0.002)
        with at((0.0, 0.098, 0.026)):
            B.lathe([(0.007, 0.0), (0.009, 0.004), (0.007, 0.008), (0.012, 0.016), (0.016, 0.03), (0.014, 0.042), (0.008, 0.05), (0.0, 0.052)], K('walnut'),
                    n=12, caps=(True, True))
            B.lathe([(0.0085, -0.004), (0.0095, -0.002), (0.0095, 0.004), (0.0085, 0.006)], K('brass'), n=12, caps=(False, False))


def toggle():
    with obj('tgl_cyl', extras=dict(role='cylinder')):
        prof = [(0.064, -0.06), (0.07, -0.054), (0.07, -0.006), (0.066, 0.0), (0.024, 0.0), (0.02, 0.004), (0.0, 0.004)]
        zlathe((0.0, 0.0, 0.0), prof, K('iron'), n=36, lobes=6, lobe_amp=0.05, caps=(False, True))
        for i in range(6):
            a = math.pi / 2 + i * math.pi / 3
            p = (math.cos(a) * 0.042, math.sin(a) * 0.042)
            if i % 2 == 0:
                zlathe((p[0], p[1], 0.0), [(0.017, 0.0), (0.017, 0.003), (0.0155, 0.0045), (0.0055, 0.0045), (0.0055, 0.0052), (0.0, 0.0052)],
                       K('brass'), n=14, caps=(False, True))
            else:
                zlathe((p[0], p[1], 0.0), [(0.0165, 0.0), (0.0165, 0.0008), (0.0, 0.0008)], K('hole'), n=14, caps=(False, True))
    with obj('tgl_frame', extras=dict(role='frame')):
        P = arc((0.0, 0.0), 0.088, math.radians(160), math.radians(20), 18)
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
        zlathe((0.0, 0.0, 0.0), [(0.013, 0.0), (0.013, 0.002), (0.011, 0.004), (0.006, 0.007), (0.0, 0.0075)], K('brass'), n=16, caps=(False, True))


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
        zlathe((0.0, 0.0, 0.012), [(0.012, 0.0), (0.012, 0.002), (0.009, 0.006), (0.0, 0.008)], K('lapis'), n=14, caps=(False, True))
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
LOGO = {}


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
        V, F = mesh(ch, 0.05, 0.012, 1)
        if not len(V):
            continue
        V[:, 2] += 0.05  # the back face at z = 0, the face at +0.112
        TEXT_MESHES['gl_%d' % ord(ch)] = (V, F, pf.getlength(ch) / 1000 * k)
    # the logo: gilt "dust", enamel "UP", on a walnut silhouette board on an iron backing
    adv_dust = pf.getlength('dust') / 1000 * k
    Vd, Fd = mesh('dust', 0.07, 0.022, 2)
    Vu, Fu = mesh('UP', 0.07, 0.022, 2)
    Vu[:, 0] += adv_dust + 0.03
    Vb, Fb = mesh('dustUP', 0.03, 0.012, 1, offset=0.07)
    Vi, Fi = mesh('dustUP', 0.02, 0.008, 1, offset=0.1)
    LOGO.update(dust=(Vd, Fd), up=(Vu, Fu), board=(Vb, Fb), iron=(Vi, Fi), adv_dust=adv_dust)
    print('type: %d glyphs, cap %.3f em, k %.3f' % (len(TEXT_MESHES), cap, k))


def logo_dims():
    # (dust width, letter height, UP width) before Blender has set them: generous estimates for the textures
    return (2.3, 0.9, 1.3)


def emit_text(V, F, front, side, uvo, d_front=1.0, sidez=None):
    """a Blender type mesh: faces toward +z take the front map (planar), the rest the side map"""
    V = np.asarray(V, float)
    Ff, Uf, Fs, Us = [], [], [], []
    for f in F:
        n = face_normal(V, f)
        p = V[list(f)]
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
            emit_text(V, F, K('glyph_face'), K('glyph_side'), (0.0, 0.0), d_front=0.5)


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
        emit_text(Vi + sh + [0, 0, -0.02], Fi, K('logo_iron', k=60 / D), K('iron'), (x0 - cx - 0.2, -0.2))
        emit_text(Vb + sh + [0, 0, 0.0], Fb, K('logo_wood', k=120 / D), K('walnut'), (x0 - cx - 0.2, -0.2))
        emit_text(Vd + sh + [0, 0, 0.03], Fd, K('logo_gilt', k=150 / D), K('glyph_side'), (x0 - cx, 0.0))
        emit_text(Vu + sh + [0, 0, 0.03], Fu, K('logo_enamel', k=150 / D), K('glyph_side'), (LOGO['adv_dust'] + 0.03 - cx + x0 * 0, 0.0))
        LOGO['w'], LOGO['h'] = x1 - x0, y1 - y0
    empty('logo_sweep', parent='logo', p=(0.0, (y1 - y0) / 2, 0.15))


def kit_meta():
    meta = dict(
        version=1, D=D,
        wood=dict(FRAME_W, edges=3, fill='pw_fill', tile=FILL_TILE), stone=dict(FRAME_S, edges=3, fill='ps_fill', tile=FILL_TILE),
        btn=dict(BTN, mids=2, states=['idle', 'hover', 'press']), rib=dict(RIB, mids=2), plq=dict(PLQ, mids=2), sld=dict(SLD, mids=2),
        tip=dict(TIP, mids=2), div=dict(DIV, mids=2),
        tarot=dict(CARD, window=[-CARD['W'] / 2 + 0.045, -CARD['H'] / 2 + 0.1, CARD['W'] / 2 - 0.045, CARD['H'] / 2 - 0.085],
                   name=[0.0, -CARD['H'] / 2 + 0.055, 0.36, 0.05, 0.025], num=[0.0, CARD['H'] / 2 - 0.05, 0.1, 0.04, 0.025]),
        medallion=dict(r=0.12, well=0.078, z=0.012), coin=dict(r=0.1, inner=0.08),
        toggle=dict(r=0.07, step=60, loaded=[0, 2, 4]),
        glyph=dict(cap=GLYPH.get('cap', 0.7), base=GLYPH.get('base', 0.0), space=GLYPH.get('space', 0.3), depth=0.112),
        logo=dict(w=LOGO.get('w', 3.4), h=LOGO.get('h', 0.8)),
    )
    empty('kit_meta', kit=json.dumps(meta))


def build_kit():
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

    atl, mr = image(tex['kit']), image(tex['kit_mr'], True)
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

    def frame(kind, x, y, w, h, s=1.0):
        m = meta[kind]
        p = 'pw' if kind == 'wood' else 'ps'
        C, S = m['C'], m['S']
        for (sx, sy) in ((1, 1), (-1, 1), (1, -1), (-1, -1)):
            put_(p + '_corner', x + sx * -w / 2 * s, y + sy * h / 2 * s, sx, sy, s=s)
        for horiz in (True, False):
            L = (w if horiz else h) - 2 * C
            n = max(1, round(L / S))
            k = L / (n * S)
            for i in range(n):
                v = p + '_edge_%d' % ((i * 7 + (0 if horiz else 3)) % 3)
                if horiz:
                    for sy in (1, -1):
                        put_(v, x + (-w / 2 + C + i * S * k) * s, y + sy * h / 2 * s, k, sy, s=s)
                else:
                    put_(v, x - w / 2 * s, y + (-h / 2 + C + i * S * k) * s, k, 1, rot=math.pi / 2, s=s)
                    put_(v, x + w / 2 * s, y + (h / 2 - C - i * S * k) * s, k, 1, rot=-math.pi / 2, s=s)
        me = byname[m['fill']].data.copy()
        fw, fh = w - 2 * m['inset'], h - 2 * m['inset']
        uv = me.uv_layers[0]
        arr = np.zeros(len(uv.data) * 2, np.float32)
        uv.data.foreach_get('uv', arr)
        arr = arr.reshape(-1, 2) * [fw / m['tile'], fh / m['tile']]
        uv.data.foreach_set('uv', arr.ravel())
        put_(m['fill'], x, y, fw, fh, s=s, data=me)

    def text(st, x, y, size, s=1.0, z=0.0, center=True):
        g = meta['glyph']
        k = size / g['cap']
        adv = [byname['gl_%d' % ord(c)]['adv'] if ('gl_%d' % ord(c)) in byname else g['space'] for c in st]
        W = sum(adv) * k
        cx = x - (W / 2 if center else 0)
        for c, a in zip(st, adv):
            if ('gl_%d' % ord(c)) in byname:
                put_('gl_%d' % ord(c), cx, y - size / 2 - g['base'] * k, s=k, z=z)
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
    frame('wood', -2.05, 0.55, 1.5, 1.05)
    text('LEDGER', -2.05, 0.62, 0.1)
    frame('stone', -0.35, 0.55, 1.5, 1.05)
    text('THOTH', -0.35, 0.62, 0.1)
    for i, st in enumerate(('idle', 'hover', 'press')):
        y = 0.88 - i * 0.3
        strip('btn_%s' % st, 0.75, y, 0.8, right='tip' if i == 0 else 'mirror')
        text(('NEW RUN', 'SETTINGS', 'BACK')[i], 0.75 + 0.4, y - 0.1, 0.075, z=0.05)
    strip('rib', 0.85, -0.12, 0.75)
    text('THE NILE', 0.85 + 0.375, -0.2, 0.06, z=0.02)
    strip('plq', 1.0, -0.4, 0.6)
    text('HEAT', 1.3, -0.47, 0.06, z=0.024)
    put_('tarot_frame', -2.25, -0.65)
    put_('medallion', -1.6, -0.45)
    put_('coin_rim', -1.6, -0.82)
    put_('tgl_cyl', -1.15, -0.45)
    put_('tgl_frame', -1.15, -0.45)
    strip('sld', -1.35, -0.8, 0.6)
    put_('sld_lever', -1.35 + 0.42, -0.8 + meta['sld']['rodY'], z=0.012)
    strip('tip', -0.55, -0.42, 0.55)
    put_('tip_tack', -0.55 - 0.02, -0.42 - 0.07, z=0.01)
    text('A tooltip', -0.55 + 0.275, -0.49, 0.045, z=0.01)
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
