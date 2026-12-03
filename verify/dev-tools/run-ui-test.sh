#!/usr/bin/env bash
# Starts mock IRO + geocoder + backend (MongoDB must be running) and runs the frontend UI tests against them.
set -e
cd "$(dirname "$0")/.."
python3 dev-tools/mock_services.py & MOCK=$!
(cd Backend && NOMINATIM_URL=http://127.0.0.1:8100 PHOTON_URL=http://127.0.0.1:8100 JWT_SECRET=test-secret DB_CONNECT=${DB_CONNECT:-mongodb://127.0.0.1:27017/uber-ui-$RANDOM} node server.js) & API=$!
trap 'kill $MOCK $API 2>/dev/null' EXIT
sleep 4
(cd frontend && npx vitest run)
