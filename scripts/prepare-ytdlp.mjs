// On Linux, youtube-dl-exec installs the Python build of yt-dlp, which fails on
// hosts without Python (Vercel's Node functions, for one). Fetch the self-contained
// build straight from the official release instead.
//
// This must never fail the deploy: without the binary the app simply falls back to
// YouTube's own player.
import { chmodSync, existsSync, mkdirSync, writeFileSync } from 'fs';
import path from 'path';

if (process.platform === 'linux') {
  const name = process.arch === 'arm64' ? 'yt-dlp_linux_aarch64' : 'yt-dlp_linux';
  const dir = path.join(process.cwd(), 'node_modules', 'youtube-dl-exec', 'bin');
  const target = path.join(dir, name);

  try {
    if (!existsSync(target)) {
      // The /latest/download/ URL redirects to the file: no GitHub API, so no rate limit.
      const url = `https://github.com/yt-dlp/yt-dlp/releases/latest/download/${name}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(120000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      mkdirSync(dir, { recursive: true });
      writeFileSync(target, Buffer.from(await res.arrayBuffer()));
      chmodSync(target, 0o755);
    }
    console.log(`[prepare-ytdlp] ${name} ready`);
  } catch (err) {
    console.warn(`[prepare-ytdlp] Could not download ${name} (${err.message}). Continuing: the app will use YouTube's own player.`);
  }
}
