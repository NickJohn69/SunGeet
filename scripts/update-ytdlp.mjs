// YouTube changes often and yt-dlp ships fixes within days. Updating it each time the
// stream server starts keeps streaming working. Failures here never block startup.
import { spawnSync } from 'child_process';
import { existsSync } from 'fs';
import path from 'path';

const dir = path.join(process.cwd(), 'node_modules', 'youtube-dl-exec', 'bin');
const name =
  process.platform === 'win32' ? 'yt-dlp.exe' : process.arch === 'arm64' ? 'yt-dlp_linux_aarch64' : 'yt-dlp_linux';
const binary = process.env.YTDLP_PATH || path.join(dir, name);

if (existsSync(binary)) {
  const result = spawnSync(binary, ['-U'], { encoding: 'utf-8', timeout: 60000 });
  console.log((result.stdout || result.stderr || 'yt-dlp: no update output').trim());
}
