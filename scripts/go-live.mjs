// Keeps streaming online for the live site.
//
//   npm run go-live          start it hidden in the background (no window to keep open)
//   npm run go-live:status   is it working?
//   npm run go-live:stop     stop it
//
// It runs the stream server, opens a Cloudflare tunnel to it, points Vercel's
// NEXT_PUBLIC_STREAM_ORIGIN at the tunnel and redeploys. After that it watches both
// and repairs them. This computer must stay on and awake.
//
// Needs: `npm run build` done once, `cloudflared` installed, `vercel` installed and logged in.
import { spawn, spawnSync } from 'child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'fs';
import os from 'os';
import path from 'path';

const PORT = 3456;
const SITE = 'sungeet.vercel.app';
const isWin = process.platform === 'win32';
const STATE = path.join(os.tmpdir(), 'sungeet-streaming.json');
const LOG = path.join(os.tmpdir(), 'sungeet-streaming.log');
const cloudflared =
  ['C:\\Program Files (x86)\\cloudflared\\cloudflared.exe', 'C:\\Program Files\\cloudflared\\cloudflared.exe'].find((p) => existsSync(p)) ||
  'cloudflared';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const log = (message) => console.log(`${new Date().toLocaleString()}  ${message}`);

const readState = () => {
  try {
    return JSON.parse(readFileSync(STATE, 'utf-8'));
  } catch {
    return null;
  }
};

async function responds(url, timeout = 10000) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(timeout) });
    await res.body?.cancel();
    return res.ok;
  } catch {
    return false;
  }
}

const serverUp = () => responds(`http://127.0.0.1:${PORT}/manifest.json`, 4000);

// ── Commands ─────────────────────────────────────────────────
function killTree(pid) {
  if (isWin) spawnSync('taskkill', ['/F', '/T', '/PID', String(pid)], { windowsHide: true });
  else {
    try {
      process.kill(pid);
    } catch {}
  }
}

async function status() {
  const state = readState();
  if (!state || !(await serverUp())) return console.log('Streaming is NOT running. Start it with: npm run go-live');
  const live = state.address && (await responds(`${state.address}/manifest.json`));
  console.log(live ? `Streaming is running: ${state.address}` : 'The server is running, but the tunnel is still starting or being repaired.');
  console.log(`Log: ${LOG}`);
}

async function stopAll() {
  const state = readState();
  // Only act on a recorded process if our server really is up: process ids get reused.
  if (state && (await serverUp())) {
    killTree(state.pid);
    console.log('Streaming stopped.');
  } else {
    console.log('Streaming was not running.');
  }
  rmSync(STATE, { force: true });
}

function startInBackground() {
  const script = path.join(process.cwd(), 'scripts', 'go-live.mjs');
  if (!isWin) {
    spawn(process.execPath, [script, '--run'], { detached: true, stdio: 'ignore' }).unref();
    return;
  }
  // Started through Windows itself, so closing the terminal (or the app it lives in)
  // doesn't take streaming down with it.
  const command = `cmd.exe /d /s /c ""${process.execPath}" "${script}" --run > "${LOG}" 2>&1"`;
  const quote = (text) => `'${text.replace(/'/g, "''")}'`;
  const ps = [
    '$s = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ ShowWindow = [uint16]0 }',
    `$r = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = ${quote(command)}; CurrentDirectory = ${quote(process.cwd())}; ProcessStartupInformation = $s }`,
    'exit $r.ReturnValue',
  ].join('; ');
  const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { encoding: 'utf-8' });
  if (result.status !== 0) throw new Error(`Could not start in the background: ${result.stderr || result.status}`);
}

// ── The supervisor ───────────────────────────────────────────
let server = null;
let tunnel = null; // { child, address }

function run(command, args, onText) {
  const child = spawn(command, args, { windowsHide: true });
  child.alive = true;
  const ended = (why) => {
    child.alive = false;
    if (!child.expected) log(`${path.basename(command)} stopped (${why})`);
  };
  child.on('error', (err) => ended(err.message));
  child.on('exit', (code) => ended(`code ${code}`));
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (d) => onText?.(d.toString()));
  return child;
}

async function ensureServer() {
  if (server?.alive) return;
  log('Starting the stream server…');
  server = run(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', String(PORT)], (text) => {
    if (/youtubeStream|stream-proxy|Error/.test(text)) log(text.trim());
  });
  for (let i = 0; i < 30 && server.alive; i++) {
    if (await serverUp()) return;
    await sleep(1000);
  }
  throw new Error('the stream server did not start (has `npm run build` been run?)');
}

