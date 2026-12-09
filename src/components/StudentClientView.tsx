import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FolderUp,
  Globe,
  Lock,
  MonitorPlay,
  MousePointer2,
  Presentation,
  Send,
  ShieldAlert,
  StopCircle,
  VolumeX,
} from 'lucide-react';
import { getCustomServerOrigin } from '../hooks/useTeacherSocket';
import {
  applyStaticAssignmentSubmission,
  getStaticFile,
  loadStaticSnapshot,
  openStaticChannel,
  saveStaticFile,
  saveStaticSnapshot,
} from '../lib/staticLabEngine';
import type {
  Assignment,
  BroadcastState,
  ComputerNode,
  InternetPolicy,
  LabSnapshot,
  StoredFileMeta,
} from '../types';

interface StudentClientViewProps {
  requestedPcId?: string;
  onExitToTeacher?: () => void;
}

function checkUrlAllowed(rawUrl: string, policy: InternetPolicy | null): { allowed: boolean; reason?: string } {
  if (!policy) return { allowed: true };
  if (policy.mode === 'unrestricted') return { allowed: true };
  if (policy.mode === 'blocked') {
    return { allowed: false, reason: 'Öğretmen tüm sınıf için internet erişimini kapattı.' };
  }

  const host = rawUrl
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .split('/')[0];

  if (!host) return { allowed: true };

  if (policy.mode === 'blacklist') {
    const blocked = policy.blacklist.some((d) => host === d || host.endsWith(`.${d}`));
    if (blocked) {
      return { allowed: false, reason: `"${host}" adresi öğretmen kara listesinde engellendi.` };
    }
    return { allowed: true };
  }

  if (policy.mode === 'whitelist') {
    const allowed = policy.whitelist.some((d) => host === d || host.endsWith(`.${d}`));
    if (!allowed) {
      return {
        allowed: false,
        reason: `Sınav / Odak modu aktif. "${host}" izinli siteler listesinde değil.`,
      };
    }
    return { allowed: true };
  }

  return { allowed: true };
}

