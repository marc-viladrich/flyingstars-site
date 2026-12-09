#!/usr/bin/env python3
"""
Packt Fallstudien-Showfolgen (.fsb v1 -> .fsb v2 + .fsb.br Brotli-11).
FSB v2 (fmt: 4):
  - 2D-Positionen (x, y) als adaptive Least-Squares Catmull-Rom-Splines (nur auf leuchtenden Abschnitten + exakte Nähte),
    optional mit globaler 2D-Affin-Bewegungskompensation (pAff=1). Max. Fehler <= 1.25 px (auf 1000px Bühne).
  - Farben als Chroma-Palette (perzeptuell geclustert, TSP-sortiert) + 16-Stufen-Gamma-Helligkeit (vLut),
    mit fehlergeprüfter adaptiver Farbabtastrate (colDiv in {4,3,2,1}) und Timeline-Sortierung.
  - Schreibt <id>.fsb (FSB v2) und <id>.fsb.br (Brotli q=11).

Aufruf:
  OPENBLAS_NUM_THREADS=1 python3 scripts/showdaten-pack-v2.py [--src <v1-projekte-dir>] [--dst <projekte-dir>] [--report <json>]
"""
import argparse
import glob
import json
import os
import struct
import sys
import time
import uuid
import gzip
import brotli
import numpy as np

MAGIC_V1 = 0x46534201
MAGIC_V2 = 0x46534202
V_LUT = [0, 2, 4, 6, 9, 12, 16, 20, 25, 30, 35, 40, 46, 52, 57, 63]


def decode_fsb_v1(raw: bytes):
    magic, hlen, plen, clen = struct.unpack_from("<IIII", raw, 0)
    magic_be = struct.unpack_from(">I", raw, 0)[0]
    if magic_be != MAGIC_V1:
        raise ValueError(f"Erwarte FSB v1 (0x{MAGIC_V1:08x}), gefunden 0x{magic_be:08x}")
    hdr = json.loads(raw[16:16 + hlen])
    off = 16 + hlen

    def read_s(n):
        nonlocal off
        out = np.empty(n, dtype=np.int32)
        b = raw
        i = 0
        while i < n:
            byte = b[off]; off += 1
            if byte < 128:
                val = byte
            else:
                val = byte & 127
                shift = 7
                while True:
                    byte = b[off]; off += 1
                    val |= (byte & 127) << shift
                    if byte < 128:
                        break
                    shift += 7
            out[i] = (val >> 1) ^ -(val & 1)
            i += 1
        return out

    p = read_s(plen)
    c = read_s(clen)
    return hdr, p, c


def reconstruct_v1(hdr, p, c):
    K = hdr["tracks"]
    FP = len(p) // (3 * K)
    FC = len(c) // K
    p3 = p.reshape(FP, K, 3).astype(np.int64)
    if hdr.get("fmt") == 3:
        pos = np.empty_like(p3)
        pos[0] = p3[0]
        if FP > 1:
            v = p3[1].copy()
            pos[1] = pos[0] + v
            for f in range(2, FP):
                v = v + p3[f]
                pos[f] = pos[f - 1] + v
    else:
        pos = np.cumsum(p3, axis=0)
    col = np.cumsum(c.reshape(FC, K).astype(np.int64), axis=0)
    bits = hdr.get("bits", 6) if hdr.get("fmt") == 3 else 4
    mask = (1 << bits) - 1
    rgb = np.stack([(col >> (2 * bits)) & mask, (col >> bits) & mask, col & mask], axis=-1)
    # Match exact show-data.js gain calculation
    if "gain" in hdr:
        gain = float(hdr["gain"])
    else:
        f_scale = 255.0 / mask
        flat_col = col.reshape(-1)
        peaks = []
        for idx in range(0, len(flat_col), 7):
            cv = int(flat_col[idx])
            if cv:
                r8 = round(((cv >> (2 * bits)) & mask) * f_scale)
                g8 = round(((cv >> bits) & mask) * f_scale)
                b8 = round((cv & mask) * f_scale)
                peaks.append(max(r8, g8, b8))
        peaks.sort()
        p95 = peaks[int(len(peaks) * 0.95)] if peaks else 255
        gain = min(3.0, 255.0 / max(40.0, float(p95)))
    # Scale rgb to 6-bit (0..63) if source was 4-bit
    if bits != 6:
        rgb = np.round(rgb * (63.0 / mask)).astype(np.int64)
    return pos, col, rgb, gain


def varint_u(arr) -> bytes:
    out = bytearray()
    for v in arr:
        v = int(v)
        if v < 0:
            raise ValueError(f"Negative uvarint: {v}")
        while v >= 128:
            out.append((v & 127) | 128)
            v >>= 7
        out.append(v)
    return bytes(out)


def varint_s(arr) -> bytes:
    a = np.asarray(arr, dtype=np.int32).reshape(-1)
    zz = ((a.astype(np.int64) << 1) ^ (a.astype(np.int64) >> 31)) & 0xFFFFFFFF
    out = bytearray()
    for v in zz.tolist():
        while v >= 128:
            out.append((v & 127) | 128)
            v >>= 7
        out.append(v)
    return bytes(out)


