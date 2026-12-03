"""Decision simulation shared by DQN training and the benchmark."""
from __future__ import annotations

import json
import sys

import numpy as np

from .engine import IROEngine
from .graph import RoadGraph
from .mc import monte_carlo
from .world import World

A1, A2, A3, A4 = 1.0, 0.5, 0.5, 0.3      # reward weights: time, speed, queue, safety


def od_pool(g: RoadGraph, rng, n=400, min_frac=0.3):
    extent = np.ptp(g.node_m, axis=0).max()
    pool = []
    while len(pool) < n:
        a, b = rng.integers(0, g.N, 2)
        if np.linalg.norm(g.node_m[a] - g.node_m[b]) >= min_frac * extent:
            pool.append((int(a), int(b)))
    return pool


def reward_of(trip, ff_c, ff0):
    """R = a1*(-time) + a2*speed + a3*(-queue) + a4*safety (time normalised by the shortest route's free-flow time)."""
    return (-A1 * trip["time_s"] / ff0 + A2 * min(ff_c / trip["time_s"], 1.0)
            - A3 * trip["queue"] + A4 * trip["safety"])


def make_decision(engine: IROEngine, world: World, rng, pool):
    """Sample a trip + world context and build what the agent gets to see."""
    s, t = pool[int(rng.integers(len(pool)))]
    paths = engine.candidates(s, t)
    ctx = world.sample_context(rng)
    ev_true = world.event_mask(ctx)
    w_obs = ctx.weather if rng.random() < 0.5 else engine.pred.predict_weather(ctx.hour, ctx.dow)
    ev_known = ev_true if (ctx.event_node >= 0 and rng.random() < 0.5) else None
    infos = engine.assess(paths, ctx.hour, ctx.dow, w_obs, ev_known)
    state, mask = engine.state_vector(infos, ctx.hour, ctx.dow, w_obs, ev_known is not None)
    return dict(paths=paths, ctx=ctx, ev_true=ev_true, infos=infos, state=state, mask=mask)


def tune_hmm(engine: IROEngine, world: World, rng, n=150, lams=(0.0, 0.25, 0.5, 0.75, 1.0), log=print):
    """Choose the HMM smoothing strength lambda on held-out simulated trips.
    A(lambda) = lambda * A_learned + (1 - lambda) * A_independent  (lambda = 0 -> plain NN output)."""
    pred = engine.pred
    pool = od_pool(engine.g, rng, n)
    store = []
    for _ in range(n):
        d = make_decision(engine, world, rng, pool)
        for inf in d["infos"][:2]:
            tr = world.trip(inf["edges"], d["ctx"].hour, d["ctx"], rng, pred.thr, d["ev_true"])
            store.append((inf["raw"], pred.state_of(tr["ratios"])))
    A0, pi = pred.hmm.A.copy(), pred.hmm.pi
    indep, res = np.tile(pi, (3, 1)), {}
    tot = sum(len(t) for _, t in store)
    for lam in lams:
        pred.hmm.A = lam * A0 + (1 - lam) * indep
        res[lam] = sum(int((pred.hmm.smooth(r).argmax(1) == t).sum()) for r, t in store) / tot
    best = max(res, key=res.get)
    pred.hmm.A = best * A0 + (1 - best) * indep
    pred.metrics["hmm_lambda"] = float(best)
    for lam, acc in res.items():
        pred.metrics[f"hmm_acc_lambda_{lam}"] = float(acc)
    log(f"[hmm]      tuned smoothing strength lambda={best}  segment accuracy by lambda: "
        + ", ".join(f"{l}: {a:.4f}" for l, a in res.items()))
    return res


def _boot(a, b, fn, rng, B=1000):
    a, b, n = np.asarray(a), np.asarray(b), len(a)
    d = [fn(a[i]) - fn(b[i]) for i in (rng.integers(0, n, n) for _ in range(B))]
    return [round(float(np.percentile(d, 2.5)), 2), round(float(np.percentile(d, 97.5)), 2)]


