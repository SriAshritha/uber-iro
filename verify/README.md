# Uber clone with IRO routing (no Google Maps)

Four parts run together:

| Part | Folder | Port |
|---|---|---|
| IRO routing service (Python / FastAPI) | `iro-service` | 8001 |
| Backend (Node / Express / Socket.io) | `Backend` | 3000 |
| Frontend (React / Vite / Leaflet) | `frontend` | 5173 |
| MongoDB | `docker-compose.yml` or your own | 27017 |

## 1. One-time setup

```bash
# MongoDB (pick one)
docker compose up -d                       # easiest
#   or install MongoDB yourself / use Atlas and edit Backend/.env -> DB_CONNECT

# IRO service
cd iro-service
python -m venv .venv
source .venv/bin/activate                  # Windows: .venv\Scripts\activate
pip install -r requirements.txt            # torch is large; the CPU build is enough

# Backend and frontend
cd ../Backend  && npm install
cd ../frontend && npm install
```

`Backend/.env` and `frontend/.env` are already included with working defaults
(copies are in `.env.example`). Put your own e-mail in `GEOCODER_USER_AGENT` (OpenStreetMap's usage policy asks for it)
and change `JWT_SECRET` for anything that is not a local test.

## 2. Start (4 terminals)

```bash
# 1  IRO service (about 15 s to load the models)
cd iro-service && source .venv/bin/activate && uvicorn app.main:app --port 8001
#    check: curl localhost:8001/health   ->   {"status":"ok","agent_loaded":true}

# 2  backend
cd Backend && npm start

# 3  frontend
cd frontend && npm run dev                 # open http://localhost:5173
```

The predictor uses both `artifacts/predictor.joblib` and
`artifacts/predictor.xgb.json`; keep both files together when copying or deploying
the artifacts. Retraining writes both files.

(MongoDB is the 4th: `docker compose up -d`.)

## 3. Try the whole flow

You need a passenger and a captain at the same time. Use two browser windows/tabs (user and captain sessions are
stored separately, so one browser is enough), or two browsers.

1. **Captain window:** open `/captain-signup`, register (vehicle type Car / Auto / Moto), you land on the captain home
   map. Leave this tab open: it is now "online".
2. **User window:** open `/signup`, register. Type a pick-up and a destination **inside the covered area**
   (the bundled demo model covers central Chennai around 13.08 N, 80.27 E, about 6 km wide), e.g.
   `Chennai Central` -> `Chidambaram Stadium`. Pick a suggestion, press **Find Trip**.
3. The fares come from IRO's distance and ETA; the route is drawn on the map, coloured by predicted congestion
   (green / amber / red). Choose a vehicle and **Confirm**.
4. **Captain window:** the *New Ride Available* card pops up. **Accept**, then enter the 6-digit OTP the passenger
   sees, **Confirm** -> ride starts on both sides. **Complete Ride -> Finish Ride** ends it; the passenger returns home.
5. The passenger can **Cancel ride** while searching or waiting. If no captain of that vehicle type is online
   nearby the passenger is told so.

Ride requests only reach captains of the chosen vehicle type who are online and within `CAPTAIN_RADIUS_KM`.
The bundled model covers a *simulated* city, so a captain's real GPS is usually outside it; with
`CAPTAIN_LOCATION_FALLBACK=center` (default) such captains are placed at the centre of the covered area so the demo works.
After you train IRO on your real city (below) set it to `off`.

## 4. Real roads for your own city

```bash
cd iro-service && source .venv/bin/activate
python -u -m app.train --graph osm --lat <LAT> --lng <LNG> --dist 4000 --dqn-steps 10000   # needs internet
```
Addresses outside the covered area are rejected. Traffic is still simulated (no real traffic feed), so ETAs reflect the
simulator. To retrain the demo city: `python -u -m app.train --graph synthetic`.

## 5. Tests

```bash
# MongoDB must be running. These start mock IRO/geocoder + backend themselves.
./dev-tools/run-e2e.sh        # 44 API + socket checks of the complete ride flow
./dev-tools/run-ui-test.sh    # renders the real React screens (sign up, search, fares, captain accept/OTP/finish)
```
They use `dev-tools/mock_services.py` (stand-ins for IRO and the geocoder), so they need neither torch nor internet.

## What was fixed compared with the first version

Backend
- `socket.io` and `express-async-errors` were missing from `package.json`; there was no `start` script.
- `require('../models/blackListToken.model')` did not match the file name `blacklistToken.model.js` (crash on Linux/macOS/Docker).
- Async errors (e.g. validation failures) used to hang the request; now every error returns JSON with a message.
- Vehicle type mismatch: captain signup sent `moto`, the captain model only allowed `motorcycle` (registration failed). `moto` is now used everywhere (`motorcycle` is still accepted).
- Captains were found with a `$geoWithin` query that treated latitude as longitude; replaced by a haversine check. Only online captains of the requested vehicle type are notified.
- A ride is accepted atomically (a second captain gets 409), only the accepting captain can start it, wrong OTPs are rejected, `start-ride` returns the updated ride.
- New: ride cancellation (`POST /rides/cancel`), `ride-cancelled` / `ride-unavailable` events, stale socket ids are cleared on disconnect and logout.
- Geocoding: Photon first, Nominatim fallback, caching, and a 1 request/second limit for Nominatim; choosing a suggestion needs no second geocoding call.
- Auth: Authorization header wins over the cookie; a token of the wrong account type or of a deleted account is rejected; login e-mails are case-insensitive; last names of any length are accepted.
- Map routes are available to captains as well as users; `/maps/get-route` errors map to 404 / 422 / 503 with readable messages (e.g. "IRO is not reachable").
- The stray `s` after the catch block in `endRide` and the unused `userId` were removed.

Frontend
- Socket listeners were registered on every render (events fired many times); now registered once and removed on unmount, and re-join after a reconnect.
- Logout used the undefined `VITE_API_URL` and a different token key; the captain "logout" button just linked back to the home page; the user had no logout button at all.
- User and captain tokens now use separate storage keys so both can be logged in in one browser.
- No error messages anywhere (failed login/sign-up/fare/ride looked like nothing happened); now shown. Search requests are debounced (the free geocoder rate-limits fast typing).
- Accepting a ride opened the OTP screen even if accepting failed; the OTP "Cancel" button submitted the form; the waiting panel called a non-function (`waitingForDriver(false)`).
- Captain screens did not clear their location interval; the captain map was a hot-linked GIF, now the live Leaflet map. Both riding screens now draw the trip route.
- Hot-linked images (logos, car photos) replaced with local icons so the UI does not break offline.
