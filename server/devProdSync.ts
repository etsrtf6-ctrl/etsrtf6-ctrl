import fs from "fs";
import os from "os";
import path from "path";
import { execFile } from "child_process";

export interface DevProdSyncStatus {
  status: "idle" | "syncing" | "synced" | "error";
  autoSyncEnabled: boolean;
  watchersActive: boolean;
  watchedDirsCount: number;
  lastSyncAt: number | null;
  lastDurationMs: number | null;
  lastChangedPath: string | null;
  lastError: string | null;
  syncCount: number;
  distExists: boolean;
  distServerExists: boolean;
  pending: boolean;
}

export interface DevProdSyncOptions {
  cwd?: string;
  autoSyncEnabled?: boolean;
  debounceMs?: number;
  onSyncEvent?: (event: { type: string; status: DevProdSyncStatus }) => void;
}

const WATCH_ROOT_DIRS = ["src", "server", "public"];
const WATCH_ROOT_FILES = ["server.ts", "index.html", "vite.config.ts"];
const IGNORE_DIRS = new Set([
  "dist",
  ".dist-staging",
  "node_modules",
  ".git",
  ".midad-uploads",
  ".midad-shared",
]);

function shouldIgnoreRelPath(relPath: string): boolean {
  const norm = relPath.replace(/\\/g, "/").replace(/^\.\//, "");
  if (!norm) return true;
  if (norm.startsWith(".dist-")) return true;
  const parts = norm.split("/");
  if (parts.some((p) => IGNORE_DIRS.has(p) || p.startsWith(".dist-old-"))) {
    return true;
  }
  const base = parts[parts.length - 1] || "";
  if (base.endsWith(".tmp") || base.endsWith("~") || base.startsWith(".#")) {
    return true;
  }
  return false;
}

function getLatestSourceMtimeMs(cwd: string): number {
  let latest = 0;

  for (const rootFile of WATCH_ROOT_FILES) {
    const full = path.join(cwd, rootFile);
    try {
      if (fs.existsSync(full)) {
        const st = fs.statSync(full);
        if (st.mtimeMs > latest) latest = st.mtimeMs;
      }
    } catch {
      // ignore stat race
    }
  }

  const walk = (dirPath: string) => {
    try {
      const entries = fs.readdirSync(dirPath, { withFileTypes: true });
      for (const ent of entries) {
        if (IGNORE_DIRS.has(ent.name) || ent.name.startsWith(".dist-")) continue;
        const full = path.join(dirPath, ent.name);
        if (ent.isDirectory()) {
          walk(full);
        } else {
          try {
            const st = fs.statSync(full);
            if (st.mtimeMs > latest) latest = st.mtimeMs;
          } catch {
            // ignore
          }
        }
      }
    } catch {
      // ignore
    }
  };

  for (const rootDir of WATCH_ROOT_DIRS) {
    const fullDir = path.join(cwd, rootDir);
    if (fs.existsSync(fullDir)) {
      walk(fullDir);
    }
  }

  return latest;
}

function runExecFile(cmd: string, args: string[], cwd: string): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    execFile(
      cmd,
      args,
      {
        cwd,
        maxBuffer: 1024 * 1024 * 16,
        env: { ...process.env },
      },
      (err, stdout, stderr) => {
        if (err) {
          const detail = (stderr || stdout || err.message || "").trim();
          reject(new Error(detail || err.message));
          return;
        }
        resolve({ stdout, stderr });
      }
    );
  });
}

