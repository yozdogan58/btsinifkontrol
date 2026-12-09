export type ComputerStatus = 'online' | 'locked' | 'broadcast' | 'offline';

export type InternetMode = 'unrestricted' | 'blacklist' | 'whitelist' | 'blocked';

export interface InternetPolicy {
  mode: InternetMode;
  blacklist: string[];
  whitelist: string[];
  updatedAt: string;
}

export interface ComputerNode {
  id: string; // e.g., "PC-01"
  deskNumber: number; // 1..25+
  name: string; // e.g., "Masa 01"
  ip: string; // e.g., "192.168.1.101"
  mac: string;
  hostname: string;
  studentName: string;
  studentNo: string;
  os: string;
  activeApp: string;
  activeUrl: string;
  cpuPercent: number;
  ramPercent: number;
  status: ComputerStatus;
  connectionType: 'real-browser' | 'real-agent' | 'virtual-lab' | 'unconnected';
  muted: boolean;
  internetOverride: InternetMode | null; // null = inherit global policy
  lockMessage: string;
  lastMessage: string | null;
  lastSeen: string;
  screenFrame: string | null; // base64 JPEG/WebP or SVG data URL from live client
  remoteCursor?: { x: number; y: number; label: string } | null;
}

export interface StoredFileMeta {
  id: string;
  name: string;
  mimeType: string;
  size: number;
}

export interface AssignmentSubmission {
  id: string;
  assignmentId: string;
  computerId: string;
  studentName: string;
  studentNo: string;
  note: string;
  file: StoredFileMeta;
  submittedAt: string;
  grade: string | null;
  teacherFeedback: string | null;
}

export interface Assignment {
  id: string;
  title: string;
  description: string;
  dueTime: string;
  targetComputerIds: string[]; // empty = all computers
  attachment: StoredFileMeta | null;
  createdAt: string;
  submissions: AssignmentSubmission[];
}

export interface NetworkInterfaceInfo {
  name: string;
  address: string;
  netmask: string;
  cidr: string;
}

export interface AutoDiscoveryConfig {
  subnetPrefix: string; // e.g. "192.168.1."
  startOctet: number; // e.g. 101
  endOctet: number; // e.g. 125
  autoAcceptNewClients: boolean;
  udpDiscoveryPort: number; // 41234
  serverPort: number; // 3000
}

export interface BroadcastState {
  active: boolean;
  title: string;
  message: string;
  imageData: string | null; // teacher shared screen / whiteboard frame
  urlToShow: string | null;
  targetComputerIds: string[]; // empty = all
  startedAt: string | null;
}

export interface LabSnapshot {
  classroomName: string;
  teacherName: string;
  computers: ComputerNode[];
  internetPolicy: InternetPolicy;
  assignments: Assignment[];
  broadcast: BroadcastState;
  discoveryConfig: AutoDiscoveryConfig;
  networkInterfaces: NetworkInterfaceInfo[];
  virtualLabActive: boolean;
}

export interface DiscoveredHost {
  ip: string;
  status: 'reachable' | 'agent-ready' | 'timeout';
  latencyMs: number;
  assignedComputerId: string | null;
}

export type WsClientRole = 'teacher' | 'student';
