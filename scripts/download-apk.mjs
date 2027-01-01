#!/usr/bin/env node
/**
 * Download the SKC Caterers APK built by GitHub Actions into a folder on this PC.
 *
 *   npm run get-apk                 -> the latest release
 *   npm run get-apk -- v1.0.5       -> that release; if its build is still running, waits and
 *                                      downloads it as soon as it is finished
 *
 * Saves to:  %USERPROFILE%\Downloads\SKC-APK\
 *
 * Downloads use the release's direct github.com link, which is not subject to the GitHub API's
 * hourly limit. The API is only asked now and then for build progress; if it refuses (limit
 * reached), the progress message is skipped, never the download.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const REPO = 'rohith4750/skc-mobile';
const WEB = `https://github.com/${REPO}`;
const API = `https://api.github.com/repos/${REPO}`;
const OUT_DIR = path.join(os.homedir(), 'Downloads', 'SKC-APK');
const WORKFLOW_NAME = 'Build Android APK';
const POLL_MS = 30_000;
const STATUS_EVERY = 4;           // ask the API for progress every 4th poll (~2 min)
const GIVE_UP_MS = 60 * 60_000;
const UA = { 'User-Agent': 'skc-apk-downloader' };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => new Date().toLocaleTimeString('en-IN');
const apkName = (tag) => `SKC-Caterers-${tag}.apk`;
const apkUrl = (tag) => `${WEB}/releases/download/${encodeURIComponent(tag)}/${apkName(tag)}`;

/** Latest release tag, read from where github.com/.../releases/latest redirects to (no API). */
async function latestTag() {
  const r = await fetch(`${WEB}/releases/latest`, { headers: UA, redirect: 'follow' });
  const m = r.url.match(/\/releases\/tag\/([^/?#]+)/);
  if (!m) throw new Error('No releases on GitHub yet. Push a tag like v1.0.6 to build one.');
  return decodeURIComponent(m[1]);
}

/** true once the APK file exists on the release (HEAD on the direct link, no API). */
async function apkExists(tag) {
  const r = await fetch(apkUrl(tag), { method: 'HEAD', headers: UA, redirect: 'follow' });
  return r.ok;
}

/** Build progress from the API, or null if unavailable (e.g. hourly limit reached). Never waits. */
async function buildStatus(tag) {
  try {
    const headers = { ...UA, Accept: 'application/vnd.github+json',
      ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}) };
    const runs = await fetch(`${API}/actions/runs?branch=${encodeURIComponent(tag)}&per_page=10`, { headers });
    if (!runs.ok) return null;
    const run = (await runs.json()).workflow_runs?.find((r) => r.name === WORKFLOW_NAME);
    if (!run) return { status: 'not_started' };
    let step;
    if (run.status !== 'completed') {
      const jobs = await fetch(`${API}/actions/runs/${run.id}/jobs`, { headers });
      if (jobs.ok) step = (await jobs.json()).jobs?.[0]?.steps?.find((s) => s.status === 'in_progress')?.name;
    }
    return { status: run.status, conclusion: run.conclusion, step, url: run.html_url };
  } catch {
    return null;
  }
}

async function waitForApk(tag) {
  const started = Date.now();
  let lastMsg = '';
  for (let i = 0; ; i++) {
    if (await apkExists(tag)) return;
    if (i % STATUS_EVERY === 0) {
      const b = await buildStatus(tag);
      if (b?.status === 'completed' && b.conclusion !== 'success') {
        throw new Error(`The ${tag} build ${b.conclusion}. Details: ${b.url}`);
      }
      const msg = !b ? `Waiting for the ${tag} APK...`
        : b.status === 'not_started' ? `Waiting for the ${tag} build to start...`
        : b.status === 'completed' ? 'Build finished, waiting for the APK to be attached...'
        : `Building ${tag}: ${b.step || b.status}`;
      if (msg !== lastMsg) { console.log(`${now()}  ${msg}`); lastMsg = msg; }
    }
    if (Date.now() - started > GIVE_UP_MS) throw new Error(`Gave up after 60 minutes waiting for ${tag}.`);
    await sleep(POLL_MS);
  }
}

async function main() {
  const tag = process.argv[2] || (await latestTag());
  await waitForApk(tag);

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const dest = path.join(OUT_DIR, apkName(tag));

  const r = await fetch(apkUrl(tag), { headers: UA, redirect: 'follow' });
  if (!r.ok) throw new Error(`Download failed: HTTP ${r.status}`);
  const expected = Number(r.headers.get('content-length')) || 0;
  if (expected && fs.existsSync(dest) && fs.statSync(dest).size === expected) {
    await r.body?.cancel();
    console.log(`${now()}  Already downloaded: ${dest}`);
    return;
  }
  console.log(`${now()}  Downloading ${apkName(tag)}${expected ? ` (${(expected / 1e6).toFixed(1)} MB)` : ''}...`);
  const buf = Buffer.from(await r.arrayBuffer());
  if (expected && buf.length !== expected) throw new Error(`Downloaded ${buf.length} bytes, expected ${expected}. Try again.`);
  fs.writeFileSync(`${dest}.part`, buf);
  fs.renameSync(`${dest}.part`, dest);
  console.log(`${now()}  Saved: ${dest}`);
}

main().catch((e) => {
  console.error(`ERROR: ${e.message}`);
  process.exit(1);
});
