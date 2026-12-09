# LeakLens - fix it fair

Plumbing help with a transparent price.

1. **Report + price:** the customer describes the problem. LeakLens returns the probable cause, how serious it is, what the plumber
   will do, the parts and a clear **base price** (customer pays base + 5 % platform fee; the plumber keeps base - 10 %).
2. **Find + book:** the job opens to every verified plumber nearby, like a ride request. The first plumber to accept is booked, is
   **tracked live** on the map, arrives, starts with the customer's OTP, finishes, gets paid (cash / UPI / card / wallet) and is rated.

| Part | Folder | Port |
|---|---|---|
| IRO routing service (Python / FastAPI): distance, ETA, route, live tracking | `iro-service` | 8000 |
| Backend (Node / Express / Socket.io / MongoDB) | `Backend` | 3000 |
| Frontend (React / Vite / Leaflet) | `frontend` | 5173 |
| MongoDB | `docker-compose.yml` or your own | 27017 |

## 1. One-time setup

```bash
docker compose up -d                       # MongoDB (or use your own and edit Backend/.env -> DB_CONNECT)

cd iro-service
python -m venv .venv
source .venv/bin/activate                  # Windows: .venv\Scripts\activate
pip install -r requirements.txt

cd ../Backend  && npm install
cd ../frontend && npm install
```
`Backend/.env` and `frontend/.env` are included with working defaults. If your IRO service runs on another port
(e.g. 8001) set `IRO_URL` in `Backend/.env`. Change `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` for anything that is not a local test.

## 2. Start

```bash
cd iro-service && source .venv/bin/activate && uvicorn app.main:app --port 8000     # check: localhost:8000/health
cd Backend && npm start
cd frontend && npm run dev                                                          # http://localhost:5173
```

## 3. Try the whole flow (4 browser tabs, one browser is enough)

1. **Admin** `/admin-login` (default `admin@leaklens.in` / `admin123`).
2. **Plumber** `/plumber-signup`: fill the form and upload an ID document and a trade proof. The plumber page shows
   *Verification pending*. In the admin tab approve him; the plumber tab turns *Verified - online* by itself.
   (Unverified plumbers never receive jobs and are not counted as "nearby".)
3. **Customer** `/signup`, then on the home screen describe a problem, e.g. `Water is dripping from the ceiling`
   (or tap an example chip / pick a common problem). Type an address **inside the covered area** (the bundled demo model covers
   central Chennai, e.g. `Chennai Central`, `Egmore railway station`) and pick a suggestion: you see
   *"N verified plumbers available nearby - nearest about X min away"* and the plumbers on the map.
4. **Get estimate**: report + price breakdown. Choose a payment method, **Book a plumber**.
5. **Plumber tab:** the offer pops up with distance and what he earns. **Accept**. The customer sees *Booked*, the plumber's name,
   rating, call button, the OTP, and the plumber **moving on the map** towards the address.
6. Plumber: **I've arrived**, enter the customer's OTP, **Start job**, **Complete job**. Customer: receipt, rating.
   If nobody accepts within 2 minutes, or nobody is online, the customer is told why and can try again.

The demo model covers a *simulated* area, so a plumber's real GPS is usually outside it. With `PLUMBER_LOCATION_FALLBACK=center`
(default) such plumbers are placed around the centre of the covered area and, after accepting, move along the route to the customer
(demo of live tracking). A plumber whose GPS is inside the covered area uses the real position and is not simulated.
Set it to `off` after training IRO for your real city:

```bash
cd iro-service && python -u -m app.train --graph osm --lat <LAT> --lng <LNG> --dist 4000 --dqn-steps 10000
```

## 4. Where things are

- **Hard-coded problems, prices and test descriptions:** `Backend/data/issues.catalog.js` (17 problems with keywords, cause, steps, parts,
  labour hours; `PRICING` at the top; 24 `SAMPLES`). The camera scan is not built yet: `services/diagnosis.service.js` is where a
  photo model / LLM would plug in later (same input description, same report shape).
- **Commission:** `CUSTOMER_FEE_PCT` and `PLUMBER_COMMISSION_PCT` in `Backend/.env`; `services/pricing.service.js`.
  The admin page shows gross value and LeakLens's commission. Payments are recorded (method, paid flag) but no money moves yet.
- **Verification:** `controllers/plumber.controller.js` (upload), `controllers/admin.controller.js` (review). Documents are stored in
  `Backend/uploads` and only an admin can download them.
- **Jobs / live tracking:** `controllers/job.controller.js`, `socket.js`, `services/simulation.service.js`.

### API (all JSON, `Authorization: Bearer <token>`)

| | |
|---|---|
| Customer | `POST /users/register` `POST /users/login` `GET /users/profile` `GET /users/logout` |
| Plumber | `POST /plumbers/register` (multipart) `POST /plumbers/login` `GET /plumbers/profile` `GET /plumbers/stats` `GET /plumbers/logout` |
| Diagnosis | `POST /diagnosis` `GET /diagnosis/issues` `GET /diagnosis/samples` |
| Nearby | `GET /plumbers/nearby?address=` (customer), `GET /maps/coverage`, `GET /maps/get-suggestions` |
| Jobs | `POST /jobs/create` `POST /jobs/accept` `POST /jobs/arrived` `GET /jobs/start?jobId&otp` `POST /jobs/complete` `POST /jobs/cancel` `POST /jobs/rate` `GET /jobs/active` `GET /jobs/:id` |
| Admin | `POST /admin/login` `GET /admin/plumbers?status=` `GET /admin/plumbers/:id/document/:kind` `POST /admin/plumbers/:id/approve` `POST /admin/plumbers/:id/reject` `GET /admin/stats` |
| Socket events | to customer: `job-accepted` `plumber-location` `plumber-arrived` `job-started` `job-completed` `job-unavailable`; to plumber: `new-job` `job-withdrawn` `job-cancelled` `verification-updated` `location-updated` |

## 5. Tests

```bash
# MongoDB must be running. These start mock IRO/geocoder + backend themselves.
./dev-tools/run-e2e.sh        # 87 API + socket checks: verification, diagnosis, nearby, booking, tracking, commission, cancel, expiry
./dev-tools/run-ui-test.sh    # 8 UI tests: estimate + booking, every job stage, plumber sign-up/offer/accept/OTP/complete, admin
```
They use `dev-tools/mock_services.py` (stand-ins for IRO and the geocoder), so they need neither torch nor internet.

## Not built yet (by design)
Camera / photo diagnosis, real payment gateway, customer job history page, plumber-initiated cancellation, price changes during a job.
