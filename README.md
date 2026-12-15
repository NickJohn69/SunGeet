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
- If the server can't deliver a track (blocked by YouTube, live stream), the app switches to YouTube's
  IFrame player (`lib/youtubeEmbed.js`). That plays anywhere, but pauses when a phone is locked.
- On a phone, serve the app over **HTTPS** and use "Add to Home Screen" to install it.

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