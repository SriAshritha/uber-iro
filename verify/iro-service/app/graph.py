"""Road graph: construction (synthetic grid or OpenStreetMap), snapping, candidate paths."""
from __future__ import annotations

import math
from typing import Optional

import networkx as nx
import numpy as np
from scipy.spatial import cKDTree

CLASS_NAMES = ["local", "arterial", "highway"]
FF_KPH = np.array([30.0, 45.0, 70.0])  # free-flow speed per road class


class RoadGraph:
    """Directed road graph with array views used by the ML pipeline.

    Nodes must be labelled 0..N-1 with attrs lat, lng.
    Edges carry: length_m, cls (0/1/2), ff_kph, optional shape [(lat, lng), ...].
    """

    def __init__(self, G: nx.DiGraph):
        self.G = G
        self.N = G.number_of_nodes()
        self.node_ll = np.array([[G.nodes[i]["lat"], G.nodes[i]["lng"]] for i in range(self.N)])
        lat0, lng0 = self.node_ll.mean(0)
        self.kx = 111_320.0 * math.cos(math.radians(lat0))
        self.ky = 110_574.0
        self.origin = (lat0, lng0)
        self.node_m = np.c_[(self.node_ll[:, 1] - lng0) * self.kx, (self.node_ll[:, 0] - lat0) * self.ky]

        edges = list(G.edges)
        self.E = len(edges)
        self.eu = np.array([u for u, _ in edges])
        self.ev = np.array([v for _, v in edges])
        self.eidx = {(u, v): i for i, (u, v) in enumerate(edges)}
        d = [G[u][v] for u, v in edges]
        self.elen = np.array([x["length_m"] for x in d])
        self.ecls = np.array([x["cls"] for x in d])
        self.eff_mps = np.array([x["ff_kph"] for x in d]) / 3.6
        self.eff_s = self.elen / self.eff_mps
        self.eshape = [x.get("shape") for x in d]
        self.emid_m = (self.node_m[self.eu] + self.node_m[self.ev]) / 2
        self.emid_ll = (self.node_ll[self.eu] + self.node_ll[self.ev]) / 2

        self.node_tree = cKDTree(self.node_m)
        self.edge_tree = cKDTree(self.emid_m)
        # consecutive edge pairs (e1 -> e2, no U-turns): used to learn HMM transitions
        pairs = []
        for e1, (u, v) in enumerate(edges):
            for w in G.successors(v):
                if w != u:
                    pairs.append((e1, self.eidx[(v, w)]))
        self.pairs = np.array(pairs)

    # ---------------------------------------------------------------- geometry
    def to_m(self, lat: float, lng: float):
        return np.array([(lng - self.origin[1]) * self.kx, (lat - self.origin[0]) * self.ky])

    def bbox(self, pad_m: float = 0.0):
        lo, hi = self.node_ll.min(0), self.node_ll.max(0)
        return dict(min_lat=lo[0] - pad_m / self.ky, min_lng=lo[1] - pad_m / self.kx,
                    max_lat=hi[0] + pad_m / self.ky, max_lng=hi[1] + pad_m / self.kx)

    def snap(self, lat: float, lng: float):
        """Nearest graph node and the snapping distance in metres."""
        dist, idx = self.node_tree.query(self.to_m(lat, lng))
        return int(idx), float(dist)

    def edges_within(self, lat: float, lng: float, radius_m: float) -> np.ndarray:
        return np.array(self.edge_tree.query_ball_point(self.to_m(lat, lng), radius_m), dtype=int)

    # ------------------------------------------------------------------- paths
    def path_edges(self, path) -> np.ndarray:
        return np.array([self.eidx[(a, b)] for a, b in zip(path[:-1], path[1:])], dtype=int)

    def candidate_paths(self, s: int, t: int, k: int = 4, penalty: float = 1.7):
        """Path 0 is the free-flow-time shortest path (classic Dijkstra baseline).
        Further paths are found by penalising edges already used (diverse alternatives)."""
        mult: dict = {}
        paths, seen = [], set()
        for _ in range(k * 4):
            w = lambda u, v, d, m=mult: d["length_m"] / (d["ff_kph"] / 3.6) * m.get((u, v), 1.0)
            try:
                p = nx.shortest_path(self.G, s, t, weight=w)
            except nx.NetworkXNoPath:
                break
            key = tuple(p)
            if key not in seen:
                seen.add(key)
                paths.append(p)
                if len(paths) >= k:
                    break
            for a, b in zip(p[:-1], p[1:]):
                mult[(a, b)] = mult.get((a, b), 1.0) * penalty
        return paths

    def edge_polyline(self, e: int):
        u, v = int(self.eu[e]), int(self.ev[e])
        shp = self.eshape[e]
        if shp:
            return [list(map(float, p)) for p in shp]
        return [list(map(float, self.node_ll[u])), list(map(float, self.node_ll[v]))]


