import dgram from 'node:dgram';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import {
  buildPardusLauncherSh,
  buildStudentAgentScript,
  buildWindowsLauncherBat,
} from './src/lib/agentTemplates.ts';
import { VirtualLabManager } from './server/virtual-lab.ts';
import type {
  Assignment,
  AssignmentSubmission,
  AutoDiscoveryConfig,
  BroadcastState,
  ComputerNode,
  DiscoveredHost,
  InternetMode,
  InternetPolicy,
  LabSnapshot,
  NetworkInterfaceInfo,
  StoredFileMeta,
} from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.join(__dirname, 'data');
const FILES_DIR = path.join(DATA_DIR, 'files');
const STORE_PATH = path.join(DATA_DIR, 'lab-store.json');

fs.mkdirSync(FILES_DIR, { recursive: true });

interface PersistedState {
  classroomName: string;
  teacherName: string;
  computers: ComputerNode[];
  internetPolicy: InternetPolicy;
  assignments: Assignment[];
  discoveryConfig: AutoDiscoveryConfig;
}

function getNetworkInterfaces(): NetworkInterfaceInfo[] {
  const nets = os.networkInterfaces();
  const result: NetworkInterfaceInfo[] = [];
  for (const name of Object.keys(nets)) {
    for (const netInfo of nets[name] || []) {
      if (netInfo.family === 'IPv4' && !netInfo.internal) {
        result.push({
          name,
          address: netInfo.address,
          netmask: netInfo.netmask || '255.255.255.0',
          cidr: netInfo.cidr || `${netInfo.address}/24`,
        });
      }
    }
  }
  if (result.length === 0) {
    result.push({
      name: 'loopback',
      address: '127.0.0.1',
      netmask: '255.0.0.0',
      cidr: '127.0.0.1/8',
    });
  }
  return result;
}

