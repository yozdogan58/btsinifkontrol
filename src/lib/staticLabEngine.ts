import type {
  Assignment,
  AssignmentSubmission,
  ComputerNode,
  DiscoveredHost,
  InternetMode,
  InternetPolicy,
  LabSnapshot,
  StoredFileMeta,
} from '../types';

const STORAGE_STATE_KEY = 'bt_lab_static_state_v1';
const STORAGE_FILES_KEY = 'bt_lab_static_files_v1';
const CHANNEL_NAME = 'bt_lab_channel_v1';

interface StoredStaticFile {
  meta: StoredFileMeta;
  dataUrl: string;
}

const SAMPLE_STUDENTS = [
  { name: 'Ahmet Yılmaz', no: '104', app: 'VS Code · main.py', url: 'code.org', os: 'Windows 11 Edu' },
  { name: 'Zeynep Kaya', no: '112', app: 'Chrome · EBA Ders', url: 'eba.gov.tr', os: 'Windows 11 Edu' },
  { name: 'Emir Demir', no: '118', app: 'Scratch 3.0', url: 'scratch.mit.edu', os: 'Pardus 23' },
  { name: 'Elif Şahin', no: '125', app: 'Chrome · Python Docs', url: 'docs.python.org', os: 'Windows 11 Edu' },
  { name: 'Kerem Çelik', no: '131', app: 'LibreOffice Writer', url: 'yerel-ag', os: 'Pardus 23' },
  { name: 'Defne Arslan', no: '139', app: 'Chrome · Tinkercad', url: 'tinkercad.com', os: 'Windows 11 Edu' },
  { name: 'Mert Aydın', no: '142', app: 'Chrome · YouTube', url: 'youtube.com', os: 'Windows 11 Edu' },
  { name: 'Aslı Öztürk', no: '147', app: 'VS Code · index.html', url: 'developer.mozilla.org', os: 'Pardus 23' },
  { name: 'Yusuf Koç', no: '153', app: 'Thonny Python IDE', url: 'yerel-ag', os: 'Pardus 23' },
  { name: 'Ece Kurt', no: '158', app: 'Chrome · Canva Edu', url: 'canva.com', os: 'Windows 11 Edu' },
  { name: 'Berat Yıldız', no: '164', app: 'Chrome · Poki Oyun', url: 'poki.com', os: 'Windows 11 Edu' },
  { name: 'Nehir Aksoy', no: '169', app: 'Scratch 3.0', url: 'scratch.mit.edu', os: 'Windows 11 Edu' },
  { name: 'Caner Erdoğan', no: '172', app: 'VS Code · algo.py', url: 'python.org', os: 'Pardus 23' },
  { name: 'İrem Polat', no: '179', app: 'Chrome · W3Schools', url: 'w3schools.com', os: 'Windows 11 Edu' },
  { name: 'Umut Özkan', no: '183', app: 'GIMP Görüntü İşleme', url: 'yerel-ag', os: 'Pardus 23' },
  { name: 'Melis Şimşek', no: '188', app: 'Chrome · EBA Akademi', url: 'eba.gov.tr', os: 'Windows 11 Edu' },
  { name: 'Kaan Doğan', no: '191', app: 'Thonny Python IDE', url: 'code.org', os: 'Windows 11 Edu' },
  { name: 'Sude Yalçın', no: '196', app: 'Chrome · Google Docs', url: 'docs.google.com', os: 'Windows 11 Edu' },
  { name: 'Arda Kılıç', no: '202', app: 'VS Code · style.css', url: 'tailwindcss.com', os: 'Pardus 23' },
  { name: 'Yağmur Güneş', no: '208', app: 'Chrome · EBA Sınav', url: 'eba.gov.tr', os: 'Windows 11 Edu' },
  { name: 'Ege Korkmaz', no: '214', app: 'Scratch 3.0', url: 'scratch.mit.edu', os: 'Windows 11 Edu' },
  { name: 'Buse Taş', no: '219', app: 'Chrome · Kahoot', url: 'kahoot.it', os: 'Windows 11 Edu' },
  { name: 'Tuna Bulut', no: '223', app: 'VS Code · app.js', url: 'github.com', os: 'Pardus 23' },
  { name: 'Selin Yavuz', no: '229', app: 'LibreOffice Calc', url: 'yerel-ag', os: 'Pardus 23' },
];

