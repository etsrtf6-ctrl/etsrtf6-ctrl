export type DeviceActionKind =
  | 'device_pick_folder'
  | 'device_list_files'
  | 'device_read_file'
  | 'device_write_file'
  | 'device_edit_file'
  | 'device_search_files'
  | 'device_read_clipboard'
  | 'device_write_clipboard'
  | 'device_get_location'
  | 'device_get_info'
  | 'device_list_media';

export type PermissionReplyDecision = 'once' | 'always' | 'reject';

export interface UnifiedPermissionRequest {
  id: string;
  source: 'opencode' | 'device';
  sessionID?: string;
  providerName?: string;
  modelName?: string;
  permission: string;
  title: string;
  patterns: string[];
  action?: DeviceActionKind;
  metadata?: Record<string, any>;
  createdAt: number;
  status: 'pending' | 'approved' | 'rejected';
}

export interface DeviceActionResult {
  ok: boolean;
  action: DeviceActionKind;
  output: string;
  denied?: boolean;
  data?: any;
}

const ALWAYS_STORAGE_KEY = 'midad_device_always_permissions_v1';

const ACTION_LABELS: Record<DeviceActionKind, string> = {
  device_pick_folder: 'اختيار مجلد من جهاز المستخدم',
  device_list_files: 'استعراض ملفات ومجلدات جهاز المستخدم',
  device_read_file: 'قراءة ملف من جهاز المستخدم',
  device_write_file: 'كتابة أو إنشاء ملف على جهاز المستخدم',
  device_edit_file: 'تعديل ملف على جهاز المستخدم',
  device_search_files: 'البحث داخل ملفات جهاز المستخدم',
  device_read_clipboard: 'قراءة الحافظة (Clipboard) من الجهاز',
  device_write_clipboard: 'النسخ إلى حافظة الجهاز',
  device_get_location: 'الحصول على الموقع الجغرافي للجهاز',
  device_get_info: 'قراءة معلومات النظام والعتاد للجهاز',
  device_list_media: 'التحقق من أجهزة الصوت والكاميرا المتصلة',
};

const FILE_ACTIONS = new Set<DeviceActionKind>([
  'device_pick_folder',
  'device_list_files',
  'device_read_file',
  'device_write_file',
  'device_edit_file',
  'device_search_files',
]);

// Runtime state in browser memory
let connectedDirectoryHandle: any | null = null;
let fallbackFilesMap: Map<string, File> | null = null;
let connectedFolderName: string | null = null;

const pendingDeviceRequests = new Map<
  string,
  {
    req: UnifiedPermissionRequest;
    resolve: (decision: PermissionReplyDecision) => void;
    gestureError?: string;
  }
>();

type StoreListener = () => void;
const listeners = new Set<StoreListener>();

const notifyListeners = () => {
  for (const l of listeners) {
    try {
      l();
    } catch {
      // ignore listener error
    }
  }
};

