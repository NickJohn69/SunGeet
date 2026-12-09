// On Linux, youtube-dl-exec installs the Python build of yt-dlp, which fails on
// hosts without Python (Vercel's Node functions, for one). Fetch the
// self-contained build instead, using the package's own installer.
import { spawnSync } from 'child_process';

if (process.platform === 'linux') {
  const name = process.arch === 'arm64' ? 'yt-dlp_linux_aarch64' : 'yt-dlp_linux';
  const result = spawnSync(process.execPath, ['node_modules/youtube-dl-exec/scripts/postinstall.js'], {
    stdio: 'inherit',
    env: { ...process.env, YOUTUBE_DL_FILENAME: name },
  });
  if (result.status !== 0) {
    console.error('[prepare-ytdlp] Could not download yt-dlp; streaming would not work.');
    process.exit(1);
  }
}
