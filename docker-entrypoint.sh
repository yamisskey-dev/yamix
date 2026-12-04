#!/bin/sh
set -e

# --accept-data-loss は付けない: 列や表が消える変更は、ここで止まって起動しない。
# そういう変更を出すときは、先に手で移行してからデプロイする。
echo "Applying Prisma schema..."
prisma db push --skip-generate

echo "Starting application..."
exec "$@"