export const subscribeDeviceAccess = (listener: StoreListener): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const getAlwaysPermissions = (): string[] => {
  try {
    const raw = localStorage.getItem(ALWAYS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
};

const saveAlwaysPermissions = (items: string[]) => {
  try {
    localStorage.setItem(ALWAYS_STORAGE_KEY, JSON.stringify(Array.from(new Set(items))));
  } catch {
    // ignore storage errors
  }
  notifyListeners();
};

export const hasAlwaysPermission = (permKey: string): boolean => {
  if (!permKey) return false;
  const list = getAlwaysPermissions();
  return list.includes(permKey) || list.includes('*');
};

export const grantAlwaysPermission = (permKey: string) => {
  if (!permKey) return;
  const current = getAlwaysPermissions();
  if (!current.includes(permKey)) {
    saveAlwaysPermissions([...current, permKey]);
  }
};

export const revokeAlwaysPermission = (permKey: string) => {
  saveAlwaysPermissions(getAlwaysPermissions().filter((p) => p !== permKey));
};

export const clearAllAlwaysPermissions = () => {
  saveAlwaysPermissions([]);
};

export const getConnectedDeviceFolder = () => ({
  connected: Boolean(connectedDirectoryHandle || (fallbackFilesMap && fallbackFilesMap.size > 0)),
  name: connectedFolderName,
  writable: Boolean(connectedDirectoryHandle),
  fileCount: fallbackFilesMap ? fallbackFilesMap.size : undefined,
});

export const disconnectDeviceFolder = () => {
  connectedDirectoryHandle = null;
  fallbackFilesMap = null;
  connectedFolderName = null;
  notifyListeners();
};

export const getPendingDevicePermissions = (): UnifiedPermissionRequest[] =>
  Array.from(pendingDeviceRequests.values())
    .map((entry) => entry.req)
    .filter((r) => r.status === 'pending')
    .sort((a, b) => b.createdAt - a.createdAt);

/**
 * Prompts the user via native File System Access API (`showDirectoryPicker`)
 * or falls back cleanly to `<input type="file" webkitdirectory multiple>`.
 * MUST be invoked directly within a user-click event stack so browser permits picker.
 */
export const pickDeviceFolderFromUserGesture = async (mode: 'read' | 'readwrite' = 'readwrite'): Promise<{
  ok: boolean;
  folderName?: string;
  writable: boolean;
  error?: string;
}> => {
  const win = window as any;
  if (typeof win.showDirectoryPicker === 'function') {
    try {
      const handle = await win.showDirectoryPicker({ mode });
      connectedDirectoryHandle = handle;
      fallbackFilesMap = null;
      connectedFolderName = handle?.name || 'مجلد الجهاز';
      notifyListeners();
      return { ok: true, folderName: connectedFolderName || 'مجلد الجهاز', writable: true };
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return { ok: false, writable: false, error: 'ألغى المستخدم اختيار المجلد.' };
      }
      // SecurityError inside sandboxed iframe -> fall through to webkitdirectory input
    }
  }

  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    (input as any).webkitdirectory = true;
    input.style.position = 'fixed';
    input.style.left = '-9999px';
    document.body.appendChild(input);

    let settled = false;
    const cleanup = () => {
      try {
        input.remove();
      } catch {
        // ignore
      }
    };

    input.onchange = () => {
      settled = true;
      const files = Array.from(input.files || []);
      cleanup();
      if (files.length === 0) {
        resolve({ ok: false, writable: false, error: 'لم يتم اختيار أي ملفات من الجهاز.' });
        return;
      }
      const map = new Map<string, File>();
      let rootName = 'مجلد الجهاز';
      for (const f of files) {
        const rel = ((f as any).webkitRelativePath || f.name).replace(/\\/g, '/');
        if (rel.includes('/')) {
          rootName = rel.split('/')[0];
        }
        const cleanRel = rel.includes('/') ? rel.split('/').slice(1).join('/') : rel;
        map.set(cleanRel || f.name, f);
      }
      connectedDirectoryHandle = null;
      fallbackFilesMap = map;
      connectedFolderName = rootName;
      notifyListeners();
      resolve({ ok: true, folderName: rootName, writable: false });
    };

    const onFocusBack = () => {
      setTimeout(() => {
        if (!settled) {
          settled = true;
          cleanup();
          resolve({ ok: false, writable: false, error: 'لم يتم تحديد مجلد من الجهاز.' });
        }
        window.removeEventListener('focus', onFocusBack);
      }, 450);
    };
    window.addEventListener('focus', onFocusBack, { once: true });
    input.click();
  });
};

const normalizeRelPath = (rawPath: string): string[] => {
  return String(rawPath || '')
    .replace(/\\/g, '/')
    .split('/')
    .map((seg) => seg.trim())
    .filter((seg) => seg && seg !== '.' && seg !== '..');
};

async function getSubDirHandle(root: any, segments: string[], create = false): Promise<any> {
  let curr = root;
  for (const seg of segments) {
    curr = await curr.getDirectoryHandle(seg, { create });
  }
  return curr;
}