def br_len(b: bytes) -> int:
    return len(brotli.compress(b, quality=11))


def build_cr_basis(ts, FP):
    m = len(ts)
    B = np.zeros((FP, m), dtype=np.float64)
    if m == 1:
        B[:, 0] = 1.0
        return B
    S = np.zeros((m, m), dtype=np.float64)
    if m == 2:
        inv_dt = 1.0 / max(1, int(ts[1] - ts[0]))
        S[0, 0] = -inv_dt; S[0, 1] = inv_dt
        S[1, 0] = -inv_dt; S[1, 1] = inv_dt
    else:
        d0 = float(ts[1] - ts[0])
        S[0, 0] = -1.0 / d0; S[0, 1] = 1.0 / d0
        dn = float(ts[-1] - ts[-2])
        S[-1, -2] = -1.0 / dn; S[-1, -1] = 1.0 / dn
        for i in range(1, m - 1):
            dt0 = float(ts[i] - ts[i - 1])
            dt1 = float(ts[i + 1] - ts[i])
            w = dt0 + dt1
            S[i, i - 1] = -dt1 / (dt0 * w)
            S[i, i] = (dt1 / dt0 - dt0 / dt1) / w
            S[i, i + 1] = dt0 / (dt1 * w)
    for i in range(m - 1):
        t0, t1 = int(ts[i]), int(ts[i + 1])
        dt = t1 - t0
        end = dt + (1 if i == m - 2 else 0)
        u = np.arange(0, end, dtype=np.float64) / dt
        u2 = u * u
        u3 = u2 * u
        h00 = 2 * u3 - 3 * u2 + 1
        h10 = (u3 - 2 * u2 + u) * dt
        h01 = -2 * u3 + 3 * u2
        h11 = (u3 - u2) * dt
        rows = slice(t0, t0 + end)
        B[rows, i] += h00
        B[rows, i + 1] += h01
        B[rows, :] += h10[:, None] * S[i][None, :] + h11[:, None] * S[i + 1][None, :]
    return B


def fit_lsq_cr_track(raw_k, need, eps, quant, knot_step=2):
    FP = raw_k.shape[0]
    if FP <= 1:
        v0 = np.round(raw_k[0] / quant).astype(np.int32)
        return np.array([0], dtype=np.int32), v0[None, :], 0.0, 0.0, 0

    if not np.any(need):
        v0 = np.round(raw_k[0] / quant).astype(np.int32)
        return np.array([0], dtype=np.int32), v0[None, :], 0.0, 0.0, 0

    # Check constant track (1 knot)
    v_med = np.round(np.median(raw_k[need], axis=0) / quant).astype(np.int32)
    diff_c = raw_k[need] - v_med * quant
    if (np.max(np.abs(diff_c)) <= eps
            and np.max(np.abs(raw_k[0] - v_med * quant)) <= eps
            and np.max(np.abs(raw_k[-1] - v_med * quant)) <= eps):
        return (np.array([0], dtype=np.int32), v_med[None, :],
                float(np.max(np.abs(diff_c))), float(np.sum(diff_c ** 2)), diff_c.size)

    v_start = np.round(raw_k[0] / quant).astype(np.int32)
    v_end = np.round(raw_k[-1] / quant).astype(np.int32)
    knots = [0, FP - 1]
    need_idx = np.flatnonzero(need)

    def solve_vals(k_list, use_lsq=True):
        ts = np.array(k_list, dtype=np.int32)
        B = build_cr_basis(ts, FP)
        m = len(ts)
        if m == 2:
            vals_q = np.vstack([v_start, v_end])
        elif not use_lsq:
            vals_q = np.round(raw_k[ts] / quant).astype(np.int32)
            vals_q[0] = v_start
            vals_q[-1] = v_end
        else:
            Bn = B[need_idx]
            rhs = raw_k[need_idx] - Bn[:, 0:1] * (v_start * quant) - Bn[:, -1:] * (v_end * quant)
            Bi = Bn[:, 1:-1]
            # Small ridge toward exact sample values prevents ill-conditioning across dark gaps
            raw_i = raw_k[ts[1:-1]]
            reg = 1e-2
            A_reg = np.vstack([Bi, reg * np.eye(m - 2)])
            b_reg = np.vstack([rhs, reg * raw_i])
            sol, _, _, _ = np.linalg.lstsq(A_reg, b_reg, rcond=None)
            vi = np.round(sol / quant).astype(np.int32)
            vals_q = np.vstack([v_start, vi, v_end])
            # If LSQ produced worse max error than exact knot interpolation, take exact!
            pred_lsq = B @ (vals_q.astype(np.float64) * quant)
            err_lsq = np.max(np.abs(raw_k - pred_lsq), axis=1)
            err_lsq[~need] = 0.0
            vals_ex = np.round(raw_k[ts] / quant).astype(np.int32)
            vals_ex[0] = v_start; vals_ex[-1] = v_end
            pred_ex = B @ (vals_ex.astype(np.float64) * quant)
            err_ex = np.max(np.abs(raw_k - pred_ex), axis=1)
            err_ex[~need] = 0.0
            if np.max(err_ex) < np.max(err_lsq):
                return ts, vals_ex, err_ex, pred_ex
            return ts, vals_q, err_lsq, pred_lsq
        pred = B @ (vals_q.astype(np.float64) * quant)
        err = np.max(np.abs(raw_k - pred), axis=1)
        err[~need] = 0.0
        return ts, vals_q, err, pred

    use_lsq = True
    for _ in range(FP):
        ts, vals_q, err, pred = solve_vals(knots, use_lsq)
        wf = int(np.argmax(err))
        if err[wf] <= eps:
            break
        cand = int(round(wf / knot_step) * knot_step)
        cand = max(1, min(FP - 2, cand))
        if cand in knots:
            cand = wf
        if cand in knots:
            # Corner right at an existing knot: switch to exact interpolation & insert neighbor
            use_lsq = False
            ts, vals_q, err, pred = solve_vals(knots, False)
            wf = int(np.argmax(err))
            if err[wf] <= eps:
                break
            if wf not in knots:
                cand = wf
            else:
                break
        knots.append(cand)
        knots.sort()

    # Backward prune redundant knots
    i = 1
    while i < len(knots) - 1:
        cand_list = knots[:i] + knots[i + 1:]
        _, _, cerr, _ = solve_vals(cand_list, use_lsq)
        if np.max(cerr) <= eps:
            knots = cand_list
        else:
            i += 1

    ts, vals_q, err, pred = solve_vals(knots, use_lsq)
    diff = (raw_k - pred)[need]
    max_e = float(np.max(np.abs(diff)))
    assert max_e <= eps + 0.5, f"Spline max_err {max_e:.2f} exceeded eps {eps}"
    return ts, vals_q, max_e, float(np.sum(diff ** 2)), diff.size


