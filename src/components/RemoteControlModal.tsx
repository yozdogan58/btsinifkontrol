import React, { useState } from 'react';
import {
  Camera,
  Globe,
  Keyboard,
  Lock,
  MessageSquare,
  MousePointer2,
  RotateCcw,
  Save,
  ShieldAlert,
  Unlock,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { ComputerNode, InternetMode } from '../types';

interface RemoteControlModalProps {
  computer: ComputerNode;
  globalPolicyMode: InternetMode;
  onClose: () => void;
  onCommand: (
    targetIds: string[],
    command: 'lock' | 'unlock' | 'mute' | 'unmute' | 'message' | 'open-url' | 'restart' | 'shutdown',
    extra?: { message?: string; url?: string }
  ) => void;
  onPcPolicy: (targetIds: string[], mode: InternetMode | null) => void;
  onRemoteInput: (
    pcId: string,
    payload: { cursor?: { x: number; y: number; label: string } | null; keyText?: string; action?: string }
  ) => void;
  onUpdateComputer: (
    id: string,
    data: { name?: string; ip?: string; studentName?: string; studentNo?: string }
  ) => Promise<void>;
}

const POLICY_LABELS: Record<InternetMode, string> = {
  unrestricted: 'Serbest Erişim',
  blacklist: 'Kara Liste',
  whitelist: 'Beyaz Liste (Sınav)',
  blocked: 'İnternet Kesik',
};

export const RemoteControlModal: React.FC<RemoteControlModalProps> = ({
  computer,
  globalPolicyMode,
  onClose,
  onCommand,
  onPcPolicy,
  onRemoteInput,
  onUpdateComputer,
}) => {
  const [messageText, setMessageText] = useState('');
  const [urlText, setUrlText] = useState(computer.activeUrl || 'eba.gov.tr');
  const [remoteKeyText, setRemoteKeyText] = useState('');
  const [remoteControlActive, setRemoteControlActive] = useState(true);
  const [deskName, setDeskName] = useState(computer.name);
  const [ipValue, setIpValue] = useState(computer.ip);
  const [studentName, setStudentName] = useState(computer.studentName);
  const [savingMeta, setSavingMeta] = useState(false);

  const handleScreenClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!remoteControlActive || computer.status === 'offline') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * 100);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * 100);
    onRemoteInput(computer.id, {
      cursor: { x, y, label: 'Öğretmen İmleci' },
      action: 'click',
    });
  };

  const handleDownloadSnapshot = () => {
    if (!computer.screenFrame) return;
    const link = document.createElement('a');
    link.href = computer.screenFrame;
    link.download = `${computer.id}-ekran-${new Date().toISOString().slice(11, 19).replace(/:/g, '-')}.png`;
    link.click();
  };

  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingMeta(true);
    try {
      await onUpdateComputer(computer.id, {
        name: deskName,
        ip: ipValue,
        studentName,
      });
    } finally {
      setSavingMeta(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`${computer.id} Uzak Ekran Kontrolü`}
    >
      <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        {/* Top Modal Header */}
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <h2 className="text-lg font-semibold text-slate-900">
                {computer.id} — {computer.name}
              </h2>
              <span className="text-sm text-slate-500">
                {computer.studentName ? computer.studentName : 'Öğrenci girişi yok'}
              </span>
            </div>
            <p className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
              {computer.ip} · {computer.os} · {computer.activeApp || 'Hazır'} · CPU %{computer.cpuPercent} · RAM %{computer.ramPercent}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setRemoteControlActive((v) => !v)}
              className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                remoteControlActive
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <MousePointer2 className="h-3.5 w-3.5" />
              {remoteControlActive ? 'Uzak Kontrol Açık' : 'Sadece İzleme'}
            </button>
            {computer.screenFrame && (
              <button
                type="button"
                onClick={handleDownloadSnapshot}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Camera className="h-3.5 w-3.5" />
                Ekran Görüntüsü
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Kapat"
              className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-50 hover:text-slate-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body: Live Monitor + Control Sidebar */}
        <div className="grid flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-12">
          {/* Left: Enlarged Interactive Monitor */}
          <div className="flex flex-col justify-between bg-slate-950 p-5 lg:col-span-8">
            <div
              onClick={handleScreenClick}
              className={`relative aspect-video w-full overflow-hidden rounded-lg border border-slate-800 bg-slate-900 ${
                remoteControlActive && computer.status !== 'offline' ? 'cursor-crosshair' : 'cursor-default'
              }`}
            >
              {computer.status === 'offline' ? (
                <div className="flex h-full flex-col items-center justify-center text-center text-slate-400">
                  <p className="text-sm font-medium text-slate-300">Bilgisayar Çevrimdışı</p>
                  <p className="mt-1 font-mono text-xs text-slate-500">
                    {computer.ip} adresinden WebSocket / Ajan bağlantısı bekleniyor
                  </p>
                </div>
              ) : computer.screenFrame ? (
                <img
                  src={computer.screenFrame}
                  alt={`${computer.id} canlı ekran`}
                  className="h-full w-full object-contain select-none"
                  draggable={false}
                />
              ) : (
                <div className="flex h-full flex-col items-center justify-center text-center text-slate-400">
                  <p className="text-sm font-medium text-slate-200">Bağlı — Ekran Akışı Hazırlanıyor</p>
                  <p className="mt-1 font-mono text-xs text-slate-400">
                    Aktif Uygulama: {computer.activeApp}
                  </p>
                </div>
              )}

              {/* Lock Overlay */}
              {computer.status === 'locked' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/85 p-6 text-center">
                  <Lock className="mb-3 h-8 w-8 text-red-500" />
                  <p className="text-base font-semibold text-white">Ekran Kilitli</p>
                  <p className="mt-1 max-w-md text-xs text-slate-300">{computer.lockMessage}</p>
                </div>
              )}

              {/* Remote Cursor Feedback */}
              {computer.remoteCursor && computer.status !== 'offline' && (
                <div
                  style={{
                    left: `${computer.remoteCursor.x}%`,
                    top: `${computer.remoteCursor.y}%`,
                  }}
                  className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
                >
                  <div className="flex items-center gap-1 rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-medium text-white shadow">
                    <MousePointer2 className="h-3 w-3" />
                    <span>Öğretmen</span>
                  </div>
                </div>
              )}
            </div>

            {/* Remote Keyboard Input Bar */}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[220px]">
                <Keyboard className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={remoteKeyText}
                  onChange={(e) => setRemoteKeyText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && remoteKeyText.trim()) {
                      onRemoteInput(computer.id, { keyText: remoteKeyText.trim(), action: 'type' });
                      setRemoteKeyText('');
                    }
                  }}
                  placeholder="Öğrenci ekranına uzaktan metin / komut gönder..."
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 py-2 pl-9 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!remoteKeyText.trim()) return;
                  onRemoteInput(computer.id, { keyText: remoteKeyText.trim(), action: 'type' });
                  setRemoteKeyText('');
                }}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
              >
                Tuş Gönder
              </button>
              <button
                type="button"
                onClick={() => onRemoteInput(computer.id, { cursor: null, action: 'clear' })}
                className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                İmleci Gizle
              </button>
            </div>
          </div>

          {/* Right: Action Controls */}
          <div className="space-y-6 border-t border-slate-200 p-5 lg:col-span-4 lg:border-l lg:border-t-0">
            {/* Quick Hardware & Lock Controls */}
            <div>
              <h3 className="text-xs font-semibold text-slate-900">Hızlı Ekran ve Güç Kontrolleri</h3>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {computer.status === 'locked' ? (
                  <button
                    type="button"
                    onClick={() => onCommand([computer.id], 'unlock')}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-3 py-2.5 text-xs font-medium text-white hover:bg-emerald-700"
                  >
                    <Unlock className="h-3.5 w-3.5" />
                    Kilidi Aç
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      onCommand([computer.id], 'lock', {
                        message: 'Ekran öğretmen tarafından kilitlendi. Lütfen dersi dinleyiniz.',
                      })
                    }
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-red-600 px-3 py-2.5 text-xs font-medium text-white hover:bg-red-700"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    Ekranı Kilitle
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onCommand([computer.id], computer.muted ? 'unmute' : 'mute')}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {computer.muted ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                  {computer.muted ? 'Sesi Aç' : 'Sesi Sustur'}
                </button>

                <button
                  type="button"
                  onClick={() => onCommand([computer.id], 'restart')}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Yeniden Başlat
                </button>

                <button
                  type="button"
                  onClick={() => onCommand([computer.id], 'shutdown')}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-medium text-red-700 hover:bg-red-100"
                >
                  Bilgisayarı Kapat
                </button>
              </div>
            </div>

            {/* Open URL Remotely */}
            <div className="border-t border-slate-100 pt-5">
              <h3 className="text-xs font-semibold text-slate-900">Öğrenci Tarayıcısında Adres Aç</h3>
              <div className="mt-2 flex gap-2">
                <div className="relative flex-1">
                  <Globe className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={urlText}
                    onChange={(e) => setUrlText(e.target.value)}
                    placeholder="eba.gov.tr"
                    className="w-full rounded-lg border border-slate-200 py-2 pl-8 pr-2.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => urlText.trim() && onCommand([computer.id], 'open-url', { url: urlText.trim() })}
                  className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  Açtır
                </button>
              </div>
            </div>

            {/* Direct Message */}
            <div className="border-t border-slate-100 pt-5">
              <h3 className="text-xs font-semibold text-slate-900">Öğrenciye Anlık Mesaj</h3>
              <div className="mt-2 flex gap-2">
                <div className="relative flex-1">
                  <MessageSquare className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={messageText}
                    onChange={(e) => setMessageText(e.target.value)}
                    placeholder="Ödevini kontrol et..."
                    className="w-full rounded-lg border border-slate-200 py-2 pl-8 pr-2.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!messageText.trim()) return;
                    onCommand([computer.id], 'message', { message: messageText.trim() });
                    setMessageText('');
                  }}
                  className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
                >
                  Gönder
                </button>
              </div>
            </div>

            {/* Per-PC Internet Policy Override */}
            <div className="border-t border-slate-100 pt-5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-900">Bu Masa İçin İnternet Kısıtlaması</h3>
                <ShieldAlert className="h-3.5 w-3.5 text-slate-400" />
              </div>
              <select
                value={computer.internetOverride ?? 'inherit'}
                onChange={(e) => {
                  const val = e.target.value;
                  onPcPolicy([computer.id], val === 'inherit' ? null : (val as InternetMode));
                }}
                className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="inherit">Sınıf Varsayılanı ({POLICY_LABELS[globalPolicyMode]})</option>
                <option value="unrestricted">Serbest Erişim</option>
                <option value="blacklist">Kara Liste (Yasaklı Siteler)</option>
                <option value="whitelist">Beyaz Liste (Sadece İzinliler)</option>
                <option value="blocked">İnterneti Tamamen Kes</option>
              </select>
            </div>

            {/* Edit Desk & IP Mapping */}
            <form onSubmit={handleSaveMeta} className="border-t border-slate-100 pt-5 space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-900">Masa ve IP Ayarları</h3>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-500">Masa Adı</label>
                  <input
                    type="text"
                    value={deskName}
                    onChange={(e) => setDeskName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500">Sabit / Oto IP</label>
                  <input
                    type="text"
                    value={ipValue}
                    onChange={(e) => setIpValue(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500">Öğrenci Adı</label>
                <input
                  type="text"
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  placeholder="Öğrenci adı soyadı"
                  className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={savingMeta}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {savingMeta ? 'Kaydediliyor...' : 'Masa Bilgilerini Kaydet'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
