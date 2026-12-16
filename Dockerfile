# Runs SunGeet's stream server on any container host (Railway, Render, Fly.io, a VPS…).
# Point the live site at it with NEXT_PUBLIC_STREAM_ORIGIN (see README).
FROM node:22-bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*

WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

COPY package.json package-lock.json ./
# The package's own installer fetches the Python build of yt-dlp, which isn't needed:
# `npm run build` downloads the self-contained one instead (scripts/prepare-ytdlp.mjs).
# `npm install`, not `npm ci`: the lock file comes from a newer npm than this image has,
# and `ci` refuses any mismatch.
RUN YOUTUBE_DL_SKIP_PYTHON_CHECK=1 YOUTUBE_DL_SKIP_DOWNLOAD=1 npm install --include=dev --no-audit --no-fund

COPY . .
RUN npm run build

ENV NODE_ENV=production
EXPOSE 3000

# Update yt-dlp on every start (YouTube changes often), then serve on the host's PORT.
CMD ["sh", "-c", "node scripts/update-ytdlp.mjs; exec node node_modules/next/dist/bin/next start -p ${PORT:-3000} -H 0.0.0.0"]
