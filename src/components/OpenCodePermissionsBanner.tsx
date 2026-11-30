import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import {
  ShieldAlert,
  Check,
  CheckCheck,
  X,
  Terminal,
  Laptop,
  FolderOpen,
  RotateCcw,
} from 'lucide-react';
import {
  OpenCodePermissionItem,
  listOpenCodePermissions,
  replyOpenCodePermission,
} from '../services/aiService';
import {
  DeviceActionKind,
  UnifiedPermissionRequest,
  clearAllAlwaysPermissions,
  disconnectDeviceFolder,
  executeAuthorizedDeviceAction,
  getAlwaysPermissions,
  getConnectedDeviceFolder,
  getPendingDevicePermissions,
  grantAlwaysPermission,
  hasAlwaysPermission,
  pickDeviceFolderFromUserGesture,
  prepareGestureForDevicePermission,
  resolveDevicePermissionRequest,
  subscribeDeviceAccess,
} from '../services/deviceAccessService';

interface OpenCodePermissionsBannerProps {
  sessionId?: string;
  compact?: boolean;
  dark?: boolean;
  className?: string;
  externalPermissions?: OpenCodePermissionItem[];
  showDeviceStrip?: boolean;
  onReplied?: (requestId: string, reply: 'once' | 'always' | 'reject') => void;
}

