"""Adaptive Monte-Carlo travel-time estimation (mean / median / p95 + reliability)."""
from __future__ import annotations

import numpy as np

# free-flow speed, exposure to road traffic (0 = unaffected), extra noise
MODES = {
    "car": dict(kph=None, exposure=1.0, noise=0.0),   # per-road-class speeds
    "bike": dict(kph=16.0, exposure=0.35, noise=0.05),
    "walk": dict(kph=4.8, exposure=0.0, noise=0.08),
}


def monte_carlo(length_m, ff_mps, cls, post, sr_mu, sr_sigma, mode="car", rng=None,
                batch=250, min_n=500, max_n=5000, tol=0.01, rho=0.3):
    """Sample travel times for one route.

    * each segment's congestion state is drawn from the HMM-smoothed posterior (not a point estimate)
    * speed ratio ~ lognormal(mu, sigma) of that state & road class
    * a shared shock (correlation `rho`) models city-wide effects, so segments are NOT independent
    * adaptive stopping: stop when the standard error of the mean and the drift of the 95th
      percentile are both below `tol` (relative), between `min_n` and `max_n` samples.
    """
    rng = rng or np.random.default_rng()
    p = MODES[mode]
    n = len(length_m)
    base_mps = ff_mps if p["kph"] is None else np.full(n, p["kph"] / 3.6)
    cum = np.cumsum(post, axis=1)
    mu, sg = sr_mu[cls], sr_sigma[cls]               # (n, 3)
    samples, last_p95 = [], None
    while True:
        B = batch
        u = rng.random((B, n, 1))
        state = (u > cum[None]).sum(2).clip(0, 2)                    # (B, n)
        idx = np.arange(n)[None, :]
        m, s = mu[idx, state], sg[idx, state]
        z = np.sqrt(rho) * rng.standard_normal((B, 1)) + np.sqrt(1 - rho) * rng.standard_normal((B, n))
        sr = np.clip(np.exp(m + s * z), 0.05, 1.2)
        sr = 1.0 - p["exposure"] * (1.0 - sr)                         # bikes/pedestrians feel less traffic
        if p["noise"]:
            sr = sr * rng.lognormal(0, p["noise"], size=sr.shape)
        t = (length_m[None, :] / (base_mps[None, :] * np.maximum(sr, 0.05))).sum(1)
        samples.append(t)
        x = np.concatenate(samples)
        if len(x) >= min_n:
            p95 = np.percentile(x, 95)
            se = x.std(ddof=1) / np.sqrt(len(x)) / x.mean()
            drift = abs(p95 - last_p95) / p95 if last_p95 else 1.0
            last_p95 = p95
            if (se < tol / 3 and drift < tol) or len(x) >= max_n:
                break
    x = np.concatenate(samples)
    med = float(np.median(x))
    return dict(mean_min=float(x.mean() / 60), median_min=med / 60, p95_min=float(np.percentile(x, 95) / 60),
                std_min=float(x.std() / 60), cv=float(x.std() / x.mean()), n_samples=int(len(x)),
                reliability=float((x <= 1.2 * med).mean()))     # P(arrive within 20% of the median)
