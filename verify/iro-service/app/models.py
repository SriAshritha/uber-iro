"""Stage 1-3 of IRO: XGBoost (vehicle count) -> CatBoost (road / weather) -> neural net (traffic state)."""
from __future__ import annotations

import os

import joblib
import numpy as np
import torch
import torch.nn as nn
from catboost import CatBoostClassifier
from sklearn.cluster import KMeans
from sklearn.metrics import accuracy_score, f1_score, mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import GroupKFold
from xgboost import XGBRegressor
from xgboost.core import Booster, XGBoostError

from .graph import RoadGraph
from .hmm import TrafficHMM
from .world import CAP, World


class TrafficNet(nn.Module):
    """Paper: hidden [128, 64, 32], BatchNorm + ReLU + Dropout(0.3), 3-way softmax output."""

    def __init__(self, d_in: int):
        super().__init__()
        layers, d = [], d_in
        for h in (128, 64, 32):
            layers += [nn.Linear(d, h), nn.BatchNorm1d(h), nn.ReLU(), nn.Dropout(0.3)]
            d = h
        layers.append(nn.Linear(d, 3))
        self.net = nn.Sequential(*layers)

    def forward(self, x):
        return self.net(x)


def _cb():
    return CatBoostClassifier(depth=6, iterations=200, learning_rate=0.1, loss_function="MultiClass",
                              verbose=0, random_seed=0, thread_count=-1)


def _xgb():
    return XGBRegressor(n_estimators=100, max_depth=6, learning_rate=0.1, n_jobs=-1, random_state=0)


