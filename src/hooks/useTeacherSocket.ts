import { useCallback, useEffect, useRef, useState } from 'react';
import {
  activateStaticVirtualLab,
  buildStaticMonitorSvg,
  getStaticFile,
  getStaticFileTextPreview,
  loadStaticSnapshot,
  openStaticChannel,
  saveStaticFile,
  saveStaticSnapshot,
  scanStaticNetwork,
} from '../lib/staticLabEngine';
import type {
  Assignment,
  ComputerNode,
  DiscoveredHost,
  InternetMode,
  InternetPolicy,
  LabSnapshot,
  StoredFileMeta,
} from '../types';

export type BackendMode = 'server' | 'static';

export function getCustomServerOrigin(): string {
  try {
    return localStorage.getItem('bt_custom_server_origin') || '';
  } catch {
    return '';
  }
}

export function setCustomServerOrigin(origin: string): void {
  try {
    const clean = origin.trim().replace(/\/+$/, '');
    if (clean) localStorage.setItem('bt_custom_server_origin', clean);
    else localStorage.removeItem('bt_custom_server_origin');
  } catch {
    // ignore
  }
}

export function useTeacherSocket(enabled: boolean) {
  const [snapshot, setSnapshot] = useState<LabSnapshot | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [backendMode, setBackendMode] = useState<BackendMode>('server');
  const [error, setError] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const modeRef = useRef<BackendMode>('server');

  const getApiBase = useCallback(() => {
    const custom = getCustomServerOrigin();
    return custom || '';
  }, []);

  const commitStaticSnapshot = useCallback((updater: (prev: LabSnapshot) => LabSnapshot) => {
    setSnapshot((prev) => {
      const base = prev || loadStaticSnapshot();
      const next = updater(base);
      saveStaticSnapshot(next);
      channelRef.current?.postMessage({ type: 'lab:snapshot', payload: next });
      return next;
    });
  }, []);

  const activateStaticMode = useCallback(() => {
    modeRef.current = 'static';
    setBackendMode('static');
    setWsConnected(true);
    setError(null);
    const initial = loadStaticSnapshot();
    setSnapshot(initial);

    if (!channelRef.current) {
      const ch = openStaticChannel();
      channelRef.current = ch;
      if (ch) {
        ch.onmessage = (event) => {
          const msg = event.data;
          if (!msg || typeof msg !== 'object') return;
          if (msg.type === 'lab:snapshot') {
            setSnapshot(msg.payload as LabSnapshot);
          } else if (msg.type === 'student:register' || msg.type === 'student:heartbeat' || msg.type === 'student:frame') {
            setSnapshot((prev) => {
              const base = prev || loadStaticSnapshot();
              const payload = msg.payload || {};
              const targetId = payload.requestedId || payload.computerId;
              let target = targetId
                ? base.computers.find((c) => c.id === targetId)
                : base.computers.find((c) => c.status === 'offline' || c.connectionType === 'virtual-lab');
              if (!target) target = base.computers[0];
              if (!target) return base;

              const updated: ComputerNode = {
                ...target,
                studentName: payload.studentName ?? target.studentName,
                studentNo: payload.studentNo ?? target.studentNo,
                activeApp: payload.activeApp ?? target.activeApp,
                activeUrl: payload.activeUrl ?? target.activeUrl,
                screenFrame: payload.screenFrame ?? target.screenFrame,
                connectionType: 'real-browser',
                status: base.broadcast.active
                  ? 'broadcast'
                  : target.status === 'locked'
                    ? 'locked'
                    : 'online',
                cpuPercent: payload.cpuPercent ?? 14,
                ramPercent: payload.ramPercent ?? 32,
                lastSeen: new Date().toISOString(),
              };

              const next: LabSnapshot = {
                ...base,
                computers: base.computers.map((c) => (c.id === updated.id ? updated : c)),
              };
              saveStaticSnapshot(next);
              if (msg.type === 'student:register') {
                ch.postMessage({
                  type: 'student:welcome',
                  payload: {
                    computer: updated,
                    internetPolicy: base.internetPolicy,
                    assignments: base.assignments,
                    broadcast: base.broadcast,
                  },
                });
              }
              return next;
            });
          } else if (msg.type === 'student:submit') {
            const latest = loadStaticSnapshot();
            setSnapshot(latest);
          }
        };
      }
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let disposed = false;

    const customOrigin = getCustomServerOrigin();
    const isLikelyStaticHost =
      !customOrigin &&
      (window.location.protocol === 'file:' || window.location.hostname.endsWith('github.io'));

    const init = async () => {
      if (isLikelyStaticHost) {
        activateStaticMode();
        return;
      }

      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 2000);
        const res = await fetch(`${getApiBase()}/api/lab/snapshot`, { signal: controller.signal });
        clearTimeout(timeoutId);
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || !contentType.includes('application/json')) {
          activateStaticMode();
          return;
        }
        const data = (await res.json()) as LabSnapshot;
        if (disposed) return;
        modeRef.current = 'server';
        setBackendMode('server');
        setSnapshot(data);
        setError(null);
        connectWs();
      } catch {
        if (!disposed) activateStaticMode();
      }
    };

    const connectWs = () => {
      if (disposed || modeRef.current !== 'server') return;
      const custom = getCustomServerOrigin();
      let wsUrl = '';
      if (custom) {
        try {
          const parsed = new URL(custom);
          const wsProto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
          wsUrl = `${wsProto}//${parsed.host}/ws?role=teacher`;
        } catch {
          activateStaticMode();
          return;
        }
      } else {
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        wsUrl = `${proto}//${window.location.host}/ws?role=teacher`;
      }

      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setWsConnected(true);
        setError(null);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data));
          if (msg.type === 'lab:snapshot') {
            setSnapshot(msg.payload as LabSnapshot);
          } else if (msg.type === 'lab:pc-updated') {
            const updated = msg.payload as ComputerNode;
            setSnapshot((prev) => {
              if (!prev) return prev;
              const exists = prev.computers.some((c) => c.id === updated.id);
              const nextComputers = exists
                ? prev.computers.map((c) => (c.id === updated.id ? updated : c))
                : [...prev.computers, updated];
              return { ...prev, computers: nextComputers };
            });
          } else if (msg.type === 'lab:assignments-updated') {
            setSnapshot((prev) =>
              prev ? { ...prev, assignments: msg.payload as Assignment[] } : prev
            );
          } else if (msg.type === 'lab:policy-updated') {
            setSnapshot((prev) =>
              prev ? { ...prev, internetPolicy: msg.payload as InternetPolicy } : prev
            );
          }
        } catch {
          // ignore
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (!disposed && modeRef.current === 'server') {
          reconnectTimerRef.current = setTimeout(connectWs, 3000);
        }
      };

      ws.onerror = () => {
        setWsConnected(false);
      };
    };

    init();

    return () => {
      disposed = true;
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      wsRef.current?.close();
      channelRef.current?.close();
      channelRef.current = null;
    };
  }, [enabled, activateStaticMode, getApiBase]);

  const sendWs = useCallback((type: string, payload: unknown) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type, payload }));
    }
  }, []);

  const sendCommand = useCallback(
    (
      targetIds: string[],
      command: 'lock' | 'unlock' | 'mute' | 'unmute' | 'message' | 'open-url' | 'restart' | 'shutdown',
      extra?: { message?: string; url?: string }
    ) => {
      if (modeRef.current === 'server') {
        sendWs('teacher:command', { targetIds, command, ...extra });
        return;
      }

      commitStaticSnapshot((prev) => {
        const all = targetIds.length === 0;
        const nextComputers = prev.computers.map((pc) => {
          if (!all && !targetIds.includes(pc.id)) return pc;
          if (command === 'lock') {
            return {
              ...pc,
              status: pc.status === 'offline' ? ('offline' as const) : ('locked' as const),
              lockMessage: extra?.message || 'Ekran öğretmen tarafından kilitlendi.',
            };
          }
          if (command === 'unlock') {
            return { ...pc, status: pc.status === 'offline' ? ('offline' as const) : ('online' as const) };
          }
          if (command === 'mute') return { ...pc, muted: true };
          if (command === 'unmute') return { ...pc, muted: false };
          if (command === 'message') return { ...pc, lastMessage: extra?.message || '' };
          if (command === 'open-url') {
            const url = extra?.url || '';
            const app = `Chrome · ${url}`;
            return {
              ...pc,
              activeUrl: url,
              activeApp: app,
              screenFrame:
                pc.connectionType === 'virtual-lab' && pc.status !== 'offline'
                  ? buildStaticMonitorSvg(pc.id, pc.studentName || pc.name, app, url)
                  : pc.screenFrame,
            };
          }
          if (command === 'restart' || command === 'shutdown') {
            return {
              ...pc,
              status: 'offline' as const,
              screenFrame: null,
              activeApp: command === 'restart' ? 'Yeniden başlatılıyor...' : 'Kapatıldı',
            };
          }
          return pc;
        });
        return { ...prev, computers: nextComputers };
      });
      channelRef.current?.postMessage({ type: 'teacher:command', payload: { targetIds, command, ...extra } });
    },
    [sendWs, commitStaticSnapshot]
  );

  const updatePolicy = useCallback(
    (policy: Pick<InternetPolicy, 'mode' | 'blacklist' | 'whitelist'>) => {
      if (modeRef.current === 'server') {
        sendWs('teacher:policy', policy);
        return;
      }
      const nextPolicy: InternetPolicy = {
        ...policy,
        updatedAt: new Date().toISOString(),
      };
      commitStaticSnapshot((prev) => ({ ...prev, internetPolicy: nextPolicy }));
      channelRef.current?.postMessage({ type: 'policy:updated', payload: nextPolicy });
    },
    [sendWs, commitStaticSnapshot]
  );

  const updatePcPolicy = useCallback(
    (targetIds: string[], mode: InternetMode | null) => {
      if (modeRef.current === 'server') {
        sendWs('teacher:pc-policy', { targetIds, mode });
        return;
      }
      commitStaticSnapshot((prev) => ({
        ...prev,
        computers: prev.computers.map((pc) =>
          targetIds.length === 0 || targetIds.includes(pc.id)
            ? { ...pc, internetOverride: mode }
            : pc
        ),
      }));
    },
    [sendWs, commitStaticSnapshot]
  );

  const sendBroadcast = useCallback(
    (payload: {
      active: boolean;
      title?: string;
      message?: string;
      imageData?: string | null;
      urlToShow?: string | null;
      targetComputerIds?: string[];
    }) => {
      if (modeRef.current === 'server') {
        sendWs('teacher:broadcast', payload);
        return;
      }
      const nextBroadcast = {
        active: payload.active,
        title: payload.title || 'Öğretmen Ekranı Paylaşımı',
        message: payload.message || '',
        imageData: payload.imageData ?? null,
        urlToShow: payload.urlToShow ?? null,
        targetComputerIds: payload.targetComputerIds || [],
        startedAt: payload.active ? new Date().toISOString() : null,
      };
      commitStaticSnapshot((prev) => ({
        ...prev,
        broadcast: nextBroadcast,
        computers: prev.computers.map((pc) => {
          if (pc.status === 'offline') return pc;
          const targeted =
            nextBroadcast.targetComputerIds.length === 0 ||
            nextBroadcast.targetComputerIds.includes(pc.id);
          if (nextBroadcast.active && targeted) return { ...pc, status: 'broadcast' as const };
          if (!nextBroadcast.active && pc.status === 'broadcast') return { ...pc, status: 'online' as const };
          return pc;
        }),
      }));
      channelRef.current?.postMessage({ type: 'broadcast:updated', payload: nextBroadcast });
    },
    [sendWs, commitStaticSnapshot]
  );

  const sendRemoteInput = useCallback(
    (
      pcId: string,
      payload: { cursor?: { x: number; y: number; label: string } | null; keyText?: string; action?: string }
    ) => {
      if (modeRef.current === 'server') {
        sendWs('teacher:remote-input', { pcId, ...payload });
        return;
      }
      commitStaticSnapshot((prev) => ({
        ...prev,
        computers: prev.computers.map((pc) =>
          pc.id === pcId ? { ...pc, remoteCursor: payload.cursor ?? null } : pc
        ),
      }));
      channelRef.current?.postMessage({ type: 'command:remote-input', payload: { pcId, ...payload } });
    },
    [sendWs, commitStaticSnapshot]
  );

  const uploadFile = useCallback(
    async (file: File): Promise<StoredFileMeta> => {
      if (modeRef.current === 'static') {
        return saveStaticFile(file);
      }
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Dosya okunamadı.'));
        reader.readAsDataURL(file);
      });
      const res = await fetch(`${getApiBase()}/api/files`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: file.name,
          mimeType: file.type || 'application/octet-stream',
          base64Data,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Dosya yüklenemedi.');
      }
      return (await res.json()) as StoredFileMeta;
    },
    [getApiBase]
  );

  const downloadStoredFile = useCallback(
    (file: StoredFileMeta) => {
      if (modeRef.current === 'server') {
        const link = document.createElement('a');
        link.href = `${getApiBase()}/api/files/${file.id}`;
        link.download = file.name;
        link.click();
        return;
      }
      const staticItem = getStaticFile(file.id);
      if (!staticItem) return;
      const link = document.createElement('a');
      link.href = staticItem.dataUrl;
      link.download = staticItem.meta.name;
      link.click();
    },
    [getApiBase]
  );

  const previewStoredFile = useCallback(
    async (fileId: string): Promise<string> => {
      if (modeRef.current === 'static') {
        return getStaticFileTextPreview(fileId) || '(Dosya bulunamadı)';
      }
      const res = await fetch(`${getApiBase()}/api/files/${fileId}/preview`);
      if (!res.ok) return '(Önizleme alınamadı)';
      const data = await res.json();
      return data.text || '(Boş dosya)';
    },
    [getApiBase]
  );

  const createAssignment = useCallback(
    async (data: {
      title: string;
      description: string;
      dueTime: string;
      targetComputerIds: string[];
      attachment: StoredFileMeta | null;
    }) => {
      if (modeRef.current === 'static') {
        const created: Assignment = {
          id: `asg-${Date.now()}`,
          title: data.title,
          description: data.description,
          dueTime: data.dueTime,
          targetComputerIds: data.targetComputerIds,
          attachment: data.attachment,
          createdAt: new Date().toISOString(),
          submissions: [],
        };
        commitStaticSnapshot((prev) => ({
          ...prev,
          assignments: [created, ...prev.assignments],
        }));
        channelRef.current?.postMessage({ type: 'assignment:new', payload: created });
        return created;
      }
      const res = await fetch(`${getApiBase()}/api/assignments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error('Ödev oluşturulamadı.');
      return (await res.json()) as Assignment;
    },
    [getApiBase, commitStaticSnapshot]
  );

  const deleteAssignment = useCallback(
    async (id: string) => {
      if (modeRef.current === 'static') {
        commitStaticSnapshot((prev) => ({
          ...prev,
          assignments: prev.assignments.filter((a) => a.id !== id),
        }));
        return;
      }
      await fetch(`${getApiBase()}/api/assignments/${id}`, { method: 'DELETE' });
    },
    [getApiBase, commitStaticSnapshot]
  );

  const gradeSubmission = useCallback(
    async (assignmentId: string, submissionId: string, grade: string, teacherFeedback: string) => {
      if (modeRef.current === 'static') {
        commitStaticSnapshot((prev) => ({
          ...prev,
          assignments: prev.assignments.map((a) =>
            a.id !== assignmentId
              ? a
              : {
                  ...a,
                  submissions: a.submissions.map((s) =>
                    s.id === submissionId ? { ...s, grade, teacherFeedback } : s
                  ),
                }
          ),
        }));
        return;
      }
      await fetch(`${getApiBase()}/api/assignments/${assignmentId}/grade`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ submissionId, grade, teacherFeedback }),
      });
    },
    [getApiBase, commitStaticSnapshot]
  );

  const toggleVirtualLab = useCallback(
    async (action: 'start' | 'stop') => {
      if (modeRef.current === 'static') {
        commitStaticSnapshot((prev) => activateStaticVirtualLab(prev, action === 'start'));
        return;
      }
      await fetch(`${getApiBase()}/api/lab/virtual-clients`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const res = await fetch(`${getApiBase()}/api/lab/snapshot`);
      if (res.ok) setSnapshot(await res.json());
    },
    [getApiBase, commitStaticSnapshot]
  );

  const addComputer = useCallback(
    async (name?: string, ip?: string) => {
      if (modeRef.current === 'static') {
        commitStaticSnapshot((prev) => {
          const nextNum = prev.computers.length + 1;
          const padded = String(nextNum).padStart(2, '0');
          const created: ComputerNode = {
            id: `PC-${padded}`,
            deskNumber: nextNum,
            name: name || `Masa ${padded}`,
            ip: ip || `${prev.discoveryConfig.subnetPrefix}${100 + nextNum}`,
            mac: `00:1B:44:11:3A:${nextNum.toString(16).padStart(2, '0').toUpperCase()}`,
            hostname: `LAB-PC${padded}`,
            studentName: '',
            studentNo: '',
            os: 'Windows 11 Edu',
            activeApp: 'Bağlantı bekleniyor',
            activeUrl: '',
            cpuPercent: 0,
            ramPercent: 0,
            status: 'offline',
            connectionType: 'unconnected',
            muted: false,
            internetOverride: null,
            lockMessage: 'Ekran öğretmen tarafından kilitlendi.',
            lastMessage: null,
            lastSeen: '',
            screenFrame: null,
            remoteCursor: null,
          };
          return { ...prev, computers: [...prev.computers, created] };
        });
        return;
      }
      await fetch(`${getApiBase()}/api/lab/computers/add`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, ip }),
      });
    },
    [getApiBase, commitStaticSnapshot]
  );

  const updateComputer = useCallback(
    async (id: string, data: { name?: string; ip?: string; studentName?: string; studentNo?: string }) => {
      if (modeRef.current === 'static') {
        commitStaticSnapshot((prev) => ({
          ...prev,
          computers: prev.computers.map((pc) => (pc.id === id ? { ...pc, ...data } : pc)),
        }));
        return;
      }
      await fetch(`${getApiBase()}/api/lab/computers/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
    },
    [getApiBase, commitStaticSnapshot]
  );

  const removeComputer = useCallback(
    async (id: string) => {
      if (modeRef.current === 'static') {
        commitStaticSnapshot((prev) => ({
          ...prev,
          computers: prev.computers.filter((pc) => pc.id !== id),
        }));
        return;
      }
      await fetch(`${getApiBase()}/api/lab/computers/${id}`, { method: 'DELETE' });
    },
    [getApiBase, commitStaticSnapshot]
  );

  const updateLabSettings = useCallback(
    async (payload: Record<string, unknown>) => {
      if (modeRef.current === 'static') {
        commitStaticSnapshot((prev) => ({
          ...prev,
          ...(payload.classroomName ? { classroomName: String(payload.classroomName) } : {}),
          ...(payload.teacherName ? { teacherName: String(payload.teacherName) } : {}),
          ...(payload.discoveryConfig
            ? {
                discoveryConfig: {
                  ...prev.discoveryConfig,
                  ...(payload.discoveryConfig as LabSnapshot['discoveryConfig']),
                },
              }
            : {}),
        }));
        return;
      }
      await fetch(`${getApiBase()}/api/lab/settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    },
    [getApiBase, commitStaticSnapshot]
  );

  const scanNetwork = useCallback(
    async (subnetPrefix: string, startOctet: number, endOctet: number): Promise<DiscoveredHost[]> => {
      if (modeRef.current === 'static') {
        const snap = snapshot || loadStaticSnapshot();
        return scanStaticNetwork(snap, subnetPrefix, startOctet, endOctet);
      }
      const res = await fetch(`${getApiBase()}/api/network/scan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subnetPrefix, startOctet, endOctet }),
      });
      const data = await res.json();
      return data.hosts || [];
    },
    [getApiBase, snapshot]
  );

  return {
    snapshot,
    wsConnected,
    backendMode,
    error,
    sendCommand,
    updatePolicy,
    updatePcPolicy,
    sendBroadcast,
    sendRemoteInput,
    uploadFile,
    downloadStoredFile,
    previewStoredFile,
    createAssignment,
    deleteAssignment,
    gradeSubmission,
    toggleVirtualLab,
    addComputer,
    updateComputer,
    removeComputer,
    updateLabSettings,
    scanNetwork,
  };
}
