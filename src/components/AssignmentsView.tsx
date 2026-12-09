import React, { useMemo, useState } from 'react';
import {
  Check,
  Download,
  Eye,
  FileText,
  FolderUp,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type { Assignment, ComputerNode, StoredFileMeta } from '../types';

interface AssignmentsViewProps {
  assignments: Assignment[];
  computers: ComputerNode[];
  onUploadFile: (file: File) => Promise<StoredFileMeta>;
  onCreateAssignment: (data: {
    title: string;
    description: string;
    dueTime: string;
    targetComputerIds: string[];
    attachment: StoredFileMeta | null;
  }) => Promise<Assignment>;
  onDeleteAssignment: (id: string) => Promise<void>;
  onGradeSubmission: (
    assignmentId: string,
    submissionId: string,
    grade: string,
    teacherFeedback: string
  ) => Promise<void>;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const AssignmentsView: React.FC<AssignmentsViewProps> = ({
  assignments,
  computers,
  onUploadFile,
  onCreateAssignment,
  onDeleteAssignment,
  onGradeSubmission,
}) => {
  const [selectedId, setSelectedId] = useState<string>(assignments[0]?.id || '');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueTime, setDueTime] = useState('Ders Sonu (15:30)');
  const [targetScope, setTargetScope] = useState<'all' | 'online'>('all');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [previewData, setPreviewData] = useState<{ name: string; text: string } | null>(null);
  const [gradeInputs, setGradeInputs] = useState<Record<string, { grade: string; feedback: string }>>({});

  const activeAssignment = useMemo(
    () => assignments.find((a) => a.id === selectedId) || assignments[0] || null,
    [assignments, selectedId]
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Ödev başlığı giriniz.');
      return;
    }
    setSubmitting(true);
    setFormError(null);
    try {
      let attachment: StoredFileMeta | null = null;
      if (selectedFile) {
        attachment = await onUploadFile(selectedFile);
      }
      const targetComputerIds =
        targetScope === 'online'
          ? computers.filter((c) => c.status !== 'offline').map((c) => c.id)
          : [];
      const created = await onCreateAssignment({
        title: title.trim(),
        description: description.trim(),
        dueTime: dueTime.trim() || 'Ders Sonu',
        targetComputerIds,
        attachment,
      });
      setSelectedId(created.id);
      setTitle('');
      setDescription('');
      setSelectedFile(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Ödev gönderilemedi.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePreviewFile = async (fileId: string, fileName: string) => {
    try {
      const res = await fetch(`/api/files/${fileId}/preview`);
      if (!res.ok) return;
      const data = await res.json();
      setPreviewData({ name: fileName, text: data.text || '(Boş dosya)' });
    } catch {
      // ignore
    }
  };

  const targetRoster = useMemo(() => {
    if (!activeAssignment) return [];
    const targetIds = activeAssignment.targetComputerIds;
    return targetIds.length === 0
      ? computers
      : computers.filter((c) => targetIds.includes(c.id));
  }, [activeAssignment, computers]);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Create & Distribute Assignment + Assignment List */}
      <div className="space-y-6 lg:col-span-5">
        <form onSubmit={handleCreate} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Yeni Ödev / Dosya Gönder</h2>
            <span className="text-xs text-slate-500">Anında sınıfa dağıtılır</span>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Ödev Başlığı</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Örn: HTML/CSS Kişisel Sayfa Tasarımı"
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Açıklama / Yönerge</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Öğrencilerin yapması gereken adımları yazın..."
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">Teslim Zamanı</label>
              <input
                type="text"
                value={dueTime}
                onChange={(e) => setDueTime(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Hedef Bilgisayarlar</label>
              <select
                value={targetScope}
                onChange={(e) => setTargetScope(e.target.value as 'all' | 'online')}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="all">Tüm Masalar ({computers.length})</option>
                <option value="online">Sadece Bağlı Masalar</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Başlangıç Dosyası / Materyal Ekle (İsteğe Bağlı)
            </label>
            <label className="mt-1 flex cursor-pointer items-center justify-between rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs text-slate-600 hover:border-blue-400 hover:bg-blue-50/30">
              <span className="flex items-center gap-2 truncate">
                <FolderUp className="h-4 w-4 text-slate-400 shrink-0" />
                {selectedFile ? `${selectedFile.name} (${formatBytes(selectedFile.size)})` : 'Dosya seç (.py, .html, .pdf, .zip...)'}
              </span>
              <input
                type="file"
                className="hidden"
                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
              />
            </label>
          </div>

          {formError && (
            <p className="text-xs font-medium text-red-600">{formError}</p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {submitting ? 'Gönderiliyor...' : 'Ödevi Sınıfa Gönder'}
          </button>
        </form>

        {/* Sent Assignments List */}
        <div className="rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <h3 className="text-sm font-semibold text-slate-900">
              Gönderilen Ödevler ({assignments.length})
            </h3>
          </div>
          {assignments.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              Henüz gönderilmiş ödev bulunmuyor.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {assignments.map((asg) => {
                const isActive = activeAssignment?.id === asg.id;
                return (
                  <div
                    key={asg.id}
                    className={`flex items-start justify-between gap-3 px-5 py-3.5 transition-colors ${
                      isActive ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedId(asg.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate text-xs font-semibold text-slate-900">{asg.title}</p>
                      <p className="mt-1 font-mono text-[11px] text-slate-500 tabular-nums">
                        {asg.submissions.length} teslim · Son: {asg.dueTime}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteAssignment(asg.id)}
                      aria-label="Ödevi sil"
                      className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Right: Submissions & File Collection Matrix */}
      <div className="lg:col-span-7">
        {!activeAssignment ? (
          <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
            <p className="text-sm font-medium text-slate-900">Ödev seçin veya yeni ödev oluşturun</p>
            <p className="mt-1 text-xs text-slate-500">
              Öğrencilerden gelen teslim dosyalarını buradan indirip notlandırabilirsiniz.
            </p>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">{activeAssignment.title}</h2>
                  <p className="mt-1 text-xs text-slate-600">{activeAssignment.description || 'Açıklama eklenmemiş.'}</p>
                  <p className="mt-2 font-mono text-[11px] text-slate-500 tabular-nums">
                    Teslim: {activeAssignment.submissions.length} / {targetRoster.length} masa · Bitiş: {activeAssignment.dueTime}
                  </p>
                </div>
                {activeAssignment.attachment && (
                  <a
                    href={`/api/files/${activeAssignment.attachment.id}`}
                    download={activeAssignment.attachment.name}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0"
                  >
                    <FileText className="h-3.5 w-3.5 text-blue-600" />
                    {activeAssignment.attachment.name}
                  </a>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-medium">Masa</th>
                    <th className="px-4 py-3 font-medium">Öğrenci</th>
                    <th className="px-4 py-3 font-medium">Durum</th>
                    <th className="px-4 py-3 font-medium">Teslim Dosyası</th>
                    <th className="px-4 py-3 font-medium">Not</th>
                    <th className="px-4 py-3 text-right font-medium">İşlemler</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {targetRoster.map((pc) => {
                    const sub = activeAssignment.submissions.find((s) => s.computerId === pc.id);
                    const gradeState = sub
                      ? gradeInputs[sub.id] || {
                          grade: sub.grade || '',
                          feedback: sub.teacherFeedback || '',
                        }
                      : null;

                    return (
                      <tr key={pc.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-mono font-medium text-slate-900">{pc.id}</td>
                        <td className="px-4 py-3 text-slate-700">
                          {sub?.studentName || pc.studentName || '—'}
                        </td>
                        <td className="px-4 py-3">
                          {sub ? (
                            <span className="font-medium text-emerald-700">Teslim Edildi</span>
                          ) : (
                            <span className="text-slate-400">Bekleniyor</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {sub ? (
                            <div>
                              <p className="font-mono text-[11px] font-medium text-slate-800">
                                {sub.file.name}
                              </p>
                              <p className="font-mono text-[10px] text-slate-500 tabular-nums">
                                {formatBytes(sub.file.size)} · {new Date(sub.submittedAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}
                              </p>
                            </div>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {sub && gradeState ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="text"
                                value={gradeState.grade}
                                onChange={(e) =>
                                  setGradeInputs((prev) => ({
                                    ...prev,
                                    [sub.id]: { ...gradeState, grade: e.target.value },
                                  }))
                                }
                                placeholder="100"
                                className="w-14 rounded border border-slate-200 px-2 py-1 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  onGradeSubmission(
                                    activeAssignment.id,
                                    sub.id,
                                    gradeState.grade,
                                    gradeState.feedback
                                  )
                                }
                                title="Notu Kaydet"
                                className="rounded bg-slate-900 p-1.5 text-white hover:bg-slate-800"
                              >
                                <Check className="h-3 w-3" />
                              </button>
                            </div>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {sub ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handlePreviewFile(sub.file.id, sub.file.name)}
                                className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                              >
                                <Eye className="h-3 w-3" />
                                İncele
                              </button>
                              <a
                                href={`/api/files/${sub.file.id}`}
                                download={sub.file.name}
                                className="inline-flex items-center gap-1 rounded bg-blue-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-blue-700"
                              >
                                <Download className="h-3 w-3" />
                                İndir
                              </a>
                            </div>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* File Content Preview Modal */}
      {previewData && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h3 className="font-mono text-sm font-semibold text-slate-900">{previewData.name}</h3>
              <button
                type="button"
                onClick={() => setPreviewData(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <pre className="flex-1 overflow-auto bg-slate-950 p-5 font-mono text-xs leading-relaxed text-slate-100">
              {previewData.text}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
