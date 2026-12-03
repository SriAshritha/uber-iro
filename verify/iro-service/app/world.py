"""Simulated 'ground truth' city.

You do not have real traffic data yet, so this module generates a realistic stand-in:
rush-hour demand, congestion hotspots, weather, road quality, special events and a
city-wide random shock. It plays two roles:
  1. training data for the predictors (what a sensor network would record), and
  2. the environment that produces *realised* travel times (reward for the DQN and the
     fair benchmark for evaluation).
To go to production, replace `World` with a loader for real sensor / probe data that
produces the same columns (see README, "Using real data").
"""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from .graph import RoadGraph

WEATHER = ["clear", "light_rain", "heavy_rain", "fog"]
STATES = ["low", "medium", "high"]
CAP = np.array([35.0, 70.0, 140.0])          # vehicles / 15 min by road class
W_SPEED = np.array([1.0, 0.93, 0.80, 0.88])  # speed multiplier by weather
RC_SPEED = np.array([0.85, 0.95, 1.0])       # speed multiplier by road condition (poor/fair/good)
W_RISK = np.array([0.0, 0.25, 0.7, 0.5])
LOAD = np.array([0.7, 1.0, 1.35])            # demand concentrates on bigger roads -> they saturate first


def _g(h, m, s):
    d = np.minimum(np.abs(h - m), 24 - np.abs(h - m))
    return np.exp(-0.5 * (d / s) ** 2)


def demand(hour, dow):
    h = np.asarray(hour, dtype=float) % 24
    wd = 0.12 + 0.95 * _g(h, 8.7, 1.4) + 1.05 * _g(h, 18.3, 1.7) + 0.40 * _g(h, 13.0, 2.5)
    we = 0.10 + 0.55 * _g(h, 12.5, 3.0) + 0.35 * _g(h, 19.0, 2.0)
    return wd if dow < 5 else we


def weather_probs(hour: float) -> np.ndarray:
    a, f = _g(hour, 17.0, 3.5), _g(hour, 5.5, 2.0)
    p = np.array([0.62 - 0.30 * a - 0.25 * f, 0.18 + 0.15 * a, 0.08 + 0.15 * a, 0.12 + 0.25 * f])
    p = np.clip(p, 0.02, None)
    return p / p.sum()


@dataclass
class Context:
    hour: float
    dow: int
    weather: int
    event_node: int      # -1 = none
    event_radius_m: float
    shock: float         # city-wide hidden multiplier on congestion


class World:
    def __init__(self, g: RoadGraph, seed: int = 7):
        self.g = g
        rng = np.random.default_rng(seed)
        centre = int(g.node_tree.query(np.zeros(2))[1])
        others = rng.choice(g.N, size=2, replace=False)
        centres = g.node_m[[centre, *others]]
        extent = np.ptp(g.node_m, axis=0).max()
        w = np.zeros(g.E)
        for c in centres:
            w = np.maximum(w, np.exp(-0.5 * (np.linalg.norm(g.emid_m - c, axis=1) / (0.22 * extent)) ** 2))
        self.hot = 0.5 + 0.9 * w
        q = rng.choice([0, 1, 2], size=g.E, p=[0.2, 0.35, 0.45])
        self.static_q = np.where(g.ecls >= 1, np.maximum(q, 1), q)

    # ------------------------------------------------------------------ context
    def sample_context(self, rng) -> Context:
        hour = float(rng.integers(0, 96)) / 4.0
        ev = int(rng.integers(0, self.g.N)) if rng.random() < 0.25 else -1
        return Context(hour, int(rng.integers(0, 7)), int(rng.choice(4, p=weather_probs(hour))),
                       ev, 800.0, float(rng.lognormal(0, 0.08)))

    def event_mask(self, ctx: Context) -> np.ndarray:
        if ctx.event_node < 0:
            return np.zeros(self.g.E, dtype=bool)
        d = np.linalg.norm(self.g.emid_m - self.g.node_m[ctx.event_node], axis=1)
        return d < ctx.event_radius_m

    # -------------------------------------------------------------------- truth
    def edge_state(self, e, hours, ctx: Context, rng, ev_mask=None):
        e = np.asarray(e)
        hours = np.broadcast_to(np.asarray(hours, dtype=float), e.shape)
        ev = (self.event_mask(ctx) if ev_mask is None else ev_mask)[e]
        rc = np.clip(self.static_q[e] - (ctx.weather == 2) - ((ctx.weather == 1) & (self.static_q[e] == 0)), 0, 2)
        ratio = demand(hours, ctx.dow) * self.hot[e] * LOAD[self.g.ecls[e]] * (1 + 1.2 * ev) * ctx.shock
        ratio = ratio * (0.92 if ctx.weather in (1, 2) else 1.0) * rng.lognormal(0, 0.18, size=e.shape)
        base = 1.0 / (1.0 + 0.6 * ratio ** 3)
        sigma = 0.06 + 0.18 * np.minimum(ratio, 1.5) / 1.5
        sr = base * W_SPEED[ctx.weather] * RC_SPEED[rc] * rng.lognormal(0, sigma)
        return dict(ratio=ratio, count=ratio * CAP[self.g.ecls[e]], rc=rc, ev=ev,
                    sr=np.clip(sr, 0.05, 1.1))

    def trip(self, edges, depart_hour: float, ctx: Context, rng, thr, ev_mask=None):
        """Drive the path edge by edge; returns realised time and quality indicators."""
        g, t = self.g, 0.0
        high_len = risk = 0.0
        ratios = []
        mask = self.event_mask(ctx) if ev_mask is None else ev_mask
        for e in edges:
            s = self.edge_state([e], depart_hour + t / 3600.0, ctx, rng, mask)
            t += g.elen[e] / (g.eff_mps[e] * float(s["sr"][0]))
            ratios.append(float(s["ratio"][0]))
            high_len += g.elen[e] * (np.digitize(s["ratio"][0], thr) == 2)
            r = 0.4 * W_RISK[ctx.weather] + 0.3 * (s["rc"][0] == 0) + 0.3 * float(s["ev"][0])
            risk += g.elen[e] * r
        L = float(g.elen[edges].sum())
        return dict(time_s=t, queue=high_len / L, safety=1.0 - risk / L, length_m=L, ratios=np.array(ratios))
