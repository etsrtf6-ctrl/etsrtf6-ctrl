import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, Copy, ExternalLink, Eye, EyeOff, KeyRound, Loader2, LogIn, LogOut, RefreshCw, ShieldCheck, Terminal, Trash2, X } from 'lucide-react';
import { safeCopyToClipboard } from '../lib/utils';

interface OpenCodeQuotaState {
  responding: boolean;
  status: 'active' | 'quota_exhausted' | 'insufficient_balance' | 'auth_error' | 'error';
  model: string;
  authSource: string;
  checkedAt: number;
  httpStatus: number;
  errorType?: string | null;
  message: string;
  replyPreview?: string | null;
  retryAfterSec?: number | null;
  renewsAt: number;
  renewsAtIso: string;
}

interface OpenCodeStatusResponse {
  hasRuntimeAuth: boolean;
  hasExplicitKey: boolean;
  hasManualApiKey?: boolean;
  hasCustomBaseUrl: boolean;
  authSource: string;
  hasCli?: boolean;
  keylessFreeEnabled: boolean;
  oauthConnected: boolean;
  oauthEmail: string | null;
  oauthOrgName: string | null;
  oauthOrgId: string | null;
  quotaState?: OpenCodeQuotaState | null;
  serverUrl?: string;
  sessionUrl?: string;
}

interface PendingDeviceFlow {
  flowId: string;
  userCode: string;
  verificationUri: string;
  verificationUriComplete: string;
  interval: number;
  expiresAt: number;
}

interface OpenCodeAuthCardProps {
  compact?: boolean;
  onAuthSuccess?: () => void;
}

const OPENCODE_STATUS_EVENT = 'opencode_status_changed';

