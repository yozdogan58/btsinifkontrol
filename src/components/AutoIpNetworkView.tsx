import React, { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  Network,
  Radar,
  Server,
  Terminal,
} from 'lucide-react';
import {
  getCustomServerOrigin,
  setCustomServerOrigin,
  type BackendMode,
} from '../hooks/useTeacherSocket';
import {
  buildPardusLauncherSh,
  buildStudentAgentScript,
  buildWindowsLauncherBat,
} from '../lib/agentTemplates';
import type {
  AutoDiscoveryConfig,
  ComputerNode,
  DiscoveredHost,
  NetworkInterfaceInfo,
} from '../types';

interface AutoIpNetworkViewProps {
  networkInterfaces: NetworkInterfaceInfo[];
  discoveryConfig: AutoDiscoveryConfig;
  computers: ComputerNode[];
  virtualLabActive: boolean;
  backendMode: BackendMode;
  onSaveSettings: (payload: Record<string, unknown>) => Promise<void>;
  onScanNetwork: (subnetPrefix: string, startOctet: number, endOctet: number) => Promise<DiscoveredHost[]>;
  onToggleVirtualLab: (action: 'start' | 'stop') => Promise<void>;
  onOpenStudentWindow: () => void;
}

function triggerTextDownload(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const AutoIpNetworkView: React.FC<AutoIpNetworkViewProps> = ({
  networkInterfaces,
  discoveryConfig,
  computers,
  virtualLabActive,
  backendMode,
  onSaveSettings,
  onScanNetwork,
  onToggleVirtualLab,
  onOpenStudentWindow,
}) => {
  const [subnetPrefix, setSubnetPrefix] = useState(discoveryConfig.subnetPrefix);
  const [startOctet, setStartOctet] = useState(discoveryConfig.startOctet);
  const [endOctet, setEndOctet] = useState(discoveryConfig.endOctet);
  const [autoAccept, setAutoAccept] = useState(discoveryConfig.autoAcceptNewClients);

  const [scanning, setScanning] = useState(false);
  const [scanResults, setScanResults] = useState<DiscoveredHost[] | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [saving, setSaving] = useState(false);
  const [customServerUrl, setCustomServerUrl] = useState(getCustomServerOrigin());

  const primaryIp = networkInterfaces.find((n) => n.address !== '127.0.0.1')?.address || window.location.hostname || '192.168.1.10';
  const baseHref = `${window.location.origin}${window.location.pathname}`;
  const studentBrowserUrl = `${baseHref}?rol=ogrenci`;
  const lanStudentUrl = `http://${primaryIp}:${discoveryConfig.serverPort}/?rol=ogrenci`;

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveSettings({
        discoveryConfig: {
          subnetPrefix,
          startOctet: Number(startOctet),
          endOctet: Number(endOctet),
          autoAcceptNewClients: autoAccept,
          udpDiscoveryPort: discoveryConfig.udpDiscoveryPort,
          serverPort: discoveryConfig.serverPort,
        },
      });
    } finally {
      setSaving(false);
    }
  };

  const handleScan = async () => {
    setScanning(true);
    try {
      const hosts = await onScanNetwork(subnetPrefix, Number(startOctet), Number(endOctet));
      setScanResults(hosts);
    } finally {
      setScanning(false);
    }
  };

  const handleDownloadAgent = (kind: 'agent' | 'windows' | 'pardus') => {
    if (backendMode === 'server') {
      const link = document.createElement('a');
      link.href = `/api/agent/download/${kind}`;
      link.download =
        kind === 'agent'
          ? 'bt-ogrenci-ajan.mjs'
          : kind === 'windows'
            ? 'baslat-windows.bat'
            : 'baslat-pardus.sh';
      link.click();
      return;
    }

    if (kind === 'agent') {
      triggerTextDownload(
        'bt-ogrenci-ajan.mjs',
        buildStudentAgentScript(primaryIp, discoveryConfig.serverPort, discoveryConfig.udpDiscoveryPort),
        'application/javascript;charset=utf-8'
      );
    } else if (kind === 'windows') {
      triggerTextDownload('baslat-windows.bat', buildWindowsLauncherBat());
    } else {
      triggerTextDownload('baslat-pardus.sh', buildPardusLauncherSh());
    }
  };

  const handleDownloadStandaloneHtml = async () => {
    if (backendMode === 'server') {
      const link = document.createElement('a');
      link.href = '/api/export/html';
      link.download = 'index.html';
      link.click();
      return;
    }
    const html = `<!doctype html>\n${document.documentElement.outerHTML}`;
    triggerTextDownload('index.html', html, 'text/html;charset=utf-8');
  };

  const handleApplyCustomServer = (e: React.FormEvent) => {
    e.preventDefault();
    setCustomServerOrigin(customServerUrl);
    window.location.reload();
  };

  return (
    <div className="space-y-6">
      {/* Top Row: Server Network Status + Student Browser Join */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Server className="h-4 w-4 text-blue-600" />
              <h2 className="text-sm font-semibold text-slate-900">Öğretmen Sunucusu ve Otomatik IP Bilgileri</h2>
            </div>
            <span className="font-mono text-[11px] text-slate-500">
              {backendMode === 'static' ? 'Statik HTML Modu' : 'Canlı WebSocket Sunucusu'}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            BT sınıfı öğrenci bilgisayarları yerel ağda UDP yayın portu ({discoveryConfig.udpDiscoveryPort}) ile öğretmen sunucusunu otomatik bulur veya tarayıcı bağlantısı üzerinden eşleşir.
          </p>

          <div className="mt-4 divide-y divide-slate-100 rounded-lg border border-slate-200">
            {networkInterfaces.map((ni) => (
              <div key={`${ni.name}-${ni.address}`} className="flex items-center justify-between px-4 py-2.5 text-xs">
                <div>
                  <span className="font-medium text-slate-800">{ni.name}</span>
                  <span className="ml-2 font-mono text-slate-400">{ni.cidr}</span>
                </div>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {ni.address}:{discoveryConfig.serverPort}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="text-slate-500">WebSocket Hub Adresi</p>
              <p className="mt-1 font-mono font-medium text-slate-900 truncate">
                ws://{primaryIp}:{discoveryConfig.serverPort}/ws
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="text-slate-500">Oto-Keşif UDP Portu</p>
              <p className="mt-1 font-mono font-medium text-slate-900 tabular-nums">
                UDP {discoveryConfig.udpDiscoveryPort}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Network className="h-4 w-4 text-blue-600" />
              <h2 className="text-sm font-semibold text-slate-900">Tarayıcı Üzerinden Hızlı Öğrenci Bağlantısı</h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Öğrenci bilgisayarlarında tarayıcıyı açıp aşağıdaki adrese girdiğinizde masa otomatik IP ile eşleşir; GitHub Pages üzerinde aynı tarayıcı sekmeleri de anlık haberleşir.
            </p>

            <div className="mt-4 space-y-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-500">Yerel Ağ (LAN) Öğrenci Bağlantı Adresi</label>
                <div className="mt-1 flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={lanStudentUrl}
                    className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-800"
                  />
                  <button
                    type="button"
                    onClick={() => handleCopy(lanStudentUrl)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    {copiedUrl ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedUrl ? 'Kopyalandı' : 'Kopyala'}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500">Bu Adresteki Öğrenci Modu</label>
                <div className="mt-1 flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={studentBrowserUrl}
                    className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-800"
                  />
                  <button
                    type="button"
                    onClick={onOpenStudentWindow}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Öğrenci Sekmesi Aç
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <span className="text-xs text-slate-600">
              {virtualLabActive
                ? '24 sanal test bilgisayarı bağlı.'
                : 'Tüm sınıf özelliklerini denemek için 24 sanal masa bağlayabilirsiniz.'}
            </span>
            <button
              type="button"
              onClick={() => onToggleVirtualLab(virtualLabActive ? 'stop' : 'start')}
              className={`rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap ${
                virtualLabActive
                  ? 'border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                  : 'border border-slate-200 bg-slate-900 text-white hover:bg-slate-800'
              }`}
            >
              {virtualLabActive ? 'Sanal Masaları Durdur' : '24 Sanal Masa Bağla (Test)'}
            </button>
          </div>
        </div>
      </div>

      {/* GitHub Pages & Single-File index.html Export */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <FileCode2 className="h-4 w-4 text-blue-600" />
              <h2 className="text-sm font-semibold text-slate-900">
                GitHub Pages ve Tek Dosya HTML (index.html) Yayını
              </h2>
            </div>
            <p className="mt-1 max-w-3xl text-xs text-slate-600">
              Bu uygulama tamamen statik HTML/JS olarak GitHub Pages üzerinde sorunsuz çalışacak şekilde hazırlanmıştır. Tek dosya <span className="font-mono">index.html</span> çıktısını indirip doğrudan GitHub deponuza yükleyebilir veya <span className="font-mono">docs/</span> klasörü / GitHub Actions ile yayınlayabilirsiniz.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadStandaloneHtml}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Tek Dosya index.html İndir
          </button>
        </div>

        <form onSubmit={handleApplyCustomServer} className="flex flex-wrap items-end gap-3 border-t border-slate-100 pt-4">
          <div className="flex-1 min-w-[240px]">
            <label className="block text-[11px] font-medium text-slate-600">
              İsteğe Bağlı: GitHub Pages Üzerinden Yerel BT Sunucusuna Bağlan (Örn: http://192.168.1.10:3000)
            </label>
            <input
              type="text"
              value={customServerUrl}
              onChange={(e) => setCustomServerUrl(e.target.value)}
              placeholder="Boş bırakılırsa tarayıcı içi statik/BroadcastChannel modu kullanılır"
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap"
          >
            Sunucu Adresini Uygula
          </button>
        </form>
      </div>

      {/* Downloadable Zero-Dependency Student LAN Agent */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Terminal className="h-4 w-4 text-blue-600" />
              <h2 className="text-sm font-semibold text-slate-900">
                Gerçek BT Sınıfı Otomatik IP Öğrenci Ajanı (Windows & Pardus)
              </h2>
            </div>
            <p className="mt-1 max-w-3xl text-xs text-slate-600">
              Okuldaki 20–25 öğrenci bilgisayarına aşağıdaki ajanı kopyalayıp çalıştırın. Ek paket kurulumu gerektirmez; UDP yayını ile öğretmen IP adresini otomatik bulur, ödev dosyalarını Masaüstü/BT_Odevler klasörüne indirir.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleDownloadAgent('agent')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              bt-ogrenci-ajan.mjs
            </button>
            <button
              type="button"
              onClick={() => handleDownloadAgent('windows')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Windows (.bat)
            </button>
            <button
              type="button"
              onClick={() => handleDownloadAgent('pardus')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Pardus / Linux (.sh)
            </button>
          </div>
        </div>
      </div>

      {/* Subnet Range Config & Live IP Scanner */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">IP Aralığı Ayarları ve Ağ Taraması</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Sınıftaki bilgisayarların IP aralığını belirleyin ve ağdaki aktif düğümleri tarayın.
            </p>
          </div>
          <button
            type="button"
            disabled={scanning}
            onClick={handleScan}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
          >
            <Radar className="h-4 w-4" />
            {scanning ? 'Ağ Taranıyor...' : 'Ağı Tara ve Eşleştir'}
          </button>
        </div>

        <form onSubmit={handleSaveConfig} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-700">Alt Ağ Öneki (Subnet)</label>
            <input
              type="text"
              value={subnetPrefix}
              onChange={(e) => setSubnetPrefix(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Başlangıç IP Sonu</label>
            <input
              type="number"
              min={1}
              max={254}
              value={startOctet}
              onChange={(e) => setStartOctet(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Bitiş IP Sonu</label>
            <input
              type="number"
              min={1}
              max={254}
              value={endOctet}
              onChange={(e) => setEndOctet(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
            />
          </div>
          <label className="flex items-center gap-2 pb-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={autoAccept}
              onChange={(e) => setAutoAccept(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-600"
            />
            Yeni gelen IP'leri otomatik kabul et
          </label>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100"
          >
            {saving ? 'Kaydediliyor...' : 'Ayarları Kaydet'}
          </button>
        </form>

        {scanResults ? (
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-2.5 font-medium">IP Adresi</th>
                  <th className="px-4 py-2.5 font-medium">Durum</th>
                  <th className="px-4 py-2.5 font-medium">Eşleşen Masa</th>
                  <th className="px-4 py-2.5 text-right font-medium">Gecikme</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {scanResults.map((host) => (
                  <tr key={host.ip} className="hover:bg-slate-50">
                    <td className="px-4 py-2 font-mono text-slate-900 tabular-nums">{host.ip}</td>
                    <td className="px-4 py-2">
                      {host.status === 'agent-ready' ? (
                        <span className="font-medium text-emerald-700">Ajan Bağlı</span>
                      ) : host.status === 'reachable' ? (
                        <span className="font-medium text-blue-700">Ağda Erişilebilir</span>
                      ) : (
                        <span className="text-slate-400">Yanıt Yok</span>
                      )}
                    </td>
                    <td className="px-4 py-2 font-mono text-slate-700">
                      {host.assignedComputerId || '—'}
                    </td>
                    <td className="px-4 py-2 text-right font-mono text-slate-500 tabular-nums">
                      {host.latencyMs} ms
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="rounded-lg border border-slate-100 bg-slate-50 px-4 py-3 text-xs text-slate-500">
            Kayıtlı {computers.length} masa IP aralığı: <span className="font-mono text-slate-700">{subnetPrefix}{startOctet} — {subnetPrefix}{endOctet}</span>. Tarama başlatmak için "Ağı Tara ve Eşleştir" düğmesine tıklayın.
          </div>
        )}
      </div>
    </div>
  );
};