function closeTunnel() {
  if (!tunnel) return;
  tunnel.child.expected = true;
  tunnel.child.kill();
  tunnel = null;
}

// Free tunnels sometimes hand out a name that never appears in public DNS.
async function isPublic(address) {
  const query = `https://cloudflare-dns.com/dns-query?name=${new URL(address).hostname}&type=A`;
  for (let i = 0; i < 6; i++) {
    await sleep(10000);
    try {
      const res = await fetch(query, { headers: { accept: 'application/dns-json' }, signal: AbortSignal.timeout(8000) });
      if ((await res.json()).Answer?.length) return true;
    } catch {}
  }
  return false;
}

async function openTunnel() {
  for (let attempt = 1; attempt <= 8; attempt++) {
    log('Opening a tunnel…');
    let address = null;
    const child = run(cloudflared, ['tunnel', '--url', `http://localhost:${PORT}`, '--no-autoupdate'], (text) => {
      address ||= text.match(/https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/)?.[0];
    });
    tunnel = { child, address: null };
    for (let i = 0; i < 60 && !address && child.alive; i++) await sleep(1000);
    if (address && (await isPublic(address))) {
      tunnel.address = address;
      return;
    }
    log(address ? `${address} never became reachable, trying another` : 'No tunnel address was given, trying again');
    closeTunnel();
    await sleep(5000);
  }
  throw new Error('no working tunnel address');
}

function vercel(args, input) {
  const result = spawnSync('vercel', args, { input, encoding: 'utf-8', shell: isWin, windowsHide: true });
  return { ok: result.status === 0, output: `${result.stdout || ''}${result.stderr || ''}` };
}

function pointSiteAt(address) {
  log(`Pointing the live site at ${address}`);
  vercel(['env', 'rm', 'NEXT_PUBLIC_STREAM_ORIGIN', 'production', '--yes']);
  const added = vercel(['env', 'add', 'NEXT_PUBLIC_STREAM_ORIGIN', 'production'], address);
  if (!added.ok) throw new Error(`could not set the Vercel variable: ${added.output.slice(-300)}`);
  // Rebuild what is already live. Deploying this folder could publish half-finished edits.
  const deployed = vercel(['redeploy', SITE]);
  if (!deployed.ok) throw new Error(`redeploy failed: ${deployed.output.slice(-300)}`);
  writeFileSync(STATE, JSON.stringify({ pid: process.pid, address }));
  log('Live.');
}

async function supervise() {
  writeFileSync(STATE, JSON.stringify({ pid: process.pid, address: null }));
  spawnSync(process.execPath, ['scripts/update-ytdlp.mjs'], { stdio: 'inherit', windowsHide: true });

  let failures = 0;
  let published = null;
  for (;;) {
    try {
      await ensureServer();
      if (!tunnel?.child.alive || !tunnel.address) {
        closeTunnel();
        await openTunnel();
      }
      if (published !== tunnel.address) {
        pointSiteAt(tunnel.address);
        published = tunnel.address;
        failures = 0;
      }

      await sleep(30000);

      if (!(await serverUp())) {
        log('The stream server is not answering, restarting it');
        server.expected = true;
        server.kill();
        server.alive = false;
      } else if (await responds(`${tunnel.address}/manifest.json`, 15000)) {
        failures = 0;
      } else if (await responds('https://www.gstatic.com/generate_204')) {
        // Only blame the tunnel while this computer's own internet is working.
        failures += 1;
        if (failures >= 6) {
          log('The tunnel stopped answering, replacing it');
          closeTunnel();
        }
      }
    } catch (err) {
      log(`Problem: ${err.message}. Retrying in 30 seconds.`);
      await sleep(30000);
    }
  }
}

const mode = process.argv[2];
if (mode === '--run') {
  await supervise();
} else if (mode === '--stop') {
  await stopAll();
} else if (mode === '--status') {
  await status();
} else if (await serverUp()) {
  console.log('Streaming is already running.');
  await status();
} else {
  startInBackground();
  console.log('Streaming is starting in the background; the live site is ready in about 2-5 minutes.');
  console.log('You can close this window. Check on it with: npm run go-live:status');
}