export function buildStaticMonitorSvg(pcId: string, studentName: string, app: string, url: string): string {
  const isBrowser = app.toLowerCase().includes('chrome');
  const bg = isBrowser ? '#0f172a' : '#111827';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="0 0 320 180">
    <rect width="320" height="180" fill="${bg}"/>
    <rect width="320" height="22" fill="#1e293b"/>
    <circle cx="12" cy="11" r="3.5" fill="#ef4444"/>
    <circle cx="24" cy="11" r="3.5" fill="#f59e0b"/>
    <circle cx="36" cy="11" r="3.5" fill="#22c55e"/>
    <text x="50" y="14" fill="#cbd5e1" font-family="monospace" font-size="9">${app}</text>
    ${
      isBrowser
        ? `<rect x="16" y="32" width="288" height="18" rx="4" fill="#1e293b"/>
           <text x="24" y="44" fill="#94a3b8" font-family="monospace" font-size="9">https://${url}</text>
           <rect x="16" y="60" width="180" height="14" rx="2" fill="#3b82f6" opacity="0.85"/>
           <rect x="16" y="82" width="288" height="44" rx="4" fill="#1e293b"/>
           <rect x="26" y="92" width="140" height="8" rx="2" fill="#64748b"/>
           <rect x="26" y="106" width="220" height="8" rx="2" fill="#475569"/>`
        : `<rect x="12" y="30" width="56" height="138" rx="3" fill="#1e293b"/>
           <text x="78" y="48" fill="#38bdf8" font-family="monospace" font-size="9">def sinif_kontrol("${studentName.split(' ')[0]}"):</text>
           <text x="78" y="66" fill="#e2e8f0" font-family="monospace" font-size="9">    for adim in range(1, 5):</text>
           <text x="78" y="84" fill="#a7f3d0" font-family="monospace" font-size="9">        print("${pcId} hazir")</text>
           <rect x="78" y="122" width="226" height="46" rx="3" fill="#020617"/>
           <text x="86" y="138" fill="#4ade80" font-family="monospace" font-size="8.5">&gt; python3 main.py [${pcId}]</text>`
    }
    <rect width="320" height="14" y="166" fill="#0f172a" opacity="0.9"/>
    <text x="10" y="176" fill="#94a3b8" font-family="monospace" font-size="8">${pcId} · ${studentName}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function seedStarterStaticFile(): Record<string, StoredStaticFile> {
  const starterId = 'seed-python-donguler';
  const code = `# BT Sınıfı Uygulama Ödevi: Python Döngüler ve Koşullar
# Öğrenci Adı:
# Öğrenci No:

def cift_sayilari_listele(sinir):
    sonuc = []
    for sayi in range(1, sinir + 1):
        if sayi % 2 == 0:
            sonuc.append(sayi)
    return sonuc

if __name__ == "__main__":
    print("1 ile 20 arasındaki çift sayılar:", cift_sayilari_listele(20))
`;
  const dataUrl = `data:text/x-python;charset=utf-8,${encodeURIComponent(code)}`;
  return {
    [starterId]: {
      meta: {
        id: starterId,
        name: 'donguler_uygulama.py',
        mimeType: 'text/x-python',
        size: new Blob([code]).size,
      },
      dataUrl,
    },
  };
}

function createInitialStaticSnapshot(): LabSnapshot {
  const computers: ComputerNode[] = [];
  for (let i = 0; i < 24; i++) {
    const num = i + 1;
    const padded = String(num).padStart(2, '0');
    const hexOctet = (101 + i).toString(16).padStart(2, '0').toUpperCase();
    computers.push({
      id: `PC-${padded}`,
      deskNumber: num,
      name: `Masa ${padded}`,
      ip: `192.168.1.${101 + i}`,
      mac: `00:1B:44:11:3A:${hexOctet}`,
      hostname: `LAB-PC${padded}`,
      studentName: '',
      studentNo: '',
      os: i % 3 === 2 ? 'Pardus 23' : 'Windows 11 Edu',
      activeApp: 'Bağlantı bekleniyor',
      activeUrl: '',
      cpuPercent: 0,
      ramPercent: 0,
      status: 'offline',
      connectionType: 'unconnected',
      muted: false,
      internetOverride: null,
      lockMessage: 'Ekran öğretmen tarafından kilitlendi. Lütfen dinleyiniz.',
      lastMessage: null,
      lastSeen: '',
      screenFrame: null,
      remoteCursor: null,
    });
  }

  return {
    classroomName: 'BT Laboratuvarı - 1',
    teacherName: 'Bilişim Öğretmeni',
    computers,
    internetPolicy: {
      mode: 'blacklist',
      blacklist: ['youtube.com', 'instagram.com', 'tiktok.com', 'poki.com', 'roblox.com', 'discord.com'],
      whitelist: ['eba.gov.tr', 'scratch.mit.edu', 'code.org', 'docs.python.org', 'w3schools.com'],
      updatedAt: new Date().toISOString(),
    },
    assignments: [
      {
        id: 'asg-python-01',
        title: 'Python Döngüler ve Koşullar Uygulaması',
        description:
          'Ekli şablon Python dosyasını indirin, fonksiyonu kullanıcıdan alınan sayıya göre çalışacak şekilde güncelleyip teslim edin.',
        dueTime: 'Ders Sonu (15:30)',
        targetComputerIds: [],
        attachment: {
          id: 'seed-python-donguler',
          name: 'donguler_uygulama.py',
          mimeType: 'text/x-python',
          size: 328,
        },
        createdAt: new Date().toISOString(),
        submissions: [],
      },
    ],
    broadcast: {
      active: false,
      title: 'Öğretmen Ekranı Paylaşımı',
      message: '',
      imageData: null,
      urlToShow: null,
      targetComputerIds: [],
      startedAt: null,
    },
    discoveryConfig: {
      subnetPrefix: '192.168.1.',
      startOctet: 101,
      endOctet: 125,
      autoAcceptNewClients: true,
      udpDiscoveryPort: 41234,
      serverPort: 3000,
    },
    networkInterfaces: [
      {
        name: 'Yerel Ağ (GitHub Pages Statik Mod)',
        address: '192.168.1.10',
        netmask: '255.255.255.0',
        cidr: '192.168.1.10/24',
      },
    ],
    virtualLabActive: false,
  };
}

export function loadStaticSnapshot(): LabSnapshot {
  try {
    const raw = localStorage.getItem(STORAGE_STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LabSnapshot;
      if (
        parsed &&
        Array.isArray(parsed.computers) &&
        parsed.internetPolicy &&
        Array.isArray(parsed.assignments) &&
        parsed.discoveryConfig
      ) {
        return parsed;
      }
    }
  } catch {
    // fall through
  }
  const initial = createInitialStaticSnapshot();
  saveStaticSnapshot(initial);
  return initial;
}

export function saveStaticSnapshot(snap: LabSnapshot): void {
  try {
    // Keep screenFrames compact if needed
    localStorage.setItem(STORAGE_STATE_KEY, JSON.stringify(snap));
  } catch {
    // if quota exceeded, strip heavy screenFrames and retry
    const slim: LabSnapshot = {
      ...snap,
      computers: snap.computers.map((c) => ({
        ...c,
        screenFrame: c.screenFrame?.startsWith('data:image/svg') ? c.screenFrame : null,
      })),
    };
    try {
      localStorage.setItem(STORAGE_STATE_KEY, JSON.stringify(slim));
    } catch {
      // ignore
    }
  }
}

export function loadStaticFiles(): Record<string, StoredStaticFile> {
  try {
    const raw = localStorage.getItem(STORAGE_FILES_KEY);
    if (raw) return JSON.parse(raw) as Record<string, StoredStaticFile>;
  } catch {
    // fall through
  }
  const seeded = seedStarterStaticFile();
  try {
    localStorage.setItem(STORAGE_FILES_KEY, JSON.stringify(seeded));
  } catch {
    // ignore
  }
  return seeded;
}

export function saveStaticFile(file: File): Promise<StoredFileMeta> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const id = `file-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const meta: StoredFileMeta = {
        id,
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        size: file.size,
      };
      const files = loadStaticFiles();
      files[id] = { meta, dataUrl: String(reader.result) };
      try {
        localStorage.setItem(STORAGE_FILES_KEY, JSON.stringify(files));
      } catch {
        // ignore storage cap
      }
      resolve(meta);
    };
    reader.onerror = () => reject(new Error('Dosya okunamadı.'));
    reader.readAsDataURL(file);
  });
}

export function getStaticFile(id: string): StoredStaticFile | null {
  const files = loadStaticFiles();
  return files[id] || null;
}

export function getStaticFileTextPreview(id: string): string | null {
  const item = getStaticFile(id);
  if (!item) return null;
  if (item.dataUrl.startsWith('data:text/') || item.dataUrl.includes(';charset=utf-8,')) {
    const idx = item.dataUrl.indexOf(',');
    if (idx >= 0) return decodeURIComponent(item.dataUrl.slice(idx + 1));
  }
  try {
    const b64Idx = item.dataUrl.indexOf(';base64,');
    if (b64Idx >= 0) {
      const b64 = item.dataUrl.slice(b64Idx + 8);
      return decodeURIComponent(escape(atob(b64)));
    }
  } catch {
    // binary fallback
  }
  return '(Bu dosya türü metin önizlemesi için uygun değil — İndir düğmesini kullanın.)';
}

export function activateStaticVirtualLab(snap: LabSnapshot, active: boolean): LabSnapshot {
  const computers = snap.computers.map((pc, index) => {
    if (pc.connectionType === 'real-browser' || pc.connectionType === 'real-agent') {
      return pc;
    }
    if (!active) {
      return {
        ...pc,
        status: 'offline' as const,
        connectionType: 'unconnected' as const,
        screenFrame: null,
        cpuPercent: 0,
        ramPercent: 0,
        activeApp: 'Bağlantı bekleniyor',
      };
    }
    const sample = SAMPLE_STUDENTS[index % SAMPLE_STUDENTS.length];
    return {
      ...pc,
      studentName: sample.name,
      studentNo: sample.no,
      os: sample.os,
      activeApp: sample.app,
      activeUrl: sample.url,
      cpuPercent: 12 + ((index * 7) % 36),
      ramPercent: 32 + ((index * 5) % 34),
      status: snap.broadcast.active ? ('broadcast' as const) : ('online' as const),
      connectionType: 'virtual-lab' as const,
      lastSeen: new Date().toISOString(),
      screenFrame: buildStaticMonitorSvg(pc.id, sample.name, sample.app, sample.url),
    };
  });
  return { ...snap, computers, virtualLabActive: active };
}

export function scanStaticNetwork(
  snap: LabSnapshot,
  subnetPrefix: string,
  startOctet: number,
  endOctet: number
): DiscoveredHost[] {
  const results: DiscoveredHost[] = [];
  for (let oct = startOctet; oct <= endOctet && results.length < 32; oct++) {
    const ip = `${subnetPrefix}${oct}`;
    const pc = snap.computers.find((c) => c.ip === ip);
    results.push({
      ip,
      status: pc && pc.status !== 'offline' ? 'agent-ready' : 'timeout',
      latencyMs: pc && pc.status !== 'offline' ? 2 : 120,
      assignedComputerId: pc?.id || null,
    });
  }
  return results;
}

export function openStaticChannel(): BroadcastChannel | null {
  try {
    if (typeof BroadcastChannel === 'undefined') return null;
    return new BroadcastChannel(CHANNEL_NAME);
  } catch {
    return null;
  }
}

export function applyStaticAssignmentSubmission(
  snap: LabSnapshot,
  assignmentId: string,
  payload: {
    computerId: string;
    studentName: string;
    studentNo: string;
    note: string;
    file: StoredFileMeta;
  }
): LabSnapshot {
  const assignments: Assignment[] = snap.assignments.map((asg) => {
    if (asg.id !== assignmentId) return asg;
    const sub: AssignmentSubmission = {
      id: `sub-${Date.now()}`,
      assignmentId,
      computerId: payload.computerId,
      studentName: payload.studentName,
      studentNo: payload.studentNo,
      note: payload.note,
      file: payload.file,
      submittedAt: new Date().toISOString(),
      grade: null,
      teacherFeedback: null,
    };
    const filtered = asg.submissions.filter((s) => s.computerId !== payload.computerId);
    return { ...asg, submissions: [...filtered, sub] };
  });
  return { ...snap, assignments };
}

export type { InternetMode, InternetPolicy };
