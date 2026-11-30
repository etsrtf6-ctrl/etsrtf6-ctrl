import fs from "fs";
import path from "path";
import zlib from "zlib";
import { pipeline } from "stream/promises";

const cwd = process.cwd();
const primaryBin = path.join(cwd, "node_modules", "opencode-ai", "bin", "opencode.exe");
const altBins = [
  path.join(cwd, "node_modules", "opencode-ai", "bin", "opencode"),
  path.join(cwd, "node_modules", "opencode-linux-x64-baseline", "bin", "opencode"),
  path.join(cwd, "node_modules", "opencode-linux-x64", "bin", "opencode"),
  path.join(cwd, "node_modules", "opencode-linux-x64-musl", "bin", "opencode"),
  path.join(cwd, "node_modules", "opencode-linux-x64-baseline-musl", "bin", "opencode"),
  path.join(cwd, "node_modules", "opencode-linux-arm64", "bin", "opencode"),
  path.join(cwd, "node_modules", "opencode-linux-arm64-musl", "bin", "opencode"),
];

const gzTarget = path.join(cwd, "node_modules", "opencode-ai", "bin", "opencode.exe.gz");
const MIN_REAL_BINARY_BYTES = 1024 * 1024; // 1 MB (avoid re-compressing tiny shell launcher)

const LAUNCHER_SCRIPT = `#!/bin/sh
set -e
SELF="$0"
if command -v readlink >/dev/null 2>&1; then
  RESOLVED="$(readlink -f "$SELF" 2>/dev/null || echo "$SELF")"
else
  RESOLVED="$SELF"
fi
DIR="$(cd "$(dirname "$RESOLVED")" && pwd)"
GZ="$DIR/opencode.exe.gz"
OUT="\${TMPDIR:-/tmp}/midad-opencode-bin/opencode"
if [ ! -x "$OUT" ] && [ -f "$GZ" ]; then
  mkdir -p "$(dirname "$OUT")"
  TMP_OUT="$OUT.tmp.$$"
  if command -v gzip >/dev/null 2>&1; then
    gzip -dc "$GZ" > "$TMP_OUT"
  else
    node -e "const fs=require('fs'),z=require('zlib');fs.createReadStream(process.argv[1]).pipe(z.createGunzip()).pipe(fs.createWriteStream(process.argv[2]));" "$GZ" "$TMP_OUT"
  fi
  chmod 0755 "$TMP_OUT"
  mv -f "$TMP_OUT" "$OUT"
fi
exec "$OUT" "$@"
`;

function isLargeRealBinary(filePath) {
  try {
    return fs.existsSync(filePath) && fs.statSync(filePath).size > MIN_REAL_BINARY_BYTES;
  } catch {
    return false;
  }
}

async function main() {
  const sourceBin = [primaryBin, ...altBins].find((p) => isLargeRealBinary(p));

  if (sourceBin && !fs.existsSync(gzTarget)) {
    fs.mkdirSync(path.dirname(gzTarget), { recursive: true });
    const tmpGz = `${gzTarget}.tmp`;
    await pipeline(
      fs.createReadStream(sourceBin),
      zlib.createGzip({ level: 9 }),
      fs.createWriteStream(tmpGz)
    );
    fs.renameSync(tmpGz, gzTarget);
  }

  // Remove uncompressed binary copies so Cloud Run build stays well under 250 MB
  for (const p of altBins) {
    try {
      if (fs.existsSync(p)) {
        fs.unlinkSync(p);
      }
    } catch {
      // Ignore permission errors
    }
  }

  // Keep node_modules/.bin/opencode working via a tiny lazy-gunzip POSIX launcher (<1 KB)
  if (fs.existsSync(gzTarget)) {
    try {
      fs.mkdirSync(path.dirname(primaryBin), { recursive: true });
      fs.writeFileSync(primaryBin, LAUNCHER_SCRIPT, { mode: 0o755 });
      fs.chmodSync(primaryBin, 0o755);
    } catch {
      // Ignore if read-only
    }
  }
}

main().catch((err) => {
  console.warn("[compress-opencode] skipped:", err?.message || err);
});
