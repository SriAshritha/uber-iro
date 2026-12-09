#!/usr/bin/env bash
# Starts mock IRO + geocoder + backend (MongoDB must be running) and runs the frontend UI tests against them.
set -e
cd "$(dirname "$0")/.."
python3 dev-tools/mock_services.py & MOCK=$!
(cd Backend && NOMINATIM_URL=http://127.0.0.1:8100 PHOTON_URL=http://127.0.0.1:8100 JWT_SECRET=test-secret JOB_SEARCH_TIMEOUT_SEC=7 SIM_TICK_MS=150 ADMIN_EMAIL=admin@leaklens.in ADMIN_PASSWORD=admin123 DB_CONNECT=${DB_CONNECT:-mongodb://127.0.0.1:27017/leaklens-ui-$RANDOM} node server.js) & API=$!
trap 'kill $MOCK $API 2>/dev/null' EXIT
for i in $(seq 1 30); do curl -s -o /dev/null localhost:3000 && break; sleep 1; done; sleep 2
(cd frontend && npx vitest run)
