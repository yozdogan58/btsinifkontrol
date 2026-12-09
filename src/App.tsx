import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  ExternalLink,
  Lock,
  Menu,
  Monitor,
  Network,
  Presentation,
  ShieldBan,
  Unlock,
  X,
} from 'lucide-react';
import { AssignmentsView } from './components/AssignmentsView';
import { AutoIpNetworkView } from './components/AutoIpNetworkView';
import { BroadcastModal } from './components/BroadcastModal';
import { ClassroomGrid } from './components/ClassroomGrid';
import { InternetRestrictionView } from './components/InternetRestrictionView';
import { RemoteControlModal } from './components/RemoteControlModal';
import { StudentClientView } from './components/StudentClientView';
import { useTeacherSocket } from './hooks/useTeacherSocket';
import type { ComputerNode } from './types';

type NavTab = 'monitors' | 'assignments' | 'internet' | 'network';

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'monitors', label: 'Ekran İzleme', icon: Monitor },
  { id: 'assignments', label: 'Ödev Merkezi', icon: BookOpen },
  { id: 'internet', label: 'İnternet Kısıtlama', icon: ShieldBan },
  { id: 'network', label: 'Otomatik IP & Ağ', icon: Network },
];

export default function App() {
  const initialParams = useMemo(() => new URLSearchParams(window.location.search), []);
  const isStudentUrl = initialParams.get('rol') === 'ogrenci' || window.location.pathname === '/ogrenci';
  const requestedPcId = initialParams.get('pc') || undefined;

  const [roleMode, setRoleMode] = useState<'teacher' | 'student'>(isStudentUrl ? 'student' : 'teacher');
  const [activeTab, setActiveTab] = useState<NavTab>('monitors');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [inspectedPcId, setInspectedPcId] = useState<string | null>(null);
  const [broadcastModalOpen, setBroadcastModalOpen] = useState(false);

  const teacher = useTeacherSocket(roleMode === 'teacher');

  const inspectedComputer: ComputerNode | null = useMemo(() => {
    if (!inspectedPcId || !teacher.snapshot) return null;
    return teacher.snapshot.computers.find((c) => c.id === inspectedPcId) || null;
  }, [inspectedPcId, teacher.snapshot]);

  const totalSubmissions = useMemo(() => {
    if (!teacher.snapshot) return 0;
    return teacher.snapshot.assignments.reduce((acc, a) => acc + a.submissions.length, 0);
  }, [teacher.snapshot]);

  const allLocked = useMemo(() => {
    if (!teacher.snapshot) return false;
    const online = teacher.snapshot.computers.filter((c) => c.status !== 'offline');
    return online.length > 0 && online.every((c) => c.status === 'locked');
  }, [teacher.snapshot]);

  const handleOpenStudentWindow = () => {
    const base = `${window.location.origin}${window.location.pathname}`;
    window.open(`${base}?rol=ogrenci`, '_blank', 'noopener,noreferrer');
  };

  if (roleMode === 'student') {
    return (
      <StudentClientView
        requestedPcId={requestedPcId}
        onExitToTeacher={isStudentUrl ? undefined : () => setRoleMode('teacher')}
      />
    );
  }

  const snap = teacher.snapshot;
  const activeTabLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label || 'Ekran İzleme';

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar (248px) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[248px] flex-col border-r border-slate-200 bg-white transition-transform lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-14 items-center justify-between border-b border-slate-200 px-5">
          <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
            BT Sınıfı Kontrol
          </span>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded p-1 text-slate-400 hover:text-slate-700 lg:hidden"
            aria-label="Menüyü kapat"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setSidebarOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-blue-600' : 'text-slate-400'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4 space-y-2.5">
          <button
            type="button"
            onClick={handleOpenStudentWindow}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Öğrenci Sekmesi Aç
          </button>
          <button
            type="button"
            onClick={() => setRoleMode('student')}
            className="flex w-full items-center justify-center rounded-lg bg-slate-100 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-200"
          >
            Öğrenci Görünümüne Geç
          </button>
          <p className="text-center font-mono text-[11px] text-slate-500">
            {teacher.backendMode === 'static'
              ? 'Statik HTML (GitHub Pages)'
              : teacher.wsConnected
                ? 'WebSocket Sunucu Bağlı'
                : 'Yeniden bağlanıyor...'}
          </p>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar Contract: Breadcrumb Left, 1-2 Primary Actions Right */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Menüyü aç"
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="font-medium text-slate-500 truncate">
                {snap?.classroomName || 'BT Laboratuvarı'}
              </span>
              <span className="text-slate-300">/</span>
              <span className="font-semibold text-slate-900 whitespace-nowrap">{activeTabLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (snap?.broadcast.active) {
                  teacher.sendBroadcast({ active: false });
                } else {
                  setBroadcastModalOpen(true);
                }
              }}
              className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                snap?.broadcast.active
                  ? 'border-red-300 bg-red-50 text-red-700 hover:bg-red-100'
                  : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
              }`}
            >
              <Presentation className="h-3.5 w-3.5" />
              {snap?.broadcast.active ? 'Yayını Durdur' : 'Ekranımı Yansıt'}
            </button>

            <button
              type="button"
              onClick={() =>
                teacher.sendCommand(
                  [],
                  allLocked ? 'unlock' : 'lock',
                  allLocked
                    ? undefined
                    : { message: 'Ekran öğretmen tarafından kilitlendi. Lütfen dersi dinleyiniz.' }
                )
              }
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0 ${
                allLocked ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-blue-600 hover:bg-blue-700'
              }`}
            >
              {allLocked ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
              {allLocked ? 'Tüm Kilitleri Aç' : 'Sınıfı Kilitle'}
            </button>
          </div>
        </header>

        {/* Main Workspace Viewport */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 p-6">
          {!snap ? (
            <div className="space-y-4">
              <div className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white" />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="h-44 animate-pulse rounded-xl border border-slate-200 bg-white" />
                ))}
              </div>
            </div>
          ) : activeTab === 'monitors' ? (
            <ClassroomGrid
              computers={snap.computers}
              internetMode={snap.internetPolicy.mode}
              totalSubmissions={totalSubmissions}
              virtualLabActive={snap.virtualLabActive}
              selectedIds={selectedIds}
              onSelectionChange={setSelectedIds}
              onInspectComputer={(pc) => setInspectedPcId(pc.id)}
              onCommand={teacher.sendCommand}
              onAddComputer={() => teacher.addComputer()}
              onToggleVirtualLab={teacher.toggleVirtualLab}
              onOpenStudentWindow={handleOpenStudentWindow}
            />
          ) : activeTab === 'assignments' ? (
            <AssignmentsView
              assignments={snap.assignments}
              computers={snap.computers}
              onUploadFile={teacher.uploadFile}
              onDownloadFile={teacher.downloadStoredFile}
              onPreviewFile={teacher.previewStoredFile}
              onCreateAssignment={teacher.createAssignment}
              onDeleteAssignment={teacher.deleteAssignment}
              onGradeSubmission={teacher.gradeSubmission}
            />
          ) : activeTab === 'internet' ? (
            <InternetRestrictionView
              policy={snap.internetPolicy}
              computers={snap.computers}
              onUpdatePolicy={teacher.updatePolicy}
              onUpdatePcPolicy={teacher.updatePcPolicy}
            />
          ) : (
            <AutoIpNetworkView
              networkInterfaces={snap.networkInterfaces}
              discoveryConfig={snap.discoveryConfig}
              computers={snap.computers}
              virtualLabActive={snap.virtualLabActive}
              backendMode={teacher.backendMode}
              onSaveSettings={teacher.updateLabSettings}
              onScanNetwork={teacher.scanNetwork}
              onToggleVirtualLab={teacher.toggleVirtualLab}
              onOpenStudentWindow={handleOpenStudentWindow}
            />
          )}
        </main>
      </div>

      {/* Remote Control Modal */}
      {inspectedComputer && snap && (
        <RemoteControlModal
          computer={inspectedComputer}
          globalPolicyMode={snap.internetPolicy.mode}
          onClose={() => setInspectedPcId(null)}
          onCommand={teacher.sendCommand}
          onPcPolicy={teacher.updatePcPolicy}
          onRemoteInput={teacher.sendRemoteInput}
          onUpdateComputer={teacher.updateComputer}
        />
      )}

      {/* Teacher Broadcast Modal */}
      {broadcastModalOpen && snap && (
        <BroadcastModal
          broadcast={snap.broadcast}
          selectedIds={selectedIds}
          totalComputers={snap.computers.length}
          onClose={() => setBroadcastModalOpen(false)}
          onSendBroadcast={teacher.sendBroadcast}
        />
      )}
    </div>
  );
}
