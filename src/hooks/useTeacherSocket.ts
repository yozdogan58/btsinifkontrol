import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  Assignment,
  DiscoveredHost,
  InternetMode,
  InternetPolicy,
  LabSnapshot,
  StoredFileMeta,
} from '../types';

export function useTeacherSocket(enabled: boolean) {
  const [snapshot, setSnapshot] = useState<LabSnapshot | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchInitialSnapshot = useCallback(async () => {
    try {
      const res = await fetch('/api/lab/snapshot');
      if (res.ok) {
        const data = (await res.json()) as LabSnapshot;
        setSnapshot(data);
        setError(null);
      }
    } catch {
      setError('Sunucuya bağlanılamadı.');
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let disposed = false;

    fetchInitialSnapshot();

    const connect = () => {
      if (disposed) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws?role=teacher`);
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
            const updated = msg.payload;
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
          // ignore malformed frames
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (!disposed) {
          reconnectTimerRef.current = setTimeout(connect, 2500);
        }
      };

      ws.onerror = () => {
        setWsConnected(false);
      };
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {
          // ignore
        }
      }
    };
  }, [enabled, fetchInitialSnapshot]);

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
      sendWs('teacher:command', { targetIds, command, ...extra });
    },
    [sendWs]
  );

  const updatePolicy = useCallback(
    (policy: Pick<InternetPolicy, 'mode' | 'blacklist' | 'whitelist'>) => {
      sendWs('teacher:policy', policy);
    },
    [sendWs]
  );

  const updatePcPolicy = useCallback(
    (targetIds: string[], mode: InternetMode | null) => {
      sendWs('teacher:pc-policy', { targetIds, mode });
    },
    [sendWs]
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
      sendWs('teacher:broadcast', payload);
    },
    [sendWs]
  );

  const sendRemoteInput = useCallback(
    (
      pcId: string,
      payload: { cursor?: { x: number; y: number; label: string } | null; keyText?: string; action?: string }
    ) => {
      sendWs('teacher:remote-input', { pcId, ...payload });
    },
    [sendWs]
  );

  const uploadFile = useCallback(async (file: File): Promise<StoredFileMeta> => {
    const base64Data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Dosya okunamadı.'));
      reader.readAsDataURL(file);
    });
    const res = await fetch('/api/files', {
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
  }, []);

  const createAssignment = useCallback(
    async (data: {
      title: string;
      description: string;
      dueTime: string;
      targetComputerIds: string[];
      attachment: StoredFileMeta | null;
    }) => {
      const res = await fetch('/api/assignments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error('Ödev oluşturulamadı.');
      return (await res.json()) as Assignment;
    },
    []
  );

  const deleteAssignment = useCallback(async (id: string) => {
    await fetch(`/api/assignments/${id}`, { method: 'DELETE' });
  }, []);

  const gradeSubmission = useCallback(
    async (assignmentId: string, submissionId: string, grade: string, teacherFeedback: string) => {
      await fetch(`/api/assignments/${assignmentId}/grade`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ submissionId, grade, teacherFeedback }),
      });
    },
    []
  );

  const toggleVirtualLab = useCallback(async (action: 'start' | 'stop') => {
    await fetch('/api/lab/virtual-clients', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    });
    await fetchInitialSnapshot();
  }, [fetchInitialSnapshot]);

  const addComputer = useCallback(async (name?: string, ip?: string) => {
    await fetch('/api/lab/computers/add', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, ip }),
    });
  }, []);

  const updateComputer = useCallback(
    async (id: string, data: { name?: string; ip?: string; studentName?: string; studentNo?: string }) => {
      await fetch(`/api/lab/computers/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
    },
    []
  );

  const removeComputer = useCallback(async (id: string) => {
    await fetch(`/api/lab/computers/${id}`, { method: 'DELETE' });
  }, []);

  const updateLabSettings = useCallback(async (payload: Record<string, unknown>) => {
    await fetch('/api/lab/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  }, []);

  const scanNetwork = useCallback(
    async (subnetPrefix: string, startOctet: number, endOctet: number): Promise<DiscoveredHost[]> => {
      const res = await fetch('/api/network/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subnetPrefix, startOctet, endOctet }),
      });
      const data = await res.json();
      return data.hosts || [];
    },
    []
  );

  return {
    snapshot,
    wsConnected,
    error,
    sendCommand,
    updatePolicy,
    updatePcPolicy,
    sendBroadcast,
    sendRemoteInput,
    uploadFile,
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
