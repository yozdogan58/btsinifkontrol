import React, { useState } from 'react';
import { Globe, Plus, Shield, ShieldBan, ShieldCheck, Trash2, WifiOff } from 'lucide-react';
import type { ComputerNode, InternetMode, InternetPolicy } from '../types';

interface InternetRestrictionViewProps {
  policy: InternetPolicy;
  computers: ComputerNode[];
  onUpdatePolicy: (next: Pick<InternetPolicy, 'mode' | 'blacklist' | 'whitelist'>) => void;
  onUpdatePcPolicy: (targetIds: string[], mode: InternetMode | null) => void;
}

const PRESET_GROUPS = [
  {
    label: 'Sosyal Medya Engel Paketi',
    target: 'blacklist' as const,
    domains: ['instagram.com', 'tiktok.com', 'x.com', 'facebook.com', 'snapchat.com'],
  },
  {
    label: 'Oyun & Eğlence Engel Paketi',
    target: 'blacklist' as const,
    domains: ['poki.com', 'roblox.com', 'crazygames.com', 'friv.com', 'twitch.tv'],
  },
  {
    label: 'Video & Sohbet Engel Paketi',
    target: 'blacklist' as const,
    domains: ['youtube.com', 'discord.com', 'web.whatsapp.com'],
  },
  {
    label: 'MEB & Kodlama Eğitim Siteleri (İzinli)',
    target: 'whitelist' as const,
    domains: ['eba.gov.tr', 'meb.gov.tr', 'scratch.mit.edu', 'code.org', 'docs.python.org', 'w3schools.com'],
  },
];

const MODE_CARDS: Array<{
  mode: InternetMode;
  title: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    mode: 'unrestricted',
    title: 'Serbest Erişim',
    desc: 'Tüm web sitelerine erişim açık. Ders içi serbest araştırma için uygundur.',
    icon: Globe,
  },
  {
    mode: 'blacklist',
    title: 'Kara Liste (Yasaklı Siteler)',
    desc: 'Belirlenen oyun, sosyal medya veya video siteleri dışındaki tüm siteler açık kalır.',
    icon: ShieldBan,
  },
  {
    mode: 'whitelist',
    title: 'Beyaz Liste (Sınav / Odak Modu)',
    desc: 'Öğrenciler yalnızca izinli eğitim sitelerine girebilir. Diğer tüm siteler engellenir.',
    icon: ShieldCheck,
  },
  {
    mode: 'blocked',
    title: 'İnterneti Tamamen Kes',
    desc: 'Dış internet erişimi kapatılır. Yalnızca yerel ağ ve ödev dosya transferi çalışır.',
    icon: WifiOff,
  },
];

