import React, { useMemo, useState } from 'react';
import {
  CheckSquare,
  Globe,
  Grid2x2,
  Grid3x3,
  List,
  Lock,
  MessageSquare,
  Monitor,
  Plus,
  RotateCcw,
  Search,
  Square,
  Unlock,
  VolumeX,
} from 'lucide-react';
import type { ComputerNode, ComputerStatus, InternetMode } from '../types';

interface ClassroomGridProps {
  computers: ComputerNode[];
  internetMode: InternetMode;
  totalSubmissions: number;
  virtualLabActive: boolean;
  selectedIds: string[];
  onSelectionChange: (ids: string[]) => void;
  onInspectComputer: (pc: ComputerNode) => void;
  onCommand: (
    targetIds: string[],
    command: 'lock' | 'unlock' | 'mute' | 'unmute' | 'message' | 'open-url' | 'restart' | 'shutdown',
    extra?: { message?: string; url?: string }
  ) => void;
  onAddComputer: () => Promise<void>;
  onToggleVirtualLab: (action: 'start' | 'stop') => Promise<void>;
  onOpenStudentWindow: () => void;
}

const STATUS_TEXT: Record<ComputerStatus, string> = {
  online: 'Çevrimiçi',
  locked: 'Kilitli',
  broadcast: 'Ekran Yayını',
  offline: 'Çevrimdışı',
};

const STATUS_TEXT_CLASS: Record<ComputerStatus, string> = {
  online: 'text-emerald-700 font-medium',
  locked: 'text-red-700 font-medium',
  broadcast: 'text-blue-700 font-medium',
  offline: 'text-slate-400',
};

const MODE_LABELS: Record<InternetMode, string> = {
  unrestricted: 'Serbest Erişim',
  blacklist: 'Kara Liste Aktif',
  whitelist: 'Sınav Modu (Beyaz Liste)',
  blocked: 'İnternet Kesik',
};