async function listDirectoryHandleRecursive(dirHandle: any, prefix = '', depth = 0, out: string[] = []): Promise<string[]> {
  if (depth > 3 || out.length >= 250) return out;
  for await (const [name, entry] of dirHandle.entries()) {
    if (name === '.git' || name === 'node_modules' || name === '.next' || name === 'dist') continue;
    const rel = prefix ? `${prefix}/${name}` : name;
    if (entry.kind === 'directory') {
      out.push(`[DIR] ${rel}`);
      if (depth < 2) {
        await listDirectoryHandleRecursive(entry, rel, depth + 1, out);
      }
    } else {
      out.push(`[FILE] ${rel}`);
    }
    if (out.length >= 250) break;
  }
  return out;
}

async function resolveFileHandle(root: any, relPath: string, create = false): Promise<any> {
  const parts = normalizeRelPath(relPath);
  if (parts.length === 0) throw new Error('مسار الملف فارغ.');
  const fileName = parts.pop()!;
  const parent = await getSubDirHandle(root, parts, create);
  return parent.getFileHandle(fileName, { create });
}

export const executeAuthorizedDeviceAction = async (
  action: DeviceActionKind,
  args: Record<string, any> = {}
): Promise<DeviceActionResult> => {
  try {
    if (action === 'device_pick_folder') {
      if (connectedDirectoryHandle || fallbackFilesMap) {
        return {
          ok: true,
          action,
          output: `تم ربط مجلد الجهاز "${connectedFolderName || 'مجلد الجهاز'}" بنجاح (${connectedDirectoryHandle ? 'وضع القراءة والتعديل المباشر' : 'وضع القراءة فقط'}).`,
        };
      }
      return { ok: false, action, output: 'لم يتم ربط مجلد من الجهاز بعد.' };
    }

    if (action === 'device_list_files') {
      const targetSub = String(args.path || args.dir || '').trim();
      if (connectedDirectoryHandle) {
        const segs = normalizeRelPath(targetSub);
        const targetDir = segs.length > 0 ? await getSubDirHandle(connectedDirectoryHandle, segs, false) : connectedDirectoryHandle;
        const entries = await listDirectoryHandleRecursive(targetDir, segs.join('/'), 0, []);
        return {
          ok: true,
          action,
          output: `محتويات مجلد الجهاز "${connectedFolderName}"${targetSub ? ` (${targetSub})` : ''}:\n${entries.join('\n') || 'المجلد فارغ.'}`,
          data: { folder: connectedFolderName, entries },
        };
      }
      if (fallbackFilesMap) {
        const cleanPrefix = normalizeRelPath(targetSub).join('/');
        const entries = Array.from(fallbackFilesMap.keys())
          .filter((k) => !cleanPrefix || k.startsWith(cleanPrefix + '/') || k === cleanPrefix)
          .slice(0, 250)
          .map((k) => `[FILE] ${k}`);
        return {
          ok: true,
          action,
          output: `ملفات مجلد الجهاز "${connectedFolderName}":\n${entries.join('\n') || 'لا توجد ملفات مطابقة.'}`,
        };
      }
      return { ok: false, action, output: 'لم يحدد المستخدم مجلداً على الجهاز.' };
    }

    if (action === 'device_read_file') {
      const relPath = String(args.path || args.filePath || '').trim();
      if (!relPath) return { ok: false, action, output: 'يرجى تحديد مسار الملف المطلوب قراءته.' };
      if (connectedDirectoryHandle) {
        const fh = await resolveFileHandle(connectedDirectoryHandle, relPath, false);
        const file: File = await fh.getFile();
        if (file.size > 4_000_000) {
          const sliceTxt = await file.slice(0, 500_000).text();
          return {
            ok: true,
            action,
            output: `قراءة أولية للملف "${relPath}" (${file.size} بايت):\n\n${sliceTxt}\n\n... [تم عرض أول 500KB لكون الملف كبيراً]`,
          };
        }
        const text = await file.text();
        return { ok: true, action, output: `محتوى الملف "${relPath}" (${file.size} بايت):\n\n${text}` };
      }
      if (fallbackFilesMap) {
        const norm = normalizeRelPath(relPath).join('/');
        const matchedKey = fallbackFilesMap.has(norm)
          ? norm
          : Array.from(fallbackFilesMap.keys()).find((k) => k === relPath || k.endsWith('/' + norm));
        if (!matchedKey) return { ok: false, action, output: `الملف غير موجود: ${relPath}` };
        const file = fallbackFilesMap.get(matchedKey)!;
        const text = await file.text();
        return { ok: true, action, output: `محتوى الملف "${matchedKey}":\n\n${text}` };
      }
      return { ok: false, action, output: 'لا يوجد مجلد مرتبط من الجهاز.' };
    }

    if (action === 'device_write_file') {
      const relPath = String(args.path || args.filePath || '').trim();
      const content = String(args.content ?? '');
      if (!relPath) return { ok: false, action, output: 'مسار الملف مطلوب للكتابة.' };
      if (!connectedDirectoryHandle) {
        return {
          ok: false,
          action,
          output: 'المجلد المختار في وضع القراءة فقط (يُرجى منح إذن القراءة والكتابة عبر متصفح يدعم showDirectoryPicker مثل Chrome أو Edge على الجهاز).',
        };
      }
      const fh = await resolveFileHandle(connectedDirectoryHandle, relPath, true);
      const writable = await fh.createWritable();
      await writable.write(content);
      await writable.close();
      return {
        ok: true,
        action,
        output: `تم إنشاء/حفظ الملف "${relPath}" مباشرة على جهاز المستخدم (${content.length} حرف).`,
      };
    }

    if (action === 'device_edit_file') {
      const relPath = String(args.path || args.filePath || '').trim();
      const targetContent = String(args.targetContent ?? '');
      const replacementContent = String(args.replacementContent ?? '');
      if (!relPath || !targetContent) {
        return { ok: false, action, output: 'مسار الملف والنص المستهدف (targetContent) مطلوبان للتعديل.' };
      }
      if (!connectedDirectoryHandle) {
        return { ok: false, action, output: 'وضع القراءة والكتابة المباشر للمجلد غير متاح حالياً في هذا المجلد.' };
      }
      const fh = await resolveFileHandle(connectedDirectoryHandle, relPath, false);
      const file: File = await fh.getFile();
      const currentText = await file.text();
      if (!currentText.includes(targetContent)) {
        return { ok: false, action, output: `لم يُعثر على النص المستهدف داخل "${relPath}".` };
      }
      const updatedText = currentText.replace(targetContent, replacementContent);
      const writable = await fh.createWritable();
      await writable.write(updatedText);
      await writable.close();
      return { ok: true, action, output: `تم تعديل وحفظ الملف "${relPath}" على جهاز المستخدم بنجاح.` };
    }

    if (action === 'device_search_files') {
      const pattern = String(args.pattern || args.query || '').trim().toLowerCase();
      if (!pattern) return { ok: false, action, output: 'نص البحث مطلوب.' };
      const hits: string[] = [];
      if (connectedDirectoryHandle) {
        const walkSearch = async (dirHandle: any, prefix = '', depth = 0) => {
          if (depth > 3 || hits.length >= 60) return;
          for await (const [name, entry] of dirHandle.entries()) {
            if (name === '.git' || name === 'node_modules' || name === 'dist') continue;
            const rel = prefix ? `${prefix}/${name}` : name;
            if (entry.kind === 'directory') {
              await walkSearch(entry, rel, depth + 1);
            } else if (/\.(ts|tsx|js|jsx|json|md|txt|css|html|py|yml|yaml|xml|csv|log)$/i.test(name)) {
              try {
                const file: File = await entry.getFile();
                if (file.size <= 500_000) {
                  const lines = (await file.text()).split('\n');
                  lines.forEach((ln, idx) => {
                    if (hits.length < 60 && ln.toLowerCase().includes(pattern)) {
                      hits.push(`${rel}:${idx + 1}: ${ln.trim().slice(0, 140)}`);
                    }
                  });
                }
              } catch {
                // ignore unreadable
              }
            }
          }
        };
        await walkSearch(connectedDirectoryHandle);
      } else if (fallbackFilesMap) {
        for (const [rel, file] of fallbackFilesMap.entries()) {
          if (hits.length >= 60) break;
          if (file.size <= 500_000 && /\.(ts|tsx|js|jsx|json|md|txt|css|html|py|yml|yaml|xml|csv|log)$/i.test(rel)) {
            const lines = (await file.text()).split('\n');
            lines.forEach((ln, idx) => {
              if (hits.length < 60 && ln.toLowerCase().includes(pattern)) {
                hits.push(`${rel}:${idx + 1}: ${ln.trim().slice(0, 140)}`);
              }
            });
          }
        }
      } else {
        return { ok: false, action, output: 'لا يوجد مجلد مرتبط من الجهاز.' };
      }
      return {
        ok: true,
        action,
        output: hits.length > 0 ? `نتائج البحث في جهاز المستخدم (${hits.length}):\n${hits.join('\n')}` : `لا توجد مطابقات لـ "${pattern}".`,
      };
    }

    if (action === 'device_read_clipboard') {
      if (!navigator.clipboard?.readText) {
        return { ok: false, action, output: 'واجهة قراءة الحافظة غير مدعومة في هذا المتصفح.' };
      }
      const txt = await navigator.clipboard.readText();
      return { ok: true, action, output: txt ? `محتوى الحافظة الحالي:\n${txt}` : 'الحافظة فارغة حالياً.' };
    }

    if (action === 'device_write_clipboard') {
      const txt = String(args.text ?? args.content ?? '');
      if (!navigator.clipboard?.writeText) {
        return { ok: false, action, output: 'واجهة الكتابة في الحافظة غير مدعومة.' };
      }
      await navigator.clipboard.writeText(txt);
      return { ok: true, action, output: `تم نسخ النص (${txt.length} حرف) إلى حافظة الجهاز بنجاح.` };
    }

    if (action === 'device_get_location') {
      if (!navigator.geolocation) {
        return { ok: false, action, output: 'خدمة تحديد الموقع غير مدعومة في هذا المتصفح.' };
      }
      const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 12000,
          maximumAge: 30000,
        });
      });
      const coords = {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        accuracyMeters: Math.round(pos.coords.accuracy),
        timestamp: new Date(pos.timestamp).toISOString(),
      };
      return {
        ok: true,
        action,
        output: `الموقع الجغرافي الفعلي للجهاز:\nخط العرض: ${coords.latitude}\nخط الطول: ${coords.longitude}\nالدقة: ~${coords.accuracyMeters} متر`,
        data: coords,
      };
    }

    if (action === 'device_get_info') {
      let batteryInfo: any = null;
      try {
        if (typeof (navigator as any).getBattery === 'function') {
          const bat = await (navigator as any).getBattery();
          batteryInfo = {
            levelPercent: Math.round((bat.level || 0) * 100),
            charging: Boolean(bat.charging),
          };
        }
      } catch {
        // optional
      }
      const conn = (navigator as any).connection;
      const info = {
        platform: navigator.platform,
        language: navigator.language,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        online: navigator.onLine,
        cpuCores: navigator.hardwareConcurrency || null,
        memoryGB: (navigator as any).deviceMemory || null,
        screen: `${window.screen.width}x${window.screen.height}`,
        colorScheme: window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
        battery: batteryInfo,
        network: conn ? { effectiveType: conn.effectiveType, downlinkMbps: conn.downlink } : null,
        connectedFolder: connectedFolderName,
        userAgent: navigator.userAgent,
      };
      return {
        ok: true,
        action,
        output: `معلومات جهاز المستخدم الحقيقية:\n${JSON.stringify(info, null, 2)}`,
        data: info,
      };
    }

    if (action === 'device_list_media') {
      if (!navigator.mediaDevices?.enumerateDevices) {
        return { ok: false, action, output: 'تعداد أجهزة الوسائط غير مدعوم في هذا المتصفح.' };
      }
      const devices = await navigator.mediaDevices.enumerateDevices();
      const summary = devices.map((d, idx) => `${idx + 1}. [${d.kind}] ${d.label || 'جهاز بدون اسم مقروء'}`);
      return {
        ok: true,
        action,
        output: summary.length > 0 ? `الأجهزة المتصلة (${summary.length}):\n${summary.join('\n')}` : 'لم يُعثر على أجهزة وسائط.',
      };
    }

    return { ok: false, action, output: `إجراء جهاز غير معروف: ${action}` };
  } catch (err: any) {
    return {
      ok: false,
      action,
      output: `تعذر تنفيذ إجراء الجهاز (${action}): ${err?.message || String(err)}`,
    };
  }
};

