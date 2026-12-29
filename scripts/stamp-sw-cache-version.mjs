#!/usr/bin/env node
/**
 * Injects a deploy-specific CACHE_VERSION into public/sw.js before `next build`.
 *
 * Resolution order:
 *   1. VERCEL_GIT_COMMIT_SHA (Vercel production + preview)
 *   2. GITHUB_SHA (GitHub Actions)
 *   3. `git rev-parse HEAD` (local)
 *   4. ISO build timestamp (last resort)
 *
 * Usage:
 *   node scripts/stamp-sw-cache-version.mjs           # stamp for this build
 *   node scripts/stamp-sw-cache-version.mjs --restore # reset to the committed placeholder
 *
 * `npm run build` stamps via the prebuild hook and leaves the version in place
 * so `next start` / Vercel serve the deploy-specific worker. After a local build,
 * run `--restore` (or discard the change) before committing so the placeholder
 * stays in git.
 */

import { execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PLACEHOLDER_VERSION = "boring-pwa-dev";
const CACHE_VERSION_RE = /const CACHE_VERSION = "[^"]*";/;

const __dirname = dirname(fileURLToPath(import.meta.url));
const swPath = join(__dirname, "..", "public", "sw.js");
const restore = process.argv.includes("--restore");

function resolveVersionId() {
  const fromEnv =
    process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.GITHUB_SHA ||
    process.env.CF_PAGES_COMMIT_SHA ||
    "";

  if (fromEnv.trim()) {
    return fromEnv.trim().slice(0, 12);
  }

  try {
    return execSync("git rev-parse HEAD", {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    })
      .trim()
      .slice(0, 12);
  } catch {
    return new Date().toISOString().replace(/[-:TZ.]/g, "").slice(0, 14);
  }
}

function stamp(version) {
  const source = readFileSync(swPath, "utf8");
  if (!CACHE_VERSION_RE.test(source)) {
    console.error(
      `stamp-sw-cache-version: could not find CACHE_VERSION assignment in ${swPath}`,
    );
    process.exit(1);
  }

  const next = source.replace(
    CACHE_VERSION_RE,
    `const CACHE_VERSION = "${version}";`,
  );
  writeFileSync(swPath, next);
  return version;
}

if (restore) {
  stamp(PLACEHOLDER_VERSION);
  console.log(
    `stamp-sw-cache-version: restored CACHE_VERSION to "${PLACEHOLDER_VERSION}"`,
  );
  process.exit(0);
}

const version = `boring-pwa-${resolveVersionId()}`;
stamp(version);
console.log(`stamp-sw-cache-version: CACHE_VERSION = "${version}"`);
