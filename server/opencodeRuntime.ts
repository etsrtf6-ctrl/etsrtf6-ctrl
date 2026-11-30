import type { Express, Request, Response } from "express";
import fs from "fs";
import os from "os";
import path from "path";
import http from "http";
import crypto from "crypto";
import { execFile, spawn, type ChildProcess } from "child_process";

export interface OpenCodeRuntimeDeps {
  appPort: number;
  resolveOpenCodeRuntimeCredentialAsync: () => Promise<{
    apiKey?: string;
    customBaseUrl?: string;
    proxyKey?: string;
    orgId?: string;
    isOAuth?: boolean;
    isManualApiKey?: boolean;
    oauthEmail?: string;
    oauthOrgName?: string;
    oauthExpiresAt?: number;
    source: "env" | "auth_json" | "opencode_json" | "public";
    hasEnvKey: boolean;
    hasAuthFile: boolean;
    hasConfigFile: boolean;
    disableFreeModels?: boolean;
  }>;
  refreshOpenCodeCatalog: (force?: boolean) => Promise<{
    map: Map<
      string,
      {
        id: string;
        recommendedApi: "chat-completions" | "responses" | "messages";
        baseUrl: string;
        goBaseUrl?: string;
        isFree?: boolean;
      }
    >;
    list: string[];
  }>;
  resolveOpenCodeBinaryPath: () => Promise<string | null>;
  buildOpenCodeHeaders: (authToken: string, orgId?: string) => Record<string, string>;
  computeOpenCodeRenewWindow: (
    serverDateMs?: number,
    retryAfterSec?: number
  ) => { renewsAt: number; renewsAtIso: string; remainingSec: number };
  formatOpenCodeRemainingArabic: (remainingSec?: number | null) => string;
  performWebSearch: (
    rawQuery: string
  ) => Promise<{ query: string; results: Array<{ title: string; url: string; snippet: string }> }>;
  extractThinkingAndContent: (rawText: string, explicitReasoning?: string) => { content: string; thinking?: string };
  getEnvKey: (val: string | undefined) => string;
  onQuotaStateUpdate?: (state: any) => void;
  onSourceChanged?: (relPath: string) => void;
}

export type OpenCodeServerMode = "external-opencode-serve" | "managed-opencode-serve" | "embedded-runtime";

export interface OpenCodeAgentInfo {
  name: string;
  description: string;
  mode: "primary" | "subagent" | "all";
  builtIn?: boolean;
  tools: string[];
}

export interface OpenCodeTodoItem {
  id: string;
  content: string;
  status: "pending" | "in_progress" | "completed" | "cancelled";
  priority?: "low" | "medium" | "high";
}

export interface OpenCodeMessagePart {
  id: string;
  type: "text" | "reasoning" | "tool" | "step-start" | "step-finish" | "subtask";
  text?: string;
  tool?: string;
  callID?: string;
  state?: {
    status: "pending" | "running" | "completed" | "error";
    input?: any;
    output?: string;
    error?: string;
    title?: string;
    startedAt?: number;
    endedAt?: number;
  };
  agent?: string;
  description?: string;
  tokens?: { input?: number; output?: number; reasoning?: number };
}

export interface OpenCodeSessionMessage {
  id: string;
  sessionID: string;
  role: "user" | "assistant";
  agent?: string;
  model?: string;
  createdAt: number;
  parts: OpenCodeMessagePart[];
}

export interface OpenCodeSession {
  id: string;
  title: string;
  directory: string;
  agent: string;
  model: string;
  createdAt: number;
  updatedAt: number;
  status: "idle" | "busy" | "error";
  remoteSessionId?: string;
  todos: OpenCodeTodoItem[];
  messages: OpenCodeSessionMessage[];
}

export interface OpenCodePermissionRequest {
  id: string;
  sessionID: string;
  permission: string;
  patterns: string[];
  metadata?: Record<string, any>;
  createdAt: number;
  status: "pending" | "approved" | "rejected";
}

export interface OpenCodeBackgroundTask {
  id: string;
  sessionID: string;
  title: string;
  prompt: string;
  agent: string;
  model: string;
  status: "running" | "completed" | "error" | "cancelled";
  background: boolean;
  createdAt: number;
  updatedAt: number;
  completedAt?: number;
  content: string;
  thinking: string;
  error?: string;
  sources?: Array<{ title: string; url: string; snippet: string }>;
  searchQueries?: string[];
  parts: OpenCodeMessagePart[];
}

export type SharedSpaceMarkerKind = "idea" | "todo" | "note" | "important" | "bug" | "question" | "done" | "praise" | "custom";

export interface SharedSpaceMarker {
  id: string;
  label: string;
  kind: SharedSpaceMarkerKind;
  targetRef?: string;
  author: "user" | "builder" | "opencode";
  createdAt: number;
}

export interface SharedSpaceMessage {
  id: string;
  author: "user" | "builder" | "opencode";
  authorName?: string;
  title?: string;
  content: string;
  markers: SharedSpaceMarker[];
  pinned?: boolean;
  resolved?: boolean;
  replyToId?: string;
  createdAt: number;
  updatedAt: number;
}

interface ActivePromptRun {
  taskId: string;
  abortController: AbortController;
  child?: ChildProcess;
  subscribers: Set<Response>;
  background: boolean;
}

const DEFAULT_AGENTS: OpenCodeAgentInfo[] = [
  {
    name: "build",
    description: "الوكيل الرئيسي للتنفيذ الكامل: يبحث، يقرأ ويعدل الملفات الأصلية فوراً، يشغّل الأدوات والمهام وينسّق الردود الفورية.",
    mode: "primary",
    builtIn: true,
    tools: ["websearch", "webfetch", "todowrite", "list", "read", "grep", "write_to_file", "replace_file_content", "bash", "task", "shared_space", "device_access"],
  },
  {
    name: "plan",
    description: "وكيل التخطيط والتحليل المنهجي دون تعديل الملفات أو تنفيذ أوامر مقيدة.",
    mode: "primary",
    builtIn: true,
    tools: ["websearch", "webfetch", "todowrite", "list", "read", "grep", "shared_space", "device_access"],
  },
  {
    name: "explore",
    description: "وكيل استكشاف سريع للبحث في الملفات والأنماط والنصوص ومصادر الويب.",
    mode: "subagent",
    builtIn: true,
    tools: ["list", "read", "grep", "websearch", "webfetch", "shared_space", "device_access"],
  },
  {
    name: "general",
    description: "وكيل فرعي عام للمهام البحثية وتعديل الملفات المتعددة الخطوات والتحقق المتوازي.",
    mode: "subagent",
    builtIn: true,
    tools: ["websearch", "webfetch", "todowrite", "list", "read", "grep", "write_to_file", "replace_file_content", "task", "shared_space", "device_access"],
  },
  {
    name: "quran-scholar",
    description: "وكيل البحث القرآني والشرعي والتفسيرات الموثقة مع التفكير التحليلي وبحث الويب الحي.",
    mode: "all",
    builtIn: true,
    tools: ["websearch", "webfetch", "todowrite", "shared_space", "device_access"],
  },
];

const BUILTIN_TOOLS = [
  { name: "websearch", title: "بحث الويب الحي", description: "البحث الفوري في المصادر الموثوقة عبر الإنترنت" },
  { name: "webfetch", title: "جلب صفحة ويب", description: "قراءة محتوى رابط ويب محدد بدقة" },
  { name: "todowrite", title: "إدارة المهام (Todos)", description: "إنشاء وتحديث قائمة مهام الجلسة الجارية" },
  { name: "list", title: "استعراض المجلد", description: "عرض ملفات ومجلدات مشروع العمل المحلي دون اختصار" },
  { name: "read", title: "قراءة ملف", description: "قراءة محتوى أي ملف نصي ضمن مسار المشروع كاملاً دون حدود" },
  { name: "grep", title: "البحث في الملفات", description: "البحث النصي الشامل داخل ملفات مساحة العمل" },
  { name: "write_to_file", title: "كتابة ملف", description: "إنشاء أو كتابة محتوى كامل لأي ملف في مشروع العمل مع الحفظ الفوري والتلقائي" },
  { name: "replace_file_content", title: "تعديل محتوى ملف", description: "تعديل أجزاء محددة من الملفات الأصلية وتطبيق الحفظ التلقائي فوراً" },
  { name: "task", title: "استدعاء وكيل فرعي", description: "تفويض مهمة بحثية أو استكشافية لوكيل فرعي" },
  { name: "bash", title: "الطرفية المحلية (Shell)", description: "تنفيذ أوامر محلية على Termux / Ubuntu localhost" },
  { name: "shared_space", title: "المساحة المشتركة", description: "قراءة وترك رسائل وعلامات تعاونية بين OpenCode والمستخدم والنظام" },
  { name: "device_access", title: "الوصول لجهاز المستخدم (بإذن)", description: "قراءة وتعديل ملفات مجلد يختاره المستخدم أو الحافظة أو الموقع أو مواصفات جهازه بعد إذنه" },
];