/**
 * Call synchronously inside user click handler of سماح / دائماً BEFORE resolving promises,
 * so browser File System Access API sees an active user gesture!
 */
export const prepareGestureForDevicePermission = async (
  action: DeviceActionKind | undefined,
  decision: PermissionReplyDecision
): Promise<{ ok: boolean; error?: string }> => {
  if (decision === 'reject') return { ok: true };
  if (action && FILE_ACTIONS.has(action) && !connectedDirectoryHandle && !fallbackFilesMap) {
    const mode = action === 'device_write_file' || action === 'device_edit_file' ? 'readwrite' : 'readwrite';
    const picked = await pickDeviceFolderFromUserGesture(mode);
    return { ok: picked.ok, error: picked.error };
  }
  return { ok: true };
};

export const resolveDevicePermissionRequest = (requestId: string, decision: PermissionReplyDecision) => {
  const entry = pendingDeviceRequests.get(requestId);
  if (!entry) return;
  entry.req.status = decision === 'reject' ? 'rejected' : 'approved';
  if (decision === 'always') {
    grantAlwaysPermission(entry.req.permission);
  }
  pendingDeviceRequests.delete(requestId);
  notifyListeners();
  entry.resolve(decision);
};

export const requestAndExecuteDeviceAction = async (params: {
  providerName?: string;
  modelName?: string;
  sessionID?: string;
  action: DeviceActionKind;
  args?: Record<string, any>;
  reason?: string;
  signal?: AbortSignal;
}): Promise<DeviceActionResult> => {
  const { action, args = {}, reason, providerName, modelName, sessionID, signal } = params;
  const permKey = action;
  const needsFolderPick = FILE_ACTIONS.has(action) && !connectedDirectoryHandle && !fallbackFilesMap;

  if (hasAlwaysPermission(permKey) && !needsFolderPick) {
    return executeAuthorizedDeviceAction(action, args);
  }

  const reqId = `devperm_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const targetDetail = args.path || args.filePath || args.pattern || args.text?.slice(0, 80) || reason || ACTION_LABELS[action];

  const req: UnifiedPermissionRequest = {
    id: reqId,
    source: 'device',
    sessionID,
    providerName: providerName || 'المساعد الذكي',
    modelName,
    permission: permKey,
    title: ACTION_LABELS[action] || action,
    patterns: [String(targetDetail)],
    action,
    metadata: { args, reason },
    createdAt: Date.now(),
    status: 'pending',
  };

  const decision = await new Promise<PermissionReplyDecision>((resolve) => {
    pendingDeviceRequests.set(reqId, { req, resolve });
    notifyListeners();

    if (signal) {
      const onAbort = () => {
        if (pendingDeviceRequests.has(reqId)) {
          pendingDeviceRequests.delete(reqId);
          notifyListeners();
          resolve('reject');
        }
      };
      if (signal.aborted) onAbort();
      else signal.addEventListener('abort', onAbort, { once: true });
    }
  });

  if (decision === 'reject') {
    return {
      ok: false,
      denied: true,
      action,
      output: 'رفض المستخدم منح الإذن للوصول إلى جهازه. احترم قراره ولا تكرر المحاولة بدون طلبه.',
    };
  }

  return executeAuthorizedDeviceAction(action, args);
};

export interface ParsedDeviceActionCall {
  raw: string;
  action: DeviceActionKind;
  args: Record<string, any>;
  reason?: string;
}

const VALID_ACTIONS = new Set<string>([
  'device_pick_folder',
  'device_list_files',
  'device_read_file',
  'device_write_file',
  'device_edit_file',
  'device_search_files',
  'device_read_clipboard',
  'device_write_clipboard',
  'device_get_location',
  'device_get_info',
  'device_list_media',
]);

export const extractDeviceActionCalls = (content: string): ParsedDeviceActionCall[] => {
  if (!content) return [];
  const calls: ParsedDeviceActionCall[] = [];
  const regex = /\[?\[DEVICE_ACTION:\s*(\{[\s\S]*?\})\s*\]\]?/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(content)) !== null) {
    try {
      const obj = JSON.parse(match[1]);
      const act = String(obj?.action || '').trim();
      if (VALID_ACTIONS.has(act)) {
        const { action: _a, reason, ...rest } = obj;
        calls.push({
          raw: match[0],
          action: act as DeviceActionKind,
          args: rest,
          reason: typeof reason === 'string' ? reason : undefined,
        });
      }
    } catch {
      // ignore malformed json action
    }
  }
  return calls;
};

export const stripDeviceActionCalls = (content: string): string => {
  if (!content) return '';
  return content.replace(/\[?\[DEVICE_ACTION:\s*\{[\s\S]*?\}\s*\]\]?/g, '').trim();
};

export const DEVICE_ACCESS_SYSTEM_INSTRUCTION = `
قدرة الوصول المصرّح به لجهاز المستخدم (بعد موافقة المستخدم الصريحة عبر أزرار سماح / دائماً / رفض):
- إذا طلب المستخدم منك قراءة أو استعراض أو البحث أو إنشاء أو تعديل ملفات أو مجلد على جهازه، أو قراءة/نسخ الحافظة، أو معرفة موقعه الجغرافي أو معلومات جهازه وعتاده، فلا تقل "لا أستطيع الوصول لجهازك".
- بدلاً من ذلك، استدعِ أداة الجهاز عبر كتابة أمر بصيغة JSON دقيقة كما يلي (يمكنك استدعاء أكثر من إجراء في خطوات متتالية):
[[DEVICE_ACTION:{"action":"اسم_الاجراء","path":"المسار_ان_وجد","reason":"سبب الطلب للمستخدم"}]]

الإجراءات المتاحة:
- "device_list_files": لعرض ملفات ومجلدات المجلد الذي يختاره المستخدم (معامل اختياري: "path").
- "device_read_file": لقراءة ملف من جهاز المستخدم (معامل: "path").
- "device_write_file": لإنشاء أو حفظ ملف جديد أو معدّل على جهاز المستخدم (معاملات: "path", "content").
- "device_edit_file": لتعديل جزء من ملف على جهاز المستخدم (معاملات: "path", "targetContent", "replacementContent").
- "device_search_files": للبحث عن نص داخل ملفات مجلد الجهاز (معامل: "pattern").
- "device_read_clipboard": لقراءة النص الموجود في حافظة الجهاز.
- "device_write_clipboard": لنسخ نص إلى حافظة الجهاز (معامل: "text").
- "device_get_location": لقراءة الموقع الجغرافي للجهاز.
- "device_get_info": لقراءة مواصفات الجهاز (النظام، الشاشة، البطارية، الشبكة، المعالج).
- "device_list_media": لعرض أجهزة الصوت والكاميرا المتصلة.

عند إخراج [[DEVICE_ACTION:{...}]] سيقوم التطبيق بإظهار أزرار (سماح / دائماً / رفض) للمستخدم فوراً، وإذا سمح فستصلك النتيجة الحقيقية تلقائياً لإكمال إجابتك!
`.trim();