# ====================================================================== builders
def synthetic_grid(n: int = 14, spacing_m: float = 450.0, center=(13.0827, 80.2707),
                   seed: int = 3, drop: float = 0.06) -> RoadGraph:
    """n x n street grid with local/arterial/highway classes (centre row+col = highway)."""
    rng = np.random.default_rng(seed)
    ky, kx = 110_574.0, 111_320.0 * math.cos(math.radians(center[0]))
    G = nx.DiGraph()
    xy = {}
    for r in range(n):
        for c in range(n):
            x = (c - (n - 1) / 2) * spacing_m + rng.uniform(-0.12, 0.12) * spacing_m
            y = (r - (n - 1) / 2) * spacing_m + rng.uniform(-0.12, 0.12) * spacing_m
            xy[r * n + c] = (x, y)
            G.add_node(r * n + c, lat=center[0] + y / ky, lng=center[1] + x / kx)
    mid = n // 2
    links = []
    for r in range(n):
        for c in range(n):
            if c + 1 < n:
                links.append((r * n + c, r * n + c + 1, r))
            if r + 1 < n:
                links.append((r * n + c, (r + 1) * n + c, c))

    def add(a, b, line):
        cls = 2 if line == mid else (1 if line % 3 == 0 else 0)
        L = max(20.0, math.dist(xy[a], xy[b]))
        for u, v in ((a, b), (b, a)):
            G.add_edge(u, v, length_m=L, cls=cls, ff_kph=float(FF_KPH[cls]))

    for a, b, line in links:
        add(a, b, line)
    local = [(a, b) for a, b, line in links if not (line == mid or line % 3 == 0)]
    rng.shuffle(local)
    for a, b in local[: int(drop * len(links))]:
        data = (G[a][b], G[b][a])
        G.remove_edge(a, b)
        G.remove_edge(b, a)
        if not nx.is_strongly_connected(G):
            G.add_edge(a, b, **data[0])
            G.add_edge(b, a, **data[1])
    return RoadGraph(G)


def from_osm(lat: float, lng: float, dist_m: int = 4000) -> RoadGraph:
    """Drivable network around a point from OpenStreetMap (needs `osmnx` + internet)."""
    import osmnx as ox

    M = ox.graph_from_point((lat, lng), dist=dist_m, network_type="drive")
    M = ox.truncate.largest_component(M, strongly=True)
    G = nx.DiGraph()
    ids = {n: i for i, n in enumerate(M.nodes)}
    for n, d in M.nodes(data=True):
        G.add_node(ids[n], lat=d["y"], lng=d["x"])

    def cls_of(hw):
        hw = hw[0] if isinstance(hw, list) else hw
        if hw in ("motorway", "trunk", "motorway_link", "trunk_link"):
            return 2
        if hw in ("primary", "secondary", "tertiary", "primary_link", "secondary_link", "tertiary_link"):
            return 1
        return 0

    for u, v, d in M.edges(data=True):
        L = float(d.get("length", 20.0))
        a, b = ids[u], ids[v]
        if G.has_edge(a, b) and G[a][b]["length_m"] <= L:
            continue
        cls = cls_of(d.get("highway", "residential"))
        shape = None
        geom = d.get("geometry")
        if geom is not None:
            pts = [(y, x) for x, y in geom.coords]
            na, nb = G.nodes[a], G.nodes[b]
            if math.dist(pts[0], (na["lat"], na["lng"])) > math.dist(pts[0], (nb["lat"], nb["lng"])):
                pts = pts[::-1]
            shape = pts
        G.add_edge(a, b, length_m=max(L, 5.0), cls=cls, ff_kph=float(FF_KPH[cls]), shape=shape)
    return RoadGraph(G)
