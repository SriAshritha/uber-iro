"""Train the whole IRO stack and save artifacts.

    python -m app.train --graph synthetic            # demo city (fast)
    python -m app.train --graph osm --lat 12.8406 --lng 80.1534 --dist 4000   # real roads (needs internet)
"""
from __future__ import annotations

import argparse
import json
import os
import time

import joblib
import numpy as np
import torch

from .dqn import DQNAgent
from .engine import IROEngine
from .evaluate import evaluate, make_decision, od_pool, reward_of, tune_hmm
from .graph import from_osm, synthetic_grid
from .models import TrafficPredictor
from .world import World


def load_artifacts(path="artifacts", with_world=False):
    g = joblib.load(os.path.join(path, "graph.joblib"))
    pred = TrafficPredictor.load(g, os.path.join(path, "predictor.joblib"))
    agent = None
    if os.path.exists(os.path.join(path, "dqn.pt")):
        agent = DQNAgent()
        agent.q.load_state_dict(torch.load(os.path.join(path, "dqn.pt")))
        agent.q.eval()
    if with_world:
        return g, pred, agent, World(g, seed=7)
    return g, pred, agent


def train_dqn(engine: IROEngine, world: World, rng, steps: int, log=print):
    agent = DQNAgent()
    engine.agent = None                       # while training, the agent is used through `act`, not engine.choose
    pool = od_pool(engine.g, rng, 400)
    window = []
    t0 = time.time()
    for step in range(1, steps + 1):
        d = make_decision(engine, world, rng, pool)
        a = agent.act(d["state"], d["mask"])
        if a == 0:
            r = 0.0                           # reward is relative to the shortest-path baseline (variance reduction)
        else:
            ctx, inf, ff0 = d["ctx"], d["infos"], d["infos"][0]["ff_s"]
            tr_a = world.trip(inf[a]["edges"], ctx.hour, ctx, rng, engine.pred.thr, d["ev_true"])
            tr_0 = world.trip(inf[0]["edges"], ctx.hour, ctx, rng, engine.pred.thr, d["ev_true"])
            r = reward_of(tr_a, inf[a]["ff_s"], ff0) - reward_of(tr_0, inf[0]["ff_s"], ff0)
        # every routing decision is a one-step episode (done=True), so the gamma term of the Bellman
        # target is inactive; it is kept so the agent can be extended to multi-step re-routing.
        agent.remember(d["state"], a, r, d["state"], True)
        agent.learn()
        window.append((r, a != 0))
        if step % 500 == 0:
            w = np.array(window[-500:])
            log(f"[dqn]      step {step:5d}  avg reward {w[:, 0].mean():+.4f}  switched {w[:, 1].mean():.2f}  "
                f"eps {agent.eps:.3f}  loss {np.mean(agent.losses[-500:]):.4f}  ({time.time() - t0:.0f}s)")
    return agent


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--graph", choices=["synthetic", "osm"], default="synthetic")
    ap.add_argument("--grid", type=int, default=14)
    ap.add_argument("--lat", type=float, default=13.0827)
    ap.add_argument("--lng", type=float, default=80.2707)
    ap.add_argument("--dist", type=int, default=4000)
    ap.add_argument("--snapshots", type=int, default=240)
    ap.add_argument("--dqn-steps", type=int, default=5000)
    ap.add_argument("--eval-trips", type=int, default=300)
    ap.add_argument("--out", default="artifacts")
    ap.add_argument("--seed", type=int, default=0)
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    rng = np.random.default_rng(a.seed)

    g = synthetic_grid(a.grid, center=(a.lat, a.lng)) if a.graph == "synthetic" else from_osm(a.lat, a.lng, a.dist)
    print(f"[graph]    {g.N} intersections, {g.E} road segments")
    world = World(g, seed=7)
    pred = TrafficPredictor(g)
    pred.fit(world, rng, n_snap=a.snapshots, eps=min(250, g.E))
    engine = IROEngine(g, pred)
    tune_hmm(engine, world, rng)
    agent = train_dqn(engine, world, rng, a.dqn_steps)
    engine.agent = agent
    joblib.dump(g, os.path.join(a.out, "graph.joblib"))
    pred.save(os.path.join(a.out, "predictor.joblib"))
    torch.save(agent.q.state_dict(), os.path.join(a.out, "dqn.pt"))
    print("[eval]     running held-out benchmark ...")
    res = evaluate(engine, world, n=a.eval_trips)
    meta = dict(bbox=g.bbox(300), predictor=pred.metrics, benchmark=res, graph=a.graph,
                n_nodes=g.N, n_edges=g.E, trained_on="simulated traffic" )
    json.dump(meta, open(os.path.join(a.out, "meta.json"), "w"), indent=2)
    print(json.dumps(res, indent=2))


if __name__ == "__main__":
    main()