export const OpenCodeAuthCard: React.FC<OpenCodeAuthCardProps> = ({ compact = false, onAuthSuccess }) => {
  const [status, setStatus] = useState<OpenCodeStatusResponse | null>(null);
  const [isLoadingStatus, setIsLoadingStatus] = useState(true);
  const [isStarting, setIsStarting] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [flow, setFlow] = useState<PendingDeviceFlow | null>(null);
  const [remainingSec, setRemainingSec] = useState(0);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [quotaState, setQuotaState] = useState<OpenCodeQuotaState | null>(null);
  const [isVerifyingQuota, setIsVerifyingQuota] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);
  const [isSavingKey, setIsSavingKey] = useState(false);
  const [isClearingKey, setIsClearingKey] = useState(false);
  const [serverPing, setServerPing] = useState<{ connected: boolean; latencyMs: number | null; mode?: string }>({
    connected: false,
    latencyMs: null,
  });

  const pollTimerRef = useRef<number | null>(null);
  const activeFlowIdRef = useRef<string | null>(null);
  const mountedRef = useRef(true);
  const autoVerifiedRef = useRef(false);

  const clearPollTimer = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const parseJsonSafe = async <T,>(res: Response): Promise<T | null> => {
    const raw = await res.text().catch(() => '');
    if (!raw || /^\s*</.test(raw)) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  };

  const verifyQuotaNow = useCallback(async (): Promise<OpenCodeQuotaState | null> => {
    if (isVerifyingQuota) return null;
    setIsVerifyingQuota(true);
    try {
      const res = await fetch('/api/opencode/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'big-pickle' }),
      });
      if (res.ok && mountedRef.current) {
        const data = await parseJsonSafe<OpenCodeQuotaState>(res);
        if (data && typeof data.status === 'string') {
          setQuotaState(data);
          setNowTick(Date.now());
          return data;
        }
      }
      return null;
    } catch {
      return null;
    } finally {
      if (mountedRef.current) setIsVerifyingQuota(false);
    }
  }, [isVerifyingQuota]);

  const fetchStatus = useCallback(async () => {
    try {
      const t0 = performance.now();
      const [res, srvRes] = await Promise.all([
        fetch('/api/opencode/status', { cache: 'no-store' }),
        fetch('/api/opencode/server/status', { cache: 'no-store' }).catch(() => null),
      ]);
      const pingMs = Math.max(1, Math.round(performance.now() - t0));
      if (srvRes && srvRes.ok && mountedRef.current) {
        const srvData = await parseJsonSafe<{ connected?: boolean; mode?: string }>(srvRes);
        setServerPing({
          connected: Boolean(srvData?.connected),
          latencyMs: srvData?.connected ? pingMs : null,
          mode: srvData?.mode,
        });
      } else if (mountedRef.current) {
        setServerPing({ connected: false, latencyMs: null });
      }
      if (res.ok && mountedRef.current) {
        const data = await parseJsonSafe<OpenCodeStatusResponse>(res);
        if (!data || typeof data.hasRuntimeAuth !== 'boolean') return;
        setStatus(data);
        if (data.quotaState) {
          setQuotaState(data.quotaState);
        }
        const stale = !data.quotaState || Date.now() - data.quotaState.checkedAt > 120_000;
        if (!autoVerifiedRef.current && data.hasRuntimeAuth && stale) {
          autoVerifiedRef.current = true;
          verifyQuotaNow();
        }
      }
    } catch {
      if (mountedRef.current) {
        setServerPing({ connected: false, latencyMs: null });
      }
    } finally {
      if (mountedRef.current) setIsLoadingStatus(false);
    }
  }, [verifyQuotaNow]);

  useEffect(() => {
    mountedRef.current = true;
    fetchStatus();
    const handleSync = () => {
      fetchStatus();
    };
    window.addEventListener(OPENCODE_STATUS_EVENT, handleSync);
    return () => {
      mountedRef.current = false;
      clearPollTimer();
      activeFlowIdRef.current = null;
      window.removeEventListener(OPENCODE_STATUS_EVENT, handleSync);
    };
  }, [fetchStatus, clearPollTimer]);

  useEffect(() => {
    if (!quotaState?.renewsAt) return;
    const id = window.setInterval(() => {
      setNowTick(Date.now());
    }, 30_000);
    return () => window.clearInterval(id);
  }, [quotaState?.renewsAt]);

  useEffect(() => {
    if (!flow) {
      setRemainingSec(0);
      return;
    }
    const updateCountdown = () => {
      const left = Math.max(0, Math.ceil((flow.expiresAt - Date.now()) / 1000));
      setRemainingSec(left);
      if (left <= 0) {
        clearPollTimer();
        activeFlowIdRef.current = null;
        setFlow(null);
        setErrorMsg('انتهت مهلة رمز المصادقة؛ يرجى المحاولة مرة أخرى.');
      }
    };
    updateCountdown();
    const id = window.setInterval(updateCountdown, 1000);
    return () => window.clearInterval(id);
  }, [flow, clearPollTimer]);

  const schedulePoll = useCallback(
    (flowId: string, intervalSec: number) => {
      clearPollTimer();
      const delayMs = Math.max(3, intervalSec) * 1000;
      pollTimerRef.current = window.setTimeout(async () => {
        if (!mountedRef.current || activeFlowIdRef.current !== flowId) return;
        try {
          const res = await fetch('/api/opencode/oauth/poll', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ flowId }),
          });
          const data = await res.json().catch(() => ({}));
          if (!mountedRef.current || activeFlowIdRef.current !== flowId) return;

          if (data?.status === 'connected') {
            clearPollTimer();
            activeFlowIdRef.current = null;
            setFlow(null);
            setErrorMsg(null);
            setSuccessMsg(
              data.email
                ? `تم تسجيل الدخول بنجاح: ${data.email}`
                : 'تم ربط حساب OpenCode بنجاح بدون مفتاح.'
            );
            autoVerifiedRef.current = false;
            await fetchStatus();
            verifyQuotaNow();
            window.dispatchEvent(new CustomEvent(OPENCODE_STATUS_EVENT));
            onAuthSuccess?.();
            return;
          }

          if (data?.status === 'pending') {
            const nextInterval = Math.max(3, Number(data.interval) || intervalSec);
            schedulePoll(flowId, nextInterval);
            return;
          }

          clearPollTimer();
          activeFlowIdRef.current = null;
          setFlow(null);
          setErrorMsg(data?.error || 'تعذر إتمام تسجيل الدخول عبر OpenCode.');
        } catch {
          if (mountedRef.current && activeFlowIdRef.current === flowId) {
            schedulePoll(flowId, intervalSec);
          }
        }
      }, delayMs);
    },
    [clearPollTimer, fetchStatus, onAuthSuccess]
  );

  const handleStartOAuth = async () => {
    if (isStarting) return;
    setIsStarting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    clearPollTimer();

    try {
      const res = await fetch('/api/opencode/oauth/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.flowId || !data?.userCode || !data?.verificationUriComplete) {
        throw new Error(data?.error || 'تعذر بدء تسجيل الدخول بحساب OpenCode.');
      }

      const nextFlow: PendingDeviceFlow = {
        flowId: String(data.flowId),
        userCode: String(data.userCode),
        verificationUri: String(data.verificationUri || 'https://opencode.ai/console/device'),
        verificationUriComplete: String(data.verificationUriComplete),
        interval: Math.max(3, Number(data.interval) || 5),
        expiresAt: Date.now() + (Number(data.expiresIn) || 600) * 1000,
      };
      activeFlowIdRef.current = nextFlow.flowId;
      setFlow(nextFlow);
      schedulePoll(nextFlow.flowId, nextFlow.interval);
    } catch (err: any) {
      setErrorMsg(err?.message || 'تعذر الاتصال بخادم OpenCode للمصادقة.');
    } finally {
      if (mountedRef.current) setIsStarting(false);
    }
  };

  const handleCancelFlow = () => {
    clearPollTimer();
    activeFlowIdRef.current = null;
    setFlow(null);
  };

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    clearPollTimer();
    activeFlowIdRef.current = null;
    setFlow(null);
    try {
      await fetch('/api/opencode/oauth/logout', { method: 'POST' });
      setQuotaState(null);
      autoVerifiedRef.current = false;
      await fetchStatus();
      window.dispatchEvent(new CustomEvent(OPENCODE_STATUS_EVENT));
    } catch {
      setErrorMsg('تعذر إنهاء جلسة OpenCode.');
    } finally {
      if (mountedRef.current) setIsLoggingOut(false);
    }
  };

  const handleSaveApiKey = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = apiKeyInput.trim();
    if (!trimmed || isSavingKey) return;
    setIsSavingKey(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    clearPollTimer();
    activeFlowIdRef.current = null;
    setFlow(null);

    try {
      const res = await fetch('/api/opencode/apikey', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: trimmed }),
      });
      const data = await parseJsonSafe<{ ok?: boolean; error?: string }>(res);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'تعذر حفظ مفتاح OpenCode API Key.');
      }
      setApiKeyInput('');
      setShowApiKey(false);
      autoVerifiedRef.current = false;
      await fetchStatus();
      const probe = await verifyQuotaNow();
      if (probe?.responding) {
        setSuccessMsg('تم حفظ المفتاح والتحقق أنه يعمل ويرد فعلياً.');
      } else {
        setSuccessMsg(null);
      }
      window.dispatchEvent(new CustomEvent(OPENCODE_STATUS_EVENT));
      onAuthSuccess?.();
    } catch (err: any) {
      setErrorMsg(err?.message || 'تعذر حفظ مفتاح OpenCode.');
    } finally {
      if (mountedRef.current) setIsSavingKey(false);
    }
  };

  const handleClearApiKey = async () => {
    if (isClearingKey) return;
    setIsClearingKey(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await fetch('/api/opencode/apikey/clear', { method: 'POST' });
      if (!res.ok) {
        throw new Error('تعذر إزالة المفتاح.');
      }
      setQuotaState(null);
      setSuccessMsg('تمت إزالة مفتاح OpenCode المخصص من الخادم.');
      autoVerifiedRef.current = false;
      await fetchStatus();
      window.dispatchEvent(new CustomEvent(OPENCODE_STATUS_EVENT));
    } catch (err: any) {
      setErrorMsg(err?.message || 'تعذر إزالة المفتاح.');
    } finally {
      if (mountedRef.current) setIsClearingKey(false);
    }
  };

  const handleCopyCode = async () => {
    if (!flow?.userCode) return;
    const ok = await safeCopyToClipboard(flow.userCode);
    if (ok) {
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  const handleCopySessionUrl = async () => {
    if (!status?.sessionUrl) return;
    const ok = await safeCopyToClipboard(status.sessionUrl);
    if (ok) {
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    }
  };

  const handleOpenConsole = () => {
    try {
      sessionStorage.setItem('pending_aihub_tab', 'opencode');
    } catch {
      // Ignore storage failure
    }
    window.dispatchEvent(new CustomEvent('open_opencode_console'));
  };

  const formatRenewDisplay = (renewsAt: number) => {
    const diffSec = Math.max(0, Math.round((renewsAt - nowTick) / 1000));
    const hrs = Math.floor(diffSec / 3600);
    const mins = Math.floor((diffSec % 3600) / 60);
    const countdown = hrs > 0 ? `بعد ${hrs} ساعة و${mins} دقيقة` : `بعد ${Math.max(1, mins)} دقيقة`;
    const localStr = new Intl.DateTimeFormat('ar-EG', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(renewsAt));
    const utcStr = new Date(renewsAt).toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
    return { countdown, localStr, utcStr };
  };

  const renewDisplay = quotaState?.renewsAt ? formatRenewDisplay(quotaState.renewsAt) : null;

  const pad = compact ? 'p-2.5' : 'p-3';

  const renderQuotaBox = () => {
    if (!status?.hasRuntimeAuth || flow) return null;
    return (
      <div className="p-2 rounded-lg bg-white/85 dark:bg-[#141210]/75 border border-emerald-200/70 dark:border-emerald-800/50 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1">
            {isVerifyingQuota ? (
              <>
                <Loader2 size={11} className="animate-spin text-emerald-600" />
                جاري فحص الرد الفعلي...
              </>
            ) : quotaState?.responding ? (
              <span className="text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                <ShieldCheck size={11} />
                يعمل ويرد فعلياً ({quotaState.model})
              </span>
            ) : quotaState ? (
              <span className={`${quotaState.status === 'auth_error' ? 'text-rose-700 dark:text-rose-300' : 'text-amber-700 dark:text-amber-300'} flex items-center gap-1`}>
                <AlertCircle size={11} />
                {quotaState.status === 'auth_error'
                  ? 'المفتاح أو الجلسة غير صالحة'
                  : quotaState.status === 'quota_exhausted'
                    ? (quotaState.authSource === 'api_key' ? 'المفتاح مقبول لكن الطلب المجاني مرفوض من السحابة' : 'الحصة المجانية مستنفدة مؤقتاً')
                    : quotaState.status === 'insufficient_balance'
                      ? 'يتطلب رصيداً أو اشتراك Go'
                      : 'تعذر الرد حالياً'}
              </span>
            ) : (
              <span>حالة الرد الفعلي غير مفحوصة بعد</span>
            )}
          </span>
          <button
            type="button"
            onClick={verifyQuotaNow}
            disabled={isVerifyingQuota}
            className="px-2 py-0.5 rounded-md bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-900/60 dark:hover:bg-emerald-800/70 text-emerald-900 dark:text-emerald-100 text-[10px] font-bold flex items-center gap-1 transition-colors disabled:opacity-50"
          >
            <RefreshCw size={10} className={isVerifyingQuota ? 'animate-spin' : ''} />
            فحص الآن
          </button>
        </div>

        {quotaState?.responding && quotaState.replyPreview && (
          <div className="text-[10px] text-emerald-800 dark:text-emerald-300 bg-emerald-50/80 dark:bg-emerald-950/40 px-2 py-1 rounded border border-emerald-200/60 dark:border-emerald-800/40">
            رد النموذج الفعلي: <span className="font-bold">«{quotaState.replyPreview}»</span>
          </div>
        )}

        {quotaState && !quotaState.responding && (
          <div className="text-[10px] text-amber-800 dark:text-amber-200 bg-amber-50/90 dark:bg-amber-950/40 px-2 py-1 rounded border border-amber-200/70 dark:border-amber-800/50 leading-relaxed">
            {quotaState.message}
          </div>
        )}

        {renewDisplay && (
          <div className="text-[10px] text-emerald-800/90 dark:text-emerald-300/90 flex flex-wrap items-center justify-between gap-1 pt-0.5 border-t border-emerald-200/50 dark:border-emerald-800/40">
            <span>
              {quotaState?.responding ? 'التجديد اليومي التلقائي للحصة:' : 'موعد تجديد الحصة:'}{' '}
              <strong className="font-bold">{renewDisplay.localStr}</strong>{' '}
              <span className="opacity-80">({renewDisplay.countdown})</span>
            </span>
            <span className="font-mono text-[9px] opacity-75" dir="ltr">
              {renewDisplay.utcStr}
            </span>
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className={`${pad} rounded-xl bg-emerald-50/85 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/50 text-xs text-emerald-950 dark:text-emerald-100 space-y-2.5 text-right`}
      dir="rtl"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="font-bold flex items-center gap-1.5 text-emerald-900 dark:text-emerald-200">
          <Terminal size={13} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>إعداد اتصال OpenCode</span>
        </div>
        {isLoadingStatus ? (
          <Loader2 size={13} className="animate-spin text-emerald-600 dark:text-emerald-400" />
        ) : status?.hasManualApiKey ? (
          quotaState?.responding ? (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-600 text-white">
              <KeyRound size={11} />
              مفتاح API يعمل ويرد
            </span>
          ) : quotaState?.status === 'auth_error' ? (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-rose-600 text-white">
              <AlertCircle size={11} />
              مفتاح غير صالح
            </span>
          ) : quotaState ? (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-600 text-white">
              <KeyRound size={11} />
              مفتاح محفوظ · مقيّد سحابياً
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-600 text-white">
              <KeyRound size={11} />
              مفتاح محفوظ
            </span>
          )
        ) : status?.oauthConnected ? (
          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-600 text-white">
            <ShieldCheck size={11} />
            حساب متصل
          </span>
        ) : (
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200">
            وضع مجاني تلقائي
          </span>
        )}
      </div>

      {/* Direct API Key Entry (kept securely on server, never stored in browser localStorage) */}
      <form
        onSubmit={handleSaveApiKey}
        className="p-2.5 rounded-lg bg-white/90 dark:bg-[#141210]/85 border border-emerald-200/80 dark:border-emerald-800/50 space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <label className="text-[11px] font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
            <KeyRound size={12} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>أدخل مفتاح OpenCode API Key</span>
          </label>
          <a
            href="https://opencode.ai/auth"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 hover:underline flex items-center gap-1"
          >
            جلب مفتاح <ExternalLink size={10} />
          </a>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="relative flex-1">
            <input
              type={showApiKey ? 'text' : 'password'}
              dir="ltr"
              autoComplete="off"
              spellCheck={false}
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder={status?.hasManualApiKey ? 'مفتاح محفوظ على الخادم — أدخل مفتاحاً جديداً للاستبدال' : 'sk-...'}
              className="w-full pl-8 pr-2.5 py-1.5 text-xs font-mono rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/40 dark:bg-[#1c1917] text-emerald-950 dark:text-emerald-100 placeholder:text-emerald-900/40 dark:placeholder:text-emerald-100/35 outline-none focus:ring-1 focus:ring-emerald-500"
            />
            <button
              type="button"
              onClick={() => setShowApiKey((v) => !v)}
              className="absolute left-2 top-1/2 -translate-y-1/2 text-emerald-700/70 hover:text-emerald-900 dark:text-emerald-300/70 dark:hover:text-emerald-100"
              title={showApiKey ? 'إخفاء المفتاح' : 'إظهار المفتاح'}
            >
              {showApiKey ? <EyeOff size={13} /> : <Eye size={13} />}
            </button>
          </div>
          <button
            type="submit"
            disabled={!apiKeyInput.trim() || isSavingKey}
            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] flex items-center gap-1 transition-colors disabled:opacity-45 shrink-0"
          >
            {isSavingKey ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
            حفظ وتفعيل
          </button>
        </div>

        {status?.hasManualApiKey && (
          <div className="flex items-center justify-between gap-2 text-[10px] text-emerald-800 dark:text-emerald-300 bg-emerald-50/80 dark:bg-emerald-950/40 px-2 py-1 rounded border border-emerald-200/60 dark:border-emerald-800/40">
            <span className="font-bold flex items-center gap-1">
              <KeyRound size={11} className="text-emerald-600 dark:text-emerald-400" />
              مفتاح API مخصص محفوظ على الخادم
            </span>
            <button
              type="button"
              onClick={handleClearApiKey}
              disabled={isClearingKey}
              className="text-rose-600 dark:text-rose-400 hover:underline font-bold flex items-center gap-0.5 disabled:opacity-50"
            >
              {isClearingKey ? <Loader2 size={10} className="animate-spin" /> : <Trash2 size={10} />}
              إزالة
            </button>
          </div>
        )}
      </form>

      {status?.hasManualApiKey && !flow ? (
        <div className="space-y-2">{renderQuotaBox()}</div>
      ) : status?.oauthConnected && !flow ? (
        <div className="space-y-2">
          <div className="p-2 rounded-lg bg-white/80 dark:bg-[#141210]/70 border border-emerald-200/60 dark:border-emerald-800/40 space-y-1">
            <div className="text-[11px] font-bold text-emerald-900 dark:text-emerald-200">
              متصل بحساب OpenCode عبر OAuth
            </div>
            {status.oauthEmail && (
              <div className="text-[11px] font-mono text-emerald-800 dark:text-emerald-300 truncate" dir="ltr">
                {status.oauthEmail}
              </div>
            )}
            {status.oauthOrgName && (
              <div className="text-[10px] text-emerald-700/90 dark:text-emerald-300/80">
                مساحة العمل: <span className="font-mono font-bold" dir="ltr">{status.oauthOrgName}</span>
              </div>
            )}
            {status.hasCli && (
              <div className="text-[10px] text-emerald-700 dark:text-emerald-300 font-bold">
                ✓ أداة opencode CLI المحلية مكتشفة وتُستخدم تلقائياً
              </div>
            )}
          </div>
          {renderQuotaBox()}
          <button
            type="button"
            onClick={handleLogout}
            disabled={isLoggingOut}
            className="w-full py-1.5 px-3 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/50 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 font-bold text-[11px] flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
          >
            {isLoggingOut ? <Loader2 size={12} className="animate-spin" /> : <LogOut size={12} />}
            تسجيل الخروج من OpenCode
          </button>
        </div>
      ) : flow ? (
        <div className="space-y-2 p-2.5 rounded-lg bg-white/90 dark:bg-[#141210]/85 border border-emerald-300 dark:border-emerald-700">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-emerald-900 dark:text-emerald-200">
              أكمل تسجيل الدخول في OpenCode
            </span>
            <button
              type="button"
              onClick={handleCancelFlow}
              className="p-1 rounded-md text-emerald-700 hover:bg-emerald-100 dark:text-emerald-300 dark:hover:bg-emerald-900/40"
              title="إلغاء"
            >
              <X size={13} />
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/80 dark:border-emerald-800/60">
            <span className="text-[10px] font-bold text-emerald-800 dark:text-emerald-300">رمز التحقق:</span>
            <div className="flex items-center gap-1.5">
              <span className="font-mono font-bold text-sm tracking-widest text-emerald-950 dark:text-emerald-100 select-all" dir="ltr">
                {flow.userCode}
              </span>
              <button
                type="button"
                onClick={handleCopyCode}
                className="p-1 rounded-md bg-white dark:bg-[#1c1917] border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100"
                title="نسخ الرمز"
              >
                {copiedCode ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
              </button>
            </div>
          </div>

          <a
            href={flow.verificationUriComplete}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] flex items-center justify-center gap-1.5 transition-colors shadow-xs"
          >
            <ExternalLink size={12} />
            فتح صفحة المصادقة وتأكيد الرمز
          </a>

          <div className="flex items-center justify-between text-[10px] text-emerald-800/85 dark:text-emerald-300/80 pt-0.5">
            <span className="flex items-center gap-1">
              <Loader2 size={11} className="animate-spin" />
              بانتظار التأكيد من المتصفح...
            </span>
            <span className="font-mono tabular-nums" dir="ltr">
              {Math.floor(remainingSec / 60)}:{String(remainingSec % 60).padStart(2, '0')}
            </span>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {renderQuotaBox()}
          <button
            type="button"
            onClick={handleStartOAuth}
            disabled={isStarting}
            className="w-full py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] flex items-center justify-center gap-1.5 transition-colors shadow-xs disabled:opacity-55"
          >
            {isStarting ? <Loader2 size={13} className="animate-spin" /> : <LogIn size={13} />}
            أو تسجيل الدخول بحساب OpenCode (بدون مفتاح)
          </button>
        </div>
      )}

      {status?.sessionUrl && (
        <div className="p-2 rounded-lg bg-white/85 dark:bg-[#141210]/75 border border-emerald-200/70 dark:border-emerald-800/50 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[10px] font-bold text-emerald-900 dark:text-emerald-200">
            <span className="flex items-center gap-1">
              <Terminal size={11} className="text-emerald-600 dark:text-emerald-400" />
              سرفر وجلسة OpenCode المتزامنة
            </span>
            <div className="flex items-center gap-1">
              {serverPing.connected && serverPing.latencyMs !== null && (
                <span dir="ltr" className="text-[9px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/70 dark:border-emerald-800/50 text-emerald-800 dark:text-emerald-200">
                  {serverPing.latencyMs} ms
                </span>
              )}
              <span className={`text-[9px] px-1.5 py-0.5 rounded ${serverPing.connected ? 'bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200' : 'bg-rose-100 dark:bg-rose-900/60 text-rose-800 dark:text-rose-200'}`}>
                {serverPing.connected ? 'متصل' : 'غير متصل'}
              </span>
            </div>
          </div>
          {status.serverUrl && (
            <div className="text-[10px] font-mono text-emerald-800/85 dark:text-emerald-300/85 truncate" dir="ltr">
              Server: {status.serverUrl}
            </div>
          )}
          <div className="flex items-center gap-1.5">
            <a
              href={status.sessionUrl}
              target="_blank"
              rel="noopener noreferrer"
              dir="ltr"
              className="flex-1 truncate text-[10px] font-mono text-emerald-700 dark:text-emerald-300 underline"
              title={status.sessionUrl}
            >
              {status.sessionUrl}
            </a>
            <button
              type="button"
              onClick={handleCopySessionUrl}
              className="p-1 rounded bg-emerald-100/80 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-200"
              title="نسخ رابط الجلسة"
            >
              {copiedUrl ? <Check size={11} className="text-emerald-600" /> : <Copy size={11} />}
            </button>
          </div>
          <button
            type="button"
            onClick={handleOpenConsole}
            className="w-full py-1.5 px-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-[11px] flex items-center justify-center gap-1.5 transition-colors"
          >
            <Terminal size={12} />
            فتح كونسول OpenCode الكامل (الترمنال، الوكلاء، الأحداث)
          </button>
        </div>
      )}

      {successMsg && (
        <div className="text-[11px] font-bold text-emerald-800 dark:text-emerald-200 bg-emerald-100/90 dark:bg-emerald-900/50 px-2.5 py-1.5 rounded-lg border border-emerald-300/70 dark:border-emerald-700/60">
          {successMsg}
        </div>
      )}

      {errorMsg && (
        <div className="text-[11px] font-bold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800/60">
          {errorMsg}
        </div>
      )}
    </div>
  );
};
