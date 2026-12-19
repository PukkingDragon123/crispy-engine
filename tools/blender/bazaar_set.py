#!/usr/bin/env python3.13
"""THE BAZAAR SET (dustUP): Ozymandias's caravanserai, built headless in Blender and exported as glTF.

  python3.13 tools/blender/bazaar_set.py            -> public/models/bazaar/bazaar_set.glb
  python3.13 tools/blender/bazaar_set.py --tex-only DIR -> just the pixel-art textures (for a look)
  python3.13 tools/blender/bazaar_set.py --glyphs FONT  -> rebuild glyphs.png from Noto Sans Egyptian Hieroglyphs

Needs the pip Blender wheel for Python 3.13 (pip install --user bpy==5.3.1), numpy and Pillow.

A walled courtyard "bigger on the inside" of Gobi's house: sun-baked adobe walls on a sandstone plinth
under a painted hieroglyph frieze and an Egyptian gorge cornice, a timber gallery round the walls whose
plank roof leaks stripes of sun, torn canvas sails over the open middle, lamps on ropes, and the ring of
stalls (src/game/ui/bazaar/BazaarSet.ts reads the set by the names of its empties):
  guns     a hewn-timber gun stall: plank rack wall with iron peg pairs, longhorn skull, scarred bench,
           vise, grindstone, rusty tin over the awning
  tonics   a teal apothecary: a wall of little labelled drawers, shelves of glass, an alembic, herbs drying
  counter  Ozymandias's own: a carved, painted relief front (his cartouche, Anubis on his shrines) under a
           thick timber top, Maat's balance,
           his coin tray and ledger, a tall shelf of jars behind him, chests, a bell
  fortune  a purple star awning, velvet drapes tied back, a gold-hemmed round table, a crystal ball on brass
           claws, tarot cards, candles, an armillary sphere
  curios   sandstone offering stands, a shelf of relics, a dried crocodile hung from the beam, a gong
  black    a dark timber alcove behind two velvet curtains, a draped table, an hourglass, a red lantern
Each stall but the black market also carries its own roped canvas tarp (shown while it is shut).
Big surfaces carry crisp, limited-palette pixel-art textures (32-64 texels a metre; the carved, painted reliefs
of the frieze and the counter 128-192, cut from real hieroglyph forms kept in tools/blender/glyphs.png),
all nearest-filtered; small things share one atlas of material swatches. Geometry is hewn, chamfered, sagging and worn:
nothing is a plain primitive. Metres, +y up in the game (Blender +z), the door on the game's +z.
"""
import sys, os, math, argparse, time

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
FONT = os.path.join(ROOT, 'src', 'assets', 'fonts', 'alagard.ttf')

# =============================================================================== noise kit
_M32 = np.uint64(0xFFFFFFFF)


def hsh(x, y=0, s=0):
    """integer hash -> [0, 1) (vectorised)"""
    x0, y0 = x, y
    x = np.atleast_1d(np.asarray(x)).astype(np.int64).astype(np.uint64)
    y = np.atleast_1d(np.asarray(y)).astype(np.int64).astype(np.uint64)
    h = (x * np.uint64(374761393) + y * np.uint64(668265263) + np.uint64((s * 2246822519 + 97) & 0xFFFFFFFF)) & _M32
    h = ((h ^ (h >> np.uint64(13))) * np.uint64(1274126177)) & _M32
    h = h ^ (h >> np.uint64(16))
    r = (h & np.uint64(0xFFFFFF)).astype(np.float64) / 16777216.0
    return r if r.size > 1 or np.ndim(x0) or np.ndim(y0) else float(r[0])


def vn(x, y, cx, cy, seed, W=None, H=None):
    """value noise on a cx x cy cell grid; tiles over W x H texels when given"""
    gx, gy = np.asarray(x, float) / cx, np.asarray(y, float) / cy
    ix, iy = np.floor(gx).astype(np.int64), np.floor(gy).astype(np.int64)
    fx, fy = gx - ix, gy - iy
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    px = int(round(W / cx)) if W else None
    py = int(round(H / cy)) if H else None

    def g(i, j):
        if px: i = np.mod(i, px)
        if py: j = np.mod(j, py)
        return hsh(i, j, seed)
    a, b, c, d = g(ix, iy), g(ix + 1, iy), g(ix, iy + 1), g(ix + 1, iy + 1)
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy


def fbm(x, y, cell, seed, oct=4, W=None, H=None, aniso=1.0):
    t, amp, tot = 0.0, 1.0, 0.0
    for o in range(oct):
        c = max(1.0, cell / 2 ** o)
        t = t + vn(x, y, c, c * aniso, seed + o * 31, W, H) * amp
        tot += amp
        amp *= 0.5
    return t / tot


def n3(p, scale, seed):
    """3D value noise in [-1, 1] for geometry (p: (n, 3))"""
    p = np.asarray(p, float) / scale
    i = np.floor(p).astype(np.int64)
    f = p - i
    f = f * f * (3 - 2 * f)
    out = np.zeros(len(p))
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                h = hsh(i[:, 0] + dx, i[:, 1] * 7919 + dy * 7919 + (i[:, 2] + dz) * 104729, seed)
                w = (f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1]) * (f[:, 2] if dz else 1 - f[:, 2])
                out += h * w
    return out * 2 - 1


def n3f(p, scale, seed, oct=3):
    t, a, tot = 0.0, 1.0, 0.0
    for o in range(oct):
        t = t + n3(p, scale / 2 ** o, seed + o * 17) * a
        tot += a
        a *= 0.5
    return t / tot


def hexc(h):
    return np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255], np.uint8)


def ramp(*hs):
    return np.array([hexc(h) for h in hs], np.uint8)


def paint(img, mask, col):
    img[mask] = col


# =============================================================================== textures
# Every texture is pixel art: a few tones per material, structure first (courses, planks, weave),
# hand-placed-looking wear on top. Row 0 is the top of the PNG.
TEX = {}


def courses(W, H, heights, lengths, seed, stagger=True):
    """rows of blocks that tile W x H: (id, lx, ly, L, Hh) per texel"""
    rng = np.random.default_rng(seed)
    hs = []
    while sum(hs) < H:
        hs.append(int(rng.choice(heights)))
    hs[-1] -= sum(hs) - H
    if hs[-1] < min(heights) // 2 + 1:
        hs[-2] += hs.pop()
    sid = np.zeros((H, W), np.int64)
    LX, LY, LL, HH = (np.zeros((H, W), np.int64) for _ in range(4))
    y0, n = 0, 0
    for r, h in enumerate(hs):
        ls = []
        while sum(ls) < W:
            ls.append(int(rng.choice(lengths)))
        ls[-1] -= sum(ls) - W
        if ls[-1] < min(lengths) // 2 + 1:
            ls[-2] += ls.pop()
        off = int(rng.integers(0, W)) if stagger else 0
        x0 = 0
        for L in ls:
            xs = (np.arange(x0, x0 + L) + off) % W
            sid[y0:y0 + h, xs] = n
            LX[y0:y0 + h, xs] = np.arange(L)[None, :]
            LY[y0:y0 + h, xs] = np.arange(h)[:, None]
            LL[y0:y0 + h, xs] = L
            HH[y0:y0 + h, xs] = h
            x0 += L
            n += 1
        y0 += h
    return sid, LX, LY, LL, HH


