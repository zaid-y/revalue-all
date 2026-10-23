// Runs the production site and keeps it in sync with GitHub: every minute it pulls new
// commits from origin/main, and whenever the code differs from the running build (a pull,
// or a manual `git pull`) it installs packages if they changed, rebuilds, and restarts.
// Database migrations are reported, never run.
// Run: npm run live   (PORT=3001 by default, CHECK_SECONDS=60)
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = process.env.PORT || "3001";
const EVERY = Number(process.env.CHECK_SECONDS || 60) * 1000;
const NEXT = path.join(APP, "node_modules", "next", "dist", "bin", "next");

const log = (msg) => console.log(`[auto-update ${new Date().toLocaleTimeString()}] ${msg}`);
const git = (...args) => spawnSync("git", args, { cwd: APP, encoding: "utf8" });
const npm = (args) => spawnSync(`npm ${args}`, { cwd: APP, stdio: "inherit", shell: true }).status === 0;
const built = () => existsSync(path.join(APP, ".next", "BUILD_ID"));

let server = null;
function startServer() {
  server = spawn(process.execPath, [NEXT, "start", "-p", PORT], { cwd: APP, stdio: "inherit" });
  log(`site running on http://localhost:${PORT}`);
}
function stopServer() {
  server?.kill();
  server = null;
}

// Fast-forwards to origin/main when GitHub has new commits.
function pull() {
  if (git("fetch", "--quiet", "origin", "main").status !== 0) return log("could not reach GitHub, will retry");
  const head = git("rev-parse", "HEAD").stdout.trim();
  if (head === git("rev-parse", "origin/main").stdout.trim()) return;
  // Only fast-forward: never overwrite local commits or edits.
  if (git("merge-base", "--is-ancestor", "HEAD", "origin/main").status !== 0) {
    return log("local commits not on GitHub yet; push them yourself. Not pulling.");
  }
  const res = git("pull", "--ff-only", "--quiet", "origin", "main");
  if (res.status !== 0) return log(`pull failed (local edits in the way?):\n${res.stderr.trim()}`);
  log(`pulled new commit(s):\n${git("log", "--oneline", `${head}..HEAD`).stdout.trim()}`);
}

// The site's build remembers which commit it came from, so a manual `git pull` is picked up too.
const MARKER = path.join(APP, ".next", "built-commit");
const builtFrom = () => (existsSync(MARKER) ? readFileSync(MARKER, "utf8").trim() : "");

// App files that differ between the running build and the checked-out code (null = unknown, rebuild).
function changedSinceBuild() {
  const from = builtFrom();
  if (!built() || !from) return null;
  const res = git("diff", "--name-only", from, "HEAD", "--relative");
  return res.status === 0 ? res.stdout.split("\n").filter(Boolean) : null;
}

let failedAt = ""; // don't retry a broken commit every minute; wait for the next push
// Returns true when a fresh build is ready.
function rebuildIfNeeded() {
  const changed = changedSinceBuild();
  if (changed && !changed.length) return false;
  if (git("rev-parse", "HEAD").stdout.trim() === failedAt) return false;
  if (!changed || changed.some((f) => /^package(-lock)?\.json$/.test(f))) {
    log("installing packages");
    if (!npm("install")) log("npm install failed; the build may fail too");
  }
  const migrations = (changed ?? []).filter((f) => f.startsWith("supabase/migrations/"));
  if (migrations.length) {
    log(`!!! NEW DATABASE MIGRATION: run it in Supabase → SQL Editor before posting listings:\n    ${migrations.join("\n    ")}`);
  }
  const head = git("rev-parse", "HEAD").stdout.trim();
  log("building");
  // shortcut: builds in place, so the running site can glitch for ~30 s during the build; use a separate distDir if that matters.
  if (!npm("run build")) {
    log("build FAILED. Fix the error and push again.");
    failedAt = head;
    return false;
  }
  writeFileSync(MARKER, head);
  return true;
}

function check() {
  try {
    pull();
    if (rebuildIfNeeded()) {
      stopServer();
      startServer();
      log("updated to the latest version");
    } else if (!built()) {
      // A failed build can leave .next unusable.
      stopServer();
    }
  } catch (err) {
    log(`check failed: ${err.message}`);
  }
}

for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(sig, () => (stopServer(), process.exit(0)));
process.on("exit", stopServer);

pull();
rebuildIfNeeded();
if (built()) startServer();
else log("no working build; the site stays down until a push fixes it");
setInterval(check, EVERY);
log(`checking GitHub every ${EVERY / 1000} s`);
