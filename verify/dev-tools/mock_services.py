"""Tiny stand-ins for IRO (:8000) and the geocoder (:8100) so the app can be exercised without torch / internet.
   python dev-tools/mock_services.py          (used by Backend/tests/e2e.test.js)"""
import json, math, threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import urlparse, parse_qs

BBOX = dict(min_lat=13.053156676778915, min_lng=80.24048088299574, max_lat=13.112332801342104, max_lng=80.30086744676079)
PLACES = {
    "Chennai Central railway station": (13.0827, 80.2755),
    "MA Chidambaram Stadium, Chepauk": (13.0628, 80.2793),
    "Egmore railway station": (13.0732, 80.2609),
    "Anna Salai, Teynampet": (13.0600, 80.2650),
    "Royapettah": (13.0540, 80.2640),
    "Mylapore tank, Kapaleeshwarar": (13.0600, 80.2700),
    "Triplicane High Road": (13.0585, 80.2760),
}

def hav(a, b):
    r = 6371
    p1, p2 = math.radians(a[0]), math.radians(b[0])
    dl = math.radians(b[1] - a[1]); dp = p2 - p1
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(h))

def route(o, d):
    n = 8
    pts = [[o["lat"] + (d["lat"] - o["lat"]) * i / n, o["lng"] + (d["lng"] - o["lng"]) * i / n] for i in range(n + 1)]
    states = ["low", "low", "medium", "high", "medium", "low", "low", "medium"]
    km = hav((o["lat"], o["lng"]), (d["lat"], d["lng"]))
    mean = max(2.0, km / 20 * 60)
    return dict(path=pts, segments=[dict(path=[pts[i], pts[i + 1]], state=states[i], road="primary") for i in range(n)],
                distance_km=round(km, 3), mode="car", eta_min=dict(mean_min=round(mean, 2), p95_min=round(mean * 1.8, 2)),
                reliability=0.9, mc_samples=100, eta_by_mode=dict(car=mean, bike=mean * 1.3, walk=mean * 5),
                p95_by_mode=dict(car=mean * 1.8, bike=mean * 2, walk=mean * 6),
                baseline=dict(distance_km=round(km, 3), p95_min=mean * 1.8, mean_min=mean), alternative_chosen=False,
                weather="clear", explanation=["mock route"], snapped=dict(origin_m=10, destination_m=10))

class IRO(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def _send(self, code, obj):
        b = json.dumps(obj).encode(); self.send_response(code); self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        if self.path == "/health": return self._send(200, {"status": "ok", "agent_loaded": True})
        if self.path == "/meta": return self._send(200, {"bbox": BBOX})
        self._send(404, {})
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        o, d = body["origin"], body["destination"]
        ok = lambda p: BBOX["min_lat"] <= p["lat"] <= BBOX["max_lat"] and BBOX["min_lng"] <= p["lng"] <= BBOX["max_lng"]
        if not (ok(o) and ok(d)): return self._send(422, {"detail": "origin/destination is outside the area covered by the road graph"})
        if o == d: return self._send(422, {"detail": "origin and destination snap to the same intersection"})
        self._send(200, route(o, d))

class Geo(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        u = urlparse(self.path); q = parse_qs(u.query).get("q", [""])[0].lower()
        hits = [(n, c) for n, c in PLACES.items() if any(w in n.lower() for w in q.split() if len(w) > 2)] if q else []
        if u.path.startswith("/api"):   # photon
            out = {"features": [{"geometry": {"coordinates": [c[1], c[0]]}, "properties": {"name": n}} for n, c in hits]}
        else:                            # nominatim /search
            out = [{"lat": str(c[0]), "lon": str(c[1]), "display_name": n + ", Chennai, Tamil Nadu"} for n, c in hits]
        b = json.dumps(out).encode(); self.send_response(200); self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)

if __name__ == "__main__":
    for port, h in ((8000, IRO), (8100, Geo)):
        threading.Thread(target=HTTPServer(("127.0.0.1", port), h).serve_forever, daemon=True).start()
    print("mock IRO :8000, mock geocoder :8100", flush=True)
    threading.Event().wait()