class TrafficPredictor:
    def __init__(self, g: RoadGraph):
        self.g = g
        lo, hi = g.emid_ll.min(0), g.emid_ll.max(0)
        self.emid_n = (g.emid_ll - lo) / np.maximum(hi - lo, 1e-9)

    # --------------------------------------------------------------- features
    def _base(self, e, hour, dow, event):
        g, e = self.g, np.asarray(e)
        n = len(e)
        hour = np.broadcast_to(np.asarray(hour, float), (n,))
        dow = np.broadcast_to(np.asarray(dow, float), (n,))
        ev = np.broadcast_to(np.asarray(event, float), (n,))
        ang = 2 * np.pi * hour / 24
        return np.column_stack([self.emid_n[e, 0], self.emid_n[e, 1], g.ecls[e], g.elen[e] / 1000.0, hour,
                                np.sin(ang), np.cos(ang), dow, (dow >= 5).astype(float), ev]).astype(np.float32)

    @staticmethod
    def _wfeat(hour, dow):
        hour, dow = np.atleast_1d(hour).astype(float), np.atleast_1d(dow).astype(float)
        a = 2 * np.pi * hour / 24
        return np.column_stack([hour, np.sin(a), np.cos(a), dow, dow >= 5])

    def _nn_x(self, X1, ratio, rc, weather):
        n = len(X1)
        w = np.eye(4)[np.broadcast_to(np.asarray(weather, int), (n,))]
        return np.column_stack([X1[:, 0], X1[:, 1], X1[:, 2] / 2, X1[:, 3], X1[:, 5], X1[:, 6], X1[:, 7] / 6,
                                X1[:, 8], ratio, rc / 2.0, X1[:, 9], w]).astype(np.float32)

    # ------------------------------------------------------------- inference
    def predict_weather(self, hour, dow) -> int:
        return int(self.wmodel.predict(self._wfeat(hour, dow)).ravel()[0])

    def probs(self, e, hour, dow, event, weather):
        """-> NN posterior (n, 3), predicted occupancy ratio (n,), predicted road condition (n,)"""
        X1 = self._base(e, hour, dow, event)
        ratio = np.maximum(self.xgb.predict(X1), 0) / CAP[self.g.ecls[np.asarray(e)]]
        wcol = np.broadcast_to(np.asarray(weather, float), (len(X1),))
        rc = self.road.predict(np.column_stack([X1, wcol])).ravel().astype(int)
        x = torch.from_numpy(self._nn_x(X1, ratio, rc, weather))
        self.nn.eval()
        with torch.no_grad():
            p = torch.softmax(self.nn(x), 1).numpy()
        return p, ratio, rc

    def state_of(self, ratio):
        return np.digitize(ratio, self.thr)

    # ---------------------------------------------------------------- training
    def fit(self, world: World, rng, n_snap=240, eps=250, n_weather=4000, epochs=100, log=print):
        g, m = self.g, {}
        # --- weather classifier (city-level variable, predicted from time only, as in the paper)
        cw = [world.sample_context(rng) for _ in range(n_weather)]
        Xw = self._wfeat([c.hour for c in cw], [c.dow for c in cw])
        yw = np.array([c.weather for c in cw])
        k = int(0.8 * n_weather)
        self.wmodel = _cb().fit(Xw[:k], yw[:k])
        m["weather_acc"] = accuracy_score(yw[k:], self.wmodel.predict(Xw[k:]).ravel())
        log(f"[weather]  CatBoost accuracy {m['weather_acc']:.3f}")

        # --- snapshots of the (simulated) city
        E_, H_, D_, EV_, W_, CNT_, RAT_, RC_, S_ = ([] for _ in range(9))
        for s in range(n_snap):
            ctx = world.sample_context(rng)
            idx = rng.choice(g.E, size=min(eps, g.E), replace=False)
            st = world.edge_state(idx, ctx.hour, ctx, rng)
            wp = self.predict_weather(ctx.hour, ctx.dow)
            E_.append(idx); H_.append(np.full(len(idx), ctx.hour)); D_.append(np.full(len(idx), ctx.dow))
            EV_.append(st["ev"].astype(float)); W_.append(np.full(len(idx), wp))
            CNT_.append(st["count"]); RAT_.append(st["ratio"]); RC_.append(st["rc"]); S_.append(np.full(len(idx), s))
        e, hr, dw, ev, wp, cnt, rat, rc, grp = map(np.concatenate, (E_, H_, D_, EV_, W_, CNT_, RAT_, RC_, S_))
        X1 = self._base(e, hr, dw, ev)
        log(f"[data]     {len(e):,} training rows from {n_snap} snapshots")

        # --- XGBoost vehicle count (out-of-fold predictions feed the next stage)
        oof_cnt, oof_rc = np.zeros(len(e)), np.zeros(len(e), int)
        Xr = np.column_stack([X1, wp])
        for tr, va in GroupKFold(3).split(X1, groups=grp):
            oof_cnt[va] = _xgb().fit(X1[tr], cnt[tr]).predict(X1[va])
            oof_rc[va] = _cb().fit(Xr[tr], rc[tr]).predict(Xr[va]).ravel().astype(int)
        m.update(count_mae=mean_absolute_error(cnt, oof_cnt), count_rmse=mean_squared_error(cnt, oof_cnt) ** 0.5,
                 count_r2=r2_score(cnt, oof_cnt), road_acc=accuracy_score(rc, oof_rc))
        log(f"[count]    XGBoost  MAE {m['count_mae']:.2f}  RMSE {m['count_rmse']:.2f}  R2 {m['count_r2']:.3f}")
        log(f"[road]     CatBoost accuracy {m['road_acc']:.3f}")
        self.xgb = _xgb().fit(X1, cnt)
        self.road = _cb().fit(Xr, rc)

        # --- traffic states: K-means on occupancy ratio (count / capacity), sorted low->high
        km = KMeans(3, n_init=5, random_state=0).fit(rat.reshape(-1, 1))
        order = np.argsort(km.cluster_centers_.ravel())
        cent = km.cluster_centers_.ravel()[order]
        self.thr = (cent[:-1] + cent[1:]) / 2
        y = self.state_of(rat)
        log(f"[states]   thresholds {np.round(self.thr, 3)}  class share {np.bincount(y) / len(y)}")

        # --- neural network on predicted count / road / weather
        Xn = self._nn_x(X1, np.maximum(oof_cnt, 0) / CAP[g.ecls[e]], oof_rc, wp)
        val = np.isin(grp, rng.choice(n_snap, size=n_snap // 5, replace=False))
        Xt, yt = torch.from_numpy(Xn[~val]), torch.from_numpy(y[~val])
        Xv, yv = torch.from_numpy(Xn[val]), torch.from_numpy(y[val])
        self.nn = TrafficNet(Xn.shape[1])
        opt = torch.optim.Adam(self.nn.parameters(), lr=1e-3)
        lossf, best, best_state = nn.CrossEntropyLoss(), 1e9, None
        for ep in range(epochs):
            self.nn.train()
            perm = torch.randperm(len(Xt))
            for i in range(0, len(Xt), 512):
                b = perm[i:i + 512]
                if len(b) < 2:
                    continue
                opt.zero_grad()
                lossf(self.nn(Xt[b]), yt[b]).backward()
                opt.step()
            self.nn.eval()
            with torch.no_grad():
                vl = lossf(self.nn(Xv), yv).item()
            if vl < best:
                best, best_state = vl, {k_: v.clone() for k_, v in self.nn.state_dict().items()}
            if (ep + 1) % 25 == 0:
                log(f"[nn]       epoch {ep + 1:3d}  val loss {vl:.4f}")
        self.nn.load_state_dict(best_state)
        self.nn.eval()
        with torch.no_grad():
            pv = self.nn(Xv).argmax(1).numpy()
        m.update(nn_val_acc=accuracy_score(yv.numpy(), pv), nn_val_f1=f1_score(yv.numpy(), pv, average="macro"))
        log(f"[nn]       validation accuracy {m['nn_val_acc']:.3f}  macro-F1 {m['nn_val_f1']:.3f}")

        # --- speed-ratio distribution per (road class, state), used by Monte Carlo
        self._fit_speed_tables(world, rng, n_snap)

        # --- HMM transitions from full-network snapshots
        full = []
        for _ in range(60):
            ctx = world.sample_context(rng)
            full.append(self.state_of(world.edge_state(np.arange(g.E), ctx.hour, ctx, rng)["ratio"]))
        self.hmm = TrafficHMM.estimate(np.array(full), g.pairs)
        log(f"[hmm]      transition matrix\n{np.round(self.hmm.A, 3)}")
        self.metrics = {k_: float(v) for k_, v in m.items()}
        return self.metrics

    def _fit_speed_tables(self, world, rng, n_snap):
        g = self.g
        acc = {(c, s): [] for c in range(3) for s in range(3)}
        for _ in range(80):
            ctx = world.sample_context(rng)
            st = world.edge_state(np.arange(g.E), ctx.hour, ctx, rng)
            state = self.state_of(st["ratio"])
            for c in range(3):
                for s in range(3):
                    sel = (g.ecls == c) & (state == s)
                    if sel.any():
                        acc[(c, s)].append(np.log(st["sr"][sel]))
        mu, sg = np.zeros((3, 3)), np.zeros((3, 3))
        for (c, s), v in acc.items():
            v = np.concatenate(v) if v else np.log(np.array([0.7]))
            mu[c, s], sg[c, s] = v.mean(), max(v.std(), 0.03)
        self.sr_mu, self.sr_sigma = mu, sg
        self.sr_mean = np.exp(mu + 0.5 * sg ** 2)   # E[speed ratio] by (class, state)

    # ---------------------------------------------------------------- persistence
    def save(self, path):
        xgb_path = os.path.splitext(path)[0] + ".xgb.json"
        self.xgb.save_model(xgb_path)
        joblib.dump(dict(road=self.road, wmodel=self.wmodel, nn=self.nn.state_dict(),
                         nn_in=self.nn.net[0].in_features, thr=self.thr, sr_mu=self.sr_mu,
                         sr_sigma=self.sr_sigma, sr_mean=self.sr_mean, A=self.hmm.A, pi=self.hmm.pi,
                         metrics=self.metrics), path)

    @classmethod
    def load(cls, g, path):
        xgb_path = os.path.splitext(path)[0] + ".xgb.json"
        try:
            d = joblib.load(path)
        except XGBoostError:
            if not os.path.exists(xgb_path):
                raise
            original_setstate = Booster.__setstate__
            try:
                Booster.__setstate__ = lambda self, state: None
                d = joblib.load(path)
            finally:
                Booster.__setstate__ = original_setstate
        o = cls(g)
        if os.path.exists(xgb_path):
            o.xgb = _xgb()
            o.xgb.load_model(xgb_path)
        else:
            o.xgb = d["xgb"]
        o.road, o.wmodel = d["road"], d["wmodel"]
        o.nn = TrafficNet(d["nn_in"])
        o.nn.load_state_dict(d["nn"])
        o.nn.eval()
        o.thr, o.sr_mu, o.sr_sigma, o.sr_mean = d["thr"], d["sr_mu"], d["sr_sigma"], d["sr_mean"]
        o.hmm = TrafficHMM(d["A"], d["pi"])
        o.metrics = d["metrics"]
        return o
