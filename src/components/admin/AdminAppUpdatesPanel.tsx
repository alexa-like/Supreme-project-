import { Download, RefreshCw, Save, Smartphone } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { AppUpdatesConfig } from '../../types/domain';
import { apiUrl } from '../../utils/api';

interface AdminAppUpdatesPanelProps {
  adminToken: string;
  onBanner: (message: string) => void;
}

export function AdminAppUpdatesPanel({ adminToken, onBanner }: AdminAppUpdatesPanelProps) {
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [saving, setSaving] = useState(false);

  const [githubRepo, setGithubRepo] = useState('alexa-like/Supreme-project-');
  const [autoSyncGithub, setAutoSyncGithub] = useState(true);

  const [custCode, setCustCode] = useState('1');
  const [custName, setCustName] = useState('1.0.1');
  const [custUrl, setCustUrl] = useState('');
  const [custNotes, setCustNotes] = useState('');
  const [custMandatory, setCustMandatory] = useState(false);
  const [custEffectiveInfo, setCustEffectiveInfo] = useState<string>('');

  const [admCode, setAdmCode] = useState('1');
  const [admName, setAdmName] = useState('1.0.1');
  const [admUrl, setAdmUrl] = useState('');
  const [admNotes, setAdmNotes] = useState('');
  const [admMandatory, setAdmMandatory] = useState(false);
  const [admEffectiveInfo, setAdmEffectiveInfo] = useState<string>('');

  const applyResponse = useCallback((saved: AppUpdatesConfig, effective: AppUpdatesConfig) => {
    setGithubRepo(saved.githubRepo);
    setAutoSyncGithub(saved.autoSyncGithub);

    setCustCode(String(saved.customer.versionCode));
    setCustName(saved.customer.versionName);
    setCustUrl(saved.customer.apkUrl);
    setCustNotes(saved.customer.releaseNotes);
    setCustMandatory(saved.customer.mandatory);
    setCustEffectiveInfo(
      effective.customer.apkUrl
        ? `Live: v${effective.customer.versionName} (build ${effective.customer.versionCode}, ${
            effective.customer.source === 'github_releases' ? 'GitHub Release' : 'Manual URL'
          })`
        : 'No APK release URL published yet'
    );

    setAdmCode(String(saved.admin.versionCode));
    setAdmName(saved.admin.versionName);
    setAdmUrl(saved.admin.apkUrl);
    setAdmNotes(saved.admin.releaseNotes);
    setAdmMandatory(saved.admin.mandatory);
    setAdmEffectiveInfo(
      effective.admin.apkUrl
        ? `Live: v${effective.admin.versionName} (build ${effective.admin.versionCode}, ${
            effective.admin.source === 'github_releases' ? 'GitHub Release' : 'Manual URL'
          })`
        : 'No APK release URL published yet'
    );
  }, []);

  const loadConfig = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(apiUrl('/api/admin/app-updates'), {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as { saved: AppUpdatesConfig; effective: AppUpdatesConfig };
      applyResponse(data.saved, data.effective);
    } finally {
      setLoading(false);
    }
  }, [adminToken, applyResponse]);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  async function handleSyncGithub() {
    setSyncing(true);
    try {
      const res = await fetch(apiUrl('/api/admin/app-updates/sync'), {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (!res.ok) {
        onBanner('Could not sync releases from GitHub.');
        return;
      }
      const data = (await res.json()) as { saved: AppUpdatesConfig; effective: AppUpdatesConfig };
      applyResponse(data.saved, data.effective);
      onBanner('Synced latest Customer & Admin APK releases from GitHub.');
    } catch {
      onBanner('Network error syncing GitHub releases.');
    } finally {
      setSyncing(false);
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(apiUrl('/api/admin/app-updates'), {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          githubRepo,
          autoSyncGithub,
          customer: {
            versionCode: Number(custCode) || 1,
            versionName: custName.trim() || '1.0.1',
            apkUrl: custUrl.trim(),
            releaseNotes: custNotes.trim(),
            mandatory: custMandatory,
          },
          admin: {
            versionCode: Number(admCode) || 1,
            versionName: admName.trim() || '1.0.1',
            apkUrl: admUrl.trim(),
            releaseNotes: admNotes.trim(),
            mandatory: admMandatory,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onBanner(data.error || 'Failed to save app update settings.');
        return;
      }
      applyResponse(data.saved, data.effective);
      onBanner('In-app APK update settings saved.');
    } catch {
      onBanner('Network error saving app update settings.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="no-print rounded-lg border border-slate-200 bg-white p-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="flex items-center gap-2 text-[#143326]">
          <Download className="h-5 w-5" aria-hidden="true" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              In-App APK Updates & GitHub Release Sync
            </h2>
            <p className="text-xs text-slate-500">
              Both Customer and Admin Android apps check here on launch, download APKs in the background, and install in-app.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleSyncGithub()}
          disabled={syncing || loading}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
          {syncing ? 'Syncing...' : 'Sync GitHub Releases'}
        </button>
      </div>

      {loading ? (
        <div className="mt-4 h-32 animate-pulse rounded-md bg-slate-100" />
      ) : (
        <form onSubmit={handleSave} className="mt-4 space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                GitHub Repository (owner/repo)
              </label>
              <input
                type="text"
                value={githubRepo}
                onChange={(e) => setGithubRepo(e.target.value)}
                placeholder="alexa-like/Supreme-project-"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono-num text-xs"
              />
            </div>
            <div className="flex items-end pb-1">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoSyncGithub}
                  onChange={(e) => setAutoSyncGithub(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-[#143326]"
                />
                Automatically detect newest APK builds from GitHub Releases
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Customer APK channel */}
            <div className="rounded-md border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#143326]">
                  <Smartphone className="h-3.5 w-3.5" />
                  Customer App (Users APK)
                </span>
                <span className="font-mono-num text-[11px] text-slate-600">
                  {custEffectiveInfo}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600">
                    Manual Build Code
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={custCode}
                    onChange={(e) => setCustCode(e.target.value)}
                    className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono-num text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600">
                    Version Name
                  </label>
                  <input
                    type="text"
                    value={custName}
                    onChange={(e) => setCustName(e.target.value)}
                    className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono-num text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600">
                  Override APK URL (optional if GitHub Releases enabled)
                </label>
                <input
                  type="url"
                  value={custUrl}
                  onChange={(e) => setCustUrl(e.target.value)}
                  placeholder="https://github.com/.../supreme-talented-customer.apk"
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono-num text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600">
                  Release Notes
                </label>
                <textarea
                  rows={2}
                  value={custNotes}
                  onChange={(e) => setCustNotes(e.target.value)}
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={custMandatory}
                  onChange={(e) => setCustMandatory(e.target.checked)}
                />
                Require update (hide Skip button)
              </label>
            </div>

            {/* Admin APK channel */}
            <div className="rounded-md border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#143326]">
                  <Smartphone className="h-3.5 w-3.5" />
                  Admin App (Operations APK)
                </span>
                <span className="font-mono-num text-[11px] text-slate-600">
                  {admEffectiveInfo}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600">
                    Manual Build Code
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={admCode}
                    onChange={(e) => setAdmCode(e.target.value)}
                    className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono-num text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600">
                    Version Name
                  </label>
                  <input
                    type="text"
                    value={admName}
                    onChange={(e) => setAdmName(e.target.value)}
                    className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono-num text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600">
                  Override APK URL (optional if GitHub Releases enabled)
                </label>
                <input
                  type="url"
                  value={admUrl}
                  onChange={(e) => setAdmUrl(e.target.value)}
                  placeholder="https://github.com/.../supreme-talented-admin.apk"
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono-num text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600">
                  Release Notes
                </label>
                <textarea
                  rows={2}
                  value={admNotes}
                  onChange={(e) => setAdmNotes(e.target.value)}
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={admMandatory}
                  onChange={(e) => setAdmMandatory(e.target.checked)}
                />
                Require update (hide Skip button)
              </label>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#143326] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1B4332] disabled:opacity-60 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Saving...' : 'Save App Update Settings'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
