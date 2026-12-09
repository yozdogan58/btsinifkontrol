export function buildStudentAgentScript(defaultHost: string, port: number, udpPort: number): string {
  return `#!/usr/bin/env node
/**
 * BT Sınıfı Öğrenci İstemci Ajanı (Sıfır Bağımlılık - Node.js 22+)
 * Otomatik UDP IP keşfi ile öğretmen bilgisayarını bulur ve WebSocket üzerinden bağlanır.
 */
import dgram from 'node:dgram';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { exec } from 'node:child_process';

const FALLBACK_HOST = process.env.TEACHER_IP || ${JSON.stringify(defaultHost)};
const SERVER_PORT = Number(process.env.TEACHER_PORT || ${port});
const UDP_PORT = Number(process.env.UDP_DISCOVERY_PORT || ${udpPort});
const DESK_HINT = process.env.PC_ID || '';

const HOMEWORK_DIR = path.join(os.homedir(), 'Desktop', 'BT_Odevler');
fs.mkdirSync(HOMEWORK_DIR, { recursive: true });

function getLocalIp() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) return net.address;
    }
  }
  return '127.0.0.1';
}

function getCpuUsagePercent() {
  const load = os.loadavg()[0] || 0;
  const cores = os.cpus().length || 1;
  return Math.min(99, Math.max(2, Math.round((load / cores) * 100)));
}

function getRamUsagePercent() {
  const total = os.totalmem();
  const free = os.freemem();
  return Math.round(((total - free) / total) * 100);
}

function discoverTeacherIp(timeoutMs = 2500) {
  return new Promise((resolve) => {
    const socket = dgram.createSocket('udp4');
    let settled = false;

    const finish = (host, port) => {
      if (settled) return;
      settled = true;
      try { socket.close(); } catch {}
      resolve({ host, port });
    };

    const timer = setTimeout(() => {
      finish(FALLBACK_HOST, SERVER_PORT);
    }, timeoutMs);

    socket.on('error', () => {
      clearTimeout(timer);
      finish(FALLBACK_HOST, SERVER_PORT);
    });

    socket.on('message', (msg) => {
      const text = msg.toString('utf8');
      if (text.startsWith('BT_LAB_OFFER:')) {
        try {
          const offer = JSON.parse(text.slice('BT_LAB_OFFER:'.length));
          clearTimeout(timer);
          finish(offer.host || FALLBACK_HOST, offer.port || SERVER_PORT);
        } catch {}
      }
    });

    socket.bind(() => {
      try {
        socket.setBroadcast(true);
        const payload = Buffer.from('BT_LAB_DISCOVER');
        socket.send(payload, 0, payload.length, UDP_PORT, '255.255.255.255');
      } catch {
        clearTimeout(timer);
        finish(FALLBACK_HOST, SERVER_PORT);
      }
    });
  });
}

function openUrlInBrowser(url) {
  const safeUrl = /^https?:\\/\\//i.test(url) ? url : 'https://' + url;
  const platform = os.platform();
  if (platform === 'win32') {
    exec(\`start "" "\${safeUrl}"\`);
  } else if (platform === 'darwin') {
    exec(\`open "\${safeUrl}"\`);
  } else {
    exec(\`xdg-open "\${safeUrl}"\`);
  }
}

async function downloadAttachment(baseUrl, attachment) {
  if (!attachment) return;
  try {
    const res = await fetch(\`\${baseUrl}/api/files/\${attachment.id}\`);
    if (!res.ok) return;
    const buf = Buffer.from(await res.arrayBuffer());
    const dest = path.join(HOMEWORK_DIR, attachment.name);
    fs.writeFileSync(dest, buf);
    console.log('[Ödev İndirildi]', dest);
  } catch (err) {
    console.error('[Ödev İndirme Hatası]', err.message);
  }
}

async function connectLoop() {
  const { host, port } = await discoverTeacherIp();
  const baseUrl = \`http://\${host}:\${port}\`;
  const wsUrl = \`ws://\${host}:\${port}/ws\`;
  console.log(\`[BT Öğrenci Ajanı] Öğretmen sunucusuna bağlanılıyor: \${wsUrl}\`);

  const ws = new WebSocket(wsUrl);
  let heartbeatTimer = null;

  ws.addEventListener('open', () => {
    console.log('[BT Öğrenci Ajanı] Bağlantı kuruldu. Yerel IP:', getLocalIp());
    ws.send(JSON.stringify({
      type: 'student:register',
      payload: {
        requestedId: DESK_HINT || undefined,
        ip: getLocalIp(),
        hostname: os.hostname(),
        os: \`\${os.platform()} \${os.release()}\`,
        studentName: os.userInfo().username || 'Öğrenci',
        studentNo: '',
        connectionType: 'real-agent',
        activeApp: 'Masaüstü',
        activeUrl: 'yerel-ag',
        cpuPercent: getCpuUsagePercent(),
        ramPercent: getRamUsagePercent(),
      }
    }));

    heartbeatTimer = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({
          type: 'student:heartbeat',
          payload: {
            cpuPercent: getCpuUsagePercent(),
            ramPercent: getRamUsagePercent(),
            activeApp: 'BT İstemcisi',
          }
        }));
      }
    }, 5000);
  });

  ws.addEventListener('message', async (event) => {
    try {
      const msg = JSON.parse(String(event.data));
      if (msg.type === 'command:lock') {
        console.log('[KİLİT]', msg.payload?.message || 'Ekran öğretmen tarafından kilitlendi.');
      } else if (msg.type === 'command:unlock') {
        console.log('[KİLİT AÇILDI]');
      } else if (msg.type === 'command:open-url' && msg.payload?.url) {
        console.log('[URL AÇ]', msg.payload.url);
        openUrlInBrowser(msg.payload.url);
      } else if (msg.type === 'command:message') {
        console.log('[ÖĞRETMEN MESAJI]', msg.payload?.message);
      } else if (msg.type === 'policy:updated') {
        console.log('[İNTERNET POLİTİKASI]', msg.payload?.mode);
      } else if (msg.type === 'assignment:new' && msg.payload?.attachment) {
        await downloadAttachment(baseUrl, msg.payload.attachment);
      }
    } catch {}
  });

  ws.addEventListener('close', () => {
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    console.log('[BT Öğrenci Ajanı] Bağlantı kesildi. 4 saniye içinde yeniden deneniyor...');
    setTimeout(connectLoop, 4000);
  });

  ws.addEventListener('error', () => {
    // close handler reconnects automatically
  });
}

connectLoop();
`;
}

export function buildWindowsLauncherBat(): string {
  return `@echo off
title BT Sinifi Ogrenci Ajani
echo BT Sinifi Ogretmen sunucusu otomatik IP ile araniyor...
where node >nul 2>nul
if %errorlevel% neq 0 (
  echo HATA: Node.js 22+ kurulu degil. Lutfen nodejs.org uzerinden kurun.
  pause
  exit /b 1
)
node "%~dp0bt-ogrenci-ajan.mjs"
pause
`;
}

export function buildPardusLauncherSh(): string {
  return `#!/usr/bin/env bash
# Pardus / Linux BT Sınıfı Öğrenci Ajanı Başlatıcı
echo "BT Sınıfı Öğretmen sunucusu otomatik IP ile aranıyor..."
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
if ! command -v node >/dev/null 2>&1; then
  echo "HATA: Node.js kurulu değil. Lütfen Node.js 22+ kurun."
  exit 1
fi
node "$SCRIPT_DIR/bt-ogrenci-ajan.mjs"
`;
}