def evaluate(engine: IROEngine, world: World, n=300, seed=12345, log=print):
    rng = np.random.default_rng(seed)
    g, pred = engine.g, engine.pred
    pool = od_pool(g, rng, n)
    pol = {k: [] for k in ("dijkstra", "greedy_expected", "iro_dqn", "oracle")}
    rew = {k: [] for k in pol}
    switched, cover, eta_err = [], [], []
    acc_nn, acc_hmm, total = 0, 0, 0
    for i in range(n):
        d = make_decision(engine, world, rng, pool)
        ctx, infos = d["ctx"], d["infos"]
        trips = [world.trip(inf["edges"], ctx.hour, ctx, rng, pred.thr, d["ev_true"]) for inf in infos]
        ff0 = infos[0]["ff_s"]
        R = [reward_of(tr, inf["ff_s"], ff0) for tr, inf in zip(trips, infos)]
        T = [tr["time_s"] / 60 for tr in trips]
        picks = dict(dijkstra=0, greedy_expected=int(np.argmin([c["exp_s"] for c in infos])),
                     iro_dqn=engine.choose(infos, d["state"], d["mask"]), oracle=int(np.argmin(T)))
        for k, a in picks.items():
            pol[k].append(T[a])
            rew[k].append(R[a])
        a = picks["iro_dqn"]
        switched.append(a != 0)
        mcr = monte_carlo(g.elen[infos[a]["edges"]], g.eff_mps[infos[a]["edges"]], g.ecls[infos[a]["edges"]],
                          infos[a]["post"], pred.sr_mu, pred.sr_sigma, "car", rng)
        cover.append(T[a] <= mcr["p95_min"])
        eta_err.append(abs(T[a] - mcr["mean_min"]))
        for inf, tr in zip(infos, trips):
            truth = pred.state_of(tr["ratios"])
            acc_nn += int((inf["raw"].argmax(1) == truth).sum())
            acc_hmm += int((inf["post"].argmax(1) == truth).sum())
            total += len(truth)
    out = {}
    for k, v in pol.items():
        v = np.array(v)
        out[k] = dict(mean_min=round(float(v.mean()), 2), p95_min=round(float(np.percentile(v, 95)), 2),
                      mean_reward=round(float(np.mean(rew[k])), 4))
    d_, q_ = np.array(pol["dijkstra"]), np.array(pol["iro_dqn"])
    g_ = np.array(pol["greedy_expected"])
    br = np.random.default_rng(0)
    out["dqn_vs_dijkstra_mean_saving_min_CI95"] = _boot(d_, q_, np.mean, br)
    out["dqn_vs_dijkstra_p95_saving_min_CI95"] = _boot(d_, q_, lambda x: np.percentile(x, 95), br)
    out["dqn_vs_greedy_mean_saving_min_CI95"] = _boot(g_, q_, np.mean, br)
    out["dqn_vs_greedy_p95_saving_min_CI95"] = _boot(g_, q_, lambda x: np.percentile(x, 95), br)
    out["share_routes_changed_by_dqn"] = round(float(np.mean(switched)), 3)
    out["p95_eta_coverage"] = round(float(np.mean(cover)), 3)        # should be close to 0.95 if calibrated
    out["eta_mae_min"] = round(float(np.mean(eta_err)), 2)
    out["segment_state_acc_nn_only"] = round(acc_nn / total, 4)
    out["segment_state_acc_with_hmm"] = round(acc_hmm / total, 4)
    out["n_trips"] = n
    return out


if __name__ == "__main__":
    from .train import load_artifacts
    art = sys.argv[1] if len(sys.argv) > 1 else "artifacts"
    g, pred, agent, world = load_artifacts(art, with_world=True)
    print(json.dumps(evaluate(IROEngine(g, pred, agent), world), indent=2))
