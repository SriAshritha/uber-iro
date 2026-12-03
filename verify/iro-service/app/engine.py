"""IROEngine: ties graph + predictor + HMM + DQN + Monte Carlo into one routing call."""
from __future__ import annotations

from datetime import datetime

import numpy as np

from .dqn import GLOBAL, K, PER_CAND, STATE_DIM
from .graph import CLASS_NAMES, RoadGraph
from .mc import monte_carlo
from .models import TrafficPredictor
from .world import STATES, WEATHER

ELAPSED_FUDGE = 1.25   # rough slowdown vs free-flow when assigning each segment its own clock time


class IROEngine:
    def __init__(self, g: RoadGraph, pred: TrafficPredictor, agent=None, seed: int = 0):
        self.g, self.pred, self.agent = g, pred, agent
        self.rng = np.random.default_rng(seed)
        self._cache: dict = {}

    # ------------------------------------------------------------- candidates
    def candidates(self, s: int, t: int):
        key = (s, t)
        if key not in self._cache:
            if len(self._cache) > 5000:
                self._cache.clear()
            self._cache[key] = self.g.candidate_paths(s, t, K)
        return self._cache[key]

    # ------------------------------------------------------------- assessment
    def assess(self, paths, hour, dow, weather, event_flag=None):
        """Predict + HMM-smooth the traffic state of every segment of every candidate route."""
        g = self.g
        pe = [g.path_edges(p) for p in paths]
        hours = []
        for e in pe:
            ff = g.eff_s[e] * ELAPSED_FUDGE
            hours.append(hour + (np.cumsum(ff) - ff) / 3600.0)
        all_e, all_h = np.concatenate(pe), np.concatenate(hours)
        ev = event_flag[all_e].astype(float) if event_flag is not None else 0.0
        probs, _, _ = self.pred.probs(all_e, all_h, dow, ev, weather)
        infos, o = [], 0
        for e in pe:
            n = len(e)
            raw = probs[o:o + n]
            o += n
            post = self.pred.hmm.smooth(raw)
            exp_sr = (post * self.pred.sr_mean[g.ecls[e]]).sum(1)
            sev = post @ np.arange(3)
            infos.append(dict(edges=e, raw=raw, post=post, len_m=g.elen[e], length=float(g.elen[e].sum()),
                              ff_s=float(g.eff_s[e].sum()), sev=sev, high=float((post[:, 2] * g.elen[e]).sum() / g.elen[e].sum()),
                              exp_s=float((g.elen[e] / (g.eff_mps[e] * exp_sr)).sum())))
        return infos

    def state_vector(self, infos, hour, dow, weather, any_event):
        a = 2 * np.pi * hour / 24
        vec = np.zeros(STATE_DIM, dtype=np.float32)
        vec[:GLOBAL] = [np.sin(a), np.cos(a), float(dow >= 5), weather / 3.0, float(any_event)]
        base, mask = infos[0], np.zeros(K, dtype=bool)
        b = set(base["edges"].tolist())
        for i, c in enumerate(infos[:K]):
            ce = set(c["edges"].tolist())
            f = [c["length"] / base["length"], c["ff_s"] / base["ff_s"], float(c["sev"].mean() / 2),
                 c["high"], float(c["sev"].var()), len(ce & b) / len(ce | b), c["exp_s"] / base["exp_s"]]
            vec[GLOBAL + i * PER_CAND: GLOBAL + (i + 1) * PER_CAND] = np.clip(f, -5, 5)
            mask[i] = True
        return vec, mask

    def choose(self, infos, state, mask) -> int:
        if self.agent is not None:
            return self.agent.greedy(state, mask)
        return int(np.argmin([c["exp_s"] for c in infos]))        # fallback: min expected time

    # ----------------------------------------------------------------- public
    def route(self, origin, dest, depart: datetime | None = None, weather: str | None = None,
              events=(), mode="car", max_snap_m=1500.0):
        g = self.g
        s, ds = g.snap(*origin)
        t, dt_ = g.snap(*dest)
        if ds > max_snap_m or dt_ > max_snap_m:
            raise ValueError("origin/destination is outside the area covered by the road graph")
        if s == t:
            raise ValueError("origin and destination snap to the same intersection")
        depart = depart or datetime.now()
        hour, dow = depart.hour + depart.minute / 60.0, depart.weekday()

        w_idx = WEATHER.index(weather) if weather else self.pred.predict_weather(hour, dow)
        ev_flag = None
        if events:
            ev_flag = np.zeros(g.E, dtype=bool)
            for ev in events:
                idx = g.edges_within(ev["lat"], ev["lng"], ev.get("radius_m", 800.0))
                ev_flag[idx] = True
        paths = self.candidates(s, t)
        if not paths:
            raise ValueError("no route found between the two points")
        infos = self.assess(paths, hour, dow, w_idx, ev_flag)
        state, mask = self.state_vector(infos, hour, dow, w_idx, ev_flag is not None)
        pick = self.choose(infos, state, mask)

        def mc(info, m):
            e = info["edges"]
            return monte_carlo(g.elen[e], g.eff_mps[e], g.ecls[e], info["post"], self.pred.sr_mu,
                               self.pred.sr_sigma, m, self.rng)

        chosen, base = infos[pick], infos[0]
        etas = {m: mc(chosen, m) for m in ("car", "bike", "walk")}
        base_eta = etas["car"] if pick == 0 else mc(base, "car")

        # ---- response
        segs = []
        for e, p in zip(chosen["edges"], chosen["post"]):
            segs.append(dict(path=g.edge_polyline(int(e)), state=STATES[int(p.argmax())],
                             road=CLASS_NAMES[int(g.ecls[e])]))
        coords = [pt for sg in segs for pt in sg["path"]]
        dist_km = chosen["length"] / 1000.0
        n_high = sum(sg["state"] == "high" for sg in segs)
        why = [f"Weather {'reported as' if weather else 'predicted as'} {WEATHER[w_idx]}; departure {depart.strftime('%a %H:%M')}."]
        if pick == 0:
            why.append("The shortest free-flow route also has the best expected reliability, so it was kept.")
        else:
            why.append(f"Chose an alternative to the shortest route. Alternative: mean {etas['car']['mean_min']:.1f} min "
                       f"(p95 {etas['car']['p95_min']:.1f}); shortest: mean {base_eta['mean_min']:.1f} min (p95 {base_eta['p95_min']:.1f}). "
                       f"The agent's reward also values less congestion and higher safety: "
                       f"{chosen['high'] * 100:.0f}% of the chosen route is predicted heavily congested vs {base['high'] * 100:.0f}% on the shortest one.")
        if events:
            why.append(f"{len(events)} special event(s) were taken into account.")
        why.append(f"{n_high} of {len(segs)} segments on the chosen route are predicted high-traffic.")
        return dict(
            path=coords, segments=segs, distance_km=round(dist_km, 3), mode=mode,
            eta_min={k: round(v, 2) for k, v in etas[mode].items() if k.endswith("_min")},
            reliability=round(etas[mode]["reliability"], 3), mc_samples=etas[mode]["n_samples"],
            eta_by_mode={m: round(etas[m]["mean_min"], 1) for m in etas},
            p95_by_mode={m: round(etas[m]["p95_min"], 1) for m in etas},
            baseline=dict(distance_km=round(base["length"] / 1000.0, 3), p95_min=round(base_eta["p95_min"], 2),
                          mean_min=round(base_eta["mean_min"], 2)),
            alternative_chosen=bool(pick != 0), weather=WEATHER[w_idx], explanation=why,
            snapped=dict(origin_m=round(ds, 1), destination_m=round(dt_, 1)))
