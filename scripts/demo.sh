#!/usr/bin/env sh
set -eu

BASE_URL="${BASE_URL:-http://localhost:3000}"

printf '%s\n' "Health:"
curl -fsS "$BASE_URL/health"
printf '\n\n%s\n' "Combined Sales + Service documents:"
curl -fsS "$BASE_URL/api/v1/vehicles/1HGCM82633A004352/documents"
printf '\n\n%s\n' "Service timeout with partial result:"
curl -fsS "$BASE_URL/api/v1/vehicles/5YJSA1E26HF000001/documents"
printf '\n\n%s\n' "VIN with no documents:"
curl -fsS "$BASE_URL/api/v1/vehicles/WBA8E9G50GNU00000/documents"
printf '\n\n%s\n' "Audit log:"
curl -fsS "$BASE_URL/api/v1/audit-logs"
printf '\n\n%s\n' "Swagger UI:"
curl -fsSL -o /dev/null -w 'HTTP %{http_code}\n' "$BASE_URL/docs"
printf '\n%s\n' "Prometheus metrics:"
curl -fsS "$BASE_URL/metrics"