def crack_walks(tone, sids, chance, seed, val, maxlen=40, W=None, H=None, vertical=False):
    """hairline cracks wandering across some blocks"""
    rng = np.random.default_rng(seed)
    Hh, Ww = tone.shape
    ids = np.unique(sids)
    for i in ids:
        if rng.random() > chance:
            continue
        ys, xs = np.nonzero(sids == i)
        k = rng.integers(len(ys))
        y, x = int(ys[k]), int(xs[k])
        dx, dy = (0, 1) if vertical else ((1 if rng.random() < .5 else -1), 0)
        for _ in range(int(rng.integers(maxlen // 3, maxlen))):
            if sids[y % Hh, x % Ww] != i:
                break
            tone[y % Hh, x % Ww] = val
            r = rng.random()
            if vertical:
                y += 1
                if r < .3: x += 1
                elif r < .6: x -= 1
            else:
                x += dx
                if r < .35: y += 1
                elif r < .7: y -= 1


def tex_floor():
    """worn sandstone flagstones in courses, sand blown into the joints and drifting over in patches"""
    W = H = 512
    y, x = np.mgrid[0:H, 0:W]
    sid, lx, ly, L, Hh = courses(W, H, [16, 18, 20, 22, 24, 26], [20, 24, 28, 32, 36, 40, 44], 11)
    P = ramp(0x4a3424, 0x7c5a3e, 0x96704e, 0xae865e, 0xc29a6e, 0xd4ae80, 0xe2c294)
    k = hsh(sid, 1, 12)
    t = 2 + np.floor(k * 2.6).astype(int)
    ex = np.minimum(lx, L - 1 - lx) / np.maximum(1, L)
    ey = np.minimum(ly, Hh - 1 - ly) / np.maximum(1, Hh)
    n = fbm(x, y, 16, 13, 3, W, H)
    t += ((np.minimum(ex, ey) > 0.22) & (n > 0.46)).astype(int)  # worn, polished middles
    t -= (n < 0.3).astype(int)
    t += (ly == 1).astype(int) + (lx == 1).astype(int)
    t -= (ly == Hh - 2).astype(int) + (lx == L - 2).astype(int)
    st = fbm(x, y, 48, 14, 3, W, H)
    t -= (st > 0.66).astype(int)  # old oil and water stains
    g = hsh(x, y, 15)
    t -= (g < 0.025).astype(int)
    t += (g > 0.985).astype(int)
    # the way worn in from the gate to the middle (x = 0, z = row / 32 m for rows 0-306): flags polished paler
    sx = ((x + 256) % 512) - 256
    zero = np.zeros_like(y)
    cen = (fbm(zero, y, 64, 26, 2) - 0.5) * 20
    half = 17 + 7 * fbm(zero, y, 48, 27, 2)
    wk = np.clip(1.2 - np.abs(sx - cen) / half, 0, 1) * np.clip(y / 24, 0, 1) * np.clip((310 - y) / 30, 0, 1)
    worn = hsh(x, y, 28) < wk * 0.85
    t += (worn & (t < 5) & (st <= 0.66)).astype(int)
    t = np.clip(t, 1, 6)
    joint = (lx == 0) | (ly == 0)
    # chipped corners
    corner = ((lx <= 2) | (lx >= L - 3)) & ((ly <= 2) | (ly >= Hh - 3))
    chip = corner & (hsh(sid, (lx < 3) * 2 + (ly < 3), 16) < 0.35) & (hsh(x, y, 17) < 0.7)
    t[chip] = 1
    t[joint] = 0
    crack_walks(t, sid, 0.22, 18, 1, 46)
    # broken slabs: a few stones split in two
    img = P[t]
    # sand: in the joints everywhere, and drifting over in soft patches with ripples
    S = ramp(0xb08658, 0xc79a68, 0xd6aa76, 0xe2b986, 0xedc898)
    sj = joint & (hsh(x, y, 19) < 0.55) & (fbm(x, y, 32, 20, 2, W, H) > 0.45)
    img[sj] = S[1]
    m = fbm(x, y, 128, 21, 4, W, H)
    dith = hsh(x, y, 22) * 0.06
    sand = m + dith > 0.6
    rip = np.sin((x * 0.42 + y * 0.18) + fbm(x, y, 32, 23, 2, W, H) * 9)
    st_ = np.where(rip > 0.55, 3, np.where(rip < -0.6, 1, 2))
    st_ = st_ + (m > 0.68).astype(int)
    st_ = np.where(hsh(x, y, 24) < 0.03, st_ - 1, st_)
    img[sand] = S[np.clip(st_, 0, 4)][sand]
    # the thin edge of a drift: sand caught in the stone's pits
    rim = (m + dith > 0.55) & ~sand & (hsh(x, y, 25) < 0.45)
    img[rim] = S[2]
    # on the worn way: boot scuffs, sand tracked in, and the drag of a crate from the gate to where it fell
    rng = np.random.default_rng(29)
    for _ in range(90):
        r0 = int(rng.integers(10, 300))
        c0 = int(cen[r0, 0] + rng.normal(0, 9))
        a = rng.uniform(-0.6, 0.6) + (math.pi / 2 if rng.random() < 0.3 else 0)
        for k in range(int(rng.integers(3, 8))):
            rr, cc = int(round(r0 + math.cos(a) * k)), int(round(c0 + math.sin(a) * k + 0.08 * k * k))
            if 0 <= rr < H and not joint[rr, cc % W]:
                img[rr, cc % W] = P[2] if hsh(rr, cc, 30) < 0.75 else P[1]
    tr = (wk > 0.4) & (hsh(x, y, 31) < 0.06 * wk) & ~sand
    img[tr] = S[1]
    for c0 in (40, 51):
        for r in range(84, 230):
            c = c0 + int(round((fbm(0, r, 40, 32 + c0, 2) - 0.5) * 6))
            if hsh(r, c, 33) < 0.72 and not joint[r, c]:
                img[r, c] = P[np.clip(t[r, c] - 1, 1, 6)]
                if hsh(r, c, 34) < 0.3:
                    img[r, c + 1] = P[np.clip(t[r, c + 1] - 1, 1, 6)]
    return img


def tex_adobe():
    """lime-mud plaster over mud brick, 64 texels a metre: trowel sweeps, crazing, rain streaks, rising damp
    with a salt tide line; where it has fallen, a ragged break (a lifting, lit lip and a hairline crack ahead
    of it, a shadow under its upper edge), the brown render coat in a rim and the mud-brick courses behind,
    loose flakes gone round the edges. The top 96 rows are wind-rippled sand for the drifts.
    v = height (the bottom row is the floor)."""
    W, H = 512, 544
    y, x = np.mgrid[0:H, 0:W]
    h = (H - 1 - y) / 64.0  # metres up the wall
    PL = ramp(0x6e4e36, 0x9c7452, 0xb08664, 0xc29872, 0xd0a882, 0xdcb892, 0xe8c8a4, 0xf2d8b8)
    MB = ramp(0x3a281c, 0x58402e, 0x6e5038, 0x826044, 0x947050, 0xa8805c, 0xba926a)
    RC = ramp(0x5e4430, 0x7c5c40, 0x92704e, 0xa4805a)
    n = fbm(x, y, 48, 31, 5, W, None)
    tone = 4 + (n > 0.6).astype(int) + (n > 0.72).astype(int) - (n < 0.36).astype(int)
    # trowel sweeps: long soft arcs in the wash, and the odd hard ridge where the float lifted
    sw = np.sin(x * 0.055 + np.sin(y * 0.025) * 3 + fbm(x, y, 64, 32, 2, W, None) * 6)
    tone += (sw > 0.88).astype(int)
    tone -= ((sw < -0.97) & (hsh(x // 3, y // 2, 46) < 0.6)).astype(int)
    g = hsh(x, y, 47)
    tone += (g > 0.95).astype(int) - (g < 0.04).astype(int)
    # rain streaks running down from the top, darkest just under the frieze
    rs = vn(x, y, 4, 120, 33, W, None)
    tone -= ((rs > 0.7) & (hsh(x, y // 6, 34) > 0.25) & (h > 1.2)).astype(int)
    tone -= ((h > 3.6) & (fbm(x, y, 16, 48, 2, W, None) < 0.42)).astype(int)
    # rising damp: a darker foot under a wavy tide line, salt blooming white along it
    tide = 0.85 + (fbm(x, 0, 48, 35, 3, W) - 0.5) * 0.5
    damp = h < tide
    tone -= damp.astype(int)
    tone -= (h < tide * 0.45).astype(int) * (hsh(x, y, 49) < 0.5)
    salt = (np.abs(h - tide) < 0.06 + 0.03 * fbm(x, y, 8, 36, 2, W, None)) & (hsh(x, y, 36) < 0.45)
    tone = np.clip(tone, 1, 7)
    img = PL[tone]
    img[salt] = PL[7]
    # crazing: a fine net of hairline cracks in the wash, in patches
    cz = fbm(x, y, 96, 50, 3, W, None) > 0.58
    cell = np.minimum(np.abs(np.sin(x * 0.29 + vn(x, y, 12, 12, 51, W, None) * 3)), np.abs(np.sin(y * 0.33 + vn(x, y, 12, 12, 52, W, None) * 3)))
    craze = cz & (cell < 0.07) & (hsh(x, y, 53) < 0.8)
    img[craze] = PL[np.clip(tone[craze] - 2, 0, 7)]
    # where the plaster has fallen: a ragged edge (noise down to single texels)
    loss = fbm(x, y, 88, 37, 6, W, None) + np.clip(1.3 - h, 0, 1) * 0.1 + np.clip(h - 3.7, 0, 1) * 0.06
    loss = loss + (vn(x, y, 3, 3, 54, W, None) - 0.5) * 0.035
    bare = loss > 0.685
    brick = loss > 0.705
    # mud brick in courses of 6 (about 9 cm) with stretchers and the odd header, mud mortar between
    sid, lx, ly, L, Hh = courses(W, H, [6], [22, 23, 24, 25, 26, 12], 38)
    bt = 2 + np.floor(hsh(sid, 1, 39) * 3).astype(int)
    bt += (ly == 1).astype(int) - (ly == Hh - 1).astype(int)
    bt -= (fbm(x, y, 5, 40, 2, W, None) < 0.3).astype(int)
    bt -= (hsh(sid, 2, 55) < 0.12).astype(int)  # a soft brick, weathered back
    bt = np.clip(bt, 1, 6)
    round_ = ((lx == 1) | (lx == L - 1)) & ((ly == 1) | (ly == Hh - 1)) & (hsh(x, y, 56) < 0.7)
    mortar = (lx == 0) | (ly == 0) | round_
    bt[mortar] = 0
    bt[(ly == 0) & (hsh(x, sid, 57) < 0.3)] = 1
    bimg = MB[bt]
    straw = (hsh(x // 2, y, 41) < 0.035) & (bt > 1)
    bimg[straw] = hexc(0xc8a060)
    pit = (hsh(x, y, 58) < 0.03) & (bt > 1)
    bimg[pit] = MB[1]
    # the brown render coat left round the hole's rim, scored for the plaster's key
    rc = RC[np.clip(2 + (hsh(x, y, 59) > 0.7).astype(int) - (hsh(x, y, 60) < 0.2).astype(int) - (np.abs(np.sin((x - y) * 0.9)) < 0.12).astype(int), 0, 3)]
    img[bare] = rc[bare]
    img[brick] = bimg[brick]
    # the break: a shadow under its upper edge (the plaster's thickness), a lit broken edge along its
    # lower one, a darker left cheek; the coat's own little step down to the brick
    def above(m, k=1):
        o = np.roll(m, k, axis=0)
        o[:k] = False
        return o

    def below(m, k=1):
        o = np.roll(m, -k, axis=0)
        o[-k:] = False
        return o
    img[bare & ~above(bare)] = MB[0]
    img[bare & above(bare) & ~above(bare, 2)] = RC[0]
    img[~bare & above(bare) & (hsh(x, y, 42) < 0.85)] = PL[7]
    img[bare & ~np.roll(bare, 1, axis=1)] = RC[0]
    img[~bare & np.roll(bare, 1, axis=1) & (hsh(x, y, 61) < 0.6)] = PL[6]
    img[brick & ~above(brick)] = MB[0]
    # plaster lifting just ahead of the break: a curled, lit lip, a hairline crack round it
    lift = ~bare & (loss > 0.662) & (fbm(x, y, 10, 62, 2, W, None) > 0.5)
    img[lift] = PL[np.clip(tone[lift] + 2, 0, 7)]
    img[below(lift) & ~lift & ~bare] = PL[1]
    ring = lift & ~(above(lift) & below(lift) & np.roll(lift, 1, 1) & np.roll(lift, -1, 1))
    img[ring & ~below(bare) & (hsh(x, y, 63) < 0.5)] = PL[1]
    # loose flakes already gone round the edges: small islands of coat with a shadow at their top
    fl = ~bare & (loss > 0.615) & (vn(x, y, 3, 2, 64, W, None) > 0.8) & (hsh(x // 2, y // 2, 65) < 0.5)
    img[fl] = RC[1]
    img[fl & ~above(fl)] = MB[0]
    # long cracks through the plaster, a lit lip on their right
    t2 = np.zeros((H, W), bool)
    rng = np.random.default_rng(43)
    for _ in range(22):
        cx, cy = int(rng.integers(W)), int(rng.integers(96, H))
        for _ in range(int(rng.integers(40, 150))):
            t2[cy % H, cx % W] = True
            cy += 1
            r = rng.random()
            cx += 1 if r < .3 else (-1 if r < .6 else 0)
            if rng.random() < 0.04:
                cx += int(rng.integers(-3, 4))
    cr = t2 & ~bare
    img[cr] = PL[0]
    img[np.roll(cr, 1, axis=1) & ~cr & ~bare] = PL[2]
    # the top 96 rows: drift sand with ripples
    S = ramp(0xb08658, 0xc79a68, 0xd6aa76, 0xe2b986, 0xedc898)
    top = y < 96
    rip = np.sin(x * 0.25 + y * 0.06 + fbm(x, y, 64, 44, 2, W, None) * 8)
    sidx = np.where(rip > 0.5, 3, np.where(rip < -0.55, 1, 2)) + (hsh(x, y, 45) > 0.97).astype(int) - (hsh(x, y, 66) < 0.03).astype(int)
    img[top] = S[np.clip(sidx, 0, 4)][top]
    return img


def tex_stone():
    """dressed sandstone ashlar: courses, chipped arrises, pits, tafoni, cracks, mason's marks"""
    W = H = 256
    y, x = np.mgrid[0:H, 0:W]
    P = ramp(0x4a3220, 0x7a5638, 0x96704a, 0xae885c, 0xc49c6c, 0xd6b07e, 0xe6c494)
    sid, lx, ly, L, Hh = courses(W, H, [12, 13, 14], [18, 22, 26, 30, 34], 51)
    t = 2 + np.floor(hsh(sid, 1, 52) * 2.7).astype(int)
    n = fbm(x, y, 12, 53, 3, W, H)
    t += (n > 0.64).astype(int) - (n < 0.32).astype(int)
    t += (ly == 1).astype(int) + ((ly == 2) & (hsh(x, sid, 54) < 0.4)).astype(int)
    t -= (ly == Hh - 1).astype(int) + (lx == L - 1).astype(int)
    pit = (hsh(x // 2, y // 2, 55) < 0.05) & (hsh(sid, 2, 56) < 0.5)
    t -= pit.astype(int)
    taf = (fbm(x, y, 6, 57, 2, W, H) < 0.3) & (hsh(sid, 3, 58) < 0.25)
    t -= 2 * taf.astype(int)
    t = np.clip(t, 1, 6)
    corner = ((lx <= 1) | (lx >= L - 2)) & ((ly <= 1) | (ly >= Hh - 2))
    t[corner & (hsh(sid, (lx < 2) * 2 + (ly < 2), 59) < 0.4)] = 1
    t[(lx == 0) | (ly == 0)] = 0
    crack_walks(t, sid, 0.2, 60, 1, 30)
    img = P[t]
    # mason's marks: a small cut sign on a few blocks
    marks = [np.array(m) for m in (
        [[1, 0, 1], [0, 1, 0], [1, 0, 1]], [[0, 1, 0], [1, 1, 1], [0, 1, 0]], [[1, 1, 1], [1, 0, 0], [1, 1, 1]], [[1, 0, 0], [1, 1, 0], [1, 1, 1]])]
    for i in np.unique(sid):
        if hsh(i, 4, 61) > 0.12:
            continue
        ys, xs = np.nonzero((sid == i) & (lx == 4) & (ly == 4))
        if not len(ys):
            continue
        mk = marks[int(hsh(i, 5, 62) * 4)]
        for a in range(3):
            for b in range(3):
                if mk[a, b]:
                    img[(ys[0] + a) % H, (xs[0] + b) % W] = P[1]
    # dark desert varnish streaks under a few blocks
    vs = (vn(x, y, 2, 24, 63, W, H) > 0.8) & (hsh(sid, 6, 64) < 0.3)
    img[vs] = (img[vs].astype(int) * 0.8).astype(np.uint8)
    return img


# =============================================================================== carved, painted relief
# Real hieroglyph forms: Gardiner signs from Noto Sans Egyptian Hieroglyphs (SIL Open Font License), filled in
# and kept with their inner drawing lines as masks in tools/blender/glyphs.png (red: the sign, green: its
# inner lines). `--glyphs FONT` rebuilds that sheet from the font file.
GLYPH_PNG = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'glyphs.png')
GLYPHS = [
    ('ankh', 0x132F9), ('djed', 0x132BD), ('was', 0x13300), ('maat', 0x13184), ('reed', 0x131CB), ('sedge', 0x131D3),
    ('nefer', 0x13124), ('cobra', 0x13193), ('god', 0x1302D), ('owl', 0x13153), ('vulture', 0x1313F), ('chick', 0x13171),
    ('duck', 0x1316D), ('ibis', 0x1315D), ('falcon', 0x13143), ('jackal', 0x130E2), ('lion', 0x130ED), ('scarab', 0x131A3),
    ('bee', 0x131A4), ('viper', 0x13191), ('water', 0x13216), ('loaf', 0x133CF), ('mouth', 0x1308B), ('hand', 0x130A7),
    ('neb', 0x1339F), ('basket', 0x133A1), ('sun', 0x131F3), ('shen', 0x13376), ('eye', 0x13080), ('star', 0x131FC),
    ('sky', 0x131EF), ('house', 0x13250)]
GCELL, GCOLS = 128, 8
# the faded mineral palette, (shadow, mid, light): Egyptian blue gone grey-green, malachite, red and yellow
# ochre, carbon black, gypsum white
PIGS = [None, ramp(0x34566e, 0x4f7a92, 0x7aa0b0), ramp(0x3e6450, 0x5c886a, 0x88ac8a), ramp(0x7a3424, 0xa0503a, 0xc07658),
        ramp(0x98703a, 0xc29a52, 0xdcbc78), ramp(0x2a2420, 0x3c3430, 0x585048), ramp(0xb8b0a0, 0xd8d0bc, 0xece6d6)]
BLU, GRN, RED, YEL, BLK, WHT = 1, 2, 3, 4, 5, 6
GCOL = dict(ankh=BLU, djed=BLU, was=GRN, maat=BLU, reed=GRN, sedge=GRN, nefer=RED, cobra=GRN, god=YEL, owl=YEL, vulture=BLU,
            chick=YEL, duck=GRN, ibis=WHT, falcon=BLU, jackal=BLK, lion=YEL, scarab=BLU, bee=YEL, viper=YEL, water=BLU, loaf=BLU,
            mouth=RED, hand=RED, neb=GRN, basket=YEL, sun=RED, shen=RED, eye=BLU, star=YEL, sky=BLU, house=RED)
LIME = ramp(0x5c4834, 0x8a7254, 0xa48a68, 0xb89e7c, 0xc8b08c, 0xd6c09c, 0xe2d0b0, 0xeee0c6)


def _dil(m, k=3):
    from PIL import ImageFilter
    return np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(k))) > 0


def _glyph_masks(font, cp, size=300):
    """a sign's fill (the regions an odd number of lines in from outside, with their lines) and its inner lines"""
    from PIL import ImageDraw as D_
    im = Image.new('L', (size * 2, size * 2), 255)
    D_.Draw(im).text((size // 2, size // 3), chr(cp), font=font, fill=0)
    ink = np.asarray(im) < 128
    ys, xs = np.nonzero(ink)
    ink = ink[ys.min() - 4:ys.max() + 5, xs.min() - 4:xs.max() + 5]
    lab = np.zeros(ink.shape, np.int64)
    fim = Image.fromarray(np.where(ink, -1, 0).astype(np.int32), 'I')
    n, todo = 0, ~ink
    while todo.any():
        ys, xs = np.nonzero(todo)
        n += 1
        D_.floodfill(fim, (int(xs[0]), int(ys[0])), n)
        m = np.asarray(fim) == n
        lab[m] = n
        todo = todo & ~m
    # neighbours across a line: grow each region through the ink only
    adj = {i: set() for i in range(1, n + 1)}
    for i in range(1, n + 1):
        g = lab == i
        for _ in range(12):
            g = g | (_dil(g) & ink)
        for j in np.unique(lab[_dil(g) & (lab > 0)]):
            if j != i:
                adj[i].add(int(j))
                adj[int(j)].add(i)
    depth, q = {int(lab[0, 0]): 0}, [int(lab[0, 0])]
    while q:
        i = q.pop(0)
        for j in adj[i]:
            if j not in depth:
                depth[j] = depth[i] + 1
                q.append(j)
    odd = np.isin(lab, [i for i, d in depth.items() if d % 2])
    even = (lab > 0) & ~odd
    return odd | (ink & _dil(odd, 13)), ink & ~_dil(even, 15)


def build_glyph_sheet(font_path, out=GLYPH_PNG):
    font = ImageFont.truetype(font_path, 300)
    rows = (len(GLYPHS) + GCOLS - 1) // GCOLS
    sheet = np.zeros((rows * GCELL, GCOLS * GCELL, 3), np.uint8)
    for k, (nm, cp) in enumerate(GLYPHS):
        f, d = _glyph_masks(font, cp)
        s = (GCELL - 4) / max(f.shape)
        sz = (max(1, round(f.shape[1] * s)), max(1, round(f.shape[0] * s)))
        r, c = divmod(k, GCOLS)
        oy, ox = r * GCELL + (GCELL - sz[1]) // 2, c * GCELL + (GCELL - sz[0]) // 2
        for ch, m in ((0, f), (1, d)):
            sheet[oy:oy + sz[1], ox:ox + sz[0], ch] = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).resize(sz, Image.LANCZOS))
    Image.fromarray(sheet).save(out, optimize=True)
    print('glyph sheet:', out)


_GL = {}


def glyph(name, h=None, w=None, flip=False):
    """a sign's (fill, inner lines) masks, h texels tall, or w wide, or fitted inside h x w"""
    if not _GL:
        a = np.asarray(Image.open(GLYPH_PNG).convert('RGB'))
        for k, (nm, _) in enumerate(GLYPHS):
            r, c = divmod(k, GCOLS)
            cell = a[r * GCELL:(r + 1) * GCELL, c * GCELL:(c + 1) * GCELL]
            ys, xs = np.nonzero(cell[..., 0] > 60)
            _GL[nm] = cell[ys.min():ys.max() + 1, xs.min():xs.max() + 1, :2].copy()
    g = _GL[name]
    gh, gw = g.shape[:2]
    s = min(h / gh if h else 1e9, w / gw if w else 1e9)
    sz = (max(1, round(gw * s)), max(1, round(gh * s)))
    F = np.asarray(Image.fromarray(g[..., 0]).resize(sz, Image.LANCZOS)) > 100
    L = np.asarray(Image.fromarray(g[..., 1]).resize(sz, Image.LANCZOS)) > 84
    if flip:
        F, L = F[:, ::-1], L[:, ::-1]
    return F, L & F


def ring_mask(w, h, band, r=None):
    """a rounded loop (a cartouche's rope), band texels thick, drawn 4x and brought down"""
    from PIL import ImageDraw as D_
    S = 4
    im = Image.new('L', (w * S, h * S), 0)
    D_.Draw(im).rounded_rectangle((0, 0, w * S - 1, h * S - 1), radius=(r or min(w, h) // 2) * S, outline=255, width=band * S)
    return np.asarray(im.resize((w, h), Image.BOX)) > 110


class Relief:
    """a stone face to cut: sunk shapes (F) painted with a pigment (pg), and their painted inner lines (L, ln)"""

    def __init__(s, H, W, wrap=False):
        s.H, s.W, s.wrap = H, W, wrap
        s.F = np.zeros((H, W), bool)
        s.L = np.zeros((H, W), bool)
        s.pg = np.zeros((H, W), np.int64)
        s.ln = np.zeros((H, W), np.int64)

    def put(s, F, x, y, pig, L=None, lpig=BLK):
        ys, xs = np.nonzero(F)
        Y, X = ys + int(y), xs + int(x)
        if s.wrap:
            X = X % s.W
        ok = (Y >= 0) & (Y < s.H) & (X >= 0) & (X < s.W)
        s.F[Y[ok], X[ok]] = True
        s.pg[Y[ok], X[ok]] = pig
        if L is not None:
            ys, xs = np.nonzero(L)
            Y, X = ys + int(y), xs + int(x)
            if s.wrap:
                X = X % s.W
            ok = (Y >= 0) & (Y < s.H) & (X >= 0) & (X < s.W)
            s.L[Y[ok], X[ok]] = True
            s.ln[Y[ok], X[ok]] = lpig

    def rect(s, x, y, w, h, pig):
        s.put(np.ones((h, w), bool), x, y, pig)

    def sign(s, name, x, yb, h=None, w=None, flip=False, pig=None, cx=False):
        """a sign standing on the line yb, its left edge at x (or centred on x)"""
        F, L = glyph(name, h, w, flip)
        p = pig or GCOL[name]
        x0 = x - F.shape[1] // 2 if cx else x
        s.put(F, x0, yb - F.shape[0], p, L, YEL if p == BLK else BLK)
        return F.shape[1], F.shape[0]

    def cut(s, img, seed):
        """sunk relief lit from above: the cut's upper wall in shadow, its lower wall lit, the floor modelled
        and painted in faded, flaking pigment; then chips, cracks and grime over the whole face"""
        H, W = s.H, s.W
        y, x = np.mgrid[0:H, 0:W]
        Wt = W if s.wrap else None
        F = s.F

        def sh(m, dy, dx):  # out[y, x] = m[y - dy, x - dx], outside the face reads False
            o = np.roll(m, (dy, dx), (0, 1))
            if dy > 0:
                o[:dy] = False
            elif dy < 0:
                o[dy:] = False
            if not s.wrap:
                if dx > 0:
                    o[:, :dx] = False
                elif dx < 0:
                    o[:, dx:] = False
            return o
        up1, up2, up3 = sh(F, 1, 0), sh(F, 2, 0), sh(F, 3, 0)
        dn1, dn2 = sh(F, -1, 0), sh(F, -2, 0)
        lf1, rt1 = sh(F, 0, 1), sh(F, 0, -1)
        top1, top2, top3 = F & ~up1, F & up1 & ~up2, F & up2 & ~up3
        bot1, bot2 = F & ~dn1, F & dn1 & ~dn2
        left1, right1 = F & ~lf1, F & ~rt1
        inner = F & up1 & dn1 & lf1 & rt1
        inner2 = inner & sh(inner, 1, 0) & sh(inner, -1, 0) & sh(inner, 0, 1) & sh(inner, 0, -1)
        out = img.copy()
        # the sunk floor, rounded: lit on its upper slope, dark in the crease at its foot
        k = np.full((H, W), 0.84) + 0.05 * inner2 + 0.06 * top3 - 0.07 * bot2
        out[F] = img[F] * k[F][:, None]
        # the paint: kept in the hollows, flaking off in patches, faded toward the stone
        keep = (fbm(x, y, 7, seed + 1, 3, Wt) + hsh(x, y, seed + 2) * 0.16) > 0.42
        keep &= ~(top1 & (hsh(x, y, seed + 3) < 0.6))
        tone = np.ones((H, W), np.int64) + (top3 | (inner2 & (hsh(x // 2, y // 2, seed + 4) < 0.25))) - (bot2 | left1)
        tone = np.clip(tone, 0, 2)
        fade = 0.22 + 0.22 * fbm(x, y, 24, seed + 5, 2, Wt)
        for p in range(1, len(PIGS)):
            m = F & keep & (s.pg == p)
            if m.any():
                c = PIGS[p][tone[m]].astype(float)
                out[m] = c * (1 - fade[m][:, None]) + out[m] * fade[m][:, None]
        # inner lines in black (or ochre over black), a little worn; scratched in where the paint has gone
        lm = s.L & F & ~top1 & ~bot1
        lkeep = lm & (hsh(x, y, seed + 6) > 0.14) & (fbm(x, y, 9, seed + 7, 2, Wt) > 0.3)
        for p in range(1, len(PIGS)):
            m = lkeep & (s.ln == p)
            out[m] = PIGS[p][0].astype(float) * 0.85 + out[m] * 0.15
        out[lm & ~lkeep] *= 0.72
        # the cut outline all round, its upper and left walls in shadow, its lower and right walls lit
        edge = top1 | bot1 | left1 | right1
        out[edge] *= 0.64
        out[top1] = img[top1] * 0.44
        m = left1 & ~top1
        out[m] *= 0.84
        m = (top2 | (F & ~left1 & ~sh(F, 0, 2))) & ~edge
        out[m] *= 0.76
        m = F & ~edge & (~sh(F, -2, 0) | ~sh(F, 0, -2))
        out[m] = np.minimum(255, out[m] * 1.12 + 6)
        # the arris over a cut catches the light (chipped here and there)
        ar = ~F & dn1 & (hsh(x, y, seed + 8) < 0.75)
        out[ar] = np.minimum(255, out[ar] * 1.1 + 4)
        # chips knocked out of the face: fresh, paler stone with a shadowed upper rim
        rng = np.random.default_rng(seed + 9)
        ch = np.zeros((H, W), bool)
        n = int(H * W / 1500)
        for i in range(n):
            cy = int(rng.integers(0, H)) if rng.random() < 0.45 else int(rng.choice([rng.integers(0, 5), rng.integers(H - 5, H)]))
            cx_ = int(rng.integers(0, W))
            r = 1.2 + rng.random() ** 2 * 4.5
            R = int(r) + 2
            yy, xx = np.mgrid[-R:R + 1, -R:R + 1]
            blob = np.hypot(yy * (1.0 + rng.random() * 0.6), xx) < r * (0.75 + 0.5 * hsh(xx + cx_, yy + cy, seed + 10))
            Y, X = yy[blob] + cy, xx[blob] + cx_
            if s.wrap:
                X = X % W
            ok = (Y >= 0) & (Y < H) & (X >= 0) & (X < W)
            ch[Y[ok], X[ok]] = True
        fresh = LIME[np.clip(5 + (hsh(x, y, seed + 11) > 0.6).astype(int) - (hsh(x, y, seed + 12) < 0.15).astype(int), 0, 7)].astype(float)
        out[ch] = fresh[ch]
        crim = ch & ~sh(ch, 1, 0)
        out[crim] = img[crim] * 0.55
        crim = ch & ~sh(ch, 0, 1) & ~crim
        out[crim] *= 0.8
        # hairline cracks wandering down the face
        cr = np.zeros((H, W), bool)
        for i in range(max(2, W // 300)):
            xx, yy = int(rng.integers(0, W)), int(rng.integers(0, H // 3))
            for _ in range(int(rng.integers(H // 2, H))):
                if 0 <= yy < H:
                    cr[yy, xx % W] = True
                yy += 1
                xx += int(rng.choice([-1, 0, 0, 1]))
        out[cr] *= 0.58
        m = sh(cr, 0, 1) & ~cr
        out[m] = np.minimum(255, out[m] * 1.08)
        # grime: rain-washed streaks down the face, darker at its foot
        st = (vn(x, y, 3, 40, seed + 13, Wt) > 0.7) & (hsh(x, y // 3, seed + 14) > 0.25)
        out[st] *= 0.92
        out *= (1 - 0.1 * np.clip((y / H - 0.75) * 4, 0, 1))[..., None]
        return np.clip(out, 0, 255).astype(np.uint8)


def stone_face(H, W, seed, wrap=False):
    """weathered fine limestone at the relief's texel: soft mottling, grain, pores, faint claw-chisel tooling"""
    y, x = np.mgrid[0:H, 0:W]
    Wt = W if wrap else None
    n = fbm(x, y, 22, seed, 4, Wt)
    t = 5 + (n > 0.66).astype(int) - (n < 0.34).astype(int) - (n < 0.22).astype(int)
    g = hsh(x, y, seed + 1)
    t += (g > 0.94).astype(int) - (g < 0.05).astype(int)
    tool = np.sin((x + y * 0.55) * 1.25 + fbm(x, y, 9, seed + 2, 2, Wt) * 4)
    t -= ((tool > 0.92) & (hsh(x // 3, y // 3, seed + 3) < 0.45)).astype(int)
    t -= 2 * (hsh(x, y, seed + 4) < 0.01)
    return LIME[np.clip(t, 1, 7)].astype(float)


def relief_band(W, H, seed):
    """the frieze round the hall (tiles along u): a block border, a register of signs in quadrats with
    a king's cartouche now and then, banded rules under it"""
    R = Relief(H, W, wrap=True)
    cyc = [BLU, RED, GRN, YEL]
    R.rect(0, 1, W, 1, BLK)
    for bx in range(0, W, 8):
        R.rect(bx + 1, 4, 6, 9, cyc[(bx // 8) % 4])
    R.rect(0, 16, W, 2, RED)
    R.rect(0, 103, W, 2, RED)
    R.rect(0, 108, W, 3, YEL)
    R.rect(0, 113, W, 5, BLU)
    R.rect(0, 121, W, 1, BLK)
    YB, HT = 98, 66
    rng = np.random.default_rng(seed)
    TALL = ['ankh', 'djed', 'was', 'maat', 'reed', 'sedge', 'nefer', 'cobra']
    BIG = ['owl', 'vulture', 'chick', 'duck', 'ibis', 'falcon', 'god', 'scarab', 'bee']
    FLAT = ['water', 'mouth', 'hand', 'neb', 'basket', 'viper', 'sky', 'eye', 'loaf']
    SMALL = ['sun', 'shen', 'house', 'star']

    def quad(kind):
        """-> (width, [(name, dx, yb, h, w)])"""
        if kind == 'T':
            nm = rng.choice(TALL)
            F, _ = glyph(nm, HT, 40)
            return F.shape[1], [(nm, 0, YB, HT, 40)]
        if kind == 'B':
            nm = rng.choice(BIG)
            F, _ = glyph(nm, HT - 2, 60)
            return F.shape[1], [(nm, 0, YB, HT - 2, 60)]
        if kind == 'TT':
            a, b = rng.choice(TALL, 2)
            wa, wb = glyph(a, HT, 30)[0].shape[1], glyph(b, HT, 30)[0].shape[1]
            return wa + 4 + wb, [(a, 0, YB, HT, 30), (b, wa + 4, YB, HT, 30)]
        if kind in ('FF', 'SF'):
            top = rng.choice(SMALL if kind == 'SF' else FLAT)
            bot = rng.choice(FLAT)
            ft = glyph(top, 28 if kind == 'SF' else 26, 34 if kind == 'SF' else 56)[0]
            fb = glyph(bot, 26, 56)[0]
            w = max(ft.shape[1], fb.shape[1])
            return w, [(top, (w - ft.shape[1]) // 2, YB - 36, 28 if kind == 'SF' else 26, 34 if kind == 'SF' else 56), (bot, (w - fb.shape[1]) // 2, YB - max(0, (26 - fb.shape[0]) // 2), 26, 56)]
        if kind == 'W':
            nm = rng.choice(['jackal', 'lion'])
            fa = glyph(nm, 40, 84)[0]
            fs = glyph('sky', 16, 70)[0]
            w = max(fa.shape[1], fs.shape[1])
            return w, [('sky', (w - fs.shape[1]) // 2, YB - 46, 16, 70), (nm, (w - fa.shape[1]) // 2, YB, 40, 84)]
        if kind == 'title':  # nswt-bjtj, King of Upper and Lower Egypt: sedge and bee, a loaf under each
            ws = glyph('sedge', 34, 26)[0].shape[1]
            wb = glyph('bee', 30, 30)[0].shape[1]
            return ws + 4 + wb, [('sedge', 0, YB - 22, 34, 26), ('bee', ws + 4, YB - 22, 30, 30), ('loaf', (ws - 18) // 2, YB - 4, 12, 18), ('loaf', ws + 4 + (wb - 18) // 2, YB - 4, 12, 18)]
        raise ValueError(kind)
    x, k = 6, 0
    order = ['T', 'B', 'FF', 'title', 'CART', 'B', 'T', 'W', 'SF', 'TT', 'B', 'FF', 'T', 'title', 'CART', 'B', 'SF', 'W', 'T', 'B', 'FF', 'TT', 'B', 'SF', 'T', 'B', 'FF']
    while True:
        kind = order[k] if k < len(order) else rng.choice(['T', 'B', 'FF', 'SF', 'TT', 'B'])
        if kind == 'CART':  # the cartouche: Usermaatre (Ramesses), sun, was and Maat, in a rope loop tied at its end
            wc = 92
            if x + wc + 8 > W - 6:
                break
            R.put(ring_mask(wc, 68, 4, 30), x, YB - 66, RED)
            R.rect(x + wc + 2, YB - 56, 4, 46, RED)
            R.sign('sun', x + 22, YB - 22, 22, 22, cx=True)
            R.sign('was', x + 44, YB - 8, 50, 16, cx=True)
            R.sign('maat', x + 66, YB - 8, 48, 20, cx=True)
            x += wc + 14
            k += 1
            continue
        w, items = quad(kind)
        if x + w > W - 6:
            # close the loop with whatever narrow sign still fits
            for _ in range(16):
                w, items = quad(rng.choice(['T', 'T', 'FF', 'SF']))
                if x + w <= W - 6:
                    break
            else:
                break
            if W - 6 - x - w > 40:
                for (nm, dx, yb, h, ww) in items:
                    R.sign(nm, x + dx, yb, h, ww)
                x += w + 7
                continue
            items = [(nm, dx + (W - 6 - x - w) // 2, yb, h, ww) for (nm, dx, yb, h, ww) in items]
            for (nm, dx, yb, h, ww) in items:
                R.sign(nm, x + dx, yb, h, ww)
            break
        for (nm, dx, yb, h, ww) in items:
            R.sign(nm, x + dx, yb, h, ww)
        x += w + 7 + int(rng.integers(0, 4))
        k += 1
    return R.cut(stone_face(H, W, seed + 100, True), seed + 200)


def relief_panel(W, H, seed, pw=492, ph=175):
    """Ozymandias's counter front (pw x ph of the tile): a block border and banded dado round a register
    with his cartouche in the middle (sedge and bee over it, an ankh either side), columns of signs facing
    it, and a recumbent Anubis on his shrine at each end, its name written over it"""
    R = Relief(H, W)
    cyc = [BLU, RED, GRN, YEL]
    R.rect(0, 1, pw, 1, BLK)
    for bx in range(2, pw - 8, 8):
        R.rect(bx + 1, 4, 6, 10, cyc[(bx // 8) % 4])
    R.rect(2, 17, pw - 4, 2, RED)
    R.rect(2, 150, pw - 4, 2, RED)
    R.rect(2, 155, pw - 4, 3, YEL)
    R.rect(2, 161, pw - 4, 6, BLU)
    R.rect(2, 170, pw - 4, 1, BLK)
    mid = pw // 2
    # the cartouche: Usermaatre, upright, the tie bar under it
    cw, chh, cy0 = 56, 98, 38
    R.put(ring_mask(cw, chh, 4, 26), mid - cw // 2, cy0, RED)
    R.rect(mid - 20, cy0 + chh + 3, 40, 4, RED)
    R.sign('sun', mid, cy0 + 30, 22, 22, cx=True)
    R.sign('was', mid - 9, cy0 + chh - 9, 54, 16, cx=True)
    R.sign('maat', mid + 10, cy0 + chh - 9, 52, 18, cx=True)
    R.sign('sedge', mid - 13, 35, 15, 18, cx=True)
    R.sign('bee', mid + 13, 35, 14, 18, cx=True)
    for sd in (-1, 1):
        R.sign('ankh', mid + sd * 46, 140, 74, 28, cx=True)
    # the columns of signs, cut between incised dividers, each sign facing the king
    rng = np.random.default_rng(seed)
    COL = ['reed', 'water', 'loaf', 'owl', 'chick', 'mouth', 'hand', 'neb', 'djed', 'was', 'ankh', 'sun', 'basket', 'viper', 'duck', 'house', 'shen', 'nefer', 'vulture', 'eye']
    for sd in (-1, 1):
        R.rect(mid + sd * 64, 24, 1, 122, BLK)
    cols_x = [mid + sd * (78 + 28 * j) for sd in (-1, 1) for j in range(3)]
    for c in cols_x:
        sd = 1 if c > mid else -1
        flip = sd < 0
        R.rect(c + 14 * sd, 24, 1, 122, BLK)
        yb, top = 28, 146
        picks = []
        while True:
            nm = rng.choice(COL)
            F, _ = glyph(nm, 30, 22)
            if yb + F.shape[0] + 3 > top:
                break
            picks.append((nm, F.shape[0]))
            yb += F.shape[0] + 4
        slack = (top - yb) // max(1, len(picks))
        yy = 28 + slack // 2
        for nm, hh in picks:
            yy += hh
            R.sign(nm, c, yy, 30, 22, flip=flip, cx=True)
            yy += 4 + slack
    # Anubis on his shrine at each end, facing in, his name (reed, water, chick) over him
    for sd in (-1, 1):
        cx_ = mid + sd * (mid - 50)
        flip = sd < 0
        R.put(ring_mask(80, 30, 2, 3), cx_ - 40, 112, YEL)
        R.rect(cx_ - 42, 110, 84, 3, YEL)
        for j in range(3):
            R.rect(cx_ - 26 + j * 26, 116, 2, 22, YEL)
        R.sign('jackal', cx_, 108, 44, 80, flip=flip, cx=True)
        xs = [-22, 0, 22] if not flip else [22, 0, -22]
        for nm, dx, hh in zip(('reed', 'water', 'chick'), xs, (30, 10, 28)):
            R.sign(nm, cx_ + dx, 60, hh, 24 if nm != 'water' else 30, flip=flip, cx=True)
    return R.cut(stone_face(H, W, seed + 100), seed + 200)


def tex_frieze():
    """the carved and painted limestone: the frieze band round the hall (rows 0-127, 128 texels a metre,
    tiling along u) and the counter's relief panel under it (rows 128-319, cut at 192 texels a metre)"""
    out = np.zeros((320, 1024, 3), np.uint8)
    out[:128] = relief_band(1024, 128, 71)
    out[128:] = relief_panel(1024, 192, 81)
    return out


def tex_wood():
    """the wood strips (each repeats along u = the grain): planks, hewn beam, walnut, teal paint,
    oxblood paint, end grain, acacia root bark"""
    W, H = 512, 576
    img = np.zeros((H, W, 3), np.uint8)
    # --- weathered planks (rows 0-127): boards across v, each 8-11 texels (0.2-0.27 m)
    P = ramp(0x2e2018, 0x4e3a2c, 0x6a5240, 0x82684f, 0x9a7f62, 0xb09678, 0xc6ae90)
    SV = ramp(0x6e6a62, 0x8c877c, 0xaaa496, 0xc4bcac)
    rng = np.random.default_rng(81)
    edges = [0]
    while edges[-1] < 128:
        edges.append(edges[-1] + int(rng.integers(8, 12)))
    edges[-1] = 128
    yy, xx = np.mgrid[0:128, 0:W]
    pid = np.searchsorted(edges, yy, side='right') - 1
    e0 = np.array(edges)[pid]
    e1 = np.array(edges)[pid + 1]
    ly = yy - e0
    pw = e1 - e0
    k = hsh(pid, 1, 82)
    t = 2 + np.floor(k * 2.5).astype(int)
    grain = vn(xx, yy * 6, 40, 1, 83, W) * 0.6 + vn(xx, yy * 3, 12, 1, 84, W) * 0.4
    t += (grain > 0.66).astype(int) - (grain < 0.3).astype(int)
    t += (ly == 1).astype(int) - (ly == pw - 1).astype(int)
    # butt joints and nails
    seg = 64 + (hsh(pid, 2, 85) * 4).astype(int) * 32
    off = (hsh(pid, 3, 86) * W).astype(int)
    sx = (xx + off) % W
    lxx = sx % seg
    joint = lxx == 0
    nail = ((lxx == 3) | (lxx == seg - 4)) & ((ly == 2) | (ly == pw - 3))
    rust = ((lxx >= 4) & (lxx <= 9)) & ((ly == 2) | (ly == pw - 3)) & (hsh(pid, lxx // 64, 87) < 0.6) & (hsh(xx, yy, 88) < 0.65)
    # checks: dark streaks along the grain
    chk = (vn(xx, yy * 9, 30, 1, 89, W) > 0.78) & (hsh(xx // 6, yy, 90) < 0.75) & (ly > 1) & (ly < pw - 1)
    t -= 2 * chk.astype(int)
    knot = (np.hypot((lxx - (hsh(pid, 4, 91) * seg).astype(int)) * 0.6, ly - pw * 0.5) < 1.6) & (hsh(pid, 5, 92) < 0.5)
    t = np.clip(t, 1, 6)
    t[knot] = 1
    t[(ly == 0) | joint] = 0
    pl = P[t]
    bleach = (fbm(xx, yy, 24, 93, 3, W) > 0.62) & (hsh(pid, 8, 97) < 0.6)
    sv = SV[np.clip(t - 2, 0, 3)]
    pl[bleach & (t > 0)] = sv[bleach & (t > 0)]
    pl[nail] = hexc(0x2a2624)
    pl[rust & ~nail & (ly > 0)] = hexc(0x8a4a2a)
    # old paint traces on a few boards
    paint_c = np.array([hexc(0x8a3a2a), hexc(0x3a6a64), hexc(0xb89a4a)])
    pb = (hsh(pid, 6, 94) < 0.18) & (fbm(xx, yy, 10, 95, 3, W) > 0.55) & (ly > 0) & ~joint
    pl[pb] = paint_c[(hsh(pid, 7, 96) * 3).astype(int)][pb]
    img[0:128] = pl
    # --- hewn beam (rows 128-191): dark weathered timber with adze marks and long checks
    B = ramp(0x241812, 0x3a2a1e, 0x4e3a2a, 0x624a36, 0x765c44, 0x8a6e54)
    yy, xx = np.mgrid[0:64, 0:W]
    g = vn(xx, yy * 5, 48, 1, 101, W)
    t = 3 + (g > 0.62).astype(int) - (g < 0.34).astype(int)
    adze = ((xx + yy * 2) % 9 < 1) & (hsh(xx // 9, yy // 5, 102) < 0.5)
    t -= adze.astype(int)
    t += (((xx + yy * 2) % 9 == 1) & (hsh(xx // 9, yy // 5, 102) < 0.5)).astype(int)
    ck = (vn(xx, yy * 12, 60, 1, 103, W) > 0.8) & (hsh(xx // 10, yy, 104) < 0.85)
    t -= 2 * ck.astype(int)
    t += (fbm(xx, yy, 32, 105, 3, W) > 0.64).astype(int)
    img[128:192] = B[np.clip(t, 0, 5)]
    # --- walnut / oiled oak for furniture (rows 192-255): fine figured grain, a polished sheen
    D = ramp(0x1e120c, 0x301e14, 0x44291c, 0x583624, 0x6c4430, 0x80543c, 0x9a6a4c)
    g = vn(xx + np.sin(yy * 0.3) * 6, yy * 7, 36, 1, 111, W) * 0.7 + vn(xx, yy * 3, 10, 1, 112, W) * 0.3
    t = 3 + (g > 0.6).astype(int) + (g > 0.72).astype(int) - (g < 0.34).astype(int)
    t += (fbm(xx, yy, 64, 113, 2, W) > 0.62).astype(int)
    t -= (hsh(xx, yy, 114) < 0.03).astype(int)
    img[192:256] = D[np.clip(t, 0, 6)]
    # --- painted boards (teal rows 256-319, oxblood 320-383): brushed paint chipped to the wood
    for r0, PC, sd in ((256, ramp(0x173a3a, 0x24524f, 0x2f6a66, 0x3f8580, 0x5aa39a), 121), (320, ramp(0x3a120e, 0x5a1c16, 0x7a281e, 0x963628, 0xb04a36), 131)):
        brush = vn(xx, yy * 8, 24, 1, sd, W)
        t = 2 + (brush > 0.6).astype(int) - (brush < 0.3).astype(int)
        t += (fbm(xx, yy, 40, sd + 1, 2, W) > 0.62).astype(int)
        pimg = PC[np.clip(t, 0, 4)]
        bl = ((yy % 16) == 0)
        pimg[bl] = PC[0]
        chip = fbm(xx, yy, 14, sd + 2, 4, W) > 0.6
        wood = P[np.clip(2 + (vn(xx, yy * 6, 30, 1, sd + 3, W) > 0.5).astype(int), 0, 6)]
        pimg[chip] = wood[chip]
        edge = chip & ~np.roll(chip, 1, axis=0)
        pimg[edge] = PC[0]
        img[r0:r0 + 64] = pimg
    # --- end grain (rows 384-447): 16-texel cells of rings with radial checks and a dark rind
    E = ramp(0x2e2018, 0x5a4230, 0x7a5c44, 0x96765a, 0xae8e70)
    cxl, cyl = xx % 16 - 7.5, yy % 16 - 7.5
    rr = np.hypot(cxl, cyl) + (hsh(xx // 16, yy // 16, 141) - 0.5) * 1.5
    t = np.where((rr.astype(int) % 2) == 0, 3, 2) + (rr < 2).astype(int)
    ang = np.arctan2(cyl, cxl)
    t -= ((np.abs(np.sin(ang * 2 + hsh(xx // 16, yy // 16, 142) * 6)) < 0.12) & (rr > 2)).astype(int)
    t[rr > 7.2] = 0
    t[(rr > 6.4) & (rr <= 7.2)] = 1
    img[384:448] = E[np.clip(t, 0, 4)]
    # --- acacia root bark (rows 448-511): fissured grey-brown, fissures along the grain
    R = ramp(0x2a201a, 0x4a3c30, 0x645446, 0x7c6a58, 0x948270, 0xaa9a88)
    f = vn(xx, yy * 4, 20, 1, 151, W)
    t = 3 + (f > 0.64).astype(int) - (f < 0.3).astype(int)
    fis = vn(xx * 0.5, yy * 2, 12, 1, 152, W)
    t[fis > 0.74] = 1
    t[(fis > 0.68) & (fis <= 0.74)] = 2
    t += (hsh(xx, yy, 153) > 0.97).astype(int)
    img[448:512] = R[np.clip(t, 0, 5)]
    # --- one weathered board (rows 512-575) for boards built one by one: grain, checks, knots, nails
    g = vn(xx, yy * 6, 40, 1, 161, W) * 0.6 + vn(xx, yy * 3, 12, 1, 162, W) * 0.4
    t = 3 + (g > 0.64).astype(int) - (g < 0.32).astype(int)
    t -= 2 * ((vn(xx, yy * 9, 30, 1, 163, W) > 0.8) & (hsh(xx // 6, yy, 164) < 0.75)).astype(int)
    t += (fbm(xx, yy, 32, 165, 3, W) > 0.62).astype(int)
    kn = (np.hypot(((xx % 96) - 40) * 0.6, (yy % 32) - 14) < 1.8) & (hsh(xx // 96, yy // 32, 166) < 0.4)
    t = np.clip(t, 1, 6)
    t[kn] = 1
    bd = P[t]
    sil = (fbm(xx, yy, 24, 167, 3, W) > 0.6)
    bd[sil] = SV[np.clip(t - 2, 0, 3)][sil]
    nl = ((xx % 128) == 6) & (((yy % 32) == 6) | ((yy % 32) == 25))
    bd[nl] = hexc(0x2a2624)
    rs = ((xx % 128) >= 7) & ((xx % 128) <= 11) & (((yy % 32) == 6) | ((yy % 32) == 25)) & (hsh(xx, yy, 168) < 0.6)
    bd[rs] = hexc(0x8a4a2a)
    img[512:576] = bd
    return img


def stripes(xx, period, width):
    return (xx % period) < width


def tex_cloth():
    """the cloth strips (repeat along u): bleached canvas, five awnings, velvet, rope, burlap, a kilim runner"""
    W, H = 512, 1024
    img = np.zeros((H, W, 3), np.uint8)
    # --- canvas (rows 0-255): weave, slubs, seams, sewn patches, tide-marked stains
    C = ramp(0x6e5a40, 0x9a8462, 0xb7a07c, 0xcbb68f, 0xdccaa4, 0xe9dbb9, 0xf3e8cc)
    yy, xx = np.mgrid[0:256, 0:W]
    t = 4 + ((xx + yy) % 2).astype(int) * 0 + (hsh(0, yy, 161) < 0.08).astype(int)
    t -= ((xx + yy) % 2 == 0) & (hsh(xx, yy, 162) < 0.3)
    st = fbm(xx, yy, 40, 163, 4, W, 256)
    t -= (st > 0.64).astype(int) + (st > 0.72).astype(int)
    tide = (np.abs(st - 0.64) < 0.008)
    t += (fbm(xx, yy, 64, 164, 2, W, 256) < 0.35).astype(int)
    seam = (yy % 64 >= 30) & (yy % 64 <= 33)
    t[seam] -= 1
    stitch = ((yy % 64 == 29) | (yy % 64 == 34)) & (xx % 3 == 0)
    t = np.clip(t, 1, 6)
    cv = C[t]
    cv[stitch] = C[1]
    cv[tide] = C[2]
    rng = np.random.default_rng(165)
    for _ in range(9):
        px, py, pw_, ph = rng.integers(0, W), rng.integers(0, 256), rng.integers(18, 44), rng.integers(14, 30)
        tone = int(rng.choice([3, 5, 2]))
        for a in range(ph):
            for b in range(pw_):
                X, Y = (px + b) % W, (py + a) % 256
                cv[Y, X] = C[tone + ((X + Y) % 2 if tone < 6 else 0)]
                if (a in (0, ph - 1) or b in (0, pw_ - 1)) and (X + Y) % 2 == 0:
                    cv[Y, X] = C[1]
    img[0:256] = cv
    # --- the awnings (96 rows each): stripes across u, a braided hem band at the front (rows 80-95)
    yy, xx = np.mgrid[0:96, 0:W]
    AW = [(0x8a2a20, 0xe8d6b0, 0xd9a53a, 'stripe'), (0x2f6a66, 0xe8d6b0, 0xc8a050, 'stripe'), (0x2a3e6e, 0xd9a53a, 0xe8c060, 'stripe'),
          (0x3a2a6a, 0xd6a64c, 0xe8c060, 'stars'), (0xc8862a, 0x5a3a20, 0x3a2416, 'stripe')]
    for i, (c0, c1, hem, kind) in enumerate(AW):
        r0 = 256 + i * 96
        base = np.array([hexc(c0)], float)[0]
        alt = np.array([hexc(c1)], float)[0]
        a = np.zeros((96, W, 3))
        if kind == 'stripe':
            s = stripes(xx, 32, 14)
            a[:] = base
            a[s] = alt
            a[(xx % 32 == 14) | (xx % 32 == 31)] = base * 0.75
        else:
            a[:] = base
            star = ((np.abs((xx % 24) - 12) + np.abs((yy % 24) - 12) * 2 <= 2) | (np.abs((xx % 24) - 12) * 2 + np.abs((yy % 24) - 12) <= 2))
            star &= ((xx // 24 + yy // 24) % 2 == 0)
            moon = (np.hypot((xx + 12) % 24 - 12, (yy + 12) % 24 - 12) < 3.2) & ~(np.hypot((xx + 12) % 24 - 11, (yy + 12) % 24 - 13.2) < 2.8) & ((xx // 24 + yy // 24) % 2 == 1)
            a[star | moon] = alt
            a[(xx % 96 < 3)] = alt * 0.9
        weave = ((xx + yy) % 2 == 0)
        a[weave] *= 0.94
        fade = fbm(xx, yy, 48, 170 + i, 3, W) * 0.3 + (1 - yy / 96) * 0.15
        a = a * (0.86 + fade[..., None] * 0.5)
        stain = fbm(xx, yy, 24, 180 + i, 3, W) > 0.68
        a[stain] *= 0.82
        hemc = np.array(hexc(hem), float)
        hb = (yy >= 82) & (yy <= 89)
        braid = ((xx + yy) % 4 < 2)
        a[hb] = hemc
        a[hb & braid] = hemc * 0.72
        a[(yy == 81) | (yy == 90)] = base * 0.45
        a[yy > 90] = base * 0.8
        a = np.round(a / 12) * 12  # keep the palette small
        img[r0:r0 + 96] = np.clip(a, 0, 255).astype(np.uint8)
    # --- velvet (rows 736-831): deep plum folds with a gold damask lattice, gold hem at the foot
    yy, xx = np.mgrid[0:96, 0:W]
    V = ramp(0x1e0818, 0x2e0e26, 0x42163a, 0x5a1e4c, 0x70285e, 0x86346e)
    f = np.sin(xx * 0.39 + np.sin(xx * 0.07) * 2) * 0.5 + 0.5
    t = 1 + np.floor(f * 3.6).astype(int)
    dam = ((np.abs((xx % 16) - 8) + np.abs((yy % 24) - 12) * 0.66) // 1 == 6) & (hsh(xx, yy, 191) < 0.85)
    vimg = V[np.clip(t, 0, 5)]
    vimg[dam] = np.clip(V[np.clip(t, 0, 5)][dam].astype(int) + np.array([60, 40, 0]), 0, 255).astype(np.uint8)
    vimg[(yy >= 88) & (yy <= 93)] = hexc(0xd6a64c)
    vimg[((yy >= 88) & (yy <= 93)) & ((xx + yy) % 3 == 0)] = hexc(0x9a7030)
    vimg[yy > 93] = V[0]
    img[736:832] = vimg
    # --- rope (rows 832-863): three twisted strands
    yy, xx = np.mgrid[0:32, 0:W]
    RP = ramp(0x4a3820, 0x6e5634, 0x8e744c, 0xaa9066, 0xc4ac80)
    ph = (xx * 1.0 + yy * 1.4) % 12
    t = np.where(ph < 1, 0, np.where(ph < 4, 3, np.where(ph < 8, 2, 1)))
    t += (hsh(xx, yy, 201) > 0.9).astype(int)
    img[832:864] = RP[np.clip(t, 0, 4)]
    # --- burlap (rows 864-927): coarse open weave, a faded stencil stripe
    yy, xx = np.mgrid[0:64, 0:W]
    BU = ramp(0x4e3a24, 0x6a5236, 0x8a6c48, 0xa6875c, 0xbfa070)
    t = 2 + ((xx % 3 == 0) ^ (yy % 3 == 0)).astype(int) - ((xx % 3 == 0) & (yy % 3 == 0)).astype(int)
    t += (fbm(xx, yy, 24, 211, 3, W) > 0.6).astype(int) - (hsh(xx, yy, 212) < 0.06).astype(int)
    bimg = BU[np.clip(t, 0, 4)]
    sb = (yy >= 26) & (yy <= 31) & (fbm(xx, yy, 8, 213, 2, W) > 0.42)
    bimg[sb] = hexc(0x6a3a24)
    img[864:928] = bimg
    # --- kilim runner (rows 928-1023): stepped diamonds in madder red, indigo, saffron, a border
    yy, xx = np.mgrid[0:96, 0:W]
    K = [hexc(0x8a2a20), hexc(0x2a3a6a), hexc(0xd9a53a), hexc(0xe8dcc0), hexc(0x2a1a14), hexc(0x4a7a5a)]
    kimg = np.zeros((96, W, 3), np.uint8)
    kimg[:] = K[0]
    cy_ = np.abs(yy - 47.5)
    dx = np.abs((xx % 48) - 23.5)
    d = (dx + cy_ * 1.0)
    stepd = (np.floor(dx / 2) * 2 + np.floor(cy_ / 2) * 2)
    kimg[stepd < 30] = K[1]
    kimg[stepd < 22] = K[3]
    kimg[stepd < 16] = K[2]
    kimg[stepd < 8] = K[4]
    kimg[stepd < 4] = K[0]
    kimg[(cy_ > 34) & (cy_ <= 40)] = K[3]
    kimg[(cy_ > 34) & (cy_ <= 40) & (((xx // 4) + (yy // 2)) % 3 == 0)] = K[1]
    kimg[cy_ > 40] = K[4]
    kimg[(cy_ > 42) & ((xx % 6) < 3)] = K[2]
    kimg[((xx + yy) % 2 == 0) & (hsh(xx, yy, 221) < 0.25)] = (kimg[((xx + yy) % 2 == 0) & (hsh(xx, yy, 221) < 0.25)] * 0.85).astype(np.uint8)
    wear = fbm(xx, yy, 32, 222, 3, W) > 0.66
    kimg[wear] = (kimg[wear].astype(int) * 0.8 + 30).astype(np.uint8)
    img[928:1024] = kimg
    return img


# ------------------------------------------------------------------------------- the props atlas
# 1024 x 1024: a grid of 80 x 80 cells (a 64-texel tileable swatch inside an 8-texel wrapped border)
# in rows 0-479, then unique tiles: rugs, the carved signboards, drawer fronts. 96 texels a metre.
PROPS_D = 96
CELL, CIN, CB = 80, 64, 8
SW = {}  # name -> (cell col, cell row)
UNIQ = {}  # name -> (x0, y0, w, h) in texels (PNG rows from the top)


def _tile(sz=CIN):
    y, x = np.mgrid[0:sz, 0:sz]
    return x, y


def sw_metal(base, dark, lite, seed, rust=0.0, patina=None):
    x, y = _tile()
    P = ramp(*base) if isinstance(base, tuple) else base
    n = fbm(x, y, 16, seed, 3, CIN, CIN)
    t = 2 + (n > 0.6).astype(int) - (n < 0.36).astype(int)
    sc = ((x - y * 2) % 23 == 0) & (vn(x, y, 16, 16, seed + 1, CIN, CIN) > 0.6)
    t[sc] = len(P) - 1
    img = P[np.clip(t, 0, len(P) - 1)]
    if rust:
        r = fbm(x, y, 12, seed + 2, 3, CIN, CIN) > 1 - rust
        rr = ramp(0x5a2a16, 0x8a4a24, 0xa8642e)
        img[r] = rr[(hsh(x, y, seed + 3) * 2.99).astype(int)][r]
    if patina is not None:
        p = fbm(x, y, 10, seed + 4, 3, CIN, CIN) > 0.64
        img[p] = patina[(hsh(x, y, seed + 5) * 1.99).astype(int)][p]
    img[hsh(x, y, seed + 6) < 0.02] = P[0]
    return img


def sw_glass(c, seed):
    x, y = _tile()
    base = np.array(hexc(c), float)
    v = 0.82 + (vn(x, y, 32, 8, seed, CIN, CIN) - 0.5) * 0.2
    img = base[None, None, :] * v[..., None]
    hl = ((x % 32) >= 6) & ((x % 32) <= 8)  # a bright streak down each side (u runs round the bottle)
    img[hl] = np.minimum(255, base * 1.45 + 50)
    img[((x % 32) == 9)] = np.minimum(255, base * 1.15 + 20)
    img[(x % 32) >= 22] *= 0.78
    bub = hsh(x, y, seed + 1) < 0.012
    img[bub] = np.minimum(255, base * 1.3 + 40)
    return np.clip(np.round(img / 8) * 8, 0, 255).astype(np.uint8)


def sw_clay(P, seed, bands=None):
    x, y = _tile()
    t = 2 + (vn(x, y * 6, 32, 1, seed, CIN, CIN) > 0.6).astype(int) - (vn(x, y * 6, 32, 1, seed + 1, CIN, CIN) < 0.3).astype(int)
    t += ((y % 8) == 0).astype(int) - ((y % 8) == 1).astype(int)  # wheel rings
    t -= (fbm(x, y, 16, seed + 2, 3, CIN, CIN) > 0.68).astype(int)
    t = np.clip(t, 0, len(P) - 1)
    img = P[t]
    if bands is not None:
        for (y0, y1, col) in bands:
            m = (y >= y0) & (y <= y1)
            img[m] = col
        img[((y == 40) | (y == 47)) & (fbm(x, y, 8, seed + 3, 2, CIN, CIN) > 0.35)] = P[0]
    chip = (fbm(x, y, 6, seed + 4, 2, CIN, CIN) > 0.74)
    img[chip] = P[min(2, len(P) - 1)]
    return img


def sw_simple(P, seed, cell=12, speck=0.03):
    x, y = _tile()
    n = fbm(x, y, cell, seed, 3, CIN, CIN)
    t = 2 + (n > 0.6).astype(int) - (n < 0.35).astype(int) + (n > 0.72).astype(int)
    t -= (hsh(x, y, seed + 1) < speck).astype(int)
    return P[np.clip(t, 0, len(P) - 1)]


def build_props():
    A = np.zeros((1024, 1024, 3), np.uint8)
    A[:] = hexc(0x6a5040)
    EM = np.zeros((1024, 1024, 3), np.uint8)
    MR = np.zeros((1024, 1024, 3), np.uint8)
    MR[..., 0] = 255
    MR[..., 1] = 235
    x, y = _tile()
    S = {}
    IRON = ramp(0x1e1e22, 0x2e2e34, 0x3e3e46, 0x52525c, 0x6a6a74, 0x8a8a94)
    S['iron'] = (sw_metal(IRON, 0, 0, 301, rust=0.32), 0.62, 0.55, None)
    S['blackiron'] = (sw_metal(ramp(0x141416, 0x1e1e22, 0x2a2a30, 0x3a3a42, 0x4c4c56, 0x62626c), 0, 0, 302, rust=0.1), 0.55, 0.6, None)
    # corrugated tin: galvanised grey eaten by rust, streaks down the flutes
    tin = sw_metal(ramp(0x3e4044, 0x5a5c60, 0x74767a, 0x8a8c90, 0xa0a2a6, 0xb6b8bc), 0, 0, 303, rust=0.55)
    st = vn(x, y, 3, 32, 304, CIN, CIN) > 0.7
    tin[st] = hexc(0x6a3a1e)
    S['tin'] = (tin, 0.7, 0.35, None)
    BR = ramp(0x4a3010, 0x7a5420, 0x9c7030, 0xbc9040, 0xd6ae56, 0xf0d488)
    S['brass'] = (sw_metal(BR, 0, 0, 305, patina=ramp(0x4a6a50, 0x5e8466)), 0.42, 0.75, None)
    CU = ramp(0x4a2214, 0x7a3a22, 0x9a5030, 0xb86a40, 0xd08858, 0xe8a878)
    S['copper'] = (sw_metal(CU, 0, 0, 306, patina=ramp(0x3e7a6a, 0x5aa08a)), 0.45, 0.7, None)
    GO = ramp(0x6a4a10, 0x9a7018, 0xc49424, 0xe0b838, 0xf4d460, 0xfff0a0)
    S['gold'] = (sw_metal(GO, 0, 0, 307), 0.32, 0.85, None)
    S['pewter'] = (sw_metal(ramp(0x3a3e44, 0x585e66, 0x767c84, 0x9298a0, 0xaeb4bc, 0xcad0d6), 0, 0, 308), 0.4, 0.7, None)
    for nm, c, sd in (('glass_green', 0x3a7a4a, 311), ('glass_amber', 0xb8701e, 312), ('glass_blue', 0x2a5aa8, 313), ('glass_red', 0xa02a2a, 314),
                      ('glass_violet', 0x6a3aa0, 315), ('glass_clear', 0x9ac8c0, 316), ('glass_dark', 0x1e3a2a, 317)):
        S[nm] = (sw_glass(c, sd), 0.12, 0.0, None)
    TC = ramp(0x5a2a16, 0x8a4426, 0xa85a32, 0xc0703e, 0xd48a52, 0xe4a46a)
    S['terracotta'] = (sw_clay(TC, 321, [(40, 47, hexc(0x3a2018))]), 0.9, 0.0, None)
    FA = ramp(0x0e4a4a, 0x1a6a66, 0x2a8a82, 0x3aa89a, 0x5ac4b2, 0x8adcc8)
    fa = sw_clay(FA, 322)
    fa[((y % 16) == 4) | ((x % 16 == 8) & (y % 16 > 4) & (y % 16 < 12))] = hexc(0x14202a)
    S['faience'] = (fa, 0.35, 0.0, None)
    BI = ramp(0x8a7a62, 0xb4a488, 0xcab89a, 0xdacaac, 0xe8dac0, 0xf4ead6)
    S['bisque'] = (sw_clay(BI, 323, [(20, 23, hexc(0xb05a2a)), (40, 47, hexc(0x2a2018))]), 0.85, 0.0, None)
    BO = ramp(0x7a6a50, 0xa89676, 0xc4b290, 0xd8c8a6, 0xe8dabc, 0xf6ecd6)
    S['bone'] = (sw_simple(BO, 331, 8, 0.05), 0.7, 0.0, None)
    S['wax'] = (sw_simple(ramp(0x9a8a6a, 0xc8b898, 0xdccca8, 0xe8dab8, 0xf2e6c8, 0xfaf2de), 332, 16, 0.01), 0.6, 0.0, None)
    fl = np.zeros((CIN, CIN, 3), np.uint8)
    fl[:] = hexc(0xffc860)
    fl[vn(x, y, 8, 8, 333, CIN, CIN) > 0.6] = hexc(0xffe8a0)
    fl[vn(x, y, 8, 8, 334, CIN, CIN) < 0.3] = hexc(0xff9838)
    S['flame'] = (fl, 1.0, 0.0, fl.astype(float) / 255)
    co = np.zeros((CIN, CIN, 3), np.uint8)
    co[:] = hexc(0x1e1614)
    cv = fbm(x, y, 8, 335, 3, CIN, CIN)
    cr = np.abs(cv - 0.5) < 0.05
    co[cr] = hexc(0xff7a28)
    co[np.abs(cv - 0.5) < 0.02] = hexc(0xffd070)
    co[(cv > 0.62)] = hexc(0x3a2a24)
    em = np.zeros((CIN, CIN, 3))
    em[cr] = np.array(hexc(0xff6a20)) / 255
    em[np.abs(cv - 0.5) < 0.02] = np.array(hexc(0xffc060)) / 255
    S['coals'] = (co, 0.95, 0.0, em)
    # lantern glass behind a pierced brass screen: eight-point stars of light
    lg = np.zeros((CIN, CIN, 3), np.uint8)
    lg[:] = BR[2]
    lx, ly = (x % 16) - 7.5, (y % 16) - 7.5
    star = (np.abs(lx) + np.abs(ly) < 5.5) | ((np.abs(lx) < 3.6) & (np.abs(ly) < 3.6))
    dots = (np.hypot((x + 8) % 16 - 7.5, (y + 8) % 16 - 7.5) < 1.6)
    hole = star | dots
    lg[hole] = hexc(0xffd890)
    lg[hole & (np.abs(lx) + np.abs(ly) < 2.5)] = hexc(0xfff0c8)
    lg[~hole & (np.roll(hole, 1, 0) | np.roll(hole, 1, 1))] = BR[4]
    em = np.zeros((CIN, CIN, 3))
    em[hole] = np.array([0.6, 0.4, 0.19])
    em[hole & (np.abs(lx) + np.abs(ly) < 2.5)] = np.array([0.78, 0.55, 0.28])
    S['lampglass'] = (lg, 0.5, 0.4, em)
    rl = np.zeros((CIN, CIN, 3), np.uint8)
    rl[:] = hexc(0xff3a4a)
    rl[vn(x, y, 8, 8, 336, CIN, CIN) > 0.62] = hexc(0xff7a80)
    bars = (x % 16 < 2)
    rl[bars] = hexc(0x2a2a30)
    em = np.zeros((CIN, CIN, 3))
    em[~bars] = np.array([1.0, 0.2, 0.26])
    S['redglass'] = (rl, 0.2, 0.0, em)
    cy = np.zeros((CIN, CIN, 3), np.uint8)
    sw_ = np.sin(x * 0.2 + np.sin(y * 0.15) * 3 + vn(x, y, 16, 16, 337, CIN, CIN) * 5)
    cy[:] = hexc(0x8a6ad0)
    cy[sw_ > 0.4] = hexc(0xb89af0)
    cy[sw_ > 0.85] = hexc(0xe8dcff)
    cy[sw_ < -0.5] = hexc(0x5a3aa0)
    S['crystal'] = (cy, 0.05, 0.0, cy.astype(float) / 255 * 0.55)
    PA = ramp(0x8a7454, 0xb8a07a, 0xcfb890, 0xdccaa4, 0xe8dabc, 0xf2e8d2)
    pa = sw_simple(PA, 341, 16, 0.01)
    pa[((y % 6) == 3) & (hsh(x // 3, y, 342) < 0.7) & (x % 32 > 3) & (x % 32 < 29)] = hexc(0x4a3a2a)
    S['paper'] = (pa, 0.9, 0.0, None)
    # book spines along u: leather in a few colours with gilt bands
    bk = np.zeros((CIN, CIN, 3), np.uint8)
    bw = np.array([5, 6, 4, 7, 5, 3, 6, 5, 4, 6, 5, 8])
    edges = np.cumsum(np.concatenate([[0], bw]))
    bid = np.searchsorted(edges, x % 64, side='right') - 1
    bcol = np.array([hexc(c) for c in (0x6a1e18, 0x1e3a2a, 0x2a2a4a, 0x5a3a1e, 0x7a5a2a, 0x3a1a2a, 0x6a4a1a, 0x1a2a3a, 0x8a3a1e, 0x2a4a3a, 0x4a2a1a, 0x5a1a2a)])
    bk[:] = bcol[bid % 12]
    gilt = ((y % 32) == 6) | ((y % 32) == 26) | (((y % 32) == 8) & (hsh(bid, 1, 343) < 0.5))
    bk[gilt] = hexc(0xd0a040)
    sp = (x % 64) == edges[np.clip(bid, 0, 12)]
    bk[sp] = hexc(0x140c08)
    S['books'] = (bk, 0.8, 0.0, None)
    LE = ramp(0x2a160c, 0x4a2a16, 0x6a3e22, 0x84522e, 0x9a663c, 0xb07e50)
    le = sw_simple(LE, 351, 6, 0.05)
    le[(y % 32 == 3) & (x % 4 < 2)] = LE[5]
    S['leather'] = (le, 0.7, 0.0, None)
    HB = ramp(0x2e3a1e, 0x4a5a2a, 0x66763a, 0x7e8a48, 0x9a8a50, 0xb4a060)
    hb = HB[np.clip(2 + (vn(x * 4, y, 1, 24, 352, CIN * 4, CIN) > 0.55).astype(int) - (vn(x * 4, y, 1, 24, 353, CIN * 4, CIN) < 0.3).astype(int) + (y > 44).astype(int) * 2, 0, 5)]
    hb[(y >= 40) & (y <= 43)] = hexc(0x8a6a3a)
    S['herbs'] = (hb, 0.9, 0.0, None)
    S['basalt'] = (sw_simple(ramp(0x121214, 0x1e1e22, 0x2a2a30, 0x383840, 0x4a4a54, 0x606070), 361, 10, 0.04), 0.45, 0.1, None)
    la = sw_simple(ramp(0x0e1a4a, 0x16266a, 0x1e348a, 0x2a46a8, 0x3a5ac0, 0x5a7ad6), 362, 8, 0.0)
    la[hsh(x, y, 363) < 0.03] = hexc(0xe8c050)
    S['lapis'] = (la, 0.3, 0.0, None)
    S['ivory'] = (sw_simple(ramp(0x9a8a6a, 0xc8b894, 0xdccca8, 0xeadcbc, 0xf4eacc, 0xfcf6e4), 364, 16, 0.02), 0.5, 0.0, None)
    WF = ramp(0x3a2414, 0x5a3a22, 0x7a5434, 0x946a44, 0xac8258, 0xc49c70)
    S['woodfine'] = (WF[np.clip(2 + (vn(x, y * 6, 16, 1, 371, CIN, CIN) > 0.58).astype(int) - (vn(x, y * 6, 16, 1, 372, CIN, CIN) < 0.32).astype(int), 0, 5)], 0.8, 0.0, None)
    WD = ramp(0x1a0e08, 0x2a1810, 0x3e2418, 0x523020, 0x663e2a, 0x7c4e36)
    S['wooddark'] = (WD[np.clip(2 + (vn(x, y * 6, 16, 1, 373, CIN, CIN) > 0.58).astype(int) - (vn(x, y * 6, 16, 1, 374, CIN, CIN) < 0.32).astype(int), 0, 5)], 0.6, 0.0, None)
    for nm, P_, sd in (('powder_red', ramp(0x5a1a10, 0x8a2a18, 0xa83a22, 0xc04a2a, 0xd8643a, 0xe88050), 381), ('powder_yel', ramp(0x7a5a10, 0xa87a18, 0xc8962a, 0xdcb03a, 0xecc850, 0xf8e080), 382),
                       ('powder_grn', ramp(0x1e3a1a, 0x2e5226, 0x3e6a32, 0x528042, 0x689a56, 0x86b06e), 383),
                       ('grain', ramp(0x4a3218, 0x7a5a2e, 0x9c7a40, 0xb89452, 0xd0ae6a, 0xe4c88a), 384)):
        S[nm] = (sw_simple(P_, sd, 2 if nm == 'grain' else 4, 0.16 if nm == 'grain' else 0.1), 0.95, 0.0, None)
    S['linen'] = (sw_simple(ramp(0x8a7c64, 0xb4a688, 0xcabc9e, 0xdacdb0, 0xe8dcc4, 0xf2e8d6), 391, 8, 0.02), 0.95, 0.0, None)
    rc = sw_simple(ramp(0x3a0e0a, 0x5a1612, 0x7a201a, 0x962a22, 0xae3a2c, 0xc44e3a), 392, 8, 0.02)
    rc[(x + y) % 2 == 0] = (rc[(x + y) % 2 == 0] * 0.92).astype(np.uint8)
    S['cloth_red'] = (rc, 0.95, 0.0, None)
    CA = ramp(0x1a3a1e, 0x264e28, 0x346834, 0x468040, 0x5e9a52, 0x86b870)
    ct = CA[np.clip(np.where(x % 8 == 0, 1, np.where(x % 8 == 4, 4, 3)) + (vn(x, y, 8, 32, 393, CIN, CIN) > 0.6).astype(int) - 0, 0, 5)]
    ar = (x % 8 == 4) & ((y + (x // 8) * 3) % 7 == 0)
    ct[ar] = hexc(0xf0e8c8)
    S['cactus'] = (ct, 0.8, 0.0, None)
    WK = ramp(0x4a3418, 0x6a4a24, 0x8a6434, 0xa67e46, 0xbe985c, 0xd4b276)
    wk = WK[np.clip(np.where(((x // 4) + (y // 4)) % 2 == 0, 3, 2) + ((x % 4 == 0) | (y % 4 == 0)).astype(int) * -1 + (hsh(x, y, 394) > 0.9).astype(int), 0, 5)]
    S['wicker'] = (wk, 0.9, 0.0, None)
    S['velvetfine'] = (sw_simple(ramp(0x1e0818, 0x2e0e26, 0x42163a, 0x5a1e4c, 0x70285e, 0x86346e), 395, 6, 0.0), 0.95, 0.0, None)
    S['kilimfine'] = (np.zeros((CIN, CIN, 3), np.uint8), 0.95, 0.0, None)
    k_ = S['kilimfine'][0]
    k_[:] = hexc(0x8a2a20)
    dd = np.abs((x % 16) - 7.5) + np.abs((y % 16) - 7.5)
    k_[dd < 7] = hexc(0x2a3a6a)
    k_[dd < 4.5] = hexc(0xd9a53a)
    k_[dd < 2] = hexc(0xe8dcc0)
    S['gilt_wood'] = (sw_metal(GO, 0, 0, 396), 0.45, 0.6, None)
    # a drawer front (20 x 16 at the top-left of its swatch): teal paint, a brass label frame, a knob
    dr = np.zeros((CIN, CIN, 3), np.uint8)
    dr[:] = hexc(0x2f6a66)
    yy, xx = y, x
    dr[(xx % 20 == 0) | (yy % 16 == 0)] = hexc(0x173a3a)
    dr[(xx % 20 == 1) | (yy % 16 == 1)] = hexc(0x3f8580)
    lab = ((xx % 20) >= 5) & ((xx % 20) <= 14) & ((yy % 16) >= 3) & ((yy % 16) <= 7)
    dr[lab] = hexc(0xe8dcc0)
    dr[lab & ((yy % 16) == 5) & ((xx % 20) >= 6) & ((xx % 20) <= 13) & (hsh(xx // 20 * 7 + xx % 20, yy // 16, 397) < 0.7)] = hexc(0x3a2a1e)
    labr = ((xx % 20) >= 4) & ((xx % 20) <= 15) & ((yy % 16) >= 2) & ((yy % 16) <= 8) & ~lab
    dr[labr] = BR[3]
    chip = fbm(xx, yy, 6, 398, 2, CIN, CIN) > 0.7
    dr[chip & ~lab & ~labr] = hexc(0x82684f)
    S['drawer'] = (dr, 0.75, 0.0, None)
    # lay the swatches out with their wrapped borders
    for i, (nm, (img, rough, metal, em)) in enumerate(S.items()):
        c, r = i % 12, i // 12
        SW[nm] = (c, r)
        x0, y0 = c * CELL, r * CELL
        big = np.tile(img, (3, 3, 1))[CIN - CB:2 * CIN + CB, CIN - CB:2 * CIN + CB]
        A[y0:y0 + CELL, x0:x0 + CELL] = big
        MR[y0:y0 + CELL, x0:x0 + CELL, 1] = int(rough * 255)
        MR[y0:y0 + CELL, x0:x0 + CELL, 2] = int(metal * 255)
        if em is not None:
            eb = np.tile(em, (3, 3, 1))[CIN - CB:2 * CIN + CB, CIN - CB:2 * CIN + CB]
            EM[y0:y0 + CELL, x0:x0 + CELL] = np.clip(eb * 255, 0, 255).astype(np.uint8)
    assert len(S) <= 72, len(S)
    # --- rugs (64 texels a metre)
    def rug(x0, y0, w, h, seed, style):
        UNIQ['rug_' + str(seed)] = (x0, y0, w, h)
        yy, xx = np.mgrid[0:h, 0:w]
        R = {k: hexc(v) for k, v in dict(red=0x8a2a20, dred=0x5a1612, ind=0x2a3a6a, dind=0x1a2242, sa=0xd9a53a, iv=0xe8dcc0, br=0x2a1a14, gr=0x4a7a5a, or_=0xc0602a).items()}
        img = np.zeros((h, w, 3), np.uint8)
        e = np.minimum(np.minimum(xx, w - 1 - xx), np.minimum(yy, h - 1 - yy))
        img[:] = R['red'] if style != 1 else R['ind']
        # borders: guard stripes and a main border of stepped hooks
        img[e < 2] = R['br']
        img[(e >= 2) & (e < 4)] = R['iv']
        mb = (e >= 4) & (e < 14)
        along = np.where(np.minimum(xx, w - 1 - xx) == e, yy, xx)
        hook = (np.abs((along % 12) - 6) + np.abs(e - 9) * 1.2) < 4.5
        img[mb] = R['dind'] if style != 1 else R['dred']
        img[mb & hook] = R['sa']
        img[mb & hook & ((np.abs((along % 12) - 6) + np.abs(e - 9) * 1.2) < 2)] = R['red'] if style != 1 else R['iv']
        img[(e >= 14) & (e < 16)] = R['iv']
        img[(e >= 16) & (e < 17)] = R['br']
        # the field: medallion(s) of stepped diamonds, small guls scattered
        fx, fy = xx - w / 2 + 0.5, yy - h / 2 + 0.5
        field = e >= 17
        if style == 2:  # a prayer rug: an arch at the top of the field
            arch = (fy < -h * 0.12) & (np.hypot(fx * 1.3, fy + h * 0.12) > w * 0.28)
            img[field & arch] = R['dind']
        nmed = 1 if style != 0 else 3
        for m in range(nmed):
            my = 0 if nmed == 1 else (m - 1) * h * 0.0
            mx = 0 if nmed == 1 else (m - 1) * w * 0.3
            dx, dy = np.abs(fx - mx), np.abs(fy - my)
            st = np.floor(dx / 3) * 3 + np.floor(dy / 3) * 3 * (w / h if style != 2 else 1)
            R0 = min(w, h) * (0.36 if nmed == 1 else 0.3)
            for lim, col in ((R0, 'iv'), (R0 * 0.8, 'ind' if style != 1 else 'red'), (R0 * 0.6, 'sa'), (R0 * 0.42, 'br'), (R0 * 0.3, 'red' if style != 1 else 'ind'), (R0 * 0.14, 'iv')):
                img[field & (st < lim)] = R[col]
        gul = field & (((xx // 16) + (yy // 16)) % 2 == 0) & (np.abs(xx % 16 - 8) + np.abs(yy % 16 - 8) < 3) & (img[..., 0] == (R['red'] if style != 1 else R['ind'])[0])
        img[gul] = R['gr'] if style == 0 else R['or_']
        # wear: an abrash (dye batches), threadbare paths
        ab = (yy // 9) % 5 == 2
        img[ab & field] = (img[ab & field].astype(int) * 0.9).astype(np.uint8)
        worn = fbm(xx, yy, 24, seed, 3) > 0.64
        img[worn] = (img[worn].astype(int) * 0.72 + np.array([70, 60, 46]) * 0.28 * 1.6).clip(0, 255).astype(np.uint8)
        img[(xx + yy) % 2 == 0] = (img[(xx + yy) % 2 == 0].astype(int) * 0.95).astype(np.uint8)
        A[y0:y0 + h, x0:x0 + w] = img
        MR[y0:y0 + h, x0:x0 + w, 1] = 250
    rug(0, 480, 320, 224, 401, 0)
    rug(320, 480, 192, 128, 402, 1)
    rug(320, 608, 192, 128, 403, 0)
    rug(512, 480, 128, 192, 404, 2)
    # --- the carved signboards (128 texels a metre: 2.0 x 0.5 m), names in Alagard, gilt in the cut
    names = ['GUNSMITH', 'TONICS', 'OZYMANDIAS', 'FORTUNES', 'CURIOS', 'BLACK MARKET']
    for i, nm in enumerate(names):
        x0, y0, w, h = 640, 480 + i * 64, 256, 64
        UNIQ['sign_' + str(i)] = (x0, y0, w, h)
        yy, xx = np.mgrid[0:h, 0:w]
        D = ramp(0x1a0e08, 0x2a1810, 0x3e2418, 0x523020, 0x663e2a, 0x7c4e36, 0x946446)
        g = vn(xx, yy * 5, 30, 1, 411 + i) * 0.7 + vn(xx, yy * 2, 8, 1, 421 + i) * 0.3
        t = 3 + (g > 0.62).astype(int) - (g < 0.32).astype(int)
        e = np.minimum(np.minimum(xx, w - 1 - xx), np.minimum(yy, h - 1 - yy))
        t[e < 6] += 1
        t[e == 6] = 1
        t[e == 0] = 0
        t[(e == 1) | (e == 2)] += 1
        img = D[np.clip(t, 0, 6)]
        bevel = (e == 5)
        img[bevel] = D[5]
        # the letters: rendered crisp (no anti-aliasing), cut in with a shadow, gilt inside. Alagard is drawn on a
        # 16 px grid: only whole multiples (48, 32, 16) keep every stroke one even width (36 or 44 px garbled the
        # long names); a long name first tightens its spacing by one font pixel a gap, then steps down a size
        lay = Image.new('L', (w, h), 0)
        dr_ = ImageDraw.Draw(lay)
        dr_.fontmode = '1'
        fit = None
        for size in (48, 32, 16):
            f = ImageFont.truetype(FONT, size)
            bb = dr_.textbbox((0, 0), nm, font=f)
            for track in (0, -size // 16):
                tw = bb[2] - bb[0] + track * (len(nm) - 1)
                if tw <= w - 24 and bb[3] - bb[1] <= h - 20:
                    fit = (f, bb, track, tw)
                    break
            if fit:
                break
        f, bb, track, tw = fit or (f, bb, 0, bb[2] - bb[0])
        tx = (w - tw) // 2 - bb[0]
        ty = (h - (bb[3] - bb[1])) // 2 - bb[1]
        for k, ch in enumerate(nm):
            dr_.text((tx + int(round(f.getlength(nm[:k]))) + track * k, ty), ch, fill=255, font=f)
        L = np.array(lay) > 127
        sh = np.roll(np.roll(L, 1, 0), 1, 1) & ~L
        img[sh] = D[0]
        gilt = np.array([hexc(0x9a6a1e), hexc(0xd0a040), hexc(0xf0cc6a)])
        gt = 1 + (hsh(xx, yy, 431) > 0.8).astype(int) - (np.roll(L, -1, 0) & ~np.roll(L, 1, 0) & False).astype(int)
        gt[L & ~np.roll(L, 1, 0)] = 2
        gt[L & ~np.roll(L, -1, 0)] = 0
        img[L] = gilt[np.clip(gt, 0, 2)][L]
        flake = L & (fbm(xx, yy, 6, 441 + i, 2) > 0.76)  # worn gilt, never so much that a letter breaks up
        img[flake] = D[2]
        A[y0:y0 + h, x0:x0 + w] = img
        MR[y0:y0 + h, x0:x0 + w, 1] = np.where(L, 110, 200)
        MR[y0:y0 + h, x0:x0 + w, 2] = np.where(L, 150, 0)
    return A, EM, MR


def write_textures(d):
    os.makedirs(d, exist_ok=True)
    out = {}
    for nm, fn in (('floor', tex_floor), ('adobe', tex_adobe), ('stone', tex_stone), ('frieze', tex_frieze), ('wood', tex_wood), ('cloth', tex_cloth)):
        p = os.path.join(d, nm + '.png')
        Image.fromarray(fn()).save(p, optimize=True)
        out[nm] = p
    A, EM, MR = build_props()
    for nm, im in (('props', A), ('props_em', EM), ('props_mr', MR)):
        p = os.path.join(d, nm + '.png')
        Image.fromarray(im).save(p, optimize=True)
        out[nm] = p
    return out


# =============================================================================== geometry kit
# Builders work in the game's frame (x right, y up, z toward the door) and in metres; a mesh face
# carries, per corner, a texture position in metres on its surface, and a map (Mp) turns those into
# atlas coordinates. Static pieces merge into one mesh per material; the moving ones are own objects.
MAT = {
    'floor': dict(W=512, H=512, d=32),
    'adobe': dict(W=512, H=544, d=64, strips=dict(sand=(0, 96))),
    'stone': dict(W=256, H=256, d=32),
    'frieze': dict(W=1024, H=320, d=128, strips=dict(band=(0, 128), panel=(128, 192))),
    'wood': dict(W=512, H=576, d=40, strips=dict(plank=(0, 128), beam=(128, 64), dark=(192, 64), teal=(256, 64), red=(320, 64), end=(384, 64), bark=(448, 64), board=(512, 64))),
    'cloth': dict(W=512, H=1024, d=40, strips=dict(canvas=(0, 256), aw_red=(256, 96), aw_teal=(352, 96), aw_blue=(448, 96), aw_purple=(544, 96), aw_ochre=(640, 96),
                                                  velvet=(736, 96), rope=(832, 32), burlap=(864, 64), kilim=(928, 96))),
    'props': dict(W=1024, H=1024, d=PROPS_D),
}


class Mp:
    """rep: u, v repeat (v up from the image foot); strip: u repeats, v down from the strip's top;
    sw: a props swatch (each face shifted into the swatch); uniq: 0..1 across a unique tile"""

    def __init__(s, mat, kind, key=None, off=(0.0, 0.0), k=1.0):
        s.mat, s.kind, s.key, s.off, s.k = mat, kind, key, off, k


def W_(key, off=(0.0, 0.0)):
    return Mp('wood', 'strip', key, off)


def C_(key, off=(0.0, 0.0)):
    return Mp('cloth', 'strip', key, off)


def P_(key, k=1.0):
    return Mp('props', 'sw', key, k=k)


def uv_convert(mp, um, vm, fidx, nf):
    M = MAT[mp.mat]
    d = M['d'] * mp.k
    um = um + mp.off[0]
    vm = vm + mp.off[1]
    if mp.kind == 'rep':
        return um * d / M['W'], vm * d / M['H']
    if mp.kind == 'strip':
        t0, h = M['strips'][mp.key]
        s_ = np.clip(vm * d, 0.5, h - 0.5)
        return um * d / M['W'], 1 - (t0 + s_) / M['H']
    if mp.kind == 'uniq':
        x0, y0, w, h = UNIQ[mp.key]
        return (x0 + np.clip(um, 0.002, 0.998) * w) / 1024, 1 - (y0 + np.clip(vm, 0.002, 0.998) * h) / 1024
    # a swatch: every face is moved by whole periods so it starts inside the swatch
    c, r = SW[mp.key]
    tx, ty = um * d, vm * d
    mnx = np.full(nf, 1e9)
    mny = np.full(nf, 1e9)
    np.minimum.at(mnx, fidx, tx)
    np.minimum.at(mny, fidx, ty)
    tx = np.clip(tx - np.floor(mnx / CIN)[fidx] * CIN, 0, CIN + CB - 1)
    ty = np.clip(ty - np.floor(mny / CIN)[fidx] * CIN, 0, CIN + CB - 1)
    px = c * CELL + CB + tx
    py = r * CELL + CB + (CIN - ty)
    return px / 1024, 1 - py / 1024


class Buf:
    def __init__(s, name, mat):
        s.name, s.mat = name, mat
        s.V, s.F, s.U = [], [], []
        s.n = 0
        s.nf = 0

    def add(s, V, F, UVm, mp):
        if not F:
            return
        V = np.asarray(V, float)
        base = s.n
        s.V.append(V)
        s.n += len(V)
        cnt = np.array([len(f) for f in F])
        fidx = np.repeat(np.arange(len(F)), cnt)
        flat = np.array([c for uv in UVm for c in uv], float)
        u, v = uv_convert(mp, flat[:, 0], flat[:, 1], fidx, len(F))
        uv = np.stack([u, v], 1)
        k = 0
        for f, n in zip(F, cnt):
            s.F.append([base + i for i in f])
            s.U.append(uv[k:k + n])
            k += n
        s.nf += len(F)


XF = [np.eye(4)]
TARGET = [{}]  # material -> Buf (the static set, or the object being built)
STATIC = TARGET[0]
OBJS = []  # dict(name, bufs, parent, pos, yaw, scale, extras)
EMPT = []  # dict(name, parent, pos, yaw, extras)


def Tm(p=(0, 0, 0), yaw=0.0, sc=(1, 1, 1), pitch=0.0, roll=0.0):
    c, s_ = math.cos(yaw), math.sin(yaw)
    R = np.array([[c, 0, s_], [0, 1, 0], [-s_, 0, c]])
    if pitch:
        cp, sp = math.cos(pitch), math.sin(pitch)
        R = R @ np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]])
    if roll:
        cr, sr = math.cos(roll), math.sin(roll)
        R = R @ np.array([[cr, -sr, 0], [sr, cr, 0], [0, 0, 1]])
    M = np.eye(4)
    M[:3, :3] = R @ np.diag(np.broadcast_to(np.asarray(sc, float), (3,)))
    M[:3, 3] = p
    return M


class at:
    """place what is built inside at a position / yaw (stacked)"""

    def __init__(s, p=(0, 0, 0), yaw=0.0, sc=(1, 1, 1), pitch=0.0, roll=0.0):
        s.M = Tm(p, yaw, sc, pitch, roll)

    def __enter__(s):
        XF.append(XF[-1] @ s.M)

    def __exit__(s, *a):
        XF.pop()


class obj:
    """build a separate object (its own node: it moves, hides or swings); geometry in its own frame"""

    def __init__(s, name, parent=None, p=(0, 0, 0), yaw=0.0, sc=(1, 1, 1), extras=None):
        s.d = dict(name=name, bufs={}, parent=parent, pos=tuple(p), yaw=yaw, scale=tuple(sc), extras=extras or {})

    def __enter__(s):
        XF.append(np.eye(4))
        TARGET.append(s.d['bufs'])
        return s

    def __exit__(s, *a):
        XF.pop()
        TARGET.pop()
        OBJS.append(s.d)


def empty(name, parent=None, p=(0, 0, 0), yaw=0.0, **extras):
    EMPT.append(dict(name=name, parent=parent, pos=tuple(float(v) for v in p), yaw=yaw, extras=extras))


def emit(V, F, UV, mp):
    V = np.asarray(V, float)
    M = XF[-1]
    V = V @ M[:3, :3].T + M[:3, 3]
    if np.linalg.det(M[:3, :3]) < 0:  # a mirrored frame keeps faces facing out
        F = [tuple(reversed(f)) for f in F]
        UV = [tuple(reversed(u)) for u in UV]
    tgt = TARGET[-1]
    key = mp.mat
    if key not in tgt:
        tgt[key] = Buf(key, mp.mat)
    tgt[key].add(V, F, UV, mp)


def nrm(v):
    v = np.asarray(v, float)
    n = np.linalg.norm(v, axis=-1, keepdims=True)
    return v / np.maximum(n, 1e-9)


def face_normal(V, f):
    p = V[list(f)]
    n = np.zeros(3)
    for i in range(len(p)):
        a, b = p[i], p[(i + 1) % len(p)]
        n += [(a[1] - b[1]) * (a[2] + b[2]), (a[2] - b[2]) * (a[0] + b[0]), (a[0] - b[0]) * (a[1] + b[1])]
    return nrm(n)


def frames(P, up=(0, 1, 0)):
    P = np.asarray(P, float)
    T = np.zeros_like(P)
    T[1:-1] = P[2:] - P[:-2]
    T[0] = P[1] - P[0]
    T[-1] = P[-1] - P[-2]
    T = nrm(T)
    up = np.asarray(up, float)
    a = up if abs(T[0] @ up) < 0.95 else np.array([1.0, 0, 0])
    N = [nrm(np.cross(a, T[0]))]
    for i in range(1, len(P)):
        n_ = N[-1] - (N[-1] @ T[i]) * T[i]
        N.append(nrm(n_))
    N = np.array(N)
    return T, N, np.cross(T, N)


def loft(rings, closed=True):
    """(R, M, 3) rings -> V, side faces, per-corner (along, around) metres; caps as index lists"""
    rings = np.asarray(rings, float)
    R, M, _ = rings.shape
    V = rings.reshape(-1, 3)
    cen = rings.mean(axis=1)
    al = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(cen, axis=0), axis=1))])
    nxt = np.roll(rings, -1, axis=1) if closed else np.concatenate([rings[:, 1:], rings[:, -1:]], axis=1)
    seg = np.linalg.norm(nxt - rings, axis=2)
    ar = np.concatenate([np.zeros((R, 1)), np.cumsum(seg, axis=1)], axis=1)
    F, UV = [], []
    J = M if closed else M - 1
    for i in range(R - 1):
        for j in range(J):
            j1 = (j + 1) % M
            F.append((i * M + j, i * M + j1, (i + 1) * M + j1, (i + 1) * M + j))
            UV.append(((al[i], ar[i, j]), (al[i], ar[i, j + 1]), (al[i + 1], ar[i + 1, j + 1]), (al[i + 1], ar[i + 1, j])))
    cap0 = tuple(range(M - 1, -1, -1))
    cap1 = tuple((R - 1) * M + j for j in range(M))
    return V, F, UV, cap0, cap1


def planar(V, f, o, ax, ay):
    p = V[list(f)] - o
    return tuple((float(q @ ax), float(q @ ay)) for q in p)


def chamfer_rect(a, b, c):
    c = min(c, a * 0.9, b * 0.9)
    return np.array([(a, -b + c), (a, b - c), (a - c, b), (-a + c, b), (-a, b - c), (-a, -b + c), (-a + c, -b), (a - c, -b)])


def circle(r, n, ph=0.0):
    t = np.arange(n) / n * 2 * math.pi + ph
    return np.stack([np.cos(t) * r, np.sin(t) * r], 1)


def sweep(P, prof, up=(0, 1, 0), scale=None, jit=0.0, seed=0, jscale=0.25, twist=0.0):
    """rings of a profile (M, 2 in the N, B plane) swept along a path; scale per ring (or (R, 2))"""
    P = np.asarray(P, float)
    T, N, B = frames(P, up)
    R = len(P)
    rings = []
    for i in range(R):
        s_ = 1.0 if scale is None else scale[i]
        sx, sy = (s_, s_) if np.isscalar(s_) else s_
        pr = prof * [sx, sy]
        if twist:
            a = twist * i / max(1, R - 1)
            ca, sa = math.cos(a), math.sin(a)
            pr = pr @ np.array([[ca, sa], [-sa, ca]])
        rings.append(P[i] + pr[:, 0:1] * N[i] + pr[:, 1:2] * B[i])
    rings = np.array(rings)
    if jit:
        flat = rings.reshape(-1, 3)
        d = np.stack([n3(flat, jscale, seed + k) for k in range(3)], 1) * jit
        rings = (flat + d).reshape(rings.shape)
    return rings, T, N, B


def timber(P, w, h, mp, c=None, jit=0.008, seed=0, endmp=True, up=(0, 1, 0), taper=None, caps=(True, True)):
    """a hewn / sawn timber along a path: chamfered, a little uneven, end grain on its ends"""
    c = min(w, h) * 0.18 if c is None else c
    P = np.asarray(P, float)
    sc = None if taper is None else [(1 - taper * i / (len(P) - 1)) for i in range(len(P))]
    rings, T, N, B = sweep(P, chamfer_rect(w / 2, h / 2, c), up, sc, jit, seed, 0.18)
    V, F, UV, c0, c1 = loft(rings)
    emit(V, F, UV, mp)
    cell = int(hsh(seed, 3, 7) * 32), int(hsh(seed, 4, 7) * 4)
    ends = []
    if caps[0]:
        ends.append((c0, P[0], N[0], B[0]))
    if caps[1]:
        ends.append((c1, P[-1], N[-1], B[-1]))
    for cap, o, n_, b_ in ends:
        uvs = [tuple((u + cell[0] * 0.4 + 0.2, v + cell[1] * 0.4 + 0.2) for u, v in planar(V, cap, o, n_, b_))]
        emit(V, [cap], uvs, W_('end') if endmp else mp)
    return V


def tube(P, r, mp, n=6, jit=0.0, seed=0, up=(0, 1, 0), caps=(True, True), capmp=None, twist=0.0):
    P = np.asarray(P, float)
    rr = np.broadcast_to(np.asarray(r, float), (len(P),))
    rings, T, N, B = sweep(P, circle(1.0, n), up, list(rr), jit, seed, 0.2, twist)
    V, F, UV, c0, c1 = loft(rings)
    emit(V, F, UV, mp)
    for on, cap, o, n_, b_ in ((caps[0], c0, P[0], N[0], B[0]), (caps[1], c1, P[-1], N[-1], B[-1])):
        if on:
            emit(V, [cap], [planar(V, cap, o, n_, b_)], capmp or mp)
    return V


def lathe(prof, mp, n=12, c=(0, 0, 0), jit=0.0, seed=0, lobes=0, lobe_amp=0.0, caps=(True, True), wobble=0.0, rfn=None, swap=False, vdown=None):
    """a turned / thrown body round +y: prof [(r, y)]; u runs round it, v up it"""
    prof = np.asarray(prof, float)
    t = np.arange(n) / n * 2 * math.pi
    rings = []
    for k, (r, y) in enumerate(prof):
        rr = r * (1 + lobe_amp * np.cos(lobes * t)) if lobes else np.full(n, r)
        if rfn is not None:
            rr = rr * rfn(k, t)
        ox = wobble * math.sin(y * 7.1 + seed) if wobble else 0.0
        rings.append(np.stack([rr * np.cos(t) + ox, np.full(n, y), -rr * np.sin(t)], 1))
    rings = np.array(rings)
    if jit:
        flat = rings.reshape(-1, 3)
        rings = (flat + np.stack([n3(flat, 0.07, seed + k) for k in range(3)], 1) * jit).reshape(rings.shape)
    V, F, UV, c0, c1 = loft(rings)
    V = V + np.asarray(c, float)
    # u round, v up (swap: u up, v round, for staves; vdown: v measured down the profile from vdown)
    if vdown is not None:
        UV = [tuple((b, vdown - a) for a, b in uv) for uv in UV]
    elif not swap:
        UV = [tuple((b, a) for a, b in uv) for uv in UV]
    emit(V, F, UV, mp)
    ex, ez = np.array([1.0, 0, 0]), np.array([0, 0, 1.0])
    if caps[0] and prof[0][0] > 1e-4:
        emit(V, [c0], [planar(V, c0, V[c0[0]], ex, ez)], mp)
    if caps[1] and prof[-1][0] > 1e-4:
        emit(V, [c1], [planar(V, c1, V[c1[0]], ex, ez)], mp)
    return V


def boxuv(V, F):
    out = []
    for f in F:
        n = np.abs(face_normal(V, f))
        p = V[list(f)]
        if n[1] >= n[0] and n[1] >= n[2]:
            out.append(tuple((q[0], q[2]) for q in p))
        elif n[0] >= n[2]:
            out.append(tuple((q[2], q[1]) for q in p))
        else:
            out.append(tuple((q[0], q[1]) for q in p))
    return out


def cbox(hx, hy, hz, c=0.02, jit=0.0, seed=0, segs=1):
    """a chamfered box round the origin (lofted up y) -> V, faces"""
    ys = [-hy, -hy + c] + [(-hy + c) + (2 * hy - 2 * c) * k / segs for k in range(1, segs)] + [hy - c, hy]
    rings = []
    for i, y in enumerate(ys):
        inset = c if i in (0, len(ys) - 1) else 0.0
        pr = chamfer_rect(hz - inset * 0.7, hx - inset * 0.7, c * (0.5 if inset else 1.0))
        rings.append(np.stack([pr[:, 1], np.full(len(pr), y), pr[:, 0]], 1))
    rings = np.array(rings)
    # (N = +z, B = +x for a path up y: the profile's first axis is z)
    if jit:
        flat = rings.reshape(-1, 3)
        rings = (flat + np.stack([n3(flat + seed * 3.1, 0.25, seed + k) for k in range(3)], 1) * jit).reshape(rings.shape)
    V, F, UV, c0, c1 = loft(rings)
    return V, F + [c0, c1]


def block(p, hx, hy, hz, mp, yaw=0.0, c=0.03, jit=0.012, seed=0, off=None, segs=1):
    V, F = cbox(hx, hy, hz, c, jit, seed, segs)
    UV = boxuv(V, F)
    if off is None:
        off = (hsh(seed, 1, 5) * 8, hsh(seed, 2, 5) * 8)
    UV = [tuple((u + off[0], v + off[1]) for u, v in uv) for uv in UV]
    with at(p, yaw):
        emit(V, F, UV, mp)
    return V


def sheet(nu, nv, fn, mp, keep=None, uvfn=None, flip=False):
    """a grid surface: fn(u, v) -> point (u, v in 0..1 arrays); faces (i,j),(i+1,j),(i+1,j+1),(i,j+1)
    (facing along du x dv; flip turns it round)"""
    u = np.linspace(0, 1, nu + 1)
    v = np.linspace(0, 1, nv + 1)
    U, Vv = np.meshgrid(u, v, indexing='ij')
    P = fn(U, Vv)  # (nu+1, nv+1, 3)
    if uvfn is None:
        du = np.linalg.norm(np.diff(P, axis=0), axis=2)
        dv = np.linalg.norm(np.diff(P, axis=1), axis=2)
        um = np.concatenate([np.zeros((1, nv + 1)), np.cumsum(du, axis=0)], 0)
        vm = np.concatenate([np.zeros((nu + 1, 1)), np.cumsum(dv, axis=1)], 1)
    else:
        um, vm = uvfn(U, Vv, P)
    V = P.reshape(-1, 3)
    idx = lambda i, j: i * (nv + 1) + j
    F, UV = [], []
    for i in range(nu):
        for j in range(nv):
            if keep is not None and not keep((i + 0.5) / nu, (j + 0.5) / nv, i, j):
                continue
            q = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
            if flip:
                q = q[::-1]
            F.append(tuple(idx(a, b) for a, b in q))
            UV.append(tuple((um[a, b], vm[a, b]) for a, b in q))
    emit(V, F, UV, mp)
    return P


def catenary(a, b, sag, n=16):
    a, b = np.asarray(a, float), np.asarray(b, float)
    t = np.linspace(0, 1, n)[:, None]
    P = a + (b - a) * t
    P[:, 1] -= sag * 4 * t[:, 0] * (1 - t[:, 0])
    return P


def rope(a, b, sag, r=0.018, n=16, sides=5, seed=0):
    P = catenary(a, b, sag, n)
    tube(P, r, C_('rope'), sides, 0.0, seed, caps=(False, False), twist=2.0)
    return P


# =============================================================================== the plan
STALL_AT = {'guns': (-112, 6.0), 'tonics': (-56, 5.95), 'counter': (0, 6.1), 'fortune': (56, 5.95), 'curios': (112, 6.0), 'black': (152, 6.8)}
APO = 9.3  # the octagon's inner apothem (the door wall's inner face is at z = APO)
WALL_T = 0.8
R_COL = 7.75
COLS = [-166, -138, -111, -83, -55, -28, 0, 28, 55, 83, 111, 138, 166]
ARCH_Y = 3.4  # top of the column abacus, foot of the architrave
FR0, FR1 = 4.38, 5.38  # the frieze band
DOOR_W, DOOR_H = 1.3, 3.0
SUN = nrm(np.array([0.42, -0.78, -0.46]))
STONE = Mp('stone', 'rep')
ADOBE = Mp('adobe', 'rep')


def polar(ang, r, y=0.0):
    a = math.radians(ang)
    return np.array([math.sin(a) * r, y, -math.cos(a) * r])


def wall_r(phi):
    """the inner wall's distance from the middle toward angle phi (deg): a regular octagon, flats at 0, 45, ..."""
    d = ((phi + 22.5) % 45) - 22.5
    return APO / math.cos(math.radians(d))


def outline(step=0.42):
    """the inner wall's foot as a closed ring: from the door's left jamb round the back to its right
    jamb (phi increasing), then across the doorway; its inward normals"""
    R8 = APO / math.cos(math.radians(22.5))
    corners = [polar(202.5 + 45 * k, R8) for k in range(8)]

    def run(a, b):
        m = max(1, int(math.ceil(np.linalg.norm(b - a) / step)))
        return [a + (b - a) * (t / m) for t in range(1, m + 1)]
    pts = [np.array([-DOOR_W, 0.0, APO])]
    pts += run(pts[0], corners[0])
    for k in range(7):
        pts += run(corners[k], corners[k + 1])
    pts += run(corners[7], np.array([DOOR_W, 0.0, APO]))
    pts.append(pts[0].copy())
    P = np.array(pts)
    n = len(P)
    T = np.zeros_like(P)
    for i in range(n):
        a = P[i - 1] if i > 0 else P[n - 2]
        b = P[i + 1] if i < n - 1 else P[1]
        T[i] = b - a
    NI = nrm(np.cross(nrm(T), [0, 1, 0]))
    return P, NI


def wall_bulge(P, y):
    """the hand-laid adobe's belly and batter (m along the inward normal)"""
    q = np.stack([P[..., 0], np.broadcast_to(y, P[..., 0].shape), P[..., 2]], -1).reshape(-1, 3)
    b = n3f(q, 1.6, 501, 3) * 0.05
    return b.reshape(P[..., 0].shape) - np.asarray(y) * 0.008


def build_hall():
    P, NI = outline()
    n = len(P)
    # arc length round the wall
    seg = np.linalg.norm(np.diff(P, axis=0), axis=1)
    arc = np.concatenate([[0], np.cumsum(seg)])
    door_gap = [n - 2]

    def wall_strip(ys, mp, skip=None, proud=0.0, vfn=None, top=None):
        V, F, UV = [], [], []
        rows = len(ys)
        for i in range(n):
            for j, y in enumerate(ys):
                yy = y if top is None or j < rows - 1 else top(i)
                b = wall_bulge(P[i], yy) + proud
                V.append(P[i] + NI[i] * b + [0, yy, 0])
        V = np.array(V)
        for i in range(n - 1):
            for j in range(rows - 1):
                if skip == 'door' and i in door_gap and ys[j] < DOOR_H - 1e-3:
                    continue
                a, b_, c, d = i * rows + j, (i + 1) * rows + j, (i + 1) * rows + j + 1, i * rows + j + 1
                F.append((a, b_, c, d))
                vv = (lambda yv: yv) if vfn is None else vfn
                UV.append(((arc[i], vv(V[a][1])), (arc[i + 1], vv(V[b_][1])), (arc[i + 1], vv(V[c][1])), (arc[i], vv(V[d][1]))))
        emit(V, F, UV, mp)
        return V

    # ---- the adobe wall, the frieze band on it, the parapet over the cornice
    ys = [0.3, 0.75, 1.2, 1.65, 2.1, 2.55, DOOR_H, 3.45, 3.9, FR0]
    wall_strip(ys, ADOBE, skip='door')
    wall_strip([FR0, (FR0 + FR1) / 2, FR1], Mp('frieze', 'strip', 'band'), proud=0.035, vfn=lambda y: FR1 - y)
    # the parapet: rounded, eroded merlons
    def ptop(i):
        a = arc[i]
        m = 0.5 + 0.5 * math.cos(a / 1.3 * 2 * math.pi)
        return 6.32 + 0.22 * (m ** 3) + n3(np.array([[a, 0, 7.0]]), 0.6, 502)[0] * 0.05
    wall_strip([6.0, 6.18, 6.3], ADOBE, top=ptop)
    # ---- the torus roll under the frieze and the Egyptian gorge cornice over it (stone)
    def outline_loft(prof, mp, y0=0.0):
        rows = len(prof)
        V = []
        for i in range(n):
            for d, y in prof:
                b = wall_bulge(P[i], y)
                V.append(P[i] + NI[i] * (b + d) + [0, y + y0, 0])
        V = np.array(V)
        pl = np.concatenate([[0], np.cumsum(np.hypot(np.diff([p[0] for p in prof]), np.diff([p[1] for p in prof])))])
        F, UV = [], []
        for i in range(n - 1):
            for j in range(rows - 1):
                a, b_, c, d = i * rows + j, (i + 1) * rows + j, (i + 1) * rows + j + 1, i * rows + j + 1
                F.append((a, b_, c, d))
                UV.append(((arc[i], pl[j]), (arc[i + 1], pl[j]), (arc[i + 1], pl[j + 1]), (arc[i], pl[j + 1])))
        emit(V, F, UV, mp)
    roll = [(0.0, FR0 - 0.09), (0.05, FR0 - 0.085), (0.085, FR0 - 0.05), (0.09, FR0 - 0.01), (0.07, FR0 + 0.02), (0.0, FR0 + 0.03)]
    outline_loft(roll, STONE)
    gorge = [(0.0, FR1 - 0.02), (0.06, FR1 - 0.01), (0.095, FR1 + 0.03), (0.08, FR1 + 0.08), (0.05, FR1 + 0.1), (0.06, FR1 + 0.18), (0.1, FR1 + 0.3),
             (0.18, FR1 + 0.42), (0.3, FR1 + 0.52), (0.44, FR1 + 0.58), (0.47, FR1 + 0.63), (0.45, FR1 + 0.68), (0.0, FR1 + 0.68)]
    outline_loft(gorge, STONE)
    # ---- the sandstone plinth: one course of chunky, chipped blocks along the foot of the wall
    k = 0
    for i in range(n - 1):
        a, b_ = P[i], P[i + 1]
        if i in door_gap:
            continue
        L = np.linalg.norm(b_ - a)
        t = 0.0
        while t < L - 0.05:
            ln = min(L - t, 0.55 + hsh(k, 1, 511) * 0.55)
            mid = a + (b_ - a) * ((t + ln / 2) / L)
            h = 0.5 + hsh(k, 2, 511) * 0.12
            yaw = math.atan2(*(b_ - a)[[0, 2]]) - math.pi / 2
            ni = NI[i]
            block(mid + ni * 0.03 + [0, h / 2, 0], ln / 2 - 0.012, h / 2, 0.17, STONE, yaw=math.atan2(ni[0], ni[2]), c=0.05, jit=0.02, seed=k)
            t += ln
            k += 1
    # ---- the floor: worn flagstones inside, out through the door to the sand
    floor(P)
    sand_drifts(P, NI, arc, door_gap)
    gallery()
    door()
    roots()


def floor(P):
    xs = np.arange(-10.5, 10.51, 0.5)
    zs = np.arange(-10.5, 16.01, 0.5)

    def inside(x, z):
        phi = math.degrees(math.atan2(x, -z))
        r = math.hypot(x, z)
        if z > APO - 0.6 and abs(x) < 3.2:
            return True
        return r < wall_r(phi) + 0.6

    V = []
    for x in xs:
        for z in zs:
            y = n3(np.array([[x, 0, z]]), 0.9, 521)[0] * 0.012
            V.append((x, y, z))
    V = np.array(V)
    nz = len(zs)
    F, UV = [], []
    for i in range(len(xs) - 1):
        for j in range(nz - 1):
            cx, cz = (xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2
            if not inside(cx, cz):
                continue
            a, b, c, d = i * nz + j, (i + 1) * nz + j, (i + 1) * nz + j + 1, i * nz + j + 1
            # faces up: x then z gives -y, so go round the other way
            F.append((a, d, c, b))
            UV.append(tuple((V[q][0], -V[q][2]) for q in (a, d, c, b)))
    emit(V, F, UV, Mp('floor', 'rep'))


def sand_drifts(P, NI, arc, door_gap):
    """wind-blown sand banked against the foot of the walls (and out past the door)"""
    n = len(P)
    rows = 6
    V, F, UV = [], [], []
    for i in range(n):
        q = np.array([[arc[i] * 0.7, 0, 3.0]])
        hgt = 0.18 + 0.22 * (0.5 + 0.5 * n3(q, 2.2, 531)[0]) + (0.25 if abs(math.degrees(math.atan2(P[i][0], -P[i][2])) % 45 - 22.5) > 18 else 0)
        wid = 0.7 + 0.6 * (0.5 + 0.5 * n3(q, 1.7, 532)[0])
        if i in door_gap or (i - 1) in door_gap:
            hgt *= 0.15
            wid *= 0.4
        for j in range(rows):
            t = j / (rows - 1)
            yy = hgt * (1 - t) ** 1.8 + 0.005
            V.append(P[i] + NI[i] * (-0.05 + t * wid) + [0, yy, 0])
    V = np.array(V)
    for i in range(n - 1):
        for j in range(rows - 1):
            a, b, c, d = i * rows + j, (i + 1) * rows + j, (i + 1) * rows + j + 1, i * rows + j + 1
            F.append((a, d, c, b))
            UV.append(((arc[i], j * 0.25), (arc[i], (j + 1) * 0.25), (arc[i + 1], (j + 1) * 0.25), (arc[i + 1], j * 0.25)))
    emit(V, F, UV, Mp('adobe', 'strip', 'sand'))
    # a few low dunes across the doorway and outside
    for (x, z, rx, rz, h, sd) in ((-2.6, 11.5, 2.2, 1.6, 0.35, 1), (2.9, 12.6, 2.6, 2.0, 0.45, 2), (0.4, 14.5, 3.5, 1.8, 0.3, 3), (-1.6, 8.2, 0.9, 0.5, 0.08, 4)):
        def fn(U, Vv, x=x, z=z, rx=rx, rz=rz, h=h, sd=sd):
            a = U * 2 * math.pi
            rr = Vv
            px, pz = x + np.cos(a) * rr * rx, z + np.sin(a) * rr * rz
            q = np.stack([px, np.zeros_like(px), pz], -1).reshape(-1, 3)
            hh = h * np.clip(1 - rr ** 2, 0, 1) ** 1.3 * (1 + 0.25 * n3(q, 0.8, 533 + sd).reshape(px.shape)) + 0.004
            return np.stack([px, hh, pz], -1)
        sheet(20, 5, fn, Mp('adobe', 'strip', 'sand'), uvfn=lambda U, Vv, Pp: (Pp[..., 0], Pp[..., 2] * 0.3 % 1.5))


def column(ang, k):
    c = polar(ang, R_COL)
    with at(c, -math.radians(ang)):
        block((0, 0.09, 0), 0.4, 0.09, 0.4, STONE, c=0.05, jit=0.015, seed=600 + k)
        shaft = [(0.33, 0.18), (0.36, 0.3), (0.355, 0.45), (0.33, 0.7), (0.31, 1.2), (0.29, 1.8), (0.275, 2.35), (0.265, 2.56),
                 (0.285, 2.57), (0.285, 2.63), (0.27, 2.64), (0.285, 2.65), (0.285, 2.71), (0.27, 2.72), (0.285, 2.73), (0.285, 2.79), (0.265, 2.8),
                 (0.29, 2.86), (0.34, 2.96), (0.37, 3.06), (0.36, 3.16), (0.32, 3.24), (0.26, 3.3)]
        bands = {8, 9, 10, 11, 12, 13, 14, 15}

        def rfn(i, t):
            if i in bands:
                return np.ones_like(t)
            return 1 + 0.075 * np.abs(np.cos(4 * t))  # eight bundled stems
        lathe(shaft, STONE, n=24, jit=0.01, seed=610 + k, rfn=rfn, caps=(False, False))
        block((0, ARCH_Y - 0.05, 0), 0.34, 0.05, 0.34, STONE, c=0.03, jit=0.01, seed=620 + k)


def gallery():
    """papyrus columns, a hewn architrave, crooked vigas to the wall and a plank roof with gaps"""
    for k, a in enumerate(COLS):
        column(a, k)
    # the architrave: one beam a bay, ends lapped on the abacus, iron straps at the joints
    ring = COLS + [COLS[0] + 360]
    BY = ARCH_Y + 0.18
    for k in range(len(COLS)):
        a0, a1 = ring[k], ring[k + 1]
        p0, p1 = polar(a0, R_COL, BY), polar(a1, R_COL, BY)
        d = nrm(p1 - p0)
        pts = [p0 - d * 0.2, (p0 * 2 + p1) / 3 + [0, -0.015, 0], (p0 + p1 * 2) / 3 + [0, -0.02, 0], p1 + d * 0.2]
        timber(pts, 0.3, 0.36, W_('beam'), jit=0.012, seed=700 + k)
        # knee braces from each column to the beams either side
        cpos = polar(a0, R_COL, 0)
        for s in (-1, 1):
            q = polar(a0 + s * 9, R_COL, BY - 0.12)
            timber([cpos + [0, 2.75, 0] + (q - cpos) * [0.12, 0, 0.12], q], 0.13, 0.13, W_('beam'), jit=0.008, seed=720 + k * 2 + (s > 0))
    for k, a in enumerate(COLS):
        p = polar(a, R_COL, BY)
        t = polar(a + 90, 1.0)
        tt = nrm(t * [1, 0, 1])
        strap = [p - tt * 0.18, p, p + tt * 0.18]
        timber(strap, 0.33, 0.39, P_('iron'), c=0.02, jit=0.0, seed=740 + k, endmp=False, caps=(False, False))
    # the vigas: crooked round poles from over the architrave into the wall
    viga_top = BY + 0.18 + 0.08
    GAL = {}
    ang = -180.0 + 1.5
    k = 0
    while ang < 180:
        if abs(ang) > 171:
            ang += math.degrees(0.66 / R_COL)
            continue
        rw = wall_r(ang)
        p0 = polar(ang, R_COL - 0.35, viga_top - 0.02)
        p1 = polar(ang, rw + 0.25, viga_top + (rw + 0.25 - R_COL) * 0.3)
        P = [p0 + (p1 - p0) * t for t in np.linspace(0, 1, 5)]
        P = np.array(P)
        P[1:-1] += np.stack([n3(P[1:-1] + k, 0.6, 800 + j) for j in range(3)], 1) * 0.03
        tube(P, [0.085, 0.082, 0.08, 0.078, 0.076], W_('bark'), n=7, seed=810 + k, capmp=W_('end', (hsh(k, 1, 9) * 12, 0.2)))
        GAL[k] = ang
        ang += math.degrees(0.66 / R_COL)
        k += 1
    # the roof boards across the vigas, a few missing (the sun comes through in stripes)
    gaps = []
    rows = np.arange(R_COL - 0.32, 10.1, 0.235)
    kk = 0
    for ri, r in enumerate(rows):
        ang = -180.0 + hsh(ri, 1, 820) * 10
        while ang < 180:
            L = 2.0 + hsh(kk, 2, 821) * 1.2
            da = math.degrees(L / r)
            a1 = min(ang + da, 180.0)
            mid = (ang + a1) / 2
            if r < wall_r(mid) - 0.12 and r < wall_r(ang) and r < wall_r(a1):
                y = viga_top + 0.08 + 0.025 + (r - R_COL) * 0.3
                p0, p1 = polar(ang + 0.3, r, y), polar(a1 - 0.3, r, y)
                miss = hsh(kk, 3, 822) < 0.11 and ri > 0 and ri < len(rows) - 2
                if miss:
                    gaps.append((p0 + p1) / 2)
                else:
                    pts = [p0 + (p1 - p0) * t for t in np.linspace(0, 1, 4)]
                    pts = np.array(pts)
                    pts[1:-1, 1] += (hsh(kk, 4, 823) - 0.5) * 0.03
                    timber(pts, 0.225, 0.03, W_('board'), c=0.008, jit=0.006, seed=830 + kk)
            ang = a1
            kk += 1
    GAPS.extend(gaps)


GAPS = []


def door():
    """the gate: sandstone jambs through the wall, a lintel with a carved band, a gorge cornice, two
    plank leaves on iron straps standing open outward"""
    z0, z1 = APO, APO + WALL_T
    k = 0
    for s in (-1, 1):
        y = 0.0
        while y < DOOR_H - 0.05:
            h = min(DOOR_H - y, 0.55 + hsh(k, 1, 901) * 0.25)
            w = 0.5 + hsh(k, 2, 901) * 0.12
            block((s * (DOOR_W + w / 2 - 0.02), y + h / 2, (z0 + z1) / 2 - 0.06), w / 2, h / 2 - 0.006, (z1 - z0) / 2 + 0.08, STONE, c=0.04, jit=0.012, seed=910 + k)
            y += h
            k += 1
    # the lintel, its hall-side face cut with a band of signs
    V, F = cbox(DOOR_W + 0.62, 0.34, (z1 - z0) / 2 + 0.12, 0.05, 0.01, 931)
    ctr = np.array([0, DOOR_H + 0.34, (z0 + z1) / 2 - 0.08])
    front = [f for f in F if face_normal(V, f)[2] < -0.9 and max(abs(V[list(f)][:, 1])) > 0.2]
    rest = [f for f in F if f not in front]
    with at(ctr):
        emit(V, rest, boxuv(V, rest), STONE)
        emit(V, front, [tuple((-q[0] + 5.0, 0.5 - q[1]) for q in V[list(f)]) for f in front], Mp('frieze', 'strip', 'band'))
    # the door's own gorge cornice
    prof = [(0.0, 0), (0.06, 0.02), (0.05, 0.08), (0.1, 0.2), (0.22, 0.3), (0.36, 0.36), (0.38, 0.41), (0.0, 0.41)]
    xs = np.linspace(-DOOR_W - 0.75, DOOR_W + 0.75, 9)
    V = []
    for x in xs:
        for d, y in prof:
            V.append((x, DOOR_H + 0.68 + y, z0 - 0.2 - d))
    V = np.array(V)
    rows = len(prof)
    F, UV = [], []
    for i in range(len(xs) - 1):
        for j in range(rows - 1):
            a, b, c, d = i * rows + j, (i + 1) * rows + j, (i + 1) * rows + j + 1, i * rows + j + 1
            F.append((a, d, c, b))
            UV.append(tuple((V[q][0], V[q][1] - V[q][2]) for q in (a, d, c, b)))
    emit(V, F, UV, STONE)
    # the threshold stone
    block((0, 0.03, (z0 + z1) / 2), DOOR_W + 0.1, 0.05, (z1 - z0) / 2 + 0.1, STONE, c=0.03, jit=0.01, seed=940)
    # two leaves, open outward
    for s in (-1, 1):
        hinge = np.array([s * (DOOR_W - 0.05), 0.04, z1 + 0.02])
        with at(hinge, s * math.radians(-72)):
            for b in range(6):
                x = -s * (0.11 + b * 0.212)
                pts = [(x, 0.0, 0.0), (x + 0.004 * s, 1.55, 0.004), (x, 3.12 - (0.04 if b % 2 else 0.0), 0.0)]
                timber(pts, 0.06, 0.205, W_('board'), c=0.01, jit=0.006, seed=950 + b + (s > 0) * 10)
            for y in (0.45, 1.6, 2.75):
                pts = [(-s * 0.02, y, 0.045), (-s * 0.65, y + 0.005, 0.046), (-s * 1.27, y, 0.045)]
                timber(pts, 0.012, 0.08, P_('blackiron'), c=0.004, jit=0.002, seed=970 + int(y * 10), endmp=False)
            # a ring pull
            P = np.array([(-s * 1.1 + 0.07 * math.cos(t), 1.25 + 0.07 * math.sin(t) - 0.07, 0.07) for t in np.linspace(0, 2 * math.pi, 11)])
            tube(P, 0.011, P_('blackiron'), n=5, caps=(False, False))


def roots():
    """the acacia's roots, come over the back wall from the tree on Gobi's shell"""
    rng = np.random.default_rng(951)
    for k, ang in enumerate([-24, -17, -9, 6, 13, 21, 34]):
        n_ = nrm(-polar(ang, 1.0) * [1, 0, 1])
        base = polar(ang, wall_r(ang))
        top = base + [0, 6.45, 0] - n_ * 0.25
        pts = [top + n_ * 0.05, base + [0, 6.2, 0] + n_ * 0.5]
        y = 6.0
        d = 0.5
        L = 1.6 + rng.random() * 2.2
        while y > 6.0 - L:
            y -= 0.35
            d = 0.52 if y > FR1 + 0.3 else (0.38 if y > FR1 - 0.1 else 0.12)
            pts.append(base + [0, y, 0] + n_ * (d + rng.random() * 0.05) + polar(ang + 90, 1) * (rng.random() - 0.5) * 0.25)
        P = np.array(pts)
        r = np.linspace(0.07 + rng.random() * 0.03, 0.012, len(P))
        tube(P, r, W_('bark'), n=6, seed=960 + k, caps=(True, False))
        # rootlets
        for j in range(2, len(P) - 1, 2):
            q0 = P[j]
            q = [q0, q0 + [rng.random() * 0.3 - 0.15, -0.3, 0] + n_ * 0.06, q0 + [rng.random() * 0.4 - 0.2, -0.7 - rng.random() * 0.4, 0] + n_ * 0.08]
            tube(np.array(q), [r[j] * 0.5, r[j] * 0.3, 0.006], W_('bark'), n=5, seed=980 + k * 10 + j, caps=(False, False))


# ------------------------------------------------------------------------------- sky: sails, ropes, lamps
def wall_point(ang, d=0.0, y=0.0):
    """a point on the inner wall face toward angle ang, d metres in from it"""
    r = wall_r(ang)
    return polar(ang, r - d, y)


def sail(corners, n, sag, seed, tears=()):
    """a torn canvas shade sail between three corners: curved, ragged hems, a sag and a billow"""
    A, B, C = (np.asarray(c, float) for c in corners)
    idx = {}
    V, UVm = [], []
    e1, e2 = nrm(B - A), None
    nn = nrm(np.cross(B - A, C - A))
    e2 = nrm(np.cross(nn, e1))
    for i in range(n + 1):
        for j in range(n + 1 - i):
            b, c = i / n, j / n
            a = 1 - b - c
            p = A + (B - A) * b + (C - A) * c
            p = p + [0, -sag * 27 * a * b * c, 0]
            p = p + [0, n3(p[None], 1.8, seed)[0] * 0.12 * max(0.0, 27 * a * b * c) ** 0.5, 0]
            for (tc, tr) in tears:
                dd = np.linalg.norm((p - tc) * [1, 0, 1])
                if dd < tr * 1.8:
                    p = p + [0, -0.25 * (1 - dd / (tr * 1.8)) ** 2, 0]
            idx[(i, j)] = len(V)
            V.append(p)
            q = p - A
            UVm.append((float(q @ e1), float(q @ e2)))
    V = np.array(V)
    for (tc, tr) in tears:  # where the light comes through: the cloth's height over the hole
        near = np.linalg.norm((V - tc) * [1, 0, 1], axis=1) < tr * 1.3
        TEARS.append((np.array([tc[0], V[near, 1].mean(), tc[2]]), tr))
    F, UV = [], []

    def ok(i, j, k):
        b = np.mean([q[0] for q in (i, j, k)]) / n
        c = np.mean([q[1] for q in (i, j, k)]) / n
        a = 1 - b - c
        for (u, t) in ((a, c / max(1e-6, b + c)), (b, a / max(1e-6, a + c)), (c, b / max(1e-6, a + b))):
            rag = 0.02 * (0.5 + 0.5 * math.sin(t * 37 + seed) * math.cos(t * 13 + seed * 2))
            if u < 0.075 * math.sin(math.pi * t) + rag:
                return False
        p = (V[idx[i]] + V[idx[j]] + V[idx[k]]) / 3
        for (tc, tr) in tears:
            ang = math.atan2(p[2] - tc[2], p[0] - tc[0])
            if np.linalg.norm((p - tc) * [1, 0, 1]) < tr * (0.75 + 0.35 * math.sin(ang * 5 + seed)):
                return False
        return True
    for i in range(n):
        for j in range(n - i):
            tri = [(i, j), (i + 1, j), (i, j + 1)]
            if ok(*tri):
                F.append(tuple(idx[q] for q in tri))
                UV.append(tuple(UVm[idx[q]] for q in tri))
            if j < n - i - 1:
                tri = [(i + 1, j), (i + 1, j + 1), (i, j + 1)]
                if ok(*tri):
                    F.append(tuple(idx[q] for q in tri))
                    UV.append(tuple(UVm[idx[q]] for q in tri))
    emit(V, F, UV, C_('canvas', (hsh(seed, 1, 3) * 6, 0.1)))


def sky():
    # the sail poles on the parapet, a rope from each pole top to its sail corner
    S1 = [(-150, 7.15), (-62, 7.35), (8, 7.0)]
    S2 = [(38, 7.25), (114, 7.0), (166, 7.3)]
    corners = []
    for k, (ang, y) in enumerate(S1 + S2):
        base = wall_point(ang, -0.25, 5.95)
        top = wall_point(ang, 0.25, y + 0.45)
        timber([base, (base + top) / 2 + [0.02, 0, 0.0], top], 0.14, 0.14, W_('beam'), jit=0.01, seed=1000 + k)
        corner = wall_point(ang, 1.05, y)
        rope(top - [0, 0.08, 0], corner, 0.08, 0.02, 8, 5, 1010 + k)
        # the lashing round the pole top
        hel = np.array([top + [0.09 * math.cos(t), -0.12 - t * 0.012, 0.09 * math.sin(t)] for t in np.linspace(0, 6 * math.pi, 24)])
        tube(hel, 0.016, C_('rope'), n=4, caps=(False, False))
        corners.append(corner)
    t1 = [(np.array([-4.6, 0, -1.6]), 0.55)]
    t2 = [(np.array([5.2, 0, 2.6]), 0.45)]
    sail(corners[0:3], 30, 1.05, 1101, t1)
    sail(corners[3:6], 30, 0.95, 1102, t2)
    # the lamp ropes across the court, and the lamps
    lamps = [(-28, 28), (-84, 84), (-140, 140)]
    li = 0
    for k, (a0, a1) in enumerate(lamps):
        p0, p1 = polar(a0, 3.8), polar(a1, 3.8)
        z = (p0[2] + p1[2]) / 2
        xw = APO if abs(z) < APO * math.tan(math.radians(22.5)) else APO * math.sqrt(2) - abs(z)
        A = np.array([-xw + 0.45, 6.06, z])
        B = np.array([xw - 0.45, 6.06, z])
        sag = 0.55
        P = rope(A, B, sag, 0.02, 24, 5, 1200 + k)
        for ring_end in (A, B):
            P2 = np.array([ring_end + [0.0, -0.05 * math.cos(t) - 0.02, 0.05 * math.sin(t)] for t in np.linspace(0, 2 * math.pi, 9)])
            tube(P2, 0.008, P_('blackiron'), n=4, caps=(False, False))
        for pp in (p0, p1):
            t = (pp[0] - A[0]) / (B[0] - A[0])
            hook = np.array([pp[0], A[1] - sag * 4 * t * (1 - t) - 0.02, z])
            lamp(li, hook, 1.35 + 0.25 * hsh(li, 1, 1210))
            li += 1


TEARS = []


def lamp(i, hook, chain):
    """a pierced brass lantern on a twisted chain, its cage open on alternate sides so the little oil flame
    inside shows: its node is the hook (it swings from there)"""
    with obj('lamp_%d' % i, None, hook):
        P = np.array([(0, -t, 0) for t in np.linspace(0, chain, 8)])
        tube(P, 0.011, P_('blackiron'), n=4, caps=(False, False), twist=18.0)
        loop = np.array([(0.035 * math.sin(t), -0.035 + 0.035 * math.cos(t), 0) for t in np.linspace(0, 2 * math.pi, 9)])
        tube(loop, 0.008, P_('blackiron'), n=4, caps=(False, False))
        y0 = -chain
        cap = [(0.004, y0 + 0.02), (0.018, y0 - 0.01), (0.012, y0 - 0.04), (0.03, y0 - 0.07), (0.085, y0 - 0.13), (0.14, y0 - 0.2), (0.175, y0 - 0.25), (0.19, y0 - 0.27), (0.17, y0 - 0.28)]
        lathe(cap, P_('brass'), n=8, caps=(False, True))
        # a pierced collar under the cap, then the cage: pierced panels between the ribs, every other one open
        lathe([(0.165, y0 - 0.28), (0.18, y0 - 0.31), (0.19, y0 - 0.34)], P_('lampglass', 1.4), n=8, caps=(False, False))
        prof = [(0.19, y0 - 0.34), (0.2, y0 - 0.44), (0.19, y0 - 0.52), (0.165, y0 - 0.58)]
        for k in range(0, 8, 2):
            a0, a1 = k / 8 * 2 * math.pi, (k + 1) / 8 * 2 * math.pi
            V = np.array([(r * math.cos(a), y, -r * math.sin(a)) for r, y in prof for a in (a0, a1)])
            out, inn, uo, ui = [], [], [], []
            vm = 0.0
            for j in range(len(prof) - 1):
                f = (2 * j, 2 * j + 1, 2 * j + 3, 2 * j + 2)
                am = (a0 + a1) / 2
                if np.dot(face_normal(V, f), (math.cos(am), 0, -math.sin(am))) < 0:
                    f = f[::-1]
                dv = float(np.linalg.norm(V[2 * j + 2] - V[2 * j]))
                w0, w1 = float(np.linalg.norm(V[2 * j + 1] - V[2 * j])), float(np.linalg.norm(V[2 * j + 3] - V[2 * j + 2]))
                uvd = {2 * j: (0.0, vm), 2 * j + 1: (w0, vm), 2 * j + 2: (0.0, vm + dv), 2 * j + 3: (w1, vm + dv)}
                out.append(f)
                uo.append(tuple(uvd[q] for q in f))
                inn.append(f[::-1])
                ui.append(tuple(uvd[q] for q in f[::-1]))
                vm += dv
            emit(V, out, uo, P_('lampglass', 1.4))
            emit(V, inn, ui, P_('lampglass', 1.4))
        foot = [(0.17, y0 - 0.58), (0.175, y0 - 0.6), (0.12, y0 - 0.66), (0.06, y0 - 0.71), (0.025, y0 - 0.74), (0.03, y0 - 0.78), (0.012, y0 - 0.83), (0.0, y0 - 0.86)]
        lathe(foot, P_('brass'), n=8, caps=(True, False))
        for k in range(8):  # the frame's ribs at the facet edges
            a = k / 8 * 2 * math.pi
            rib = np.array([(r * math.cos(a), y, -r * math.sin(a)) for r, y in ((0.172, y0 - 0.28), (0.198, y0 - 0.34), (0.207, y0 - 0.44), (0.198, y0 - 0.52), (0.172, y0 - 0.58))])
            tube(rib, 0.008, P_('brass'), n=4, caps=(False, False))
        # inside: a little brass oil cup, its wick and its flame
        lathe([(0.0, 0.0), (0.04, 0.003), (0.048, 0.022), (0.05, 0.03), (0.04, 0.034), (0.012, 0.03), (0.0, 0.03)], P_('brass'), n=8, c=(0, y0 - 0.58, 0), caps=(False, False))
        tube(np.array([(0, y0 - 0.552, 0), (0.002, y0 - 0.538, 0)]), 0.004, P_('blackiron'), n=4, caps=(False, True))
        lathe([(0.0, 0.0), (0.012, 0.01), (0.019, 0.028), (0.017, 0.048), (0.01, 0.068), (0.004, 0.082), (0.0, 0.09)], P_('flame'), n=8, c=(0, y0 - 0.54, 0), caps=(False, False))
    empty('lampflame_%d' % i, 'lamp_%d' % i, (0, -chain - 0.5, 0))


def brazier(k, pos):
    with at(pos, hsh(k, 1, 1300) * 6):
        bowl = [(0.05, 0.74), (0.16, 0.77), (0.27, 0.84), (0.33, 0.93), (0.35, 1.0), (0.335, 1.02), (0.31, 0.99), (0.26, 0.92), (0.15, 0.86), (0.0, 0.84)]
        lathe(bowl, P_('blackiron'), n=14, jit=0.006, seed=1310 + k, caps=(False, False))
        coals = [(0.3, 0.97), (0.26, 1.0), (0.18, 1.03), (0.08, 1.05), (0.0, 1.055)]
        lathe(coals, P_('coals'), n=12, jit=0.02, seed=1320 + k, caps=(False, False))
        for j in range(3):
            a = j / 3 * 2 * math.pi + 0.3
            d = np.array([math.cos(a), 0, -math.sin(a)])
            P = [d * 0.2 + [0, 0.82, 0], d * 0.3 + [0, 0.55, 0], d * 0.36 + [0, 0.25, 0], d * 0.42 + [0, 0.05, 0], d * 0.5 + [0, 0.02, 0], d * 0.52 + [0, 0.07, 0]]
            tube(np.array(P), [0.022, 0.02, 0.018, 0.017, 0.016, 0.014], P_('blackiron'), n=5, seed=1330 + j)
        ring = np.array([(0.27 * math.cos(t), 0.5, -0.27 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 13)])
        tube(ring, 0.012, P_('blackiron'), n=4, caps=(False, False))
    empty('fire_%d' % k, None, (pos[0], 1.07, pos[2]))


# ------------------------------------------------------------------------------- small things
GLASS = ['glass_green', 'glass_amber', 'glass_blue', 'glass_red', 'glass_violet', 'glass_clear', 'glass_dark']


def bottle(p, h, seed, glass=None, kind=None):
    rng = np.random.default_rng(seed)
    g = glass or GLASS[int(rng.integers(len(GLASS)))]
    kind = int(rng.integers(5)) if kind is None else kind
    r = h * (0.22 + rng.random() * 0.12)
    with at(p, rng.random() * 6):
        if kind == 0:  # a round-bellied flask
            prof = [(r * 0.5, 0), (r * 0.95, h * 0.08), (r * 1.1, h * 0.3), (r * 0.9, h * 0.55), (r * 0.35, h * 0.7), (r * 0.25, h * 0.9), (r * 0.3, h * 0.94)]
        elif kind == 1:  # a tall shouldered bottle
            prof = [(r * 0.8, 0), (r * 0.85, h * 0.05), (r * 0.85, h * 0.6), (r * 0.6, h * 0.7), (r * 0.25, h * 0.78), (r * 0.22, h * 0.93), (r * 0.28, h * 0.96)]
        elif kind == 2:  # a squat jar
            prof = [(r * 0.9, 0), (r * 1.1, h * 0.1), (r * 1.15, h * 0.5), (r * 1.0, h * 0.75), (r * 0.8, h * 0.82), (r * 0.82, h * 0.9)]
        elif kind == 3:  # a gourd
            prof = [(r * 0.6, 0), (r * 1.0, h * 0.12), (r * 1.05, h * 0.3), (r * 0.6, h * 0.48), (r * 0.75, h * 0.62), (r * 0.5, h * 0.78), (r * 0.2, h * 0.88), (r * 0.24, h * 0.93)]
        else:  # a slim vial
            prof = [(r * 0.45, 0), (r * 0.5, h * 0.05), (r * 0.5, h * 0.8), (r * 0.35, h * 0.86), (r * 0.38, h * 0.92)]
        lathe(prof, P_(g), n=10 if kind != 1 else 8, caps=(True, False), jit=0.002, seed=seed)
        top = prof[-1]
        if kind == 2:
            lathe([(top[0] * 1.05, top[1]), (top[0] * 1.08, top[1] + h * 0.04), (top[0] * 0.5, top[1] + h * 0.1), (r * 0.15, top[1] + h * 0.15), (0.0, top[1] + h * 0.17)],
                  P_('bisque' if rng.random() < 0.5 else 'woodfine'), n=10, caps=(False, False))
        else:
            lathe([(top[0] * 0.9, top[1] - h * 0.02), (top[0] * 1.0, top[1] + h * 0.06), (top[0] * 0.8, top[1] + h * 0.1), (0.0, top[1] + h * 0.1)],
                  P_('woodfine' if rng.random() < 0.6 else 'cloth_red'), n=6, caps=(True, False))


def jar(p, h, r, mat, seed, lid=True, handles=False):
    rng = np.random.default_rng(seed)
    with at(p, rng.random() * 6):
        prof = [(r * 0.6, 0), (r * 0.85, h * 0.05), (r * 1.0, h * 0.35), (r * 0.95, h * 0.6), (r * 0.7, h * 0.8), (r * 0.55, h * 0.88), (r * 0.6, h * 0.94), (r * 0.55, h)]
        lathe(prof, P_(mat), n=12, jit=0.004, seed=seed, caps=(True, not lid))
        if lid:
            lathe([(r * 0.62, h), (r * 0.66, h + h * 0.04), (r * 0.5, h + h * 0.1), (r * 0.2, h + h * 0.14), (r * 0.12, h + h * 0.2), (0.0, h + h * 0.22)], P_(mat), n=12, caps=(False, False))
        if handles:
            for s in (-1, 1):
                P = np.array([(s * r * 0.62, h * 0.82, 0), (s * r * 1.05, h * 0.85, 0), (s * r * 1.08, h * 0.65, 0), (s * r * 0.95, h * 0.5, 0)])
                tube(P, r * 0.08, P_(mat), n=5, caps=(False, False))


def amphora(p, h, seed, mat='terracotta', lean=0.0):
    r = h * 0.2
    with at(p, hsh(seed, 1, 1) * 6, roll=lean):
        prof = [(r * 0.12, 0), (r * 0.3, h * 0.06), (r * 0.7, h * 0.2), (r * 1.0, h * 0.45), (r * 0.95, h * 0.62), (r * 0.7, h * 0.72), (r * 0.36, h * 0.78), (r * 0.3, h * 0.92),
                (r * 0.38, h * 0.95), (r * 0.36, h * 0.99), (r * 0.28, h)]
        lathe(prof, P_(mat), n=12, jit=0.005, seed=seed, caps=(True, False))
        for s in (-1, 1):
            P = np.array([(s * r * 0.33, h * 0.88, 0), (s * r * 0.75, h * 0.9, 0), (s * r * 0.8, h * 0.8, 0), (s * r * 0.6, h * 0.7, 0)])
            tube(P, r * 0.09, P_(mat), n=5, caps=(False, False))


def barrel(p, h, r, seed, yaw=0.0, lid=True):
    with at(p, yaw):
        prof = [(r * 0.86, 0), (r * 0.94, h * 0.15), (r * 1.0, h * 0.5), (r * 0.94, h * 0.85), (r * 0.86, h)]
        lathe(prof, W_('board', (hsh(seed, 1, 2) * 5, 0)), n=14, jit=0.004, seed=seed, caps=(True, False), swap=True)
        if lid:
            lathe([(r * 0.86, h - 0.03), (r * 0.8, h - 0.025), (0.0, h - 0.025)], W_('plank'), n=14, caps=(False, False))
        for yy in (0.08, 0.3, 0.7, 0.92):
            rr = np.interp(yy * h, [q[1] for q in prof], [q[0] for q in prof]) + 0.006
            lathe([(rr, yy * h - 0.025), (rr + 0.004, yy * h), (rr, yy * h + 0.025)], P_('iron'), n=14, caps=(False, False))


def crate(p, sx, sy, sz, seed, yaw=0.0):
    with at(p, yaw):
        V, F = cbox(sx / 2 - 0.02, sy / 2 - 0.01, sz / 2 - 0.02, 0.012, 0.004, seed)
        V = V + [0, sy / 2, 0]
        emit(V, F, boxuv(V, F), W_('plank', (hsh(seed, 1, 4) * 8, hsh(seed, 2, 4) * 0.6)))
        for sx_ in (-1, 1):
            for sz_ in (-1, 1):
                x, z = sx_ * (sx / 2 - 0.025), sz_ * (sz / 2 - 0.025)
                timber([(x, 0.0, z), (x, sy, z)], 0.055, 0.055, W_('beam'), c=0.012, jit=0.004, seed=seed * 7 + sx_ + sz_ * 3)
        for sz_ in (-1, 1):
            z = sz_ * (sz / 2 + 0.005)
            timber([(-sx / 2 + 0.05, 0.05, z), (sx / 2 - 0.05, sy - 0.05, z)], 0.025, 0.07, W_('board'), c=0.008, jit=0.003, seed=seed * 11 + sz_)


def sack(p, seed, s=1.0, yaw=0.0, mat='burlap'):
    rng = np.random.default_rng(seed)
    with at(p, yaw, roll=(rng.random() - 0.5) * 0.25):
        prof = [(0.0, 0.0), (0.2 * s, 0.015 * s), (0.27 * s, 0.1 * s), (0.28 * s, 0.24 * s), (0.25 * s, 0.38 * s), (0.18 * s, 0.48 * s), (0.08 * s, 0.54 * s),
                (0.05 * s, 0.58 * s), (0.09 * s, 0.64 * s), (0.06 * s, 0.68 * s), (0.0, 0.69 * s)]
        lathe(prof, C_(mat), n=12, jit=0.028 * s, seed=seed, caps=(False, False), rfn=lambda i, t: 1 + 0.12 * np.cos(2 * t + seed) * (i < 6))
        tie = np.array([(0.058 * s * math.cos(t), 0.565 * s, -0.058 * s * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 9)])
        tube(tie, 0.012 * s, C_('rope'), n=4, caps=(False, False))


def rope_coil(p, r=0.25, turns=5, seed=0):
    P = []
    for k in range(turns * 14 + 1):
        t = k / 14 * 2 * math.pi
        rr = r * (0.45 + 0.55 * k / (turns * 14))
        P.append((rr * math.cos(t), 0.03 + 0.03 * (k // 14) * 0.25 + 0.01 * math.sin(t * 3), -rr * math.sin(t)))
    with at(p, hsh(seed, 1, 6) * 6):
        tube(np.array(P), 0.028, C_('rope'), n=5, caps=(True, True), twist=float(turns * 6))


def basket(p, r, h, seed, fill=None):
    with at(p, hsh(seed, 1, 7) * 6):
        prof = [(r * 0.75, 0), (r * 0.9, h * 0.1), (r, h * 0.8), (r * 1.06, h), (r * 0.97, h * 1.02), (r * 0.93, h * 0.9)]
        lathe(prof, P_('wicker'), n=14, jit=0.004, seed=seed, caps=(True, False))
        if fill:
            lathe([(r * 0.94, h * 0.85), (r * 0.8, h * 0.98), (r * 0.5, h * 1.06), (0.0, h * 1.1)], fill, n=12, jit=0.012, seed=seed + 1, caps=(False, False))


def rolled_rug(p, L, r, yaw, seed, pitch=0.0):
    with at(p, yaw, pitch=pitch):
        prof = [(r * 0.9, -L / 2), (r, -L / 2 + 0.04), (r * 1.02, 0), (r, L / 2 - 0.04), (r * 0.9, L / 2)]
        with at((0, 0, 0), 0, roll=math.pi / 2):
            lathe(prof, C_('kilim', (hsh(seed, 1, 8) * 6, 0.3)), n=10, jit=0.004, seed=seed, swap=True)


def candle(p, h=0.12, r=0.022, seed=0, holder=True):
    with at(p):
        if holder:
            lathe([(0.0, 0.0), (0.05, 0.002), (0.055, 0.012), (0.02, 0.02), (0.018, 0.04), (0.03, 0.05), (0.03, 0.056)], P_('brass'), n=8, caps=(False, False))
            y0 = 0.05
        else:
            y0 = 0.0
        lathe([(r, y0), (r * 1.05, y0 + h * 0.5), (r * 0.95, y0 + h), (r * 0.7, y0 + h * 1.02)], P_('wax'), n=8, jit=0.002, seed=seed, caps=(True, True))
        lathe([(0.0, y0 + h), (0.008, y0 + h + 0.012), (0.009, y0 + h + 0.024), (0.004, y0 + h + 0.04), (0.0, y0 + h + 0.05)], P_('flame'), n=6, caps=(False, False))


def book_row(p, L, h, d, seed):
    """books on a shelf: a run of spines with a few leaning"""
    V, F = cbox(L / 2, h / 2, d / 2, 0.004, 0.002, seed)
    V = V + [0, h / 2, 0]
    with at(p):
        front = [f for f in F if face_normal(V, f)[2] > 0.9]
        rest = [f for f in F if f not in front]
        emit(V, front, [tuple((q[0] + L / 2, q[1]) for q in V[list(f)]) for f in front], P_('books', 0.6))
        emit(V, rest, boxuv(V, rest), P_('paper'))


def scroll(p, L, r, yaw, seed):
    with at(p, yaw, roll=math.pi / 2):
        lathe([(r * 0.7, -L / 2 - 0.02), (r * 0.75, -L / 2), (r, -L / 2 + 0.01), (r, L / 2 - 0.01), (r * 0.75, L / 2), (r * 0.7, L / 2 + 0.02)], P_('paper'), n=8, seed=seed, caps=(True, True))


def skull(p, s, yaw, seed):
    """a small animal skull: a long, sculpted snout, brow, cheekbones, sockets cut in"""
    with at(p, yaw):
        def rfn(i, t):
            sock = 1 - 0.18 * np.exp(-((t - 0.9) ** 2) / 0.06) * (i in (5, 6)) - 0.18 * np.exp(-((t - 2.25) ** 2) / 0.06) * (i in (5, 6))
            return sock * (1 + 0.1 * np.cos(2 * t))
        prof = [(0.0, -0.22 * s), (0.035 * s, -0.21 * s), (0.05 * s, -0.15 * s), (0.055 * s, -0.08 * s), (0.065 * s, -0.02 * s), (0.08 * s, 0.03 * s), (0.085 * s, 0.07 * s),
                (0.08 * s, 0.1 * s), (0.06 * s, 0.13 * s), (0.0, 0.14 * s)]
        with at((0, 0.06 * s, 0), 0, pitch=math.pi / 2 - 0.15):
            lathe(prof, P_('bone'), n=10, jit=0.004 * s, seed=seed, rfn=rfn, caps=(False, False))
        for sd in (-1, 1):
            P = np.array([(sd * 0.06 * s, 0.1 * s, -0.08 * s), (sd * 0.17 * s, 0.13 * s, -0.1 * s), (sd * 0.26 * s, 0.2 * s, -0.06 * s), (sd * 0.3 * s, 0.3 * s, -0.04 * s)])
            tube(P, [0.024 * s, 0.02 * s, 0.014 * s, 0.004 * s], P_('ivory'), n=6, caps=(True, False))


def shelf_goods(x0, x1, y, z, depth, seed, kinds=('bottle', 'jar', 'book', 'box', 'scroll'), hmax=0.36):
    rng = np.random.default_rng(seed)
    x = x0 + 0.04
    while x < x1 - 0.08:
        k = kinds[int(rng.integers(len(kinds)))]
        zz = z + (rng.random() - 0.5) * depth * 0.3
        if k == 'bottle':
            h = min(hmax, 0.14 + rng.random() * 0.16)
            bottle((x + 0.04, y, zz), h, int(rng.integers(1 << 30)))
            x += h * 0.45 + 0.03
        elif k == 'jar':
            h = min(hmax, 0.12 + rng.random() * 0.12)
            jar((x + 0.06, y, zz), h, h * 0.42, ['bisque', 'faience', 'terracotta'][int(rng.integers(3))], int(rng.integers(1 << 30)))
            x += h * 0.95 + 0.03
        elif k == 'book':
            L = 0.18 + rng.random() * 0.3
            book_row((x + L / 2, y, z), L, min(hmax, 0.2 + rng.random() * 0.08), depth * 0.6, int(rng.integers(1 << 30)))
            x += L + 0.03
        elif k == 'box':
            w = 0.12 + rng.random() * 0.1
            hh = 0.06 + rng.random() * 0.08
            V, F = cbox(w / 2, hh / 2, w * 0.4, 0.008, 0.002, int(rng.integers(1 << 30)))
            with at((x + w / 2, y + hh / 2, zz), (rng.random() - 0.5) * 0.4):
                emit(V, F, boxuv(V, F), P_(['woodfine', 'wooddark', 'leather', 'brass'][int(rng.integers(4))]))
            x += w + 0.03
        elif k == 'scroll':
            scroll((x + 0.03, y + 0.03, zz), depth * 0.7, 0.03, math.pi / 2 + (rng.random() - 0.5) * 0.3, int(rng.integers(1 << 30)))
            x += 0.08
        elif k == 'skull':
            skull((x + 0.1, y, zz), 0.7, (rng.random() - 0.5), int(rng.integers(1 << 30)))
            x += 0.22
        elif k == 'candle':
            candle((x + 0.04, y, zz), 0.08 + rng.random() * 0.08, 0.018, int(rng.integers(1 << 30)))
            x += 0.1



# ------------------------------------------------------------------------------- the stalls
def prism(P, prof, mp, capmp=None, jit=0.0, seed=0, up=(0, 1, 0), scale=None):
    """a profile (CCW in the path's N, B plane) swept along a path, its ends capped"""
    P = np.asarray(P, float)
    rings, T, N, B = sweep(P, np.asarray(prof, float), up, scale, jit, seed, 0.2)
    V, F, UV, c0, c1 = loft(rings)
    emit(V, F, UV, mp)
    for cap, o, n_, b_ in ((c0, P[0], N[0], B[0]), (c1, P[-1], N[-1], B[-1])):
        emit(V, [cap], [planar(V, cap, o, n_, b_)], capmp or mp)
    return V


def ring_path(c, r, n, axis='z', ph=0.0):
    """a closed circle of points (the first repeated at the end) round an axis"""
    t = np.linspace(0, 2 * math.pi, n + 1) + ph
    a, b = np.cos(t) * r, np.sin(t) * r
    z0 = np.zeros_like(t)
    P = {'z': np.stack([a, b, z0], 1), 'y': np.stack([a, z0, b], 1), 'x': np.stack([z0, a, b], 1)}[axis]
    return P + np.asarray(c, float)


def post(x, z, h, seed, w=0.13, lean=(0.0, 0.0), mp=None):
    """a hewn post on a chipped stone pad, a rope lashing under its head"""
    block((x, 0.05, z), 0.12, 0.05, 0.12, STONE, c=0.03, jit=0.012, seed=seed)
    top = (x + lean[0], h, z + lean[1])
    timber([(x, 0.09, z), (x + lean[0] * 0.5, h * 0.5, z + lean[1] * 0.5), top], w, w, mp or W_('beam'), jit=0.008, seed=seed + 1)
    hel = np.array([(x + lean[0] * 0.9 + 0.085 * math.cos(t), h * 0.9 - 0.2 + t * 0.006, z + lean[1] * 0.9 + 0.085 * math.sin(t)) for t in np.linspace(0, 8 * math.pi, 30)])
    tube(hel, 0.013, C_('rope'), n=4, caps=(False, False))


def awning(hw, zb, zf, hb, hf, strip, seed, over=0.3, sag=0.08, scallop=0.375):
    """a slanted, sagging striped awning over the beams, a scalloped braid valance with tassels"""
    x0, x1 = -hw - 0.16, hw + 0.16
    z0, z1 = zb - 0.1, zf + over

    def yat(x, z):
        t = np.clip((z - zb) / (zf - zb), 0, 1)
        y = hb + 0.18 + (hf - hb) * t
        y = y - np.sin(np.pi * t) * sag * (1 - 0.55 * (x / hw) ** 2)
        y = y - np.clip(z - zf, 0, None) ** 1.4 * 0.35
        return y + 0.012 * np.sin(x * 7.3 + seed) * np.sin(np.pi * t)

    def fn(U, V):
        x = x0 + U * (x1 - x0)
        z = z0 + V * (z1 - z0)
        return np.stack([x, yat(x, z), z], -1)
    sheet(20, 10, fn, C_(strip), uvfn=lambda U, V, P: (P[..., 0] - x0, 0.1 + (P[..., 2] - z0) * 1.02), flip=True)

    def drop(x):
        ph = ((x - x0) % scallop) / scallop
        return 0.13 + np.sin(ph * np.pi) * 0.09

    def fv(U, V):
        x = x0 + U * (x1 - x0)
        y = yat(x, np.full_like(x, z1)) + 0.01 - V * drop(x)
        z = z1 + 0.008 * np.sin(x * 11) + V * 0.015
        return np.stack([x, y, z], -1)
    sheet(int(round((x1 - x0) / scallop)) * 6, 3, fv, C_(strip), uvfn=lambda U, V, P: (P[..., 0] - x0, 2.27 - (1 - V) * drop(P[..., 0])), flip=True)
    for k in range(int((x1 - x0) / scallop)):
        x = x0 + (k + 0.5) * scallop
        y = float(yat(np.array([x]), np.array([z1]))[0]) + 0.01 - 0.22
        lathe([(0.0, -0.09), (0.022, -0.085), (0.028, -0.07), (0.018, -0.02), (0.012, 0.02), (0.0, 0.03)], P_('gilt_wood'), n=6, c=(x, y, z1 + 0.012), caps=(False, False))
    return yat


def signboard(idx, c, w, h, hang):
    """a carved board, its name gilt in the cut, hung on two chains (hang: their length up)"""
    pts = np.array([(q[0], q[1], 0.0) for q in chamfer_rect(w / 2, h / 2, 0.05)])
    pts[:, :2] += np.stack([n3(pts + idx, 0.3, 1400 + idx), n3(pts + idx, 0.3, 1410 + idx)], 1) * 0.008
    t = 0.045
    m = len(pts)
    V = np.concatenate([pts + [0, 0, t / 2], pts + [0, 0, -t / 2]])
    with at(c):
        front = tuple(range(m))  # counter-clockwise seen from +z
        emit(V, [front], [tuple(((V[i][0] + w / 2) / w, (h / 2 - V[i][1]) / h) for i in front)], Mp('props', 'uniq', 'sign_%d' % idx))
        back = tuple(m + i for i in reversed(range(m)))
        emit(V, [back], [tuple((V[i][0], V[i][1]) for i in back)], W_('dark'))
        F, UV = [], []
        L = 0.0
        for i in range(m):
            j = (i + 1) % m
            ln = float(np.linalg.norm(V[j] - V[i]))
            F.append((i, m + i, m + j, j))
            UV.append(((L, 0.0), (L, t), (L + ln, t), (L + ln, 0.0)))
            L += ln
        emit(V, F, UV, W_('dark'))
        for sx in ((-1, 1) if hang > 0 else ()):
            x = sx * (w / 2 - 0.14)
            P = np.array([(x, h / 2 - 0.02, 0.0), (x + sx * 0.01, h / 2 + hang * 0.5, 0.004), (x, h / 2 + hang, 0.0)])
            tube(P, 0.009, P_('blackiron'), n=4, caps=(False, False), twist=14.0)
            eye = ring_path((x, h / 2 - 0.035, 0), 0.022, 8, 'x')
            tube(eye, 0.006, P_('blackiron'), n=4, caps=(False, False))


def booth(hw, zb, zf, hb, hf, strip, seed, tin=False, sign=None, mp=None):
    """four posts, a beam frame, a striped awning; a signboard hung over the front from a crossbar"""
    lift = 0.8 if sign else 0.0
    for k, (px, pz, h) in enumerate(((-hw, zb, hb), (hw, zb, hb), (-hw, zf, hf + lift), (hw, zf, hf + lift))):
        post(px, pz, h, seed * 10 + k, lean=((hsh(seed, k, 31) - 0.5) * 0.04, (hsh(seed, k, 32) - 0.5) * 0.03) if k < 2 else (0.0, 0.0), mp=mp)
    B = mp or W_('beam')
    timber([(-hw - 0.14, hf + 0.04, zf), (0, hf + 0.015, zf), (hw + 0.14, hf + 0.04, zf)], 0.12, 0.14, B, jit=0.008, seed=seed * 10 + 5)
    timber([(-hw - 0.14, hb + 0.04, zb), (0, hb + 0.02, zb), (hw + 0.14, hb + 0.04, zb)], 0.12, 0.14, B, jit=0.008, seed=seed * 10 + 6)
    for sx in (-hw, hw):
        timber([(sx, hb + 0.11, zb - 0.12), (sx, hf + 0.11, zf + 0.12)], 0.1, 0.1, B, jit=0.006, seed=seed * 10 + 7 + (sx > 0))
    yat = awning(hw, zb, zf, hb, hf, strip, seed)
    if tin:  # rusted corrugated tin nailed down over the back half of the cloth
        for k, (xa, xb) in enumerate(((-hw - 0.1, 0.12), (-0.08, hw + 0.12))):
            za, zc = zb - 0.14, zb + (zf - zb) * 0.55

            def fn(U, V, xa=xa, xb=xb, za=za, zc=zc, k=k):
                x = xa + U * (xb - xa)
                z = za + V * (zc - za)
                y = yat(x, z) + 0.035 + np.sin((x - xa) / 0.076 * 2 * np.pi) * 0.011 + k * 0.014 + 0.012 * np.sin(z * 4 + k)
                return np.stack([x, y, z], -1)
            sheet(int((xb - xa) / 0.019), 4, fn, P_('tin'), flip=True)
    if sign:
        idx, w, h = sign
        yb = hf + lift - 0.06
        timber([(-hw - 0.12, yb, zf), (0, yb - 0.01, zf), (hw + 0.12, yb, zf)], 0.1, 0.1, B, jit=0.006, seed=seed * 10 + 9)
        signboard(idx, (0, yb - 0.05 - 0.1 - h / 2, zf + 0.02), w, h, 0.1)
    return yat


def tarp(sid, hw, zb, zf, hb, hf):
    """the sun-rotted canvas thrown over a shut stall, roped down: its own node (lifted off when it opens)"""
    top = hb + 0.3
    with obj('tarp_' + sid, 'stall_' + sid, (0, top, 0)):
        prof = np.array([(zb - 0.3, 0.3), (zb - 0.26, 1.2), (zb - 0.2, hb + 0.05), (zb + 0.05, hb + 0.3), ((zb + zf) / 2, (hb + hf) / 2 + 0.33),
                         (zf + 0.3, hf + 0.27), (zf + 0.5, hf + 0.05), (zf + 0.52, hf - 0.6), (zf + 0.55, 1.2), (zf + 0.62, 0.32)])
        al = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(prof, axis=0), axis=1))])
        X = hw + 0.42

        def fn(U, V):
            x = -X + U * 2 * X
            s = V * al[-1]
            z = np.interp(s, al, prof[:, 0])
            y = np.interp(s, al, prof[:, 1])
            hang = np.clip(1.0 - (y - 0.3) / (hf - 0.3), 0, 1)  # how much this point hangs free
            ex = np.clip((np.abs(x) - hw + 0.05) / 0.47, 0, 1)
            y = y - ex ** 1.6 * np.clip(y - 0.4, 0, None) * 0.55
            fold = np.sin(x * 8.7 + np.sin(x * 2.3) * 2.0) * 0.05 + np.sin(x * 19.1 + 1.3) * 0.015
            z = z + fold * (0.25 + hang) * np.sign(z - (zb + zf) / 2)
            q = np.stack([x, y, z], -1).reshape(-1, 3)
            y = y + n3(q, 0.5, 1500).reshape(x.shape) * 0.03
            return np.stack([x, y - top, z], -1)

        def keep(u, v, i, j):
            e = min(v, 1 - v)
            rag = 0.012 + 0.012 * math.sin(u * 47) * math.cos(u * 13)
            return e > rag
        sheet(36, 26, fn, C_('canvas', (hsh(len(sid), 1, 3) * 6, 0.3)), keep=keep, flip=True)
        # the ropes that hold it down
        for x in (-hw * 0.55, hw * 0.55):
            P = [(x, 0.36 - top, zb - 0.33), (x, hb + 0.06 - top, zb - 0.24), (x, hb + 0.33 - top, zb + 0.05), (x, (hb + hf) / 2 + 0.36 - top, (zb + zf) / 2),
                 (x, hf + 0.3 - top, zf + 0.3), (x, hf + 0.08 - top, zf + 0.53), (x, 1.2 - top, zf + 0.58), (x, 0.3 - top, zf + 0.66)]
            tube(np.array(P), 0.016, C_('rope'), n=5, caps=(False, False), twist=10.0)


def anchors(sid, slots, size, cam=None, look=None, keeper=None, keeper_yaw=0.0, racks=None):
    for i, s_ in enumerate(slots):
        empty('slot_%s_%d' % (sid, i), 'stall_' + sid, s_, size=float(size[i] if isinstance(size, (list, tuple)) else size))
    for i, r in enumerate(racks or ()):
        empty('rack_%s_%d' % (sid, i), 'stall_' + sid, r)
    if cam is not None:
        empty('cam_' + sid, 'stall_' + sid, cam)
        empty('look_' + sid, 'stall_' + sid, look)
    if keeper is not None:
        empty('keeper_' + sid, 'stall_' + sid, keeper, keeper_yaw)


def chest(p, w, h, d, seed, yaw=0.0, mat='plank', trim='brass'):
    """a travelling chest: a plank box, a barrel lid, metal corners and straps, a hasp"""
    hb = h * 0.62
    with at(p, yaw):
        V, F = cbox(w / 2, hb / 2, d / 2, 0.012, 0.003, seed)
        V = V + [0, hb / 2, 0]
        emit(V, F, boxuv(V, F), W_(mat, (hsh(seed, 1, 4) * 8, 0.3)))
        R = h - hb
        arc = [(d / 2 * math.cos(t), R * math.sin(t)) for t in np.linspace(0, math.pi, 9)]
        prism([(-w / 2 - 0.005, hb, 0), (w / 2 + 0.005, hb, 0)], arc, W_(mat, (2.0, 0.1)), capmp=W_('dark'))
        for x in (-w / 2 + 0.07, 0.0, w / 2 - 0.07):
            P = [(x, hb + R * math.sin(t) * 1.04, -d / 2 * math.cos(t) * 1.03) for t in np.linspace(0, math.pi, 9)]
            P = [(x, 0.02, -d / 2 - 0.006)] + P + [(x, 0.02, d / 2 + 0.006)]
            timber(P, 0.008, 0.04 if x else 0.03, P_(trim), c=0.002, jit=0.0, seed=seed + int(x * 50), endmp=False)
        for sx in (-1, 1):
            for sz in (-1, 1):
                block((sx * (w / 2 - 0.02), 0.04, sz * (d / 2 - 0.02)), 0.028, 0.045, 0.028, P_(trim), c=0.006, jit=0.001, seed=seed + sx + sz * 3)
        block((0, hb - 0.02, d / 2 + 0.012), 0.035, 0.05, 0.008, P_(trim), c=0.004, jit=0.0, seed=seed + 9)
        tube(ring_path((0, hb - 0.08, d / 2 + 0.02), 0.018, 8, 'x'), 0.005, P_('blackiron'), n=4, caps=(False, False))


def cushion(p, r, h, seed, yaw=0.0, mat=None):
    """a stuffed floor cushion: a squashed, sagging square with a tassel at each corner"""
    with at(p, yaw):
        def rf(i, t):
            sq = 1.0 / np.maximum(np.abs(np.cos(t)), np.abs(np.sin(t))) ** 0.75
            return sq * (1 + 0.04 * np.cos(3 * t + seed))
        prof = [(0.0, 0.0), (r * 0.7, 0.004), (r * 0.95, h * 0.2), (r, h * 0.5), (r * 0.93, h * 0.8), (r * 0.65, h * 0.97), (0.0, h)]
        lathe(prof, mat or C_('kilim', (hsh(seed, 1, 8) * 6, 0.6)), n=16, jit=0.01, seed=seed, rfn=rf, caps=(False, False), vdown=1.6)
        for k in range(4):
            a = (k + 0.5) * math.pi / 2
            q = np.array([math.cos(a), 0, -math.sin(a)]) * r * 1.3 + [0, h * 0.5, 0]
            lathe([(0.0, -0.07), (0.018, -0.065), (0.02, -0.02), (0.01, 0.0), (0.0, 0.006)], P_('gilt_wood'), n=5, c=q, caps=(False, False))


def stall_guns(sid='guns'):
    hw, zb, zf, hb, hf = 1.38, -0.72, 0.62, 2.74, 2.36
    booth(hw, zb, zf, hb, hf, 'aw_red', 21, tin=True, sign=(0, 1.5, 0.375))
    # the rack wall: rough boards, two rails, iron straps, peg pairs for the long guns
    for b in range(12):
        x = -1.3 + 0.115 + b * 0.218
        top = 2.55 - (0.06 if b % 3 == 1 else 0.0) - hsh(b, 1, 2101) * 0.05
        timber([(x, 0.06, -0.62), (x + 0.004, 1.3, -0.622), (x, top, -0.62)], 0.035, 0.2, W_('board'), c=0.008, jit=0.005, seed=2110 + b)
    for y in (0.55, 2.3):
        timber([(-1.32, y, -0.585), (0, y + 0.01, -0.583), (1.32, y, -0.585)], 0.05, 0.12, W_('beam'), jit=0.005, seed=2130 + int(y * 10))
    for y in (1.05, 2.12):
        timber([(-1.3, y, -0.596), (1.3, y, -0.596)], 0.01, 0.06, P_('iron'), c=0.003, jit=0.0, seed=2140, endmp=False)
    racks = [(x, 1.62, -0.42) for x in (-0.78, -0.26, 0.26, 0.78)]
    for (x, y, z) in racks:
        for py in (1.24, 1.98):
            for sx in (-0.07, 0.07):
                P = np.array([(x + sx, py, -0.6), (x + sx, py, -0.5), (x + sx * 1.1, py + 0.04, -0.46)])
                tube(P, 0.011, P_('blackiron'), n=4, caps=(False, True))
    # a longhorn skull over the rack
    with at((0, 2.4, -0.55)):
        V, F = cbox(0.14, 0.1, 0.025, 0.02, 0.006, 2150)
        emit(V, F, boxuv(V, F), W_('dark'))
        with at((0, -0.02, 0.06), 0, pitch=-0.25):
            def rf(i, t):
                sock = 1 - 0.2 * np.exp(-((t - 0.35) ** 2) / 0.05) * (i in (6, 7)) - 0.2 * np.exp(-((t - 2.8) ** 2) / 0.05) * (i in (6, 7))
                return sock * (1 + 0.12 * np.cos(2 * t))
            lathe([(0.0, -0.3), (0.03, -0.29), (0.045, -0.24), (0.05, -0.15), (0.055, -0.07), (0.075, -0.01), (0.09, 0.03), (0.095, 0.07), (0.085, 0.1), (0.05, 0.13), (0.0, 0.14)],
                  P_('bone'), n=10, jit=0.004, seed=2151, rfn=rf, caps=(False, False))
        for sd in (-1, 1):
            P = np.array([(sd * 0.07, 0.08, 0.07), (sd * 0.3, 0.1, 0.1), (sd * 0.56, 0.18, 0.08), (sd * 0.74, 0.32, 0.04), (sd * 0.8, 0.42, 0.02)])
            tube(P, [0.045, 0.036, 0.026, 0.016, 0.005], P_('ivory'), n=7, caps=(True, False))
    # the bench: a scarred slab on splayed legs, a vise, an oil can, cartridge boxes, spent brass
    top = 0.95
    V, F = cbox(1.26, 0.04, 0.25, 0.02, 0.006, 2160)
    with at((0, top - 0.04, -0.12)):
        emit(V, F, boxuv(V, F), W_('beam', (3.0, 0.2)))
    for sx in (-1, 1):
        for sz in (-1, 1):
            timber([(sx * 1.12, 0.0, -0.12 + sz * 0.2), (sx * 1.08, top - 0.08, -0.12 + sz * 0.17)], 0.09, 0.09, W_('beam'), jit=0.006, seed=2170 + sx + sz * 3)
        timber([(sx * 1.13, 0.22, -0.34), (sx * 1.13, 0.22, 0.1)], 0.06, 0.07, W_('beam'), jit=0.004, seed=2180 + sx)
    timber([(-1.12, 0.24, 0.07), (1.12, 0.24, 0.07)], 0.06, 0.07, W_('beam'), jit=0.004, seed=2185)
    timber([(-1.1, 0.27, -0.12), (1.1, 0.27, -0.12)], 0.38, 0.03, W_('board'), c=0.006, jit=0.004, seed=2186)
    for k, x in enumerate((-0.75, -0.3, 0.3, 0.72)):
        crate((x, 0.285, -0.12), 0.34, 0.22 + 0.04 * (k % 2), 0.3, 2190 + k, yaw=(hsh(k, 1, 2191) - 0.5) * 0.2)
    with at((1.02, top, -0.06)):  # the vise
        block((0, 0.06, 0), 0.07, 0.06, 0.09, P_('blackiron'), c=0.012, jit=0.002, seed=2200)
        block((0, 0.15, -0.02), 0.08, 0.04, 0.025, P_('blackiron'), c=0.01, jit=0.002, seed=2201)
        block((0, 0.15, 0.06), 0.08, 0.04, 0.025, P_('blackiron'), c=0.01, jit=0.002, seed=2202)
        tube(np.array([(0, 0.15, 0.08), (0, 0.15, 0.28)]), 0.012, P_('iron'), n=6)
        tube(np.array([(-0.14, 0.15, 0.27), (0.14, 0.15, 0.27)]), 0.008, P_('iron'), n=5)
    with at((-1.05, top, -0.24)):  # the oil can
        lathe([(0.06, 0), (0.065, 0.01), (0.065, 0.09), (0.04, 0.12), (0.012, 0.14), (0.0, 0.14)], P_('copper'), n=10)
        tube(np.array([(0.01, 0.12, 0), (0.05, 0.2, 0.02), (0.1, 0.27, 0.03)]), [0.008, 0.005, 0.003], P_('copper'), n=5)
    for k, (x, z) in enumerate(((-0.52, -0.3), (0.0, -0.3), (0.52, -0.3), (-0.55, -0.28))):
        V, F = cbox(0.07, 0.035 + 0.01 * (k % 2), 0.045, 0.006, 0.002, 2210 + k)
        with at((x, top + 0.04 + (0.08 if k == 3 else 0), z), (hsh(k, 1, 2211) - 0.5) * 0.4):
            emit(V, F, boxuv(V, F), P_('paper' if k % 2 else 'leather'))
    rng = np.random.default_rng(2220)
    for k in range(14):
        x = (rng.random() - 0.5) * 2.2
        z = 0.02 + rng.random() * 0.08
        with at((x, top + 0.007, z), rng.random() * 6, roll=math.pi / 2):
            lathe([(0.0, -0.025), (0.007, -0.024), (0.0075, 0.02), (0.006, 0.025)], P_('brass'), n=6, caps=(False, False))
    # a grindstone on its frame, a powder keg, crates in the back corner
    with at((-1.8, 0, 0.1), 0.5):
        for sz in (-1, 1):
            timber([(-0.3, 0.0, sz * 0.12), (-0.2, 0.62, sz * 0.12)], 0.07, 0.07, W_('beam'), jit=0.005, seed=2230 + sz)
            timber([(0.3, 0.0, sz * 0.12), (0.2, 0.62, sz * 0.12)], 0.07, 0.07, W_('beam'), jit=0.005, seed=2232 + sz)
            timber([(-0.25, 0.62, sz * 0.12), (0.25, 0.62, sz * 0.12)], 0.08, 0.07, W_('beam'), jit=0.005, seed=2234 + sz)
        with at((0, 0.66, 0), 0, pitch=math.pi / 2):
            lathe([(0.03, -0.045), (0.27, -0.045), (0.3, -0.03), (0.3, 0.03), (0.27, 0.045), (0.03, 0.045)], STONE, n=20, jit=0.006, seed=2236,
                  rfn=lambda i, t: 1 + 0.03 * np.cos(5 * t + 1) + 0.02 * np.cos(11 * t))
        tube(np.array([(0, 0.66, -0.2), (0, 0.66, 0.24), (0.0, 0.52, 0.27), (0.0, 0.5, 0.36)]), 0.014, P_('iron'), n=5)
    barrel((-1.62, 0, -0.5), 0.62, 0.24, 2240)
    crate((1.72, 0, -0.55), 0.5, 0.42, 0.42, 2250, yaw=0.2)
    crate((1.7, 0.42, -0.58), 0.42, 0.3, 0.36, 2251, yaw=-0.1)
    slots = [(x, top, -0.12) for x in (-0.78, -0.26, 0.26, 0.78)]
    anchors(sid, slots, 0.32, (0.1, 1.76, 2.95), (0.6, 1.25, -0.2), (1.85, 0, 0.5), -0.62, racks)
    tarp(sid, hw, zb, zf, hb, hf)


def stall_tonics(sid='tonics'):
    hw, zb, zf, hb, hf = 1.38, -0.78, 0.62, 2.74, 2.36
    booth(hw, zb, zf, hb, hf, 'aw_teal', 22, sign=(1, 1.3, 0.325))
    # the cabinet: a teal carcass, a wall of little drawers, open shelves of glass above
    ZB, ZF = -0.74, -0.42
    zc = (ZB + ZF) / 2
    for sx in (-1, 1):
        timber([(sx * 1.25, 0.0, zc), (sx * 1.25, 2.28, zc)], 0.32, 0.06, W_('teal'), c=0.01, jit=0.004, seed=2300 + sx)
    timber([(-1.3, 2.3, zc + 0.02), (1.3, 2.3, zc + 0.02)], 0.38, 0.08, W_('teal'), c=0.02, jit=0.004, seed=2303)
    timber([(-1.26, 2.38, zc + 0.04), (1.26, 2.38, zc + 0.04)], 0.42, 0.06, W_('dark'), c=0.02, jit=0.004, seed=2304)
    timber([(-1.22, 0.04, zc), (1.22, 0.04, zc)], 0.3, 0.08, W_('dark'), c=0.01, jit=0.003, seed=2305)
    V, F = cbox(1.22, 1.14, 0.015, 0.005, 0.0, 2306)
    with at((0, 1.16, ZB + 0.01)):
        emit(V, F, boxuv(V, F), W_('plank'))
    drawers(-1.2, 1.2, 0.1, 1.18, ZF - 0.04, 8, 5, 2310)
    for k, y in enumerate((1.2, 1.56, 1.92)):
        timber([(-1.22, y, zc), (1.22, y, zc)], 0.3, 0.03, W_('teal'), c=0.006, jit=0.003, seed=2320 + k)
        shelf_goods(-1.2, 1.2, y + 0.015, zc + 0.03, 0.26, 2330 + k, ('bottle', 'bottle', 'bottle', 'jar'), hmax=0.3)
    # the counter in front: a teal panel under a walnut top
    top = 0.95
    V, F = cbox(1.2, top / 2 - 0.04, 0.2, 0.015, 0.004, 2340)
    with at((0, top / 2 - 0.02, 0.0)):
        emit(V, F, boxuv(V, F), W_('teal', (2.0, 0)))
    V, F = cbox(1.26, 0.025, 0.23, 0.012, 0.003, 2341)
    with at((0, top - 0.025, 0.01)):
        emit(V, F, boxuv(V, F), W_('dark'))
    with at((1.1, top, 0.08)):  # a basalt mortar and pestle
        lathe([(0.06, 0), (0.08, 0.02), (0.085, 0.07), (0.07, 0.09), (0.055, 0.07), (0.03, 0.05), (0.0, 0.045)], P_('basalt'), n=10, caps=(True, False))
        tube(np.array([(0.0, 0.05, 0.0), (0.03, 0.12, -0.02), (0.06, 0.2, -0.04)]), [0.016, 0.012, 0.014], P_('basalt'), n=6)
    for k, (x, z, mat) in enumerate(((-1.08, -0.1, 'powder_red'), (-1.04, 0.06, 'powder_yel'), (0.96, -0.12, 'powder_grn'))):
        with at((x, top, z)):  # little dishes of pigment
            lathe([(0.03, 0), (0.05, 0.005), (0.055, 0.025), (0.05, 0.028)], P_('bisque'), n=8, caps=(True, False))
            lathe([(0.05, 0.02), (0.03, 0.035), (0.0, 0.04)], P_(mat), n=8, jit=0.002, seed=2350 + k, caps=(False, False))
    # herbs drying head-down from the front beam
    for k in range(7):
        x = -1.15 + k * 0.38 + (hsh(k, 1, 2360) - 0.5) * 0.1
        L = 0.16 + hsh(k, 2, 2360) * 0.12
        y = hf - 0.18 - hsh(k, 3, 2360) * 0.1
        tube(np.array([(x, hf - 0.03, zf), (x, y + 0.02, zf + 0.01)]), 0.004, C_('rope'), n=3, caps=(False, False))
        lathe([(0.0, y - L - 0.025), (0.04, y - L - 0.02), (0.07, y - L), (0.06, y - L * 0.6), (0.035, y - 0.02), (0.02, y + 0.02), (0.0, y + 0.03)], P_('herbs'), n=7,
              c=(x, 0, zf + 0.01), jit=0.008, seed=2370 + k, caps=(False, False))
    # an alembic on its stand by the left post; carboys in baskets on the floor
    with at((-1.85, 0, 0.15), 0.4):
        for j in range(3):
            a = j / 3 * 2 * math.pi
            tube(np.array([(0.18 * math.cos(a), 0.0, 0.18 * math.sin(a)), (0.13 * math.cos(a), 0.45, 0.13 * math.sin(a))]), 0.016, P_('blackiron'), n=5)
        lathe([(0.0, 0.45), (0.14, 0.46), (0.17, 0.55), (0.16, 0.66), (0.1, 0.72), (0.05, 0.76), (0.05, 0.8)], P_('copper'), n=12, caps=(False, False))
        lathe([(0.05, 0.8), (0.09, 0.84), (0.1, 0.92), (0.06, 0.98), (0.02, 1.0), (0.0, 1.0)], P_('copper'), n=10, caps=(False, False))
        coil = [(0.02 + 0.06 * t, 0.97 - 0.05 * t, 0.0) for t in np.linspace(0, 4, 6)]
        coil += [(0.3 + 0.08 * math.cos(t), 0.72 - t * 0.04, 0.08 * math.sin(t)) for t in np.linspace(0, 4 * math.pi, 22)]
        tube(np.array(coil), 0.011, P_('copper'), n=5, caps=(False, False))
        lathe([(0.07, 0.0), (0.09, 0.06), (0.09, 0.2), (0.05, 0.26), (0.03, 0.3)], P_('glass_amber'), n=10, c=(0.3, 0, 0), caps=(True, False))
    for k, (x, z) in enumerate(((-1.62, -0.5), (1.75, -0.5))):
        basket((x, 0, z), 0.24, 0.24, 2380 + k)
        lathe([(0.12, 0.2), (0.2, 0.26), (0.23, 0.4), (0.2, 0.56), (0.08, 0.64), (0.05, 0.74), (0.06, 0.78)], P_(['glass_green', 'glass_amber'][k]), n=12, c=(x, 0, z), caps=(False, False))
        lathe([(0.065, 0.76), (0.07, 0.8), (0.05, 0.83), (0.0, 0.84)], P_('woodfine'), n=6, c=(x, 0, z), caps=(False, False))
    slots = [(x, top, 0.02) for x in (-0.8, -0.48, -0.16, 0.16, 0.48, 0.8)]
    anchors(sid, slots, 0.22, (0.1, 1.62, 2.85), (0.6, 1.05, 0.0), (1.85, 0, 0.5), -0.62)
    tarp(sid, hw, zb, zf, hb, hf)


def drawers(x0, x1, y0, y1, z, cols, rows, seed):
    """a wall of little painted drawers, each with its paper label and a brass knob"""
    w = (x1 - x0) / cols
    h = (y1 - y0) / rows
    for i in range(cols):
        for j in range(rows):
            cx, cy = x0 + (i + 0.5) * w, y0 + (j + 0.5) * h
            V, F = cbox(w / 2 - 0.012, h / 2 - 0.012, 0.03, 0.01, 0.0015, seed + i * 31 + j)
            front = [f for f in F if face_normal(V, f)[2] > 0.95]
            rest = [f for f in F if f not in front]
            # the drawer front swatch: one 20 x 16 texel drawer face per front
            fuv = [tuple(((q[0] + w / 2) / w * 20 / PROPS_D, (CIN - (h / 2 - q[1]) / h * 16) / PROPS_D) for q in V[list(f)]) for f in front]
            with at((cx, cy, z + 0.02 + hsh(i, j, seed) * 0.012)):
                emit(V, front, fuv, P_('drawer'))
                emit(V, rest, boxuv(V, rest), W_('teal'))
                with at((0, -h * 0.12, 0.03), 0, pitch=math.pi / 2):
                    lathe([(0.0, 0.0), (0.012, 0.0), (0.014, 0.012), (0.008, 0.02), (0.0, 0.022)], P_('brass'), n=6, caps=(False, False))


def balance(p, s=1.0, seed=0):
    """Maat's balance in brass: a lotus foot, a column, the beam, two pans on chains"""
    with at(p, 0.0, (s, s, s)):
        lathe([(0.0, 0.0), (0.11, 0.0), (0.12, 0.015), (0.09, 0.03), (0.05, 0.05), (0.03, 0.08)], P_('brass'), n=10, caps=(False, False))
        lathe([(0.03, 0.08), (0.02, 0.12), (0.018, 0.42), (0.03, 0.44), (0.045, 0.47), (0.02, 0.49), (0.0, 0.5)], P_('brass'), n=8, jit=0.0, caps=(False, False),
              rfn=lambda i, t: 1 + 0.15 * np.abs(np.cos(4 * t)) * (i < 3))
        beam = np.array([(-0.24, 0.47, 0), (-0.12, 0.485, 0), (0, 0.49, 0), (0.12, 0.485, 0), (0.24, 0.47, 0)])
        tube(beam, [0.007, 0.01, 0.014, 0.01, 0.007], P_('brass'), n=6)
        for sd in (-1, 1):
            x = sd * 0.235
            for j in range(3):
                a = j / 3 * 2 * math.pi
                q = (x + 0.07 * math.cos(a), 0.22, 0.07 * math.sin(a))
                tube(np.array([(x, 0.465, 0), q]), 0.003, P_('brass'), n=3, caps=(False, False))
            lathe([(0.0, 0.205), (0.06, 0.21), (0.085, 0.225), (0.09, 0.235), (0.08, 0.232), (0.055, 0.22), (0.0, 0.216)], P_('brass'), n=12, c=(x, 0, 0), caps=(False, False))
        # a feather (on the one pan) and a heart-jar (on the other), as in the old weighing
        feather = np.array([(0.235 - 0.04, 0.24, 0.0), (0.235, 0.3, 0.01), (0.235 + 0.02, 0.36, 0.0)])
        prism(feather, [(0.0, -0.012), (0.004, 0.0), (0.0, 0.012), (-0.004, 0.0)], P_('ivory'), scale=[0.6, 1.4, 0.4])
        jar((-0.235, 0.23, 0), 0.07, 0.03, 'faience', seed + 1, lid=True)


def stall_counter(sid='counter'):
    """Ozymandias' own counter: carved sandstone under a thick timber top, his scale, his coin tray"""
    hw, zb, zf, hb, hf = 1.6, -1.18, 0.62, 2.96, 2.56
    booth(hw, zb, zf, hb, hf, 'aw_blue', 23, sign=(2, 1.8, 0.45))
    top = 0.99
    # the counter's front: a carved and painted limestone relief (his cartouche, Anubis on his shrines),
    # ends of chunky sandstone blocks
    hy = (top - 0.08) / 2
    V, F = cbox(1.28, hy, 0.24, 0.03, 0.008, 2400, segs=2)
    front = [f for f in F if face_normal(V, f)[2] > 0.9]
    rest = [f for f in F if f not in front]
    with at((0, hy, 0.04)):
        emit(V, rest, boxuv(V, rest), STONE)
        emit(V, front, [tuple((q[0] + 1.28, hy - q[1]) for q in V[list(f)]) for f in front], Mp('frieze', 'strip', 'panel', k=1.5))
    for sx in (-1, 1):
        block((sx * 1.36, 0.47, 0.04), 0.1, 0.47, 0.29, STONE, c=0.04, jit=0.012, seed=2401 + sx)
    # the thick top, its front edge gilt with a brass band
    V, F = cbox(1.46, 0.045, 0.34, 0.025, 0.006, 2403)
    with at((0, top - 0.045, 0.02)):
        emit(V, F, boxuv(V, F), W_('beam', (5.0, 0.3)))
    timber([(-1.47, top - 0.05, 0.37), (0, top - 0.052, 0.372), (1.47, top - 0.05, 0.37)], 0.012, 0.035, P_('brass'), c=0.004, jit=0.0, seed=2404, endmp=False)
    # on it: the coin tray, the balance, a ledger, a candle
    lathe([(0.0, 0.0), (0.13, 0.002), (0.15, 0.012), (0.16, 0.03), (0.15, 0.032), (0.135, 0.016), (0.0, 0.012)], P_('brass'), n=14, c=(0.68, top, 0.08), caps=(False, False))
    for k in range(9):  # coins left in it
        a, r = hsh(k, 1, 2410) * 6.28, hsh(k, 2, 2410) * 0.1
        with at((0.68 + math.cos(a) * r, top + 0.016 + k * 0.002, 0.08 + math.sin(a) * r), a, pitch=(hsh(k, 3, 2410) - 0.5) * 0.3):
            lathe([(0.0, 0.0), (0.018, 0.0), (0.019, 0.004), (0.0, 0.005)], P_('gold'), n=8, caps=(False, False))
    balance((1.12, top, -0.12), 1.0, 2420)
    with at((-1.12, top, -0.16), 0.25):  # the ledger: a fat book lying open
        for sd in (-1, 1):
            V, F = cbox(0.12, 0.018, 0.16, 0.006, 0.002, 2430 + sd)
            with at((sd * 0.12, 0.02, 0), 0, roll=sd * -0.08):
                emit(V, F, boxuv(V, F), P_('paper'))
        V, F = cbox(0.25, 0.006, 0.17, 0.004, 0.001, 2432)
        with at((0, 0.006, 0)):
            emit(V, F, boxuv(V, F), P_('leather'))
    candle((-0.9, top, 0.2), 0.1, 0.02, 2433)
    # behind him: a tall cabinet of shelves, his strongbox, a bell rope
    zc = -0.98
    for sx in (-1, 1):
        timber([(sx * 1.32, 0.0, zc), (sx * 1.32, 2.42, zc)], 0.34, 0.07, W_('dark'), c=0.012, jit=0.004, seed=2440 + sx)
    timber([(-1.38, 2.44, zc + 0.02), (1.38, 2.44, zc + 0.02)], 0.42, 0.1, W_('dark'), c=0.02, jit=0.004, seed=2443)
    V, F = cbox(1.3, 1.2, 0.015, 0.005, 0.0, 2444)
    with at((0, 1.22, zc - 0.16)):
        emit(V, F, boxuv(V, F), W_('plank'))
    for k, y in enumerate((0.5, 1.02, 1.5, 1.98)):
        timber([(-1.3, y, zc), (1.3, y, zc)], 0.32, 0.035, W_('dark'), c=0.008, jit=0.003, seed=2450 + k)
        shelf_goods(-1.28, 1.28, y + 0.018, zc + 0.02, 0.28, 2460 + k, ('jar', 'book', 'box', 'bottle', 'scroll', 'jar') if k != 3 else ('jar', 'jar', 'box'), hmax=0.4)
    chest((1.95, 0, -0.75), 0.6, 0.44, 0.38, 2470, yaw=-0.3, mat='dark', trim='iron')
    chest((1.9, 0.44, -0.78), 0.42, 0.3, 0.28, 2471, yaw=-0.2, mat='red', trim='brass')
    jar((-1.92, 0, -0.6), 0.62, 0.22, 'terracotta', 2472, lid=True, handles=True)
    sack((-1.85, 0, 0.1), 2473, 1.0, 0.4)
    # a brass bell under the front beam on a twisted rope
    with at((-1.12, hf - 0.02, zf)):
        tube(np.array([(0, 0, 0), (0, -0.2, 0.0)]), 0.008, C_('rope'), n=4, caps=(False, False), twist=6.0)
        lathe([(0.0, -0.37), (0.075, -0.365), (0.07, -0.33), (0.05, -0.28), (0.04, -0.22), (0.02, -0.2), (0.0, -0.195)], P_('brass'), n=12, caps=(False, False))
    slots = [(-0.62, top, 0.12), (-0.18, top, 0.12), (0.26, top, 0.12), (-1.04, top, 0.0)]
    anchors(sid, slots, 0.24, (-0.05, 1.66, 2.75), (0.2, 1.1, -0.3), (0.05, 0, -0.6), 0.0)
    for i, (x, z) in enumerate(((-0.86, 0.14), (-0.43, 0.14), (0.0, 0.14), (0.43, 0.14), (-0.64, -0.14), (0.2, -0.14))):
        empty('sell_%d' % i, 'stall_' + sid, (x, top, z))
    empty('tray', 'stall_' + sid, (0.68, top + 0.03, 0.08))
    tarp(sid, hw, zb, zf, hb, hf)


def armillary(p, r, seed):
    """a brass armillary sphere on a turned stand"""
    with at(p):
        lathe([(0.0, 0.0), (0.16, 0.0), (0.17, 0.02), (0.1, 0.05), (0.05, 0.1), (0.035, 0.5), (0.05, 0.62), (0.03, 0.7), (0.015, 0.75)], P_('woodfine'), n=10, caps=(False, False))
        c = (0, 0.75 + r, 0)
        with at(c, 0.4, roll=0.41):
            tube(ring_path((0, 0, 0), r, 22, 'z'), 0.009, P_('brass'), n=5, caps=(False, False))
            tube(ring_path((0, 0, 0), r, 22, 'y'), 0.009, P_('brass'), n=5, caps=(False, False))
            with at((0, 0, 0), 0, roll=0.4):
                tube(ring_path((0, 0, 0), r * 0.97, 22, 'y'), 0.007, P_('brass'), n=4, caps=(False, False))
            tube(ring_path((0, 0, 0), r * 0.94, 22, 'x'), 0.006, P_('brass'), n=4, caps=(False, False))
            tube(np.array([(0, -r * 1.12, 0), (0, r * 1.12, 0)]), 0.006, P_('brass'), n=4)
            lathe([(0.0, -0.035), (0.03, -0.025), (0.035, 0.0), (0.03, 0.025), (0.0, 0.035)], P_('gold'), n=10, caps=(False, False))
        tube(np.array([(0, 0.72, 0), (0, 0.75 + r * 0.1, 0)]), 0.01, P_('brass'), n=5)


def stall_fortune(sid='fortune'):
    hw, zb, zf, hb, hf = 1.38, -0.78, 0.62, 2.74, 2.36
    booth(hw, zb, zf, hb, hf, 'aw_purple', 24, sign=(3, 1.4, 0.35))
    # a velvet backdrop and two velvet drapes tied back at the front posts
    def back(U, V):
        x = -1.32 + U * 2.64
        y = hb - 0.06 - V * (hb - 0.1)
        z = -0.72 + 0.05 * np.sin(x * 9.5 + np.sin(x * 3.1)) * (0.4 + V * 0.6)
        return np.stack([x, y, z], -1)
    sheet(48, 6, back, C_('velvet'), uvfn=lambda U, V, P: (P[..., 0] + 1.32, 2.33 - (P[..., 1] - 0.04) * (2.33 / (hb - 0.1))), flip=True)
    for sd in (-1, 1):
        def drape(U, V, sd=sd):
            # U across the panel from the post inward, V down; gathered to the post at the tie
            y = hf + 0.02 - V * (hf - 0.04)
            tie = 1.15
            g = np.clip(1 - np.abs(y - tie) / 0.9, 0, 1) ** 0.7
            width = 0.55 * (1 - 0.8 * g)
            x = sd * (hw - 0.02 - U * width)
            z = zf + 0.08 + 0.04 * np.sin(U * 12 + V * 2) + 0.03 * g
            return np.stack([x, y, z], -1)
        sheet(10, 16, drape, C_('velvet', (sd * 3.0, 0)), uvfn=lambda U, V, P: (U * 0.55, 2.33 - P[..., 1] * (2.33 / (hf - 0.04))), flip=sd < 0)
        tube(ring_path((sd * (hw - 0.1), 1.15, zf + 0.1), 0.075, 10, 'y'), 0.012, P_('gilt_wood'), n=4, caps=(False, False))
        lathe([(0.0, -0.12), (0.025, -0.11), (0.03, -0.06), (0.015, 0.0), (0.0, 0.01)], P_('gilt_wood'), n=6, c=(sd * (hw - 0.04), 1.08, zf + 0.17), caps=(False, False))
    # the teller's round table under its gold-hemmed cloth
    T = 0.77
    for j in range(3):
        a = j / 3 * 2 * math.pi + 0.5
        tube(np.array([(0.15 * math.cos(a), 0.0, -0.05 + 0.15 * math.sin(a)), (0.08 * math.cos(a), 0.4, -0.05 + 0.08 * math.sin(a)), (0.0, T - 0.04, -0.05)]),
             [0.03, 0.025, 0.04], W_('dark'), n=6)
    prof = [(0.72, 0.06), (0.71, 0.3), (0.68, 0.6), (0.64, T - 0.03), (0.6, T - 0.005), (0.4, T), (0.0, T + 0.004)]
    lathe(prof, C_('velvet', (0.0, 0.0)), n=28, c=(0, 0, -0.05), seed=2500, caps=(False, False), vdown=2.33,
          rfn=lambda i, t: 1 + (0.07 * np.cos(9 * t + 0.5) + 0.03 * np.cos(17 * t)) * max(0.0, 1 - i / 4))
    # the crystal ball on its brass claws
    with at((0, T, -0.3)):
        lathe([(0.0, 0.0), (0.09, 0.0), (0.1, 0.012), (0.07, 0.03), (0.05, 0.08), (0.075, 0.11), (0.06, 0.118)], P_('brass'), n=12, caps=(False, False))
        for j in range(4):
            a = j / 4 * 2 * math.pi + 0.3
            tube(np.array([(0.05 * math.cos(a), 0.1, 0.05 * math.sin(a)), (0.1 * math.cos(a), 0.15, 0.1 * math.sin(a)), (0.085 * math.cos(a), 0.2, 0.085 * math.sin(a))]),
                 [0.012, 0.01, 0.005], P_('brass'), n=4, caps=(False, True))
        ball = [(0.0, 0.106), (0.06, 0.112), (0.1, 0.14), (0.122, 0.2), (0.125, 0.23), (0.122, 0.26), (0.1, 0.32), (0.06, 0.348), (0.0, 0.355)]
        lathe(ball, P_('crystal'), n=18, caps=(False, False))
    empty('ball', 'stall_' + sid, (0, T + 0.23, -0.3))
    # tarot cards fanned on the cloth, candles, an incense dish
    for k in range(7):
        a = -0.6 + k * 0.2
        with at((-0.42 + 0.02 * k, T + 0.006 + k * 0.0015, -0.28), a):
            V, F = cbox(0.03, 0.0015, 0.05, 0.002, 0.0, 2510 + k)
            emit(V, F, boxuv(V, F), P_('lapis', 2.0))
    for k, (x, z) in enumerate(((-0.4, -0.35), (0.38, -0.38))):
        candle((x, T, z), 0.1 + 0.05 * k, 0.022, 2520 + k)
    lathe([(0.0, 0.0), (0.05, 0.003), (0.06, 0.02), (0.05, 0.03), (0.0, 0.025)], P_('brass'), n=10, c=(0.2, T, -0.47), caps=(False, False))
    armillary((-1.12, 0, -0.42), 0.17, 2530)
    cushion((-0.35, 0, 0.75), 0.24, 0.2, 2540, 0.3)
    cushion((-1.8, 0, 0.2), 0.27, 0.22, 2541, 0.6)
    cushion((-1.82, 0.2, 0.18), 0.22, 0.18, 2542, 0.2, C_('velvet', (1.0, 0.3)))
    jar((1.82, 0, -0.45), 0.5, 0.2, 'faience', 2543, lid=True, handles=True)
    slots = [(x, T, 0.2) for x in (-0.36, 0.0, 0.36)]
    anchors(sid, slots, 0.3, (0.1, 1.5, 2.6), (0.6, 0.98, -0.05), (1.85, 0, 0.5), -0.62)
    tarp(sid, hw, zb, zf, hb, hf)


def pedestal(p, h, seed):
    """a sandstone offering stand: a block foot, a bundled-reed shaft, a flared lotus top"""
    with at(p, hsh(seed, 1, 1) * 0.3):
        block((0, 0.06, 0), 0.2, 0.06, 0.2, STONE, c=0.03, jit=0.008, seed=seed)
        shaft = [(0.13, 0.12), (0.15, 0.16), (0.14, 0.25), (0.12, h * 0.6), (0.115, h - 0.2), (0.13, h - 0.17), (0.13, h - 0.15), (0.115, h - 0.14),
                 (0.16, h - 0.1), (0.21, h - 0.05), (0.23, h - 0.03)]
        lathe(shaft, STONE, n=16, jit=0.006, seed=seed + 1, caps=(False, False), rfn=lambda i, t: 1 + 0.1 * np.abs(np.cos(4 * t)) * (i < 6 or i > 7))
        block((0, h - 0.015, 0), 0.22, 0.015, 0.22, STONE, c=0.01, jit=0.004, seed=seed + 2)


def crocodile(p, L, yaw, seed):
    """a dried crocodile, belly up a little, hung by two cords"""
    with at(p, yaw):
        xs = np.linspace(-L / 2, L / 2, 24)
        t = (xs + L / 2) / L  # 0 at the tail tip, 1 at the snout
        y = 0.02 * np.sin(t * 9) * (1 - t)
        z = 0.06 * np.sin(t * 5.5 + 0.5) * (1 - t) ** 1.5
        P = np.stack([xs, y, z], 1)
        r = np.interp(t, [0, 0.15, 0.45, 0.6, 0.72, 0.8, 0.86, 0.95, 1.0], [0.008, 0.03, 0.075, 0.1, 0.085, 0.07, 0.06, 0.04, 0.022]) * L / 1.4
        sc = [(rr, rr * (0.55 if tt < 0.8 else 0.42)) for rr, tt in zip(r, t)]
        prof = circle(1.0, 8)
        prof[:, 1] *= 1 + 0.25 * (prof[:, 1] > 0)  # (the back ridges sit a little proud)
        prism(P, prof, P_('leather'), scale=sc, jit=0.004, seed=seed)
        for k in range(14):  # the scutes along the back
            i = 3 + k
            q = P[i] + [0, sc[i][1] * 0.9, 0]
            for sd in (-1, 1):
                lathe([(0.0, 0.0), (0.012, 0.0), (0.006, 0.014), (0.0, 0.018)], P_('leather'), n=4, c=q + [0, 0, sd * sc[i][0] * 0.35], caps=(False, False))
        for (tt, sd) in ((0.68, 1), (0.68, -1), (0.42, 1), (0.42, -1)):  # four splayed legs
            i = int(tt * 23)
            q = P[i]
            leg = np.array([q + [0, -0.01, sd * r[i] * 0.8], q + [0.03, -0.05, sd * (r[i] + 0.06)], q + [0.06, -0.06, sd * (r[i] + 0.1)]])
            tube(leg, [0.02, 0.015, 0.01], P_('leather'), n=5)
        for sd in (-1, 1):  # the eyes, proud on the skull
            q = P[20] + [0, sc[20][1] * 0.9, sd * sc[20][0] * 0.5]
            lathe([(0.0, -0.006), (0.012, -0.004), (0.013, 0.004), (0.0, 0.01)], P_('glass_amber'), n=6, c=q, caps=(False, False))
        for x in (-L * 0.15, L * 0.25):
            tube(np.array([(x, 0.03, 0), (x, 0.3, 0)]), 0.005, C_('rope'), n=3, caps=(False, False))


def gong(p, yaw, seed):
    """a hammered brass gong in a dark wooden frame"""
    with at(p, yaw):
        for sx in (-1, 1):
            timber([(sx * 0.42, 0.0, 0), (sx * 0.4, 1.3, 0)], 0.08, 0.08, W_('dark'), jit=0.005, seed=seed + sx)
            timber([(sx * 0.42, 0.04, -0.2), (sx * 0.42, 0.04, 0.2)], 0.08, 0.06, W_('dark'), jit=0.004, seed=seed + sx + 4)
        timber([(-0.5, 1.3, 0), (0, 1.33, 0), (0.5, 1.3, 0)], 0.09, 0.1, W_('dark'), jit=0.005, seed=seed + 7)
        with at((0, 0.78, 0), 0, pitch=math.pi / 2):
            lathe([(0.0, 0.004), (0.12, 0.0), (0.27, -0.012), (0.29, -0.045), (0.31, -0.05), (0.3, -0.02), (0.26, 0.0), (0.12, 0.01), (0.0, 0.012)], P_('brass'), n=24,
                  caps=(False, False), rfn=lambda i, t: 1 + 0.01 * np.cos(7 * t))
            lathe([(0.0, 0.009), (0.07, 0.008), (0.05, 0.016), (0.0, 0.02)], P_('gold'), n=12, caps=(False, False))
        for sx in (-1, 1):
            tube(np.array([(sx * 0.2, 1.06, -0.02), (sx * 0.3, 1.25, 0.0)]), 0.006, C_('rope'), n=3, caps=(False, False))
        tube(np.array([(0.48, 0.0, 0.22), (0.44, 0.45, 0.16)]), 0.012, W_('dark'), n=5)
        lathe([(0.0, -0.06), (0.05, -0.05), (0.055, 0.0), (0.05, 0.05), (0.0, 0.06)], C_('burlap'), n=8, c=(0.43, 0.5, 0.15), caps=(False, False))


def stall_curios(sid='curios'):
    hw, zb, zf, hb, hf = 1.38, -0.8, 0.62, 2.74, 2.36
    booth(hw, zb, zf, hb, hf, 'aw_ochre', 25, sign=(4, 1.3, 0.325))
    # the back shelves: a heavy frame, four boards loaded with odd things (two spots kept for wares)
    zc = -0.64
    for sx in (-1, 1):
        timber([(sx * 1.25, 0.0, zc), (sx * 1.25, 2.2, zc)], 0.3, 0.07, W_('red'), c=0.01, jit=0.004, seed=2600 + sx)
    timber([(-1.3, 2.22, zc), (1.3, 2.22, zc)], 0.36, 0.08, W_('red'), c=0.02, jit=0.004, seed=2603)
    V, F = cbox(1.22, 1.1, 0.015, 0.005, 0.0, 2604)
    with at((0, 1.12, zc - 0.15)):
        emit(V, F, boxuv(V, F), W_('plank'))
    for k, y in enumerate((0.42, 1.155, 1.75)):
        timber([(-1.22, y - 0.018, zc), (1.22, y - 0.018, zc)], 0.3, 0.035, W_('red'), c=0.008, jit=0.003, seed=2610 + k)
        if k == 1:
            shelf_goods(-1.2, -0.72, y, zc, 0.26, 2620, ('skull', 'jar', 'book', 'scroll'))
            shelf_goods(-0.3, 0.28, y, zc, 0.26, 2621, ('box', 'candle', 'jar'))
            shelf_goods(0.72, 1.2, y, zc, 0.26, 2622, ('book', 'jar', 'skull'))
        else:
            shelf_goods(-1.2, 1.2, y, zc, 0.26, 2623 + k, ('skull', 'jar', 'book', 'box', 'scroll', 'candle'))
    # a dried crocodile hung under the front beam
    crocodile((0.15, hf - 0.32, zf - 0.05), 1.5, 0.0, 2630)
    # three sandstone offering stands for the wares
    for k, x in enumerate((-0.85, 0.0, 0.85)):
        pedestal((x, 0, 0.04), 0.89, 2640 + k * 3)
    gong((-1.92, 0, -0.25), 0.5, 2650)
    amphora((1.85, 0, -0.45), 0.85, 2660)
    amphora((1.6, 0, -0.75), 0.6, 2661, mat='bisque', lean=0.12)
    rolled_rug((-1.55, 0.12, 0.45), 1.1, 0.1, 0.4, 2662)
    slots = [(-0.85, 0.89, 0.04), (0.0, 0.89, 0.04), (0.85, 0.89, 0.04), (-0.5, 1.155, -0.64), (0.5, 1.155, -0.64)]
    anchors(sid, slots, [0.3, 0.3, 0.3, 0.24, 0.24], (0.1, 1.62, 2.85), (0.6, 1.05, 0.0), (1.8, 0, 0.6), -0.62)
    tarp(sid, hw, zb, zf, hb, hf)


def hourglass(p, h, seed):
    with at(p, hsh(seed, 1, 1)):
        for y in (0.0, h - 0.03):
            lathe([(0.0, y), (0.07, y), (0.075, y + 0.01), (0.07, y + 0.03), (0.0, y + 0.03)], P_('wooddark'), n=8, caps=(False, False),
                  rfn=lambda i, t: 1 / np.maximum(np.abs(np.cos(t * 1.5)), 0.6) ** 0.3)
        for j in range(3):
            a = j / 3 * 2 * math.pi
            tube(np.array([(0.058 * math.cos(a), 0.02, 0.058 * math.sin(a)), (0.058 * math.cos(a), h - 0.02, 0.058 * math.sin(a))]), 0.007, P_('wooddark'), n=5)
        g = [(0.0, 0.03), (0.04, 0.035), (0.045, h * 0.25), (0.03, h * 0.42), (0.006, h * 0.5), (0.03, h * 0.58), (0.045, h * 0.75), (0.04, h - 0.035), (0.0, h - 0.03)]
        lathe(g, P_('glass_clear'), n=10, caps=(False, False))
        lathe([(0.0, 0.03), (0.035, 0.035), (0.028, h * 0.18), (0.0, h * 0.24)], P_('powder_yel'), n=8, caps=(False, False))


def lantern_red(p, chain):
    """the black market's lantern: red glass in an iron cage on a chain"""
    with at(p):
        tube(np.array([(0, chain, 0), (0, 0.19, 0)]), 0.008, P_('blackiron'), n=4, caps=(False, False), twist=12.0)
        lathe([(0.1, 0.11), (0.11, 0.12), (0.09, 0.14), (0.04, 0.19), (0.0, 0.2)], P_('blackiron'), n=6, caps=(False, False))
        lathe([(0.085, -0.11), (0.095, 0.0), (0.085, 0.11)], P_('redglass'), n=6, caps=(False, False))
        lathe([(0.0, -0.18), (0.03, -0.17), (0.07, -0.15), (0.11, -0.12), (0.1, -0.11)], P_('blackiron'), n=6, caps=(False, False))
        for k in range(6):
            a = (k + 0.5) / 6 * 2 * math.pi
            tube(np.array([(0.1 * math.cos(a), 0.115, -0.1 * math.sin(a)), (0.104 * math.cos(a), 0.0, -0.104 * math.sin(a)), (0.1 * math.cos(a), -0.115, -0.1 * math.sin(a))]),
                 0.007, P_('blackiron'), n=4, caps=(False, False))


def stall_black(sid='black'):
    """the black market: a dark timber alcove behind two velvet curtains, a red lantern"""
    X, Z0, Z1, H = 1.42, -0.78, 0.7, 2.86  # (it stands back between two columns of the gallery)
    # the frame: two massive posts, a lintel, the carved board over it
    for sx in (-1, 1):
        block((sx * X, 0.06, Z1), 0.16, 0.06, 0.16, STONE, c=0.03, jit=0.01, seed=2700 + sx)
        timber([(sx * X, 0.1, Z1), (sx * X, H, Z1)], 0.2, 0.2, W_('dark'), jit=0.01, seed=2702 + sx)
        timber([(sx * X, 0.0, Z0 + 0.05), (sx * X, H, Z0 + 0.05)], 0.14, 0.14, W_('dark'), jit=0.008, seed=2704 + sx)
        # the side walls: dark boards
        for b in range(7):
            z = Z0 + 0.15 + b * 0.205
            timber([(sx * (X - 0.02), 0.02, z), (sx * (X - 0.02), H - 0.08 - hsh(b, sx, 2706) * 0.1, z + 0.004)], 0.19, 0.04, W_('dark'), c=0.008, jit=0.005, seed=2710 + b + sx * 10)
    timber([(-X - 0.25, H + 0.06, Z1), (0, H + 0.04, Z1), (X + 0.25, H + 0.06, Z1)], 0.24, 0.26, W_('dark'), jit=0.012, seed=2720)
    timber([(-X - 0.1, H + 0.02, Z0 + 0.05), (X + 0.1, H + 0.02, Z0 + 0.05)], 0.16, 0.18, W_('dark'), jit=0.01, seed=2721)
    for sx in (-1, 1):
        timber([(sx * X, H + 0.1, Z0 - 0.05), (sx * X, H + 0.1, Z1 + 0.05)], 0.14, 0.14, W_('dark'), jit=0.008, seed=2722 + sx)
    # the back wall of boards, the roof of planks under a black tarp
    for b in range(14):
        x = -X + 0.12 + b * 0.205
        timber([(x, 0.02, Z0), (x + 0.004, H * 0.5, Z0 - 0.004), (x, H - 0.04 - hsh(b, 2, 2730) * 0.06, Z0)], 0.04, 0.19, W_('dark'), c=0.008, jit=0.005, seed=2731 + b)
    for b in range(8):
        z = Z0 + b * 0.2
        timber([(-X - 0.15, H + 0.2, z), (0, H + 0.19, z + 0.005), (X + 0.15, H + 0.2, z)], 0.19, 0.035, W_('board'), c=0.008, jit=0.005, seed=2750 + b)

    def roof(U, V):
        x = -X - 0.3 + U * (2 * X + 0.6)
        z = Z0 - 0.2 + V * (Z1 - Z0 + 0.45)
        y = H + 0.24 + 0.1 * np.sin(np.pi * V) - 0.06 * np.sin(np.pi * U) * np.sin(np.pi * V) - np.clip(np.abs(x) - X, 0, None) * 0.8
        return np.stack([x, y, z], -1)
    sheet(16, 8, roof, C_('velvet', (2.0, 0.6)), flip=True)
    signboard(5, (0, H + 0.55, Z1 + 0.15), 1.6, 0.4, 0.0)
    for sx in (-1, 1):  # its iron stays down to the lintel
        tube(np.array([(sx * 0.6, H + 0.37, Z1 + 0.12), (sx * 0.62, H + 0.2, Z1 + 0.13), (sx * 0.6, H + 0.1, Z1 + 0.13)]), 0.012, P_('blackiron'), n=4)
    # the curtain rod, and the two curtains (the left panel is the model, the right its mirror)
    tube(np.array([(-X, 2.52, 0.66), (X, 2.52, 0.66)]), 0.02, P_('blackiron'), n=6)

    def panel(U, V):
        x = -1.3 + U * 1.3
        y = -0.03 - V * 2.45
        z = 0.06 * np.sin(x * 23.0 + np.sin(x * 4.0) * 1.5) * (0.6 + 0.4 * V) + 0.02 * V
        return np.stack([x, y, z], -1)
    with obj('curtain_0', 'stall_' + sid, (0, 2.5, 0.66)):
        sheet(40, 10, panel, C_('velvet'), uvfn=lambda U, V, P: (P[..., 0] + 1.3, -P[..., 1] * 0.94), flip=True)
        for k in range(10):
            x = -1.27 + k * 0.135
            tube(ring_path((x, 0.02, 0), 0.03, 8, 'x'), 0.005, P_('brass'), n=4, caps=(False, False))
    OBJS.append(dict(OBJS[-1], name='curtain_1', scale=(-1.0, 1.0, 1.0), share='curtain_0'))
    # inside: a draped table, chests, the hourglass, dark bottles, skulls, the lantern
    T = 0.75
    for sx in (-1, 1):
        for sz in (-1, 1):
            timber([(sx * 0.6, 0, sz * 0.24), (sx * 0.6, T - 0.03, sz * 0.24)], 0.06, 0.06, W_('dark'), jit=0.004, seed=2760 + sx + sz * 3)

    def cloth(U, V):
        x = -0.75 + U * 1.5
        z = -0.36 + V * 0.72
        ex = np.maximum(np.abs(x) - 0.62, 0) / 0.13
        ez = np.maximum(np.abs(z) - 0.26, 0) / 0.1
        e = np.maximum(ex, ez)
        y = T - np.clip(e, 0, 1) * 0.04 - np.clip(e - 1, 0, None) * 0.5
        return np.stack([np.clip(x, -0.66, 0.66) + np.sign(x) * np.clip(np.abs(x) - 0.66, 0, None) * 0.15,
                         y + 0.003 * np.sin(x * 30) * (e > 1), np.clip(z, -0.29, 0.29) + np.sign(z) * np.clip(np.abs(z) - 0.29, 0, None) * 0.15], -1)
    sheet(30, 16, cloth, C_('velvet', (0.5, 0.0)), uvfn=lambda U, V, P: (P[..., 0] + 0.75, P[..., 2] + 1.2), flip=True)
    hourglass((0.38, T, -0.12), 0.24, 2770)
    skull((-0.52, T, -0.16), 0.75, 0.5, 2771)
    for k, x in enumerate((0.55, 0.62)):
        bottle((x, T, 0.18 - k * 0.1), 0.18 + k * 0.04, 2772 + k, glass='glass_dark', kind=k)
    candle((-0.3, T, -0.22), 0.07, 0.02, 2774)
    chest((-0.95, 0, -0.4), 0.56, 0.42, 0.34, 2775, yaw=0.3, mat='dark', trim='gold')
    chest((0.98, 0, -0.45), 0.5, 0.36, 0.3, 2776, yaw=-0.2, mat='red', trim='iron')
    # a shelf on the back wall: a jackal-headed jar, skulls, a dark bottle
    timber([(-1.2, 1.62, Z0 + 0.14), (1.2, 1.62, Z0 + 0.14)], 0.22, 0.03, W_('dark'), c=0.006, jit=0.003, seed=2780)
    shelf_goods(-1.2, 1.2, 1.64, Z0 + 0.14, 0.2, 2781, ('skull', 'jar', 'bottle', 'candle', 'box'))
    lantern_red((0.95, 1.8, 0.2), H - 1.8 + 0.1)
    empty('lantern', 'stall_' + sid, (0.95, 1.8, 0.2))
    slots = [(x, T, 0.02) for x in (-0.42, 0.0, 0.42)]
    anchors(sid, slots, 0.28, (0.1, 1.5, 2.7), (0.6, 0.92, -0.05), (1.8, 0, 0.75), -0.62)


STALLS = dict(guns=stall_guns, tonics=stall_tonics, counter=stall_counter, fortune=stall_fortune, curios=stall_curios, black=stall_black)


def stalls():
    for sid, (ang, r) in STALL_AT.items():
        p = polar(ang, r)
        yaw = -math.radians(ang)
        empty('stall_' + sid, None, p, yaw)
        with at(p, yaw):
            STALLS[sid]()


# ------------------------------------------------------------------------------- the court's dressing
def flat_rug(key, c, w, d, yaw, seed, lift=0.016):
    """a woven rug lying on the flags: a few soft rucks, one corner turned up"""
    def fn(U, V):
        x = (U - 0.5) * w
        z = (V - 0.5) * d
        q = np.stack([x + seed, np.zeros_like(x), z], -1).reshape(-1, 3)
        y = lift + np.clip(n3(q, 0.7, seed).reshape(x.shape), 0, None) * 0.02
        y = y + np.clip(U + V - 1.82, 0, None) ** 2 * 1.4  # the curled corner
        return np.stack([x, y, z], -1)
    with at(c, yaw):
        sheet(int(w * 6), int(d * 6), fn, Mp('props', 'uniq', key), uvfn=lambda U, V, P: (U, V), flip=True)


def tea_table(p, seed):
    """a low six-legged stand under a big engraved brass tray: a teapot and glasses on it"""
    with at(p, 0.3):
        top = 0.36
        hexa = [np.array([math.cos(a), 0, math.sin(a)]) for a in np.arange(6) / 6 * 2 * math.pi]
        for k, d in enumerate(hexa):
            timber([d * 0.3, d * 0.27 + [0, top - 0.02, 0]], 0.04, 0.04, W_('dark'), jit=0.003, seed=seed + k)
        for y, r in ((0.1, 0.295), (top - 0.03, 0.272)):
            P = [d * r + [0, y, 0] for d in hexa] + [hexa[0] * r + [0, y, 0]]
            timber(P, 0.025, 0.03, W_('dark'), c=0.006, jit=0.002, seed=seed + int(y * 100), caps=(False, False))
        lathe([(0.0, top - 0.005), (0.4, top - 0.005), (0.43, top + 0.01), (0.445, top + 0.035), (0.43, top + 0.035), (0.41, top + 0.012), (0.0, top + 0.006)],
              P_('brass'), n=24, caps=(False, False))
        y = top + 0.006
        with at((0.05, y, -0.05)):  # the teapot
            lathe([(0.0, 0.0), (0.06, 0.0), (0.085, 0.04), (0.08, 0.08), (0.05, 0.11), (0.04, 0.12), (0.045, 0.13)], P_('pewter'), n=12, caps=(False, False))
            lathe([(0.046, 0.128), (0.05, 0.135), (0.03, 0.15), (0.012, 0.16), (0.016, 0.18), (0.0, 0.185)], P_('pewter'), n=10, caps=(False, False))
            tube(np.array([(0.07, 0.05, 0), (0.12, 0.08, 0), (0.15, 0.13, 0), (0.18, 0.15, 0)]), [0.016, 0.011, 0.008, 0.006], P_('pewter'), n=6, caps=(False, False))
            tube(np.array([(-0.07, 0.11, 0), (-0.13, 0.12, 0), (-0.14, 0.06, 0), (-0.08, 0.035, 0)]), 0.008, P_('wooddark'), n=5)
        for k in range(4):
            a = k / 4 * 2 * math.pi + 0.6
            lathe([(0.0, 0.0), (0.02, 0.0), (0.022, 0.03), (0.028, 0.075), (0.029, 0.08)], P_('glass_amber'), n=8, c=(math.cos(a) * 0.26, y, math.sin(a) * 0.26), caps=(False, False))
        jar((-0.18, y, 0.12), 0.08, 0.045, 'faience', seed + 9, lid=True)


def hookah(p, seed):
    with at(p, hsh(seed, 1, 1) * 6):
        lathe([(0.0, 0.0), (0.08, 0.0), (0.13, 0.06), (0.15, 0.13), (0.12, 0.2), (0.05, 0.25), (0.035, 0.28)], P_('glass_blue'), n=12, caps=(False, False))
        lathe([(0.035, 0.27), (0.05, 0.3), (0.03, 0.34), (0.025, 0.5), (0.04, 0.52), (0.02, 0.56), (0.02, 0.62), (0.1, 0.63), (0.11, 0.645), (0.02, 0.65), (0.03, 0.7)],
              P_('brass'), n=10, caps=(False, False))
        lathe([(0.03, 0.7), (0.05, 0.72), (0.06, 0.77), (0.0, 0.775)], P_('terracotta'), n=10, caps=(False, False))
        lathe([(0.055, 0.77), (0.03, 0.785), (0.0, 0.79)], P_('coals'), n=8, jit=0.004, seed=seed, caps=(False, False))
        hose = [(0.02, 0.45, 0.0), (0.12, 0.47, 0.03), (0.25, 0.4, 0.08), (0.36, 0.2, 0.1), (0.42, 0.03, 0.14), (0.55, 0.02, 0.26), (0.7, 0.05, 0.3), (0.78, 0.17, 0.33)]
        tube(np.array(hose), 0.014, C_('kilim', (2.0, 0.5)), n=5, caps=(False, True))


def wagon_wheel(p, yaw, lean, R, seed):
    """a cart wheel leant against the wall: a turned hub, twelve spokes, a felloe in an iron tyre"""
    with at(p, yaw, pitch=lean):
        with at((0, R, 0)):
            with at((0, 0, 0), 0, pitch=math.pi / 2):
                lathe([(0.04, -0.12), (0.07, -0.1), (0.09, -0.04), (0.095, 0.0), (0.09, 0.04), (0.07, 0.1), (0.04, 0.12)], W_('dark'), n=10, caps=(False, False), swap=True)
            for k in range(12):
                a = k / 12 * 2 * math.pi + 0.13
                d = np.array([math.cos(a), math.sin(a), 0])
                timber([d * 0.08, d * (R - 0.06)], 0.035, 0.05, W_('beam'), c=0.008, jit=0.003, seed=seed + k, taper=0.3)
            ring = ring_path((0, 0, 0), R - 0.035, 36, 'z')
            timber(ring, 0.07, 0.075, W_('beam'), c=0.012, jit=0.004, seed=seed + 20, caps=(False, False), up=(0, 0, 1))
            tube(ring_path((0, 0, 0), R + 0.004, 36, 'z'), 0.012, P_('iron'), n=4, caps=(False, False), up=(0, 0, 1))


def cactus_pot(p, seed):
    """a prickly pear in a big terracotta pot: flat pads branching, two red fruits"""
    rng = np.random.default_rng(seed)
    with at(p, rng.random() * 6):
        lathe([(0.16, 0.0), (0.2, 0.03), (0.24, 0.3), (0.27, 0.36), (0.275, 0.4), (0.25, 0.41), (0.23, 0.36)], P_('terracotta'), n=14, jit=0.004, seed=seed, caps=(True, False))
        lathe([(0.23, 0.35), (0.12, 0.37), (0.0, 0.375)], C_('burlap', (0, 0.4)), n=10, caps=(False, False))
        pads = [((0, 0.36, 0), 0.0, 0.0, 0.2), ((0.02, 0.62, 0.0), 0.5, 0.3, 0.16), ((-0.06, 0.6, 0.02), -0.45, -0.2, 0.15), ((0.12, 0.8, 0.01), 0.9, 0.2, 0.12),
                ((-0.14, 0.78, 0.0), -0.8, 0.4, 0.13), ((0.0, 0.84, 0.03), 0.1, 1.2, 0.12)]
        for k, (c, roll, yaw, s) in enumerate(pads):
            with at(c, yaw, (1.0, 1.0, 0.28), roll=roll):
                lathe([(0.0, 0.0), (s * 0.35, s * 0.1), (s * 0.55, s * 0.5), (s * 0.5, s * 0.95), (s * 0.3, s * 1.2), (0.0, s * 1.28)], P_('cactus'), n=10, jit=0.006, seed=seed + k, caps=(False, False))
        for c in ((0.17, 0.98, 0.02), (-0.2, 0.95, 0.0)):
            lathe([(0.0, 0.0), (0.02, 0.005), (0.025, 0.03), (0.018, 0.05), (0.0, 0.055)], P_('powder_red'), n=6, c=c, caps=(False, False))


def court():
    """the middle: rugs, the tea table, cushions, a hookah; braziers either side of the counter"""
    flat_rug('rug_401', (0, 0, 0.3), 3.2, 2.24, 0.04, 401)
    flat_rug('rug_402', (0.1, 0, 4.9), 1.92, 1.28, 0.06, 402)
    flat_rug('rug_402', (-0.12, 0, 6.85), 1.92, 1.28, -0.09, 405)
    flat_rug('rug_403', tuple(polar(-56, 3.9)), 1.92, 1.28, math.radians(56) + 0.1, 403)
    flat_rug('rug_404', tuple(polar(0, 4.3)), 1.28, 1.92, 0.05, 404)
    flat_rug('rug_403', tuple(polar(56, 3.9)), 1.92, 1.28, -math.radians(56) - 0.08, 406)
    tea_table((0, 0, 0.3), 1700)
    for k, (a, r) in enumerate(((0.3, 0.9), (1.9, 0.85), (3.4, 0.95), (4.9, 0.88))):
        cushion((math.cos(a) * r, 0, 0.3 + math.sin(a) * r), 0.26, 0.17, 1710 + k, a)
    hookah((1.05, 0, 0.95), 1720)
    for k, s in enumerate((-1, 1)):
        brazier(k, polar(25 * s, 6.3))


def clutter():
    """goods stacked in the shade of the gallery between the stalls"""
    def at_(ang, r):
        return polar(ang, r), -math.radians(ang)
    p, y = at_(-152, 8.7)
    wagon_wheel(wall_point(-158, 0.12), -math.radians(-158), -0.16, 0.62, 1800)
    barrel(p + [0.3, 0, 0.2], 0.85, 0.3, 1801, yaw=y)
    crate(p + [-0.4, 0, -0.35], 0.6, 0.5, 0.5, 1802, yaw=y + 0.2)
    crate(p + [-0.38, 0.5, -0.38], 0.42, 0.36, 0.4, 1803, yaw=y - 0.15)
    p, y = at_(-124, 8.5)
    for k in range(4):
        sack(p + [(k % 2) * 0.45 - 0.2, 0.0, (k // 2) * 0.4 - 0.2] + ([0, 0.36, 0] if k == 3 else [0, 0, 0]), 1810 + k, 0.95, y + k)
    rope_coil(p + [0.6, 0, 0.5], 0.26, 5, 1815)
    p, y = at_(-97, 8.6)
    barrel(p + [-0.3, 0, 0], 0.9, 0.31, 1820, yaw=y)
    barrel(p + [0.42, 0, 0.15], 0.8, 0.28, 1821, yaw=y + 1)
    crate(p + [0.1, 0, -0.55], 0.55, 0.45, 0.45, 1822, yaw=y + 0.1)
    p, y = at_(-69, 8.5)
    for k, (dx, dz, h, lean) in enumerate(((-0.35, 0, 0.9, 0.0), (0.15, -0.2, 1.0, 0.0), (0.55, 0.15, 0.8, 0.22))):
        amphora(p + [dx, 0, dz], h, 1830 + k, mat='terracotta' if k != 1 else 'bisque', lean=lean)
    basket(p + [-0.1, 0, 0.5], 0.22, 0.22, 1834, fill=P_('powder_yel'))
    p, y = at_(-41, 8.6)
    crate(p + [-0.3, 0, 0], 0.6, 0.55, 0.5, 1840, yaw=y)
    crate(p + [-0.28, 0.55, 0.02], 0.5, 0.4, 0.45, 1841, yaw=y + 0.25)
    crate(p + [0.4, 0, -0.1], 0.5, 0.45, 0.45, 1842, yaw=y - 0.2)
    for k in range(3):
        rolled_rug(p + [0.65 + k * 0.12, 0.75, 0.45], 1.5, 0.1 - k * 0.01, y + math.pi / 2, 1843 + k, pitch=1.25)
    p, y = at_(-14, 8.7)
    jar(p + [-0.3, 0, 0], 0.9, 0.3, 'terracotta', 1850, lid=True, handles=True)
    jar(p + [0.38, 0, 0.1], 0.75, 0.26, 'terracotta', 1851, lid=False, handles=True)
    jar(p + [0.05, 0, 0.5], 0.36, 0.14, 'bisque', 1852, lid=True)
    p, y = at_(14, 8.6)
    for k in range(3):
        sack(p + [k * 0.42 - 0.4, 0, (k % 2) * 0.2], 1860 + k, 1.0, y + k * 0.7)
    basket(p + [0.55, 0, 0.5], 0.26, 0.28, 1864, fill=P_('powder_red'))
    p, y = at_(41, 8.6)
    for k in range(4):
        rolled_rug(p + [0, 0.1 + k * 0.19, 0] + polar(41 + 90, 0.1 * (k % 2)), 1.6, 0.1, y + math.pi / 2, 1870 + k)
    cushion(p + [0.6, 0, 0.6], 0.3, 0.2, 1875, y)
    cushion(p + [0.6, 0.2, 0.6], 0.26, 0.17, 1876, y + 0.4, C_('velvet', (2.0, 0.3)))
    p, y = at_(69, 8.5)
    crate(p + [-0.2, 0, 0], 0.6, 0.5, 0.5, 1880, yaw=y)
    barrel(p + [0.5, 0, 0.2], 0.82, 0.28, 1881, yaw=y)
    chest(p + [-0.25, 0.5, 0.0], 0.5, 0.36, 0.32, 1882, yaw=y + 0.15, mat='teal', trim='brass')
    p, y = at_(97, 8.6)
    for k, (dx, dz, h, lean) in enumerate(((-0.3, 0, 0.85, 0.0), (0.3, 0.1, 0.95, 0.0), (0.0, 0.5, 0.55, 0.0))):
        amphora(p + [dx, 0, dz], h, 1890 + k, mat=('terracotta', 'bisque', 'faience')[k], lean=lean)
    p, y = at_(124, 8.5)
    chest(p + [0, 0, 0], 0.7, 0.5, 0.42, 1900, yaw=y + 0.1, mat='red', trim='brass')
    sack(p + [0.6, 0, 0.3], 1901, 1.0, y)
    sack(p + [-0.6, 0, 0.25], 1902, 0.9, y + 2)
    p, y = at_(152, 8.7)
    barrel(p + [0, 0, 0], 0.85, 0.3, 1910, yaw=y)
    crate(p + [-0.55, 0, -0.2], 0.55, 0.5, 0.5, 1911, yaw=y - 0.25)
    rope_coil(p + [-0.4, 0.5, -0.2], 0.2, 4, 1912)
    for k, sx in enumerate((-1, 1)):
        cactus_pot((sx * 2.25, 0, APO - 0.55), 1920 + k)


def near_floor():
    """the near floor of the court, kept off the keeper's ring: a tongue of sand blown in from the gate, the
    crate that was dragged in and dropped (its lid board sprung, a smaller one tipped over), a split sack
    spilling grain"""
    def tongue(U, Vv):
        z = 9.2 - U * 6.8
        cx = -0.3 - 0.55 * U ** 1.4 + 0.22 * np.sin(U * 5.0)
        w = 0.8 * (1 - U) ** 0.8 + 0.07
        x = cx + (Vv - 0.5) * 2 * w * (1 + 0.15 * np.sin(U * 13 + Vv * 3))
        q = np.stack([x, np.zeros_like(x), z], -1).reshape(-1, 3)
        edge = np.clip(1 - np.abs(Vv - 0.5) * 2, 0, 1) ** 0.7
        hh = (0.045 * (1 - U) ** 0.6 + 0.007) * edge * (1 + 0.35 * n3(q, 0.5, 541).reshape(x.shape)) + 0.004
        return np.stack([x, hh, z], -1)
    sheet(30, 6, tongue, Mp('adobe', 'strip', 'sand'), uvfn=lambda U, Vv, Pp: (Pp[..., 0], Pp[..., 2] * 0.3 % 1.5), flip=True)
    # the dropped load (its drag marks run back toward the gate in the floor)
    crate((1.52, 0, 2.62), 0.56, 0.46, 0.46, 1940, yaw=0.55)
    with at((2.05, 0.2, 2.08), 1.15, roll=math.pi / 2):
        crate((0, 0, 0), 0.4, 0.34, 0.38, 1941)
    timber([(1.02, 0.012, 3.02), (1.62, 0.014, 3.28)], 0.13, 0.022, W_('board'), c=0.005, jit=0.004, seed=1942)
    timber([(1.06, 0.03, 2.3), (1.22, 0.43, 2.4)], 0.12, 0.02, W_('plank', (2.0, 0.2)), c=0.005, jit=0.003, seed=1943, up=(0.9, 0.2, 0.3))
    # the split sack, fallen on its side, its grain run out in a fan with strays round it
    with at((-1.62, 0.22, 2.32), 2.3, roll=1.42):
        sack((0, 0, 0), 1950, 0.82, 0.0)

    def heap(U, Vv):
        a = U * 2 * math.pi
        x, z = -1.18 + np.cos(a) * Vv * 0.42, 2.06 + np.sin(a) * Vv * 0.3
        q = np.stack([x, np.zeros_like(x), z], -1).reshape(-1, 3)
        hh = 0.06 * np.clip(1 - Vv ** 2, 0, 1) ** 1.5 * (1 + 0.3 * n3(q, 0.12, 1951).reshape(x.shape)) + 0.003
        return np.stack([x, hh, z], -1)
    sheet(14, 4, heap, P_('grain'), uvfn=lambda U, Vv, Pp: (Pp[..., 0], Pp[..., 2]))
    for k in range(14):
        a, r = hsh(k, 1, 1952) * 6.28, 0.32 + hsh(k, 2, 1952) * 0.35
        c = (-1.18 + math.cos(a) * r * 1.2, 0.0, 2.06 + math.sin(a) * r * 0.8)
        lathe([(0.0, 0.0), (0.022, 0.003), (0.03, 0.009), (0.012, 0.016), (0.0, 0.017)], P_('grain'), n=5, c=c, caps=(False, False), seed=1953 + k, jit=0.004)


def hall_marks():
    """the hall's anchors: the overview camera, the door, the sun, the sun shafts"""
    empty('hall_cam', None, (0, 3.2, 7.0))
    empty('hall_look', None, (0, 1.65, -2.4))
    empty('door', None, (0, 0, APO + 0.3))
    empty('sun', None, (0, 9, 0), extent=13.5)

    def blocked(p):
        """does the way up toward the sun from p pass over the parapet?"""
        q = np.array(p, float)
        for _ in range(200):
            q = q - SUN * 0.1
            phi = math.degrees(math.atan2(q[0], -q[2]))
            if math.hypot(q[0], q[2]) > wall_r(phi):
                return q[1] < 6.6
            if q[1] > 7.5:
                return False
        return False

    def reach(p):
        """how far the light runs down from p before the floor or the wall stops it"""
        q = np.array(p, float)
        L = 0.0
        while q[1] > 0 and L < 12:
            q = q + SUN * 0.05
            L += 0.05
            phi = math.degrees(math.atan2(q[0], -q[2]))
            if math.hypot(q[0], q[2]) > wall_r(phi) - 0.05:
                break
        return L
    beams = []
    for (tc, tr) in TEARS:
        beams.append((tc, tr * 0.7, reach(tc)))
    cand = [g for g in GAPS if not blocked(g)]
    cand.sort(key=lambda g: math.atan2(g[0], -g[2]))
    for g in cand[::max(1, len(cand) // 5)][:5]:
        beams.append((g, 0.12, reach(g)))
    for i, (top, r, L) in enumerate(beams):
        empty('beam_%d' % i, None, top, r=float(r), len=float(L))


def build_scene():
    build_hall()
    sky()
    stalls()
    court()
    near_floor()
    clutter()
    hall_marks()


# =============================================================================== Blender
def tri_count(bufs):
    return sum(sum(len(f) - 2 for f in b.F) for b in bufs.values())


def assemble(tex, out):
    import bpy
    import bmesh
    from mathutils import Vector, Quaternion
    bpy.ops.wm.read_factory_settings(use_empty=True)
    ROUGH = dict(floor=0.9, adobe=0.95, stone=0.85, frieze=0.85, wood=0.82, cloth=0.95)
    MATS = {}
    for name in MAT:
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        m.use_backface_culling = name != 'cloth'
        nt = m.node_tree
        bsdf = nt.nodes.get('Principled BSDF')
        img = nt.nodes.new('ShaderNodeTexImage')
        img.image = bpy.data.images.load(tex[name])
        img.interpolation = 'Closest'
        nt.links.new(img.outputs['Color'], bsdf.inputs['Base Color'])
        if name == 'props':
            mr = nt.nodes.new('ShaderNodeTexImage')
            mr.image = bpy.data.images.load(tex['props_mr'])
            mr.image.colorspace_settings.name = 'Non-Color'
            mr.interpolation = 'Closest'
            sep = nt.nodes.new('ShaderNodeSeparateColor')
            nt.links.new(mr.outputs['Color'], sep.inputs['Color'])
            nt.links.new(sep.outputs['Green'], bsdf.inputs['Roughness'])
            nt.links.new(sep.outputs['Blue'], bsdf.inputs['Metallic'])
            em = nt.nodes.new('ShaderNodeTexImage')
            em.image = bpy.data.images.load(tex['props_em'])
            em.interpolation = 'Closest'
            nt.links.new(em.outputs['Color'], bsdf.inputs['Emission Color'])
            bsdf.inputs['Emission Strength'].default_value = 1.0
        else:
            bsdf.inputs['Roughness'].default_value = ROUGH[name]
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
        flat = np.concatenate(uvs).astype(np.float32).ravel()
        uvl.data.foreach_set('uv', flat)
        me.polygons.foreach_set('material_index', np.array(mids, np.int32))
        for k in names:
            me.materials.append(MATS[k])
        me.update()
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-6)
        bm.to_mesh(me)
        bm.free()
        me.shade_smooth()
        if hasattr(me, 'set_sharp_from_angle'):
            me.set_sharp_from_angle(angle=math.radians(38))
        return me

    scn = bpy.context.scene
    col = scn.collection
    byname = {}

    def link(ob, parent, pos, yaw, sc=(1, 1, 1)):
        col.objects.link(ob)
        if parent:
            ob.parent = byname[parent]
        p = to_b([pos])[0]
        ob.location = Vector(p)
        ob.rotation_euler = (0.0, 0.0, yaw)
        ob.scale = (sc[0], sc[2], sc[1])
        byname[ob.name] = ob

    def add_empty(e):
        ob = bpy.data.objects.new(e['name'], None)
        ob.empty_display_size = 0.2 if e['parent'] is None else 0.1
        link(ob, e['parent'], e['pos'], e['yaw'])
        for k, v in e['extras'].items():
            ob[k] = v

    # the free empties first (the stalls are parents), then the meshes, then the empties hung on them
    for e in EMPT:
        if e['parent'] is None:
            add_empty(e)
    sun = byname['sun']
    sun.rotation_mode = 'QUATERNION'
    sun.rotation_quaternion = Vector(to_b([SUN])[0]).to_track_quat('-Z', 'Y')
    tris = {}
    # the static set: one mesh per material
    for k, b in STATIC.items():
        me = mesh_of('set_' + k, {k: b})
        ob = bpy.data.objects.new('set_' + k, me)
        link(ob, None, (0, 0, 0), 0.0)
        tris['set_' + k] = tri_count({k: b})
    # the moving parts
    meshes = {}
    for d in OBJS:
        me = meshes[d['share']] if d.get('share') else mesh_of(d['name'], d['bufs'])
        meshes[d['name']] = me
        ob = bpy.data.objects.new(d['name'], me)
        link(ob, d['parent'], d['pos'], d['yaw'], d['scale'])
        if not d.get('share'):
            tris[d['name']] = tri_count(d['bufs'])
    for e in EMPT:
        if e['parent'] is not None:
            add_empty(e)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_extras=True, export_lights=False, export_cameras=False,
                              export_animations=False, export_apply=False, export_image_format='AUTO', export_materials='EXPORT')
    return tris


def main():
    ap = argparse.ArgumentParser(description='build the bazaar set (glTF) for dustUP')
    ap.add_argument('--out', default=os.path.join(ROOT, 'public', 'models', 'bazaar', 'bazaar_set.glb'))
    ap.add_argument('--tex-only', metavar='DIR', help='write the textures to DIR and stop')
    ap.add_argument('--count', action='store_true', help='build the geometry and print triangle counts (no Blender)')
    ap.add_argument('--glyphs', metavar='FONT', help='rebuild the hieroglyph mask sheet from a Noto Sans Egyptian Hieroglyphs font file and stop')
    a = ap.parse_args()
    t0 = time.time()
    if a.glyphs:
        build_glyph_sheet(a.glyphs)
        return
    if a.tex_only:
        write_textures(a.tex_only)
        print('textures in', a.tex_only, '%.1fs' % (time.time() - t0))
        return
    import tempfile
    import shutil
    tmp = tempfile.mkdtemp(prefix='bazaar_tex_')
    try:
        tex = write_textures(tmp)  # (this also lays out the props atlas the geometry maps into)
        build_scene()
        st = {k: tri_count({k: b}) for k, b in STATIC.items()}
        ob = sum(tri_count(d['bufs']) for d in OBJS)
        print('static tris (before welding):', st, 'objects:', ob, 'total:', sum(st.values()) + ob)
        print('objects:', len(OBJS), 'empties:', len(EMPT), '%.1fs' % (time.time() - t0))
        if a.count:
            return
        assemble(tex, a.out)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    print('wrote', a.out, '%.1f MB' % (os.path.getsize(a.out) / 1e6), '%.1fs' % (time.time() - t0))


if __name__ == '__main__':
    main()
