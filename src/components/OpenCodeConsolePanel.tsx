import React, { useCallback, useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Activity,
  AlertCircle,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Cpu,
  ExternalLink,
  FolderOpen,
  Globe,
  Layers,
  Lightbulb,
  Link2,
  ListTodo,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Send,
  Server,
  ShieldAlert,
  Square,
  Terminal,
  Trash2,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  AI_PROVIDERS,
  callAIStream,
  cancelOpenCodeTask,
  controlOpenCodeServer,
  createOpenCodeSession,
  deleteOpenCodeSession,
  getDynamicModelsList,
  getOpenCodeServerStatus,
  getOpenCodeSessionMessages,
  getSharedSpace,
  interruptOpenCodeSession,
  listOpenCodeSessions,
  listOpenCodeTasks,
  OpenCodeBackgroundTaskItem,
  OpenCodeServerStatus,
  OpenCodeSessionSummary,
  OpenCodeStreamPart,
  OpenCodeTodoItem,
  saveProviderModel,
  selectOpenCodeSession,
  startOpenCodeBackgroundTask,
  verifyOpenCodeFreeModels,
  WebSource,
} from '../services/aiService';
import { OpenCodePermissionsBanner } from './OpenCodePermissionsBanner';
import { OpenCodeSharedSpacePanel } from './OpenCodeSharedSpacePanel';
import { RichMediaPreview } from './RichMediaPreview';
import {
  ChatAttachmentStrip,
  ChatFileUploadButton,
  MessageAttachmentChips,
  buildDefaultAttachmentPrompt,
  useChatFileUploads,
} from './ChatFileAttachments';
import type { ChatFileAttachment } from '../services/aiService';
import { safeCopyToClipboard } from '../lib/utils';

interface ConsoleMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  thinking?: string;
  agent?: string;
  model?: string;
  parts?: OpenCodeStreamPart[];
  sources?: WebSource[];
  timestamp: number;
  streaming?: boolean;
  latencyMs?: number;
  attachments?: ChatFileAttachment[];
}

interface EventBusEntry {
  id: string;
  timestamp: number;
  type: string;
  properties: any;
}

interface TerminalLine {
  id: string;
  kind: 'cmd' | 'stdout' | 'stderr' | 'info';
  text: string;
}

interface OpenCodeConsolePanelProps {
  selectedModel?: string;
  onModelSelect?: (model: string) => void;
}