export const StudentClientView: React.FC<StudentClientViewProps> = ({
  requestedPcId,
  onExitToTeacher,
}) => {
  const [connected, setConnected] = useState(false);
  const [staticMode, setStaticMode] = useState(false);
  const [computer, setComputer] = useState<ComputerNode | null>(null);
  const [policy, setPolicy] = useState<InternetPolicy | null>(null);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [broadcast, setBroadcast] = useState<BroadcastState | null>(null);
  const [lockedMessage, setLockedMessage] = useState<string | null>(null);
  const [teacherToast, setTeacherToast] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [remoteCursor, setRemoteCursor] = useState<{ x: number; y: number; label: string } | null>(null);

  const [studentName, setStudentName] = useState('Öğrenci');
  const [studentNo, setStudentNo] = useState('101');
  const [urlInput, setUrlInput] = useState('eba.gov.tr');
  const [activeUrl, setActiveUrl] = useState('eba.gov.tr');
  const [urlBlockReason, setUrlBlockReason] = useState<string | null>(null);
  const [codeEditorText, setCodeEditorText] = useState(
    '# Python Uygulama Çalışma Alanı\nfor i in range(1, 6):\n    print("BT Sınıfı Adım:", i)\n'
  );

  const [sharingDesktop, setSharingDesktop] = useState(false);
  const [submittingAsgId, setSubmittingAsgId] = useState<string | null>(null);
  const [submittedIds, setSubmittedIds] = useState<Record<string, string>>({});

  const wsRef = useRef<WebSocket | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const desktopStreamRef = useRef<MediaStream | null>(null);
  const shareTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const computerRef = useRef<ComputerNode | null>(null);

  useEffect(() => {
    computerRef.current = computer;
  }, [computer]);

  const renderWorkspaceCanvasFrame = useCallback((): string => {
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 270;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 480, 270);

    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, 480, 28);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '11px monospace';
    ctx.fillText(`BT Öğrenci Çalışma Alanı · https://${activeUrl}`, 12, 18);

    ctx.fillStyle = '#1e293b';
    ctx.fillRect(14, 40, 452, 195);

    ctx.fillStyle = '#38bdf8';
    ctx.font = '11px monospace';
    const lines = codeEditorText.split('\n').slice(0, 10);
    lines.forEach((line, idx) => {
      ctx.fillText(line.slice(0, 56), 24, 62 + idx * 17);
    });

    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 246, 480, 24);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '10px monospace';
    ctx.fillText(`${computerRef.current?.id || 'Öğrenci'} · ${studentName}`, 12, 262);

    return canvas.toDataURL('image/jpeg', 0.65);
  }, [activeUrl, codeEditorText, studentName]);

  useEffect(() => {
    let disposed = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const customOrigin = getCustomServerOrigin();
    const isLikelyStaticHost =
      !customOrigin &&
      (window.location.protocol === 'file:' || window.location.hostname.endsWith('github.io'));

    const activateStaticStudent = () => {
      if (disposed) return;
      setStaticMode(true);
      setConnected(true);
      const snap = loadStaticSnapshot();
      const targetPc =
        (requestedPcId ? snap.computers.find((c) => c.id === requestedPcId) : null) ||
        snap.computers.find((c) => c.status === 'offline' || c.connectionType === 'virtual-lab') ||
        snap.computers[0];

      if (targetPc) {
        const updatedPc: ComputerNode = {
          ...targetPc,
          studentName,
          studentNo,
          connectionType: 'real-browser',
          status: snap.broadcast.active ? 'broadcast' : targetPc.status === 'locked' ? 'locked' : 'online',
          activeApp: 'Ders Çalışma Alanı',
          activeUrl,
          screenFrame: renderWorkspaceCanvasFrame(),
          lastSeen: new Date().toISOString(),
        };
        setComputer(updatedPc);
        const nextSnap: LabSnapshot = {
          ...snap,
          computers: snap.computers.map((c) => (c.id === updatedPc.id ? updatedPc : c)),
        };
        saveStaticSnapshot(nextSnap);
        setPolicy(snap.internetPolicy);
        setAssignments(snap.assignments);
        setBroadcast(snap.broadcast);
        if (updatedPc.status === 'locked') setLockedMessage(updatedPc.lockMessage);
      }

      const ch = openStaticChannel();
      channelRef.current = ch;
      if (ch) {
        ch.postMessage({
          type: 'student:register',
          payload: {
            requestedId: requestedPcId || targetPc?.id,
            studentName,
            studentNo,
            activeApp: 'Ders Çalışma Alanı',
            activeUrl,
            screenFrame: renderWorkspaceCanvasFrame(),
          },
        });

        ch.onmessage = (event) => {
          const msg = event.data;
          if (!msg || typeof msg !== 'object') return;
          const myId = computerRef.current?.id;

          if (msg.type === 'lab:snapshot') {
            const next = msg.payload as LabSnapshot;
            setPolicy(next.internetPolicy);
            setAssignments(next.assignments);
            setBroadcast(next.broadcast);
            const me = next.computers.find((c) => c.id === myId);
            if (me) {
              setComputer(me);
              setLockedMessage(me.status === 'locked' ? me.lockMessage : null);
            }
          } else if (msg.type === 'teacher:command') {
            const { targetIds, command, message, url } = msg.payload || {};
            const targetsAll = !Array.isArray(targetIds) || targetIds.length === 0;
            if (!targetsAll && myId && !targetIds.includes(myId)) return;
            if (command === 'lock') setLockedMessage(message || 'Ekran öğretmen tarafından kilitlendi.');
            if (command === 'unlock') setLockedMessage(null);
            if (command === 'mute') setMuted(true);
            if (command === 'unmute') setMuted(false);
            if (command === 'message') setTeacherToast(message || '');
            if (command === 'open-url' && url) {
              const clean = String(url).replace(/^https?:\/\//, '');
              setUrlInput(clean);
              setActiveUrl(clean);
            }
          } else if (msg.type === 'policy:updated') {
            setPolicy(msg.payload);
          } else if (msg.type === 'broadcast:updated') {
            setBroadcast(msg.payload);
          } else if (msg.type === 'assignment:new') {
            const incoming = msg.payload as Assignment;
            setAssignments((prev) => [incoming, ...prev.filter((a) => a.id !== incoming.id)]);
            setTeacherToast(`Yeni ödev geldi: ${incoming.title}`);
          } else if (msg.type === 'command:remote-input') {
            if (msg.payload?.pcId && msg.payload.pcId !== myId) return;
            if (msg.payload?.cursor !== undefined) setRemoteCursor(msg.payload.cursor);
            if (msg.payload?.keyText) {
              setCodeEditorText((prev) => `${prev}\n# Öğretmen Notu: ${msg.payload.keyText}`);
            }
          }
        };
      }
    };

    const connectWs = async () => {
      if (disposed) return;
      if (isLikelyStaticHost) {
        activateStaticStudent();
        return;
      }

      try {
        const res = await fetch(`${customOrigin}/api/lab/snapshot`);
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || !contentType.includes('application/json')) {
          activateStaticStudent();
          return;
        }
      } catch {
        activateStaticStudent();
        return;
      }

      let wsUrl = '';
      if (customOrigin) {
        const parsed = new URL(customOrigin);
        const wsProto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
        wsUrl = `${wsProto}//${parsed.host}/ws?role=student`;
      } else {
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        wsUrl = `${proto}//${window.location.host}/ws?role=student`;
      }

      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setStaticMode(false);
        setConnected(true);
        ws.send(
          JSON.stringify({
            type: 'student:register',
            payload: {
              requestedId: requestedPcId || undefined,
              hostname: navigator.userAgent.includes('Win') ? 'WIN-OGRENCI' : 'WEB-OGRENCI',
              os: navigator.platform || 'Web Tarayıcı',
              studentName,
              studentNo,
              connectionType: 'real-browser',
              activeApp: 'Ders Çalışma Alanı',
              activeUrl,
              cpuPercent: 14,
              ramPercent: 32,
              screenFrame: renderWorkspaceCanvasFrame(),
            },
          })
        );
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data));
          if (msg.type === 'student:welcome') {
            setComputer(msg.payload.computer);
            setPolicy(msg.payload.internetPolicy);
            setAssignments(msg.payload.assignments || []);
            setBroadcast(msg.payload.broadcast || null);
            if (msg.payload.computer?.status === 'locked') {
              setLockedMessage(msg.payload.computer.lockMessage);
            }
          } else if (msg.type === 'command:lock') {
            setLockedMessage(msg.payload?.message || 'Ekran öğretmen tarafından kilitlendi.');
          } else if (msg.type === 'command:unlock') {
            setLockedMessage(null);
          } else if (msg.type === 'command:mute') {
            setMuted(Boolean(msg.payload?.muted));
          } else if (msg.type === 'command:message') {
            setTeacherToast(msg.payload?.message || '');
          } else if (msg.type === 'command:open-url' && msg.payload?.url) {
            const clean = String(msg.payload.url).replace(/^https?:\/\//, '');
            setUrlInput(clean);
            setActiveUrl(clean);
            setUrlBlockReason(null);
          } else if (msg.type === 'command:remote-input') {
            if (msg.payload?.cursor !== undefined) {
              setRemoteCursor(msg.payload.cursor);
            }
            if (msg.payload?.keyText) {
              setCodeEditorText((prev) => `${prev}\n# Öğretmen Notu: ${msg.payload.keyText}`);
            }
          } else if (msg.type === 'policy:updated') {
            setPolicy(msg.payload);
          } else if (msg.type === 'broadcast:updated') {
            setBroadcast(msg.payload);
          } else if (msg.type === 'assignment:new') {
            const incoming = msg.payload as Assignment;
            setAssignments((prev) => [incoming, ...prev.filter((a) => a.id !== incoming.id)]);
            setTeacherToast(`Yeni ödev geldi: ${incoming.title}`);
          }
        } catch {
          // ignore
        }
      };

      ws.onclose = () => {
        setConnected(false);
        if (!disposed) reconnectTimer = setTimeout(connectWs, 3000);
      };
    };

    connectWs();

    return () => {
      disposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (shareTimerRef.current) clearInterval(shareTimerRef.current);
      if (desktopStreamRef.current) {
        desktopStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      wsRef.current?.close();
      channelRef.current?.close();
    };
  }, [requestedPcId]);

  useEffect(() => {
    const check = checkUrlAllowed(activeUrl, policy);
    setUrlBlockReason(check.allowed ? null : check.reason || 'Bu siteye erişim engellendi.');
  }, [activeUrl, policy]);

  useEffect(() => {
    if (!connected || sharingDesktop) return;
    const timer = setInterval(() => {
      const framePayload = {
        computerId: computerRef.current?.id,
        studentName,
        studentNo,
        activeApp: `Kod & Tarayıcı · ${activeUrl}`,
        activeUrl,
        screenFrame: renderWorkspaceCanvasFrame(),
      };
      if (staticMode) {
        channelRef.current?.postMessage({ type: 'student:heartbeat', payload: framePayload });
      } else if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'student:heartbeat', payload: framePayload }));
      }
    }, 2800);
    return () => clearInterval(timer);
  }, [connected, sharingDesktop, staticMode, studentName, studentNo, activeUrl, renderWorkspaceCanvasFrame]);

  const handleStartDesktopShare = async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setTeacherToast('Bu tarayıcı masaüstü ekran paylaşımını desteklemiyor; çalışma alanı otomatik paylaşılıyor.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 3, width: { max: 960 } },
        audio: false,
      });
      desktopStreamRef.current = stream;
      setSharingDesktop(true);

      const video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;
      await video.play();

      const canvas = document.createElement('canvas');
      canvas.width = 640;
      canvas.height = 360;
      const ctx = canvas.getContext('2d');

      shareTimerRef.current = setInterval(() => {
        if (!ctx || video.readyState < 2) return;
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const frame = canvas.toDataURL('image/jpeg', 0.6);
        const payload = {
          computerId: computerRef.current?.id,
          activeApp: 'Gerçek Masaüstü Paylaşımı',
          screenFrame: frame,
        };
        if (staticMode) {
          channelRef.current?.postMessage({ type: 'student:frame', payload });
        } else if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'student:frame', payload }));
        }
      }, 1000);

      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        if (shareTimerRef.current) clearInterval(shareTimerRef.current);
        setSharingDesktop(false);
      });
    } catch {
      // cancelled
    }
  };

  const handleStopDesktopShare = () => {
    if (shareTimerRef.current) clearInterval(shareTimerRef.current);
    if (desktopStreamRef.current) {
      desktopStreamRef.current.getTracks().forEach((t) => t.stop());
    }
    setSharingDesktop(false);
  };

  const handleNavigateUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = urlInput.trim().replace(/^https?:\/\//, '');
    if (!clean) return;
    setActiveUrl(clean);
    const check = checkUrlAllowed(clean, policy);
    setUrlBlockReason(check.allowed ? null : check.reason || 'Engellendi.');
  };

  const handleDownloadAttachment = (attachment: StoredFileMeta) => {
    if (!staticMode) {
      const link = document.createElement('a');
      link.href = `${getCustomServerOrigin()}/api/files/${attachment.id}`;
      link.download = attachment.name;
      link.click();
      return;
    }
    const item = getStaticFile(attachment.id);
    if (!item) return;
    const link = document.createElement('a');
    link.href = item.dataUrl;
    link.download = item.meta.name;
    link.click();
  };

  const submitHomeworkFile = async (assignmentId: string, file: File) => {
    if (!computer) return;
    setSubmittingAsgId(assignmentId);
    try {
      if (staticMode) {
        const fileMeta = await saveStaticFile(file);
        const snap = loadStaticSnapshot();
        const nextSnap = applyStaticAssignmentSubmission(snap, assignmentId, {
          computerId: computer.id,
          studentName,
          studentNo,
          note: 'Öğrenci ekranından teslim edildi',
          file: fileMeta,
        });
        saveStaticSnapshot(nextSnap);
        channelRef.current?.postMessage({ type: 'student:submit', payload: { assignmentId } });
        setSubmittedIds((prev) => ({ ...prev, [assignmentId]: file.name }));
        return;
      }

      const customOrigin = getCustomServerOrigin();
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Dosya okunamadı'));
        reader.readAsDataURL(file);
      });

      const uploadRes = await fetch(`${customOrigin}/api/files`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: file.name,
          mimeType: file.type || 'text/plain',
          base64Data,
        }),
      });
      const fileMeta = (await uploadRes.json()) as StoredFileMeta;

      await fetch(`${customOrigin}/api/assignments/${assignmentId}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          computerId: computer.id,
          studentName,
          studentNo,
          note: 'Öğrenci ekranından teslim edildi',
          file: fileMeta,
        }),
      });
      setSubmittedIds((prev) => ({ ...prev, [assignmentId]: file.name }));
    } finally {
      setSubmittingAsgId(null);
    }
  };

  const submitEditorCode = async (assignmentId: string) => {
    const file = new File([codeEditorText], `${computer?.id || 'ogrenci'}_calisma.py`, {
      type: 'text/x-python',
    });
    await submitHomeworkFile(assignmentId, file);
  };

  return (
    <div className="relative min-h-screen bg-slate-50 text-slate-900">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-white px-6 py-3.5">
        <div className="flex items-center gap-4">
          {onExitToTeacher && (
            <button
              type="button"
              onClick={onExitToTeacher}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Öğretmen Paneline Dön
            </button>
          )}
          <div>
            <h1 className="text-sm font-semibold text-slate-900">
              BT Öğrenci İstasyonu — {computer?.id || 'Bağlanıyor...'}
            </h1>
            <p className="font-mono text-[11px] text-slate-500 tabular-nums">
              {connected
                ? `Bağlı (${staticMode ? 'Tarayıcı Kanalı' : 'WebSocket'}) · IP: ${computer?.ip || 'Otomatik'}`
                : 'Sunucuya bağlanılıyor...'}
              {muted && ' · Ses Öğretmen Tarafından Susturuldu'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="text"
            value={studentName}
            onChange={(e) => setStudentName(e.target.value)}
            placeholder="Ad Soyad"
            className="w-36 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
          />
          <input
            type="text"
            value={studentNo}
            onChange={(e) => setStudentNo(e.target.value)}
            placeholder="No"
            className="w-20 rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
          />
          {sharingDesktop ? (
            <button
              type="button"
              onClick={handleStopDesktopShare}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-red-700"
            >
              <StopCircle className="h-3.5 w-3.5" />
              Ekran Paylaşımını Durdur
            </button>
          ) : (
            <button
              type="button"
              onClick={handleStartDesktopShare}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
            >
              <MonitorPlay className="h-3.5 w-3.5" />
              Gerçek Masaüstünü Paylaş
            </button>
          )}
        </div>
      </header>

      {teacherToast && (
        <div className="mx-auto mt-4 flex max-w-6xl items-center justify-between rounded-xl border border-blue-200 bg-blue-50 px-5 py-3 text-xs text-blue-900">
          <span>
            <strong className="font-semibold">Öğretmen Mesajı:</strong> {teacherToast}
          </span>
          <button
            type="button"
            onClick={() => setTeacherToast(null)}
            className="font-medium text-blue-700 hover:underline"
          >
            Tamam
          </button>
        </div>
      )}

      <main className="mx-auto grid max-w-6xl grid-cols-1 gap-6 p-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Ders Web Tarayıcısı</h2>
              <span className="text-xs text-slate-500">
                Politika:{' '}
                {policy?.mode === 'blocked'
                  ? 'İnternet Kapalı'
                  : policy?.mode === 'whitelist'
                    ? 'Sınav Modu'
                    : policy?.mode === 'blacklist'
                      ? 'Filtreli'
                      : 'Serbest'}
              </span>
            </div>

            <form onSubmit={handleNavigateUrl} className="mt-3 flex gap-2">
              <div className="relative flex-1">
                <Globe className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="Web adresi girin (ör. eba.gov.tr veya youtube.com)"
                  className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
              >
                Git
              </button>
            </form>

            <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
              {urlBlockReason ? (
                <div className="flex items-start gap-3 text-red-700">
                  <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
                  <div>
                    <p className="text-xs font-semibold">Erişim Engellendi</p>
                    <p className="mt-0.5 text-xs">{urlBlockReason}</p>
                  </div>
                </div>
              ) : (
                <div>
                  <p className="font-mono text-xs font-medium text-emerald-700">
                    Erişim Açık: https://{activeUrl}
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    Öğretmeninizin internet politikası bu siteye erişime izin veriyor.
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Ders Kod & Çalışma Editörü</h2>
              <span className="text-xs text-slate-500">Ekranınız öğretmene canlı aktarılıyor</span>
            </div>
            <textarea
              rows={10}
              value={codeEditorText}
              onChange={(e) => setCodeEditorText(e.target.value)}
              className="mt-3 w-full rounded-lg border border-slate-200 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100 focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-sm font-semibold text-slate-900">
                Öğretmenden Gelen Ödevler ({assignments.length})
              </h2>
            </div>

            {assignments.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Henüz atanmış bir ödev yok.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {assignments.map((asg) => {
                  const deliveredName = submittedIds[asg.id];
                  const isBusy = submittingAsgId === asg.id;

                  return (
                    <div key={asg.id} className="space-y-3 p-5">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900">{asg.title}</h3>
                        <p className="mt-1 text-xs text-slate-600">{asg.description}</p>
                        <p className="mt-1 font-mono text-[11px] text-slate-400">
                          Teslim: {asg.dueTime}
                        </p>
                      </div>

                      {asg.attachment && (
                        <button
                          type="button"
                          onClick={() => handleDownloadAttachment(asg.attachment!)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100"
                        >
                          <Download className="h-3.5 w-3.5 text-blue-600" />
                          Ödev Dosyasını İndir ({asg.attachment.name})
                        </button>
                      )}

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-700">
                          <FolderUp className="h-3.5 w-3.5" />
                          {isBusy ? 'Yükleniyor...' : 'Dosya Seç ve Teslim Et'}
                          <input
                            type="file"
                            className="hidden"
                            disabled={isBusy}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) submitHomeworkFile(asg.id, file);
                            }}
                          />
                        </label>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => submitEditorCode(asg.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Send className="h-3.5 w-3.5" />
                          Editör Kodunu Teslim Et
                        </button>
                      </div>

                      {deliveredName && (
                        <p className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Teslim edildi: {deliveredName}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </main>

      {remoteCursor && (
        <div
          style={{ left: `${remoteCursor.x}%`, top: `${remoteCursor.y}%` }}
          className="pointer-events-none fixed z-40 -translate-x-1/2 -translate-y-1/2"
        >
          <div className="flex items-center gap-1 rounded bg-blue-600 px-2 py-1 text-xs font-medium text-white shadow-lg">
            <MousePointer2 className="h-3.5 w-3.5" />
            <span>{remoteCursor.label}</span>
          </div>
        </div>
      )}

      {broadcast?.active && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/95 p-6 text-white">
          <div className="flex items-center gap-2 text-blue-400">
            <Presentation className="h-5 w-5" />
            <span className="text-xs font-medium">Öğretmen Ekran Yayını</span>
          </div>
          <h2 className="mt-2 text-xl font-semibold">{broadcast.title}</h2>
          {broadcast.message && <p className="mt-2 max-w-xl text-center text-sm text-slate-300">{broadcast.message}</p>}
          {broadcast.imageData && (
            <img
              src={broadcast.imageData}
              alt="Öğretmen canlı ekranı"
              className="mt-5 max-h-[68vh] max-w-5xl rounded-xl border border-slate-700 object-contain"
            />
          )}
          {broadcast.urlToShow && (
            <p className="mt-4 font-mono text-xs text-blue-300">{broadcast.urlToShow}</p>
          )}
        </div>
      )}

      {lockedMessage && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950 p-6 text-center text-white">
          <Lock className="h-12 w-12 text-red-500" />
          <h2 className="mt-4 text-2xl font-semibold">Ekran Öğretmen Tarafından Kilitlendi</h2>
          <p className="mt-2 max-w-md text-sm text-slate-300">{lockedMessage}</p>
          {muted && (
            <p className="mt-4 inline-flex items-center gap-1.5 text-xs text-slate-400">
              <VolumeX className="h-4 w-4" /> Bilgisayar sesi susturuldu
            </p>
          )}
        </div>
      )}
    </div>
  );
};