const VALID_DEVICE_ACTIONS = new Set<string>([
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

const FILE_DEVICE_ACTIONS = new Set<string>([
  'device_pick_folder',
  'device_list_files',
  'device_read_file',
  'device_write_file',
  'device_edit_file',
  'device_search_files',
]);

const PERMISSION_TITLES_AR: Record<string, string> = {
  read: 'قراءة ملف من المشروع',
  list: 'استعراض مجلد المشروع',
  grep: 'البحث داخل ملفات المشروع',
  write_to_file: 'كتابة أو إنشاء ملف في المشروع',
  replace_file_content: 'تعديل محتوى ملف في المشروع',
  bash: 'تنفيذ أمر على جهاز المستخدم / الطرفية',
  webfetch: 'جلب محتوى رابط خارجي',
  device_pick_folder: 'اختيار مجلد من جهاز المستخدم',
  device_list_files: 'استعراض ملفات مجلد على جهاز المستخدم',
  device_read_file: 'قراءة ملف من جهاز المستخدم',
  device_write_file: 'كتابة ملف على جهاز المستخدم',
  device_edit_file: 'تعديل ملف على جهاز المستخدم',
  device_search_files: 'البحث داخل ملفات جهاز المستخدم',
  device_read_clipboard: 'قراءة الحافظة من جهاز المستخدم',
  device_write_clipboard: 'الكتابة إلى حافظة جهاز المستخدم',
  device_get_location: 'الوصول للموقع الجغرافي للجهاز',
  device_get_info: 'قراءة مواصفات ومعلومات الجهاز',
  device_list_media: 'التحقق من أجهزة الصوت والكاميرا',
};

function normalizeOpenCodePermission(p: OpenCodePermissionItem): UnifiedPermissionRequest {
  const meta = p.metadata || {};
  const actionRaw = typeof meta.action === 'string' ? meta.action : p.permission;
  const action = VALID_DEVICE_ACTIONS.has(actionRaw) ? (actionRaw as DeviceActionKind) : undefined;
  const modelName = typeof meta.model === 'string' ? meta.model : undefined;
  const agentName = typeof meta.agent === 'string' ? meta.agent : undefined;

  return {
    id: p.id,
    source: 'opencode',
    sessionID: p.sessionID,
    providerName: agentName ? `OpenCode (@${agentName})` : 'OpenCode',
    modelName,
    permission: p.permission,
    title: PERMISSION_TITLES_AR[actionRaw] || PERMISSION_TITLES_AR[p.permission] || `إذن: ${p.permission}`,
    patterns: Array.isArray(p.patterns) ? p.patterns : [],
    action,
    metadata: meta,
    createdAt: p.createdAt,
    status: p.status,
  };
}

export const OpenCodePermissionsBanner: React.FC<OpenCodePermissionsBannerProps> = ({
  sessionId,
  compact = false,
  dark = false,
  className = '',
  externalPermissions,
  showDeviceStrip = false,
  onReplied,
}) => {
  const [serverPermissions, setServerPermissions] = useState<OpenCodePermissionItem[]>([]);
  const [devicePermissions, setDevicePermissions] = useState<UnifiedPermissionRequest[]>(() =>
    getPendingDevicePermissions()
  );
  const [connectedFolder, setConnectedFolder] = useState(() => getConnectedDeviceFolder());
  const [alwaysList, setAlwaysList] = useState<string[]>(() => getAlwaysPermissions());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const autoProcessingIdsRef = useRef<Set<string>>(new Set());

  const syncDeviceState = useCallback(() => {
    setDevicePermissions(getPendingDevicePermissions());
    setConnectedFolder(getConnectedDeviceFolder());
    setAlwaysList(getAlwaysPermissions());
  }, []);

  const loadServerPermissions = useCallback(async () => {
    try {
      const list = await listOpenCodePermissions();
      setServerPermissions(list.filter((p) => p.status === 'pending'));
    } catch {
      // ignore silent poll error
    }
  }, []);

  useEffect(() => {
    syncDeviceState();
    return subscribeDeviceAccess(syncDeviceState);
  }, [syncDeviceState]);

  useEffect(() => {
    void loadServerPermissions();
    let es: EventSource | null = null;
    try {
      es = new EventSource('/api/opencode/events', { withCredentials: true });
      es.onmessage = (msg) => {
        try {
          const ev = JSON.parse(msg.data);
          if (ev.type === 'permission.asked' && ev.properties?.permission) {
            const p = ev.properties.permission as OpenCodePermissionItem;
            if (p.status === 'pending') {
              setServerPermissions((prev) => (prev.some((x) => x.id === p.id) ? prev : [p, ...prev]));
            }
          } else if (ev.type === 'permission.replied' && ev.properties?.requestID) {
            const rid = String(ev.properties.requestID);
            setServerPermissions((prev) => prev.filter((x) => x.id !== rid));
          }
        } catch {
          // ignore
        }
      };
    } catch {
      // ignore SSE setup failure
    }
    const timer = window.setInterval(() => {
      void loadServerPermissions();
    }, 5000);
    return () => {
      if (es) es.close();
      window.clearInterval(timer);
    };
  }, [loadServerPermissions]);

  const mergedPermissions = useMemo(() => {
    const map = new Map<string, UnifiedPermissionRequest>();

    for (const dp of devicePermissions) {
      if (dp.status === 'pending') {
        map.set(dp.id, dp);
      }
    }

    for (const sp of serverPermissions) {
      if (sp.status === 'pending') {
        map.set(sp.id, normalizeOpenCodePermission(sp));
      }
    }

    if (Array.isArray(externalPermissions)) {
      for (const ep of externalPermissions) {
        if (ep?.id && ep.status === 'pending' && !map.has(ep.id)) {
          map.set(ep.id, normalizeOpenCodePermission(ep));
        }
      }
    }

    const arr = Array.from(map.values()).sort((a, b) => b.createdAt - a.createdAt);
    return sessionId ? arr.filter((p) => !p.sessionID || p.sessionID === sessionId) : arr;
  }, [devicePermissions, serverPermissions, externalPermissions, sessionId]);

  // Auto-execute OpenCode browser device bridge requests ONLY when user already granted "always"
  // and (for file actions) already linked a device folder in this session.
  useEffect(() => {
    for (const perm of mergedPermissions) {
      if (
        perm.source === 'opencode' &&
        perm.metadata?.isDeviceBridge &&
        perm.action &&
        !autoProcessingIdsRef.current.has(perm.id)
      ) {
        const needsFolder = FILE_DEVICE_ACTIONS.has(perm.action) && !connectedFolder.connected;
        if (!needsFolder && hasAlwaysPermission(perm.action)) {
          autoProcessingIdsRef.current.add(perm.id);
          void (async () => {
            try {
              const devRes = await executeAuthorizedDeviceAction(perm.action!, perm.metadata?.args || {});
              await replyOpenCodePermission(perm.id, 'always', devRes);
              setServerPermissions((prev) => prev.filter((x) => x.id !== perm.id));
              onReplied?.(perm.id, 'always');
            } catch {
              autoProcessingIdsRef.current.delete(perm.id);
            }
          })();
        }
      }
    }
  }, [mergedPermissions, connectedFolder.connected, onReplied]);

  const handleDecision = async (perm: UnifiedPermissionRequest, reply: 'once' | 'always' | 'reject') => {
    setErrorMsg(null);
    setBusyId(perm.id);
    try {
      // Trigger browser directory picker immediately while inside user click gesture
      if (reply !== 'reject' && perm.action) {
        const prep = await prepareGestureForDevicePermission(perm.action, reply);
        if (!prep.ok && FILE_DEVICE_ACTIONS.has(perm.action)) {
          setErrorMsg(prep.error || 'يرجى تحديد مجلد من جهازك لإتمام السماح.');
          setBusyId(null);
          return;
        }
      }

      if (perm.source === 'device') {
        resolveDevicePermissionRequest(perm.id, reply);
        onReplied?.(perm.id, reply);
        return;
      }

      // OpenCode server permission (standard workspace tool OR browser device bridge)
      let deviceResult: any = undefined;
      if (perm.metadata?.isDeviceBridge && perm.action) {
        if (reply === 'reject') {
          deviceResult = {
            ok: false,
            denied: true,
            action: perm.action,
            output: 'رفض المستخدم منح الإذن بالوصول إلى جهازه (reject).',
          };
        } else {
          if (reply === 'always') {
            grantAlwaysPermission(perm.action);
          }
          deviceResult = await executeAuthorizedDeviceAction(perm.action, perm.metadata?.args || {});
        }
      }

      await replyOpenCodePermission(perm.id, reply, deviceResult);
      setServerPermissions((prev) => prev.filter((p) => p.id !== perm.id));
      onReplied?.(perm.id, reply);
    } catch (err: any) {
      setErrorMsg(err?.message || 'تعذر إرسال قرار الإذن، حاول مجدداً.');
    } finally {
      setBusyId(null);
    }
  };

  const hasIdleStrip = showDeviceStrip && (connectedFolder.connected || alwaysList.length > 0);
  if (mergedPermissions.length === 0 && !hasIdleStrip) return null;

  return (
    <div dir="rtl" className={`space-y-1.5 ${className}`}>
      {mergedPermissions.length > 0 && (
        <div
          className={`rounded-2xl border transition-all ${
            dark
              ? 'border-amber-500/45 bg-amber-950/90 text-amber-100 shadow-xl backdrop-blur-md'
              : 'border-amber-300 bg-amber-50/98 text-amber-950 shadow-md backdrop-blur-md'
          } ${compact ? 'p-2.5' : 'p-3.5'}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2 text-xs font-bold">
              <ShieldAlert className={`w-4 h-4 shrink-0 ${dark ? 'text-amber-300' : 'text-amber-600'}`} />
              <span>طلب إذن للوصول والتنفيذ على الجهاز</span>
              <span className="tabular-nums opacity-80">({mergedPermissions.length})</span>
            </div>
            <span className={`text-[11px] ${dark ? 'text-amber-200/80' : 'text-amber-800/85'}`}>
              لن يتم الوصول لأي ملف أو ميزة في جهازك إلا بعد موافقتك
            </span>
          </div>

          {errorMsg && (
            <div className="mb-2 px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-rose-600/15 border border-rose-500/40 text-rose-700 dark:text-rose-200">
              {errorMsg}
            </div>
          )}

          <div className="space-y-2 max-h-60 overflow-y-auto custom-scrollbar">
            {mergedPermissions.map((perm) => {
              const isBusy = busyId === perm.id;
              const isDeviceOp = perm.source === 'device' || Boolean(perm.metadata?.isDeviceBridge);
              return (
                <div
                  key={perm.id}
                  className={`rounded-xl border p-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 ${
                    dark
                      ? 'border-amber-500/30 bg-slate-900/85'
                      : 'border-amber-200 bg-white'
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap text-xs">
                      {isDeviceOp ? (
                        <Laptop className={`w-3.5 h-3.5 shrink-0 ${dark ? 'text-sky-300' : 'text-sky-700'}`} />
                      ) : (
                        <Terminal className={`w-3.5 h-3.5 shrink-0 ${dark ? 'text-amber-300' : 'text-amber-700'}`} />
                      )}
                      <span className="font-bold">{perm.title}</span>
                      <span className={`text-[11px] ${dark ? 'text-amber-200/75' : 'text-amber-800/75'}`}>
                        · {perm.providerName || 'المساعد الذكي'}
                        {perm.modelName ? ` (${perm.modelName})` : ''}
                      </span>
                    </div>

                    {Array.isArray(perm.patterns) && perm.patterns.length > 0 && (
                      <div
                        dir="auto"
                        className={`text-[11px] font-mono break-all px-2 py-1 rounded-lg ${
                          dark ? 'bg-black/45 text-amber-100/90' : 'bg-amber-50 text-amber-900'
                        }`}
                      >
                        {perm.patterns.join(' · ')}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDecision(perm, 'once')}
                      className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      <span>سماح</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDecision(perm, 'always')}
                      className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-sky-600 hover:bg-sky-500 text-white transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      <CheckCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>دائماً</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDecision(perm, 'reject')}
                      className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      <X className="w-3.5 h-3.5 shrink-0" />
                      <span>رفض</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {hasIdleStrip && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-xl border text-[11px] ${
            dark
              ? 'border-slate-800 bg-slate-900/75 text-slate-300'
              : 'border-amber-200/80 bg-white/90 text-amber-900'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <Laptop className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            {connectedFolder.connected ? (
              <span className="truncate font-medium">
                مجلد الجهاز المرتبط: <strong className="font-mono">{connectedFolder.name}</strong>
              </span>
            ) : (
              <span className="opacity-80">أذونات الجهاز الدائمة مفعّلة</span>
            )}
            {alwaysList.length > 0 && (
              <span className="opacity-75 tabular-nums">· أذونات دائمة: {alwaysList.length}</span>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void pickDeviceFolderFromUserGesture('readwrite')}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-700 dark:text-emerald-300 font-bold whitespace-nowrap shrink-0"
            >
              <FolderOpen className="w-3 h-3" />
              <span>{connectedFolder.connected ? 'تغيير المجلد' : 'ربط مجلد'}</span>
            </button>
            {connectedFolder.connected && (
              <button
                type="button"
                onClick={disconnectDeviceFolder}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-500/10 hover:bg-slate-500/20 font-bold whitespace-nowrap shrink-0"
              >
                <span>فصل</span>
              </button>
            )}
            {alwaysList.length > 0 && (
              <button
                type="button"
                onClick={clearAllAlwaysPermissions}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 font-bold whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3 h-3" />
                <span>إلغاء الدائمة</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