function createInitialComputers(count = 24, subnetPrefix = '192.168.1.', startOctet = 101): ComputerNode[] {
  const list: ComputerNode[] = [];
  for (let i = 0; i < count; i++) {
    const num = i + 1;
    const padded = String(num).padStart(2, '0');
    const hexOctet = (startOctet + i).toString(16).padStart(2, '0').toUpperCase();
    list.push({
      id: `PC-${padded}`,
      deskNumber: num,
      name: `Masa ${padded}`,
      ip: `${subnetPrefix}${startOctet + i}`,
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
  return list;
}

function seedStarterAssignment(): Assignment {
  const starterFileId = 'seed-python-donguler';
  const starterContent = `# BT Sınıfı Uygulama Ödevi: Python Döngüler ve Koşullar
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
  const starterMeta: StoredFileMeta = {
    id: starterFileId,
    name: 'donguler_uygulama.py',
    mimeType: 'text/x-python',
    size: Buffer.byteLength(starterContent, 'utf8'),
  };
  const metaPath = path.join(FILES_DIR, `${starterFileId}.meta.json`);
  const dataPath = path.join(FILES_DIR, `${starterFileId}.bin`);
  if (!fs.existsSync(dataPath)) {
    fs.writeFileSync(dataPath, starterContent, 'utf8');
    fs.writeFileSync(metaPath, JSON.stringify(starterMeta), 'utf8');
  }

  return {
    id: 'asg-python-01',
    title: 'Python Döngüler ve Koşullar Uygulaması',
    description:
      'Ekli şablon Python dosyasını indirin, fonksiyonu kullanıcıdan alınan sayıya göre çalışacak şekilde güncelleyip teslim edin.',
    dueTime: 'Ders Sonu (15:30)',
    targetComputerIds: [],
    attachment: starterMeta,
    createdAt: new Date().toISOString(),
    submissions: [],
  };
}

function loadOrInitState(): PersistedState {
  const nets = getNetworkInterfaces();
  const primaryIp = nets[0]?.address || '192.168.1.10';
  const parts = primaryIp.split('.');
  const detectedPrefix =
    parts.length === 4 && primaryIp !== '127.0.0.1' ? `${parts[0]}.${parts[1]}.${parts[2]}.` : '192.168.1.';

  if (fs.existsSync(STORE_PATH)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8')) as PersistedState;
      // Reset active runtime status on server boot until clients reconnect
      parsed.computers = parsed.computers.map((pc) => ({
        ...pc,
        status: 'offline',
        connectionType: 'unconnected',
        screenFrame: null,
        cpuPercent: 0,
        ramPercent: 0,
      }));
      return parsed;
    } catch {
      // fall through to fresh init
    }
  }

  const initial: PersistedState = {
    classroomName: 'BT Laboratuvarı - 1',
    teacherName: 'Bilişim Öğretmeni',
    computers: createInitialComputers(24, detectedPrefix, 101),
    internetPolicy: {
      mode: 'blacklist',
      blacklist: ['youtube.com', 'instagram.com', 'tiktok.com', 'poki.com', 'roblox.com', 'discord.com'],
      whitelist: ['eba.gov.tr', 'scratch.mit.edu', 'code.org', 'docs.python.org', 'w3schools.com'],
      updatedAt: new Date().toISOString(),
    },
    assignments: [seedStarterAssignment()],
    discoveryConfig: {
      subnetPrefix: detectedPrefix,
      startOctet: 101,
      endOctet: 125,
      autoAcceptNewClients: true,
      udpDiscoveryPort: 41234,
      serverPort: PORT,
    },
  };
  saveState(initial);
  return initial;
}

function saveState(nextState: PersistedState): void {
  const serializable: PersistedState = {
    ...nextState,
    // Strip heavy ephemeral screen frames before writing disk JSON
    computers: nextState.computers.map((pc) => ({
      ...pc,
      screenFrame: null,
    })),
  };
  fs.writeFileSync(STORE_PATH, JSON.stringify(serializable, null, 2), 'utf8');
}

const state = loadOrInitState();
const broadcastState: BroadcastState = {
  active: false,
  title: 'Öğretmen Ekranı Paylaşımı',
  message: '',
  imageData: null,
  urlToShow: null,
  targetComputerIds: [],
  startedAt: null,
};

const virtualLab = new VirtualLabManager(PORT);

const teacherSockets = new Set<WebSocket>();
const studentSockets = new Map<WebSocket, string>(); // ws -> computerId

function getSnapshot(): LabSnapshot {
  return {
    classroomName: state.classroomName,
    teacherName: state.teacherName,
    computers: state.computers,
    internetPolicy: state.internetPolicy,
    assignments: state.assignments,
    broadcast: broadcastState,
    discoveryConfig: state.discoveryConfig,
    networkInterfaces: getNetworkInterfaces(),
    virtualLabActive: virtualLab.isActive(),
  };
}

function sendJson(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastToTeachers(type: string, payload: unknown): void {
  const raw = JSON.stringify({ type, payload });
  for (const ws of teacherSockets) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(raw);
    }
  }
}

function sendToStudents(targetIds: string[], type: string, payload: unknown): void {
  const raw = JSON.stringify({ type, payload });
  const allTargets = targetIds.length === 0;
  for (const [ws, pcId] of studentSockets.entries()) {
    if (ws.readyState === WebSocket.OPEN && (allTargets || targetIds.includes(pcId))) {
      ws.send(raw);
    }
  }
}

function getEffectiveInternetMode(pc: ComputerNode): InternetMode {
  return pc.internetOverride ?? state.internetPolicy.mode;
}

function syncPolicyToStudents(targetIds: string[] = []): void {
  for (const [ws, pcId] of studentSockets.entries()) {
    if (targetIds.length > 0 && !targetIds.includes(pcId)) continue;
    const pc = state.computers.find((c) => c.id === pcId);
    if (!pc) continue;
    sendJson(ws, {
      type: 'policy:updated',
      payload: {
        ...state.internetPolicy,
        mode: getEffectiveInternetMode(pc),
      },
    });
  }
}

function sanitizeFilename(name: string): string {
  const base = path.basename(name || 'dosya.txt').replace(/[^\w.\-çğıöşüÇĞİÖŞÜ ]+/g, '_');
  return base.slice(0, 120) || 'dosya.txt';
}

function normalizeClientIp(rawIp: string | undefined): string {
  if (!rawIp) return '127.0.0.1';
  if (rawIp.startsWith('::ffff:')) return rawIp.slice(7);
  if (rawIp === '::1') return '127.0.0.1';
  return rawIp;
}

function findOrAllocateComputer(reg: {
  requestedId?: string;
  ip: string;
  hostname?: string;
  connectionType?: 'real-browser' | 'real-agent' | 'virtual-lab';
}): ComputerNode | null {
  // 1. Exact requested ID (e.g., ?pc=PC-05 or virtual client)
  if (reg.requestedId) {
    const byId = state.computers.find((c) => c.id === reg.requestedId);
    if (byId) {
      if (reg.connectionType !== 'virtual-lab' && byId.connectionType === 'virtual-lab') {
        virtualLab.disconnectOne(byId.id);
      }
      return byId;
    }
  }

  // 2. Match existing desk by IP address (unless loopback where multiple browser tabs share 127.0.0.1)
  if (reg.ip && reg.ip !== '127.0.0.1') {
    const byIp = state.computers.find((c) => c.ip === reg.ip);
    if (byIp) {
      if (reg.connectionType !== 'virtual-lab' && byIp.connectionType === 'virtual-lab') {
        virtualLab.disconnectOne(byIp.id);
      }
      return byIp;
    }
  }

  // 3. First offline or virtual slot
  const available = state.computers.find(
    (c) => c.status === 'offline' || (reg.connectionType !== 'virtual-lab' && c.connectionType === 'virtual-lab')
  );
  if (available) {
    if (reg.connectionType !== 'virtual-lab' && available.connectionType === 'virtual-lab') {
      virtualLab.disconnectOne(available.id);
    }
    return available;
  }

  // 4. Auto-accept new client beyond initial 24
  if (state.discoveryConfig.autoAcceptNewClients && state.computers.length < 40) {
    const nextNum = state.computers.length + 1;
    const padded = String(nextNum).padStart(2, '0');
    const created: ComputerNode = {
      id: `PC-${padded}`,
      deskNumber: nextNum,
      name: `Masa ${padded}`,
      ip: reg.ip || `${state.discoveryConfig.subnetPrefix}${100 + nextNum}`,
      mac: `00:1B:44:11:3B:${nextNum.toString(16).padStart(2, '0').toUpperCase()}`,
      hostname: reg.hostname || `LAB-PC${padded}`,
      studentName: '',
      studentNo: '',
      os: 'Web / LAN İstemcisi',
      activeApp: 'Bağlandı',
      activeUrl: '',
      cpuPercent: 8,
      ramPercent: 30,
      status: 'online',
      connectionType: reg.connectionType || 'real-browser',
      muted: false,
      internetOverride: null,
      lockMessage: 'Ekran öğretmen tarafından kilitlendi. Lütfen dinleyiniz.',
      lastMessage: null,
      lastSeen: new Date().toISOString(),
      screenFrame: null,
      remoteCursor: null,
    };
    state.computers.push(created);
    return created;
  }

  return null;
}

async function probeTcpPort(ip: string, port: number, timeoutMs = 150): Promise<{ ok: boolean; latencyMs: number }> {
  const started = Date.now();
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let done = false;
    const finish = (ok: boolean) => {
      if (done) return;
      done = true;
      socket.destroy();
      resolve({ ok, latencyMs: Date.now() - started });
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
    socket.connect(port, ip);
  });
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  // UDP Auto-Discovery responder for LAN agents
  try {
    const udpSocket = dgram.createSocket('udp4');
    udpSocket.on('message', (msg, rinfo) => {
      const text = msg.toString('utf8').trim();
      if (text === 'BT_LAB_DISCOVER') {
        const nets = getNetworkInterfaces();
        const primaryHost = nets[0]?.address || '127.0.0.1';
        const reply = Buffer.from(
          `BT_LAB_OFFER:${JSON.stringify({
            host: primaryHost,
            port: PORT,
            classroomName: state.classroomName,
          })}`
        );
        udpSocket.send(reply, 0, reply.length, rinfo.port, rinfo.address);
      }
    });
    udpSocket.on('error', () => {
      // Non-fatal in restricted sandbox environments
    });
    udpSocket.bind(state.discoveryConfig.udpDiscoveryPort, () => {
      try {
        udpSocket.setBroadcast(true);
      } catch {
        // ignore
      }
    });
  } catch {
    // UDP discovery optional in container
  }

  wss.on('connection', (ws, req) => {
    const reqUrl = new URL(req.url || '/ws', `http://${req.headers.host || 'localhost'}`);
    const role = reqUrl.searchParams.get('role');
    const socketIp = normalizeClientIp(
      (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.socket.remoteAddress
    );

    if (role === 'teacher') {
      teacherSockets.add(ws);
      sendJson(ws, { type: 'lab:snapshot', payload: getSnapshot() });
    }

    ws.on('message', (rawData) => {
      try {
        const msg = JSON.parse(rawData.toString('utf8'));
        const { type, payload } = msg;

        if (type === 'teacher:subscribe') {
          teacherSockets.add(ws);
          sendJson(ws, { type: 'lab:snapshot', payload: getSnapshot() });
          return;
        }

        if (type === 'student:register') {
          const requestedId = payload?.requestedId ? String(payload.requestedId) : undefined;
          const connType =
            payload?.connectionType === 'real-agent' || payload?.connectionType === 'virtual-lab'
              ? payload.connectionType
              : 'real-browser';
          const clientIp = payload?.ip && payload.ip !== '127.0.0.1' ? String(payload.ip) : socketIp;
          const targetPc = findOrAllocateComputer({
            requestedId,
            ip: clientIp,
            hostname: payload?.hostname,
            connectionType: connType,
          });
          if (!targetPc) {
            sendJson(ws, { type: 'error', payload: { message: 'Tüm masa yuvaları dolu.' } });
            return;
          }

          // Detach any old socket bound to the same computer ID if replaced by a real client
          for (const [oldWs, oldId] of studentSockets.entries()) {
            if (oldId === targetPc.id && oldWs !== ws) {
              studentSockets.delete(oldWs);
              try {
                oldWs.close();
              } catch {
                // ignore
              }
            }
          }

          studentSockets.set(ws, targetPc.id);
          if (clientIp && clientIp !== '127.0.0.1') {
            targetPc.ip = clientIp;
          }
          targetPc.hostname = payload?.hostname || targetPc.hostname;
          targetPc.os = payload?.os || targetPc.os;
          targetPc.studentName = payload?.studentName ?? targetPc.studentName;
          targetPc.studentNo = payload?.studentNo ?? targetPc.studentNo;
          targetPc.connectionType = connType;
          targetPc.activeApp = payload?.activeApp || 'Ders Alanı';
          targetPc.activeUrl = payload?.activeUrl || '';
          targetPc.cpuPercent = Number(payload?.cpuPercent ?? 12);
          targetPc.ramPercent = Number(payload?.ramPercent ?? 32);
          targetPc.status = broadcastState.active && (broadcastState.targetComputerIds.length === 0 || broadcastState.targetComputerIds.includes(targetPc.id))
            ? 'broadcast'
            : 'online';
          targetPc.lastSeen = new Date().toISOString();
          if (payload?.screenFrame) {
            targetPc.screenFrame = String(payload.screenFrame);
          }

          sendJson(ws, {
            type: 'student:welcome',
            payload: {
              computer: targetPc,
              internetPolicy: {
                ...state.internetPolicy,
                mode: getEffectiveInternetMode(targetPc),
              },
              assignments: state.assignments.filter(
                (a) => a.targetComputerIds.length === 0 || a.targetComputerIds.includes(targetPc.id)
              ),
              broadcast: broadcastState,
            },
          });

          broadcastToTeachers('lab:pc-updated', targetPc);
          return;
        }

        if (type === 'student:heartbeat' || type === 'student:frame') {
          const pcId = studentSockets.get(ws);
          if (!pcId) return;
          const pc = state.computers.find((c) => c.id === pcId);
          if (!pc) return;

          if (payload?.studentName !== undefined) pc.studentName = String(payload.studentName);
          if (payload?.studentNo !== undefined) pc.studentNo = String(payload.studentNo);
          if (payload?.activeApp !== undefined) pc.activeApp = String(payload.activeApp);
          if (payload?.activeUrl !== undefined) pc.activeUrl = String(payload.activeUrl);
          if (payload?.cpuPercent !== undefined) pc.cpuPercent = Number(payload.cpuPercent);
          if (payload?.ramPercent !== undefined) pc.ramPercent = Number(payload.ramPercent);
          if (payload?.screenFrame !== undefined) pc.screenFrame = String(payload.screenFrame);
          pc.lastSeen = new Date().toISOString();

          broadcastToTeachers('lab:pc-updated', pc);
          return;
        }

        if (type === 'teacher:command') {
          const targetIds: string[] = Array.isArray(payload?.targetIds) ? payload.targetIds : [];
          const command: string = String(payload?.command || '');
          const targets =
            targetIds.length === 0
              ? state.computers
              : state.computers.filter((c) => targetIds.includes(c.id));

          for (const pc of targets) {
            if (command === 'lock') {
              if (pc.status !== 'offline') pc.status = 'locked';
              pc.lockMessage = String(payload?.message || 'Ekran öğretmen tarafından kilitlendi.');
            } else if (command === 'unlock') {
              if (pc.status !== 'offline') pc.status = 'online';
            } else if (command === 'mute') {
              pc.muted = true;
            } else if (command === 'unmute') {
              pc.muted = false;
            } else if (command === 'message') {
              pc.lastMessage = String(payload?.message || '');
            } else if (command === 'open-url') {
              pc.activeUrl = String(payload?.url || '');
            } else if (command === 'restart' || command === 'shutdown') {
              if (pc.connectionType === 'virtual-lab') {
                virtualLab.disconnectOne(pc.id);
              }
              pc.status = 'offline';
              pc.screenFrame = null;
              pc.activeApp = command === 'restart' ? 'Yeniden başlatılıyor...' : 'Kapatıldı';
            }
          }

          if (command === 'lock') {
            sendToStudents(targetIds, 'command:lock', { message: payload?.message || 'Ekran öğretmen tarafından kilitlendi.' });
          } else if (command === 'unlock') {
            sendToStudents(targetIds, 'command:unlock', {});
          } else if (command === 'mute' || command === 'unmute') {
            sendToStudents(targetIds, 'command:mute', { muted: command === 'mute' });
          } else if (command === 'message') {
            sendToStudents(targetIds, 'command:message', { message: payload?.message || '' });
          } else if (command === 'open-url') {
            sendToStudents(targetIds, 'command:open-url', { url: payload?.url || '' });
          } else if (command === 'restart' || command === 'shutdown') {
            sendToStudents(targetIds, 'command:power', { action: command });
          }

          saveState(state);
          broadcastToTeachers('lab:snapshot', getSnapshot());
          return;
        }

        if (type === 'teacher:remote-input') {
          const pcId = String(payload?.pcId || '');
          const pc = state.computers.find((c) => c.id === pcId);
          if (pc) {
            pc.remoteCursor = payload?.cursor || null;
            sendToStudents([pcId], 'command:remote-input', payload);
            broadcastToTeachers('lab:pc-updated', pc);
          }
          return;
        }

        if (type === 'teacher:broadcast') {
          broadcastState.active = Boolean(payload?.active);
          broadcastState.title = String(payload?.title || 'Öğretmen Ekranı Paylaşımı');
          broadcastState.message = String(payload?.message || '');
          broadcastState.imageData = payload?.imageData ? String(payload.imageData) : null;
          broadcastState.urlToShow = payload?.urlToShow ? String(payload.urlToShow) : null;
          broadcastState.targetComputerIds = Array.isArray(payload?.targetComputerIds) ? payload.targetComputerIds : [];
          broadcastState.startedAt = broadcastState.active ? new Date().toISOString() : null;

          for (const pc of state.computers) {
            if (pc.status === 'offline') continue;
            const targeted =
              broadcastState.targetComputerIds.length === 0 ||
              broadcastState.targetComputerIds.includes(pc.id);
            if (broadcastState.active && targeted) {
              pc.status = 'broadcast';
            } else if (!broadcastState.active && pc.status === 'broadcast') {
              pc.status = 'online';
            }
          }

          sendToStudents(broadcastState.targetComputerIds, 'broadcast:updated', broadcastState);
          broadcastToTeachers('lab:snapshot', getSnapshot());
          return;
        }

        if (type === 'teacher:policy') {
          state.internetPolicy = {
            mode: payload?.mode || state.internetPolicy.mode,
            blacklist: Array.isArray(payload?.blacklist) ? payload.blacklist : state.internetPolicy.blacklist,
            whitelist: Array.isArray(payload?.whitelist) ? payload.whitelist : state.internetPolicy.whitelist,
            updatedAt: new Date().toISOString(),
          };
          saveState(state);
          syncPolicyToStudents();
          broadcastToTeachers('lab:policy-updated', state.internetPolicy);
          return;
        }

        if (type === 'teacher:pc-policy') {
          const targetIds: string[] = Array.isArray(payload?.targetIds) ? payload.targetIds : [];
          const overrideMode: InternetMode | null = payload?.mode ?? null;
          for (const pc of state.computers) {
            if (targetIds.length === 0 || targetIds.includes(pc.id)) {
              pc.internetOverride = overrideMode;
            }
          }
          saveState(state);
          syncPolicyToStudents(targetIds);
          broadcastToTeachers('lab:snapshot', getSnapshot());
          return;
        }
      } catch {
        // ignore malformed WS frames
      }
    });

    ws.on('close', () => {
      teacherSockets.delete(ws);
      const pcId = studentSockets.get(ws);
      if (pcId) {
        studentSockets.delete(ws);
        const pc = state.computers.find((c) => c.id === pcId);
        if (pc) {
          pc.status = 'offline';
          pc.connectionType = 'unconnected';
          pc.screenFrame = null;
          pc.cpuPercent = 0;
          pc.ramPercent = 0;
          pc.activeApp = 'Bağlantı kesildi';
          broadcastToTeachers('lab:pc-updated', pc);
        }
      }
    });
  });

  // --- REST API ---
  app.get('/api/lab/snapshot', (_req, res) => {
    res.json(getSnapshot());
  });

  app.post('/api/lab/settings', (req, res) => {
    if (req.body?.classroomName) state.classroomName = String(req.body.classroomName).slice(0, 60);
    if (req.body?.teacherName) state.teacherName = String(req.body.teacherName).slice(0, 60);
    if (req.body?.discoveryConfig) {
      state.discoveryConfig = {
        ...state.discoveryConfig,
        ...req.body.discoveryConfig,
        serverPort: PORT,
      };
    }
    saveState(state);
    broadcastToTeachers('lab:snapshot', getSnapshot());
    res.json(getSnapshot());
  });

  app.post('/api/lab/computers/add', (req, res) => {
    const nextNum = state.computers.length + 1;
    const padded = String(nextNum).padStart(2, '0');
    const customIp = req.body?.ip ? String(req.body.ip).trim() : `${state.discoveryConfig.subnetPrefix}${100 + nextNum}`;
    const pc: ComputerNode = {
      id: `PC-${padded}`,
      deskNumber: nextNum,
      name: req.body?.name ? String(req.body.name).trim() : `Masa ${padded}`,
      ip: customIp,
      mac: `00:1B:44:11:3A:${nextNum.toString(16).padStart(2, '0').toUpperCase()}`,
      hostname: `LAB-PC${padded}`,
      studentName: '',
      studentNo: '',
      os: 'Windows 11 Edu',
      activeApp: 'Bağlantı bekleniyor',
      activeUrl: '',
      cpuPercent: 0,
      ramPercent: 0,
      status: 'offline',
      connectionType: 'unconnected',
      muted: false,
      internetOverride: null,
      lockMessage: 'Ekran öğretmen tarafından kilitlendi.',
      lastMessage: null,
      lastSeen: '',
      screenFrame: null,
      remoteCursor: null,
    };
    state.computers.push(pc);
    saveState(state);
    broadcastToTeachers('lab:snapshot', getSnapshot());
    res.json(pc);
  });

  app.patch('/api/lab/computers/:id', (req, res) => {
    const pc = state.computers.find((c) => c.id === req.params.id);
    if (!pc) {
      res.status(404).json({ error: 'Bilgisayar bulunamadı' });
      return;
    }
    if (req.body?.name) pc.name = String(req.body.name).slice(0, 40);
    if (req.body?.ip) pc.ip = String(req.body.ip).slice(0, 45);
    if (req.body?.studentName !== undefined) pc.studentName = String(req.body.studentName).slice(0, 60);
    if (req.body?.studentNo !== undefined) pc.studentNo = String(req.body.studentNo).slice(0, 20);
    saveState(state);
    broadcastToTeachers('lab:pc-updated', pc);
    res.json(pc);
  });

  app.delete('/api/lab/computers/:id', (req, res) => {
    const idx = state.computers.findIndex((c) => c.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Bilgisayar bulunamadı' });
      return;
    }
    virtualLab.disconnectOne(req.params.id);
    state.computers.splice(idx, 1);
    saveState(state);
    broadcastToTeachers('lab:snapshot', getSnapshot());
    res.json({ ok: true });
  });

  app.post('/api/lab/virtual-clients', (req, res) => {
    const action = req.body?.action;
    if (action === 'start') {
      const realConnected = new Set(
        state.computers
          .filter((c) => c.connectionType === 'real-browser' || c.connectionType === 'real-agent')
          .map((c) => c.id)
      );
      const targetIds = state.computers.map((c) => c.id);
      virtualLab.start(targetIds, realConnected);
      res.json({ active: true });
    } else {
      virtualLab.stop();
      for (const pc of state.computers) {
        if (pc.connectionType === 'virtual-lab') {
          pc.status = 'offline';
          pc.connectionType = 'unconnected';
          pc.screenFrame = null;
          pc.cpuPercent = 0;
          pc.ramPercent = 0;
          pc.activeApp = 'Bağlantı bekleniyor';
        }
      }
      broadcastToTeachers('lab:snapshot', getSnapshot());
      res.json({ active: false });
    }
  });

  app.post('/api/network/scan', async (req, res) => {
    const prefix = String(req.body?.subnetPrefix || state.discoveryConfig.subnetPrefix);
    const startOctet = Math.max(1, Math.min(254, Number(req.body?.startOctet ?? state.discoveryConfig.startOctet)));
    const endOctet = Math.max(startOctet, Math.min(254, Number(req.body?.endOctet ?? state.discoveryConfig.endOctet)));

    state.discoveryConfig.subnetPrefix = prefix;
    state.discoveryConfig.startOctet = startOctet;
    state.discoveryConfig.endOctet = endOctet;
    saveState(state);

    const ips: string[] = [];
    for (let oct = startOctet; oct <= endOctet && ips.length < 32; oct++) {
      ips.push(`${prefix}${oct}`);
    }

    const activeByIp = new Map<string, ComputerNode>();
    for (const pc of state.computers) {
      if (pc.status !== 'offline') activeByIp.set(pc.ip, pc);
    }

    const results: DiscoveredHost[] = await Promise.all(
      ips.map(async (ip) => {
        const connectedPc = activeByIp.get(ip);
        if (connectedPc) {
          return {
            ip,
            status: 'agent-ready' as const,
            latencyMs: 2,
            assignedComputerId: connectedPc.id,
          };
        }
        const probe = await probeTcpPort(ip, PORT, 120);
        const assigned = state.computers.find((c) => c.ip === ip)?.id || null;
        return {
          ip,
          status: probe.ok ? ('reachable' as const) : ('timeout' as const),
          latencyMs: probe.latencyMs,
          assignedComputerId: assigned,
        };
      })
    );

    res.json({
      scannedCount: results.length,
      hosts: results,
      networkInterfaces: getNetworkInterfaces(),
    });
  });

  // --- File Upload / Download ---
  app.post('/api/files', (req, res) => {
    const { name, mimeType, base64Data } = req.body || {};
    if (!name || !base64Data) {
      res.status(400).json({ error: 'Dosya adı ve içeriği zorunludur.' });
      return;
    }
    const cleanB64 = String(base64Data).includes(',') ? String(base64Data).split(',')[1] : String(base64Data);
    const buffer = Buffer.from(cleanB64, 'base64');
    if (buffer.byteLength > 8 * 1024 * 1024) {
      res.status(413).json({ error: 'Dosya boyutu 8 MB sınırını aşıyor.' });
      return;
    }

    const id = `file-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const safeName = sanitizeFilename(String(name));
    const meta: StoredFileMeta = {
      id,
      name: safeName,
      mimeType: String(mimeType || 'application/octet-stream'),
      size: buffer.byteLength,
    };

    fs.writeFileSync(path.join(FILES_DIR, `${id}.bin`), buffer);
    fs.writeFileSync(path.join(FILES_DIR, `${id}.meta.json`), JSON.stringify(meta), 'utf8');
    res.json(meta);
  });

  app.get('/api/files/:id', (req, res) => {
    const safeId = req.params.id.replace(/[^a-zA-Z0-9\-_]/g, '');
    const metaPath = path.join(FILES_DIR, `${safeId}.meta.json`);
    const binPath = path.join(FILES_DIR, `${safeId}.bin`);
    if (!fs.existsSync(metaPath) || !fs.existsSync(binPath)) {
      res.status(404).json({ error: 'Dosya bulunamadı' });
      return;
    }
    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as StoredFileMeta;
    res.setHeader('Content-Type', meta.mimeType || 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(meta.name)}`);
    res.sendFile(binPath);
  });

  app.get('/api/files/:id/preview', (req, res) => {
    const safeId = req.params.id.replace(/[^a-zA-Z0-9\-_]/g, '');
    const metaPath = path.join(FILES_DIR, `${safeId}.meta.json`);
    const binPath = path.join(FILES_DIR, `${safeId}.bin`);
    if (!fs.existsSync(metaPath) || !fs.existsSync(binPath)) {
      res.status(404).json({ error: 'Dosya bulunamadı' });
      return;
    }
    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as StoredFileMeta;
    const text = fs.readFileSync(binPath, 'utf8').slice(0, 60000);
    res.json({ meta, text });
  });

  // --- Assignments & Submissions ---
  app.post('/api/assignments', (req, res) => {
    const { title, description, dueTime, targetComputerIds, attachment } = req.body || {};
    if (!title) {
      res.status(400).json({ error: 'Ödev başlığı zorunludur.' });
      return;
    }
    const assignment: Assignment = {
      id: `asg-${Date.now()}`,
      title: String(title).slice(0, 120),
      description: String(description || ''),
      dueTime: String(dueTime || 'Ders Sonu'),
      targetComputerIds: Array.isArray(targetComputerIds) ? targetComputerIds : [],
      attachment: attachment || null,
      createdAt: new Date().toISOString(),
      submissions: [],
    };
    state.assignments.unshift(assignment);
    saveState(state);

    sendToStudents(assignment.targetComputerIds, 'assignment:new', assignment);
    broadcastToTeachers('lab:assignments-updated', state.assignments);
    res.json(assignment);
  });

  app.delete('/api/assignments/:id', (req, res) => {
    state.assignments = state.assignments.filter((a) => a.id !== req.params.id);
    saveState(state);
    broadcastToTeachers('lab:assignments-updated', state.assignments);
    res.json({ ok: true });
  });

  app.post('/api/assignments/:id/submit', (req, res) => {
    const assignment = state.assignments.find((a) => a.id === req.params.id);
    if (!assignment) {
      res.status(404).json({ error: 'Ödev bulunamadı.' });
      return;
    }
    const { computerId, studentName, studentNo, note, file } = req.body || {};
    if (!computerId || !file) {
      res.status(400).json({ error: 'Bilgisayar kimliği ve dosya zorunludur.' });
      return;
    }

    const existingIdx = assignment.submissions.findIndex((s) => s.computerId === computerId);
    const submission: AssignmentSubmission = {
      id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      assignmentId: assignment.id,
      computerId: String(computerId),
      studentName: String(studentName || computerId),
      studentNo: String(studentNo || ''),
      note: String(note || ''),
      file,
      submittedAt: new Date().toISOString(),
      grade: null,
      teacherFeedback: null,
    };

    if (existingIdx >= 0) {
      assignment.submissions[existingIdx] = submission;
    } else {
      assignment.submissions.push(submission);
    }

    saveState(state);
    broadcastToTeachers('lab:assignments-updated', state.assignments);
    res.json(submission);
  });

  app.post('/api/assignments/:id/grade', (req, res) => {
    const assignment = state.assignments.find((a) => a.id === req.params.id);
    if (!assignment) {
      res.status(404).json({ error: 'Ödev bulunamadı.' });
      return;
    }
    const sub = assignment.submissions.find((s) => s.id === req.body?.submissionId);
    if (!sub) {
      res.status(404).json({ error: 'Teslim bulunamadı.' });
      return;
    }
    sub.grade = req.body?.grade !== undefined ? String(req.body.grade) : sub.grade;
    sub.teacherFeedback = req.body?.teacherFeedback !== undefined ? String(req.body.teacherFeedback) : sub.teacherFeedback;
    saveState(state);
    broadcastToTeachers('lab:assignments-updated', state.assignments);
    res.json(sub);
  });

  // --- Downloadable Student LAN Agent ---
  app.get('/api/agent/download/:type', (req, res) => {
    const nets = getNetworkInterfaces();
    const defaultHost = nets[0]?.address || '192.168.1.10';
    const type = req.params.type;
    if (type === 'agent') {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="bt-ogrenci-ajan.mjs"');
      res.send(buildStudentAgentScript(defaultHost, PORT, state.discoveryConfig.udpDiscoveryPort));
    } else if (type === 'windows') {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="baslat-windows.bat"');
      res.send(buildWindowsLauncherBat());
    } else if (type === 'pardus') {
      res.setHeader('Content-Type', 'text/x-shellscript; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="baslat-pardus.sh"');
      res.send(buildPardusLauncherSh());
    } else {
      res.status(404).json({ error: 'Geçersiz ajan dosyası' });
    }
  });

  // --- Single-File HTML Export for GitHub Pages ---
  app.get('/api/export/html', async (_req, res) => {
    const docsHtmlPath = path.join(__dirname, 'docs', 'index.html');
    const rootHtmlPath = path.join(__dirname, 'index.html');
    const targetPath = fs.existsSync(docsHtmlPath) ? docsHtmlPath : rootHtmlPath;
    if (fs.existsSync(targetPath)) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="index.html"');
      res.sendFile(targetPath);
      return;
    }
    res.status(404).json({ error: 'Tek dosya HTML henüz derlenmedi. Lütfen npm run build çalıştırın.' });
  });

  // --- Vite / Static SPA ---
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);
    app.use('*', async (req, res, next) => {
      try {
        const rawHtml = fs.readFileSync(path.join(__dirname, 'app.html'), 'utf8');
        const html = await vite.transformIndexHtml(req.originalUrl, rawHtml);
        res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(html);
      } catch (err) {
        next(err);
      }
    });
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    const nets = getNetworkInterfaces();
    console.log(`[BT Sınıfı Kontrol] Sunucu port ${PORT} üzerinde çalışıyor.`);
    console.log(`[BT Sınıfı Kontrol] Yerel Ağ IP: ${nets.map((n) => n.address).join(', ')}`);
  });
}

startServer().catch((err) => {
  console.error('Sunucu başlatma hatası:', err);
  process.exit(1);
});
