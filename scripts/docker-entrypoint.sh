#!/bin/sh
set -e

echo "Running database migrations..."
node dist-scripts/migrate.cjs

echo "Seeding demo data if database is empty..."
node dist-scripts/seed.cjs

echo "Starting Next.js standalone server..."
exec node server.js