export const OpenCodeConsolePanel: React.FC<OpenCodeConsolePanelProps> = ({
  selectedModel,
  onModelSelect,
}) => {
  const [serverStatus, setServerStatus] = useState<OpenCodeServerStatus | null>(null);
  const [sessions, setSessions] = useState<OpenCodeSessionSummary[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string>('');
  const [activeAgent, setActiveAgent] = useState<string>('build');
  const [activeModel, setActiveModel] = useState<string>(() => {
    const raw = selectedModel || AI_PROVIDERS.opencode.defaultModel;
    return raw.replace(/^opencode\//i, '');
  });

  const [subTab, setSubTab] = useState<'chat' | 'agents' | 'shared' | 'terminal' | 'events'>('chat');
  const [messages, setMessages] = useState<ConsoleMessage[]>([]);
  const [todos, setTodos] = useState<OpenCodeTodoItem[]>([]);
  const [pendingPerms, setPendingPerms] = useState<any[]>([]);
  const [bgTasks, setBgTasks] = useState<OpenCodeBackgroundTaskItem[]>([]);
  const [sharedCount, setSharedCount] = useState(0);
  const [promptInput, setPromptInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [enableThinking, setEnableThinking] = useState(true);
  const [enableWebSearch, setEnableWebSearch] = useState(false);
  const [enableTools, setEnableTools] = useState(true);
  const [streamError, setStreamError] = useState<string | null>(null);

  const [showConnectBox, setShowConnectBox] = useState(false);
  const [connectUrlInput, setConnectUrlInput] = useState('http://127.0.0.1:4096');
  const [connectPasswordInput, setConnectPasswordInput] = useState('');
  const [serverActionBusy, setServerActionBusy] = useState(false);
  const [serverNotice, setServerNotice] = useState<string | null>(null);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [modelChecks, setModelChecks] = useState<
    Array<{ model: string; ok: boolean; status: number; latencyMs: number; message: string; replyPreview: string | null }>
  >([]);
  const [checkingModels, setCheckingModels] = useState(false);

  const [eventsLog, setEventsLog] = useState<EventBusEntry[]>([]);
  const [terminalLines, setTerminalLines] = useState<TerminalLine[]>([
    {
      id: 'init-1',
      kind: 'info',
      text: 'طرفية OpenCode متصلة. اكتب /help للأوامر المدمجة أو نفّذ أي أمر محلي على جهازك (Termux / Ubuntu localhost).',
    },
  ]);
  const [termCommand, setTermCommand] = useState('');
  const [termHistory, setTermHistory] = useState<string[]>([]);
  const [termHistIdx, setTermHistIdx] = useState(-1);
  const [termRunning, setTermRunning] = useState(false);
  const [activeTermExecId, setActiveTermExecId] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const detachedToBgRef = useRef(false);
  const activeTaskIdRef = useRef<string | null>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const termScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (selectedModel) {
      setActiveModel(selectedModel.replace(/^opencode\//i, ''));
    }
  }, [selectedModel]);

  const copyText = async (key: string, val: string) => {
    const ok = await safeCopyToClipboard(val);
    if (ok) {
      setCopiedId(key);
      window.setTimeout(() => setCopiedId((cur) => (cur === key ? null : cur)), 1800);
    }
  };

  const loadSessionHistory = useCallback(async (sid: string) => {
    if (!sid) return;
    try {
      const data = await getOpenCodeSessionMessages(sid);
      setTodos(data.todos || []);
      setPendingPerms(data.pendingPermissions || []);
      const mapped: ConsoleMessage[] = (data.messages || []).map((m) => {
        const text = (m.parts || []).filter((p) => p.type === 'text').map((p) => p.text || '').join('');
        const thinking = (m.parts || []).filter((p) => p.type === 'reasoning').map((p) => p.text || '').join('\n');
        const otherParts = (m.parts || []).filter((p) => p.type !== 'text' && p.type !== 'reasoning');
        return {
          id: m.id,
          role: m.role,
          content: text,
          thinking: thinking || undefined,
          agent: m.agent,
          model: m.model,
          parts: otherParts,
          timestamp: m.createdAt || Date.now(),
        };
      });
      setMessages(mapped);
    } catch {
      // ignore if empty
    }
  }, []);

  const refreshAll = useCallback(async () => {
    try {
      const [st, sesList, tasks, shared] = await Promise.all([
        getOpenCodeServerStatus(),
        listOpenCodeSessions(),
        listOpenCodeTasks().catch(() => []),
        getSharedSpace().catch(() => null),
      ]);
      setServerStatus(st);
      setSessions(sesList.sessions || []);
      setBgTasks(tasks || []);
      if (shared?.messages) setSharedCount(shared.messages.length);
      const sid = sesList.activeSessionId || st.activeSessionId;
      if (sid) {
        setActiveSessionId(sid);
        await loadSessionHistory(sid);
      }
      if (st.activeAgent) setActiveAgent(st.activeAgent);
    } catch (e: any) {
      setStreamError(e?.message || 'تعذر الاتصال بخدمة OpenCode');
    }
  }, [loadSessionHistory]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  // Live SSE Event Bus Subscription (/api/opencode/events)
  useEffect(() => {
    const es = new EventSource('/api/opencode/events', { withCredentials: true });
    es.onmessage = (ev) => {
      try {
        const parsed = JSON.parse(ev.data);
        setEventsLog((prev) => [
          ...prev.slice(-199),
          {
            id: parsed.id || `${Date.now()}-${Math.random()}`,
            timestamp: parsed.timestamp || Date.now(),
            type: parsed.type || 'event',
            properties: parsed.properties || parsed,
          },
        ]);
        if (parsed.type === 'todo.updated' && Array.isArray(parsed.properties?.todos)) {
          setTodos(parsed.properties.todos);
        }
        if (parsed.type === 'permission.asked' && parsed.properties?.permission) {
          const p = parsed.properties.permission;
          setPendingPerms((prev) => (prev.some((x) => x.id === p.id) ? prev : [...prev, p]));
        }
        if (parsed.type === 'permission.replied' && parsed.properties?.requestID) {
          const rid = String(parsed.properties.requestID);
          setPendingPerms((prev) => prev.filter((x) => x.id !== rid));
        }
        if (
          parsed.type === 'shared.message.created' ||
          parsed.type === 'shared.message.updated' ||
          parsed.type === 'shared.message.deleted'
        ) {
          getSharedSpace().then((res) => setSharedCount(res.messages?.length || 0)).catch(() => {});
        }
        if (
          parsed.type === 'task.started' ||
          parsed.type === 'task.backgrounded' ||
          parsed.type === 'task.completed' ||
          parsed.type === 'task.error' ||
          parsed.type === 'task.cancelled'
        ) {
          const incomingTask = parsed.properties?.task as OpenCodeBackgroundTaskItem | undefined;
          if (incomingTask?.id) {
            setBgTasks((prev) => {
              const idx = prev.findIndex((t) => t.id === incomingTask.id);
              if (idx >= 0) return prev.map((t, i) => (i === idx ? incomingTask : t));
              return [incomingTask, ...prev];
            });
            if (incomingTask.status === 'completed' || incomingTask.status === 'error') {
              void loadSessionHistory(incomingTask.sessionID);
            }
          } else {
            listOpenCodeTasks().then(setBgTasks).catch(() => {});
          }
        }
      } catch {
        // ignore
      }
    };
    return () => es.close();
  }, [loadSessionHistory]);

  useEffect(() => {
    const hasRunning = bgTasks.some((t) => t.status === 'running');
    if (!hasRunning && !isStreaming) return;
    const timer = window.setInterval(() => {
      listOpenCodeTasks()
        .then((tasks) => {
          setBgTasks((prev) => {
            const wasRunning = new Set(prev.filter((p) => p.status === 'running').map((p) => p.id));
            const justFinished = tasks.some((t) => t.status !== 'running' && wasRunning.has(t.id));
            if (justFinished && activeSessionId && !isStreaming) {
              void loadSessionHistory(activeSessionId);
            }
            return tasks;
          });
        })
        .catch(() => {});
    }, 3000);
    return () => window.clearInterval(timer);
  }, [bgTasks, isStreaming, activeSessionId, loadSessionHistory]);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages]);

  useEffect(() => {
    if (termScrollRef.current) {
      termScrollRef.current.scrollTop = termScrollRef.current.scrollHeight;
    }
  }, [terminalLines]);

  const handleServerAction = async (action: 'start' | 'restart' | 'stop' | 'auto' | 'connect') => {
    setServerActionBusy(true);
    setServerNotice(null);
    setStreamError(null);
    try {
      const next = await controlOpenCodeServer(action, {
        serverUrl: action === 'connect' ? connectUrlInput.trim() : undefined,
        password: action === 'connect' ? connectPasswordInput.trim() : undefined,
      });
      setServerStatus(next);
      if (next.notice) setServerNotice(next.notice);
      if (action === 'connect') setShowConnectBox(false);
      await refreshAll();
    } catch (err: any) {
      setStreamError(err?.message || 'تعذر تنفيذ الإجراء على سرفر OpenCode.');
    } finally {
      setServerActionBusy(false);
    }
  };

  const handleCreateSession = async () => {
    try {
      const created = await createOpenCodeSession({
        agent: activeAgent,
        model: activeModel,
      });
      setActiveSessionId(created.id);
      setMessages([]);
      setTodos([]);
      setStreamError(null);
      await refreshAll();
    } catch (err: any) {
      setStreamError(err?.message || 'تعذر إنشاء جلسة جديدة.');
    }
  };

  const handleSwitchSession = async (sid: string) => {
    try {
      await selectOpenCodeSession(sid, { agent: activeAgent, model: activeModel });
      setActiveSessionId(sid);
      setStreamError(null);
      await loadSessionHistory(sid);
      const st = await getOpenCodeServerStatus();
      setServerStatus(st);
    } catch (err: any) {
      setStreamError(err?.message || 'تعذر التبديل إلى الجلسة.');
    }
  };

  const handleDeleteSession = async (sid: string) => {
    try {
      const res = await deleteOpenCodeSession(sid);
      setActiveSessionId(res.activeSessionId);
      await refreshAll();
    } catch (err: any) {
      setStreamError(err?.message || 'تعذر حذف الجلسة.');
    }
  };

  const fileUploads = useChatFileUploads('edit');
  const [isPromptDragOver, setIsPromptDragOver] = useState(false);

  const handleSendPrompt = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const activeAttachments = fileUploads.attachments;
    const text = promptInput.trim() || (activeAttachments.length > 0 ? buildDefaultAttachmentPrompt(activeAttachments) : '');
    if (!text || isStreaming || fileUploads.isUploading) return;
    setPromptInput('');
    if (activeAttachments.length > 0) {
      fileUploads.clearAttachments();
    }
    setStreamError(null);
    setIsStreaming(true);

    const startedAt = Date.now();
    const userMsgId = `u-${startedAt}`;
    const assistantMsgId = `a-${startedAt + 1}`;
    const partsMap = new Map<string, OpenCodeStreamPart>();

    setMessages((prev) => [
      ...prev,
      {
        id: userMsgId,
        role: 'user',
        content: text,
        agent: activeAgent,
        model: activeModel,
        timestamp: startedAt,
        ...(activeAttachments.length > 0 ? { attachments: activeAttachments } : {}),
      },
      { id: assistantMsgId, role: 'assistant', content: '', agent: activeAgent, model: `opencode/${activeModel}`, parts: [], timestamp: startedAt + 1, streaming: true },
    ]);

    const controller = new AbortController();
    abortRef.current = controller;
    detachedToBgRef.current = false;
    activeTaskIdRef.current = null;

    let accText = '';
    let accThinking = '';
    let accSources: WebSource[] | undefined;

    try {
      const historyPayload = messages
        .filter((m) => m.content.trim())
        .map((m) => ({
          role: m.role,
          content: m.content,
          ...(m.attachments && m.attachments.length > 0 ? { attachments: m.attachments } : {}),
        }));
      historyPayload.push({
        role: 'user',
        content: text,
        ...(activeAttachments.length > 0 ? { attachments: activeAttachments } : {}),
      });

      const result = await callAIStream(
        'opencode',
        historyPayload,
        activeModel,
        {
          sessionId: activeSessionId || undefined,
          agent: activeAgent,
          enableDeepThinking: enableThinking,
          enableWebSearch,
          enableTools,
          enableDeviceAccess: true,
          signal: controller.signal,
        },
        (chunk) => {
          accText += chunk;
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId
                ? { ...m, content: accText, thinking: accThinking || m.thinking, parts: Array.from(partsMap.values()) }
                : m
            )
          );
        },
        (meta) => {
          if (meta.taskId) activeTaskIdRef.current = meta.taskId;
          if (meta.thinking !== undefined) accThinking = meta.thinking;
          if (meta.sources) accSources = meta.sources;
          if (meta.part) partsMap.set(meta.part.id, meta.part);
          if (meta.todos) setTodos(meta.todos);
          if (meta.permission) setPendingPerms((prev) => [...prev, meta.permission]);
          if (meta.sessionId && meta.sessionId !== activeSessionId) {
            setActiveSessionId(meta.sessionId);
          }
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId
                ? {
                    ...m,
                    thinking: accThinking || m.thinking,
                    sources: accSources || m.sources,
                    model: meta.model || m.model,
                    agent: meta.agent || m.agent,
                    parts: Array.from(partsMap.values()),
                  }
                : m
            )
          );
        }
      );

      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsgId
            ? {
                ...m,
                content: result.content || accText,
                thinking: result.thinking || accThinking || undefined,
                sources: result.sources || accSources,
                model: result.model || m.model,
                parts: result.parts || Array.from(partsMap.values()),
                streaming: false,
                latencyMs: Date.now() - startedAt,
              }
            : m
        )
      );
      refreshAll().catch(() => {});
    } catch (err: any) {
      if (detachedToBgRef.current && err?.name === 'AbortError') {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  content: accText
                    ? `${accText}\n\n---\n⏳ **المهمة تعمل الآن في الخلفية** — ستُحدّث هذه الجلسة تلقائياً فور اكتمالها.`
                    : '⏳ **تم نقل المهمة للعمل في الخلفية** — ستظهر النتيجة هنا تلقائياً فور اكتمالها.',
                  streaming: false,
                }
              : m
          )
        );
        return;
      }
      if (err?.name !== 'AbortError') {
        setStreamError(err?.message || 'تعذر إتمام البث المباشر من OpenCode.');
      }
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsgId
            ? {
                ...m,
                content: accText || `⚠️ ${err?.message || 'تم إيقاف البث أو تعذر الاتصال.'}`,
                streaming: false,
              }
            : m
        )
      );
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
      activeTaskIdRef.current = null;
    }
  };

  const handleDetachToBackground = () => {
    detachedToBgRef.current = true;
    abortRef.current?.abort();
    setIsStreaming(false);
    listOpenCodeTasks().then(setBgTasks).catch(() => {});
  };

  const handleSendToBackground = async () => {
    const activeAttachments = fileUploads.attachments;
    const text = promptInput.trim() || (activeAttachments.length > 0 ? buildDefaultAttachmentPrompt(activeAttachments) : '');
    if (!text || fileUploads.isUploading) return;
    setPromptInput('');
    if (activeAttachments.length > 0) {
      fileUploads.clearAttachments();
    }
    setStreamError(null);
    const historyPayload = messages
      .filter((m) => m.content.trim())
      .map((m) => ({
        role: m.role,
        content: m.content,
        ...(m.attachments && m.attachments.length > 0 ? { attachments: m.attachments } : {}),
      }));
    historyPayload.push({
      role: 'user',
      content: text,
      ...(activeAttachments.length > 0 ? { attachments: activeAttachments } : {}),
    });

    const startedAt = Date.now();
    setMessages((prev) => [
      ...prev,
      {
        id: `u-${startedAt}`,
        role: 'user',
        content: text,
        agent: activeAgent,
        model: activeModel,
        timestamp: startedAt,
        ...(activeAttachments.length > 0 ? { attachments: activeAttachments } : {}),
      },
      {
        id: `bg-${startedAt + 1}`,
        role: 'assistant',
        content: '⏳ **تم إطلاق المهمة في الخلفية** — تعمل بدون مؤقتات أو حدود، وسيتم تحديث الجلسة فور الاكتمال.',
        agent: activeAgent,
        model: `opencode/${activeModel}`,
        timestamp: startedAt + 1,
      },
    ]);

    try {
      const task = await startOpenCodeBackgroundTask({
        sessionId: activeSessionId || undefined,
        agent: activeAgent,
        model: activeModel,
        messages: historyPayload,
        enableDeepThinking: enableThinking,
        enableWebSearch,
        enableTools,
      });
      setBgTasks((prev) => [task, ...prev.filter((t) => t.id !== task.id)]);
    } catch (err: any) {
      setStreamError(err?.message || 'تعذر تشغيل المهمة في الخلفية.');
    }
  };

  const handleInterrupt = async () => {
    detachedToBgRef.current = false;
    abortRef.current?.abort();
    if (activeSessionId) {
      await interruptOpenCodeSession(activeSessionId).catch(() => {});
    }
    setIsStreaming(false);
  };

  const handleVerifyFreeModels = async () => {
    setCheckingModels(true);
    try {
      const allModels = getDynamicModelsList('opencode');
      const freeModels = allModels.filter((m) => m === 'big-pickle' || m.endsWith('-free')).slice(0, 6);
      const data = await verifyOpenCodeFreeModels(freeModels.length > 0 ? freeModels : ['big-pickle']);
      setModelChecks(data.results || []);
    } catch (err: any) {
      setStreamError(err?.message || 'فشل فحص النماذج المجانية.');
    } finally {
      setCheckingModels(false);
    }
  };

  const runTerminalCommand = async (rawCmd?: string) => {
    const cmd = (rawCmd ?? termCommand).trim();
    if (!cmd || termRunning) return;
    if (!rawCmd) setTermCommand('');
    setTermHistory((prev) => [cmd, ...prev.slice(0, 30)]);
    setTermHistIdx(-1);

    if (cmd === '/clear' || cmd === 'clear') {
      setTerminalLines([]);
      return;
    }

    setTerminalLines((prev) => [...prev, { id: `c-${Date.now()}`, kind: 'cmd', text: `$ ${cmd}` }]);
    setTermRunning(true);

    try {
      const res = await fetch('/api/opencode/terminal/exec', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command: cmd }),
      });

      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('text/event-stream') && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buf = '';
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          let idx: number;
          while ((idx = buf.indexOf('\n\n')) >= 0) {
            const frame = buf.slice(0, idx);
            buf = buf.slice(idx + 2);
            const line = frame.split('\n').find((l) => l.startsWith('data:'))?.slice(5).trim();
            if (!line) continue;
            try {
              const ev = JSON.parse(line);
              if (ev.type === 'start') {
                setActiveTermExecId(ev.execId || null);
              } else if (ev.type === 'stdout' || ev.type === 'stderr') {
                setTerminalLines((prev) => [
                  ...prev,
                  { id: `o-${Date.now()}-${Math.random()}`, kind: ev.type, text: String(ev.text || '') },
                ]);
              } else if (ev.type === 'exit') {
                setActiveTermExecId(null);
                setTerminalLines((prev) => [
                  ...prev,
                  { id: `x-${Date.now()}`, kind: 'info', text: `[انتهى برمز الخروج: ${ev.exitCode}]` },
                ]);
              }
            } catch {
              // ignore
            }
          }
        }
      } else {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setTerminalLines((prev) => [
            ...prev,
            { id: `e-${Date.now()}`, kind: 'stderr', text: data?.error || `HTTP ${res.status}` },
          ]);
        } else {
          setTerminalLines((prev) => [
            ...prev,
            { id: `o-${Date.now()}`, kind: 'stdout', text: String(data?.output || '') },
          ]);
        }
      }
    } catch (err: any) {
      setTerminalLines((prev) => [
        ...prev,
        { id: `e-${Date.now()}`, kind: 'stderr', text: err?.message || 'تعذر تنفيذ الأمر' },
      ]);
    } finally {
      setTermRunning(false);
      setActiveTermExecId(null);
    }
  };

  const killActiveTerminal = async () => {
    if (!activeTermExecId) return;
    await fetch('/api/opencode/terminal/kill', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ execId: activeTermExecId }),
    }).catch(() => {});
    setTermRunning(false);
    setActiveTermExecId(null);
  };

  const modelsList = getDynamicModelsList('opencode');
  const freeModelsList = modelsList.filter((m) => m === 'big-pickle' || m.endsWith('-free'));
  const paidModelsList = modelsList.filter((m) => !freeModelsList.includes(m));
  const agents = serverStatus?.agents || [];

  const envBadge = serverStatus?.environment?.isTermux
    ? 'Termux Android'
    : serverStatus?.environment?.isUbuntu
      ? `${serverStatus.environment.username}@localhost (Ubuntu)`
      : serverStatus?.environment?.isCloudRun
        ? 'Cloud Sandbox'
        : `${serverStatus?.environment?.username || 'local'}@localhost`;

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-slate-50/60 dark:bg-[#0d0c0b]" dir="rtl">
      {/* Top OpenCode Concurrent Server & Session URL Banner */}
      <div className="p-2.5 sm:p-3 border-b border-emerald-200/70 dark:border-emerald-800/40 bg-emerald-50/75 dark:bg-emerald-950/25 space-y-2 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-bold text-emerald-950 dark:text-emerald-100 flex items-center gap-1.5 flex-wrap">
                <span>
                  {serverStatus?.mode === 'external-opencode-serve'
                    ? 'متصل بسرفر OpenCode المحلي'
                    : serverStatus?.mode === 'managed-opencode-serve'
                      ? 'سرفر OpenCode مُقلَع متزامناً'
                      : 'سرفر OpenCode المدمج المتزامن'}
                </span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-600 text-white" dir="ltr">
                  {serverStatus?.apiVersion || 'v2'}
                </span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/80 dark:bg-black/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300" dir="ltr">
                  {envBadge}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 flex-wrap">
            <button
              type="button"
              onClick={() => handleServerAction(serverStatus?.mode === 'managed-opencode-serve' ? 'restart' : 'start')}
              disabled={serverActionBusy}
              className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold flex items-center gap-1 transition-colors disabled:opacity-50"
              title="إقلاع أو إعادة تشغيل سرفر opencode serve متزامناً"
            >
              {serverActionBusy ? <Loader2 size={11} className="animate-spin" /> : <Play size={11} />}
              <span>{serverStatus?.hasCli ? 'إقلاع opencode serve' : 'تحديث الاتصال'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowConnectBox((v) => !v)}
              className="px-2 py-1 rounded-lg bg-white dark:bg-[#1c1917] border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-[10px] font-bold flex items-center gap-1 hover:bg-emerald-100/70"
            >
              <Link2 size={11} />
              <span>ربط محلي</span>
            </button>
            <button
              type="button"
              onClick={refreshAll}
              className="p-1.5 rounded-lg bg-white dark:bg-[#1c1917] border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100"
              title="تحديث الحالة"
            >
              <RefreshCw size={12} />
            </button>
          </div>
        </div>

        {/* Live Session URL & Server Details Row */}
        {serverStatus && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[10px]">
            <div className="flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg bg-white/90 dark:bg-[#141210]/90 border border-emerald-200/70 dark:border-emerald-800/40 min-w-0">
              <div className="flex items-center gap-1 min-w-0">
                <Server size={11} className="text-emerald-600 shrink-0" />
                <span className="font-bold text-emerald-900 dark:text-emerald-200 shrink-0">السرفر:</span>
                <span className="font-mono text-emerald-800 dark:text-emerald-300 truncate" dir="ltr">
                  {serverStatus.serverUrl}
                </span>
              </div>
              <button
                type="button"
                onClick={() => copyText('srv', serverStatus.serverUrl)}
                className="p-0.5 text-emerald-700 hover:text-emerald-950 dark:text-emerald-300 shrink-0"
                title="نسخ رابط السرفر"
              >
                {copiedId === 'srv' ? <Check size={11} /> : <Copy size={11} />}
              </button>
            </div>

            <div className="flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg bg-white/90 dark:bg-[#141210]/90 border border-emerald-200/70 dark:border-emerald-800/40 min-w-0">
              <div className="flex items-center gap-1 min-w-0">
                <Link2 size={11} className="text-sky-600 shrink-0" />
                <span className="font-bold text-emerald-900 dark:text-emerald-200 shrink-0">رابط الجلسة:</span>
                <a
                  href={serverStatus.sessionUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-sky-700 dark:text-sky-300 hover:underline truncate"
                  dir="ltr"
                >
                  {serverStatus.sessionUrl}
                </a>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => copyText('ses', serverStatus.sessionUrl)}
                  className="p-0.5 text-emerald-700 hover:text-emerald-950 dark:text-emerald-300"
                  title="نسخ رابط الجلسة"
                >
                  {copiedId === 'ses' ? <Check size={11} /> : <Copy size={11} />}
                </button>
                <a
                  href={serverStatus.sessionUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-0.5 text-sky-700 dark:text-sky-300"
                  title="فتح رابط الجلسة"
                >
                  <ExternalLink size={11} />
                </a>
              </div>
            </div>
          </div>
        )}

        {/* Directory, PID, Auth & Session Selector Row */}
        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
          {serverStatus?.directory && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/80 dark:bg-black/40 border border-emerald-200/60 dark:border-emerald-800/40 font-mono text-emerald-900 dark:text-emerald-200 max-w-[200px] truncate" dir="ltr" title={serverStatus.directory}>
              <FolderOpen size={10} className="shrink-0 text-amber-600" />
              {serverStatus.directory}
            </span>
          )}
          {serverStatus?.pid && (
            <span className="px-1.5 py-0.5 rounded bg-white/80 dark:bg-black/40 border border-emerald-200/60 dark:border-emerald-800/40 font-mono text-emerald-800 dark:text-emerald-300" dir="ltr">
              PID:{serverStatus.pid}
            </span>
          )}
          <span className="px-1.5 py-0.5 rounded bg-white/80 dark:bg-black/40 border border-emerald-200/60 dark:border-emerald-800/40 font-mono text-emerald-800 dark:text-emerald-300">
            auth: {serverStatus?.authSource || 'public'}
          </span>

          {/* Session Switcher */}
          <div className="flex items-center gap-1 mr-auto">
            <select
              value={activeSessionId}
              onChange={(e) => handleSwitchSession(e.target.value)}
              className="px-2 py-0.5 rounded bg-white dark:bg-[#1c1917] border border-emerald-200 dark:border-emerald-800 text-[10px] font-mono text-emerald-950 dark:text-emerald-100 outline-none max-w-[155px]"
              dir="ltr"
            >
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title} ({s.id.slice(0, 10)})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleCreateSession}
              className="px-1.5 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-0.5"
              title="جلسة OpenCode جديدة"
            >
              <Plus size={11} />
              <span>جديدة</span>
            </button>
            {sessions.length > 1 && activeSessionId && (
              <button
                type="button"
                onClick={() => handleDeleteSession(activeSessionId)}
                className="p-1 rounded bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400"
                title="حذف الجلسة الحالية"
              >
                <Trash2 size={11} />
              </button>
            )}
          </div>
        </div>

        {/* Connect External Termux / Ubuntu Server Drawer */}
        {showConnectBox && (
          <div className="p-2.5 rounded-lg bg-white dark:bg-[#141210] border border-emerald-300 dark:border-emerald-700 space-y-2 text-[11px]">
            <div className="font-bold text-emerald-900 dark:text-emerald-200">
              ربط سرفر OpenCode محلي (Termux أو Ubuntu root@localhost)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
              <input
                type="text"
                dir="ltr"
                value={connectUrlInput}
                onChange={(e) => setConnectUrlInput(e.target.value)}
                placeholder="http://127.0.0.1:4096"
                className="sm:col-span-2 px-2 py-1 rounded border border-emerald-200 dark:border-emerald-800 bg-emerald-50/40 dark:bg-[#1c1917] font-mono text-xs outline-none"
              />
              <input
                type="password"
                dir="ltr"
                value={connectPasswordInput}
                onChange={(e) => setConnectPasswordInput(e.target.value)}
                placeholder="OPENCODE_PASSWORD (اختياري)"
                className="px-2 py-1 rounded border border-emerald-200 dark:border-emerald-800 bg-emerald-50/40 dark:bg-[#1c1917] font-mono text-xs outline-none"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleServerAction('connect')}
                disabled={serverActionBusy}
                className="px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px]"
              >
                اتصال الآن
              </button>
              <button
                type="button"
                onClick={() => { setConnectUrlInput('http://127.0.0.1:4096'); }}
                className="px-2 py-1 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 font-mono text-[10px]"
              >
                :4096 (opencode serve)
              </button>
              <button
                type="button"
                onClick={() => { setConnectUrlInput('http://127.0.0.1:49374'); }}
                className="px-2 py-1 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 font-mono text-[10px]"
              >
                :49374 (service)
              </button>
            </div>
            {serverStatus?.installCommands && (
              <div className="space-y-1 pt-1 border-t border-emerald-200/50 dark:border-emerald-800/40 text-[10px]">
                <div className="flex items-center justify-between gap-2 bg-slate-900 text-emerald-300 px-2 py-1 rounded font-mono" dir="ltr">
                  <span className="truncate">Ubuntu: {serverStatus.installCommands.ubuntu}</span>
                  <button type="button" onClick={() => copyText('ub', serverStatus.installCommands!.ubuntu)} className="text-white shrink-0">
                    {copiedId === 'ub' ? <Check size={11} /> : <Copy size={11} />}
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2 bg-slate-900 text-amber-300 px-2 py-1 rounded font-mono" dir="ltr">
                  <span className="truncate">Termux: {serverStatus.installCommands.termux}</span>
                  <button type="button" onClick={() => copyText('tx', serverStatus.installCommands!.termux)} className="text-white shrink-0">
                    {copiedId === 'tx' ? <Check size={11} /> : <Copy size={11} />}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {serverNotice && (
          <div className="text-[10px] px-2 py-1 rounded bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-sky-900 dark:text-sky-200">
            {serverNotice}
          </div>
        )}

        {/* Agent + Model Selector Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          <div className="flex items-center gap-1.5 bg-white dark:bg-[#141210] px-2 py-1 rounded-lg border border-emerald-200/70 dark:border-emerald-800/40">
            <Zap size={12} className="text-amber-600 shrink-0" />
            <span className="text-[10px] font-bold shrink-0">الوكيل:</span>
            <select
              value={activeAgent}
              onChange={(e) => {
                setActiveAgent(e.target.value);
                if (activeSessionId) {
                  selectOpenCodeSession(activeSessionId, { agent: e.target.value }).catch(() => {});
                }
              }}
              className="flex-1 bg-transparent text-xs font-mono text-emerald-950 dark:text-emerald-100 outline-none"
              dir="ltr"
            >
              {agents.map((a) => (
                <option key={a.name} value={a.name}>
                  {a.name} ({a.mode})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 bg-white dark:bg-[#141210] px-2 py-1 rounded-lg border border-emerald-200/70 dark:border-emerald-800/40">
            <Cpu size={12} className="text-sky-600 shrink-0" />
            <span className="text-[10px] font-bold shrink-0">النموذج:</span>
            <select
              value={activeModel}
              onChange={(e) => {
                const mod = e.target.value;
                setActiveModel(mod);
                saveProviderModel('opencode', mod, 'ai');
                onModelSelect?.(mod);
                if (activeSessionId) {
                  selectOpenCodeSession(activeSessionId, { model: mod }).catch(() => {});
                }
              }}
              className="flex-1 bg-transparent text-xs font-mono text-emerald-950 dark:text-emerald-100 outline-none"
              dir="ltr"
            >
              <optgroup label={`النماذج المجانية (${freeModelsList.length})`}>
                {freeModelsList.map((m) => (
                  <option key={m} value={m}>
                    {m} (Free)
                  </option>
                ))}
              </optgroup>
              {paidModelsList.length > 0 && (
                <optgroup label={`نماذج Zen / Go (${paidModelsList.length})`}>
                  {paidModelsList.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>
        </div>

        {/* Console Sub-Tabs */}
        <div className="grid grid-cols-5 gap-1 pt-0.5">
          <button
            type="button"
            onClick={() => setSubTab('chat')}
            className={`py-1 px-1 rounded-lg text-[10px] sm:text-[11px] font-bold flex items-center justify-center gap-1 transition-colors ${subTab === 'chat' ? 'bg-emerald-600 text-white' : 'bg-white/85 dark:bg-[#1c1917] text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100/70'}`}
          >
            <Lightbulb size={11} />
            <span>الجلسة</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('agents')}
            className={`py-1 px-1 rounded-lg text-[10px] sm:text-[11px] font-bold flex items-center justify-center gap-1 transition-colors ${subTab === 'agents' ? 'bg-emerald-600 text-white' : 'bg-white/85 dark:bg-[#1c1917] text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100/70'}`}
          >
            <ListTodo size={11} />
            <span>الوكلاء</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('shared')}
            className={`py-1 px-1 rounded-lg text-[10px] sm:text-[11px] font-bold flex items-center justify-center gap-1 transition-colors ${subTab === 'shared' ? 'bg-teal-700 text-white' : 'bg-white/85 dark:bg-[#1c1917] text-teal-900 dark:text-teal-200 hover:bg-teal-100/70'}`}
          >
            <Bookmark size={11} />
            <span>المشتركة{sharedCount > 0 ? ` (${sharedCount})` : ''}</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('terminal')}
            className={`py-1 px-1 rounded-lg text-[10px] sm:text-[11px] font-bold flex items-center justify-center gap-1 transition-colors ${subTab === 'terminal' ? 'bg-slate-900 text-emerald-300' : 'bg-white/85 dark:bg-[#1c1917] text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100/70'}`}
          >
            <Terminal size={11} />
            <span>الترمنال</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('events')}
            className={`py-1 px-1 rounded-lg text-[10px] sm:text-[11px] font-bold flex items-center justify-center gap-1 transition-colors ${subTab === 'events' ? 'bg-sky-700 text-white' : 'bg-white/85 dark:bg-[#1c1917] text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100/70'}`}
          >
            <Activity size={11} />
            <span>الأحداث ({eventsLog.length})</span>
          </button>
        </div>
      </div>

      {/* Pinned Permissions & Device Access Bar across all console tabs */}
      <div className="px-2.5 pt-2 shrink-0 z-20 empty:hidden">
        <OpenCodePermissionsBanner
          compact
          showDeviceStrip
          externalPermissions={pendingPerms}
          onReplied={(rid) => setPendingPerms((prev) => prev.filter((x) => x.id !== rid))}
        />
      </div>

      {/* Sub-tab Content */}
      {subTab === 'chat' && (
        <div className="flex-1 flex flex-col overflow-hidden">
          <div ref={chatScrollRef} className="flex-1 overflow-y-auto p-3 space-y-3 custom-scrollbar">
            {messages.length === 0 && (
              <div className="p-4 rounded-xl bg-white dark:bg-[#181614] border border-emerald-200/70 dark:border-emerald-800/40 space-y-2.5 text-center">
                <Terminal size={24} className="mx-auto text-emerald-600" />
                <div className="text-xs font-bold text-emerald-950 dark:text-emerald-100">
                  جلسة OpenCode الفورية (بث SSE مباشر دون انتظار)
                </div>
                <p className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80 max-w-md mx-auto">
                  تظهر هنا مراحل التفكير (Thought)، استدعاءات الأدوات، المهام، والوكلاء مباشرةً بالسرعة الكاملة أثناء التوليد.
                </p>
                <div className="flex items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleVerifyFreeModels}
                    disabled={checkingModels}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {checkingModels ? <Loader2 size={12} className="animate-spin" /> : <Zap size={12} />}
                    <span>فحص النماذج المجانية الآن</span>
                  </button>
                </div>
                {modelChecks.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-right pt-2">
                    {modelChecks.map((mc) => (
                      <div
                        key={mc.model}
                        className={`p-2 rounded-lg border text-[10px] flex items-center justify-between gap-2 ${
                          mc.ok
                            ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                            : 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-mono font-bold truncate" dir="ltr">
                            {mc.model}
                          </div>
                          <div className="truncate opacity-85">{mc.ok ? mc.replyPreview || 'يرد' : mc.message}</div>
                        </div>
                        <span className="font-mono shrink-0" dir="ltr">
                          {mc.ok ? `✓ ${mc.latencyMs}ms` : `${mc.status}`}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {messages.map((m) => (
              <div key={m.id} className={`flex flex-col ${m.role === 'user' ? 'items-start' : 'items-end'}`}>
                <div
                  className={`p-3 rounded-2xl max-w-[96%] sm:max-w-[92%] space-y-2 text-xs ${
                    m.role === 'user'
                      ? 'bg-emerald-600 text-white rounded-tr-none'
                      : 'bg-white dark:bg-[#181614] border border-emerald-200/70 dark:border-emerald-800/40 text-slate-900 dark:text-slate-100 rounded-tl-none shadow-xs'
                  }`}
                >
                  {m.role === 'assistant' && m.thinking && (
                    <details open={m.streaming} className="rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/40 overflow-hidden">
                      <summary className="px-3 py-1.5 cursor-pointer text-[11px] font-bold text-amber-900 dark:text-amber-200 flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <Lightbulb size={12} className="text-amber-600" />
                          مراحل التفكير (Thought)
                        </span>
                        <ChevronDown size={12} />
                      </summary>
                      <div className="px-3 py-2 text-[11px] leading-relaxed whitespace-pre-wrap text-amber-950/85 dark:text-amber-100/85 border-t border-amber-200/50 dark:border-amber-800/30 max-h-48 overflow-y-auto">
                        {m.thinking}
                      </div>
                    </details>
                  )}

                  {m.role === 'assistant' && m.parts && m.parts.length > 0 && (
                    <div className="space-y-1">
                      {m.parts.map((p) => (
                        <div
                          key={p.id}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100/80 dark:bg-black/40 border border-slate-200/80 dark:border-white/10 text-[10px]"
                        >
                          {p.type === 'tool' ? (
                            <details>
                              <summary className="cursor-pointer flex items-center justify-between gap-2 font-bold">
                                <span className="flex items-center gap-1.5">
                                  <Wrench size={11} className="text-sky-600" />
                                  <span className="font-mono" dir="ltr">
                                    {p.tool}
                                  </span>
                                  {p.state?.title && <span className="font-normal opacity-80">· {p.state.title}</span>}
                                </span>
                                <span
                                  className={`px-1.5 py-0.5 rounded font-mono ${
                                    p.state?.status === 'completed'
                                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200'
                                      : p.state?.status === 'error'
                                        ? 'bg-rose-100 text-rose-800'
                                        : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {p.state?.status || 'running'}
                                </span>
                              </summary>
                              {p.state?.output && (
                                <pre className="mt-1.5 p-2 rounded bg-slate-900 text-slate-100 overflow-x-auto text-[10px] max-h-36" dir="ltr">
                                  {p.state.output}
                                </pre>
                              )}
                            </details>
                          ) : (
                            <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 font-medium">
                              <Activity size={10} className="text-emerald-600" />
                              <span>{p.text || p.description || p.type}</span>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  <div className={`prose prose-sm max-w-none leading-relaxed ${m.role === 'user' ? 'prose-invert text-white' : 'dark:prose-invert'}`}>
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {m.content || (m.streaming ? 'جاري التوليد المباشر...' : '')}
                    </ReactMarkdown>
                  </div>

                  {m.content && <RichMediaPreview content={m.content} variant="console" />}
                  <MessageAttachmentChips attachments={m.attachments} />

                  {m.sources && m.sources.length > 0 && (
                    <div className="pt-2 border-t border-emerald-200/50 dark:border-emerald-800/40 space-y-1">
                      <div className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">المصادر ({m.sources.length})</div>
                      {m.sources.map((s, i) => (
                        <a
                          key={`${s.url}-${i}`}
                          href={s.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block text-[10px] text-sky-700 dark:text-sky-300 hover:underline truncate"
                        >
                          [{i + 1}] {s.title}
                        </a>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 text-[9px] opacity-70 pt-1 border-t border-black/5 dark:border-white/5 font-mono" dir="ltr">
                    <span>
                      {m.agent ? `@${m.agent}` : ''} {m.model || ''}
                      {m.latencyMs ? ` · ${m.latencyMs}ms` : ''}
                    </span>
                    <span>{new Date(m.timestamp).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                </div>
              </div>
            ))}

            {bgTasks.some((t) => t.status === 'running') && (
              <div className="p-2.5 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/60 space-y-1.5 text-xs">
                <div className="flex items-center justify-between font-bold text-emerald-900 dark:text-emerald-200">
                  <span className="flex items-center gap-1.5">
                    <Loader2 size={13} className="animate-spin text-emerald-600" />
                    مهام تعمل في الخلفية ({bgTasks.filter((t) => t.status === 'running').length})
                  </span>
                  <button
                    type="button"
                    onClick={() => void loadSessionHistory(activeSessionId)}
                    className="text-[10px] underline"
                  >
                    تحديث الجلسة
                  </button>
                </div>
                {bgTasks
                  .filter((t) => t.status === 'running')
                  .map((t) => (
                    <div key={t.id} className="flex items-center justify-between gap-2 text-[11px] bg-white/80 dark:bg-black/30 px-2 py-1 rounded-lg">
                      <span className="truncate">{t.title || t.prompt}</span>
                      <button
                        type="button"
                        onClick={() => void cancelOpenCodeTask(t.id).then(() => listOpenCodeTasks().then(setBgTasks)).catch(() => {})}
                        className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold shrink-0"
                      >
                        إلغاء
                      </button>
                    </div>
                  ))}
              </div>
            )}

            {streamError && (
              <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-[11px] text-amber-900 dark:text-amber-200 flex items-start gap-2">
                <AlertCircle size={14} className="shrink-0 mt-0.5 text-amber-600" />
                <span>{streamError}</span>
              </div>
            )}
          </div>

          {/* Prompt Bar */}
          <form
            onSubmit={handleSendPrompt}
            onDragOver={(e) => {
              if (e.dataTransfer?.types?.includes('Files')) {
                e.preventDefault();
                setIsPromptDragOver(true);
              }
            }}
            onDragLeave={() => setIsPromptDragOver(false)}
            onDrop={(e) => {
              if (e.dataTransfer?.files?.length) {
                e.preventDefault();
                setIsPromptDragOver(false);
                void fileUploads.handleFilesSelected(e.dataTransfer.files);
              }
            }}
            className={`p-2.5 border-t bg-white dark:bg-[#141210] space-y-1.5 transition-colors ${
              isPromptDragOver
                ? 'border-emerald-500 ring-2 ring-emerald-500/25'
                : 'border-emerald-200/60 dark:border-emerald-800/40'
            }`}
          >
            <ChatAttachmentStrip
              attachments={fileUploads.attachments}
              uploading={fileUploads.uploading}
              defaultMode={fileUploads.defaultMode}
              onChangeDefaultMode={fileUploads.setDefaultMode}
              onToggleAttachmentMode={fileUploads.toggleAttachmentMode}
              onRemoveAttachment={fileUploads.removeAttachment}
              uploadError={fileUploads.uploadError}
              onClearError={() => fileUploads.setUploadError(null)}
            />

            <div className="flex items-center gap-1.5 flex-wrap">
              <ChatFileUploadButton
                onFilesSelected={(files) => void fileUploads.handleFilesSelected(files)}
                disabled={isStreaming}
                isUploading={fileUploads.isUploading}
                label="رفع ملفات"
              />
              <button
                type="button"
                onClick={() => setEnableThinking((v) => !v)}
                className={`px-2 py-0.5 rounded text-[10px] font-bold flex items-center gap-1 border ${enableThinking ? 'bg-amber-600 text-white border-amber-600' : 'bg-amber-50 dark:bg-[#1c1917] text-amber-800 dark:text-amber-200 border-amber-200 dark:border-white/10'}`}
              >
                <Lightbulb size={10} />
                تفكير (Thought)
              </button>
              <button
                type="button"
                onClick={() => setEnableWebSearch((v) => !v)}
                className={`px-2 py-0.5 rounded text-[10px] font-bold flex items-center gap-1 border ${enableWebSearch ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-emerald-50 dark:bg-[#1c1917] text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-white/10'}`}
              >
                <Globe size={10} />
                بحث الويب
              </button>
              <button
                type="button"
                onClick={() => setEnableTools((v) => !v)}
                className={`px-2 py-0.5 rounded text-[10px] font-bold flex items-center gap-1 border ${enableTools ? 'bg-sky-600 text-white border-sky-600' : 'bg-sky-50 dark:bg-[#1c1917] text-sky-800 dark:text-sky-200 border-sky-200 dark:border-white/10'}`}
              >
                <Wrench size={10} />
                الأدوات والمهام
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                onPaste={(e) => {
                  const files = e.clipboardData?.files;
                  if (files && files.length > 0) {
                    void fileUploads.handleFilesSelected(files);
                  }
                }}
                placeholder={fileUploads.attachments.length > 0 ? 'اكتب تعليمات التحليل أو التعديل للملفات المرفقة...' : `أرسل أمراً فورياً إلى @${activeAgent} (${activeModel})...`}
                className="flex-1 px-3 py-2 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/40 dark:bg-[#1c1917] text-xs outline-none focus:ring-1 focus:ring-emerald-500"
              />
              {isStreaming ? (
                <>
                  <button
                    type="button"
                    onClick={handleDetachToBackground}
                    className="px-2.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-xs font-bold flex items-center gap-1 shrink-0"
                    title="متابعة العمل في الخلفية دون إيقاف"
                  >
                    <Layers size={12} />
                    في الخلفية
                  </button>
                  <button
                    type="button"
                    onClick={handleInterrupt}
                    className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1 shrink-0"
                  >
                    <Square size={12} />
                    إيقاف
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={(!promptInput.trim() && fileUploads.attachments.length === 0) || fileUploads.isUploading}
                    onClick={() => void handleSendToBackground()}
                    className="px-2.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-xs font-bold flex items-center gap-1 disabled:opacity-45 shrink-0"
                    title="إطلاق مباشر في الخلفية"
                  >
                    <Play size={12} />
                    في الخلفية
                  </button>
                  <button
                    type="submit"
                    disabled={(!promptInput.trim() && fileUploads.attachments.length === 0) || fileUploads.isUploading}
                    className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 disabled:opacity-45 shrink-0"
                  >
                    <Send size={13} className="rtl:-scale-x-100" />
                    إرسال
                  </button>
                </>
              )}
            </div>
          </form>
        </div>
      )}

      {subTab === 'shared' && (
        <div className="flex-1 overflow-hidden">
          <OpenCodeSharedSpacePanel
            activeModel={activeModel}
            activeAgent={activeAgent}
            onMessageCountChange={setSharedCount}
          />
        </div>
      )}

      {subTab === 'agents' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-3 custom-scrollbar">
          {/* Active Tasks / Todos */}
          <div className="p-3 rounded-xl bg-white dark:bg-[#181614] border border-emerald-200/70 dark:border-emerald-800/40 space-y-2">
            <div className="text-xs font-bold text-emerald-950 dark:text-emerald-100 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <ListTodo size={14} className="text-emerald-600" />
                مهام الجلسة الجارية ({todos.length})
              </span>
              <span className="text-[10px] font-mono opacity-75" dir="ltr">
                {activeSessionId}
              </span>
            </div>
            {todos.length === 0 ? (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                لا توجد مهام نشطة حالياً. عند تنفيذ مهام متعددة الخطوات عبر الوكيل ستظهر هنا تلقائياً.
              </p>
            ) : (
              <div className="space-y-1.5">
                {todos.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/60 dark:border-emerald-800/40 text-xs"
                  >
                    <span className="flex items-center gap-1.5">
                      <CheckCircle2
                        size={13}
                        className={t.status === 'completed' ? 'text-emerald-600' : 'text-amber-500'}
                      />
                      <span>{t.content}</span>
                    </span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white dark:bg-black/40">
                      {t.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Registered Agents */}
          <div className="p-3 rounded-xl bg-white dark:bg-[#181614] border border-emerald-200/70 dark:border-emerald-800/40 space-y-2">
            <div className="text-xs font-bold text-emerald-950 dark:text-emerald-100 flex items-center gap-1.5">
              <Zap size={14} className="text-amber-600" />
              الوكلاء المتاحون ({agents.length})
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {agents.map((a) => {
                const selected = a.name === activeAgent;
                return (
                  <button
                    key={a.name}
                    type="button"
                    onClick={() => {
                      setActiveAgent(a.name);
                      setSubTab('chat');
                    }}
                    className={`p-2.5 rounded-xl border text-right space-y-1 transition-all ${
                      selected
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-emerald-50/50 dark:bg-[#1c1917] border-emerald-200/70 dark:border-emerald-800/40 hover:border-emerald-400'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-xs" dir="ltr">
                        @{a.name}
                      </span>
                      <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${selected ? 'bg-white/20' : 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200'}`}>
                        {a.mode}
                      </span>
                    </div>
                    <p className={`text-[10px] leading-relaxed ${selected ? 'text-white/90' : 'text-slate-600 dark:text-slate-300'}`}>
                      {a.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tools Inventory */}
          <div className="p-3 rounded-xl bg-white dark:bg-[#181614] border border-emerald-200/70 dark:border-emerald-800/40 space-y-2">
            <div className="text-xs font-bold text-emerald-950 dark:text-emerald-100 flex items-center gap-1.5">
              <Wrench size={14} className="text-sky-600" />
              أدوات OpenCode المدمجة ({serverStatus?.tools?.length || 0})
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {(serverStatus?.tools || []).map((tool) => (
                <div
                  key={tool.name}
                  className="p-2 rounded-lg bg-slate-50 dark:bg-black/30 border border-slate-200/80 dark:border-white/10 text-[11px]"
                >
                  <div className="flex items-center justify-between font-bold">
                    <span>{tool.title}</span>
                    <span className="font-mono text-[10px] text-sky-700 dark:text-sky-300" dir="ltr">
                      {tool.name}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-600 dark:text-slate-400 mt-0.5">{tool.description}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {subTab === 'terminal' && (
        <div className="flex-1 flex flex-col overflow-hidden bg-[#0b0f14] text-emerald-100 font-mono text-xs" dir="ltr">
          <div className="px-3 py-1.5 border-b border-slate-800 bg-[#111820] flex flex-wrap items-center justify-between gap-2 text-[10px]">
            <div className="flex items-center gap-2 text-emerald-300">
              <Terminal size={12} />
              <span>{envBadge}</span>
              <span className="text-slate-400 truncate max-w-[200px]">{serverStatus?.directory}</span>
            </div>
            <div className="flex items-center gap-1 flex-wrap">
              {['/status', '/tools', '/agents', '/models', 'opencode --version', 'opencode models', '/clear'].map((qCmd) => (
                <button
                  key={qCmd}
                  type="button"
                  onClick={() => runTerminalCommand(qCmd)}
                  className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px]"
                >
                  {qCmd}
                </button>
              ))}
              {termRunning && activeTermExecId && (
                <button
                  type="button"
                  onClick={killActiveTerminal}
                  className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold"
                >
                  Ctrl+C
                </button>
              )}
            </div>
          </div>

          <div ref={termScrollRef} className="flex-1 overflow-y-auto p-3 space-y-1 custom-scrollbar">
            {terminalLines.map((l) => (
              <pre
                key={l.id}
                className={`whitespace-pre-wrap break-words leading-relaxed text-[11px] ${
                  l.kind === 'cmd'
                    ? 'text-sky-300 font-bold'
                    : l.kind === 'stderr'
                      ? 'text-rose-400'
                      : l.kind === 'info'
                        ? 'text-amber-300'
                        : 'text-emerald-100'
                }`}
              >
                {l.text}
              </pre>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              runTerminalCommand();
            }}
            className="p-2 border-t border-slate-800 bg-[#111820] flex items-center gap-2"
          >
            <span className="text-emerald-400 font-bold">$</span>
            <input
              type="text"
              value={termCommand}
              onChange={(e) => setTermCommand(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowUp' && termHistory.length > 0) {
                  e.preventDefault();
                  const nextIdx = Math.min(termHistIdx + 1, termHistory.length - 1);
                  setTermHistIdx(nextIdx);
                  setTermCommand(termHistory[nextIdx]);
                } else if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  const nextIdx = termHistIdx - 1;
                  setTermHistIdx(nextIdx);
                  setTermCommand(nextIdx >= 0 ? termHistory[nextIdx] : '');
                }
              }}
              placeholder="اكتب أمراً (مثل /status أو opencode models أو ls)..."
              className="flex-1 bg-transparent text-emerald-100 placeholder:text-slate-500 outline-none text-xs"
            />
            <button
              type="submit"
              disabled={!termCommand.trim() || termRunning}
              className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] disabled:opacity-45"
            >
              {termRunning ? '...' : 'Run'}
            </button>
          </form>
        </div>
      )}

      {subTab === 'events' && (
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="px-3 py-1.5 border-b border-emerald-200/60 dark:border-emerald-800/40 bg-white dark:bg-[#141210] flex items-center justify-between text-[11px]">
            <span className="font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
              <Activity size={13} className="text-sky-600" />
              تدفق أحداث OpenCode SSE الحي (/api/opencode/events)
            </span>
            <button
              type="button"
              onClick={() => setEventsLog([])}
              className="px-2 py-0.5 rounded bg-slate-100 dark:bg-white/10 text-[10px] font-bold"
            >
              مسح السجل
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5 font-mono text-[10px]" dir="ltr">
            {eventsLog.length === 0 ? (
              <div className="text-center py-6 text-slate-500">بانتظار الأحداث...</div>
            ) : (
              [...eventsLog].reverse().map((ev) => (
                <div
                  key={ev.id}
                  className="p-2 rounded-lg bg-white dark:bg-[#141210] border border-slate-200 dark:border-white/10 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sky-700 dark:text-sky-300">{ev.type}</span>
                    <span className="text-slate-400">{new Date(ev.timestamp).toLocaleTimeString()}</span>
                  </div>
                  <pre className="text-[10px] text-slate-600 dark:text-slate-300 overflow-x-auto max-h-24">
                    {JSON.stringify(ev.properties, null, 2)}
                  </pre>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