export const ClassroomGrid: React.FC<ClassroomGridProps> = ({
  computers,
  internetMode,
  totalSubmissions,
  virtualLabActive,
  selectedIds,
  onSelectionChange,
  onInspectComputer,
  onCommand,
  onAddComputer,
  onToggleVirtualLab,
  onOpenStudentWindow,
}) => {
  const [filter, setFilter] = useState<'all' | ComputerStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid-4' | 'grid-5' | 'list'>('grid-4');
  const [promptPanel, setPromptPanel] = useState<'message' | 'url' | null>(null);
  const [promptInput, setPromptInput] = useState('');
  const [busyVirtual, setBusyVirtual] = useState(false);

  const stats = useMemo(() => {
    const online = computers.filter((c) => c.status !== 'offline').length;
    const locked = computers.filter((c) => c.status === 'locked').length;
    return { online, locked, total: computers.length };
  }, [computers]);

  const filteredComputers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return computers.filter((pc) => {
      if (filter !== 'all' && pc.status !== filter) return false;
      if (!q) return true;
      return (
        pc.id.toLowerCase().includes(q) ||
        pc.name.toLowerCase().includes(q) ||
        pc.ip.toLowerCase().includes(q) ||
        pc.studentName.toLowerCase().includes(q) ||
        pc.activeApp.toLowerCase().includes(q)
      );
    });
  }, [computers, filter, searchQuery]);

  const toggleSelect = (id: string) => {
    if (selectedIds.includes(id)) {
      onSelectionChange(selectedIds.filter((item) => item !== id));
    } else {
      onSelectionChange([...selectedIds, id]);
    }
  };

  const selectAllVisible = () => {
    const visibleIds = filteredComputers.map((c) => c.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      onSelectionChange([]);
    } else {
      onSelectionChange(visibleIds);
    }
  };

  const targetIdsForBatch = selectedIds.length > 0 ? selectedIds : [];

  const handleVirtualToggle = async () => {
    setBusyVirtual(true);
    try {
      await onToggleVirtualLab(virtualLabActive ? 'stop' : 'start');
    } finally {
      setBusyVirtual(false);
    }
  };

  const handleSubmitPrompt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!promptInput.trim()) return;
    if (promptPanel === 'message') {
      onCommand(targetIdsForBatch, 'message', { message: promptInput.trim() });
    } else if (promptPanel === 'url') {
      onCommand(targetIdsForBatch, 'open-url', { url: promptInput.trim() });
    }
    setPromptInput('');
    setPromptPanel(null);
  };

  return (
    <div className="space-y-6">
      {/* Clean 4-column Summary Strip */}
      <div className="grid grid-cols-2 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        <div className="px-5 py-4">
          <p className="text-xs text-slate-500">Bağlı Bilgisayarlar</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {stats.online} / {stats.total}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {stats.online > 0 ? 'Otomatik IP ile aktif' : 'İstemci bağlantısı bekleniyor'}
          </p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs text-slate-500">Kilitli Ekranlar</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {stats.locked}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">Anlık ekran kilidi durumu</p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs text-slate-500">İnternet Politikası</p>
          <p className="mt-1 text-base font-semibold text-slate-900">
            {MODE_LABELS[internetMode]}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">Tüm sınıfta eşzamanlı</p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs text-slate-500">Toplanan Ödev Teslimi</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {totalSubmissions}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">Gerçek zamanlı dosya alımı</p>
        </div>
      </div>

      {/* Onboarding / Live Test Banner when no PC is currently connected */}
      {stats.online === 0 && (
        <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white px-6 py-5 md:flex-row md:items-center">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              {stats.total} BT sınıfı masası otomatik IP bağlantısı bekliyor
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Gerçek sınıf bilgisayarlarını öğrenci linkiyle veya ajan ile bağlayabilir, ya da tüm özellikleri 24 bilgisayarla hemen denemek için WebSocket test sınıfını başlatabilirsiniz.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenStudentWindow}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
            >
              Öğrenci Penceresi Aç
            </button>
            <button
              type="button"
              disabled={busyVirtual}
              onClick={handleVirtualToggle}
              className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
            >
              {busyVirtual ? 'Bağlanıyor...' : '24 Sanal Masa Bağla (Sınıf Testi)'}
            </button>
          </div>
        </div>
      )}

      {/* Control Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left: Filter Tabs + Search */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(
                [
                  { id: 'all', label: `Tümü (${computers.length})` },
                  { id: 'online', label: 'Çevrimiçi' },
                  { id: 'locked', label: 'Kilitli' },
                  { id: 'offline', label: 'Çevrimdışı' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    filter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative min-w-[220px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Masa, öğrenci veya IP ara..."
                className="w-full rounded-lg border border-slate-200 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          {/* Right: View Density + Virtual Toggle + Add PC */}
          <div className="flex flex-wrap items-center gap-2">
            {virtualLabActive && (
              <button
                type="button"
                disabled={busyVirtual}
                onClick={handleVirtualToggle}
                className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100 whitespace-nowrap"
              >
                Sanal Masaları Kapat
              </button>
            )}

            <button
              type="button"
              onClick={onAddComputer}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Masa Ekle
            </button>

            <div className="flex items-center rounded-lg border border-slate-200 p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('grid-4')}
                aria-label="4 sütun görünümü"
                className={`rounded-md p-1.5 ${viewMode === 'grid-4' ? 'bg-slate-100 text-slate-900' : 'text-slate-400 hover:text-slate-700'}`}
              >
                <Grid2x2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid-5')}
                aria-label="5 sütun görünümü"
                className={`rounded-md p-1.5 ${viewMode === 'grid-5' ? 'bg-slate-100 text-slate-900' : 'text-slate-400 hover:text-slate-700'}`}
              >
                <Grid3x3 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-label="Liste görünümü"
                className={`rounded-md p-1.5 ${viewMode === 'list' ? 'bg-slate-100 text-slate-900' : 'text-slate-400 hover:text-slate-700'}`}
              >
                <List className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Batch Command Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={selectAllVisible}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
            >
              {selectedIds.length > 0 ? <CheckSquare className="h-3.5 w-3.5 text-blue-600" /> : <Square className="h-3.5 w-3.5" />}
              {selectedIds.length > 0 ? `${selectedIds.length} Masa Seçili` : 'Tümünü Seç'}
            </button>
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => onSelectionChange([])}
                className="text-xs text-slate-500 hover:text-slate-800 px-1"
              >
                Seçimi Temizle
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                onCommand(targetIdsForBatch, 'lock', {
                  message: 'Ekran öğretmen tarafından kilitlendi. Lütfen dersi dinleyiniz.',
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
            >
              <Lock className="h-3.5 w-3.5" />
              {selectedIds.length > 0 ? 'Seçilenleri Kilitle' : 'Sınıfı Kilitle'}
            </button>

            <button
              type="button"
              onClick={() => onCommand(targetIdsForBatch, 'unlock')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Unlock className="h-3.5 w-3.5" />
              Kilidi Aç
            </button>

            <button
              type="button"
              onClick={() => {
                setPromptPanel(promptPanel === 'message' ? null : 'message');
                setPromptInput('');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Mesaj Gönder
            </button>

            <button
              type="button"
              onClick={() => {
                setPromptPanel(promptPanel === 'url' ? null : 'url');
                setPromptInput('https://eba.gov.tr');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Globe className="h-3.5 w-3.5" />
              Site Açtır
            </button>

            <button
              type="button"
              onClick={() => onCommand(targetIdsForBatch, 'mute')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <VolumeX className="h-3.5 w-3.5" />
              Sustur
            </button>

            <button
              type="button"
              onClick={() => onCommand(targetIdsForBatch, 'restart')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Yeniden Başlat
            </button>
          </div>
        </div>

        {/* Inline Message / URL Input Drawer */}
        {promptPanel && (
          <form onSubmit={handleSubmitPrompt} className="flex items-center gap-2 border-t border-slate-100 pt-3">
            <input
              type="text"
              autoFocus
              value={promptInput}
              onChange={(e) => setPromptInput(e.target.value)}
              placeholder={
                promptPanel === 'message'
                  ? 'Seçili öğrencilere gönderilecek uyarı mesajını yazın...'
                  : 'Öğrenci tarayıcılarında açılacak web adresini yazın (ör. scratch.mit.edu)...'
              }
              className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
            >
              {selectedIds.length > 0 ? `${selectedIds.length} Masaya Gönder` : 'Tüm Sınıfa Gönder'}
            </button>
            <button
              type="button"
              onClick={() => setPromptPanel(null)}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-600 hover:bg-slate-50"
            >
              İptal
            </button>
          </form>
        )}
      </div>

      {/* Classroom Monitors Grid / List */}
      {filteredComputers.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
          <p className="text-sm font-medium text-slate-900">Aramanıza uygun bilgisayar bulunamadı</p>
          <p className="mt-1 text-xs text-slate-500">Filtreleri temizleyin veya yeni masa ekleyin.</p>
        </div>
      ) : viewMode === 'list' ? (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-medium">Seç</th>
                <th className="px-4 py-3 font-medium">Masa</th>
                <th className="px-4 py-3 font-medium">Öğrenci</th>
                <th className="px-4 py-3 font-medium">IP Adresi</th>
                <th className="px-4 py-3 font-medium">Durum</th>
                <th className="px-4 py-3 font-medium">Aktif Uygulama</th>
                <th className="px-4 py-3 text-right font-medium">CPU / RAM</th>
                <th className="px-4 py-3 text-right font-medium">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredComputers.map((pc) => {
                const isSelected = selectedIds.includes(pc.id);
                return (
                  <tr key={pc.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelect(pc.id)}
                        aria-label={`${pc.id} seç`}
                        className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                    </td>
                    <td className="px-4 py-2.5 font-mono font-medium text-slate-900">{pc.id}</td>
                    <td className="px-4 py-2.5 text-slate-700">{pc.studentName || '—'}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-600 tabular-nums">{pc.ip}</td>
                    <td className={`px-4 py-2.5 ${STATUS_TEXT_CLASS[pc.status]}`}>
                      {STATUS_TEXT[pc.status]}
                    </td>
                    <td className="px-4 py-2.5 max-w-[220px] truncate text-slate-600">{pc.activeApp}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-slate-600 tabular-nums">
                      %{pc.cpuPercent} / %{pc.ramPercent}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => onInspectComputer(pc)}
                        className="font-medium text-blue-600 hover:text-blue-800"
                      >
                        Kontrol Et
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div
          className={`grid gap-4 ${
            viewMode === 'grid-5'
              ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5'
              : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
          }`}
        >
          {filteredComputers.map((pc) => {
            const isSelected = selectedIds.includes(pc.id);
            return (
              <div
                key={pc.id}
                className={`group flex flex-col overflow-hidden rounded-xl border bg-white transition-colors ${
                  isSelected ? 'border-blue-600 ring-1 ring-blue-600' : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                {/* Card Header */}
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelect(pc.id)}
                      aria-label={`${pc.id} seç`}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span className="font-mono text-xs font-semibold text-slate-900">{pc.id}</span>
                    <span className="truncate text-xs text-slate-600">
                      {pc.studentName || pc.name}
                    </span>
                  </div>
                  <span className={`text-[11px] whitespace-nowrap shrink-0 ${STATUS_TEXT_CLASS[pc.status]}`}>
                    {STATUS_TEXT[pc.status]}
                  </span>
                </div>

                {/* Live 16:9 Monitor Viewport */}
                <button
                  type="button"
                  onClick={() => onInspectComputer(pc)}
                  className="relative aspect-video w-full overflow-hidden bg-slate-900 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  {pc.status === 'offline' ? (
                    <div className="flex h-full flex-col items-center justify-center p-3 text-center">
                      <Monitor className="h-6 w-6 text-slate-700" />
                      <span className="mt-1.5 font-mono text-[11px] text-slate-500">{pc.ip}</span>
                    </div>
                  ) : pc.screenFrame ? (
                    <img
                      src={pc.screenFrame}
                      alt={`${pc.id} ekranı`}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center p-3 text-center">
                      <Monitor className="h-6 w-6 text-slate-400" />
                      <span className="mt-1.5 text-[11px] text-slate-300">{pc.activeApp}</span>
                    </div>
                  )}

                  {pc.status === 'locked' && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/80 text-white">
                      <Lock className="h-5 w-5 text-red-400" />
                      <span className="mt-1 text-[11px] font-medium">Ekran Kilitli</span>
                    </div>
                  )}

                  {pc.status === 'broadcast' && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-blue-950/75 text-white">
                      <span className="text-[11px] font-medium">Öğretmen Ekranı İzleniyor</span>
                    </div>
                  )}

                  <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-slate-950/80 px-2.5 py-1 text-[10px] text-slate-200 opacity-0 transition-opacity group-hover:opacity-100">
                    <span className="truncate">{pc.activeApp}</span>
                    <span className="font-medium text-blue-300 shrink-0 ml-2">Kontrol Et</span>
                  </div>
                </button>

                {/* Unboxed Metadata Footer */}
                <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-3.5 py-2 text-[11px] text-slate-500">
                  <span className="truncate font-mono tabular-nums">
                    {pc.ip} · %{pc.cpuPercent} CPU
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onCommand([pc.id], pc.status === 'locked' ? 'unlock' : 'lock', {
                          message: 'Ekran öğretmen tarafından kilitlendi.',
                        })
                      }
                      title={pc.status === 'locked' ? 'Kilidi Aç' : 'Kilitle'}
                      className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                    >
                      {pc.status === 'locked' ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