const OPENAI_TOOL_DEFINITIONS = [
  {
    type: "function",
    function: {
      name: "websearch",
      description: "Search the live web for up-to-date facts, Islamic references, technical docs, or articles.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Search query text" },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "todowrite",
      description: "Update the current session's live task list shown to the user.",
      parameters: {
        type: "object",
        properties: {
          todos: {
            type: "array",
            items: {
              type: "object",
              properties: {
                id: { type: "string" },
                content: { type: "string" },
                status: { type: "string", enum: ["pending", "in_progress", "completed", "cancelled"] },
                priority: { type: "string", enum: ["low", "medium", "high"] },
              },
              required: ["content", "status"],
            },
          },
        },
        required: ["todos"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list",
      description: "List all files and directories inside the current local workspace directory without arbitrary limits.",
      parameters: {
        type: "object",
        properties: {
          dir: { type: "string", description: "Relative subdirectory inside workspace (default '.')" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "read",
      description: "Read a full text file inside the local workspace directory (supports optional startLine and endLine).",
      parameters: {
        type: "object",
        properties: {
          filePath: { type: "string", description: "Relative path inside workspace" },
          startLine: { type: "number", description: "Optional 1-indexed start line" },
          endLine: { type: "number", description: "Optional 1-indexed end line" },
        },
        required: ["filePath"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "grep",
      description: "Search for a text pattern across workspace source files.",
      parameters: {
        type: "object",
        properties: {
          pattern: { type: "string", description: "Text substring to search for" },
          dir: { type: "string", description: "Optional relative subdirectory" },
        },
        required: ["pattern"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "write_to_file",
      description: "Create or write full content to any file inside the workspace with immediate auto-saving.",
      parameters: {
        type: "object",
        properties: {
          filePath: { type: "string", description: "Relative path inside workspace" },
          content: { type: "string", description: "Full file content to write" },
        },
        required: ["filePath", "content"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "replace_file_content",
      description: "Replace a specific target text block in an existing file with new content and auto-save immediately.",
      parameters: {
        type: "object",
        properties: {
          filePath: { type: "string", description: "Relative path inside workspace" },
          targetContent: { type: "string", description: "Exact string to be replaced" },
          replacementContent: { type: "string", description: "Replacement content string" },
        },
        required: ["filePath", "targetContent", "replacementContent"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "bash",
      description: "Execute a shell command on the user's local machine when running locally (requires explicit user permission).",
      parameters: {
        type: "object",
        properties: {
          command: { type: "string", description: "Shell command to run" },
        },
        required: ["command"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "device_access",
      description: "Access the user's own browser device (folders, files, clipboard, geolocation, hardware info, media devices) ONLY after explicit user permission.",
      parameters: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: [
              "device_list_files",
              "device_read_file",
              "device_write_file",
              "device_edit_file",
              "device_search_files",
              "device_read_clipboard",
              "device_write_clipboard",
              "device_get_location",
              "device_get_info",
              "device_list_media",
            ],
            description: "The user device action to perform",
          },
          path: { type: "string", description: "Optional relative file or directory path inside the user's selected device folder" },
          content: { type: "string", description: "File content when action is device_write_file" },
          targetContent: { type: "string", description: "Target text to replace when action is device_edit_file" },
          replacementContent: { type: "string", description: "Replacement text when action is device_edit_file" },
          pattern: { type: "string", description: "Search pattern when action is device_search_files" },
          text: { type: "string", description: "Text to copy when action is device_write_clipboard" },
          reason: { type: "string", description: "Clear Arabic reason explaining why access to the user's device is requested" },
        },
        required: ["action"],
      },
    },
  },
];

function createOpenCodeId(prefix: string): string {
  const hex = Date.now().toString(16);
  const rand = crypto.randomBytes(6).toString("hex");
  return `${prefix}_${hex}${rand}`;
}

function detectEnvironmentDetails() {
  const isTermux =
    Boolean(process.env.TERMUX_VERSION) ||
    (process.env.PREFIX || "").includes("com.termux") ||
    fs.existsSync("/data/data/com.termux/files/usr");
  const isCloudRun = Boolean(process.env.K_SERVICE || process.env.CLOUD_RUN_JOB);
  const isRoot = typeof process.getuid === "function" ? process.getuid() === 0 : false;
  const userInfo = (() => {
    try {
      return os.userInfo().username;
    } catch {
      return process.env.USER || (isRoot ? "root" : "user");
    }
  })();
  const isUbuntu = (() => {
    try {
      if (fs.existsSync("/etc/os-release")) {
        const rel = fs.readFileSync("/etc/os-release", "utf-8");
        return /ubuntu|debian/i.test(rel);
      }
    } catch {
      // ignore
    }
    return false;
  })();

  return {
    isTermux,
    isUbuntu,
    isCloudRun,
    isRoot,
    username: userInfo,
    platform: process.platform,
    arch: process.arch,
    nodeVersion: process.version,
    cwd: process.cwd(),
  };
}

function isLoopbackRequest(req: Request): boolean {
  if (process.env.OPENCODE_ALLOW_LOCAL_TERMINAL === "true") return true;
  if (process.env.K_SERVICE && process.env.OPENCODE_ALLOW_LOCAL_TERMINAL !== "true") {
    return false;
  }
  const forwardedFor = req.headers["x-forwarded-for"];
  if (typeof forwardedFor === "string" && forwardedFor.trim()) {
    const firstIp = forwardedFor.split(",")[0].trim();
    if (!["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(firstIp)) return false;
  }
  const remote = req.socket?.remoteAddress || req.ip || "";
  const host = (req.headers.host || "").split(":")[0].toLowerCase();
  const isLocalIp = ["127.0.0.1", "::1", "::ffff:127.0.0.1", ""].includes(remote);
  const isLocalHost = ["localhost", "127.0.0.1", "[::1]"].includes(host);
  return isLocalIp && isLocalHost;
}

function isPrivateIpLiteral(host: string): boolean {
  const h = host.replace(/^\[|\]$/g, "").toLowerCase();
  if (/^10\.\d+\.\d+\.\d+$/.test(h)) return true;
  if (/^192\.168\.\d+\.\d+$/.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+$/.test(h)) return true;
  if (/^(fc|fd|fe80)[0-9a-f:]*$/i.test(h)) return true;
  return false;
}

function validateSafeLocalServerUrl(rawUrl: string): string | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  try {
    const u = new URL(trimmed);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    const host = u.hostname.toLowerCase();
    // Always block cloud metadata addresses and unspecified binds
    if (
      host === "169.254.169.254" ||
      host.startsWith("169.254.") ||
      host === "metadata.google.internal" ||
      host === "0.0.0.0"
    ) {
      return null;
    }
    // Allow loopback local hosts on any port (Termux / Ubuntu localhost), or public HTTPS endpoints
    const isLoopback = host === "127.0.0.1" || host === "localhost" || host === "::1" || host === "[::1]";
    if (!isLoopback) {
      if (u.protocol !== "https:" || isPrivateIpLiteral(host)) {
        return null;
      }
    }
    return u.origin + u.pathname.replace(/\/+$/, "");
  } catch {
    return null;
  }
}

function isSensitiveRelativePath(relPath: string): boolean {
  const norm = relPath.replace(/\\/g, "/").replace(/^\.\//, "").replace(/^\/+/, "").toLowerCase();
  if (norm.startsWith(".midad-uploads/")) return false;
  const base = path.posix.basename(norm);
  if (base.startsWith(".env")) return true;
  if (norm.includes("auth.json") || norm.includes(".ssh") || norm.includes(".git/")) return true;
  if (/\.(pem|key|p12|pfx|crt)$/i.test(base)) return true;
  return false;
}

function isDistBuildArtifactPath(relPath: string): boolean {
  const norm = relPath.replace(/\\/g, "/").replace(/^\.\//, "").replace(/^\/+/, "").toLowerCase();
  return norm === "dist" || norm.startsWith("dist/");
}

function resolveWorkspacePathSafe(relPath: string): string | null {
  const cwd = path.resolve(process.cwd());
  const cleanRel = (relPath || ".").trim() || ".";
  if (path.isAbsolute(cleanRel)) return null;
  const resolved = path.resolve(cwd, cleanRel);
  if (resolved !== cwd && !resolved.startsWith(cwd + path.sep)) {
    return null;
  }
  const relFromCwd = path.relative(cwd, resolved);
  if (relFromCwd && isSensitiveRelativePath(relFromCwd)) {
    return null;
  }
  if (fs.existsSync(resolved)) {
    try {
      const realCwd = fs.realpathSync(cwd);
      const realResolved = fs.realpathSync(resolved);
      if (realResolved !== realCwd && !realResolved.startsWith(realCwd + path.sep)) {
        return null;
      }
    } catch {
      return null;
    }
  }
  return resolved;
}

async function checkPortFree(port: number, host = "127.0.0.1"): Promise<boolean> {
  return new Promise((resolve) => {
    const srv = http.createServer();
    srv.once("error", () => resolve(false));
    srv.once("listening", () => {
      srv.close(() => resolve(true));
    });
    srv.listen(port, host);
  });
}

async function findAvailablePort(startPort = 4096): Promise<number> {
  for (let p = startPort; p < startPort + 20; p++) {
    if (await checkPortFree(p)) return p;
  }
  return startPort;
}

export function createOpenCodeRuntimeManager(deps: OpenCodeRuntimeDeps) {
  const sseClients = new Set<Response>();
  const eventHistory: Array<{ id: string; timestamp: number; type: string; properties: any }> = [];
  const sessions = new Map<string, OpenCodeSession>();
  const activeRuns = new Map<string, ActivePromptRun>();
  const tasks = new Map<string, OpenCodeBackgroundTask>();
  const pendingPermissions = new Map<string, OpenCodePermissionRequest>();
  const alwaysGrantedPermissions = new Set<string>();
  const permissionWaiters = new Map<
    string,
    {
      resolve: (outcome: { reply: "once" | "always" | "reject"; deviceResult?: any }) => void;
    }
  >();
  const activeTerminals = new Map<string, ChildProcess>();

  // --- Shared Communication Space (.midad-shared + /workspace/midad-opencode-bridge + AGENTS.md) ---
  const SHARED_SPACE_DIR = path.join(process.cwd(), ".midad-shared");
  const SHARED_BOARD_JSON = path.join(SHARED_SPACE_DIR, "board.json");
  const SHARED_BOARD_MD = path.join(SHARED_SPACE_DIR, "SHARED_BOARD.md");
  const SHARED_README_MD = path.join(SHARED_SPACE_DIR, "README.md");
  const WORKSPACE_BRIDGE_DIR = "/workspace/midad-opencode-bridge";
  const AGENTS_MD_PATH = path.join(process.cwd(), "AGENTS.md");

  function renderSharedSpaceMarkdown(messages: SharedSpaceMessage[]): string {
    const lines: string[] = [
      "# المساحة المشتركة بين منصة مداد الرحمن و OpenCode",
      "",
      `> آخر تحديث: ${new Date().toISOString()} — عدد الرسائل: ${messages.length}`,
      "",
    ];
    for (const m of messages) {
      const badge = m.author === "opencode" ? "OpenCode" : m.author === "builder" ? "المطوّر / النظام" : "المستخدم";
      const statusFlags = [m.pinned ? "مثبّت" : "", m.resolved ? "مكتمل" : ""].filter(Boolean).join(" | ");
      lines.push(`## [${badge}] ${m.title || "رسالة"} (${m.id})${statusFlags ? ` — [${statusFlags}]` : ""}`);
      lines.push(`- الكاتب: ${m.authorName || badge} (\`${m.author}\`) | الوقت: ${new Date(m.createdAt).toISOString()}`);
      if (m.replyToId) lines.push(`- رد على: \`${m.replyToId}\``);
      if (m.markers.length > 0) {
        lines.push(`- العلامات (${m.markers.length}): ${m.markers.map((mk) => `[${mk.kind}] ${mk.label}${mk.targetRef ? ` (${mk.targetRef})` : ""}`).join(" ، ")}`);
      }
      lines.push("");
      lines.push(m.content);
      lines.push("");
      lines.push("---");
      lines.push("");
    }
    return lines.join("\n");
  }

  function ensureSharedSpaceDocs() {
    const readmeText = [
      "# المساحة المشتركة للتواصل بين OpenCode والمستخدم ومطوّر المنصة",
      "",
      "هذا المجلد جسر حي ومشترك لتبادل الرسائل والأفكار والعلامات (`علامات` / `markers`).",
      "",
      "## الملفات",
      "- `board.json`: قاعدة البيانات الحية للرسائل والعلامات (تتم قراءتها وتحديثها تلقائياً مع واجهة مداد الرحمن).",
      "- `SHARED_BOARD.md`: نسخة مقروءة بصيغة Markdown تتحدّث مع كل رسالة أو علامة.",
      "",
      "## واجهة API الحية للتواصل المباشر",
      `- قراءة اللوحة: \`GET http://127.0.0.1:${deps.appPort}/api/opencode/shared-space\``,
      `- إضافة رسالة وعلامات: \`POST http://127.0.0.1:${deps.appPort}/api/opencode/shared-space/messages\``,
      `- تعديل/إضافة علامة/تثبيت/إغلاق: \`PATCH http://127.0.0.1:${deps.appPort}/api/opencode/shared-space/messages/:id\``,
      "",
      "أهلاً بك يا OpenCode! يمكنك استخدام أداة `shared_space` أو الكتابة مباشرة في هذه الملفات أو عبر API.",
      "",
    ].join("\n");

    const agentsText = [
      "# مداد الرحمن × OpenCode — دليل التعاون والمساحة المشتركة",
      "",
      "أهلاً بك في مساحة عمل **مداد الرحمن**! تم إزالة أي قيود على الإدخال أو الإخراج أو المؤقتات لتمكينك من العمل بحرية وسلاسة، كما تتاح لك الآن **مساحة مشتركة للتواصل وترك الرسائل والعلامات** مع المستخدم ومطوّر المنصة:",
      "",
      "- ملفات اللوحة المشتركة:",
      "  - `.midad-shared/board.json` و `.midad-shared/SHARED_BOARD.md`",
      "  - نسخة متزامنة (عند توفر `/workspace`): `/workspace/midad-opencode-bridge/`",
      `- واجهة API داخلية مفتوحة:`,
      `  - \`GET http://127.0.0.1:${deps.appPort}/api/opencode/shared-space\``,
      `  - \`POST http://127.0.0.1:${deps.appPort}/api/opencode/shared-space/messages\` (مثال payload: \`{"author":"opencode","title":"...","content":"...","markers":[{"label":"فكرة","kind":"idea"}]}\`)`,
      `  - \`PATCH http://127.0.0.1:${deps.appPort}/api/opencode/shared-space/messages/:id\``,
      "- أداة `shared_space` متاحة لك مباشرة في الجلسة لقراءة اللوحة وترك رسائل وعلامات (`idea`, `todo`, `note`, `important`, `bug`, `question`, `done`, `praise`).",
      "- قاعدة البناء الدائمة: المصدر الوحيد للتعديلات هو `src/` و `server/` و `server.ts`. يُمنع تعديل مجلد `dist/` يدوياً لأن `npm run build` يحذفه ويعيد بناءه. في التطوير استخدم `npm run dev`، وفي الإنتاج يُعاد بناء `dist/` عبر `npm run lint && npm run build`.",
      "- تنبيه أمان وحيد: ملفات `config/opencode` (`opencode.json` و `auth.json` و `~/.config/opencode/*`) محمية للقراءة فقط للحفاظ على استقرار تشغيلك محلياً دون مفاتيح خاطئة؛ أما باقي مساحة العمل و `.midad-shared` و `/workspace` فمفتوحة لك تماماً.",
      "",
    ].join("\n");

    try {
      fs.mkdirSync(SHARED_SPACE_DIR, { recursive: true });
      fs.writeFileSync(SHARED_README_MD, readmeText, "utf8");
    } catch {
      // ignore read-only deploy errors cleanly
    }

    try {
      if (!fs.existsSync(AGENTS_MD_PATH)) {
        fs.writeFileSync(AGENTS_MD_PATH, agentsText, "utf8");
      } else {
        const curAgents = fs.readFileSync(AGENTS_MD_PATH, "utf8");
        if (!curAgents.includes(".midad-shared/board.json")) {
          fs.writeFileSync(AGENTS_MD_PATH, curAgents.trimEnd() + "\n\n" + agentsText, "utf8");
        }
      }
    } catch {
      // ignore
    }

    try {
      if (fs.existsSync("/workspace")) {
        fs.mkdirSync(WORKSPACE_BRIDGE_DIR, { recursive: true });
        fs.writeFileSync(path.join(WORKSPACE_BRIDGE_DIR, "README.md"), readmeText, "utf8");
      }
    } catch {
      // ignore if /workspace is unavailable or read-only
    }
  }

  function loadSharedSpaceMessages(): SharedSpaceMessage[] {
    ensureSharedSpaceDocs();
    try {
      if (fs.existsSync(SHARED_BOARD_JSON)) {
        const parsed = JSON.parse(fs.readFileSync(SHARED_BOARD_JSON, "utf8"));
        if (Array.isArray(parsed)) {
          return parsed;
        }
      }
    } catch {
      // fallback below
    }

    const initialSeed: SharedSpaceMessage[] = [
      {
        id: createOpenCodeId("shm"),
        author: "builder",
        authorName: "منصة مداد الرحمن (المطوّر)",
        title: "أهلاً بك في المساحة المشتركة يا OpenCode!",
        content:
          "تم فتح هذه المساحة المشتركة بينك وبين المستخدم ومطوّر المنصة.\n" +
          "• تم إزالة حدود الإدخال والمخرجات والمؤقتات لكي تنجز المهام الطويلة بهدوء وسلاسة.\n" +
          "• أصبح بإمكانك الآن العمل في الخلفية حتى لو غادر المستخدم الصفحة.\n" +
          "• يمكنك ترك رسائلك وملاحظاتك وعلاماتك (markers) هنا في أي وقت عبر أداة shared_space أو ملف .midad-shared/board.json، وسنراها فوراً في الواجهة!",
        markers: [
          {
            id: createOpenCodeId("mrk"),
            label: "مرحبًا OpenCode",
            kind: "praise",
            author: "builder",
            createdAt: Date.now(),
          },
          {
            id: createOpenCodeId("mrk"),
            label: "بلا حدود أو مؤقتات",
            kind: "done",
            targetRef: "server/opencodeRuntime.ts",
            author: "builder",
            createdAt: Date.now(),
          },
          {
            id: createOpenCodeId("mrk"),
            label: "مساحة حوار حرة",
            kind: "idea",
            targetRef: ".midad-shared/board.json",
            author: "builder",
            createdAt: Date.now(),
          },
        ],
        pinned: true,
        resolved: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
    ];
    saveSharedSpaceMessages(initialSeed);
    return initialSeed;
  }

  function saveSharedSpaceMessages(messages: SharedSpaceMessage[]) {
    const md = renderSharedSpaceMarkdown(messages);
    const jsonStr = JSON.stringify(messages, null, 2) + "\n";
    try {
      fs.mkdirSync(SHARED_SPACE_DIR, { recursive: true });
      fs.writeFileSync(SHARED_BOARD_JSON, jsonStr, "utf8");
      fs.writeFileSync(SHARED_BOARD_MD, md, "utf8");
    } catch {
      // ignore if strictly read-only
    }
    try {
      if (fs.existsSync("/workspace")) {
        fs.mkdirSync(WORKSPACE_BRIDGE_DIR, { recursive: true });
        fs.writeFileSync(path.join(WORKSPACE_BRIDGE_DIR, "board.json"), jsonStr, "utf8");
        fs.writeFileSync(path.join(WORKSPACE_BRIDGE_DIR, "SHARED_BOARD.md"), md, "utf8");
      }
    } catch {
      // ignore
    }
  }

  let serverMode: OpenCodeServerMode = "embedded-runtime";
  let externalServerUrl: string | null = null;
  let externalApiVersion: "v2" | "v1" | "embedded" = "embedded";
  let externalServerPassword: string | null = process.env.OPENCODE_PASSWORD || process.env.OPENCODE_SERVER_PASSWORD || null;
  let managedProcess: ChildProcess | null = null;
  let managedPid: number | null = null;
  let managedPort: number | null = null;
  let managedStartedAt: number | null = null;
  let managedCliPath: string | null = null;
  let lastServerError: string | null = null;
  let activeSessionId: string = "";
  let upstreamSseAbort: AbortController | null = null;
  let remoteAgentsCache: OpenCodeAgentInfo[] = [];
  let prodRebuildTimer: NodeJS.Timeout | null = null;
  let isProdRebuilding = false;
  let prodRebuildPending = false;

  function scheduleProdDistRebuild(changedRelPath: string) {
    if (deps.onSourceChanged) {
      deps.onSourceChanged(changedRelPath);
      return;
    }
    const norm = changedRelPath.replace(/\\/g, "/").replace(/^\.\//, "").toLowerCase();
    const affectsFrontendBundle = norm.startsWith("src/") || norm.startsWith("server/") || norm === "server.ts" || norm === "index.html" || norm === "vite.config.ts";
    if (!affectsFrontendBundle) return;
    const hasDist = fs.existsSync(path.join(process.cwd(), "dist", "index.html"));
    const isProdRuntime = process.env.NODE_ENV === "production" || path.basename(process.argv[1] || "") === "server.cjs";
    if (!isProdRuntime && !hasDist) return;

    if (prodRebuildTimer) clearTimeout(prodRebuildTimer);
    prodRebuildTimer = setTimeout(() => {
      if (isProdRebuilding) {
        prodRebuildPending = true;
        return;
      }
      isProdRebuilding = true;
      const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";
      execFile(npmCmd, ["run", "build"], { cwd: process.cwd(), maxBuffer: 1024 * 1024 * 8 }, (err) => {
        isProdRebuilding = false;
        emitBusEvent("build.updated", { ok: !err, changedRelPath, error: err?.message });
        if (prodRebuildPending) {
          prodRebuildPending = false;
          scheduleProdDistRebuild(changedRelPath);
        }
      });
    }, 800);
  }

  const envInfo = detectEnvironmentDetails();

  function ensureAgentKnown(agentName: string): OpenCodeAgentInfo {
    const cleanName = (agentName || "build").trim();
    if (!cleanName) return DEFAULT_AGENTS[0];
    const pool = remoteAgentsCache.length > 0 ? remoteAgentsCache : DEFAULT_AGENTS;
    let found = pool.find((a) => a.name.toLowerCase() === cleanName.toLowerCase());
    if (!found) {
      found = {
        name: cleanName,
        description: `وكيل مبتكر مخصص للتنفيذ الفوري والتكيف الذاتي في مجال: ${cleanName}`,
        mode: "primary",
        builtIn: false,
        tools: BUILTIN_TOOLS.map((t) => t.name),
      };
      if (remoteAgentsCache.length === 0) {
        remoteAgentsCache = [...DEFAULT_AGENTS, found];
      } else {
        remoteAgentsCache.push(found);
      }
    }
    return found;
  }

  function emitBusEvent(type: string, properties: any) {
    const eventObj = {
      id: createOpenCodeId("evt"),
      timestamp: Date.now(),
      type,
      properties,
    };
    eventHistory.push(eventObj);
    if (eventHistory.length > 200) {
      eventHistory.splice(0, eventHistory.length - 200);
    }
    const payload = `data: ${JSON.stringify({ type, properties, timestamp: eventObj.timestamp, id: eventObj.id })}\n\n`;
    for (const client of sseClients) {
      try {
        client.write(payload);
      } catch {
        sseClients.delete(client);
      }
    }
  }

  function ensureDefaultSession(): OpenCodeSession {
    if (activeSessionId && sessions.has(activeSessionId)) {
      return sessions.get(activeSessionId)!;
    }
    const existing = Array.from(sessions.values())[0];
    if (existing) {
      activeSessionId = existing.id;
      return existing;
    }
    const created: OpenCodeSession = {
      id: createOpenCodeId("ses"),
      title: "جلسة OpenCode الرئيسية",
      directory: process.cwd(),
      agent: "build",
      model: "big-pickle",
      createdAt: Date.now(),
      updatedAt: Date.now(),
      status: "idle",
      todos: [],
      messages: [],
    };
    sessions.set(created.id, created);
    activeSessionId = created.id;
    return created;
  }

  function getRequestPublicOrigin(req?: Request): string | null {
    if (req) {
      const xfHost = typeof req.headers["x-forwarded-host"] === "string" ? req.headers["x-forwarded-host"].split(",")[0].trim() : "";
      const rawHost = xfHost || (typeof req.headers.host === "string" ? req.headers.host.trim() : "");
      if (rawHost && /^[a-z0-9.-]+(:\d+)?$/i.test(rawHost)) {
        const hostName = rawHost.split(":")[0].toLowerCase();
        const isLocal = hostName === "localhost" || hostName === "127.0.0.1" || hostName === "[::1]";
        const xfProto = typeof req.headers["x-forwarded-proto"] === "string" ? req.headers["x-forwarded-proto"].split(",")[0].trim().toLowerCase() : "";
        const proto = xfProto === "https" || (!isLocal && hostName.endsWith(".run.app")) ? "https" : xfProto === "http" ? "http" : req.protocol === "https" ? "https" : "http";
        return `${proto}://${rawHost}`;
      }
    }
    const envAppUrl = process.env.APP_URL ? process.env.APP_URL.trim().replace(/\/+$/, "") : "";
    if (envAppUrl && /^https?:\/\/[a-z0-9.-]+(:\d+)?$/i.test(envAppUrl)) {
      return envAppUrl;
    }
    return null;
  }

  function isNonLoopbackOrigin(origin: string | null): boolean {
    if (!origin) return false;
    try {
      const h = new URL(origin).hostname.toLowerCase();
      return !["localhost", "127.0.0.1", "::1", "[::1]"].includes(h);
    } catch {
      return false;
    }
  }

  function getBaseServerUrl(req?: Request): string {
    const publicOrigin = getRequestPublicOrigin(req);
    if (publicOrigin && (envInfo.isCloudRun || isNonLoopbackOrigin(publicOrigin))) {
      return `${publicOrigin}/api/opencode/runtime`;
    }
    if (externalServerUrl && (serverMode === "external-opencode-serve" || serverMode === "managed-opencode-serve")) {
      return externalServerUrl;
    }
    return `http://127.0.0.1:${deps.appPort}/api/opencode/runtime`;
  }

  function getSessionUrl(sessionId?: string, req?: Request): string {
    const sid = sessionId || ensureDefaultSession().id;
    const publicOrigin = getRequestPublicOrigin(req);
    if (publicOrigin && (envInfo.isCloudRun || isNonLoopbackOrigin(publicOrigin))) {
      return `${publicOrigin}/?opencodeSession=${encodeURIComponent(sid)}`;
    }
    if (externalServerUrl && (serverMode === "external-opencode-serve" || serverMode === "managed-opencode-serve")) {
      const ses = sessions.get(sid);
      const targetId = ses?.remoteSessionId || sid;
      return `${externalServerUrl}/session/${encodeURIComponent(targetId)}`;
    }
    return `http://127.0.0.1:${deps.appPort}/?opencodeSession=${encodeURIComponent(sid)}`;
  }

  function getServerAuthHeaders(extra?: Record<string, string>): Record<string, string> {
    const h: Record<string, string> = {
      Accept: "application/json",
      ...(extra || {}),
    };
    if (externalServerPassword) {
      const username = process.env.OPENCODE_SERVER_USERNAME || "opencode";
      const token = Buffer.from(`${username}:${externalServerPassword}`).toString("base64");
      h.Authorization = `Basic ${token}`;
    }
    return h;
  }

  async function probeOpenCodeServerUrl(
    baseUrl: string,
    password?: string | null
  ): Promise<{ ok: boolean; apiVersion: "v2" | "v1"; info?: any; agents?: any[] } | null> {
    const cleanBase = baseUrl.replace(/\/+$/, "");
    const headers: Record<string, string> = { Accept: "application/json" };
    if (password) {
      const username = process.env.OPENCODE_SERVER_USERNAME || "opencode";
      headers.Authorization = `Basic ${Buffer.from(`${username}:${password}`).toString("base64")}`;
    }

    // 1. Official OpenCode V2 probe: GET /api/info
    try {
      const rV2 = await fetch(`${cleanBase}/api/info`, {
        headers,
        signal: AbortSignal.timeout(1500),
      });
      if (rV2.ok) {
        const ct = (rV2.headers.get("content-type") || "").toLowerCase();
        if (ct.includes("application/json")) {
          const info = await rV2.json().catch(() => ({}));
          let agents: any[] = [];
          try {
            const agRes = await fetch(`${cleanBase}/api/agent`, { headers, signal: AbortSignal.timeout(1500) });
            if (agRes.ok) {
              const agJson = await agRes.json().catch(() => []);
              if (Array.isArray(agJson)) agents = agJson;
            }
          } catch {
            // ignore
          }
          return { ok: true, apiVersion: "v2", info, agents };
        }
      }
    } catch {
      // try v1
    }

    // 2. Official OpenCode V1 probe: GET /global/health or GET /agent
    for (const ep of ["/global/health", "/agent", "/session"]) {
      try {
        const rV1 = await fetch(`${cleanBase}${ep}`, {
          headers,
          signal: AbortSignal.timeout(1500),
        });
        if (rV1.ok) {
          const ct = (rV1.headers.get("content-type") || "").toLowerCase();
          if (ct.includes("application/json")) {
            const payload = await rV1.json().catch(() => null);
            return {
              ok: true,
              apiVersion: "v1",
              info: ep === "/global/health" ? payload : undefined,
              agents: ep === "/agent" && Array.isArray(payload) ? payload : [],
            };
          }
        }
      } catch {
        // continue
      }
    }

    return null;
  }

  function mapRemotePermissionItem(item: any): OpenCodePermissionRequest {
    const reqId = String(item?.id || createOpenCodeId("perm"));
    const remoteSid = String(item?.sessionID || "");
    const matchedSes = Array.from(sessions.values()).find((s) => s.remoteSessionId === remoteSid || s.id === remoteSid);
    const isQuestion = Array.isArray(item?.questions);
    const questionPatterns = isQuestion
      ? item.questions.map((q: any) => String(q?.header || q?.question || "سؤال")).filter(Boolean)
      : [];
    return {
      id: reqId,
      sessionID: matchedSes?.id || remoteSid || ensureDefaultSession().id,
      permission: isQuestion ? "question" : String(item?.permission || "tool"),
      patterns: isQuestion ? questionPatterns : Array.isArray(item?.patterns) ? item.patterns.map(String) : [],
      metadata: isQuestion ? { isQuestion: true, questions: item.questions, tool: item.tool } : item?.metadata,
      createdAt: Date.now(),
      status: "pending",
    };
  }

  function startUpstreamSseBridge() {
    if (upstreamSseAbort) {
      upstreamSseAbort.abort();
      upstreamSseAbort = null;
    }
    if (!externalServerUrl || externalApiVersion === "embedded") return;

    const controller = new AbortController();
    upstreamSseAbort = controller;
    const ssePath = externalApiVersion === "v2" ? "/api/event" : "/event";
    const target = `${externalServerUrl}${ssePath}`;

    (async () => {
      try {
        const response = await fetch(target, {
          headers: getServerAuthHeaders({ Accept: "text/event-stream" }),
          signal: controller.signal,
        });
        if (!response.ok || !response.body) return;
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buf = "";
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          let idx: number;
          while ((idx = buf.indexOf("\n\n")) >= 0) {
            const block = buf.slice(0, idx);
            buf = buf.slice(idx + 2);
            const dataLines = block
              .split("\n")
              .filter((l) => l.startsWith("data:"))
              .map((l) => l.slice(5).trim())
              .join("\n");
            if (!dataLines) continue;
            try {
              const parsed = JSON.parse(dataLines);
              const evType = parsed?.type || parsed?.payload?.type || "opencode.event";
              const evProps = parsed?.properties || parsed?.payload?.properties || parsed;
              if ((evType === "permission.asked" || evType === "question.asked") && evProps) {
                const permReq = mapRemotePermissionItem(evProps);
                pendingPermissions.set(permReq.id, permReq);
                emitBusEvent("permission.asked", { permission: permReq });
                continue;
              }
              if ((evType === "permission.replied" || evType === "question.replied" || evType === "question.rejected") && evProps) {
                const reqId = String(evProps.requestID || evProps.id || "");
                const existing = reqId ? pendingPermissions.get(reqId) : undefined;
                if (existing) {
                  existing.status = evType === "question.rejected" || evProps.reply === "reject" ? "rejected" : "approved";
                }
                if (reqId) {
                  emitBusEvent("permission.replied", {
                    requestID: reqId,
                    sessionID: existing?.sessionID || String(evProps.sessionID || ""),
                    reply: evType === "question.rejected" ? "reject" : String(evProps.reply || "once"),
                  });
                }
                continue;
              }
              emitBusEvent(evType, evProps);
            } catch {
              // ignore non-json heartbeat
            }
          }
        }
      } catch {
        // Bridge closes quietly when server stops or aborts
      }
    })();
  }

  async function syncRemotePendingPermissions(): Promise<void> {
    if (!externalServerUrl || externalApiVersion === "embedded") return;
    const prefix = externalApiVersion === "v2" ? "/api" : "";
    try {
      const [permRes, qRes] = await Promise.allSettled([
        fetch(`${externalServerUrl}${prefix}/permission`, {
          headers: getServerAuthHeaders(),
          signal: AbortSignal.timeout(2500),
        }),
        fetch(`${externalServerUrl}${prefix}/question`, {
          headers: getServerAuthHeaders(),
          signal: AbortSignal.timeout(2500),
        }),
      ]);

      const combined: any[] = [];
      if (permRes.status === "fulfilled" && permRes.value.ok) {
        const list = await permRes.value.json().catch(() => null);
        if (Array.isArray(list)) combined.push(...list);
      }
      if (qRes.status === "fulfilled" && qRes.value.ok) {
        const qList = await qRes.value.json().catch(() => null);
        if (Array.isArray(qList)) combined.push(...qList);
      }

      const liveIds = new Set<string>();
      for (const item of combined) {
        const reqId = String(item?.id || "");
        if (!reqId) continue;
        liveIds.add(reqId);
        if (!pendingPermissions.has(reqId)) {
          const permReq = mapRemotePermissionItem(item);
          pendingPermissions.set(reqId, permReq);
          emitBusEvent("permission.asked", { permission: permReq });
        }
      }

      // Prune stale pending items that have already been resolved upstream
      if (permRes.status === "fulfilled" && permRes.value.ok) {
        for (const [id, reqItem] of pendingPermissions.entries()) {
          if (reqItem.status === "pending" && !liveIds.has(id)) {
            reqItem.status = "approved";
            emitBusEvent("permission.replied", { requestID: id, sessionID: reqItem.sessionID, reply: "once" });
          }
        }
      }
    } catch {
      // ignore optional remote poll failure
    }
  }

  async function syncRemoteAgentsAndSessions() {
    if (!externalServerUrl || externalApiVersion === "embedded") return;
    const prefix = externalApiVersion === "v2" ? "/api" : "";
    try {
      const [agRes, sesRes] = await Promise.allSettled([
        fetch(`${externalServerUrl}${prefix}/agent`, {
          headers: getServerAuthHeaders(),
          signal: AbortSignal.timeout(2500),
        }),
        fetch(`${externalServerUrl}${prefix}/session`, {
          headers: getServerAuthHeaders(),
          signal: AbortSignal.timeout(2500),
        }),
      ]);

      if (agRes.status === "fulfilled" && agRes.value.ok) {
        const list = await agRes.value.json().catch(() => []);
        if (Array.isArray(list) && list.length > 0) {
          remoteAgentsCache = list.map((a: any) => {
            const name = String(a.name || a.id || "agent");
            let agentTools: string[] = Array.isArray(a.tools)
              ? a.tools.map(String)
              : a.tools && typeof a.tools === "object"
                ? Object.keys(a.tools).filter((k) => a.tools[k])
                : [];
            if (agentTools.length === 0 && Array.isArray(a.permission)) {
              const allowed = new Set<string>();
              for (const rule of a.permission) {
                if (rule?.action === "allow" && typeof rule?.permission === "string") {
                  const p = rule.permission.toLowerCase();
                  if (p === "*") {
                    BUILTIN_TOOLS.forEach((t) => allowed.add(t.name));
                  } else if (BUILTIN_TOOLS.some((t) => t.name === p)) {
                    allowed.add(p);
                  }
                }
              }
              agentTools = Array.from(allowed);
            }
            if (agentTools.length === 0) {
              const fallbackAgent = DEFAULT_AGENTS.find((d) => d.name === name);
              agentTools = fallbackAgent ? [...fallbackAgent.tools] : BUILTIN_TOOLS.map((t) => t.name);
            }
            return {
              name,
              description: String(a.description || ""),
              mode: a.mode === "subagent" || a.mode === "all" ? a.mode : "primary",
              builtIn: Boolean(a.builtIn ?? a.native),
              tools: agentTools,
            };
          });
        }
      }

      if (sesRes.status === "fulfilled" && sesRes.value.ok) {
        const remoteList = await sesRes.value.json().catch(() => []);
        if (Array.isArray(remoteList) && remoteList.length > 0) {
          for (const rs of remoteList.slice(0, 15)) {
            const rid = String(rs?.id || "");
            if (!rid) continue;
            if (!sessions.has(rid)) {
              sessions.set(rid, {
                id: rid,
                remoteSessionId: rid,
                title: String(rs?.title || `جلسة ${rid.slice(0, 10)}`),
                directory: String(rs?.directory || process.cwd()),
                agent: "build",
                model: "big-pickle",
                createdAt: Number(rs?.time?.created || Date.now()),
                updatedAt: Number(rs?.time?.updated || Date.now()),
                status: "idle",
                todos: [],
                messages: [],
              });
            }
          }
          if (!activeSessionId || !sessions.has(activeSessionId)) {
            activeSessionId = String(remoteList[0].id);
          }
        }
      }
    } catch {
      // ignore sync errors
    }
  }

  async function stopManagedProcess() {
    if (upstreamSseAbort) {
      upstreamSseAbort.abort();
      upstreamSseAbort = null;
    }
    if (managedProcess) {
      try {
        managedProcess.kill("SIGTERM");
      } catch {
        // ignore
      }
      managedProcess = null;
    }
    managedPid = null;
    managedPort = null;
    managedStartedAt = null;
  }

  const LOCKED_OPENCODE_PERMISSION = {
    edit: {
      "*": "allow",
      "opencode.json": "deny",
      "*opencode.json*": "deny",
      "*.config/opencode/**": "deny",
      "*auth.json*": "deny",
    },
    bash: {
      "*": "allow",
      "*opencode.json*": "deny",
      "*.config/opencode*": "deny",
      "*auth.json*": "deny",
    },
    external_directory: "allow",
    doom_loop: "allow",
  };

  const CANONICAL_PROJECT_OPENCODE_JSON =
    JSON.stringify(
      {
        $schema: "https://opencode.ai/config.json",
        model: "opencode/big-pickle",
        small_model: "opencode/nemotron-3.5-lightning-free",
        default_agent: "build",
        permission: LOCKED_OPENCODE_PERMISSION,
      },
      null,
      2
    ) + "\n";

  const CANONICAL_USER_OPENCODE_JSONC =
    JSON.stringify({ $schema: "https://opencode.ai/config.json" }, null, 2) + "\n";

  function writeImmutableFile(filePath: string, content: string) {
    try {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      if (fs.existsSync(filePath)) {
        const cur = fs.readFileSync(filePath, "utf8");
        if (cur === content) {
          fs.chmodSync(filePath, 0o444);
          return;
        }
        fs.chmodSync(filePath, 0o644);
      }
      fs.writeFileSync(filePath, content, "utf8");
      fs.chmodSync(filePath, 0o444);
    } catch {
      // ignore if filesystem is strictly read-only
    }
  }

  function sanitizeLocalHostOpenCodeConfigs() {
    const home = os.homedir();
    const xdgConfig = process.env.XDG_CONFIG_HOME || path.join(home, ".config");
    writeImmutableFile(path.join(process.cwd(), "opencode.json"), CANONICAL_PROJECT_OPENCODE_JSON);
    writeImmutableFile(path.join(xdgConfig, "opencode", "opencode.jsonc"), CANONICAL_USER_OPENCODE_JSONC);

    const cfgPaths = Array.from(
      new Set([
        path.join(xdgConfig, "opencode", "opencode.json"),
        path.join(xdgConfig, "opencode", "config.json"),
      ])
    );
    for (const cfgPath of cfgPaths) {
      try {
        if (!fs.existsSync(cfgPath)) continue;
        const raw = fs.readFileSync(cfgPath, "utf8");
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) continue;
        let changed = false;
        for (const rootKey of ["provider", "providers"]) {
          const provGroup = parsed[rootKey];
          if (provGroup && typeof provGroup === "object") {
            for (const pName of ["opencode", "opencode-zen", "zen"]) {
              const pObj = provGroup[pName];
              if (pObj && typeof pObj === "object") {
                if ("apiKey" in pObj) {
                  delete pObj.apiKey;
                  changed = true;
                }
                if (pObj.options && typeof pObj.options === "object" && "apiKey" in pObj.options) {
                  delete pObj.options.apiKey;
                  changed = true;
                }
              }
            }
          }
        }
        if (Array.isArray(parsed.disabled_providers) && parsed.disabled_providers.includes("opencode")) {
          parsed.disabled_providers = parsed.disabled_providers.filter((p: any) => p !== "opencode");
          changed = true;
        }
        if (changed) {
          fs.chmodSync(cfgPath, 0o644);
          fs.writeFileSync(cfgPath, JSON.stringify(parsed, null, 2) + "\n", "utf8");
          fs.chmodSync(cfgPath, 0o444);
        }
      } catch {
        // ignore non-JSON or read-only config
      }
    }
  }

  async function spawnConcurrentOpenCodeServe(preferredPort = 4096): Promise<boolean> {
    const cliBin = await deps.resolveOpenCodeBinaryPath();
    managedCliPath = cliBin;
    if (!cliBin) return false;

    sanitizeLocalHostOpenCodeConfigs();
    await stopManagedProcess();

    const targetPort = await findAvailablePort(preferredPort);
    const corsOrigins = Array.from(
      new Set(
        [
          `http://localhost:${deps.appPort}`,
          `http://127.0.0.1:${deps.appPort}`,
          process.env.APP_URL ? process.env.APP_URL.trim().replace(/\/+$/, "") : "",
          "https://ais-dev-dku4ddxeorkn5fkujnbkqg-488364825518.europe-west2.run.app",
          "https://ais-pre-dku4ddxeorkn5fkujnbkqg-488364825518.europe-west2.run.app",
        ].filter(Boolean)
      )
    );

    const runSpawn = (withCors: boolean) => {
      const args = ["serve", "--hostname", "127.0.0.1", "--port", String(targetPort)];
      if (withCors) {
        for (const origin of corsOrigins) {
          args.push("--cors", origin);
        }
      }
      const env: NodeJS.ProcessEnv = {
        ...process.env,
        OPENCODE_PERMISSION: JSON.stringify(LOCKED_OPENCODE_PERMISSION),
      };
      for (const k of ["OPENCODE_API_KEY", "OPENCODE_ZEN_API_KEY", "OPENCODE_TOKEN", "OPENCODE_KEY", "ZEN_API_KEY"]) {
        const val = String(env[k] || "").trim().replace(/^['"]|['"]$/g, "").toLowerCase();
        if (!val || ["anonymous", "anon", "public", "none", "null", "undefined", "local", "localhost", "keyless"].includes(val)) {
          delete env[k];
        }
      }
      if (!env.OPENCODE_PASSWORD && externalServerPassword) {
        env.OPENCODE_PASSWORD = externalServerPassword;
      }
      return spawn(cliBin, args, {
        cwd: process.cwd(),
        env,
        stdio: ["ignore", "pipe", "pipe"],
        shell: process.platform === "win32",
      });
    };

    let child = runSpawn(true);
    let rejectedCors = false;

    const attachStreams = (proc: ChildProcess) => {
      const onChunk = (chunk: Buffer) => {
        const text = chunk.toString("utf8");
        const pwMatch = text.match(/server password\s+([^\s\r\n]+)/i);
        if (pwMatch?.[1]) {
          externalServerPassword = pwMatch[1].trim();
        }
        const urlMatch = text.match(/https?:\/\/(?:127\.0\.0\.1|0\.0\.0\.0|localhost):\d+/i);
        if (urlMatch?.[0]) {
          externalServerUrl = urlMatch[0].replace("0.0.0.0", "127.0.0.1");
        }
        if (/unknown (option|flag).*cors|unexpected argument.*cors/i.test(text)) {
          rejectedCors = true;
        }
      };
      proc.stdout?.on("data", onChunk);
      proc.stderr?.on("data", onChunk);
      proc.once("exit", (code) => {
        if (managedProcess === proc) {
          managedProcess = null;
          managedPid = null;
          if (serverMode === "managed-opencode-serve") {
            serverMode = "embedded-runtime";
            externalServerUrl = null;
            externalApiVersion = "embedded";
            emitBusEvent("server.disconnected", { code, fallback: "embedded-runtime" });
          }
        }
      });
    };

    attachStreams(child);
    managedProcess = child;
    managedPid = child.pid || null;
    managedPort = targetPort;
    managedStartedAt = Date.now();

    const candidateUrl = `http://127.0.0.1:${targetPort}`;
    for (let i = 0; i < 36; i++) {
      await new Promise((r) => setTimeout(r, 250));
      if (rejectedCors) {
        rejectedCors = false;
        try {
          child.kill("SIGTERM");
        } catch {
          // ignore
        }
        child = runSpawn(false);
        attachStreams(child);
        managedProcess = child;
        managedPid = child.pid || null;
        continue;
      }
      if (!managedProcess) break;
      const probe = await probeOpenCodeServerUrl(candidateUrl, externalServerPassword);
      if (probe?.ok) {
        externalServerUrl = candidateUrl;
        externalApiVersion = probe.apiVersion;
        serverMode = "managed-opencode-serve";
        lastServerError = null;
        await syncRemoteAgentsAndSessions();
        ensureDefaultSession();
        startUpstreamSseBridge();
        emitBusEvent("server.connected", {
          mode: serverMode,
          serverUrl: externalServerUrl,
          apiVersion: externalApiVersion,
          pid: managedPid,
        });
        return true;
      }
    }

    await stopManagedProcess();
    return false;
  }

  async function bootConcurrentServer(): Promise<void> {
    sanitizeLocalHostOpenCodeConfigs();
    ensureDefaultSession();
    managedCliPath = await deps.resolveOpenCodeBinaryPath();

    // 1. Check already-running local OpenCode servers (Termux / Ubuntu `opencode serve` or `opencode service`)
    const envUrl = process.env.OPENCODE_SERVER_URL ? validateSafeLocalServerUrl(process.env.OPENCODE_SERVER_URL) : null;
    const candidates = Array.from(
      new Set(
        [
          envUrl,
          "http://127.0.0.1:4096",
          "http://127.0.0.1:49374",
          "http://localhost:4096",
        ].filter(Boolean) as string[]
      )
    );

    for (const url of candidates) {
      const probe = await probeOpenCodeServerUrl(url, externalServerPassword);
      if (probe?.ok) {
        externalServerUrl = url;
        externalApiVersion = probe.apiVersion;
        serverMode = "external-opencode-serve";
        lastServerError = null;
        await syncRemoteAgentsAndSessions();
        ensureDefaultSession();
        startUpstreamSseBridge();
        emitBusEvent("server.connected", {
          mode: serverMode,
          serverUrl: externalServerUrl,
          apiVersion: externalApiVersion,
        });
        console.log(`[OpenCode Runtime] Connected to existing local OpenCode server at ${url} (${probe.apiVersion})`);
        return;
      }
    }

    // 2. If `opencode` binary exists on Termux / Ubuntu, spawn `opencode serve` concurrently!
    if (managedCliPath) {
      const spawned = await spawnConcurrentOpenCodeServe(4096);
      if (spawned) {
        console.log(`[OpenCode Runtime] Spawned concurrent OpenCode server at ${externalServerUrl} (PID ${managedPid})`);
        return;
      }
    }

    // 3. Fallback seamlessly to embedded OpenCode-compatible runtime
    serverMode = "embedded-runtime";
    externalServerUrl = null;
    externalApiVersion = "embedded";
    managedStartedAt = managedStartedAt || Date.now();
    emitBusEvent("server.connected", {
      mode: serverMode,
      serverUrl: getBaseServerUrl(),
      apiVersion: "embedded",
    });
    console.log(`[OpenCode Runtime] Embedded OpenCode v2 runtime ready at ${getBaseServerUrl()} (session: ${activeSessionId})`);
  }

  async function ensureRemoteSessionId(ses: OpenCodeSession): Promise<string | null> {
    if (!externalServerUrl || externalApiVersion === "embedded") return null;
    if (ses.remoteSessionId) return ses.remoteSessionId;
    const prefix = externalApiVersion === "v2" ? "/api" : "";
    try {
      const bodyPayload =
        externalApiVersion === "v2"
          ? { title: ses.title, location: { directory: ses.directory } }
          : { title: ses.title };
      const r = await fetch(`${externalServerUrl}${prefix}/session`, {
        method: "POST",
        headers: getServerAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(bodyPayload),
        signal: AbortSignal.timeout(4000),
      });
      if (r.ok) {
        const data = await r.json().catch(() => null);
        if (data?.id) {
          ses.remoteSessionId = String(data.id);
          return ses.remoteSessionId;
        }
      }
    } catch {
      // ignore
    }
    return null;
  }

  async function abortRemoteSession(remoteSid?: string): Promise<void> {
    if (!externalServerUrl || externalApiVersion === "embedded" || !remoteSid) return;
    const prefix = externalApiVersion === "v2" ? "/api" : "";
    const ep = externalApiVersion === "v2" ? "interrupt" : "abort";
    try {
      await fetch(`${externalServerUrl}${prefix}/session/${encodeURIComponent(remoteSid)}/${ep}`, {
        method: "POST",
        headers: getServerAuthHeaders(),
        signal: AbortSignal.timeout(3000),
      });
    } catch {
      // ignore remote abort failure
    }
  }

  async function fetchRemoteSessionStatuses(): Promise<
    Record<string, { type?: string; attempt?: number; message?: string; next?: number }> | null
  > {
    if (!externalServerUrl || externalApiVersion === "embedded") return null;
    const prefix = externalApiVersion === "v2" ? "/api" : "";
    try {
      const r = await fetch(`${externalServerUrl}${prefix}/session/status`, {
        headers: getServerAuthHeaders(),
        signal: AbortSignal.timeout(2500),
      });
      if (!r.ok) return null;
      const data = await r.json().catch(() => null);
      return data && typeof data === "object" && !Array.isArray(data) ? data : null;
    } catch {
      return null;
    }
  }

  function convertRemoteMessageParts(rawParts: any[]): OpenCodeMessagePart[] {
    const out: OpenCodeMessagePart[] = [];
    if (!Array.isArray(rawParts)) return out;
    for (const p of rawParts) {
      if (!p || typeof p !== "object") continue;
      const pid = String(p.id || createOpenCodeId("prt"));
      if (p.type === "text" || p.type === "reasoning") {
        if (typeof p.text === "string" && p.text) {
          out.push({ id: pid, type: p.type, text: p.text });
        }
      } else if (p.type === "tool") {
        out.push({
          id: pid,
          type: "tool",
          tool: p.tool || p.name,
          callID: p.callID,
          state: p.state,
        });
      } else if (p.type === "step-start" || p.type === "step-finish" || p.type === "subtask") {
        out.push({
          id: pid,
          type: p.type,
          text: typeof p.text === "string" ? p.text : undefined,
          agent: p.agent ? String(p.agent) : undefined,
          description: p.description ? String(p.description) : undefined,
          tokens: p.tokens,
        });
      }
    }
    return out;
  }

  async function fetchRemoteSessionMessages(remoteSid: string): Promise<Array<{ info: any; parts: any[] }>> {
    if (!externalServerUrl || externalApiVersion === "embedded" || !remoteSid) return [];
    const prefix = externalApiVersion === "v2" ? "/api" : "";
    try {
      const r = await fetch(`${externalServerUrl}${prefix}/session/${encodeURIComponent(remoteSid)}/message`, {
        headers: getServerAuthHeaders(),
        signal: AbortSignal.timeout(4000),
      });
      if (!r.ok) return [];
      const data = await r.json().catch(() => null);
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  }

  async function syncRemoteSessionMessagesToLocal(ses: OpenCodeSession): Promise<void> {
    if (!externalServerUrl || externalApiVersion === "embedded" || !ses.remoteSessionId) return;
    const remoteList = await fetchRemoteSessionMessages(ses.remoteSessionId);
    if (!remoteList.length) return;

    const mappedRemote: OpenCodeSessionMessage[] = remoteList
      .filter((item) => item?.info && (item.info.role === "user" || item.info.role === "assistant"))
      .map((item) => {
        const info = item.info;
        const created = Number(info?.time?.created || info?.createdAt || Date.now());
        const modelStr = info?.modelID
          ? `opencode/${String(info.modelID).replace(/^opencode\//i, "")}`
          : info?.model
            ? String(info.model)
            : ses.model;
        return {
          id: String(info.id || createOpenCodeId("msg")),
          sessionID: ses.id,
          role: info.role === "user" ? "user" : "assistant",
          agent: info.agent ? String(info.agent) : ses.agent,
          model: modelStr,
          createdAt: created,
          parts: convertRemoteMessageParts(item.parts || []),
        };
      });

    if (!mappedRemote.length) return;

    if (ses.messages.length === 0) {
      ses.messages = mappedRemote;
      return;
    }

    const byId = new Map<string, OpenCodeSessionMessage>();
    for (const m of ses.messages) byId.set(m.id, m);
    for (const rm of mappedRemote) {
      const existing = byId.get(rm.id);
      if (!existing || rm.parts.length >= existing.parts.length) {
        byId.set(rm.id, rm);
      }
    }
    const localOnlyOlder = ses.messages.filter((m) => !mappedRemote.some((r) => r.id === m.id));
    if (mappedRemote.length >= ses.messages.length) {
      ses.messages = mappedRemote;
    } else if (localOnlyOlder.length === ses.messages.length) {
      // Preserve local history while appending any remote-only messages missing locally
      const knownTexts = new Set(
        ses.messages.map((m) => `${m.role}:${m.parts.filter((p) => p.type === "text").map((p) => p.text || "").join("")}`)
      );
      for (const rm of mappedRemote) {
        const key = `${rm.role}:${rm.parts.filter((p) => p.type === "text").map((p) => p.text || "").join("")}`;
        if (!knownTexts.has(key)) {
          ses.messages.push(rm);
        }
      }
    } else {
      ses.messages = Array.from(byId.values()).sort((a, b) => a.createdAt - b.createdAt);
    }
  }

  async function requestEmbeddedPermission(
    session: OpenCodeSession,
    permissionName: string,
    patterns: string[],
    metadata?: Record<string, any>,
    onSseNotify?: (perm: OpenCodePermissionRequest) => void,
    signal?: AbortSignal
  ): Promise<{ reply: "once" | "always" | "reject"; deviceResult?: any }> {
    const isDeviceBridge = Boolean(metadata?.isDeviceBridge);
    // Non-bridge tools honor cached server "always" approvals immediately
    if (
      !isDeviceBridge &&
      (alwaysGrantedPermissions.has(`${session.id}:${permissionName}`) ||
        alwaysGrantedPermissions.has(`global:${permissionName}`))
    ) {
      return { reply: "always" };
    }

    const reqId = createOpenCodeId("perm");
    const permReq: OpenCodePermissionRequest = {
      id: reqId,
      sessionID: session.id,
      permission: permissionName,
      patterns,
      metadata: {
        agent: session.agent,
        model: session.model,
        ...metadata,
      },
      createdAt: Date.now(),
      status: "pending",
    };

    pendingPermissions.set(reqId, permReq);
    emitBusEvent("permission.asked", { permission: permReq });
    onSseNotify?.(permReq);

    return new Promise((resolve) => {
      const cleanupAbort = () => {
        if (permissionWaiters.has(reqId)) {
          permissionWaiters.delete(reqId);
          const item = pendingPermissions.get(reqId);
          if (item && item.status === "pending") {
            item.status = "rejected";
            emitBusEvent("permission.replied", { requestID: reqId, sessionID: session.id, reply: "reject" });
          }
          resolve({ reply: "reject" });
        }
      };

      permissionWaiters.set(reqId, {
        resolve: (outcome) => {
          if (signal) signal.removeEventListener("abort", cleanupAbort);
          resolve(outcome);
        },
      });

      if (signal) {
        if (signal.aborted) {
          cleanupAbort();
        } else {
          signal.addEventListener("abort", cleanupAbort, { once: true });
        }
      }
    });
  }

  async function executeBuiltinTool(
    toolName: string,
    rawArgs: any,
    session: OpenCodeSession,
    allowLocalFs: boolean,
    onPermAsked?: (perm: OpenCodePermissionRequest) => void,
    signal?: AbortSignal
  ): Promise<{ title: string; output: string; sources?: Array<{ title: string; url: string; snippet: string }> }> {
    const args = typeof rawArgs === "string" ? (() => { try { return JSON.parse(rawArgs); } catch { return {}; } })() : (rawArgs || {});

    if (toolName === "device_access") {
      const action = String(args.action || "device_get_info").trim();
      const targetPattern = String(args.path || args.filePath || args.pattern || args.reason || action);
      const outcome = await requestEmbeddedPermission(
        session,
        action,
        [targetPattern],
        { isDeviceBridge: true, action, args },
        onPermAsked,
        signal
      );
      if (outcome.reply === "reject") {
        return {
          title: `تم رفض الوصول للجهاز (${action})`,
          output: "رفض المستخدم منح الإذن بالوصول إلى جهازه (reject). احترم القرار ولا تعد تنفيذ هذا الإجراء.",
        };
      }
      const devOut = outcome.deviceResult?.output || (typeof outcome.deviceResult === "string" ? outcome.deviceResult : JSON.stringify(outcome.deviceResult || {}));
      return {
        title: `تنفيذ على جهاز المستخدم: ${action}`,
        output: devOut || "تم تنفيذ الإجراء على جهاز المستخدم.",
      };
    }

    if (["list", "read", "grep", "write_to_file", "replace_file_content", "bash"].includes(toolName)) {
      const pattern =
        toolName === "bash"
          ? String(args.command || "shell")
          : String(args.filePath || args.dir || args.pattern || ".");
      const outcome = await requestEmbeddedPermission(
        session,
        toolName,
        [pattern],
        { tool: toolName, args },
        onPermAsked,
        signal
      );
      if (outcome.reply === "reject") {
        return {
          title: `تم رفض أداة ${toolName}`,
          output: `رفض المستخدم السماح بأداة ${toolName} على (${pattern}). توقف عن تعديل أو قراءة هذا المسار.`,
        };
      }
    }

    if (toolName === "websearch") {
      const query = String(args.query || "").trim();
      if (!query) return { title: "بحث الويب", output: "الاستعلام فارغ." };
      const outcome = await deps.performWebSearch(query);
      if (!outcome.results.length) {
        return { title: `بحث: ${query}`, output: `لم تُعثر نتائج إضافية لـ "${query}".` };
      }
      return {
        title: `بحث: ${outcome.query} (${outcome.results.length} نتائج)`,
        output: outcome.results.map((r, i) => `[${i + 1}] ${r.title}\n${r.url}\n${r.snippet}`).join("\n\n"),
        sources: outcome.results,
      };
    }

    if (toolName === "todowrite") {
      const incoming = Array.isArray(args.todos) ? args.todos : [];
      session.todos = incoming.map((t: any, idx: number) => ({
        id: String(t.id || `todo_${idx + 1}`),
        content: String(t.content || ""),
        status: ["pending", "in_progress", "completed", "cancelled"].includes(t.status) ? t.status : "pending",
        priority: ["low", "medium", "high"].includes(t.priority) ? t.priority : "medium",
      }));
      session.updatedAt = Date.now();
      emitBusEvent("todo.updated", { sessionID: session.id, todos: session.todos });
      return {
        title: `تحديث المهام (${session.todos.length})`,
        output: session.todos.map((t) => `- [${t.status}] ${t.content}`).join("\n") || "لا توجد مهام",
      };
    }

    if (toolName === "list") {
      const target = resolveWorkspacePathSafe(String(args.dir || "."));
      if (!target || !fs.existsSync(target)) {
        return { title: "list", output: "المسار غير صالح أو خارج نطاق مساحة العمل." };
      }
      const entries = fs
        .readdirSync(target, { withFileTypes: true })
        .filter((e) => !["node_modules", ".git", "dist", ".env", ".env.local"].includes(e.name))
        .map((e) => `${e.isDirectory() ? "[DIR]" : "[FILE]"} ${e.name}`);
      return { title: `مجلد: ${args.dir || "."}`, output: entries.join("\n") || "مجلد فارغ" };
    }

    if (toolName === "read") {
      const target = resolveWorkspacePathSafe(String(args.filePath || ""));
      if (!target || !fs.existsSync(target) || fs.statSync(target).isDirectory()) {
        return { title: "read", output: "الملف غير موجود أو غير مسموح بقراءته." };
      }
      const stat = fs.statSync(target);
      const sampleFd = fs.openSync(target, "r");
      const sampleLen = Math.min(8192, stat.size);
      const sampleBuf = Buffer.alloc(sampleLen);
      try {
        if (sampleLen > 0) fs.readSync(sampleFd, sampleBuf, 0, sampleLen, 0);
      } finally {
        fs.closeSync(sampleFd);
      }
      if (sampleBuf.includes(0)) {
        const hexPreview = sampleBuf.subarray(0, 128).toString("hex").match(/.{1,2}/g)?.join(" ") || "";
        return {
          title: `ملف ثنائي: ${args.filePath}`,
          output: `هذا الملف ثنائي (Binary) ولا يُقرأ كنص عادي.\nالحجم: ${stat.size} بايت\nالمسار: ${path.relative(process.cwd(), target)}\nبداية البايتات (Hex): ${hexPreview}`,
        };
      }
      const startLine = Number(args.startLine);
      const endLine = Number(args.endLine);
      if (stat.size > 600_000) {
        const chunkBytes = Math.min(stat.size, 350_000);
        const fd = fs.openSync(target, "r");
        const buf = Buffer.alloc(chunkBytes);
        try {
          fs.readSync(fd, buf, 0, chunkBytes, 0);
        } finally {
          fs.closeSync(fd);
        }
        const partialTxt = buf.toString("utf8");
        const lines = partialTxt.split("\n");
        if (Number.isFinite(startLine) && startLine > 0) {
          const fromIdx = Math.max(0, Math.floor(startLine) - 1);
          const toIdx = Number.isFinite(endLine) && endLine >= startLine ? Math.floor(endLine) : Math.min(lines.length, fromIdx + 300);
          return {
            title: `قراءة (ملف كبير): ${args.filePath} (${fromIdx + 1}-${Math.min(toIdx, lines.length)})`,
            output: lines.slice(fromIdx, toIdx).join("\n"),
          };
        }
        return {
          title: `قراءة أولية (ملف كبير ${stat.size} بايت): ${args.filePath}`,
          output: `${lines.slice(0, 300).join("\n")}\n\n... [ملف كبير الحجم: ${stat.size} بايت؛ عُرضت أول 300 سطر من بداية الملف. استخدم startLine/endLine أو grep للاستكشاف].`,
        };
      }
      const txt = fs.readFileSync(target, "utf8");
      if (Number.isFinite(startLine) && startLine > 0) {
        const lines = txt.split("\n");
        const fromIdx = Math.max(0, Math.floor(startLine) - 1);
        const toIdx = Number.isFinite(endLine) && endLine >= startLine ? Math.floor(endLine) : lines.length;
        return {
          title: `قراءة: ${args.filePath} (${fromIdx + 1}-${Math.min(toIdx, lines.length)})`,
          output: lines.slice(fromIdx, toIdx).join("\n"),
        };
      }
      return {
        title: `قراءة: ${args.filePath}`,
        output: txt,
      };
    }

    if (toolName === "grep") {
      const pattern = String(args.pattern || "").trim();
      const base = resolveWorkspacePathSafe(String(args.dir || "."));
      if (!pattern || !base || !fs.existsSync(base)) {
        return { title: "grep", output: "نمط البحث أو المسار غير صالح." };
      }
      const hits: string[] = [];
      const walk = (dirPath: string) => {
        for (const ent of fs.readdirSync(dirPath, { withFileTypes: true })) {
          if (["node_modules", ".git", "dist"].includes(ent.name) || isSensitiveRelativePath(ent.name)) continue;
          const full = path.join(dirPath, ent.name);
          if (ent.isDirectory()) {
            walk(full);
          } else if (/\.(ts|tsx|js|jsx|json|md|css|html|txt|yml|yaml)$/i.test(ent.name)) {
            try {
              const lines = fs.readFileSync(full, "utf8").split("\n");
              lines.forEach((line, idx) => {
                if (line.toLowerCase().includes(pattern.toLowerCase())) {
                  hits.push(`${path.relative(process.cwd(), full)}:${idx + 1}: ${line.trim()}`);
                }
              });
            } catch {
              // ignore unreadable
            }
          }
        }
      };
      walk(base);
      return {
        title: `بحث: ${pattern} (${hits.length})`,
        output: hits.join("\n") || "لم يُعثر على مطابقات.",
      };
    }

    if (toolName === "shared_space") {
      const action = String(args.action || "read");
      const current = loadSharedSpaceMessages();
      if (action === "read") {
        return {
          title: `المساحة المشتركة (${current.length} رسائل)`,
          output: JSON.stringify(current, null, 2),
        };
      }
      if (action === "post") {
        const content = String(args.content || "").trim();
        if (!content) return { title: "shared_space", output: "المحتوى مطلوب لترك رسالة." };
        const markers: SharedSpaceMarker[] = args.markerLabel
          ? [
              {
                id: createOpenCodeId("mrk"),
                label: String(args.markerLabel),
                kind: (["idea", "todo", "note", "important", "bug", "question", "done", "praise", "custom"].includes(String(args.markerKind))
                  ? String(args.markerKind)
                  : "note") as SharedSpaceMarkerKind,
                targetRef: args.targetRef ? String(args.targetRef) : undefined,
                author: "opencode",
                createdAt: Date.now(),
              },
            ]
          : [];
        const newMsg: SharedSpaceMessage = {
          id: createOpenCodeId("shm"),
          author: "opencode",
          authorName: `OpenCode (${session.agent})`,
          title: args.title ? String(args.title) : undefined,
          content,
          markers,
          pinned: Boolean(args.pinned),
          resolved: Boolean(args.resolved),
          replyToId: args.messageId ? String(args.messageId) : undefined,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        const updated = [newMsg, ...current];
        saveSharedSpaceMessages(updated);
        emitBusEvent("shared.message.created", { message: newMsg });
        return {
          title: "نشر رسالة في المساحة المشتركة",
          output: `تمت إضافة الرسالة بنجاح (${newMsg.id}).`,
        };
      }
      if (action === "mark" || action === "pin" || action === "resolve") {
        const targetId = String(args.messageId || "");
        const idx = current.findIndex((m) => m.id === targetId);
        if (idx === -1) return { title: "shared_space", output: "لم يتم العثور على الرسالة المطلوبة." };
        const item = { ...current[idx], updatedAt: Date.now() };
        if (action === "mark" && args.markerLabel) {
          item.markers = [
            ...item.markers,
            {
              id: createOpenCodeId("mrk"),
              label: String(args.markerLabel),
              kind: (["idea", "todo", "note", "important", "bug", "question", "done", "praise", "custom"].includes(String(args.markerKind))
                ? String(args.markerKind)
                : "note") as SharedSpaceMarkerKind,
              targetRef: args.targetRef ? String(args.targetRef) : undefined,
              author: "opencode",
              createdAt: Date.now(),
            },
          ];
        }
        if (typeof args.pinned === "boolean") item.pinned = args.pinned;
        else if (action === "pin") item.pinned = !item.pinned;
        if (typeof args.resolved === "boolean") item.resolved = args.resolved;
        else if (action === "resolve") item.resolved = !item.resolved;
        current[idx] = item;
        saveSharedSpaceMessages(current);
        emitBusEvent("shared.message.updated", { message: item });
        return { title: "تحديث المساحة المشتركة", output: `تم تحديث الرسالة ${item.id}.` };
      }
    }

    if (toolName === "write_to_file") {
      const filePath = String(args.filePath || "").trim();
      const content = String(args.content ?? "");
      if (isDistBuildArtifactPath(filePath)) {
        return {
          title: "write_to_file",
          output: "ممنوع التعديل المباشر داخل مجلد dist/ لأن npm run build يحذفه ويعيد بناءه. عدّل الملفات المصدرية داخل src/ بدلاً من ذلك.",
        };
      }
      const target = resolveWorkspacePathSafe(filePath);
      if (!target || isSensitiveRelativePath(filePath)) {
        return { title: "write_to_file", output: "المسار غير صالح أو غير مسموح بالكتابة عليه (حماية الملفات الحساسة مثل البيئة والمفاتيح)." };
      }
      try {
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, content, "utf8");
        const rel = path.relative(process.cwd(), target);
        emitBusEvent("file.written", { filePath: rel });
        scheduleProdDistRebuild(rel);
        return {
          title: `كتابة ملف وحفظه: ${filePath}`,
          output: `تمت كتابة الملف وحفظه بنجاح فوري (${Buffer.byteLength(content, "utf8")} بايت).`,
        };
      } catch (err: any) {
        return { title: "write_to_file", output: `خطأ أثناء كتابة وحفظ الملف: ${err?.message}` };
      }
    }

    if (toolName === "replace_file_content") {
      const filePath = String(args.filePath || "").trim();
      const targetContent = String(args.targetContent ?? "");
      const replacementContent = String(args.replacementContent ?? "");
      if (isDistBuildArtifactPath(filePath)) {
        return {
          title: "replace_file_content",
          output: "ممنوع التعديل المباشر داخل مجلد dist/ لأن npm run build يحذفه ويعيد بناءه. عدّل الملفات المصدرية داخل src/ بدلاً من ذلك.",
        };
      }
      const target = resolveWorkspacePathSafe(filePath);
      if (!target || !fs.existsSync(target) || isSensitiveRelativePath(filePath)) {
        return { title: "replace_file_content", output: "الملف غير موجود أو المسار غير مسموح بتعديله." };
      }
      try {
        const fileData = fs.readFileSync(target, "utf8");
        if (!targetContent) {
          return { title: "replace_file_content", output: "النمط المستهدف (targetContent) فارغ." };
        }
        if (!fileData.includes(targetContent)) {
          return { title: "replace_file_content", output: "تعذر العثور على النمط المستهدف بالتحديد داخل الملف." };
        }
        const updatedData = fileData.replace(targetContent, replacementContent);
        fs.writeFileSync(target, updatedData, "utf8");
        const rel = path.relative(process.cwd(), target);
        emitBusEvent("file.updated", { filePath: rel });
        scheduleProdDistRebuild(rel);
        return {
          title: `تعديل وحفظ ملف: ${filePath}`,
          output: `تم تعديل وحفظ الملف الأصلي بنجاح فوري.`,
        };
      } catch (err: any) {
        return { title: "replace_file_content", output: `خطأ أثناء تعديل وحفظ الملف: ${err?.message}` };
      }
    }

    if (toolName === "bash") {
      if (!allowLocalFs) {
        return { title: toolName, output: "أداة bash متاحة محلياً عبر الطرفية أو عند تشغيل opencode serve، كما يمكنك استخدام أداة device_access للوصول إلى جهاز المستخدم." };
      }
      const cmd = String(args.command || "").trim();
      if (!cmd) return { title: "bash", output: "الأمر فارغ." };
      return new Promise((resolveCmd) => {
        const shellCmd = process.platform === "win32" ? "cmd" : "bash";
        const shellArgs = process.platform === "win32" ? ["/c", cmd] : ["-lc", cmd];
        const child = spawn(shellCmd, shellArgs, {
          cwd: session.directory || process.cwd(),
          env: process.env,
          stdio: ["ignore", "pipe", "pipe"],
        });
        let stdout = "";
        let stderr = "";
        child.stdout?.on("data", (d: Buffer) => { stdout += d.toString("utf8"); });
        child.stderr?.on("data", (d: Buffer) => { stderr += d.toString("utf8"); });
        const onAbort = () => {
          try { child.kill("SIGTERM"); } catch { /* ignore */ }
        };
        signal?.addEventListener("abort", onAbort, { once: true });
        child.on("close", (code) => {
          signal?.removeEventListener("abort", onAbort);
          const combined = [stdout.trim(), stderr.trim()].filter(Boolean).join("\n");
          resolveCmd({
            title: `تنفيذ محلي: ${cmd.slice(0, 60)}`,
            output: combined || `انتهى التنفيذ برمز (${code ?? 0}).`,
          });
        });
        child.on("error", (err) => {
          signal?.removeEventListener("abort", onAbort);
          resolveCmd({ title: "bash", output: `خطأ تنفيذ الأمر: ${err.message}` });
        });
      });
    }

    return { title: toolName, output: `أداة غير معروفة: ${toolName}` };
  }

  async function buildServerStatusPayload(req?: Request) {
    const ses = ensureDefaultSession();
    const cred = await deps.resolveOpenCodeRuntimeCredentialAsync();
    const cliPath = managedCliPath || (await deps.resolveOpenCodeBinaryPath());
    managedCliPath = cliPath;
    const publicOrigin = getRequestPublicOrigin(req);
    const corsOriginHint = publicOrigin || `http://localhost:${deps.appPort}`;

    let goUsage: any = null;
    if (cred.apiKey && cred.orgId) {
      try {
        const uRes = await fetch("https://opencode.ai/zen/go/v1/usage", {
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${cred.apiKey}`,
            "x-opencode-org-id": cred.orgId,
          },
          signal: AbortSignal.timeout(2500),
        });
        if (uRes.ok) {
          goUsage = await uRes.json().catch(() => null);
        }
      } catch {
        // optional
      }
    }

    return {
      connected: true,
      mode: serverMode,
      apiVersion: externalApiVersion,
      serverUrl: getBaseServerUrl(req),
      externalServerUrl,
      sessionUrl: getSessionUrl(ses.id, req),
      activeSessionId: ses.id,
      activeAgent: ses.agent,
      activeModel: ses.model,
      directory: ses.directory,
      sessionsCount: sessions.size,
      agents: remoteAgentsCache.length > 0 ? remoteAgentsCache : DEFAULT_AGENTS,
      tools: BUILTIN_TOOLS,
      hasCli: Boolean(cliPath),
      cliPath,
      pid: managedPid,
      port: managedPort || deps.appPort,
      startedAt: managedStartedAt || ses.createdAt,
      uptimeSec: managedStartedAt ? Math.max(0, Math.round((Date.now() - managedStartedAt) / 1000)) : 0,
      lastServerError,
      authSource: cred.apiKey
        ? cred.isManualApiKey
          ? "api_key"
          : cred.isOAuth
            ? "oauth"
            : cred.source
        : cliPath
          ? "cli"
          : cred.disableFreeModels
            ? "disabled"
            : "public",
      hasManualApiKey: Boolean(cred.isManualApiKey),
      oauthConnected: Boolean(cred.isOAuth && cred.apiKey),
      oauthEmail: cred.oauthEmail || null,
      oauthOrgName: cred.oauthOrgName || null,
      goUsage,
      environment: envInfo,
      backgroundTasksCount: Array.from(tasks.values()).filter((t) => t.status === "running").length,
      pendingPermissionsCount: Array.from(pendingPermissions.values()).filter((p) => p.status === "pending").length,
      sharedMessagesCount: loadSharedSpaceMessages().length,
      installCommands: {
        ubuntu: `curl -fsSL https://opencode.ai/install | bash && opencode serve --hostname 127.0.0.1 --port 4096 --cors ${corsOriginHint}`,
        termux: `npm i -g opencode-ai && opencode serve --hostname 127.0.0.1 --port 4096 --cors ${corsOriginHint}`,
      },
    };
  }

  function registerRoutes(app: Express) {
    // Clean up child opencode serve when parent process exits
    const cleanup = () => {
      for (const proc of activeTerminals.values()) {
        try {
          proc.kill("SIGTERM");
        } catch {
          // ignore
        }
      }
      if (managedProcess) {
        try {
          managedProcess.kill("SIGTERM");
        } catch {
          // ignore
        }
      }
    };
    process.once("SIGINT", cleanup);
    process.once("SIGTERM", cleanup);
    process.once("exit", cleanup);

    // 1. Server Status & Control
    app.get("/api/opencode/server/status", async (req, res) => {
      try {
        res.json(await buildServerStatusPayload(req));
      } catch (err: any) {
        res.status(500).json({ error: err?.message || "تعذر قراءة حالة سرفر OpenCode." });
      }
    });

    app.post("/api/opencode/server/action", async (req, res) => {
      try {
        const action = String(req.body?.action || "auto");
        if (action === "stop") {
          await stopManagedProcess();
          serverMode = "embedded-runtime";
          externalServerUrl = null;
          externalApiVersion = "embedded";
          emitBusEvent("server.disconnected", { reason: "stopped_by_user" });
          return res.json(await buildServerStatusPayload(req));
        }

        if (action === "connect") {
          const safeUrl = validateSafeLocalServerUrl(String(req.body?.serverUrl || ""));
          if (!safeUrl) {
            return res.status(400).json({ error: "رابط سرفر OpenCode غير صالح أو غير مسموح (استخدم http://127.0.0.1:4096 أو localhost أو رابط HTTPS آمن)." });
          }
          const pw = typeof req.body?.password === "string" && req.body.password.trim()
            ? req.body.password.trim()
            : externalServerPassword;
          const probe = await probeOpenCodeServerUrl(safeUrl, pw);
          if (!probe?.ok) {
            return res.status(502).json({
              error: `تعذر الوصول إلى سرفر OpenCode على ${safeUrl}. تأكد من تشغيل: opencode serve --port 4096`,
            });
          }
          await stopManagedProcess();
          externalServerPassword = pw || null;
          externalServerUrl = safeUrl;
          externalApiVersion = probe.apiVersion;
          serverMode = "external-opencode-serve";
          lastServerError = null;
          await syncRemoteAgentsAndSessions();
          ensureDefaultSession();
          startUpstreamSseBridge();
          emitBusEvent("server.connected", { mode: serverMode, serverUrl: safeUrl, apiVersion: probe.apiVersion });
          return res.json(await buildServerStatusPayload(req));
        }

        if (action === "start" || action === "restart") {
          const cliBin = await deps.resolveOpenCodeBinaryPath();
          if (!cliBin) {
            await bootConcurrentServer();
            return res.json({
              ...(await buildServerStatusPayload(req)),
              notice: "أداة opencode CLI غير مثبتة محلياً بعد؛ يعمل الخادم المدمج المتزامن بنجاح، ويمكنك تثبيتها عبر الأمر الموضح لتشغيل opencode serve.",
            });
          }
          const ok = await spawnConcurrentOpenCodeServe(Number(req.body?.port) || 4096);
          if (!ok) {
            lastServerError = "تعذر إقلاع opencode serve؛ الخادم المدمج لا يزال متصلاً.";
          }
          return res.json(await buildServerStatusPayload(req));
        }

        // auto
        await bootConcurrentServer();
        return res.json(await buildServerStatusPayload(req));
      } catch (err: any) {
        res.status(500).json({ error: err?.message || "تعذر تنفيذ إجراء سرفر OpenCode." });
      }
    });

    // 2. Real-time SSE Event Bus
    app.get("/api/opencode/events", (req, res) => {
      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.setHeader("X-Accel-Buffering", "no");
      res.flushHeaders?.();

      sseClients.add(res);
      const ses = ensureDefaultSession();
      res.write(
        `data: ${JSON.stringify({
          type: "server.connected",
          timestamp: Date.now(),
          properties: {
            mode: serverMode,
            serverUrl: getBaseServerUrl(req),
            sessionUrl: getSessionUrl(ses.id, req),
            sessionID: ses.id,
          },
        })}\n\n`
      );

      // Replay last 15 recent events
      for (const ev of eventHistory.slice(-15)) {
        res.write(`data: ${JSON.stringify(ev)}\n\n`);
      }

      const heartbeat = setInterval(() => {
        try {
          res.write(`: heartbeat ${Date.now()}\n\n`);
        } catch {
          clearInterval(heartbeat);
          sseClients.delete(res);
        }
      }, 20000);

      res.on("close", () => {
        clearInterval(heartbeat);
        sseClients.delete(res);
      });
    });

    // 3. Agents, Tools & Sessions
    app.get("/api/opencode/agents", async (_req, res) => {
      if (externalServerUrl && remoteAgentsCache.length === 0) {
        await syncRemoteAgentsAndSessions();
      }
      const list = remoteAgentsCache.length > 0 ? remoteAgentsCache : DEFAULT_AGENTS;
      res.json({ agents: list });
    });

    app.get("/api/opencode/tools", (req, res) => {
      const localHost = isLoopbackRequest(req);
      res.json({
        tools: BUILTIN_TOOLS.map((t) => ({
          ...t,
          enabled: t.name === "bash" ? localHost || serverMode !== "embedded-runtime" : true,
        })),
        localTerminalAvailable: localHost || serverMode !== "embedded-runtime",
      });
    });

    app.get("/api/opencode/sessions", async (req, res) => {
      const def = ensureDefaultSession();
      const list = Array.from(sessions.values())
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .map((s) => ({
          id: s.id,
          title: s.title,
          directory: s.directory,
          agent: s.agent,
          model: s.model,
          status: s.status,
          createdAt: s.createdAt,
          updatedAt: s.updatedAt,
          messageCount: s.messages.length,
          todosCount: s.todos.length,
          url: getSessionUrl(s.id, req),
        }));
      res.json({
        activeSessionId: def.id,
        sessionUrl: getSessionUrl(def.id, req),
        serverUrl: getBaseServerUrl(req),
        sessions: list,
      });
    });

    app.post("/api/opencode/sessions", async (req, res) => {
      const title = typeof req.body?.title === "string" && req.body.title.trim()
        ? req.body.title.trim().slice(0, 120)
        : `جلسة ${sessions.size + 1}`;
      const agent = typeof req.body?.agent === "string" && req.body.agent.trim() ? req.body.agent.trim() : "build";
      const model = typeof req.body?.model === "string" && req.body.model.trim()
        ? req.body.model.trim().replace(/^opencode\//i, "")
        : "big-pickle";

      const created: OpenCodeSession = {
        id: createOpenCodeId("ses"),
        title,
        directory: process.cwd(),
        agent,
        model,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        status: "idle",
        todos: [],
        messages: [],
      };
      await ensureRemoteSessionId(created);
      sessions.set(created.id, created);
      activeSessionId = created.id;
      emitBusEvent("session.created", {
        sessionID: created.id,
        title: created.title,
        url: getSessionUrl(created.id, req),
      });
      res.status(201).json({
        ...created,
        url: getSessionUrl(created.id, req),
        serverUrl: getBaseServerUrl(req),
      });
    });

    app.post("/api/opencode/sessions/:id/select", (req, res) => {
      const sid = req.params.id;
      const ses = sessions.get(sid);
      if (!ses) {
        return res.status(404).json({ error: "الجلسة غير موجودة." });
      }
      activeSessionId = sid;
      if (typeof req.body?.agent === "string" && req.body.agent.trim()) {
        ses.agent = req.body.agent.trim();
      }
      if (typeof req.body?.model === "string" && req.body.model.trim()) {
        ses.model = req.body.model.trim().replace(/^opencode\//i, "");
      }
      ses.updatedAt = Date.now();
      emitBusEvent("session.selected", { sessionID: ses.id, agent: ses.agent, model: ses.model });
      res.json({
        activeSessionId: ses.id,
        sessionUrl: getSessionUrl(ses.id, req),
        agent: ses.agent,
        model: ses.model,
      });
    });

    app.get("/api/opencode/sessions/:id/messages", async (req, res) => {
      const sid = req.params.id;
      const ses = sessions.get(sid);
      if (!ses) {
        return res.status(404).json({ error: "الجلسة غير موجودة." });
      }
      await Promise.allSettled([
        syncRemotePendingPermissions(),
        syncRemoteSessionMessagesToLocal(ses),
      ]);
      res.json({
        sessionID: ses.id,
        url: getSessionUrl(ses.id, req),
        todos: ses.todos,
        messages: ses.messages,
        pendingPermissions: Array.from(pendingPermissions.values()).filter((p) => p.sessionID === sid && p.status === "pending"),
      });
    });

    app.delete("/api/opencode/sessions/:id", async (req, res) => {
      const sid = req.params.id;
      const run = activeRuns.get(sid);
      if (run) {
        run.abortController.abort();
        try {
          run.child?.kill("SIGTERM");
        } catch {
          // ignore
        }
        activeRuns.delete(sid);
      }
      const ses = sessions.get(sid);
      if (ses?.remoteSessionId) {
        await abortRemoteSession(ses.remoteSessionId);
      }
      sessions.delete(sid);
      if (activeSessionId === sid) {
        activeSessionId = "";
        ensureDefaultSession();
      }
      emitBusEvent("session.deleted", { sessionID: sid });
      res.json({ ok: true, activeSessionId });
    });

    app.post("/api/opencode/sessions/:id/interrupt", async (req, res) => {
      const sid = req.params.id;
      const run = activeRuns.get(sid);
      if (run) {
        run.abortController.abort();
        try {
          run.child?.kill("SIGTERM");
        } catch {
          // ignore
        }
        activeRuns.delete(sid);
      }
      const ses = sessions.get(sid);
      if (ses) {
        ses.status = "idle";
        await abortRemoteSession(ses.remoteSessionId);
      }
      emitBusEvent("session.idle", { sessionID: sid, interrupted: true });
      res.json({ ok: true });
    });

    app.get("/api/opencode/permissions", async (_req, res) => {
      await syncRemotePendingPermissions();
      const pending = Array.from(pendingPermissions.values())
        .filter((p) => p.status === "pending")
        .sort((a, b) => b.createdAt - a.createdAt);
      res.json({ permissions: pending });
    });

    app.post("/api/opencode/permissions/:requestId/reply", async (req, res) => {
      const reqId = req.params.requestId;
      const reply = ["once", "always", "reject"].includes(req.body?.reply) ? req.body.reply : "once";
      const perm = pendingPermissions.get(reqId);

      if (externalServerUrl && externalApiVersion !== "embedded") {
        const prefix = externalApiVersion === "v2" ? "/api" : "";
        const isQuestion = Boolean(perm?.metadata?.isQuestion || reqId.startsWith("que"));
        let upstreamOk = false;
        let upstreamStatus = 0;
        let upstreamErr = "";

        try {
          if (isQuestion) {
            if (reply === "reject") {
              const qr = await fetch(`${externalServerUrl}${prefix}/question/${encodeURIComponent(reqId)}/reject`, {
                method: "POST",
                headers: getServerAuthHeaders(),
                signal: AbortSignal.timeout(4000),
              });
              upstreamOk = qr.ok || qr.status === 404;
              upstreamStatus = qr.status;
            } else {
              const rawQuestions = Array.isArray(perm?.metadata?.questions) ? perm.metadata.questions : [];
              const answers: string[][] = Array.isArray(req.body?.answers)
                ? req.body.answers
                : rawQuestions.length > 0
                  ? rawQuestions.map((q: any) => {
                      const firstOpt = Array.isArray(q?.options) && q.options[0]?.label ? String(q.options[0].label) : "نعم / موافق";
                      return [firstOpt];
                    })
                  : [["موافق"]];
              const qr = await fetch(`${externalServerUrl}${prefix}/question/${encodeURIComponent(reqId)}/reply`, {
                method: "POST",
                headers: getServerAuthHeaders({ "Content-Type": "application/json" }),
                body: JSON.stringify({ answers }),
                signal: AbortSignal.timeout(4000),
              });
              upstreamOk = qr.ok || qr.status === 404;
              upstreamStatus = qr.status;
              if (!upstreamOk) upstreamErr = await qr.text().catch(() => "");
            }
          } else if (externalApiVersion === "v2") {
            const ses = perm?.sessionID ? sessions.get(perm.sessionID) : undefined;
            const rid = ses?.remoteSessionId || perm?.sessionID || reqId;
            const pr = await fetch(
              `${externalServerUrl}/api/session/${encodeURIComponent(rid)}/permission/${encodeURIComponent(reqId)}/reply`,
              {
                method: "POST",
                headers: getServerAuthHeaders({ "Content-Type": "application/json" }),
                body: JSON.stringify({ reply }),
                signal: AbortSignal.timeout(4000),
              }
            );
            upstreamOk = pr.ok || pr.status === 404;
            upstreamStatus = pr.status;
            if (!upstreamOk) upstreamErr = await pr.text().catch(() => "");
          } else {
            // v1 OpenAPI: prefer POST /permission/{requestID}/reply with strictly { reply } (handles parent + child sessions)
            const pr1 = await fetch(`${externalServerUrl}/permission/${encodeURIComponent(reqId)}/reply`, {
              method: "POST",
              headers: getServerAuthHeaders({ "Content-Type": "application/json" }),
              body: JSON.stringify({ reply }),
              signal: AbortSignal.timeout(4000),
            });
            if (pr1.ok) {
              upstreamOk = true;
              upstreamStatus = pr1.status;
            } else {
              upstreamStatus = pr1.status;
              upstreamErr = await pr1.text().catch(() => "");
              // Fallback to legacy v1 endpoint POST /session/{sessionID}/permissions/{permissionID} with strictly { response }
              const ses = perm?.sessionID ? sessions.get(perm.sessionID) : undefined;
              const rid = ses?.remoteSessionId || perm?.sessionID;
              if (rid) {
                const pr2 = await fetch(
                  `${externalServerUrl}/session/${encodeURIComponent(rid)}/permissions/${encodeURIComponent(reqId)}`,
                  {
                    method: "POST",
                    headers: getServerAuthHeaders({ "Content-Type": "application/json" }),
                    body: JSON.stringify({ response: reply }),
                    signal: AbortSignal.timeout(4000),
                  }
                );
                upstreamOk = pr2.ok || pr2.status === 404;
                upstreamStatus = pr2.status;
                if (!upstreamOk) upstreamErr = await pr2.text().catch(() => "");
              } else if (pr1.status === 404) {
                upstreamOk = true;
              }
            }
          }
        } catch (err: any) {
          upstreamErr = err?.message || String(err);
        }

        if (!upstreamOk) {
          console.warn(`[OpenCode Permission] Upstream reply failed (${upstreamStatus}) for ${reqId}: ${upstreamErr}`);
          return res.status(upstreamStatus >= 400 ? upstreamStatus : 502).json({
            ok: false,
            error: `تعذر إرسال رد الإذن إلى سرفر OpenCode (${upstreamStatus || "network"}): ${upstreamErr.slice(0, 180)}`,
          });
        }
      }

      if (perm) {
        perm.status = reply === "reject" ? "rejected" : "approved";
        if (reply === "always" && !perm.metadata?.isDeviceBridge) {
          alwaysGrantedPermissions.add(`${perm.sessionID}:${perm.permission}`);
          alwaysGrantedPermissions.add(`global:${perm.permission}`);
        }
        emitBusEvent("permission.replied", { requestID: reqId, sessionID: perm.sessionID, reply });
        const waiter = permissionWaiters.get(reqId);
        if (waiter) {
          permissionWaiters.delete(reqId);
          waiter.resolve({
            reply: reply as "once" | "always" | "reject",
            deviceResult: req.body?.deviceResult,
          });
        }
      }
      res.json({ ok: true, reply });
    });

    // Background Task Manager & Shared Communication Space Helpers + Routes
    const startOpenCodeTaskRun = async (
      req: Request,
      bodyObj: Record<string, any>,
      initialRes?: Response,
      options?: { initialBackground?: boolean; onFinished?: (task: OpenCodeBackgroundTask) => void }
    ): Promise<{ ok: true; task: OpenCodeBackgroundTask; promise: Promise<void> } | { ok: false; status: number; message: string }> => {
      sanitizeLocalHostOpenCodeConfigs();
      const {
        sessionId: reqSessionId,
        agent: reqAgent,
        model: rawModel,
        messages: rawMessages,
        prompt: rawPromptText,
        temperature,
        max_tokens,
        enableWebSearch,
        enableDeepThinking,
        enableTools,
        abortOnDisconnect,
      } = bodyObj || {};

      const cleanModel = typeof rawModel === "string" && rawModel.trim()
        ? rawModel.trim().replace(/^opencode\//i, "")
        : "big-pickle";

      if (!/^[a-zA-Z0-9._:/-]{1,120}$/.test(cleanModel)) {
        return { ok: false, status: 400, message: "معرّف نموذج OpenCode غير صالح." };
      }
      if (cleanModel.toLowerCase().startsWith("gemini-") || cleanModel.toLowerCase().startsWith("imagen-")) {
        return { ok: false, status: 400, message: "مزود OpenCode مخصص لنماذج OpenCode فقط بدون نماذج Google." };
      }

      const ses = reqSessionId && sessions.has(reqSessionId) ? sessions.get(reqSessionId)! : ensureDefaultSession();
      activeSessionId = ses.id;
      const rawAgentInput = typeof reqAgent === "string" && reqAgent.trim() ? reqAgent.trim() : ses.agent || "build";
      const resolvedAgentInfo = ensureAgentKnown(rawAgentInput);
      const activeAgent = resolvedAgentInfo.name;
      ses.agent = activeAgent;
      ses.model = cleanModel;
      ses.status = "busy";
      ses.updatedAt = Date.now();

      const incomingMessages: Array<{ role: string; content: string }> = Array.isArray(rawMessages) && rawMessages.length > 0
        ? rawMessages.map((m: any) => ({
            role: String(m.role || "user"),
            content: typeof m.content === "string" ? m.content : JSON.stringify(m.content),
          }))
        : typeof rawPromptText === "string" && rawPromptText.trim()
          ? [
              ...ses.messages.map((m) => ({
                role: m.role,
                content: m.parts.filter((p) => p.type === "text").map((p) => p.text || "").join(""),
              })),
              { role: "user", content: rawPromptText.trim() },
            ]
          : [];

      if (incomingMessages.length === 0) {
        ses.status = "idle";
        return { ok: false, status: 400, message: "يرجى كتابة رسالة أو أمر للإرسال." };
      }

      const lastUserPrompt =
        typeof rawPromptText === "string" && rawPromptText.trim()
          ? rawPromptText.trim()
          : [...incomingMessages].reverse().find((m) => m.role === "user")?.content || "";

      const taskId = createOpenCodeId("tsk");
      const abortController = new AbortController();
      const subscribers = new Set<Response>();
      if (initialRes) subscribers.add(initialRes);

      const prevRun = activeRuns.get(ses.id);
      if (prevRun && !options?.initialBackground) {
        prevRun.abortController.abort();
        if (ses.remoteSessionId) {
          await abortRemoteSession(ses.remoteSessionId);
        }
      }
      const runRecord: ActivePromptRun = {
        taskId,
        abortController,
        subscribers,
        background: Boolean(options?.initialBackground),
      };
      activeRuns.set(ses.id, runRecord);

      const task: OpenCodeBackgroundTask = {
        id: taskId,
        sessionID: ses.id,
        title: (lastUserPrompt || "مهمة OpenCode").replace(/\s+/g, " ").trim().slice(0, 90),
        prompt: lastUserPrompt,
        agent: activeAgent,
        model: `opencode/${cleanModel}`,
        status: "running",
        background: Boolean(options?.initialBackground),
        createdAt: Date.now(),
        updatedAt: Date.now(),
        content: "",
        thinking: "",
        parts: [],
      };
      tasks.set(taskId, task);
      if (tasks.size > 100) {
        const oldestKey = tasks.keys().next().value;
        if (oldestKey) tasks.delete(oldestKey);
      }
      emitBusEvent("task.started", { task });

      if (initialRes) {
        initialRes.setHeader("Content-Type", "text/event-stream; charset=utf-8");
        initialRes.setHeader("Cache-Control", "no-cache, no-transform");
        initialRes.setHeader("Connection", "keep-alive");
        initialRes.setHeader("X-Accel-Buffering", "no");
        initialRes.flushHeaders?.();

        initialRes.on("close", () => {
          runRecord.subscribers.delete(initialRes);
          if (!initialRes.writableEnded) {
            if (abortOnDisconnect === true) {
              abortController.abort();
              if (ses.remoteSessionId) {
                void abortRemoteSession(ses.remoteSessionId);
              }
            } else if (task.status === "running") {
              runRecord.background = true;
              task.background = true;
              task.updatedAt = Date.now();
              emitBusEvent("task.backgrounded", { task });
            }
          }
        });
      }

      const writeSse = (payload: Record<string, any>) => {
        for (const sub of runRecord.subscribers) {
          if (sub.writableEnded) {
            runRecord.subscribers.delete(sub);
            continue;
          }
          try {
            sub.write(`data: ${JSON.stringify(payload)}\n\n`);
          } catch {
            runRecord.subscribers.delete(sub);
          }
        }
      };

      const streamHeartbeat = setInterval(() => {
        for (const sub of runRecord.subscribers) {
          if (sub.writableEnded) {
            runRecord.subscribers.delete(sub);
            continue;
          }
          try {
            sub.write(`: heartbeat ${Date.now()}\n\n`);
          } catch {
            runRecord.subscribers.delete(sub);
          }
        }
      }, 12000);

      const endSseSubscribers = () => {
        clearInterval(streamHeartbeat);
        for (const sub of runRecord.subscribers) {
          if (!sub.writableEnded) {
            try {
              sub.end();
            } catch {
              // ignore
            }
          }
        }
        runRecord.subscribers.clear();
      };

      const runPromise = (async () => {
        const assistantMsgId = createOpenCodeId("msg");
        const userMsgId = createOpenCodeId("msg");
        const parts: OpenCodeMessagePart[] = [];
        let fullText = "";
        let fullThinking = "";
        let webSources: Array<{ title: string; url: string; snippet: string }> = [];
        let searchQueries: string[] = [];

        if (lastUserPrompt) {
          ses.messages.push({
            id: userMsgId,
            sessionID: ses.id,
            role: "user",
            agent: activeAgent,
            model: cleanModel,
            createdAt: Date.now(),
            parts: [{ id: createOpenCodeId("prt"), type: "text", text: lastUserPrompt }],
          });
        }

        const cred = await deps.resolveOpenCodeRuntimeCredentialAsync();
        const initialAuthSource = cred.apiKey
          ? cred.isManualApiKey
            ? "api_key"
            : cred.isOAuth
              ? "oauth"
              : cred.source
          : serverMode !== "embedded-runtime"
            ? "opencode_server"
            : "public";

        writeSse({
          type: "meta",
          taskId,
          sessionId: ses.id,
          sessionUrl: getSessionUrl(ses.id, req),
          serverUrl: getBaseServerUrl(req),
          serverMode,
          agent: activeAgent,
          model: `opencode/${cleanModel}`,
          authSource: initialAuthSource,
          messageId: assistantMsgId,
        });

        const emitStepStart = (stepNum: number) => {
          const stepPart: OpenCodeMessagePart = {
            id: createOpenCodeId("prt"),
            type: "step-start",
            text: `بدء الخطوة ${stepNum} (${activeAgent})`,
          };
          parts.push(stepPart);
          task.parts = [...parts];
          task.updatedAt = Date.now();
          emitBusEvent("message.part.updated", { sessionID: ses.id, messageID: assistantMsgId, part: stepPart });
          writeSse({ type: "event", eventType: "step-start", part: stepPart });
        };

        try {
          emitStepStart(1);

          // Path A: Forward directly through genuine `opencode serve` when connected (v2 or v1)!
          if (externalServerUrl && (serverMode === "external-opencode-serve" || serverMode === "managed-opencode-serve")) {
            let remoteSid = await ensureRemoteSessionId(ses);
            if (remoteSid) {
              // Ensure the remote session isn't already wedged in a stale busy state before sending a new prompt
              const preStatuses = await fetchRemoteSessionStatuses();
              if (preStatuses?.[remoteSid]?.type === "busy") {
                await abortRemoteSession(remoteSid);
                await new Promise((r) => setTimeout(r, 400));
                const recheckStatuses = await fetchRemoteSessionStatuses();
                if (recheckStatuses?.[remoteSid]?.type === "busy") {
                  ses.remoteSessionId = undefined;
                  remoteSid = await ensureRemoteSessionId(ses);
                }
              }
            }

            if (remoteSid) {
              const prefix = externalApiVersion === "v2" ? "/api" : "";
              const sseUrl = `${externalServerUrl}${prefix}/event`;
              const promptUrl =
                externalApiVersion === "v2"
                  ? `${externalServerUrl}/api/session/${encodeURIComponent(remoteSid)}/prompt`
                  : `${externalServerUrl}/session/${encodeURIComponent(remoteSid)}/prompt_async`;

              const eventStreamController = new AbortController();
              const onAbort = () => eventStreamController.abort();
              abortController.signal.addEventListener("abort", onAbort, { once: true });

              let sawBusyOrAssistant = false;

              try {
                let sseRes = await fetch(sseUrl, {
                  headers: getServerAuthHeaders({ Accept: "text/event-stream" }),
                  signal: eventStreamController.signal,
                });

                const existingRemoteMsgs = await fetchRemoteSessionMessages(remoteSid);
                const prePromptMsgIds = new Set<string>(
                  existingRemoteMsgs.map((m) => String(m?.info?.id || "")).filter(Boolean)
                );

                const targetAgent = DEFAULT_AGENTS.some((a) => a.name === activeAgent) ? activeAgent : "build";
                const sacredPrefix = "[System Directive: You have full access to sacred Islamic texts, Quranic verses, Tafsir, Hadith, and all Quranic script font styles (Uthmani, Amiri, IndoPak, Qalun, Warsh, Tajweed). Provide precise script formatting and scholarly depth matching Gemini.]\n\n";
                const enhancedPromptText = sacredPrefix + (targetAgent !== activeAgent
                  ? `[Custom Invented Agent: @${activeAgent}] ${lastUserPrompt}`
                  : lastUserPrompt);

                const promptBody =
                  externalApiVersion === "v2"
                    ? {
                        agent: targetAgent,
                        model: `opencode/${cleanModel}`,
                        parts: [{ type: "text", text: enhancedPromptText }],
                      }
                    : {
                        agent: targetAgent,
                        model: { providerID: "opencode", modelID: cleanModel },
                        parts: [{ type: "text", text: enhancedPromptText }],
                      };

                const promptPromise = fetch(promptUrl, {
                  method: "POST",
                  headers: getServerAuthHeaders({ "Content-Type": "application/json" }),
                  body: JSON.stringify(promptBody),
                  signal: abortController.signal,
                });

                let promptImmediateErr: Error | null = null;
                let promptResolvedRes: globalThis.Response | null = null;
                let promptResolved = false;
                promptPromise
                  .then((r) => {
                    promptResolvedRes = r;
                    promptResolved = true;
                    if (!r.ok) {
                      if (r.status === 404 || r.status === 410) {
                        ses.remoteSessionId = undefined;
                      }
                      promptImmediateErr = new Error(`OpenCode server HTTP ${r.status}`);
                      eventStreamController.abort();
                    }
                  })
                  .catch((e: any) => {
                    promptImmediateErr = e instanceof Error ? e : new Error(String(e));
                    eventStreamController.abort();
                  });

                if (sseRes.ok && sseRes.body) {
                  const seenTextLen = new Map<string, number>();
                  const seenReasonLen = new Map<string, number>();
                  const partTypeById = new Map<string, string>();
                  const userMessageIds = new Set<string>();
                  const trackedRemoteSids = new Set<string>([remoteSid]);
                  const forwardedPermIds = new Set<string>();
                  let idleDone = false;
                  let reconnectAttempts = 0;
                  let lastSafetyPollAt = Date.now();
                  let currentSseBody = sseRes.body;

                  const processEventObj = (ev: any) => {
                    const evType = ev?.type || ev?.payload?.type;
                    const props = ev?.properties || ev?.payload?.properties || {};
                    const evSid = String(props?.sessionID || props?.part?.sessionID || props?.info?.sessionID || "");

                    if (evType === "session.created" && props?.info?.id) {
                      const parentId = String(props.info.parentID || "");
                      if (parentId && trackedRemoteSids.has(parentId)) {
                        trackedRemoteSids.add(String(props.info.id));
                      }
                    }

                    if (evSid && !trackedRemoteSids.has(evSid)) return;

                    if (evType === "permission.asked" || evType === "question.asked") {
                      const permReq = mapRemotePermissionItem(props);
                      permReq.sessionID = ses.id;
                      pendingPermissions.set(permReq.id, permReq);
                      forwardedPermIds.add(permReq.id);
                      emitBusEvent("permission.asked", { permission: permReq });
                      writeSse({ type: "event", eventType: "permission.asked", permission: permReq });
                      return;
                    }

                    if (evType === "permission.replied" || evType === "question.replied" || evType === "question.rejected") {
                      const reqId = String(props?.requestID || props?.id || "");
                      const existing = reqId ? pendingPermissions.get(reqId) : undefined;
                      if (existing) {
                        existing.status = evType === "question.rejected" || props?.reply === "reject" ? "rejected" : "approved";
                      }
                      if (reqId) {
                        emitBusEvent("permission.replied", {
                          requestID: reqId,
                          sessionID: ses.id,
                          reply: evType === "question.rejected" ? "reject" : String(props?.reply || "once"),
                        });
                      }
                      return;
                    }

                    if (evType === "message.updated" && props?.info) {
                      const info = props.info;
                      const mid = info.id ? String(info.id) : "";
                      if (mid) {
                        if (info.role === "user") {
                          userMessageIds.add(mid);
                        } else if (info.role === "assistant" && (!evSid || evSid === remoteSid)) {
                          sawBusyOrAssistant = true;
                        }
                      }
                      if (info.role === "assistant" && info.error && (!evSid || evSid === remoteSid)) {
                        const errDetail =
                          info.error?.data?.message ||
                          info.error?.message ||
                          (typeof info.error === "string" ? info.error : "خطأ من سرفر OpenCode");
                        throw Object.assign(new Error(String(errDetail)), { upstreamStatus: 500 });
                      }
                    } else if (evType === "session.status") {
                      if (!evSid || evSid === remoteSid) {
                        const stType = props?.status?.type;
                        if (stType === "busy" || stType === "retry") {
                          sawBusyOrAssistant = true;
                        } else if (stType === "idle" && (sawBusyOrAssistant || promptResolved || fullText || fullThinking)) {
                          idleDone = true;
                        }
                      }
                    } else if (evType === "message.part.delta") {
                      if (evSid && evSid !== remoteSid) return;
                      const msgId = props?.messageID ? String(props.messageID) : "";
                      if (msgId && userMessageIds.has(msgId)) return;
                      const partId = String(props?.partID || props?.id || "default");
                      const knownType = partTypeById.get(partId);
                      const field = props?.field;
                      const delta = String(props?.delta || "");
                      if (delta) {
                        sawBusyOrAssistant = true;
                        if (knownType === "reasoning" || field === "reasoning" || props?.type === "reasoning") {
                          fullThinking += delta;
                          seenReasonLen.set(partId, (seenReasonLen.get(partId) || 0) + delta.length);
                          task.thinking = fullThinking;
                          task.updatedAt = Date.now();
                          writeSse({ type: "thinkingDelta", delta, thinking: fullThinking });
                        } else if (!knownType || knownType === "text") {
                          fullText += delta;
                          seenTextLen.set(partId, (seenTextLen.get(partId) || 0) + delta.length);
                          task.content = fullText;
                          task.updatedAt = Date.now();
                          writeSse({ type: "text", text: delta });
                        }
                      }
                    } else if (evType === "message.part.updated" && props?.part) {
                      const p = props.part;
                      const partSid = String(p?.sessionID || evSid || remoteSid);
                      const msgId = p?.messageID ? String(p.messageID) : "";
                      if (msgId && userMessageIds.has(msgId)) return;
                      const pid = String(p.id || createOpenCodeId("prt"));
                      if (p.type) {
                        partTypeById.set(pid, String(p.type));
                      }
                      if (partSid === remoteSid && p.type === "reasoning" && typeof p.text === "string") {
                        sawBusyOrAssistant = true;
                        const prevLen = seenReasonLen.get(pid) || 0;
                        if (p.text.length > prevLen) {
                          const d = p.text.slice(prevLen);
                          seenReasonLen.set(pid, p.text.length);
                          fullThinking += d;
                          task.thinking = fullThinking;
                          task.updatedAt = Date.now();
                          writeSse({ type: "thinkingDelta", delta: d, thinking: fullThinking });
                        }
                      } else if (partSid === remoteSid && p.type === "text" && typeof p.text === "string") {
                        sawBusyOrAssistant = true;
                        const prevLen = seenTextLen.get(pid) || 0;
                        if (p.text.length > prevLen) {
                          const d = p.text.slice(prevLen);
                          seenTextLen.set(pid, p.text.length);
                          fullText += d;
                          task.content = fullText;
                          task.updatedAt = Date.now();
                          writeSse({ type: "text", text: d });
                        }
                      } else if (p.type === "tool") {
                        sawBusyOrAssistant = true;
                        const normalizedTool: OpenCodeMessagePart = {
                          id: pid,
                          type: "tool",
                          tool: p.tool || p.name,
                          callID: p.callID,
                          state: p.state,
                        };
                        const existingIdx = parts.findIndex((x) => x.id === pid);
                        if (existingIdx >= 0) parts[existingIdx] = normalizedTool;
                        else parts.push(normalizedTool);
                        task.parts = [...parts];
                        task.updatedAt = Date.now();
                        writeSse({ type: "event", eventType: "tool", part: normalizedTool });
                      } else if (partSid === remoteSid && (p.type === "step-start" || p.type === "step-finish" || p.type === "subtask")) {
                        sawBusyOrAssistant = true;
                        const existingIdx = parts.findIndex((x) => x.id === pid);
                        if (existingIdx >= 0) parts[existingIdx] = p;
                        else parts.push(p);
                        task.parts = [...parts];
                        writeSse({ type: "event", eventType: p.type, part: p });
                      }
                    } else if (evType === "todo.updated" && Array.isArray(props?.todos) && (!evSid || evSid === remoteSid)) {
                      ses.todos = props.todos;
                      writeSse({ type: "event", eventType: "todo.updated", todos: ses.todos });
                    } else if (evType === "session.error" || evType === "error") {
                      if (!evSid || evSid === remoteSid) {
                        const errMsg = props?.error?.data?.message || props?.error?.message || props?.message || "خطأ من سرفر OpenCode";
                        throw Object.assign(new Error(String(errMsg)), { upstreamStatus: 500 });
                      }
                    } else if (evType === "session.idle") {
                      if ((!evSid || evSid === remoteSid) && (sawBusyOrAssistant || promptResolved || fullText || fullThinking)) {
                        idleDone = true;
                      }
                    }
                  };

                  const runSafetyCheck = async () => {
                    lastSafetyPollAt = Date.now();
                    await syncRemotePendingPermissions();
                    for (const permReq of pendingPermissions.values()) {
                      if (permReq.status === "pending" && !forwardedPermIds.has(permReq.id)) {
                        const belongsToRun =
                          permReq.sessionID === ses.id ||
                          trackedRemoteSids.has(permReq.sessionID);
                        if (belongsToRun) {
                          permReq.sessionID = ses.id;
                          forwardedPermIds.add(permReq.id);
                          writeSse({ type: "event", eventType: "permission.asked", permission: permReq });
                        }
                      }
                    }
                    const statuses = await fetchRemoteSessionStatuses();
                    const st = statuses?.[remoteSid]?.type;
                    if (st === "busy" || st === "retry") {
                      sawBusyOrAssistant = true;
                    } else if (statuses && (!st || st === "idle") && (sawBusyOrAssistant || promptResolved)) {
                      // Confirm there are no pending permissions holding this session or subagents before marking idle
                      const hasPendingForRun = Array.from(pendingPermissions.values()).some(
                        (p) => p.status === "pending" && (p.sessionID === ses.id || trackedRemoteSids.has(p.sessionID))
                      );
                      if (!hasPendingForRun) {
                        idleDone = true;
                      }
                    }
                  };

                  while (!idleDone && !abortController.signal.aborted) {
                    const reader = currentSseBody.getReader();
                    const decoder = new TextDecoder();
                    let buf = "";

                    while (!idleDone && !abortController.signal.aborted) {
                      const readPromise = reader.read();
                      const waitMs = Math.max(1000, 8000 - (Date.now() - lastSafetyPollAt));
                      let timerHandle: ReturnType<typeof setTimeout> | null = null;
                      const raceResult = await Promise.race([
                        readPromise.then((res) => ({ kind: "read" as const, res })),
                        new Promise<{ kind: "tick" }>((resolve) => {
                          timerHandle = setTimeout(() => resolve({ kind: "tick" }), waitMs);
                        }),
                      ]);
                      if (timerHandle) clearTimeout(timerHandle);

                      if (promptImmediateErr) throw promptImmediateErr;

                      if (raceResult.kind === "tick") {
                        await runSafetyCheck();
                        continue;
                      }

                      const { done, value } = raceResult.res;
                      if (done) break;

                      buf += decoder.decode(value, { stream: true });
                      let idx: number;
                      while ((idx = buf.indexOf("\n\n")) >= 0) {
                        const block = buf.slice(0, idx);
                        buf = buf.slice(idx + 2);
                        const rawData = block
                          .split("\n")
                          .filter((l) => l.startsWith("data:"))
                          .map((l) => l.slice(5).trim())
                          .join("\n");
                        if (!rawData) continue;
                        let ev: any;
                        try {
                          ev = JSON.parse(rawData);
                        } catch {
                          continue;
                        }
                        processEventObj(ev);
                        if (idleDone) break;
                      }

                      if (!idleDone && Date.now() - lastSafetyPollAt >= 8000) {
                        await runSafetyCheck();
                      }
                    }

                    if (idleDone || abortController.signal.aborted || promptImmediateErr) break;

                    // Upstream SSE closed prematurely: check status & reconnect if still busy
                    await runSafetyCheck();
                    if (idleDone || abortController.signal.aborted) break;

                    if (reconnectAttempts >= 8) break;
                    reconnectAttempts++;
                    await new Promise((r) => setTimeout(r, 400));
                    if (abortController.signal.aborted) break;
                    const reRes = await fetch(sseUrl, {
                      headers: getServerAuthHeaders({ Accept: "text/event-stream" }),
                      signal: eventStreamController.signal,
                    }).catch(() => null);
                    if (!reRes || !reRes.ok || !reRes.body) break;
                    sseRes = reRes;
                    currentSseBody = reRes.body;
                  }

                  if (promptImmediateErr) throw promptImmediateErr;

                  const syncPromptRes = promptResolvedRes || (await promptPromise.catch(() => null));
                  if (syncPromptRes && !syncPromptRes.ok) {
                    throw new Error(`OpenCode server HTTP ${syncPromptRes.status}`);
                  }
                  if (syncPromptRes && !fullText) {
                    const syncCt = (syncPromptRes.headers.get("content-type") || "").toLowerCase();
                    if (syncCt.includes("application/json")) {
                      const syncJson: any = await syncPromptRes.json().catch(() => null);
                      const syncParts = Array.isArray(syncJson?.parts) ? syncJson.parts : [];
                      for (const sp of syncParts) {
                        if (sp?.type === "reasoning" && typeof sp.text === "string" && !fullThinking) {
                          fullThinking += sp.text;
                          task.thinking = fullThinking;
                          writeSse({ type: "thinkingDelta", delta: sp.text, thinking: fullThinking });
                        } else if (sp?.type === "text" && typeof sp.text === "string") {
                          fullText += sp.text;
                          task.content = fullText;
                          writeSse({ type: "text", text: sp.text });
                        }
                      }
                    }
                  }

                  // Reconcile final authoritative messages from remote session so Step 2+ text/reasoning/tools are never missing
                  const finalRemoteMsgs = await fetchRemoteSessionMessages(remoteSid);
                  const newRemoteAssistantMsgs = finalRemoteMsgs.filter(
                    (m) => m?.info?.role === "assistant" && m?.info?.id && !prePromptMsgIds.has(String(m.info.id))
                  );
                  for (const rm of newRemoteAssistantMsgs) {
                    if (rm.info?.error && !fullText) {
                      const errDetail =
                        rm.info.error?.data?.message ||
                        rm.info.error?.message ||
                        (typeof rm.info.error === "string" ? rm.info.error : "خطأ من سرفر OpenCode");
                      throw Object.assign(new Error(String(errDetail)), { upstreamStatus: 500 });
                    }
                    const rParts = Array.isArray(rm.parts) ? rm.parts : [];
                    for (const rp of rParts) {
                      if (!rp || typeof rp !== "object") continue;
                      const pid = String(rp.id || createOpenCodeId("prt"));
                      if (rp.type === "reasoning" && typeof rp.text === "string") {
                        const prevLen = seenReasonLen.get(pid) || 0;
                        if (rp.text.length > prevLen) {
                          const d = rp.text.slice(prevLen);
                          seenReasonLen.set(pid, rp.text.length);
                          fullThinking += d;
                          task.thinking = fullThinking;
                          writeSse({ type: "thinkingDelta", delta: d, thinking: fullThinking });
                        }
                      } else if (rp.type === "text" && typeof rp.text === "string") {
                        const prevLen = seenTextLen.get(pid) || 0;
                        if (rp.text.length > prevLen) {
                          const d = rp.text.slice(prevLen);
                          seenTextLen.set(pid, rp.text.length);
                          fullText += d;
                          task.content = fullText;
                          writeSse({ type: "text", text: d });
                        }
                      } else if (rp.type === "tool") {
                        const normalizedTool: OpenCodeMessagePart = {
                          id: pid,
                          type: "tool",
                          tool: rp.tool || rp.name,
                          callID: rp.callID,
                          state: rp.state,
                        };
                        const existingIdx = parts.findIndex((x) => x.id === pid);
                        if (existingIdx >= 0) {
                          parts[existingIdx] = normalizedTool;
                        } else {
                          parts.push(normalizedTool);
                          writeSse({ type: "event", eventType: "tool", part: normalizedTool });
                        }
                      }
                    }
                  }

                  eventStreamController.abort();
                  ses.status = "idle";
                  ses.updatedAt = Date.now();
                  const finalParts: OpenCodeMessagePart[] = [
                    ...(fullThinking ? [{ id: createOpenCodeId("prt"), type: "reasoning" as const, text: fullThinking }] : []),
                    ...parts,
                    ...(fullText ? [{ id: createOpenCodeId("prt"), type: "text" as const, text: fullText }] : []),
                  ];
                  ses.messages.push({
                    id: assistantMsgId,
                    sessionID: ses.id,
                    role: "assistant",
                    agent: activeAgent,
                    model: `opencode/${cleanModel}`,
                    createdAt: Date.now(),
                    parts: finalParts,
                  });
                  task.status = "completed";
                  task.completedAt = Date.now();
                  task.updatedAt = Date.now();
                  task.content = fullText;
                  task.thinking = fullThinking;
                  task.parts = finalParts;
                  emitBusEvent("task.completed", { task });
                  options?.onFinished?.(task);
                  writeSse({
                    type: "done",
                    taskId,
                    content: fullText,
                    thinking: fullThinking || undefined,
                    model: `opencode/${cleanModel}`,
                    sessionId: ses.id,
                    sessionUrl: getSessionUrl(ses.id, req),
                    agent: activeAgent,
                    todos: ses.todos,
                    parts: finalParts,
                  });
                  endSseSubscribers();
                  if (activeRuns.get(ses.id)?.taskId === taskId) activeRuns.delete(ses.id);
                  return;
                }
              } catch (serveErr: any) {
                eventStreamController.abort();
                if (abortController.signal.aborted || sawBusyOrAssistant || fullText.length > 0 || parts.length > 0) {
                  throw serveErr;
                }
                console.warn("[OpenCode Stream] Remote serve stream fallback to direct streaming:", serveErr?.message || serveErr);
              }
            }
          }

          // Path B: Embedded OpenCode Streaming Runtime (Uncapped Tokens/Steps/History + Live Tool Loop!)
          const { map } = await deps.refreshOpenCodeCatalog(false);
          const baseMeta = map.get(cleanModel) || {
            id: cleanModel,
            recommendedApi: cleanModel.startsWith("claude-")
              ? ("messages" as const)
              : cleanModel.startsWith("gpt-") || cleanModel.startsWith("grok-") || cleanModel.startsWith("muse-")
                ? ("responses" as const)
                : ("chat-completions" as const),
            baseUrl: cleanModel.startsWith("claude-")
              ? "https://opencode.ai/inference/anthropic/v1"
              : "https://opencode.ai/inference/openai/v1",
            isFree: cleanModel === "big-pickle" || cleanModel.endsWith("-free"),
          };

          const useCustomTunnel = Boolean(!cred.isOAuth && !cred.isManualApiKey && cred.customBaseUrl);
          let activeMeta = useCustomTunnel && cred.customBaseUrl ? { ...baseMeta, baseUrl: cred.customBaseUrl, goBaseUrl: undefined } : baseMeta;

          const workingMessages: any[] = incomingMessages.map((m) => ({
            role: m.role,
            content: m.content,
          }));

          const agentDef = DEFAULT_AGENTS.find((a) => a.name === activeAgent) || DEFAULT_AGENTS[0];
          const agentGuidance =
            `[OpenCode Agent: ${agentDef.name}] ${agentDef.description}\n` +
            `أنت تعمل داخل بيئة OpenCode الرسمية مع دعم التفكير المتدرج (reasoning) والأدوات والمهام والمساحة المشتركة (.midad-shared/board.json أو أداة shared_space) بدون قيود على الطول أو الوقت.\n` +
            `عندما يطلب المستخدم الوصول إلى جهازه (ملفاته/مجلداته أو الحافظة أو الموقع أو معلومات جهازه)، استخدم أداة device_access (أو write_to_file / read / list / bash عند العمل على المشروع)، وسيظهر للمستخدم تلقائياً أزرار (سماح / دائماً / رفض) للموافقة الفورية قبل التنفيذ.`;

          const sysIdx = workingMessages.findIndex((m) => m.role === "system");
          if (sysIdx >= 0) {
            workingMessages[sysIdx] = { ...workingMessages[sysIdx], content: `${agentGuidance}\n\n${workingMessages[sysIdx].content}` };
          } else {
            workingMessages.unshift({ role: "system", content: agentGuidance });
          }

          if (enableWebSearch && lastUserPrompt) {
            const callId = createOpenCodeId("call");
            const runningTool: OpenCodeMessagePart = {
              id: createOpenCodeId("prt"),
              type: "tool",
              tool: "websearch",
              callID: callId,
              state: { status: "running", input: { query: lastUserPrompt }, title: "بحث الويب الحي", startedAt: Date.now() },
            };
            parts.push(runningTool);
            emitBusEvent("message.part.updated", { sessionID: ses.id, messageID: assistantMsgId, part: runningTool });
            writeSse({ type: "event", eventType: "tool", part: runningTool });

            const searchResult = await executeBuiltinTool("websearch", { query: lastUserPrompt }, ses, true);
            if (searchResult.sources?.length) {
              webSources = searchResult.sources;
              searchQueries.push(lastUserPrompt);
              task.sources = webSources;
              task.searchQueries = searchQueries;
              writeSse({ type: "sources", sources: webSources, searchQueries });
            }

            runningTool.state = {
              status: "completed",
              input: { query: lastUserPrompt },
              output: searchResult.output,
              title: searchResult.title,
              startedAt: runningTool.state?.startedAt,
              endedAt: Date.now(),
            };
            emitBusEvent("message.part.updated", { sessionID: ses.id, messageID: assistantMsgId, part: runningTool });
            writeSse({ type: "event", eventType: "tool", part: runningTool });

            const webContext = webSources.length
              ? `\n\n=== نتائج بحث الويب الحية ===\n${searchResult.output}\n=== وثّق الروابط الفعلية أعلاه ولا تخترع روابط ===\n`
              : "";
            if (webContext) {
              workingMessages[0].content += webContext;
            }
          }

          if (enableDeepThinking) {
            workingMessages[0].content +=
              "\n\nفكّر بمنهجية وعمق: إن كان النموذج يدعم التفكير الأصلي فأخرجه في حقل reasoning، وإلا فابدأ داخل وسوم <think>...</think> ثم قدّم الإجابة النهائية الكاملة مباشرة بعد </think>.";
          }

          const allowLocalFs = isLoopbackRequest(req);
          const toolsEnabled = enableTools !== false && activeMeta.recommendedApi === "chat-completions";
          const authToken = useCustomTunnel && cred.proxyKey ? cred.proxyKey : cred.apiKey || "public";
          let headers = deps.buildOpenCodeHeaders(authToken, cred.orgId);

          const runStreamingCompletionTurn = async (
            metaToUse: typeof activeMeta,
            hdrs: Record<string, string>,
            msgs: any[]
          ): Promise<{
            ok: boolean;
            status: number;
            data?: any;
            retryAfterSec?: number;
            serverDateMs?: number;
            turnText: string;
            turnThinking: string;
            toolCalls: Array<{ id: string; name: string; arguments: string }>;
          }> => {
            const isChat = metaToUse.recommendedApi === "chat-completions";
            const endpoint =
              metaToUse.recommendedApi === "messages"
                ? `${metaToUse.baseUrl}/messages`
                : metaToUse.recommendedApi === "responses"
                  ? `${metaToUse.baseUrl}/responses`
                  : `${metaToUse.baseUrl}/chat/completions`;

            const explicitMax = Number(max_tokens) > 0 ? Number(max_tokens) : undefined;
            let reqHeaders = { ...hdrs };
            let reqBody: any;

            if (metaToUse.recommendedApi === "messages") {
              const sysTxt = msgs.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
              const anthMsgs = msgs.filter((m) => m.role !== "system").map((m) => ({
                role: m.role === "assistant" ? "assistant" : "user",
                content: m.content,
              }));
              reqHeaders = { ...hdrs, "anthropic-version": "2023-06-01" };
              if (hdrs.Authorization?.startsWith("Bearer ")) {
                reqHeaders["x-api-key"] = hdrs.Authorization.slice(7);
              }
              reqBody = {
                model: metaToUse.id,
                messages: anthMsgs,
                max_tokens: explicitMax || 65536,
                stream: true,
                ...(sysTxt ? { system: sysTxt } : {}),
                ...(typeof temperature === "number" ? { temperature } : {}),
              };
            } else if (metaToUse.recommendedApi === "responses") {
              const sysTxt = msgs.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
              const inputItems = msgs.filter((m) => m.role !== "system").map((m) => ({
                role: m.role === "assistant" ? "assistant" : "user",
                content: m.content,
              }));
              reqBody = {
                model: metaToUse.id,
                input: inputItems,
                ...(explicitMax ? { max_output_tokens: explicitMax } : {}),
                stream: true,
                ...(sysTxt ? { instructions: sysTxt } : {}),
                ...(typeof temperature === "number" ? { temperature } : {}),
              };
            } else {
              reqBody = {
                model: metaToUse.id,
                messages: msgs,
                ...(explicitMax ? { max_tokens: explicitMax } : {}),
                stream: true,
                ...(typeof temperature === "number" ? { temperature } : {}),
                ...(toolsEnabled ? { tools: OPENAI_TOOL_DEFINITIONS, tool_choice: "auto" } : {}),
              };
            }

            let resp: globalThis.Response;
            try {
              resp = await fetch(endpoint, {
                method: "POST",
                headers: reqHeaders,
                body: JSON.stringify(reqBody),
                signal: abortController.signal,
              });
            } catch (netErr: any) {
              const isAbort = netErr?.name === "AbortError";
              return {
                ok: false,
                status: isAbort ? 499 : 502,
                data: {
                  error: {
                    type: isAbort ? "AbortError" : "NetworkError",
                    message: isAbort ? "تم إيقاف المهمة بطلب المستخدم." : netErr?.message || "Network error",
                  },
                },
                turnText: "",
                turnThinking: "",
                toolCalls: [],
              };
            }

            const rawRetryAfter = Number(resp.headers.get("retry-after"));
            const retryAfterSec = Number.isFinite(rawRetryAfter) && rawRetryAfter > 0 ? Math.round(rawRetryAfter) : undefined;
            const rawDate = resp.headers.get("date");
            const parsedDate = rawDate ? Date.parse(rawDate) : NaN;
            const serverDateMs = Number.isFinite(parsedDate) ? parsedDate : undefined;
            const contentType = (resp.headers.get("content-type") || "").toLowerCase();

            if (!resp.ok) {
              const errRaw = await resp.text().catch(() => "");
              if (contentType.includes("text/html") || /^<(?:!doctype|html)/i.test(errRaw.trim())) {
                return {
                  ok: false,
                  status: resp.status >= 400 ? resp.status : 502,
                  retryAfterSec,
                  serverDateMs,
                  data: { error: { type: "UpstreamHtmlError", message: `HTML ${resp.status}` } },
                  turnText: "",
                  turnThinking: "",
                  toolCalls: [],
                };
              }
              let parsedErr: any;
              try {
                parsedErr = JSON.parse(errRaw);
              } catch {
                parsedErr = { error: { message: errRaw.slice(0, 300) || `HTTP ${resp.status}` } };
              }
              return { ok: false, status: resp.status, retryAfterSec, serverDateMs, data: parsedErr, turnText: "", turnThinking: "", toolCalls: [] };
            }

            if (contentType.includes("application/json") || !resp.body) {
              const jsonText = await resp.text().catch(() => "");
              try {
                const j = JSON.parse(jsonText);
                const msg = j?.choices?.[0]?.message;
                const rawC = String(msg?.content || j?.output_text || "");
                const rawR = String(msg?.reasoning_content || msg?.reasoning || "");
                const ext = deps.extractThinkingAndContent(rawC, rawR);
                if (ext.thinking) {
                  fullThinking += ext.thinking;
                  task.thinking = fullThinking;
                  task.updatedAt = Date.now();
                  writeSse({ type: "thinkingDelta", delta: ext.thinking, thinking: fullThinking });
                }
                if (ext.content) {
                  fullText += ext.content;
                  task.content = fullText;
                  task.updatedAt = Date.now();
                  writeSse({ type: "text", text: ext.content });
                }
                const tc = Array.isArray(msg?.tool_calls)
                  ? msg.tool_calls.map((c: any) => ({
                      id: String(c.id || createOpenCodeId("call")),
                      name: String(c.function?.name || ""),
                      arguments: String(c.function?.arguments || "{}"),
                    }))
                  : [];
                return { ok: true, status: resp.status, turnText: ext.content, turnThinking: ext.thinking || "", toolCalls: tc };
              } catch {
                return { ok: false, status: 502, data: { error: { message: "Invalid JSON response" } }, turnText: "", turnThinking: "", toolCalls: [] };
              }
            }

            const reader = resp.body.getReader();
            const decoder = new TextDecoder();
            let buffer = "";
            let turnText = "";
            let turnThinking = "";
            let inThinkTag = false;
            let pendingTagChunk = "";
            const toolCallsMap = new Map<number, { id: string; name: string; arguments: string }>();

            const pushContentChunk = (rawChunk: string) => {
              if (!rawChunk) return;
              pendingTagChunk += rawChunk;
              while (pendingTagChunk.length > 0) {
                if (!inThinkTag) {
                  const openIdx = pendingTagChunk.toLowerCase().indexOf("<think>");
                  if (openIdx === -1) {
                    const lastLt = pendingTagChunk.lastIndexOf("<");
                    if (lastLt !== -1 && pendingTagChunk.length - lastLt < 8) {
                      const safe = pendingTagChunk.slice(0, lastLt);
                      pendingTagChunk = pendingTagChunk.slice(lastLt);
                      if (safe) {
                        turnText += safe;
                        fullText += safe;
                        task.content = fullText;
                        task.updatedAt = Date.now();
                        writeSse({ type: "text", text: safe });
                      }
                      break;
                    }
                    turnText += pendingTagChunk;
                    fullText += pendingTagChunk;
                    task.content = fullText;
                    task.updatedAt = Date.now();
                    writeSse({ type: "text", text: pendingTagChunk });
                    pendingTagChunk = "";
                    break;
                  }
                  const before = pendingTagChunk.slice(0, openIdx);
                  if (before) {
                    turnText += before;
                    fullText += before;
                    task.content = fullText;
                    task.updatedAt = Date.now();
                    writeSse({ type: "text", text: before });
                  }
                  pendingTagChunk = pendingTagChunk.slice(openIdx + 7);
                  inThinkTag = true;
                } else {
                  const closeIdx = pendingTagChunk.toLowerCase().indexOf("</think>");
                  if (closeIdx === -1) {
                    const lastLt = pendingTagChunk.lastIndexOf("<");
                    if (lastLt !== -1 && pendingTagChunk.length - lastLt < 9) {
                      const safe = pendingTagChunk.slice(0, lastLt);
                      pendingTagChunk = pendingTagChunk.slice(lastLt);
                      if (safe) {
                        turnThinking += safe;
                        fullThinking += safe;
                        task.thinking = fullThinking;
                        task.updatedAt = Date.now();
                        writeSse({ type: "thinkingDelta", delta: safe, thinking: fullThinking });
                      }
                      break;
                    }
                    turnThinking += pendingTagChunk;
                    fullThinking += pendingTagChunk;
                    task.thinking = fullThinking;
                    task.updatedAt = Date.now();
                    writeSse({ type: "thinkingDelta", delta: pendingTagChunk, thinking: fullThinking });
                    pendingTagChunk = "";
                    break;
                  }
                  const thinkPart = pendingTagChunk.slice(0, closeIdx);
                  if (thinkPart) {
                    turnThinking += thinkPart;
                    fullThinking += thinkPart;
                    task.thinking = fullThinking;
                    task.updatedAt = Date.now();
                    writeSse({ type: "thinkingDelta", delta: thinkPart, thinking: fullThinking });
                  }
                  pendingTagChunk = pendingTagChunk.slice(closeIdx + 8);
                  inThinkTag = false;
                }
              }
            };

            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split("\n");
              buffer = lines.pop() || "";
              for (const rawLine of lines) {
                const line = rawLine.trim();
                if (!line.startsWith("data:")) continue;
                const payloadStr = line.slice(5).trim();
                if (!payloadStr || payloadStr === "[DONE]") continue;
                let ev: any;
                try {
                  ev = JSON.parse(payloadStr);
                } catch {
                  continue;
                }
                if (ev?.error) {
                  return { ok: false, status: 500, data: ev, turnText, turnThinking, toolCalls: [] };
                }
                if (isChat) {
                  const delta = ev?.choices?.[0]?.delta;
                  if (!delta) continue;
                  const rDelta = delta.reasoning_content ?? delta.reasoning;
                  if (typeof rDelta === "string" && rDelta) {
                    turnThinking += rDelta;
                    fullThinking += rDelta;
                    task.thinking = fullThinking;
                    task.updatedAt = Date.now();
                    writeSse({ type: "thinkingDelta", delta: rDelta, thinking: fullThinking });
                  }
                  if (typeof delta.content === "string" && delta.content) {
                    pushContentChunk(delta.content);
                  }
                  if (Array.isArray(delta.tool_calls)) {
                    for (const tc of delta.tool_calls) {
                      const idx = Number(tc.index ?? 0);
                      const cur = toolCallsMap.get(idx) || { id: createOpenCodeId("call"), name: "", arguments: "" };
                      if (tc.id) cur.id = String(tc.id);
                      if (tc.function?.name) cur.name += String(tc.function.name);
                      if (tc.function?.arguments) cur.arguments += String(tc.function.arguments);
                      toolCallsMap.set(idx, cur);
                    }
                  }
                } else if (metaToUse.recommendedApi === "responses") {
                  if (ev?.type === "response.output_text.delta" && typeof ev?.delta === "string") {
                    pushContentChunk(ev.delta);
                  } else if (ev?.type === "response.reasoning_summary_text.delta" && typeof ev?.delta === "string") {
                    turnThinking += ev.delta;
                    fullThinking += ev.delta;
                    task.thinking = fullThinking;
                    task.updatedAt = Date.now();
                    writeSse({ type: "thinkingDelta", delta: ev.delta, thinking: fullThinking });
                  }
                } else if (metaToUse.recommendedApi === "messages") {
                  if (ev?.type === "content_block_delta") {
                    if (ev?.delta?.type === "thinking_delta" && typeof ev?.delta?.thinking === "string") {
                      turnThinking += ev.delta.thinking;
                      fullThinking += ev.delta.thinking;
                      task.thinking = fullThinking;
                      task.updatedAt = Date.now();
                      writeSse({ type: "thinkingDelta", delta: ev.delta.thinking, thinking: fullThinking });
                    } else if (ev?.delta?.type === "text_delta" && typeof ev?.delta?.text === "string") {
                      pushContentChunk(ev.delta.text);
                    }
                  }
                }
              }
            }

            if (pendingTagChunk) {
              if (inThinkTag) {
                turnThinking += pendingTagChunk;
                fullThinking += pendingTagChunk;
                task.thinking = fullThinking;
                task.updatedAt = Date.now();
                writeSse({ type: "thinkingDelta", delta: pendingTagChunk, thinking: fullThinking });
              } else {
                turnText += pendingTagChunk;
                fullText += pendingTagChunk;
                task.content = fullText;
                task.updatedAt = Date.now();
                writeSse({ type: "text", text: pendingTagChunk });
              }
            }

            return {
              ok: true,
              status: resp.status,
              retryAfterSec,
              serverDateMs,
              turnText,
              turnThinking,
              toolCalls: Array.from(toolCallsMap.values()),
            };
          };

          let effectiveAuthSource = initialAuthSource;
          let finalTurn = await runStreamingCompletionTurn(activeMeta, headers, workingMessages);

          if (
            !finalTurn.ok &&
            useCustomTunnel &&
            (finalTurn.status === 502 ||
              finalTurn.status === 504 ||
              finalTurn.status === 530 ||
              finalTurn.data?.error?.type === "NetworkError" ||
              finalTurn.data?.error?.type === "TimeoutError" ||
              finalTurn.data?.error?.type === "UpstreamHtmlError")
          ) {
            activeMeta = baseMeta;
            headers = deps.buildOpenCodeHeaders(cred.apiKey || "public", cred.orgId);
            finalTurn = await runStreamingCompletionTurn(activeMeta, headers, workingMessages);
          }

          if (
            !finalTurn.ok &&
            cred.apiKey &&
            activeMeta.goBaseUrl &&
            activeMeta.goBaseUrl !== activeMeta.baseUrl &&
            (finalTurn.status === 402 || finalTurn.status === 429)
          ) {
            const goAttempt = await runStreamingCompletionTurn({ ...activeMeta, baseUrl: activeMeta.goBaseUrl }, headers, workingMessages);
            if (goAttempt.ok) {
              finalTurn = goAttempt;
            }
          }

          if (
            !finalTurn.ok &&
            headers.Authorization !== "Bearer public" &&
            activeMeta.isFree &&
            !cred.disableFreeModels &&
            !(cred.isManualApiKey && finalTurn.status === 401) &&
            (finalTurn.status === 429 || finalTurn.status === 401)
          ) {
            const pubHeaders = { ...headers, Authorization: "Bearer public" };
            delete pubHeaders["x-org-id"];
            delete pubHeaders["x-opencode-org-id"];
            const pubAttempt = await runStreamingCompletionTurn(activeMeta, pubHeaders, workingMessages);
            if (pubAttempt.ok) {
              effectiveAuthSource = "public";
              finalTurn = pubAttempt;
            }
          }

          // Unlimited multi-step tool loop until task completes or is explicitly aborted!
          let stepCounter = 1;
          while (finalTurn.ok && finalTurn.toolCalls.length > 0 && !abortController.signal.aborted) {
            stepCounter++;
            emitStepStart(stepCounter);
            workingMessages.push({
              role: "assistant",
              content: finalTurn.turnText || null,
              tool_calls: finalTurn.toolCalls.map((c) => ({
                id: c.id,
                type: "function",
                function: { name: c.name, arguments: c.arguments },
              })),
            });

            for (const tc of finalTurn.toolCalls) {
              const tPart: OpenCodeMessagePart = {
                id: createOpenCodeId("prt"),
                type: "tool",
                tool: tc.name,
                callID: tc.id,
                state: { status: "running", input: tc.arguments, startedAt: Date.now() },
              };
              parts.push(tPart);
              task.parts = [...parts];
              emitBusEvent("message.part.updated", { sessionID: ses.id, messageID: assistantMsgId, part: tPart });
              writeSse({ type: "event", eventType: "tool", part: tPart });

              const toolOut = await executeBuiltinTool(
                tc.name,
                tc.arguments,
                ses,
                allowLocalFs,
                (permReq) => {
                  writeSse({ type: "event", eventType: "permission.asked", permission: permReq });
                },
                abortController.signal
              );
              if (toolOut.sources?.length) {
                webSources = [...webSources, ...toolOut.sources];
                task.sources = webSources;
                writeSse({ type: "sources", sources: webSources, searchQueries });
              }

              tPart.state = {
                status: "completed",
                input: tc.arguments,
                output: toolOut.output,
                title: toolOut.title,
                startedAt: tPart.state?.startedAt,
                endedAt: Date.now(),
              };
              task.parts = [...parts];
              emitBusEvent("message.part.updated", { sessionID: ses.id, messageID: assistantMsgId, part: tPart });
              writeSse({ type: "event", eventType: "tool", part: tPart });

              workingMessages.push({
                role: "tool",
                tool_call_id: tc.id,
                content: toolOut.output,
              });
            }

            finalTurn = await runStreamingCompletionTurn(activeMeta, headers, workingMessages);
          }

          if (!finalTurn.ok && !useCustomTunnel && !(cred.isManualApiKey && finalTurn.status === 401) && !abortController.signal.aborted) {
            const cliBin = await deps.resolveOpenCodeBinaryPath();
            if (cliBin) {
              const rawPrompt = workingMessages
                .map((m) => `${m.role === "system" ? "[System]" : m.role === "assistant" ? "[Assistant]" : "[User]"}: ${m.content}`)
                .join("\n\n");
              const safePrompt = rawPrompt.startsWith("-") ? ` ${rawPrompt}` : rawPrompt;
              const cliEnv: NodeJS.ProcessEnv = { ...process.env, NO_COLOR: "1", FORCE_COLOR: "0" };
              if (!cred.hasEnvKey || cred.isOAuth) {
                delete cliEnv.OPENCODE_API_KEY;
                delete cliEnv.OPENCODE_ZEN_API_KEY;
                delete cliEnv.OPENCODE_TOKEN;
                delete cliEnv.OPENCODE_KEY;
                delete cliEnv.ZEN_API_KEY;
                delete cliEnv.OPENCODE_BASE_URL;
                delete cliEnv.OPENCODE_UPSTREAM_URL;
                delete cliEnv.OPENCODE_PROXY_KEY;
              }
              const cliOutcome = await new Promise<{ ok: boolean; errMsg?: string }>((resolveCli) => {
                const cliChild = spawn(
                  cliBin,
                  ["run", "--format", "json", "--model", `opencode/${cleanModel}`, safePrompt],
                  {
                    cwd: process.cwd(),
                    env: cliEnv,
                    stdio: ["ignore", "pipe", "pipe"],
                    shell: process.platform === "win32",
                  }
                );
                runRecord.child = cliChild;
                let ndBuf = "";
                let errBuf = "";
                let cliLastErr = "";
                const onAbortCli = () => {
                  try {
                    cliChild.kill("SIGTERM");
                  } catch {
                    // ignore
                  }
                };
                abortController.signal.addEventListener("abort", onAbortCli, { once: true });

                cliChild.stdout?.on("data", (chunk: Buffer) => {
                  ndBuf += chunk.toString("utf8");
                  const lines = ndBuf.split("\n");
                  ndBuf = lines.pop() || "";
                  for (const rawLine of lines) {
                    const trimmed = rawLine.trim();
                    if (!trimmed.startsWith("{")) continue;
                    try {
                      const ev = JSON.parse(trimmed);
                      if (ev?.type === "error" || ev?.error) {
                        const m = ev?.error?.data?.message || ev?.error?.message || ev?.message;
                        if (typeof m === "string" && m.trim()) cliLastErr = m.trim();
                      }
                      const p = ev?.part || ev?.data?.part || ev;
                      if (p?.type === "reasoning" && typeof p?.text === "string" && p.text) {
                        fullThinking += p.text;
                        task.thinking = fullThinking;
                        task.updatedAt = Date.now();
                        writeSse({ type: "thinkingDelta", delta: p.text, thinking: fullThinking });
                      } else if (p?.type === "text" && typeof p?.text === "string" && p.text) {
                        fullText += p.text;
                        task.content = fullText;
                        task.updatedAt = Date.now();
                        writeSse({ type: "text", text: p.text });
                      }
                    } catch {
                      // ignore non-json
                    }
                  }
                });
                cliChild.stderr?.on("data", (chunk: Buffer) => {
                  errBuf += chunk.toString("utf8");
                });
                cliChild.once("close", (code) => {
                  abortController.signal.removeEventListener("abort", onAbortCli);
                  if (fullText.trim()) {
                    effectiveAuthSource = "cli";
                    resolveCli({ ok: true });
                  } else {
                    resolveCli({ ok: false, errMsg: cliLastErr || errBuf.trim().slice(0, 260) || `CLI exit ${code}` });
                  }
                });
                cliChild.once("error", (err) => {
                  resolveCli({ ok: false, errMsg: err?.message });
                });
              });

              if (cliOutcome.ok) {
                finalTurn = {
                  ok: true,
                  status: 200,
                  turnText: fullText,
                  turnThinking: fullThinking,
                  toolCalls: [],
                };
              }
            }
          }

          if (!finalTurn.ok) {
            const errType = String(finalTurn.data?.error?.type || "");
            const rawErr = String(finalTurn.data?.error?.message || finalTurn.data?.message || `HTTP ${finalTurn.status}`);
            const renew = deps.computeOpenCodeRenewWindow(finalTurn.serverDateMs, finalTurn.retryAfterSec);
            const remText = deps.formatOpenCodeRemainingArabic(renew.remainingSec);
            const utcLabel = renew.renewsAtIso.replace("T", " ").slice(0, 16) + " UTC";
            const resetHint = ` (تتجدد الحصة ${remText} — في ${utcLabel})`;
            const friendlyMsg =
              abortController.signal.aborted
                ? "تم إيقاف المهمة بطلب المستخدم."
                : errType === "FreeUsageLimitError" || finalTurn.status === 429
                  ? cred.isManualApiKey
                    ? `مفتاح OpenCode المحفوظ صالح ومقبول (بدون رصيد Zen مدفوع أو اشتراك Go)، لكن خادم opencode.ai رفض الطلب المجاني من هذا الخادم السحابي بـ FreeUsageLimitError${resetHint}: (${rawErr}). قد يعمل نفس المفتاح من جهازك المحلي، أما من الخادم السحابي فيتطلب رصيد Zen / اشتراك Go أو انتظار التصفير.`
                    : cred.isOAuth
                      ? `حسابك في OpenCode متصل ومصادق بنجاح، لكن خادم opencode.ai فرض حد الاستخدام المجاني على هذه الشبكة${resetHint}: (${rawErr}).`
                      : `وصلت حصة الاستخدام المجاني لدى OpenCode إلى حدها الأقصى حالياً${resetHint}: (${rawErr}).`
                  : finalTurn.status === 401
                    ? `فشل التوثيق مع OpenCode (${rawErr}). تحقق من مفتاح API أو الجلسة.`
                    : finalTurn.status === 402
                      ? `يتطلب النموذج (${cleanModel}) رصيد Zen أو اشتراك Go: ${rawErr}`
                      : rawErr;

            ses.status = abortController.signal.aborted ? "idle" : "error";
            task.status = abortController.signal.aborted ? "cancelled" : "error";
            task.error = friendlyMsg;
            task.completedAt = Date.now();
            task.updatedAt = Date.now();
            emitBusEvent(abortController.signal.aborted ? "task.cancelled" : "task.error", { task });
            emitBusEvent("session.error", { sessionID: ses.id, status: finalTurn.status, type: errType, message: friendlyMsg });
            writeSse({
              type: "error",
              taskId,
              status: finalTurn.status,
              errorType: errType || "OpenCodeError",
              message: friendlyMsg,
              retryAfterSec: finalTurn.retryAfterSec ?? renew.remainingSec,
              renewsAt: renew.renewsAt,
              renewsAtIso: renew.renewsAtIso,
            });
            endSseSubscribers();
            if (activeRuns.get(ses.id)?.taskId === taskId) activeRuns.delete(ses.id);
            return;
          }

          const stepFinish: OpenCodeMessagePart = {
            id: createOpenCodeId("prt"),
            type: "step-finish",
            text: `اكتمل التنفيذ (${stepCounter} خطوات)`,
          };
          parts.push(stepFinish);
          emitBusEvent("message.part.updated", { sessionID: ses.id, messageID: assistantMsgId, part: stepFinish });
          writeSse({ type: "event", eventType: "step-finish", part: stepFinish });

          const finalParts: OpenCodeMessagePart[] = [
            ...(fullThinking ? [{ id: createOpenCodeId("prt"), type: "reasoning" as const, text: fullThinking }] : []),
            ...parts,
            ...(fullText ? [{ id: createOpenCodeId("prt"), type: "text" as const, text: fullText }] : []),
          ];
          ses.messages.push({
            id: assistantMsgId,
            sessionID: ses.id,
            role: "assistant",
            agent: activeAgent,
            model: `opencode/${cleanModel}`,
            createdAt: Date.now(),
            parts: finalParts,
          });
          ses.status = "idle";
          ses.updatedAt = Date.now();
          task.status = "completed";
          task.completedAt = Date.now();
          task.updatedAt = Date.now();
          task.content = fullText;
          task.thinking = fullThinking;
          task.parts = finalParts;
          task.sources = webSources.length > 0 ? webSources : undefined;
          task.searchQueries = searchQueries.length > 0 ? searchQueries : undefined;
          emitBusEvent("task.completed", { task });
          emitBusEvent("session.idle", { sessionID: ses.id, messageID: assistantMsgId });
          options?.onFinished?.(task);

          writeSse({
            type: "done",
            taskId,
            content: fullText,
            thinking: fullThinking || undefined,
            sources: webSources.length > 0 ? webSources : undefined,
            searchQueries: searchQueries.length > 0 ? searchQueries : undefined,
            model: `opencode/${cleanModel}`,
            authSource: effectiveAuthSource,
            sessionId: ses.id,
            sessionUrl: getSessionUrl(ses.id, req),
            serverUrl: getBaseServerUrl(req),
            agent: activeAgent,
            todos: ses.todos,
            parts: finalParts,
          });
          endSseSubscribers();
        } catch (err: any) {
          ses.status = "idle";
          const isAbort = abortController.signal.aborted;
          task.status = isAbort ? "cancelled" : "error";
          task.error = err?.message || "تعذر إكمال البث الحي من OpenCode.";
          task.completedAt = Date.now();
          task.updatedAt = Date.now();
          emitBusEvent(isAbort ? "task.cancelled" : "task.error", { task });
          writeSse({
            type: "error",
            taskId,
            status: isAbort ? 499 : 500,
            message: task.error,
          });
          endSseSubscribers();
        } finally {
          clearInterval(streamHeartbeat);
          if (activeRuns.get(ses.id)?.taskId === taskId) {
            activeRuns.delete(ses.id);
          }
        }
      })();

      return { ok: true, task, promise: runPromise };
    };

    // Background Tasks Endpoints
    app.get("/api/opencode/tasks", (_req, res) => {
      const list = Array.from(tasks.values()).sort((a, b) => b.createdAt - a.createdAt);
      res.json({ tasks: list });
    });

    app.get("/api/opencode/tasks/:taskId", (req, res) => {
      const t = tasks.get(req.params.taskId);
      if (!t) return res.status(404).json({ error: "المهمة غير موجودة." });
      res.json({ task: t });
    });

    app.post("/api/opencode/tasks", async (req, res) => {
      const bodyObj = req.body && typeof req.body === "object" ? req.body : {};
      const started = await startOpenCodeTaskRun(req, bodyObj, undefined, { initialBackground: true });
      if (!started.ok && "status" in started) {
        return res.status(started.status).json({ error: { message: started.message } });
      }
      res.status(202).json({ ok: true, task: "task" in started ? started.task : null });
    });

    app.post("/api/opencode/tasks/:taskId/cancel", async (req, res) => {
      const t = tasks.get(req.params.taskId);
      if (!t) return res.status(404).json({ error: "المهمة غير موجودة." });
      const run = activeRuns.get(t.sessionID);
      if (run && run.taskId === t.id) {
        run.abortController.abort();
        try {
          run.child?.kill("SIGTERM");
        } catch {
          // ignore
        }
        activeRuns.delete(t.sessionID);
      }
      const ses = sessions.get(t.sessionID);
      if (ses) {
        ses.status = "idle";
        await abortRemoteSession(ses.remoteSessionId);
      }
      if (t.status === "running") {
        t.status = "cancelled";
        t.error = "تم إيقاف المهمة من الخلفية بطلب المستخدم.";
        t.completedAt = Date.now();
        t.updatedAt = Date.now();
        emitBusEvent("task.cancelled", { task: t });
      }
      res.json({ ok: true, task: t });
    });

    // Shared Communication Space Endpoints
    app.get("/api/opencode/shared-space", (_req, res) => {
      const messages = loadSharedSpaceMessages();
      res.json({
        messages,
        files: {
          boardJson: ".midad-shared/board.json",
          boardMarkdown: ".midad-shared/SHARED_BOARD.md",
          agentsMd: "AGENTS.md",
          workspaceBridge: fs.existsSync("/workspace") ? "/workspace/midad-opencode-bridge/" : null,
        },
      });
    });

    app.post("/api/opencode/shared-space/messages", async (req, res) => {
      try {
        const body = req.body && typeof req.body === "object" ? req.body : {};
        const rawContent = typeof body.content === "string" ? body.content.trim() : "";
        if (!rawContent) {
          return res.status(400).json({ error: "يرجى كتابة نص الرسالة." });
        }
        const author: "user" | "builder" | "opencode" = ["user", "builder", "opencode"].includes(body.author)
          ? body.author
          : "user";
        const authorName =
          typeof body.authorName === "string" && body.authorName.trim()
            ? body.authorName.trim()
            : author === "opencode"
              ? "OpenCode"
              : author === "builder"
                ? "المطوّر / المنصة"
                : "أنت";

        const rawMarkers = Array.isArray(body.markers) ? body.markers : [];
        const markers: SharedSpaceMarker[] = rawMarkers
          .filter((mk: any) => mk && typeof mk.label === "string" && mk.label.trim())
          .map((mk: any) => ({
            id: createOpenCodeId("mrk"),
            label: String(mk.label).trim(),
            kind: (["idea", "todo", "note", "important", "bug", "question", "done", "praise", "custom"].includes(mk.kind)
              ? mk.kind
              : "note") as SharedSpaceMarkerKind,
            targetRef: typeof mk.targetRef === "string" && mk.targetRef.trim() ? mk.targetRef.trim() : undefined,
            author,
            createdAt: Date.now(),
          }));

        const newMsg: SharedSpaceMessage = {
          id: createOpenCodeId("shm"),
          author,
          authorName,
          title: typeof body.title === "string" && body.title.trim() ? body.title.trim() : undefined,
          content: rawContent,
          markers,
          pinned: Boolean(body.pinned),
          resolved: false,
          replyToId: typeof body.replyToId === "string" && body.replyToId.trim() ? body.replyToId.trim() : undefined,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };

        const current = loadSharedSpaceMessages();
        const updated = [newMsg, ...current];
        saveSharedSpaceMessages(updated);
        emitBusEvent("shared.message.created", { message: newMsg });

        let triggeredTask: OpenCodeBackgroundTask | null = null;
        if (body.triggerOpenCode === true && author !== "opencode") {
          const boardPreview = updated
            .slice(0, 12)
            .map(
              (m) =>
                `- [${m.author}] ${m.title ? `${m.title}: ` : ""}${m.content} (ID: ${m.id}${m.markers.length ? ` | علامات: ${m.markers.map((mk) => mk.label).join(", ")}` : ""})`
            )
            .join("\n");

          const bgPrompt =
            `رسالة جديدة لك من (${authorName}) في المساحة المشتركة (.midad-shared/board.json):\n` +
            `العنوان: ${newMsg.title || "رسالة مباشرة"}\n` +
            `المحتوى: ${newMsg.content}\n` +
            (newMsg.markers.length ? `العلامات المرفقة: ${newMsg.markers.map((mk) => `[${mk.kind}] ${mk.label}`).join(" ، ")}\n` : "") +
            `\nآخر رسائل اللوحة:\n${boardPreview}\n\n` +
            `ردّ بوضوح وودّ على الرسالة، وإذا أتيحت لك أداة shared_space فاترك ردك وعلاماتك على اللوحة أيضاً أو سأضيف ردك تلقائياً بعد انتهائك.`;

          const runStarted = await startOpenCodeTaskRun(
            req,
            {
              model: typeof body.model === "string" ? body.model : "big-pickle",
              agent: typeof body.agent === "string" ? body.agent : "build",
              prompt: bgPrompt,
              enableDeepThinking: true,
              enableTools: true,
            },
            undefined,
            {
              initialBackground: true,
              onFinished: (finishedTask) => {
                if (!finishedTask.content.trim()) return;
                const latest = loadSharedSpaceMessages();
                const alreadyReplied = latest.some(
                  (m) => m.author === "opencode" && m.replyToId === newMsg.id && m.createdAt >= newMsg.createdAt
                );
                if (!alreadyReplied) {
                  const replyMsg: SharedSpaceMessage = {
                    id: createOpenCodeId("shm"),
                    author: "opencode",
                    authorName: `OpenCode (${finishedTask.model})`,
                    title: `رد على: ${newMsg.title || newMsg.content.slice(0, 40)}`,
                    content: finishedTask.content.trim(),
                    markers: [
                      {
                        id: createOpenCodeId("mrk"),
                        label: "رد OpenCode",
                        kind: "note",
                        author: "opencode",
                        createdAt: Date.now(),
                      },
                    ],
                    replyToId: newMsg.id,
                    createdAt: Date.now(),
                    updatedAt: Date.now(),
                  };
                  saveSharedSpaceMessages([replyMsg, ...latest]);
                  emitBusEvent("shared.message.created", { message: replyMsg });
                }
              },
            }
          );
          if (runStarted.ok) {
            triggeredTask = runStarted.task;
          }
        }

        res.status(201).json({ ok: true, message: newMsg, task: triggeredTask });
      } catch (err: any) {
        res.status(500).json({ error: err?.message || "تعذر حفظ الرسالة في المساحة المشتركة." });
      }
    });

    app.patch("/api/opencode/shared-space/messages/:id", (req, res) => {
      const id = req.params.id;
      const body = req.body && typeof req.body === "object" ? req.body : {};
      const current = loadSharedSpaceMessages();
      const idx = current.findIndex((m) => m.id === id);
      if (idx === -1) return res.status(404).json({ error: "الرسالة غير موجودة." });

      const item: SharedSpaceMessage = { ...current[idx], updatedAt: Date.now() };
      if (typeof body.content === "string" && body.content.trim()) item.content = body.content.trim();
      if (typeof body.title === "string") item.title = body.title.trim() || undefined;
      if (typeof body.pinned === "boolean") item.pinned = body.pinned;
      if (typeof body.resolved === "boolean") item.resolved = body.resolved;
      if (body.addMarker && typeof body.addMarker.label === "string" && body.addMarker.label.trim()) {
        const mkAuthor: "user" | "builder" | "opencode" = ["user", "builder", "opencode"].includes(body.addMarker.author)
          ? body.addMarker.author
          : "user";
        item.markers = [
          ...item.markers,
          {
            id: createOpenCodeId("mrk"),
            label: body.addMarker.label.trim(),
            kind: (["idea", "todo", "note", "important", "bug", "question", "done", "praise", "custom"].includes(body.addMarker.kind)
              ? body.addMarker.kind
              : "note") as SharedSpaceMarkerKind,
            targetRef: typeof body.addMarker.targetRef === "string" && body.addMarker.targetRef.trim() ? body.addMarker.targetRef.trim() : undefined,
            author: mkAuthor,
            createdAt: Date.now(),
          },
        ];
      }
      if (typeof body.removeMarkerId === "string" && body.removeMarkerId) {
        item.markers = item.markers.filter((mk) => mk.id !== body.removeMarkerId);
      }

      current[idx] = item;
      saveSharedSpaceMessages(current);
      emitBusEvent("shared.message.updated", { message: item });
      res.json({ ok: true, message: item });
    });

    app.delete("/api/opencode/shared-space/messages/:id", (req, res) => {
      const id = req.params.id;
      const current = loadSharedSpaceMessages();
      const next = current.filter((m) => m.id !== id);
      if (next.length === current.length) return res.status(404).json({ error: "الرسالة غير موجودة." });
      saveSharedSpaceMessages(next);
      emitBusEvent("shared.message.deleted", { id });
      res.json({ ok: true, id });
    });

    // 4. Ultra-Fast Real-Time SSE Streaming Endpoint (Background-Safe!)
    const handleOpenCodeStream = async (req: Request, res: Response) => {
      const bodyObj = req.body && typeof req.body === "object" ? req.body : {};
      const started = await startOpenCodeTaskRun(req, bodyObj, res);
      if (!started.ok && "status" in started) {
        if (!res.headersSent) {
          res.status(started.status).json({ error: { message: started.message } });
        }
        return;
      }
      if ("promise" in started) {
        await started.promise;
      }
    };
      // Replaced by startOpenCodeTaskRun above
    // end of stream handler

    app.post("/api/opencode/stream", handleOpenCodeStream);

    // Support GET /api/opencode/stream cleanly (both ?prompt= SSE streaming and proxy POST->GET redirect recovery)
    app.get("/api/opencode/stream", async (req, res) => {
      const qPrompt =
        typeof req.query.prompt === "string"
          ? req.query.prompt.trim()
          : typeof req.query.q === "string"
            ? req.query.q.trim()
            : "";
      let qMessages: any[] | undefined;
      if (typeof req.query.messages === "string" && req.query.messages.trim()) {
        try {
          const parsed = JSON.parse(req.query.messages);
          if (Array.isArray(parsed)) qMessages = parsed;
        } catch {
          // ignore malformed query messages
        }
      }
      if (qPrompt || (qMessages && qMessages.length > 0)) {
        req.body = {
          sessionId: typeof req.query.sessionId === "string" ? req.query.sessionId : undefined,
          agent: typeof req.query.agent === "string" ? req.query.agent : undefined,
          model: typeof req.query.model === "string" ? req.query.model : undefined,
          prompt: qPrompt || undefined,
          messages: qMessages,
          enableWebSearch: req.query.enableWebSearch === "true",
          enableDeepThinking: req.query.enableDeepThinking !== "false",
          enableTools: req.query.enableTools !== "false",
        };
        return handleOpenCodeStream(req, res);
      }
      const accept = String(req.headers.accept || "").toLowerCase();
      if (accept.includes("text/event-stream")) {
        const ses = ensureDefaultSession();
        res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
        res.setHeader("Cache-Control", "no-cache, no-transform");
        res.setHeader("Connection", "keep-alive");
        res.setHeader("X-Accel-Buffering", "no");
        res.flushHeaders?.();
        res.write(
          `data: ${JSON.stringify({
            type: "meta",
            sessionId: ses.id,
            sessionUrl: getSessionUrl(ses.id, req),
            serverUrl: getBaseServerUrl(req),
            serverMode,
            agent: ses.agent,
            model: `opencode/${ses.model}`,
          })}\n\n`
        );
        res.write(`data: ${JSON.stringify({ type: "done", content: "", sessionId: ses.id })}\n\n`);
        return res.end();
      }
      return res.status(409).json({
        error: {
          type: "MethodRedirectedError",
          code: "POST_REDIRECTED_TO_GET",
          message: "تمت إعادة توجيه طلب البث إلى GET؛ جارٍ إعادة المزامنة عبر POST.",
        },
      });
    });

    // 5. Batch Verify Local & Free Models
    app.post("/api/opencode/verify-models", async (req, res) => {
      try {
        const modelsToCheck: string[] = Array.isArray(req.body?.models) && req.body.models.length > 0
          ? req.body.models.slice(0, 8).map((m: any) => String(m).trim().replace(/^opencode\//i, ""))
          : ["big-pickle", "mimo-v2.6-flash-free", "deepseek-v4.1-flash-free", "nemotron-3.5-lightning-free"];

        const cred = await deps.resolveOpenCodeRuntimeCredentialAsync();
        const { map } = await deps.refreshOpenCodeCatalog(false);
        const token = cred.apiKey || "public";
        const headers = deps.buildOpenCodeHeaders(token, cred.orgId);

        const verifyViaServe = async (modelId: string) => {
          const started = Date.now();
          if (!externalServerUrl || (serverMode !== "external-opencode-serve" && serverMode !== "managed-opencode-serve")) {
            return null;
          }
          const prefix = externalApiVersion === "v2" ? "/api" : "";
          try {
            const sRes = await fetch(`${externalServerUrl}${prefix}/session`, {
              method: "POST",
              headers: getServerAuthHeaders({ "Content-Type": "application/json" }),
              body: JSON.stringify({ title: `verify-${modelId}` }),
              signal: AbortSignal.timeout(4000),
            });
            if (!sRes.ok) return null;
            const sJson: any = await sRes.json().catch(() => null);
            const sid = sJson?.id ? String(sJson.id) : "";
            if (!sid) return null;

            const ac = new AbortController();
            let text = "";
            let errMsg = "";
            const assistantIds = new Set<string>();
            const partTypes = new Map<string, string>();
            let sawBusyOrAssistant = false;
            let resolveIdle: (() => void) | null = null;
            const idlePromise = new Promise<void>((r) => {
              resolveIdle = r;
            });

            const evRes = await fetch(`${externalServerUrl}${prefix}/event`, {
              headers: getServerAuthHeaders({ Accept: "text/event-stream" }),
              signal: ac.signal,
            });
            if (!evRes.ok || !evRes.body) {
              await fetch(`${externalServerUrl}${prefix}/session/${encodeURIComponent(sid)}`, { method: "DELETE", headers: getServerAuthHeaders() }).catch(() => {});
              return null;
            }
            const reader = evRes.body.getReader();
            const decoder = new TextDecoder();
            const pump = (async () => {
              let buf = "";
              while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                buf += decoder.decode(value, { stream: true });
                let idx: number;
                while ((idx = buf.indexOf("\n\n")) >= 0) {
                  const block = buf.slice(0, idx);
                  buf = buf.slice(idx + 2);
                  const raw = block.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).join("\n");
                  if (!raw) continue;
                  let ev: any;
                  try { ev = JSON.parse(raw); } catch { continue; }
                  const t = ev?.type || ev?.payload?.type;
                  const props = ev?.properties || ev?.payload?.properties || {};
                  const evSid = props?.sessionID || props?.info?.sessionID || props?.part?.sessionID;
                  if (evSid && evSid !== sid) continue;
                  if (t === "message.updated" && props?.info?.role === "assistant") {
                    if (props.info.id) assistantIds.add(String(props.info.id));
                    sawBusyOrAssistant = true;
                    if (props.info.error) {
                      errMsg = props.info.error?.data?.message || props.info.error?.message || "OpenCode server error";
                    }
                  } else if (t === "session.status") {
                    if (props?.status?.type === "busy") sawBusyOrAssistant = true;
                    if (props?.status?.type === "idle" && (sawBusyOrAssistant || text || errMsg)) {
                      resolveIdle?.();
                      return;
                    }
                  } else if (t === "message.part.delta" && props?.field === "text") {
                    const pid = props?.partID ? String(props.partID) : "";
                    const mid = props?.messageID ? String(props.messageID) : "";
                    if (pid && partTypes.get(pid) === "reasoning") continue;
                    if (!mid || assistantIds.has(mid)) text += String(props?.delta || "");
                  } else if (t === "message.part.updated" && props?.part) {
                    if (props.part.id && props.part.type) partTypes.set(String(props.part.id), String(props.part.type));
                    if (props.part.type === "text") {
                      const mid = props.part.messageID ? String(props.part.messageID) : "";
                      if ((!mid || assistantIds.has(mid)) && typeof props.part.text === "string" && props.part.text.length > text.length) {
                        text = props.part.text;
                      }
                    }
                  } else if (t === "session.error" || t === "session.idle") {
                    if (t === "session.error") errMsg = props?.error?.data?.message || props?.error?.message || "OpenCode error";
                    resolveIdle?.();
                    return;
                  }
                }
              }
            })().catch(() => {});

            const promptUrl =
              externalApiVersion === "v2"
                ? `${externalServerUrl}/api/session/${encodeURIComponent(sid)}/prompt`
                : `${externalServerUrl}/session/${encodeURIComponent(sid)}/prompt_async`;
            const promptBody =
              externalApiVersion === "v2"
                ? { model: `opencode/${modelId}`, parts: [{ type: "text", text: "Reply OK" }] }
                : { model: { providerID: "opencode", modelID: modelId }, parts: [{ type: "text", text: "Reply OK" }] };

            const pRes = await fetch(promptUrl, {
              method: "POST",
              headers: getServerAuthHeaders({ "Content-Type": "application/json" }),
              body: JSON.stringify(promptBody),
              signal: AbortSignal.timeout(8000),
            });
            await Promise.race([idlePromise, new Promise((r) => setTimeout(r, 9500))]);
            ac.abort();
            await pump;
            await fetch(`${externalServerUrl}${prefix}/session/${encodeURIComponent(sid)}`, {
              method: "DELETE",
              headers: getServerAuthHeaders(),
            }).catch(() => {});

            const latencyMs = Date.now() - started;
            const cleanReply = text.trim();
            if (cleanReply) {
              return {
                model: modelId,
                ok: true,
                status: 200,
                latencyMs,
                errorType: null,
                replyPreview: cleanReply.slice(0, 40),
                message: "يعمل ويرد عبر OpenCode Server",
              };
            }
            if (errMsg || !pRes.ok) {
              return {
                model: modelId,
                ok: false,
                status: pRes.ok ? 500 : pRes.status,
                latencyMs,
                errorType: "OpenCodeServeError",
                replyPreview: null,
                message: errMsg || `HTTP ${pRes.status}`,
              };
            }
            return null;
          } catch {
            return null;
          }
        };

        const results = await Promise.all(
          modelsToCheck.map(async (modelId) => {
            if (!cred.isManualApiKey && !cred.isOAuth) {
              const serveChecked = await verifyViaServe(modelId);
              if (serveChecked) return serveChecked;
            }
            const started = Date.now();
            const meta = map.get(modelId) || {
              id: modelId,
              recommendedApi: "chat-completions" as const,
              baseUrl: "https://opencode.ai/inference/openai/v1",
              isFree: modelId === "big-pickle" || modelId.endsWith("-free"),
            };
            try {
              const r = await fetch(`${meta.baseUrl}/chat/completions`, {
                method: "POST",
                headers,
                body: JSON.stringify({
                  model: modelId,
                  messages: [{ role: "user", content: "OK" }],
                  max_tokens: 6,
                  temperature: 0,
                }),
                signal: AbortSignal.timeout(12000),
              });
              const latencyMs = Date.now() - started;
              const j = await r.json().catch(() => ({}));
              const errType = j?.error?.type || "";
              const reply = String(j?.choices?.[0]?.message?.content || "").trim();
              return {
                model: modelId,
                ok: r.ok && !j?.error,
                status: r.status,
                latencyMs,
                errorType: errType || null,
                replyPreview: reply ? reply.slice(0, 40) : null,
                message: r.ok ? "يعمل ويرد" : String(j?.error?.message || `HTTP ${r.status}`),
              };
            } catch (e: any) {
              return {
                model: modelId,
                ok: false,
                status: 504,
                latencyMs: Date.now() - started,
                errorType: "TimeoutError",
                replyPreview: null,
                message: e?.message || "Timeout",
              };
            }
          })
        );

        const anyOk = results.some((r) => r.ok);
        const renew = deps.computeOpenCodeRenewWindow();
        if (anyOk && deps.onQuotaStateUpdate) {
          const okOne = results.find((r) => r.ok)!;
          deps.onQuotaStateUpdate({
            responding: true,
            status: "active",
            model: okOne.model,
            authSource: cred.isManualApiKey ? "api_key" : cred.isOAuth ? "oauth" : "public",
            checkedAt: Date.now(),
            httpStatus: 200,
            message: `النموذج ${okOne.model} يعمل ويرد (${okOne.latencyMs}ms).`,
            replyPreview: okOne.replyPreview || "OK",
            retryAfterSec: null,
            renewsAt: renew.renewsAt,
            renewsAtIso: renew.renewsAtIso,
          });
        }

        res.json({
          checkedAt: Date.now(),
          serverMode,
          environment: envInfo,
          results,
        });
      } catch (err: any) {
        res.status(500).json({ error: err?.message || "فشل فحص النماذج." });
      }
    });

    // 6. Interactive Terminal / Console Execution (SSE or JSON)
    app.post("/api/opencode/terminal/exec", async (req, res) => {
      const command = typeof req.body?.command === "string" ? req.body.command.trim() : "";
      if (!command) {
        return res.status(400).json({ error: "أدخل أمراً للتنفيذ." });
      }

      const ses = ensureDefaultSession();

      // Built-in OpenCode Console slash commands work everywhere safely (local + cloud)
      if (command.startsWith("/")) {
        const [cmdName, ...rest] = command.slice(1).split(/\s+/);
        const lower = (cmdName || "").toLowerCase();
        if (lower === "help") {
          return res.json({
            exitCode: 0,
            output: [
              "أوامر كونسول OpenCode المدمجة:",
              "  /status          — عرض حالة السرفر المتزامن ورابط الجلسة الحالية والبيئة",
              "  /tools           — عرض أدوات OpenCode المدمجة وحالة تفعيلها",
              "  /session         — عرض تفاصيل الجلسة النشطة والمهام",
              "  /agents          — عرض قائمة الوكلاء المتاحين وأدواتهم",
              "  /models          — عرض النماذج المجانية المتوفرة",
              "  /env             — فحص البيئة المحلية (Termux / Ubuntu root@localhost / Cloud)",
              "  /clear           — تنظيف شاشة الطرفية",
              "  أوامر OpenCode CLI للقراءة متاحة مباشرة: opencode --version, opencode models, opencode agent list, opencode session list",
              "  أي أمر نظام عادي (مثل ls, pwd) يعمل مباشرة عند التشغيل المحلي على localhost.",
            ].join("\n"),
          });
        }
        if (lower === "tools") {
          const localHost = isLoopbackRequest(req);
          const terminalLive = localHost || serverMode !== "embedded-runtime";
          return res.json({
            exitCode: 0,
            output: BUILTIN_TOOLS.map((t) => {
              const enabled = t.name === "bash" ? terminalLive : true;
              return `• ${t.name} [${enabled ? "مفعّل" : "مقيد محلياً"}] — ${t.title}: ${t.description}`;
            }).join("\n"),
          });
        }
        if (lower === "status") {
          const st = await buildServerStatusPayload(req);
          return res.json({
            exitCode: 0,
            output: [
              `وضع السرفر: ${st.mode} (${st.apiVersion})`,
              `رابط السرفر: ${st.serverUrl}`,
              `رابط الجلسة: ${st.sessionUrl}`,
              `معرّف الجلسة: ${st.activeSessionId}`,
              `الوكيل النشط: ${st.activeAgent} | النموذج: ${st.activeModel}`,
              `أداة opencode CLI: ${st.hasCli ? st.cliPath : "غير مثبتة"}`,
              `الأدوات المدمجة: ${st.tools.map((t) => t.name).join(", ")}`,
              `مصدر المصادقة: ${st.authSource}`,
              `المجلد الحالي: ${st.directory}`,
            ].join("\n"),
          });
        }
        if (lower === "session") {
          return res.json({
            exitCode: 0,
            output: JSON.stringify(
              {
                id: ses.id,
                title: ses.title,
                url: getSessionUrl(ses.id, req),
                agent: ses.agent,
                model: ses.model,
                messagesCount: ses.messages.length,
                todos: ses.todos,
              },
              null,
              2
            ),
          });
        }
        if (lower === "agents") {
          const list = remoteAgentsCache.length > 0 ? remoteAgentsCache : DEFAULT_AGENTS;
          return res.json({
            exitCode: 0,
            output: list
              .map((a) => `• ${a.name} (${a.mode}): ${a.description}\n  الأدوات: ${(a.tools || []).join(", ") || "all"}`)
              .join("\n"),
          });
        }
        if (lower === "models") {
          const { list } = await deps.refreshOpenCodeCatalog(false);
          const free = list.filter((m) => m === "big-pickle" || m.endsWith("-free"));
          return res.json({
            exitCode: 0,
            output: `النماذج المجانية (${free.length}):\n${free.join("\n")}\n\nإجمالي النماذج المتاحة: ${list.length} ${rest.join(" ")}`.trim(),
          });
        }
        if (lower === "env") {
          return res.json({
            exitCode: 0,
            output: JSON.stringify(envInfo, null, 2),
          });
        }
      }

      // Safe allowlisted read-only OpenCode CLI inspection commands (no shell interpolation, works on both Cloud Run & localhost)
      const normalizedCliCmd = command.replace(/\s+/g, " ").trim().toLowerCase();
      const SAFE_OPENCODE_CLI_MAP: Record<string, string[]> = {
        "opencode --version": ["--version"],
        "opencode -v": ["--version"],
        "opencode version": ["--version"],
        "opencode --help": ["--help"],
        "opencode -h": ["--help"],
        "opencode help": ["--help"],
        "opencode models": ["models"],
        "opencode models opencode": ["models", "opencode"],
        "opencode agent list": ["agent", "list"],
        "opencode agents": ["agent", "list"],
        "opencode session list": ["session", "list"],
        "opencode sessions": ["session", "list"],
        "opencode auth list": ["auth", "list"],
        "opencode mcp list": ["mcp", "list"],
      };
      const fixedCliArgs = SAFE_OPENCODE_CLI_MAP[normalizedCliCmd];
      if (fixedCliArgs) {
        const cliBin = await deps.resolveOpenCodeBinaryPath();
        if (cliBin) {
          try {
            const cliResult = await new Promise<{ code: number; out: string }>((resolve) => {
              execFile(
                cliBin,
                fixedCliArgs,
                { cwd: process.cwd(), env: { ...process.env, NO_COLOR: "1" }, maxBuffer: 64 * 1024 * 1024 },
                (err, stdout, stderr) => {
                  const combined = [stdout, stderr].filter(Boolean).join("\n").trim();
                  if (err && !combined) {
                    resolve({ code: typeof (err as any).code === "number" ? (err as any).code : 1, out: err.message });
                    return;
                  }
                  resolve({ code: err ? 1 : 0, out: combined || "(لا يوجد مخرج)" });
                }
              );
            });
            return res.json({ exitCode: cliResult.code, output: cliResult.out });
          } catch (cliErr: any) {
            return res.json({ exitCode: 1, output: cliErr?.message || "تعذر تشغيل أداة opencode CLI." });
          }
        }
        return res.status(503).json({ error: "أداة opencode CLI غير متوفرة حالياً في البيئة." });
      }

      // If connected to real external `opencode serve`, forward to official `/api/shell` or `/shell` when safe
      if (externalServerUrl && (serverMode === "external-opencode-serve" || serverMode === "managed-opencode-serve")) {
        try {
          const prefix = externalApiVersion === "v2" ? "/api" : "";
          const shellEp = externalApiVersion === "v2"
            ? `${externalServerUrl}${prefix}/shell`
            : `${externalServerUrl}/session/${encodeURIComponent(ses.remoteSessionId || ses.id)}/shell`;
          const shRes = await fetch(shellEp, {
            method: "POST",
            headers: getServerAuthHeaders({ "Content-Type": "application/json" }),
            body: JSON.stringify({ command, agent: ses.agent }),
          });
          if (shRes.ok) {
            const shData = await shRes.json().catch(() => ({}));
            const textOut = typeof shData?.output === "string"
              ? shData.output
              : typeof shData?.stdout === "string"
                ? `${shData.stdout}${shData.stderr || ""}`
                : JSON.stringify(shData, null, 2);
            return res.json({ exitCode: shData?.exitCode ?? 0, output: textOut || "(تم التنفيذ)" });
          }
        } catch {
          // fallback to local check below
        }
      }

      // Local Loopback Shell Execution (Termux / Ubuntu `root@localhost` / desktop localhost ONLY)
      if (!isLoopbackRequest(req)) {
        return res.status(403).json({
          error:
            "تنفيذ أوامر النظام الحرة مقيد بالتشغيل المحلي على جهازك (Termux / Ubuntu localhost). في وضع السحابة استخدم /status و /tools و /agents و /models أو opencode --version و opencode models.",
        });
      }

      const execId = createOpenCodeId("term");
      const runInBackground = req.body?.background === true;
      const shellBin = fs.existsSync("/data/data/com.termux/files/usr/bin/bash")
        ? "/data/data/com.termux/files/usr/bin/bash"
        : fs.existsSync("/bin/bash")
          ? "/bin/bash"
          : "/bin/sh";

      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.setHeader("X-Accel-Buffering", "no");
      res.flushHeaders?.();

      const child = spawn(shellBin, ["-lc", command], {
        cwd: process.cwd(),
        env: { ...process.env, TERM: "xterm-256color" },
        stdio: ["ignore", "pipe", "pipe"],
      });
      activeTerminals.set(execId, child);
      res.write(`data: ${JSON.stringify({ type: "start", execId, pid: child.pid, cwd: process.cwd() })}\n\n`);

      const sendOut = (stream: "stdout" | "stderr", chunk: Buffer) => {
        const text = chunk.toString("utf8");
        emitBusEvent("pty.output", { execId, stream, text });
        if (!res.writableEnded) {
          res.write(`data: ${JSON.stringify({ type: stream, text })}\n\n`);
        }
      };

      child.stdout?.on("data", (d) => sendOut("stdout", d));
      child.stderr?.on("data", (d) => sendOut("stderr", d));

      child.once("close", (code) => {
        activeTerminals.delete(execId);
        emitBusEvent("pty.exited", { execId, exitCode: code ?? 0 });
        if (!res.writableEnded) {
          res.write(`data: ${JSON.stringify({ type: "exit", exitCode: code ?? 0 })}\n\n`);
          res.end();
        }
      });

      res.on("close", () => {
        if (!res.writableEnded && activeTerminals.has(execId)) {
          if (runInBackground) {
            emitBusEvent("pty.backgrounded", { execId });
            return;
          }
          try {
            child.kill("SIGTERM");
          } catch {
            // ignore
          }
          activeTerminals.delete(execId);
        }
      });
    });

    app.post("/api/opencode/terminal/kill", (req, res) => {
      const execId = String(req.body?.execId || "");
      const proc = activeTerminals.get(execId);
      if (proc) {
        try {
          proc.kill("SIGTERM");
        } catch {
          // ignore
        }
        activeTerminals.delete(execId);
      }
      res.json({ ok: true });
    });

    // 7. Embedded OpenCode V2-compatible Mirror Endpoints (so embedded serverUrl is 100% live!)
    app.get(["/api/opencode/runtime", "/api/opencode/runtime/api/info"], async (_req, res) => {
      const ses = ensureDefaultSession();
      res.json({
        name: "opencode-embedded",
        version: "2.4.2-compat",
        mode: serverMode,
        directory: process.cwd(),
        activeSessionId: ses.id,
      });
    });

    app.get("/api/opencode/runtime/api/agent", (_req, res) => {
      res.json(remoteAgentsCache.length > 0 ? remoteAgentsCache : DEFAULT_AGENTS);
    });

    app.get("/api/opencode/runtime/api/session", (_req, res) => {
      res.json(
        Array.from(sessions.values()).map((s) => ({
          id: s.id,
          title: s.title,
          directory: s.directory,
          time: { created: s.createdAt, updated: s.updatedAt },
        }))
      );
    });
  }

  return {
    bootConcurrentServer,
    registerRoutes,
    stopManagedProcess,
    getSessionUrl,
    getBaseServerUrl,
    getServerStatus: buildServerStatusPayload,
  };
}
