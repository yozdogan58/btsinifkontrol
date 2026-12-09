import WebSocket from 'ws';

interface VirtualClientRecord {
  pcId: string;
  ws: WebSocket;
  timer: ReturnType<typeof setInterval> | null;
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

function buildMonitorSvgDataUrl(pcId: string, studentName: string, app: string, url: string, tick: number): string {
  const codeLines = [
    `def sinif_kontrol(ogrenci="${studentName.split(' ')[0]}"):`,
    `    for adim in range(1, ${(tick % 5) + 4}):`,
    `        print(f"${pcId} -> Adim {adim} tamamlandi")`,
    `    return "Hazir"`,
  ];
  const isBrowser = app.toLowerCase().includes('chrome');
  const bg = isBrowser ? '#0f172a' : '#111827';
  const accent = isBrowser ? '#3b82f6' : '#10b981';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="0 0 320 180">
    <rect width="320" height="180" fill="${bg}"/>
    <rect width="320" height="22" fill="#1e293b"/>
    <circle cx="12" cy="11" r="3.5" fill="#ef4444"/>
    <circle cx="24" cy="11" r="3.5" fill="#f59e0b"/>
    <circle cx="36" cy="11" r="3.5" fill="#22c55e"/>
    <text x="50" y="14" fill="#cbd5e1" font-family="monospace" font-size="9">${app}</text>
    ${isBrowser ? `
      <rect x="16" y="32" width="288" height="18" rx="4" fill="#1e293b"/>
      <text x="24" y="44" fill="#94a3b8" font-family="monospace" font-size="9">https://${url}</text>
      <rect x="16" y="60" width="180" height="14" rx="2" fill="${accent}" opacity="0.85"/>
      <rect x="16" y="82" width="288" height="44" rx="4" fill="#1e293b"/>
      <rect x="26" y="92" width="140" height="8" rx="2" fill="#64748b"/>
      <rect x="26" y="106" width="220" height="8" rx="2" fill="#475569"/>
      <rect x="16" y="136" width="136" height="28" rx="4" fill="#1e293b"/>
      <rect x="168" y="136" width="136" height="28" rx="4" fill="#1e293b"/>
    ` : `
      <rect x="12" y="30" width="56" height="138" rx="3" fill="#1e293b"/>
      <rect x="18" y="40" width="44" height="6" rx="2" fill="#475569"/>
      <rect x="18" y="54" width="36" height="6" rx="2" fill="#334155"/>
      <rect x="18" y="68" width="40" height="6" rx="2" fill="#334155"/>
      <text x="78" y="48" fill="#38bdf8" font-family="monospace" font-size="9">${codeLines[0]}</text>
      <text x="78" y="66" fill="#e2e8f0" font-family="monospace" font-size="9">${codeLines[1]}</text>
      <text x="78" y="84" fill="#a7f3d0" font-family="monospace" font-size="9">${codeLines[2]}</text>
      <text x="78" y="102" fill="#fde68a" font-family="monospace" font-size="9">${codeLines[3]}</text>
      <rect x="78" y="122" width="226" height="46" rx="3" fill="#020617"/>
      <text x="86" y="138" fill="#4ade80" font-family="monospace" font-size="8.5">&gt; python3 main.py [${pcId}]</text>
      <text x="86" y="154" fill="#94a3b8" font-family="monospace" font-size="8.5">Adim ${(tick % 5) + 1} calistiriliyor...</text>
    `}
    <rect width="320" height="14" y="166" fill="#0f172a" opacity="0.9"/>
    <text x="10" y="176" fill="#94a3b8" font-family="monospace" font-size="8">${pcId} · ${studentName}</text>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export class VirtualLabManager {
  private clients: Map<string, VirtualClientRecord> = new Map();
  private port: number;
  private active = false;

  constructor(port: number) {
    this.port = port;
  }

  isActive(): boolean {
    return this.active;
  }

  start(pcIds: string[], skipIds: Set<string>): void {
    this.stop();
    this.active = true;

    pcIds.forEach((pcId, index) => {
      if (skipIds.has(pcId)) return;
      const sample = SAMPLE_STUDENTS[index % SAMPLE_STUDENTS.length];
      const ws = new WebSocket(`ws://127.0.0.1:${this.port}/ws`);
      let tick = index;

      const record: VirtualClientRecord = { pcId, ws, timer: null };
      this.clients.set(pcId, record);

      ws.on('open', () => {
        ws.send(
          JSON.stringify({
            type: 'student:register',
            payload: {
              requestedId: pcId,
              ip: `192.168.1.${101 + index}`,
              hostname: `LAB-${pcId}`,
              os: sample.os,
              studentName: sample.name,
              studentNo: sample.no,
              connectionType: 'virtual-lab',
              activeApp: sample.app,
              activeUrl: sample.url,
              cpuPercent: 12 + ((index * 7) % 38),
              ramPercent: 34 + ((index * 5) % 35),
              screenFrame: buildMonitorSvgDataUrl(pcId, sample.name, sample.app, sample.url, tick),
            },
          })
        );

        record.timer = setInterval(() => {
          if (ws.readyState !== WebSocket.OPEN) return;
          tick += 1;
          ws.send(
            JSON.stringify({
              type: 'student:heartbeat',
              payload: {
                cpuPercent: 10 + ((tick * 11 + index * 3) % 45),
                ramPercent: 36 + ((index * 5 + (tick % 4)) % 35),
                screenFrame: buildMonitorSvgDataUrl(pcId, sample.name, sample.app, sample.url, tick),
              },
            })
          );
        }, 6500);
      });

      ws.on('message', (raw) => {
        try {
          const msg = JSON.parse(raw.toString('utf8'));
          if (msg.type === 'command:open-url' && msg.payload?.url) {
            sample.url = msg.payload.url;
            sample.app = `Chrome · ${msg.payload.url}`;
            ws.send(
              JSON.stringify({
                type: 'student:heartbeat',
                payload: {
                  activeApp: sample.app,
                  activeUrl: sample.url,
                  screenFrame: buildMonitorSvgDataUrl(pcId, sample.name, sample.app, sample.url, tick + 1),
                },
              })
            );
          }
        } catch {
          // ignore parse error
        }
      });

      ws.on('error', () => {
        // handled cleanly
      });
    });
  }

  disconnectOne(pcId: string): void {
    const rec = this.clients.get(pcId);
    if (!rec) return;
    if (rec.timer) clearInterval(rec.timer);
    try {
      rec.ws.close();
    } catch {
      // ignore
    }
    this.clients.delete(pcId);
  }

  stop(): void {
    this.active = false;
    for (const [pcId] of this.clients) {
      this.disconnectOne(pcId);
    }
    this.clients.clear();
  }
}
