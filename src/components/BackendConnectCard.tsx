import { CheckCircle2, Globe, RefreshCw } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
  getApiBaseUrl,
  getSavedBackendUrl,
  setSavedBackendUrl,
  testBackendHealth,
} from '../utils/api';

const DEFAULT_BACKEND_URL = 'https://supreme.alexstudiohq.com';

interface BackendConnectCardProps {
  onConnected: () => void;
  compact?: boolean;
}

export function BackendConnectCard({ onConnected, compact = false }: BackendConnectCardProps) {
  const [urlInput, setUrlInput] = useState(() => getApiBaseUrl() || DEFAULT_BACKEND_URL);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const hasSavedOverride = Boolean(getSavedBackendUrl());

  async function handleConnect(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setTesting(true);
    try {
      const result = await testBackendHealth(urlInput);
      if (!result.ok) {
        setError(result.error || 'Could not verify backend server.');
        return;
      }
      setSavedBackendUrl(result.normalizedUrl);
      setUrlInput(result.normalizedUrl);
      setSuccessMsg(`Connected to ${result.normalizedUrl}`);
      onConnected();
    } finally {
      setTesting(false);
    }
  }

  function handleReset() {
    setSavedBackendUrl('');
    setUrlInput(getApiBaseUrl() || DEFAULT_BACKEND_URL);
    setError(null);
    setSuccessMsg(null);
    onConnected();
  }

  return (
    <div
      className={`rounded-lg border border-[#143326]/15 bg-[#FAF8F4] text-left ${
        compact ? 'p-3.5' : 'mt-5 p-4'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#143326]">
          <Globe className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Live Vercel Backend URL</span>
        </div>
        {hasSavedOverride && (
          <button
            type="button"
            onClick={handleReset}
            className="text-[11px] font-medium text-slate-500 hover:text-slate-800 underline cursor-pointer"
          >
            Reset
          </button>
        )}
      </div>

      <p className="mt-1 text-[11px] leading-relaxed text-[#16241D]/70">
        Use the public site URL, not a protected deployment URL (e.g.{' '}
        <span className="font-mono-num">https://supreme.alexstudiohq.com</span>), so this app can
        reach products, orders, and updates.
      </p>

      <form onSubmit={handleConnect} className="mt-2.5 flex flex-col gap-2 sm:flex-row">
        <input
          type="url"
          aria-label="Public backend URL"
          required
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          placeholder="https://supreme.alexstudiohq.com"
          className="min-w-0 flex-1 rounded-md border border-[#143326]/20 bg-white px-3 py-2 font-mono-num text-xs text-[#16241D] focus:border-[#143326] focus:outline-none"
        />
        <button
          type="submit"
          disabled={testing}
          className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#143326] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1B4332] disabled:opacity-60 whitespace-nowrap cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${testing ? 'animate-spin' : ''}`} />
          {testing ? 'Connecting...' : 'Test & Save'}
        </button>
      </form>

      {error && (
        <p role="alert" className="mt-2 text-[11px] font-medium text-red-700">
          {error}
        </p>
      )}
      {successMsg && (
        <p className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          {successMsg}
        </p>
      )}
    </div>
  );
}
