#!/usr/bin/env node
/**
 * Download the SKC Caterers APK built by GitHub Actions into a folder on this PC.
 *
 *   npm run get-apk                 -> the latest release
 *   npm run get-apk -- v1.0.3       -> that release; if its build is still running, waits and
 *                                      downloads it as soon as it is finished
 *
 * Saves to:  %USERPROFILE%\Downloads\SKC-APK\
 * No login needed while the repo is public (set GITHUB_TOKEN if it ever becomes private).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const REPO = 'rohith4750/skc-mobile';
const API = `https://api.github.com/repos/${REPO}`;
const OUT_DIR = path.join(os.homedir(), 'Downloads', 'SKC-APK');
const WORKFLOW_NAME = 'Build Android APK';
const POLL_MS = 60_000;          // GitHub allows ~60 unauthenticated requests per hour, so poll gently
const GIVE_UP_MS = 60 * 60_000;

const tag = process.argv[2];
const headers = {
  Accept: 'application/vnd.github+json',
  'User-Agent': 'skc-apk-downloader',
  ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => new Date().toLocaleTimeString('en-IN');

/** GET from the GitHub API. Returns null on 404; waits out the hourly rate limit if it is hit. */
async function gh(p) {
  for (;;) {
    const r = await fetch(`${API}${p}`, { headers });
    if (r.status === 404) return null;
    if ((r.status === 403 || r.status === 429) && r.headers.get('x-ratelimit-remaining') === '0') {
      const reset = Number(r.headers.get('x-ratelimit-reset')) * 1000;
      const wait = Math.max(reset - Date.now(), 0) + 5_000;
      console.log(`${now()}  GitHub rate limit reached, waiting ${Math.ceil(wait / 60_000)} min...`);
      await sleep(wait);
      continue;
    }
    if (!r.ok) throw new Error(`GitHub API ${r.status} for ${p}`);
    return r.json();
  }
}

/** Status of the APK build triggered by pushing `t` (for tag pushes GitHub reports the tag as the branch). */
async function buildStatus(t) {
  const runs = await gh(`/actions/runs?branch=${encodeURIComponent(t)}&per_page=10`);
  const run = runs?.workflow_runs?.find((r) => r.name === WORKFLOW_NAME);
  if (!run) return null;
  let step;
  if (run.status !== 'completed') {
    const jobs = await gh(`/actions/runs/${run.id}/jobs`);
    step = jobs?.jobs?.[0]?.steps?.find((s) => s.status === 'in_progress')?.name;
  }
  return { status: run.status, conclusion: run.conclusion, step, url: run.html_url };
}

const apkOf = (release) => release?.assets?.find((a) => a.name.toLowerCase().endsWith('.apk'));

async function findRelease() {
  if (!tag) {
    const latest = await gh('/releases/latest');
    if (!latest) throw new Error('No releases on GitHub yet. Push a tag like v1.0.4 to build one.');
    return latest;
  }
  const started = Date.now();
  let lastMsg = '';
  for (let i = 0; ; i++) {
    const release = await gh(`/releases/tags/${encodeURIComponent(tag)}`);
    if (apkOf(release)) return release;
    if (i % 3 === 0) {
      const b = await buildStatus(tag);
      if (b?.status === 'completed' && b.conclusion !== 'success') {
        throw new Error(`The ${tag} build ${b.conclusion}. Details: ${b.url}`);
      }
      const msg = !b
        ? `Waiting for the ${tag} build to start...`
        : b.status === 'completed'
          ? `Build finished, waiting for the APK to be attached to the release...`
          : `Building ${tag}: ${b.step || b.status}`;
      if (msg !== lastMsg) { console.log(`${now()}  ${msg}`); lastMsg = msg; }
    }
    if (Date.now() - started > GIVE_UP_MS) throw new Error(`Gave up after 60 minutes waiting for ${tag}.`);
    await sleep(POLL_MS);
  }
}

async function main() {
  const release = await findRelease();
  const asset = apkOf(release);
  if (!asset) throw new Error(`Release ${release.tag_name} has no APK attached.`);

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const dest = path.join(OUT_DIR, asset.name);
  if (fs.existsSync(dest) && fs.statSync(dest).size === asset.size) {
    console.log(`${now()}  Already downloaded: ${dest}`);
    return;
  }

  console.log(`${now()}  Downloading ${asset.name} (${(asset.size / 1e6).toFixed(1)} MB)...`);
  const r = await fetch(asset.browser_download_url, { headers: { 'User-Agent': headers['User-Agent'] } });
  if (!r.ok) throw new Error(`Download failed: HTTP ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length !== asset.size) throw new Error(`Downloaded ${buf.length} bytes, expected ${asset.size}. Try again.`);
  fs.writeFileSync(`${dest}.part`, buf);
  fs.renameSync(`${dest}.part`, dest);
  console.log(`${now()}  Saved: ${dest}`);
}

main().catch((e) => {
  console.error(`ERROR: ${e.message}`);
  process.exit(1);
});
