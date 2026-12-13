import cv2, numpy as np, sys

def bg_model(img, mask_known):
    """fit quadratic Lab bg over xy using pixels in mask_known"""
    lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB).astype(np.float32)
    h, w = img.shape[:2]
    ys, xs = np.nonzero(mask_known)
    sel = np.random.default_rng(0).choice(len(xs), min(20000, len(xs)), replace=False)
    xi, yi = xs[sel], ys[sel]
    xs, ys = xi / w, yi / h
    A = np.stack([np.ones_like(xs), xs, ys, xs*xs, ys*ys, xs*ys], 1)
    gy, gx = np.mgrid[0:h, 0:w]
    gx = gx / w; gy = gy / h
    G = np.stack([np.ones_like(gx), gx, gy, gx*gx, gy*gy, gx*gy], -1)
    bg = np.zeros_like(lab)
    for c in range(3):
        coef, *_ = np.linalg.lstsq(A, lab[yi, xi, c], rcond=None)
        bg[..., c] = G @ coef
    return lab, bg

def segment(img, known_bg_mask, hi=30, lo=10, shadow_rows=None):
    lab, bg = bg_model(img, known_bg_mask)
    d = np.sqrt(((lab - bg) ** 2).sum(-1))
    # chroma difference matters more than lightness (shadows are mostly lightness)
    dc = np.sqrt(((lab[..., 1:] - bg[..., 1:]) ** 2).sum(-1))
    dl = lab[..., 0] - bg[..., 0]
    score = np.maximum(dc * 1.6, np.where(dl < 0, -dl * 0.55, dl * 1.0))
    score = np.maximum(score, d * 0.6)
    m = np.full(img.shape[:2], cv2.GC_PR_BGD, np.uint8)
    m[score > lo] = cv2.GC_PR_FGD
    m[score > hi] = cv2.GC_FGD
    m[score < 5] = cv2.GC_BGD
    m[known_bg_mask > 0] = cv2.GC_BGD
    bgd = np.zeros((1, 65)); fgd = np.zeros((1, 65))
    cv2.grabCut(img, m, None, bgd, fgd, 4, cv2.GC_INIT_WITH_MASK)
    fg = np.where((m == cv2.GC_FGD) | (m == cv2.GC_PR_FGD), 255, 0).astype(np.uint8)
    return fg, score

def clean(fg, min_area=1500):
    n, lab, st, _ = cv2.connectedComponentsWithStats(fg, 8)
    out = np.zeros_like(fg)
    for i in range(1, n):
        if st[i, 4] >= min_area:
            out[lab == i] = 255
    # fill holes
    inv = cv2.bitwise_not(out)
    n, lab, st, _ = cv2.connectedComponentsWithStats(inv, 4)
    h, w = fg.shape
    for i in range(1, n):
        x, y, ww, hh, a = st[i]
        if x > 0 and y > 0 and x + ww < w and y + hh < h and a < 6000:
            out[lab == i] = 255
    out = cv2.morphologyEx(out, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    return out

def cutout(img, fg, box, out_path, feather=1.2, target_h=None):
    x0, y0, x1, y1 = box
    sub = img[y0:y1, x0:x1]
    a = fg[y0:y1, x0:x1]
    # keep largest component in box (+ big ones)
    n, lab, st, _ = cv2.connectedComponentsWithStats(a, 8)
    if n > 1:
        big = 1 + np.argmax(st[1:, 4])
        keep = np.zeros_like(a)
        for i in range(1, n):
            if i == big or st[i, 4] > st[big, 4] * 0.012:
                keep[lab == i] = 255
        a = keep
    a = cv2.GaussianBlur(a, (0, 0), feather)
    ys, xs = np.nonzero(a > 10)
    by0, by1, bx0, bx1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    rgba = np.dstack([sub, a])[by0:by1, bx0:bx1]
    # defringe: pull edge colors toward interior to kill beige halo
    alpha = rgba[..., 3].astype(np.float32) / 255
    edge = (alpha > 0.02) & (alpha < 0.95)
    blur = cv2.GaussianBlur(rgba[..., :3].astype(np.float32) * alpha[..., None], (0, 0), 3)
    wsum = cv2.GaussianBlur(alpha, (0, 0), 3)[..., None] + 1e-4
    inner = blur / wsum
    rgb = rgba[..., :3].astype(np.float32)
    rgb[edge] = inner[edge]
    rgba[..., :3] = np.clip(rgb, 0, 255).astype(np.uint8)
    if target_h:
        s = target_h / rgba.shape[0]
        rgba = cv2.resize(rgba, (max(1, int(rgba.shape[1] * s)), target_h), interpolation=cv2.INTER_AREA)
    cv2.imwrite(out_path, rgba)
    return (x0 + bx0, y0 + by0, x0 + bx1, y0 + by1)