function syncDirectoryInPlace(srcDir: string, dstDir: string) {
  fs.mkdirSync(dstDir, { recursive: true });
  const deferredEntryFiles = new Set([
    "index.html",
    "sw.js",
    "registerSW.js",
    "manifest.webmanifest",
    "server.cjs",
  ]);
  const validRelPaths = new Set<string>();

  const copyPass = (currentSrc: string, currentDst: string, relPrefix: string, onlyDeferred: boolean) => {
    fs.mkdirSync(currentDst, { recursive: true });
    for (const ent of fs.readdirSync(currentSrc, { withFileTypes: true })) {
      const rel = relPrefix ? `${relPrefix}/${ent.name}` : ent.name;
      const srcPath = path.join(currentSrc, ent.name);
      const dstPath = path.join(currentDst, ent.name);
      if (ent.isDirectory()) {
        validRelPaths.add(rel);
        copyPass(srcPath, dstPath, rel, onlyDeferred);
      } else {
        const isDeferred = deferredEntryFiles.has(rel);
        if (isDeferred === onlyDeferred) {
          validRelPaths.add(rel);
          fs.copyFileSync(srcPath, dstPath);
        }
      }
    }
  };

  // Pass 1: Copy all new hashed assets & static files before updating entry HTML/SW
  copyPass(srcDir, dstDir, "", false);
  // Pass 2: Copy index.html, sw.js, manifest, server.cjs so new HTML points to already-present assets
  copyPass(srcDir, dstDir, "", true);

  // Pass 3: Prune obsolete files/dirs (like old hashed asset chunks) cleanly
  const prunePass = (currentDst: string, relPrefix: string) => {
    for (const ent of fs.readdirSync(currentDst, { withFileTypes: true })) {
      const rel = relPrefix ? `${relPrefix}/${ent.name}` : ent.name;
      const dstPath = path.join(currentDst, ent.name);
      if (ent.isDirectory()) {
        if (!validRelPaths.has(rel)) {
          fs.rmSync(dstPath, { recursive: true, force: true });
        } else {
          prunePass(dstPath, rel);
        }
      } else if (!validRelPaths.has(rel)) {
        fs.rmSync(dstPath, { force: true });
      }
    }
  };
  prunePass(dstDir, "");
}