export const InternetRestrictionView: React.FC<InternetRestrictionViewProps> = ({
  policy,
  computers,
  onUpdatePolicy,
  onUpdatePcPolicy,
}) => {
  const [newBlacklistDomain, setNewBlacklistDomain] = useState('');
  const [newWhitelistDomain, setNewWhitelistDomain] = useState('');

  const normalizeDomain = (raw: string) =>
    raw
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/^www\./, '')
      .split('/')[0];

  const handleModeChange = (mode: InternetMode) => {
    onUpdatePolicy({
      mode,
      blacklist: policy.blacklist,
      whitelist: policy.whitelist,
    });
  };

  const handleAddDomain = (listType: 'blacklist' | 'whitelist', e: React.FormEvent) => {
    e.preventDefault();
    const raw = listType === 'blacklist' ? newBlacklistDomain : newWhitelistDomain;
    const domain = normalizeDomain(raw);
    if (!domain) return;

    const current = policy[listType];
    if (!current.includes(domain)) {
      onUpdatePolicy({
        mode: policy.mode,
        blacklist: listType === 'blacklist' ? [...policy.blacklist, domain] : policy.blacklist,
        whitelist: listType === 'whitelist' ? [...policy.whitelist, domain] : policy.whitelist,
      });
    }
    if (listType === 'blacklist') setNewBlacklistDomain('');
    else setNewWhitelistDomain('');
  };

  const handleRemoveDomain = (listType: 'blacklist' | 'whitelist', domain: string) => {
    onUpdatePolicy({
      mode: policy.mode,
      blacklist:
        listType === 'blacklist'
          ? policy.blacklist.filter((d) => d !== domain)
          : policy.blacklist,
      whitelist:
        listType === 'whitelist'
          ? policy.whitelist.filter((d) => d !== domain)
          : policy.whitelist,
    });
  };

  const applyPreset = (preset: (typeof PRESET_GROUPS)[number]) => {
    const existing = policy[preset.target];
    const merged = Array.from(new Set([...existing, ...preset.domains]));
    onUpdatePolicy({
      mode: preset.target,
      blacklist: preset.target === 'blacklist' ? merged : policy.blacklist,
      whitelist: preset.target === 'whitelist' ? merged : policy.whitelist,
    });
  };

  return (
    <div className="space-y-6">
      {/* Global Policy Mode Selector */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Sınıf Geneli İnternet Kısıtlama Modu</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Seçilen kural WebSocket üzerinden tüm bağlı bilgisayarlara anında uygulanır.
            </p>
          </div>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            Son güncelleme: {new Date(policy.updatedAt).toLocaleTimeString('tr-TR')}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {MODE_CARDS.map((card) => {
            const Icon = card.icon;
            const active = policy.mode === card.mode;
            return (
              <button
                key={card.mode}
                type="button"
                onClick={() => handleModeChange(card.mode)}
                className={`flex flex-col items-start rounded-xl border p-4 text-left transition-colors ${
                  active
                    ? 'border-blue-600 bg-blue-50/70'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <Icon className={`h-5 w-5 ${active ? 'text-blue-600' : 'text-slate-500'}`} />
                  <span className={`text-xs font-medium ${active ? 'text-blue-700' : 'text-slate-400'}`}>
                    {active ? 'Aktif' : 'Seç'}
                  </span>
                </div>
                <p className="mt-3 text-sm font-semibold text-slate-900">{card.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{card.desc}</p>
              </button>
            );
          })}
        </div>

        {/* Quick Category Presets */}
        <div className="mt-5 border-t border-slate-100 pt-4">
          <p className="text-xs font-medium text-slate-700">Hazır Filtre Paketlerini Tek Tıkla Ekle</p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {PRESET_GROUPS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => applyPreset(preset)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800"
              >
                <Shield className="h-3.5 w-3.5 text-slate-500" />
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Blacklist & Whitelist Domain Editors */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Blacklist */}
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Kara Liste — Engellenecek Alan Adları ({policy.blacklist.length})
            </h3>
            {policy.mode === 'blacklist' && (
              <span className="text-xs font-medium text-red-700">Şu an devrede</span>
            )}
          </div>
          <form onSubmit={(e) => handleAddDomain('blacklist', e)} className="mt-3 flex gap-2">
            <input
              type="text"
              value={newBlacklistDomain}
              onChange={(e) => setNewBlacklistDomain(e.target.value)}
              placeholder="Örn: roblox.com veya instagram.com"
              className="flex-1 rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Engelle
            </button>
          </form>

          <div className="mt-4 divide-y divide-slate-100 border-t border-slate-100">
            {policy.blacklist.length === 0 ? (
              <p className="py-4 text-xs text-slate-500">Kara listede henüz alan adı yok.</p>
            ) : (
              policy.blacklist.map((domain) => (
                <div key={domain} className="flex items-center justify-between py-2.5">
                  <span className="font-mono text-xs text-slate-800">{domain}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveDomain('blacklist', domain)}
                    className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    aria-label={`${domain} kaldır`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Whitelist */}
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Beyaz Liste — Sadece İzin Verilen Siteler ({policy.whitelist.length})
            </h3>
            {policy.mode === 'whitelist' && (
              <span className="text-xs font-medium text-emerald-700">Sınav Modu Devrede</span>
            )}
          </div>
          <form onSubmit={(e) => handleAddDomain('whitelist', e)} className="mt-3 flex gap-2">
            <input
              type="text"
              value={newWhitelistDomain}
              onChange={(e) => setNewWhitelistDomain(e.target.value)}
              placeholder="Örn: eba.gov.tr veya scratch.mit.edu"
              className="flex-1 rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              İzin Ver
            </button>
          </form>

          <div className="mt-4 divide-y divide-slate-100 border-t border-slate-100">
            {policy.whitelist.length === 0 ? (
              <p className="py-4 text-xs text-slate-500">Beyaz listede henüz alan adı yok.</p>
            ) : (
              policy.whitelist.map((domain) => (
                <div key={domain} className="flex items-center justify-between py-2.5">
                  <span className="font-mono text-xs text-slate-800">{domain}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveDomain('whitelist', domain)}
                    className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    aria-label={`${domain} kaldır`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Per-Computer Override Matrix */}
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Masa Bazlı İnternet İstisnaları</h3>
            <p className="text-xs text-slate-500">
              İstediğiniz masaya sınıf kuralından bağımsız özel kısıtlama atayabilirsiniz.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onUpdatePcPolicy([], null)}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Tüm İstisnaları Sıfırla
          </button>
        </div>
        <div className="grid grid-cols-1 divide-y divide-slate-100 sm:grid-cols-2 lg:grid-cols-3 sm:divide-y-0">
          {computers.map((pc) => (
            <div
              key={pc.id}
              className="flex items-center justify-between gap-3 border-b border-r border-slate-100 px-4 py-3"
            >
              <div className="min-w-0">
                <p className="font-mono text-xs font-semibold text-slate-900">
                  {pc.id} <span className="font-sans font-normal text-slate-500">· {pc.studentName || pc.name}</span>
                </p>
                <p className="font-mono text-[11px] text-slate-400 tabular-nums">{pc.ip}</p>
              </div>
              <select
                value={pc.internetOverride ?? 'inherit'}
                onChange={(e) => {
                  const val = e.target.value;
                  onUpdatePcPolicy([pc.id], val === 'inherit' ? null : (val as InternetMode));
                }}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
              >
                <option value="inherit">Sınıf Varsayılanı</option>
                <option value="unrestricted">Serbest</option>
                <option value="blacklist">Kara Liste</option>
                <option value="whitelist">Sınav Modu</option>
                <option value="blocked">İnterneti Kes</option>
              </select>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