def encode_positions_mode(pos_in, lit_p, eps=2.5, quant=3, use_affine=False):
    FP, K, D = pos_in.shape
    work = pos_in.astype(np.float64)
    prefix_bytes = b""

    if use_affine and D == 2 and FP > 2 and K >= 4:
        # Exact integer-quantized affine transform matching JS decoder!
        pos0_q = np.round(pos_in[0]).astype(np.int32) # [K, 2] in q=1000 units
        X0 = np.hstack([pos0_q.astype(np.float64) / 1000.0, np.ones((K, 1))]) # [K, 3]
        pinv = np.linalg.pinv(X0)
        aff_abs = np.empty((FP, 6), dtype=np.int32)
        pred_aff = np.empty((FP, K, 2), dtype=np.float64)
        for f in range(FP):
            # Solve X0 @ A_f = pos_in[f] / 1000.0
            A_f = pinv @ (pos_in[f].astype(np.float64) / 1000.0) # [3, 2]
            m00 = int(round(A_f[0, 0] * 10000.0))
            m01 = int(round(A_f[0, 1] * 10000.0))
            m10 = int(round(A_f[1, 0] * 10000.0))
            m11 = int(round(A_f[1, 1] * 10000.0))
            t0 = int(round(A_f[2, 0] * 1000.0))
            t1 = int(round(A_f[2, 1] * 1000.0))
            aff_abs[f] = [m00, m01, m10, m11, t0, t1]
            # Exact reconstruction in q=1000 units:
            bx = pos0_q[:, 0].astype(np.float64) / 1000.0
            by = pos0_q[:, 1].astype(np.float64) / 1000.0
            pred_aff[f, :, 0] = (bx * (m00 * 1e-4) + by * (m10 * 1e-4)) * 1000.0 + t0
            pred_aff[f, :, 1] = (bx * (m01 * 1e-4) + by * (m11 * 1e-4)) * 1000.0 + t1
        work = pos_in.astype(np.float64) - pred_aff
        aff_diff = np.empty_like(aff_abs)
        aff_diff[0] = aff_abs[0]
        aff_diff[1:] = aff_abs[1:] - aff_abs[:-1]
        prefix_bytes = varint_s(pos0_q.reshape(-1)) + varint_s(aff_diff.reshape(-1))

    counts, dt_raw, rx0, ry0, rz0, rx_res, ry_res, rz_res = [], [], [], [], [], [], [], []
    max_err = 0.0
    rms_sq = 0.0
    rms_n = 0
    all_even = True

    for k in range(K):
        ts, vals, e, sq, n = fit_lsq_cr_track(work[:, k, :], lit_p[:, k], eps, quant, knot_step=2)
        if e > max_err:
            max_err = e
        rms_sq += sq
        rms_n += n
        cnt = len(ts)
        counts.append(cnt)
        rx0.append(int(vals[0, 0]))
        ry0.append(int(vals[0, 1]))
        if D == 3:
            rz0.append(int(vals[0, 2]))
        if cnt <= 1:
            continue
        for i in range(1, cnt - 1):
            dt = int(ts[i] - ts[i - 1])
            if dt % 2 != 0:
                all_even = False
            dt_raw.append(dt)
        for i in range(1, cnt):
            if i == 1:
                px, py = int(vals[0, 0]), int(vals[0, 1])
                pz = int(vals[0, 2]) if D == 3 else 0
            else:
                dt_p = int(ts[i - 1] - ts[i - 2])
                dt_c = int(ts[i] - ts[i - 1])
                # Match JS Math.round (half towards +infinity) using floor(x + 0.5)
                px = int(vals[i - 1, 0]) + int(np.floor(((int(vals[i - 1, 0]) - int(vals[i - 2, 0])) * dt_c) / dt_p + 0.5))
                py = int(vals[i - 1, 1]) + int(np.floor(((int(vals[i - 1, 1]) - int(vals[i - 2, 1])) * dt_c) / dt_p + 0.5))
                if D == 3:
                    pz = int(vals[i - 1, 2]) + int(np.floor(((int(vals[i - 1, 2]) - int(vals[i - 2, 2])) * dt_c) / dt_p + 0.5))
            rx_res.append(int(vals[i, 0]) - px)
            ry_res.append(int(vals[i, 1]) - py)
            if D == 3:
                rz_res.append(int(vals[i, 2]) - pz)

    p_step = 2 if (all_even and len(dt_raw) > 0) else 1
    dt_enc = [d // p_step for d in dt_raw]
    if D == 3:
        blob = (prefix_bytes + varint_u(counts) + varint_u(dt_enc)
                + varint_s(rx0) + varint_s(ry0) + varint_s(rz0)
                + varint_s(rx_res) + varint_s(ry_res) + varint_s(rz_res))
    else:
        blob = prefix_bytes + varint_u(counts) + varint_u(dt_enc) + varint_s(rx0) + varint_s(ry0) + varint_s(rx_res) + varint_s(ry_res)
    rms = float(np.sqrt(rms_sq / max(1, rms_n)))
    return blob, p_step, max_err, rms


def eval_temporal_err(rgb, col_div, hdr, show_cfg, scene_cfg):
    if col_div == 1:
        return 0.0, 0.0, 0.0
    FC = rgb.shape[0]
    idx_f = list(range(0, FC, col_div))
    if idx_f[-1] != FC - 1:
        idx_f.append(FC - 1)
    if len(idx_f) < 2:
        return 999.0, 999.0, 999.0
    sub = rgb[idx_f].astype(np.float64)
    rec = np.empty_like(rgb, dtype=np.float64)
    for i in range(len(idx_f) - 1):
        a, b = idx_f[i], idx_f[i + 1]
        d = b - a
        t = (np.arange(0, d + (1 if i == len(idx_f) - 2 else 0)) / d)[:, None, None]
        rec[a:a + len(t)] = sub[i] * (1.0 - t) + sub[i + 1] * t
    lt = scene_cfg.get("lightTime", show_cfg.get("lightTime", 0))
    speed = show_cfg.get("speed", 1.0) * scene_cfg.get("speed", 1.0)
    if lt > 0:
        min_spd = speed * min(0.5, show_cfg.get("storyStyle", {}).get("speed", 1.0))
        k_rc = 1.0 - np.exp(-((1.0 / hdr["colFps"]) / min_spd) / lt)
        fo = np.zeros_like(rec); fr = np.zeros_like(rec)
        fo[0] = rgb[0]; fr[0] = rec[0]
        for f in range(1, FC):
            fo[f] = fo[f - 1] + (rgb[f] - fo[f - 1]) * k_rc
            fr[f] = fr[f - 1] + (rec[f] - fr[f - 1]) * k_rc
        diff = np.abs(fo - fr) * (255.0 / 63.0)
    else:
        diff = np.abs(rgb - rec) * (255.0 / 63.0)
    lm = (rgb.max(axis=2) > 0) | (rec.max(axis=2) > 0)
    if not np.any(lm):
        return 0.0, 0.0, 0.0
    return float(np.mean(diff[lm])), float(np.percentile(diff[lm], 95)), float(np.percentile(diff[lm], 99))


def encode_colors(rgb, hdr, show_cfg, scene_cfg):
    FC, K, _ = rgb.shape
    lut = np.array(V_LUT, dtype=np.float64)

    # Error-guarded adaptive colDiv
    best_div = 1
    for cdiv in [4, 3, 2]:
        if FC <= cdiv + 1:
            continue
        tmae, tp95, tp99 = eval_temporal_err(rgb, cdiv, hdr, show_cfg, scene_cfg)
        if tmae <= 1.8 and tp95 <= 7.0 and tp99 <= 18.0:
            best_div = cdiv
            break

    idx_f = list(range(0, FC, best_div))
    if idx_f[-1] != FC - 1:
        idx_f.append(FC - 1)
    sub = rgb[idx_f].astype(np.float64)
    cF = sub.shape[0]

    V_raw = sub.max(axis=2)
    nz = V_raw > 0
    V_idx = np.zeros((cF, K), dtype=np.int32)
    if np.any(nz):
        V_idx[nz] = 1 + np.argmin(np.abs(V_raw[nz, None] - lut[None, 1:]), axis=1)

    V_safe = np.maximum(V_raw, 1.0)[:, :, None]
    C_norm = np.round(sub / V_safe * 63.0).astype(np.int32)
    lit_c, lit_w = C_norm[nz], V_raw[nz]

    if len(lit_c) == 0:
        centers_i = np.array([[63, 63, 63]], dtype=np.int32)
    else:
        c4 = lit_c >> 2
        keys = (c4[:, 0] << 8) | (c4[:, 1] << 4) | c4[:, 2]
        ukeys, inv = np.unique(keys, return_inverse=True)
        w_sum = np.bincount(inv, weights=lit_w)
        c_mean = np.zeros((len(ukeys), 3))
        for d in range(3):
            c_mean[:, d] = np.bincount(inv, weights=lit_c[:, d] * lit_w) / np.maximum(1e-6, w_sum)
        ord_w = np.argsort(-w_sum)
        centers = []
        for idx in ord_w:
            c_ = c_mean[idx]
            if not centers or np.min(np.max(np.abs(np.array(centers) - c_), axis=1)) > 7.5:
                centers.append(c_)
        centers = np.array(centers, dtype=np.float64)
        if len(centers) > 1:
            used = np.zeros(len(centers), dtype=bool)
            tsp = [0]; used[0] = True
            for _ in range(len(centers) - 1):
                nxt = int(np.argmin(np.sum((centers - centers[tsp[-1]]) ** 2, axis=1) + used * 1e9))
                tsp.append(nxt); used[nxt] = True
            centers = centers[tsp]
        centers_i = np.clip(np.round(centers).astype(np.int32), 0, 63)

    c_counts, c_dt, c_didx = [], [], []
    dense_c = np.zeros((cF, K), dtype=np.int32)
    rec_C = np.zeros((cF, K, 3), dtype=np.float64)
    for k in range(K):
        last_cid = -1; last_t = 0; evs = 0
        for f in range(cF):
            v = V_raw[f, k]
            if v > 0:
                if last_cid >= 0 and np.max(np.abs(centers_i[last_cid] * (v / 63.0) - sub[f, k])) <= 2.5:
                    dense_c[f, k] = last_cid; rec_C[f, k] = centers_i[last_cid]; continue
                cid = int(np.argmin(np.max(np.abs(centers_i * (v / 63.0) - sub[f, k]), axis=1)))
                if cid != last_cid:
                    c_dt.append(f - last_t)
                    c_didx.append(cid - (last_cid if last_cid >= 0 else 0))
                    last_t = f; last_cid = cid; evs += 1
                dense_c[f, k] = cid; rec_C[f, k] = centers_i[cid]
            elif last_cid >= 0:
                dense_c[f, k] = last_cid
        c_counts.append(evs)

    # Full reconstructed error check
    scale_rgb = 255.0 / (63.0 * 63.0)
    rec_sub = np.clip(np.round(rec_C * (lut[V_idx][:, :, None] * scale_rgb)), 0, 255)
    rec_sub[V_idx == 0] = 0
    if best_div == 1:
        rec = rec_sub
    else:
        rec = np.empty((FC, K, 3), dtype=np.float64)
        for i in range(cF - 1):
            a, b = idx_f[i], idx_f[i + 1]; d = b - a
            t = (np.arange(0, d + (1 if i == cF - 2 else 0)) / d)[:, None, None]
            rec[a:a + len(t)] = np.round(rec_sub[i] * (1.0 - t) + rec_sub[i + 1] * t)
    orig255 = np.round(rgb.astype(np.float64) * (255.0 / 63.0))
    lt = scene_cfg.get("lightTime", show_cfg.get("lightTime", 0))
    speed = show_cfg.get("speed", 1.0) * scene_cfg.get("speed", 1.0)
    if lt > 0:
        min_spd = speed * min(0.5, show_cfg.get("storyStyle", {}).get("speed", 1.0))
        k_rc = 1.0 - np.exp(-((1.0 / hdr["colFps"]) / min_spd) / lt)
        fo = np.zeros_like(rec); fr = np.zeros_like(rec)
        fo[0] = orig255[0]; fr[0] = rec[0]
        for f in range(1, FC):
            fo[f] = fo[f - 1] + (orig255[f] - fo[f - 1]) * k_rc
            fr[f] = fr[f - 1] + (rec[f] - fr[f - 1]) * k_rc
        diff = np.abs(fo - fr)
    else:
        diff = np.abs(orig255 - rec)
    lm = (orig255.max(axis=2) > 0) | (rec.max(axis=2) > 0)
    mae = float(np.mean(diff[lm])) if np.any(lm) else 0.0
    p95 = float(np.percentile(diff[lm], 95)) if np.any(lm) else 0.0

    # Timeline-similarity track ordering
    Vf = V_idx.T.astype(np.float32)
    step_s = max(1, cF // 100)
    Vs = Vf[:, ::step_s]
    used = np.zeros(K, dtype=bool)
    cur = int(np.argmin(np.sum(V_idx > 0, axis=0)))
    order = [cur]; used[cur] = True
    for _ in range(K - 1):
        dists = np.sum(np.abs(Vs - Vs[cur]), axis=1)
        dists[used] = 1e12
        nxt = int(np.argmin(dists))
        order.append(nxt); used[nxt] = True; cur = nxt
    order = np.array(order, dtype=np.int32)
    perm_b = varint_s(np.diff(order, prepend=0))

    ch_sp = varint_u(c_counts) + varint_u(c_dt) + varint_s(c_didx)
    Vo = V_idx[:, order]
    Co = dense_c[:, order]
    flat = Vo.T.reshape(-1)
    if len(flat) % 2:
        flat = np.append(flat, 0)
    nib = ((flat[0::2] << 4) | flat[1::2]).astype(np.uint8).tobytes()

    candidates = [
        (0, ch_sp + V_idx.T.astype(np.uint8).tobytes()),
        (1, ch_sp + np.diff(V_idx.T, axis=1, prepend=0).astype(np.int8).tobytes()),
        (2, perm_b + ch_sp + Vo.T.astype(np.uint8).tobytes()),
        (3, perm_b + ch_sp + nib),
    ]
    dc_o = np.diff(Co, axis=0, prepend=0)
    if len(centers_i) <= 128 and np.max(np.abs(dc_o)) <= 127:
        candidates.append((4, perm_b + dc_o.T.astype(np.int8).tobytes() + Vo.T.astype(np.uint8).tobytes()))

    c_mode, best_blob = min(candidates, key=lambda x: br_len(x[1]))
    pal_flat = centers_i.reshape(-1).tolist()
    return best_blob, best_div, cF, c_mode, pal_flat, mae, p95


def pack_clip(src_path, dst_path, show_cfg, scene_cfg, dims=2):
    raw_v1 = open(src_path, "rb").read()
    old_raw = len(raw_v1)
    old_gz = len(gzip.compress(raw_v1, 6))
    hdr, p, c = decode_fsb_v1(raw_v1)
    pos, col, rgb, gain = reconstruct_v1(hdr, p, c)
    K = hdr["tracks"]
    FP = pos.shape[0]
    FC = col.shape[0]

    # For stillFade scenes (like statia/s17), show-sequence.js ONLY ever samples t = still!
    if scene_cfg.get("stillFade") and "still" in scene_cfg:
        still_t = float(scene_cfg["still"])
        fp_s = max(0, min(FP - 1, int(round(still_t * hdr["posFps"]))))
        fc_s = max(0, min(FC - 1, int(round(still_t * hdr["colFps"]))))
        pos[:] = pos[fp_s:fp_s + 1]
        col[:] = col[fc_s:fc_s + 1]
        rgb[:] = rgb[fc_s:fc_s + 1]

    # Build lit_p mask (+/-2 pos frames + exact endpoints for seamless transitions)
    lit_c = col > 0
    lit_p = np.zeros((FP, K), dtype=bool)
    pos_fps = hdr["posFps"]
    col_fps = hdr["colFps"]
    for fc in range(FC):
        fp_c = int(round((fc / col_fps) * pos_fps))
        for df in (-2, -1, 0, 1, 2):
            idx = fp_c + df
            if 0 <= idx < FP:
                lit_p[idx] |= lit_c[fc]
    lit_p[0] = True
    lit_p[-1] = True
    if FP > 1:
        lit_p[1] = True
        lit_p[-2] = True

    pos_in = pos[:, :, :dims]
    p_blob0, p_step0, p_max0, p_rms0 = encode_positions_mode(pos_in, lit_p, eps=2.5, quant=3, use_affine=False)
    p_blob, p_step, p_max, p_rms, p_aff = p_blob0, p_step0, p_max0, p_rms0, 0
    # Only try global affine for 2D if affine prediction explains >30% of motion variance (fast O(FP*K) pre-check)
    if dims == 2 and FP > 2 and K >= 100:
        pos_xy = pos_in
        X0 = np.hstack([pos_xy[0].astype(np.float64), np.ones((K, 1))])
        pinv = np.linalg.pinv(X0)
        d_raw = pos_xy.astype(np.float64) - pos_xy[0:1].astype(np.float64)
        var_raw = float(np.mean(d_raw ** 2))
        if var_raw > 25.0:
            var_res = 0.0
            for f in range(0, FP, max(1, FP // 20)):
                A_f = pinv @ pos_xy[f].astype(np.float64)
                var_res += float(np.mean((pos_xy[f].astype(np.float64) - X0 @ A_f) ** 2))
            var_res /= len(range(0, FP, max(1, FP // 20)))
            if var_res < 0.70 * var_raw:
                p_blob1, p_step1, p_max1, p_rms1 = encode_positions_mode(pos_xy, lit_p, eps=2.5, quant=3, use_affine=True)
                if br_len(p_blob1) + 64 < br_len(p_blob0):
                    p_blob, p_step, p_max, p_rms, p_aff = p_blob1, p_step1, p_max1, p_rms1, 1

    c_blob, col_div, cF, c_mode, pal_flat, c_mae, c_p95 = encode_colors(rgb, hdr, show_cfg, scene_cfg)

    v2_hdr = {
        "id": hdr["id"],
        "fmt": 4,
        **({"dims": 3} if dims == 3 else {}),
        "tracks": K,
        "FP": FP,
        "FC": FC,
        "posFps": pos_fps,
        "colFps": col_fps,
        "duration": hdr["duration"],
        "q": hdr["q"],
        "pq": 3,
        "pStep": p_step,
        "pAff": p_aff,
        "colDiv": col_div,
        "cF": cF,
        "cMode": c_mode,
        "box": hdr["box"],
        "lit": hdr["lit"],
        "gain": round(gain, 5),
        "vLut": V_LUT,
        "pal": pal_flat,
    }
    hdr_bytes = json.dumps(v2_hdr, separators=(",", ":")).encode("utf-8")
    prefix = struct.pack(">I", MAGIC_V2) + struct.pack("<I", len(hdr_bytes))
    full_v2 = prefix + hdr_bytes + p_blob + c_blob
    full_br = brotli.compress(full_v2, quality=11)
    full_gz = gzip.compress(full_v2, 9)

    # Atomic write .fsb and .fsb.br
    for target, data in [(dst_path, full_v2), (dst_path + ".br", full_br)]:
        tmp = f"{target}.{uuid.uuid4().hex}.tmp"
        with open(tmp, "wb") as fh:
            fh.write(data)
        os.replace(tmp, target)

    return {
        "id": hdr["id"],
        "tracks": K,
        "FP": FP,
        "FC": FC,
        "old_raw": old_raw,
        "old_gz": old_gz,
        "new_raw": len(full_v2),
        "new_gz": len(full_gz),
        "new_br": len(full_br),
        "p_aff": p_aff,
        "p_step": p_step,
        "col_div": col_div,
        "c_mode": c_mode,
        "pal_n": len(pal_flat) // 3,
        "pos_max_px": round(p_max * 0.5, 2),
        "pos_rms_px": round(p_rms * 0.5, 2),
        "col_mae_255": round(c_mae, 2),
        "col_p95_255": round(c_p95, 2),
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True, help="Source directory (projekte/ for 2D shows or szenen/showclips for 3D clips)")
    ap.add_argument("--dst", required=True, help="Destination directory (writes FSB v2 + .br)")
    ap.add_argument("--mode", choices=["shows", "clips"], default="shows", help="Pack 2D case-study shows or 3D showclips")
    ap.add_argument("--report", default="", help="Optional JSON report path")
    ap.add_argument("--only", nargs="*", default=[], help="Optional project slugs or clip IDs to process")
    args = ap.parse_args()

    t0 = time.time()
    if args.mode == "clips":
        files = sorted(glob.glob(os.path.join(args.src, "*.fsb")))
        stats = []
        print(f"{'clip':26s} {'K':>4s} {'FP':>4s} | {'OLD raw':>8s} {'OLD gz':>7s} | {'NEW raw':>8s} {'NEW gz':>7s} {'NEW br':>7s} | {'raw/br':>6s} {'gz/br':>6s} | {'maxPx':>5s} {'MAE':>4s}")
        print("-" * 116)
        for src_f in files:
            name = os.path.basename(src_f)
            cid = name[:-4]
            if args.only and cid not in args.only:
                continue
            dst_f = os.path.join(args.dst, name)
            st = pack_clip(src_f, dst_f, {}, {}, dims=3)
            stats.append(st)
            print(f"{cid:26s} {st['tracks']:4d} {st['FP']:4d} | {st['old_raw']/1024:7.1f}K {st['old_gz']/1024:6.1f}K | "
                  f"{st['new_raw']/1024:7.1f}K {st['new_gz']/1024:6.1f}K {st['new_br']/1024:6.1f}K | "
                  f"{st['old_raw']/st['new_br']:5.1f}x {st['old_gz']/st['new_br']:5.2f}x | {st['pos_max_px']:5.2f} {st['col_mae_255']:4.1f}", flush=True)
        g_old_raw = sum(x["old_raw"] for x in stats)
        g_old_gz = sum(x["old_gz"] for x in stats)
        g_new_raw = sum(x["new_raw"] for x in stats)
        g_new_gz = sum(x["new_gz"] for x in stats)
        g_new_br = sum(x["new_br"] for x in stats)
        print("-" * 116)
        print(f"{'TOTAL':26s} {len(stats):4d} {'':>4s} | {g_old_raw/1024:7.1f}K {g_old_gz/1024:6.1f}K | "
              f"{g_new_raw/1024:7.1f}K {g_new_gz/1024:6.1f}K {g_new_br/1024:6.1f}K | "
              f"{g_old_raw/g_new_br:5.1f}x {g_old_gz/g_new_br:5.2f}x | elapsed={time.time()-t0:.1f}s")
        if args.report:
            with open(args.report, "w") as fh:
                json.dump({"clips": stats, "totals": {
                    "clips": len(stats), "old_raw": g_old_raw, "old_gz": g_old_gz,
                    "new_raw": g_new_raw, "new_gz": g_new_gz, "new_br": g_new_br,
                    "ratio_raw_to_br": round(g_old_raw / g_new_br, 2),
                    "ratio_gz_to_br": round(g_old_gz / g_new_br, 2),
                }}, fh, indent=2)
        return

    shows = sorted(glob.glob(os.path.join(args.src, "*", "showfolge.json")))
    report = {"shows": {}, "totals": {}}
    g_old_raw = g_old_gz = g_new_raw = g_new_gz = g_new_br = 0
    g_clips = 0

    print(f"{'show':24s} {'clips':>5s} | {'OLD raw':>8s} {'OLD gz':>7s} | {'NEW raw':>8s} {'NEW gz':>7s} {'NEW br':>7s} | {'1st OLD->NEW':>14s} | {'ratio':>6s} | {'maxPx':>5s} {'MAE':>4s}")
    print("-" * 116)

    for idx_path in shows:
        slug = os.path.basename(os.path.dirname(idx_path))
        if args.only and slug not in args.only:
            continue
        show_cfg = json.load(open(idx_path))
        show_stats = []
        for sc in show_cfg["scenes"]:
            cid = sc["id"]
            src_f = os.path.join(args.src, slug, "showfolge", f"{cid}.fsb")
            dst_f = os.path.join(args.dst, slug, "showfolge", f"{cid}.fsb")
            st = pack_clip(src_f, dst_f, show_cfg, sc)
            st["storyOnly"] = bool(sc.get("storyOnly"))
            show_stats.append(st)

        s_old_raw = sum(x["old_raw"] for x in show_stats)
        s_old_gz = sum(x["old_gz"] for x in show_stats)
        s_new_raw = sum(x["new_raw"] for x in show_stats)
        s_new_gz = sum(x["new_gz"] for x in show_stats)
        s_new_br = sum(x["new_br"] for x in show_stats)
        first = next((x for x in show_stats if not x["storyOnly"]), show_stats[0])
        worst_px = max(x["pos_max_px"] for x in show_stats)
        avg_mae = sum(x["col_mae_255"] for x in show_stats) / len(show_stats)

        g_old_raw += s_old_raw; g_old_gz += s_old_gz
        g_new_raw += s_new_raw; g_new_gz += s_new_gz; g_new_br += s_new_br
        g_clips += len(show_stats)

        report["shows"][slug] = {
            "clips": show_stats,
            "first": first,
            "old_raw": s_old_raw,
            "old_gz": s_old_gz,
            "new_raw": s_new_raw,
            "new_gz": s_new_gz,
            "new_br": s_new_br,
            "ratio_gz_to_br": round(s_old_gz / s_new_br, 2),
            "ratio_raw_to_br": round(s_old_raw / s_new_br, 2),
            "worst_pos_px": worst_px,
            "avg_col_mae_255": round(avg_mae, 2),
        }

        f_str = f"{first['old_gz']/1024:5.1f}->{first['new_br']/1024:4.1f}K"
        print(f"{slug:24s} {len(show_stats):5d} | {s_old_raw/1024:7.1f}K {s_old_gz/1024:6.1f}K | "
              f"{s_new_raw/1024:7.1f}K {s_new_gz/1024:6.1f}K {s_new_br/1024:6.1f}K | {f_str:>14s} | {s_old_gz/s_new_br:5.2f}x | {worst_px:5.2f} {avg_mae:4.1f}", flush=True)

    print("-" * 116)
    print(f"{'TOTAL':24s} {g_clips:5d} | {g_old_raw/1024:7.1f}K {g_old_gz/1024:6.1f}K | "
          f"{g_new_raw/1024:7.1f}K {g_new_gz/1024:6.1f}K {g_new_br/1024:6.1f}K | {'':>14s} | {g_old_gz/g_new_br:5.2f}x | elapsed={time.time()-t0:.1f}s")
    report["totals"] = {
        "clips": g_clips,
        "old_raw": g_old_raw,
        "old_gz": g_old_gz,
        "new_raw": g_new_raw,
        "new_gz": g_new_gz,
        "new_br": g_new_br,
        "ratio_gz_to_br": round(g_old_gz / g_new_br, 2),
        "ratio_gz_to_gz": round(g_old_gz / g_new_gz, 2),
        "ratio_raw_to_br": round(g_old_raw / g_new_br, 2),
    }
    if args.report:
        with open(args.report, "w") as fh:
            json.dump(report, fh, indent=2)


if __name__ == "__main__":
    main()
