import React, { useEffect, useRef, useState } from 'react';
import { MonitorPlay, Presentation, StopCircle, X } from 'lucide-react';
import type { BroadcastState } from '../types';

interface BroadcastModalProps {
  broadcast: BroadcastState;
  selectedIds: string[];
  totalComputers: number;
  onClose: () => void;
  onSendBroadcast: (payload: {
    active: boolean;
    title?: string;
    message?: string;
    imageData?: string | null;
    urlToShow?: string | null;
    targetComputerIds?: string[];
  }) => void;
}

export const BroadcastModal: React.FC<BroadcastModalProps> = ({
  broadcast,
  selectedIds,
  totalComputers,
  onClose,
  onSendBroadcast,
}) => {
  const [title, setTitle] = useState(broadcast.title || 'Öğretmen Ekranı Yayını');
  const [message, setMessage] = useState(
    broadcast.message || 'Lütfen ekrandaki adımları takip ediniz.'
  );
  const [urlToShow, setUrlToShow] = useState(broadcast.urlToShow || '');
  const [targetScope, setTargetScope] = useState<'all' | 'selected'>(
    selectedIds.length > 0 ? 'selected' : 'all'
  );
  const [capturingScreen, setCapturingScreen] = useState(false);
  const [captureError, setCaptureError] = useState<string | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopScreenCapture = () => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    intervalRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCapturingScreen(false);
  };

  useEffect(() => {
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const targetComputerIds = targetScope === 'selected' && selectedIds.length > 0 ? selectedIds : [];

  const handleStartSlideBroadcast = () => {
    onSendBroadcast({
      active: true,
      title,
      message,
      urlToShow: urlToShow.trim() || null,
      imageData: null,
      targetComputerIds,
    });
    onClose();
  };

  const handleStartRealScreenShare = async () => {
    setCaptureError(null);
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setCaptureError('Bu tarayıcı ekran yakalama API desteği sunmuyor. Duyuru / Ders Tahtası yayınını kullanabilirsiniz.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 4, width: { max: 1280 } },
        audio: false,
      });
      streamRef.current = stream;
      setCapturingScreen(true);

      const video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;
      await video.play();

      const canvas = document.createElement('canvas');
      canvas.width = 960;
      canvas.height = 540;
      const ctx = canvas.getContext('2d');

      const pushFrame = () => {
        if (!ctx || video.readyState < 2) return;
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const frame = canvas.toDataURL('image/jpeg', 0.65);
        onSendBroadcast({
          active: true,
          title,
          message,
          urlToShow: urlToShow.trim() || null,
          imageData: frame,
          targetComputerIds,
        });
      };

      pushFrame();
      intervalRef.current = setInterval(pushFrame, 900);

      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        stopScreenCapture();
        onSendBroadcast({ active: false });
      });
    } catch {
      setCaptureError('Ekran paylaşımı izni verilmedi veya iptal edildi.');
    }
  };

  const handleStopAllBroadcast = () => {
    stopScreenCapture();
    onSendBroadcast({ active: false });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Öğretmen Ekranını Yansıt"
    >
      <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Presentation className="h-5 w-5 text-blue-600" />
            <h2 className="text-base font-semibold text-slate-900">Öğretmen Ekranını Öğrencilere Yansıt</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-6">
          <div>
            <label className="block text-xs font-medium text-slate-700">Hedef Bilgisayarlar</label>
            <div className="mt-1.5 flex gap-2">
              <button
                type="button"
                onClick={() => setTargetScope('all')}
                className={`flex-1 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                  targetScope === 'all'
                    ? 'border-blue-600 bg-blue-50 text-blue-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                Tüm Sınıf ({totalComputers} Masa)
              </button>
              <button
                type="button"
                disabled={selectedIds.length === 0}
                onClick={() => setTargetScope('selected')}
                className={`flex-1 rounded-lg border px-3 py-2 text-xs font-medium transition-colors disabled:opacity-45 ${
                  targetScope === 'selected'
                    ? 'border-blue-600 bg-blue-50 text-blue-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                Seçili Masalar ({selectedIds.length})
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Yayın Başlığı</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Öğrenci Ekranında Görünecek Açıklama / Yönerge</label>
            <textarea
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">İsteğe Bağlı Referans Bağlantısı (URL)</label>
            <input
              type="text"
              value={urlToShow}
              onChange={(e) => setUrlToShow(e.target.value)}
              placeholder="https://eba.gov.tr"
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          {captureError && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {captureError}
            </p>
          )}

          {capturingScreen && (
            <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-medium text-blue-800">
              Canlı öğretmen ekranı seçili öğrenci bilgisayarlarına aktarılıyor. Bu pencereyi kapatabilirsiniz; paylaşımı durdurmak için üst çubuktaki "Yayını Durdur" düğmesini kullanın.
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-6 py-4">
          {broadcast.active ? (
            <button
              type="button"
              onClick={handleStopAllBroadcast}
              className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-xs font-medium text-white hover:bg-red-700"
            >
              <StopCircle className="h-4 w-4" />
              Aktif Yayını Durdur
            </button>
          ) : (
            <span className="text-xs text-slate-500">Öğrenci ekranları yayın moduna geçer.</span>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleStartSlideBroadcast}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap"
            >
              Ders Tahtası Yayınla
            </button>
            <button
              type="button"
              onClick={handleStartRealScreenShare}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
            >
              <MonitorPlay className="h-4 w-4" />
              Gerçek Ekranımı Yansıt
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
