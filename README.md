# SunGeet

SunGeet is a modern music web application built with [Next.js](https://nextjs.org). It allows users to search, stream, and download music, view lyrics, and manage their personal music library. The project leverages the latest Next.js features and provides a clean, responsive user interface.

## Features
- **Music Search:** Find tracks and artists using a powerful search interface.
- **Streaming & Download:** Stream music directly or download tracks for offline listening.
- **Lyrics Display:** View lyrics for your favorite songs.
- **Personal Library:** Save and manage your favorite tracks.
- **Authentication:** Secure login and user management.
- **Modern UI:** Responsive design with a focus on usability.

## Background Playback
Music keeps playing with the screen locked, with lock-screen controls (play/pause, previous/next, seek).
- One shared `<audio>` element (`lib/audioEngine.js`) driven directly by the store.
- The next track is resolved, and the queue extended, while the current one is still playing.
- `/api/stream-proxy` fetches audio in 1 MB ranges to avoid upstream throttling.
- Live streams can't be proxied, so search leaves them out.
- On a phone, serve the app over **HTTPS** and use "Add to Home Screen" to install it.


## Streaming from the cloud instead of your computer
The repo has a `Dockerfile` that runs the stream server on any container host (Railway, Render, Fly.io or your own server).

1. Create a service from this repository on the host; it builds the `Dockerfile` itself. No settings are needed.
2. Open `https://<your-service-address>/api/stream?id=jNQXAC9IVRw`. If it shows `{"videoId":…}`, YouTube accepts that host.
   If it shows `"YouTube is blocking this server"`, that host won't work: try a different one or region.
3. In Vercel, set `NEXT_PUBLIC_STREAM_ORIGIN` to the service address (no trailing slash) and redeploy.

Cloud hosts are often blocked by YouTube, so check step 2 before relying on one.

## How playback works
By default songs play **only** through the stream server, and no YouTube player is ever shown. If the stream
server can't reach YouTube, the song shows "Streaming is unavailable right now". To let the app fall back to
YouTube's embedded player instead (which must stay visible on screen), set `NEXT_PUBLIC_YT_FALLBACK=on`.

When the fallback is on:
SunGeet plays each song one of two ways and picks automatically:
1. **Native** – an `<audio>` element fed by the stream server. Keeps playing with the screen off and shows
   lock-screen controls on iPhone and Android.
2. **YouTube player** – YouTube's official embedded player, used when the stream server can't reach YouTube
   (YouTube blocks most cloud hosts, including Vercel). It works everywhere but **phones pause it when the screen
   locks**, and YouTube's rules require the video to stay visible, so a small video tile appears.

For screen-off playback in production, run the stream server on a connection YouTube doesn't block (see below).
The app checks the stream server on load and every 5 minutes, and switches back to native playback by itself.
To force a mode while testing, run `localStorage.setItem('sungeet-mode', 'embed')` (or `'native'`) in the browser console.
`npm run stream-server` also updates yt-dlp on start, since YouTube changes often.

## Technologies Used
- [Next.js](https://nextjs.org/) (App Router)
- React
- Tailwind CSS (if used)
- Node.js
- [Vercel](https://vercel.com/) (for deployment)

## Getting Started

### Prerequisites
- Node.js (v18 or higher recommended)
- npm, yarn, pnpm, or bun (choose one)

### Installation
1. Clone the repository:
   ```bash
   git clone <your-repo-url>
   cd SunGeet
   ```
2. Install dependencies:
   ```bash
   npm install
   # or
   yarn install
   # or
   pnpm install
   # or
   bun install
   ```

### Running Locally
Start the development server:
```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser to view the app.

## Project Structure
```
app/            # Next.js app directory (pages, API routes)
components/     # Reusable React components
public/         # Static assets (images, icons, etc.)
src/            # Additional source files (if used)
store/          # State management (auth, offline, etc.)
README.md       # Project documentation
package.json    # Project metadata and scripts
```

## Available Scripts
- `dev` – Start the development server
- `build` – Build the app for production
- `start` – Start the production server
- `lint` – Run ESLint

## Usage
- **Search:** Use the search bar to find music.
- **Play/Download:** Click on a track to stream or download.
- **Lyrics:** View lyrics by selecting the lyrics option.
- **Library:** Add tracks to your personal library for quick access.

## Deployment
Host on a long-running Node server (VPS, Railway, Render, Fly.io) with `npm run build` and `npm start`.
Streaming runs the `yt-dlp` binary and holds connections open for the length of a song, which
serverless platforms handle poorly (on Vercel, long songs can hit the function time limit). On Linux the
build downloads the self-contained `yt-dlp` binary (`scripts/prepare-ytdlp.mjs`). Set `YTDLP_PATH` to use a system-installed copy, and keep
it up to date. YouTube may also block requests from data-center IP addresses.

> **Before publishing:** streaming YouTube audio this way is against YouTube's Terms of Service, and the
> music is copyrighted. A public or commercial release needs a licensed music source.

## Contributing
Contributions are welcome! Please open issues or submit pull requests for improvements and bug fixes.

## License
This project is licensed under the MIT License.

---
Inspired by the power of music and open source.
## Streaming from your own machine (when the host is blocked by YouTube)
YouTube refuses requests from many cloud hosts, including Vercel. The site can stay on Vercel while a second
copy of this app on your own computer does the streaming:

1. On the computer: `npm run build`, then `npm run stream-server` (listens on port 3456).
2. Expose it with a tunnel, e.g. `cloudflared tunnel --url http://localhost:3456`, and copy the `https://…` address.
3. In Vercel → Settings → Environment Variables, set `NEXT_PUBLIC_STREAM_ORIGIN` to that address and redeploy.
4. Optional: on the computer, set `STREAM_ALLOWED_ORIGIN` to your site's URL so only it can use the stream server.

The computer must stay on while people listen. Quick tunnels get a new address each time; a named Cloudflare tunnel
on your own domain keeps it fixed.
