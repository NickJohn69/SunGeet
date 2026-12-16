// One command to bring streaming online for the live site:
//   npm run go-live
// It starts the stream server, opens a Cloudflare tunnel to it, points Vercel's
// NEXT_PUBLIC_STREAM_ORIGIN at the tunnel's address, and redeploys the site.
// Leave it running: closing it (or turning off this computer) stops streaming.
//
// Needs: `npm run build` done once, `cloudflared` installed, `vercel` installed and logged in.
import { spawn, spawnSync } from 'child_process';
import { existsSync } from 'fs';

const PORT = 3456;
const isWin = process.platform === 'win32';
const cloudflared = [
  'C:\\Program Files (x86)\\cloudflared\\cloudflared.exe',
  'C:\\Program Files\\cloudflared\\cloudflared.exe',
].find((p) => existsSync(p)) || 'cloudflared';

const children = [];
const stop = () => children.forEach((c) => c.kill());
process.on('SIGINT', () => (stop(), process.exit(0)));
process.on('exit', stop);

function start(command, args, onLine) {
  const child = spawn(command, args);
  // Streaming is down if either process dies, so don't pretend otherwise.
  child.on('error', (err) => (console.error(`Could not run ${command}: ${err.message}`), process.exit(1)));
  child.on('exit', (code) => {
    if (child.discarded) return;
    console.error(`${command} stopped (code ${code}).`);
    process.exit(1);
  });
  children.push(child);
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (d) => onLine?.(d.toString()));
  return child;
}

console.log('1/4 Updating yt-dlp…');
spawnSync(process.execPath, ['scripts/update-ytdlp.mjs'], { stdio: 'inherit' });

console.log('2/4 Starting the stream server…');
start(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', String(PORT)], (t) => t.includes('Ready') && console.log('    stream server ready'));

console.log('3/4 Opening the tunnel…');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function openTunnel() {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('The tunnel did not start within 60 seconds')), 60000);
    const child = start(cloudflared, ['tunnel', '--url', `http://localhost:${PORT}`, '--no-autoupdate'], (text) => {
      const match = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
      if (!match) return;
      clearTimeout(timer);
      resolve({ child, address: match[0] });
    });
  });
}

// Free tunnels sometimes hand out a name that never appears in public DNS.
async function isPublic(url) {
  const query = `https://cloudflare-dns.com/dns-query?name=${new URL(url).hostname}&type=A`;
  for (let i = 0; i < 6; i++) {
    await sleep(10000);
    try {
      const res = await fetch(query, { headers: { accept: 'application/dns-json' } });
      if ((await res.json()).Answer?.length) return true;
    } catch {}
  }
  return false;
}

let address = null;
for (let attempt = 1; attempt <= 5 && !address; attempt++) {
  const tunnel = await openTunnel();
  if (await isPublic(tunnel.address)) {
    address = tunnel.address;
  } else {
    console.log(`    ${tunnel.address} never became reachable, trying another…`);
    tunnel.child.discarded = true;
    tunnel.child.kill();
  }
}
if (!address) throw new Error('Could not get a working tunnel address. Try again in a few minutes.');
console.log(`    tunnel address: ${address}`);

console.log('4/4 Updating Vercel and redeploying (about a minute)…');
const vercel = (args, input) =>
  spawnSync('vercel', args, { input, encoding: 'utf-8', shell: isWin });
vercel(['env', 'rm', 'NEXT_PUBLIC_STREAM_ORIGIN', 'production', '--yes']);
const added = vercel(['env', 'add', 'NEXT_PUBLIC_STREAM_ORIGIN', 'production'], address);
if (added.status !== 0) throw new Error(`Could not set the Vercel variable: ${added.stderr || added.stdout}`);
const deployed = vercel(['--prod', '--yes']);
if (deployed.status !== 0) throw new Error(`Deploy failed: ${deployed.stderr || deployed.stdout}`);

console.log('\nLive. Keep this window open while people listen (Ctrl+C to stop).');
setInterval(() => {}, 1 << 30);