export function createDevToProdSyncManager(options: DevProdSyncOptions = {}) {
  const cwd = path.resolve(options.cwd || process.cwd());
  const debounceMs = Math.max(150, options.debounceMs ?? 450);
  const autoSyncEnabled =
    options.autoSyncEnabled ?? process.env.MIDAD_AUTO_SYNC_PROD !== "false";

  const watchers = new Map<string, fs.FSWatcher>();
  let debounceTimer: NodeJS.Timeout | null = null;
  let isSyncing = false;
  let pendingReason: string | null = null;
  let waitingResolvers: Array<(st: DevProdSyncStatus) => void> = [];

  const state: DevProdSyncStatus = {
    status: "idle",
    autoSyncEnabled,
    watchersActive: false,
    watchedDirsCount: 0,
    lastSyncAt: null,
    lastDurationMs: null,
    lastChangedPath: null,
    lastError: null,
    syncCount: 0,
    distExists: fs.existsSync(path.join(cwd, "dist", "index.html")),
    distServerExists: fs.existsSync(path.join(cwd, "dist", "server.cjs")),
    pending: false,
  };

  const refreshDistFlags = () => {
    state.distExists = fs.existsSync(path.join(cwd, "dist", "index.html"));
    state.distServerExists = fs.existsSync(path.join(cwd, "dist", "server.cjs"));
    state.watchedDirsCount = watchers.size;
  };

  const emit = (type: string) => {
    refreshDistFlags();
    try {
      options.onSyncEvent?.({ type, status: { ...state } });
    } catch {
      // ignore listener errors
    }
  };

  const cleanupOldStagingDirs = () => {
    try {
      for (const ent of fs.readdirSync(cwd, { withFileTypes: true })) {
        if (
          ent.isDirectory() &&
          (ent.name === ".dist-staging" || ent.name.startsWith(".dist-old-"))
        ) {
          fs.rmSync(path.join(cwd, ent.name), { recursive: true, force: true });
        }
      }
    } catch {
      // ignore cleanup failures
    }
  };

  const executeAtomicSync = async (reason: string): Promise<DevProdSyncStatus> => {
    if (isSyncing) {
      pendingReason = reason;
      state.pending = true;
      return new Promise((resolve) => {
        waitingResolvers.push(resolve);
      });
    }

    isSyncing = true;
    state.status = "syncing";
    state.lastChangedPath = reason;
    state.lastError = null;
    state.pending = false;
    emit("sync.started");

    const startedAt = Date.now();
    const stagingPath = path.join(os.tmpdir(), `midad-dist-staging-${process.pid}`);
    const distPath = path.join(cwd, "dist");

    try {
      fs.rmSync(stagingPath, { recursive: true, force: true });
      fs.mkdirSync(stagingPath, { recursive: true });

      const viteBin = path.join(cwd, "node_modules", "vite", "bin", "vite.js");
      if (fs.existsSync(viteBin)) {
        await runExecFile(
          process.execPath,
          [viteBin, "build", "--outDir", stagingPath, "--emptyOutDir"],
          cwd
        );
      } else {
        const npxCmd = process.platform === "win32" ? "npx.cmd" : "npx";
        await runExecFile(npxCmd, ["vite", "build", "--outDir", stagingPath, "--emptyOutDir"], cwd);
      }

      const serverOut = path.join(stagingPath, "server.cjs");
      try {
        const esbuild = await import("esbuild");
        await esbuild.build({
          entryPoints: [path.join(cwd, "server.ts")],
          bundle: true,
          platform: "node",
          format: "cjs",
          packages: "external",
          minify: true,
          outfile: serverOut,
        });
      } catch {
        const npxCmd = process.platform === "win32" ? "npx.cmd" : "npx";
        await runExecFile(
          npxCmd,
          [
            "esbuild",
            "server.ts",
            "--bundle",
            "--platform=node",
            "--format=cjs",
            "--packages=external",
            "--minify",
            `--outfile=${serverOut}`,
          ],
          cwd
        );
      }

      const stagedIndex = path.join(stagingPath, "index.html");
      if (!fs.existsSync(stagedIndex)) {
        throw new Error("فشل بناء ملف index.html داخل مجلد التجهيز.");
      }

      syncDirectoryInPlace(stagingPath, distPath);
      fs.rmSync(stagingPath, { recursive: true, force: true });

      state.status = "synced";
      state.lastSyncAt = Date.now();
      state.lastDurationMs = Date.now() - startedAt;
      state.syncCount += 1;
      state.lastError = null;
      emit("sync.completed");
      console.log(
        `[Dev↔Prod Sync] Synchronized dist/ from ${reason} in ${state.lastDurationMs}ms (#${state.syncCount})`
      );
    } catch (err: any) {
      try {
        fs.rmSync(stagingPath, { recursive: true, force: true });
      } catch {
        // ignore
      }
      state.status = "error";
      state.lastError = err?.message || "فشلت المزامنة الفورية للإنتاج.";
      state.lastDurationMs = Date.now() - startedAt;
      emit("sync.error");
      console.warn(`[Dev↔Prod Sync] Sync failed (${reason}):`, state.lastError);
    } finally {
      isSyncing = false;
    }

    if (pendingReason) {
      const nextReason = pendingReason;
      pendingReason = null;
      state.pending = false;
      const nextStatus = await executeAtomicSync(nextReason);
      const pendingResolvers = waitingResolvers.splice(0);
      pendingResolvers.forEach((r) => r(nextStatus));
      return nextStatus;
    }

    const currentSnapshot = getStatus();
    const pendingResolvers = waitingResolvers.splice(0);
    pendingResolvers.forEach((r) => r(currentSnapshot));
    return currentSnapshot;
  };

  const schedule = (changedRelPath = "manual") => {
    if (!autoSyncEnabled && changedRelPath !== "manual") return;
    const norm = changedRelPath.replace(/\\/g, "/").replace(/^\.\//, "");
    if (changedRelPath !== "manual" && changedRelPath !== "startup-check") {
      if (shouldIgnoreRelPath(norm)) return;
      const affectsBuild =
        norm.startsWith("src/") ||
        norm.startsWith("server/") ||
        norm.startsWith("public/") ||
        norm === "server.ts" ||
        norm === "index.html" ||
        norm === "vite.config.ts";
      if (!affectsBuild) return;
    }

    state.lastChangedPath = norm;
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      void executeAtomicSync(norm);
    }, debounceMs);
  };

  const attachDirWatcher = (dirPath: string) => {
    if (watchers.has(dirPath) || !fs.existsSync(dirPath)) return;
    const relDir = path.relative(cwd, dirPath);
    if (relDir && shouldIgnoreRelPath(relDir)) return;

    try {
      const watcher = fs.watch(dirPath, (_eventType, filename) => {
        const nameStr = filename ? filename.toString() : "";
        const changedAbs = nameStr ? path.join(dirPath, nameStr) : dirPath;
        const changedRel = path.relative(cwd, changedAbs) || relDir || "src";
        if (shouldIgnoreRelPath(changedRel)) return;

        // Watch newly created subdirectories automatically
        try {
          if (fs.existsSync(changedAbs) && fs.statSync(changedAbs).isDirectory()) {
            watchTree(changedAbs);
          }
        } catch {
          // ignore
        }

        schedule(changedRel);
      });
      watcher.on("error", () => {
        watchers.delete(dirPath);
        refreshDistFlags();
      });
      watchers.set(dirPath, watcher);
    } catch {
      // ignore unwatchable dir
    }
  };

  const watchTree = (rootDir: string) => {
    if (!fs.existsSync(rootDir)) return;
    attachDirWatcher(rootDir);
    try {
      for (const ent of fs.readdirSync(rootDir, { withFileTypes: true })) {
        if (ent.isDirectory() && !IGNORE_DIRS.has(ent.name)) {
          watchTree(path.join(rootDir, ent.name));
        }
      }
    } catch {
      // ignore
    }
  };

  const start = () => {
    cleanupOldStagingDirs();

    if (!autoSyncEnabled) {
      state.watchersActive = false;
      refreshDistFlags();
      return;
    }

    for (const rootDir of WATCH_ROOT_DIRS) {
      const fullDir = path.join(cwd, rootDir);
      if (fs.existsSync(fullDir)) {
        watchTree(fullDir);
      }
    }

    for (const rootFile of WATCH_ROOT_FILES) {
      const fullFile = path.join(cwd, rootFile);
      if (fs.existsSync(fullFile) && !watchers.has(fullFile)) {
        try {
          const w = fs.watch(fullFile, () => {
            schedule(rootFile);
          });
          w.on("error", () => {
            watchers.delete(fullFile);
          });
          watchers.set(fullFile, w);
        } catch {
          // ignore
        }
      }
    }

    state.watchersActive = watchers.size > 0;
    refreshDistFlags();

    // Check immediately at startup if dist/ is stale relative to src/ or server.ts
    const distIndex = path.join(cwd, "dist", "index.html");
    const distServer = path.join(cwd, "dist", "server.cjs");
    const latestSrcMs = getLatestSourceMtimeMs(cwd);
    const indexMtime = fs.existsSync(distIndex) ? fs.statSync(distIndex).mtimeMs : 0;
    const serverMtime = fs.existsSync(distServer) ? fs.statSync(distServer).mtimeMs : 0;
    const oldestDistMs = Math.min(indexMtime, serverMtime);

    if (oldestDistMs === 0 || latestSrcMs > oldestDistMs + 1000) {
      console.log("[Dev↔Prod Sync] Source files are newer than dist/ (or dist/ incomplete) — syncing immediately...");
      setTimeout(() => {
        void executeAtomicSync("startup-check");
      }, 1500);
    } else {
      state.status = "synced";
      state.lastSyncAt = Math.max(indexMtime, serverMtime);
    }
  };

  const stop = () => {
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    for (const watcher of watchers.values()) {
      try {
        watcher.close();
      } catch {
        // ignore
      }
    }
    watchers.clear();
    state.watchersActive = false;
    refreshDistFlags();
  };

  const getStatus = (): DevProdSyncStatus => {
    refreshDistFlags();
    return { ...state };
  };

  const triggerNow = async (reason = "manual"): Promise<DevProdSyncStatus> => {
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    return executeAtomicSync(reason);
  };

  return {
    start,
    stop,
    schedule,
    triggerNow,
    getStatus,
  };
}
