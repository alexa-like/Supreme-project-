import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Bot,
  CheckCircle2,
  Cpu,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  Zap,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type {
  AiProviderPublicView,
  AiProviderType,
  AssistantChatResponse,
  LanguageCode,
} from '../../types/domain';
import { apiUrl } from '../../utils/api';

interface AdminAiProvidersTabProps {
  adminToken: string;
  providers: AiProviderPublicView[];
  onRefresh: () => Promise<void>;
  onBanner: (message: string) => void;
}

interface ProviderPreset {
  id: string;
  label: string;
  providerType: AiProviderType;
  baseUrl: string;
  defaultModel: string;
}

const PROVIDER_PRESETS: ProviderPreset[] = [
  {
    id: 'custom_openai',
    label: 'Custom OpenAI-Compatible URL',
    providerType: 'openai_compatible',
    baseUrl: 'https://',
    defaultModel: '',
  },
  {
    id: 'groq',
    label: 'Groq (Fast Inference)',
    providerType: 'openai_compatible',
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'llama-3.3-70b-versatile',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    providerType: 'openai_compatible',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    providerType: 'openai_compatible',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'google/gemini-2.5-flash',
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    providerType: 'openai_compatible',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
  },
  {
    id: 'gemini',
    label: 'Google Gemini (Native)',
    providerType: 'gemini',
    baseUrl: '',
    defaultModel: 'gemini-4-hydrogen',
  },
];

export function AdminAiProvidersTab({
  adminToken,
  providers,
  onRefresh,
  onBanner,
}: AdminAiProvidersTabProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(providers.length === 0);

  const [name, setName] = useState('');
  const [providerType, setProviderType] = useState<AiProviderType>('openai_compatible');
  const [baseUrl, setBaseUrl] = useState('https://api.openai.com/v1');
  const [model, setModel] = useState('gpt-4o-mini');
  const [models, setModels] = useState<string[]>([]);
  const [apiKey, setApiKey] = useState('');
  const [timeoutMs, setTimeoutMs] = useState('8000');
  const [active, setActive] = useState(true);

  const [fetchedModels, setFetchedModels] = useState<string[]>([]);
  const [verifiedModel, setVerifiedModel] = useState<string | null>(null);
  const [fetchingModels, setFetchingModels] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [reordering, setReordering] = useState(false);

  // Live bilingual router test console
  const [sandboxLang, setSandboxLang] = useState<LanguageCode>('en');
  const [sandboxInput, setSandboxInput] = useState('');
  const [sandboxLoading, setSandboxLoading] = useState(false);
  const [sandboxResult, setSandboxResult] = useState<AssistantChatResponse | null>(null);

  function resetForm() {
    setEditingId(null);
    setName('');
    setProviderType('openai_compatible');
    setBaseUrl('https://api.openai.com/v1');
    setModel('gpt-4o-mini');
    setModels([]);
    setApiKey('');
    setTimeoutMs('8000');
    setActive(true);
    setFetchedModels([]);
    setVerifiedModel(null);
    setFormError(null);
  }

  function startNewProvider() {
    resetForm();
    setShowForm(true);
  }

  function startEditProvider(p: AiProviderPublicView) {
    setEditingId(p.id);
    setName(p.name);
    setProviderType(p.providerType);
    setBaseUrl(p.baseUrl || '');
    setModel(p.model);
    setModels(p.models?.length ? p.models : [p.model]);
    setApiKey('');
    setTimeoutMs(String(p.timeoutMs || 8000));
    setActive(p.active);
    setFetchedModels([]);
    setVerifiedModel(null);
    setFormError(null);
    setShowForm(true);
  }

  function applyPreset(preset: ProviderPreset) {
    setProviderType(preset.providerType);
    setBaseUrl(preset.baseUrl);
    if (preset.defaultModel) setModel(preset.defaultModel);
    if (!editingId && !name.trim()) {
      setName(preset.id === 'custom_openai' ? 'Custom AI Provider' : preset.label.split(' (')[0]);
    }
    setFetchedModels([]);
    setVerifiedModel(null);
    setModels([]);
    setFormError(null);
  }

  async function handleFetchModels() {
    setFetchingModels(true);
    setFormError(null);
    try {
      const res = await fetch(apiUrl('/api/admin/ai-providers/models'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          providerType,
          baseUrl,
          apiKey,
          model,
          providerId: editingId ?? undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || 'Could not fetch models from this endpoint.');
        return;
      }
      const list = Array.isArray(data.models) ? (data.models as string[]) : [];
      setFetchedModels(list);
      setVerifiedModel(data.modelVerified && data.verifiedModel ? String(data.verifiedModel) : null);
      if (data.verifiedModel) {
        setModel(String(data.verifiedModel));
      }
      if (data.modelVerified && data.verifiedModel) {
        setModels((current) => Array.from(new Set([...current, String(data.verifiedModel)])));
        onBanner(`Verified ${String(data.verifiedModel)} with a live test message and added it to this provider.`);
      } else if (data.verifiedModel) {
        setFormError(`Models loaded, but ${String(data.verifiedModel)} did not pass the live test: ${String(data.verificationError || 'No response received')}`);
      } else {
        onBanner(`Loaded ${list.length} model(s).`);
      }
    } catch {
      setFormError('Network error while fetching models.');
    } finally {
      setFetchingModels(false);
    }
  }

  async function handleSaveProvider(e: FormEvent) {
    e.preventDefault();
    if (models.length === 0) {
      setFormError('Fetch and verify at least one model before saving this provider.');
      return;
    }
    setSaving(true);
    setFormError(null);

    try {
      const selectedModels = models.includes(model.trim())
        ? [model.trim(), ...models.filter((item) => item !== model.trim())]
        : models;
      const payload: Record<string, unknown> = {
        name: name.trim(),
        providerType,
        baseUrl: providerType === 'openai_compatible' ? baseUrl.trim() : '',
        model: selectedModels[0],
        models: selectedModels,
        timeoutMs: Number(timeoutMs) || 8000,
        active,
      };
      if (apiKey.trim()) {
        payload.apiKey = apiKey.trim();
      }

      const url = editingId ? `/api/admin/ai-providers/${editingId}` : '/api/admin/ai-providers';
      const method = editingId ? 'PATCH' : 'POST';

      const res = await fetch(apiUrl(url), {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || 'Failed to save provider.');
        return;
      }

      await onRefresh();
      onBanner(
        editingId
          ? `Updated AI provider "${data.name}".`
          : `Added AI provider "${data.name}" at Priority #${data.priority}.`
      );
      resetForm();
      setShowForm(false);
    } catch {
      setFormError('Network error saving provider.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(p: AiProviderPublicView) {
    try {
      const res = await fetch(apiUrl(`/api/admin/ai-providers/${p.id}`), {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ active: !p.active }),
      });
      if (res.ok) {
        await onRefresh();
        onBanner(`${p.name} ${p.active ? 'paused' : 'activated'} for assistant routing.`);
      }
    } catch {
      onBanner('Failed to toggle provider status.');
    }
  }

  async function handleDeleteProvider(p: AiProviderPublicView) {
    try {
      const res = await fetch(apiUrl(`/api/admin/ai-providers/${p.id}`), {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.ok) {
        await onRefresh();
        onBanner(`Removed AI provider "${p.name}".`);
      }
    } catch {
      onBanner('Failed to remove AI provider.');
    }
  }

  async function handleMovePriority(index: number, direction: -1 | 1) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= providers.length || reordering) return;
    setReordering(true);
    try {
      const nextOrder = [...providers];
      const [moved] = nextOrder.splice(index, 1);
      nextOrder.splice(targetIndex, 0, moved);
      const res = await fetch(apiUrl('/api/admin/ai-providers/reorder'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ orderedIds: nextOrder.map((p) => p.id) }),
      });
      if (res.ok) {
        await onRefresh();
        onBanner(`Updated priority order: "${moved.name}" is now Priority #${targetIndex + 1}.`);
      }
    } finally {
      setReordering(false);
    }
  }

  async function handleTestConnection(p: AiProviderPublicView) {
    setTestingId(p.id);
    try {
      const res = await fetch(apiUrl(`/api/admin/ai-providers/${p.id}/test`), {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const data = await res.json();
      await onRefresh();
      if (data.ok) {
        onBanner(`${p.name} connected in ${data.latencyMs}ms.`);
      } else {
        onBanner(`${p.name} test failed: ${data.error || 'Connection error'}`);
      }
    } catch {
      onBanner(`Network error testing ${p.name}.`);
    } finally {
      setTestingId(null);
    }
  }

  async function handleSandboxTest(e: FormEvent) {
    e.preventDefault();
    const q = sandboxInput.trim();
    if (!q) return;
    setSandboxLoading(true);
    try {
      const res = await fetch(apiUrl('/api/assistant/chat'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: q,
          history: [],
          language: sandboxLang,
        }),
      });
      const data = (await res.json()) as AssistantChatResponse;
      if (res.ok) {
        setSandboxResult(data);
      } else {
        onBanner('Router test returned an error.');
      }
    } catch {
      onBanner('Failed to reach assistant router.');
    } finally {
      setSandboxLoading(false);
    }
  }

  const activeCount = providers.filter((p) => p.active).length;

  return (
    <div className="space-y-6">
      {/* Header & Routing Summary */}
      <div className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[#143326]/10 text-[#143326]">
              <Bot className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                AI Assistant Providers & Failover Router
              </h2>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-600">
                Add one or more AI providers (any Custom OpenAI-Compatible Endpoint URL or Google Gemini). Requests always route in{' '}
                <span className="font-semibold text-slate-900">Priority Order</span> with instant automatic failover if a provider times out or hits a rate limit.
              </p>
              <p className="mt-2 font-mono-num text-xs text-slate-500">
                {activeCount} active provider{activeCount === 1 ? '' : 's'} · {providers.length} total configured · Bilingual EN & Yoruba catalog grounding active
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={startNewProvider}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#143326] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1B4332] whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Add AI Provider
          </button>
        </div>
      </div>

      {/* Add / Edit Provider Form */}
      {showForm && (
        <form
          onSubmit={handleSaveProvider}
          className="rounded-lg border border-slate-200 bg-white p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                {editingId ? 'Edit AI Provider' : 'Configure New AI Provider'}
              </h3>
              <p className="text-xs text-slate-500">
                API keys are encrypted at rest on the server and never returned after saving.
              </p>
            </div>
            {providers.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setShowForm(false);
                }}
                className="text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Cancel
              </button>
            )}
          </div>

          {/* Quick-fill endpoint presets */}
          <div>
            <p className="text-xs font-semibold text-slate-700">Quick Endpoint Presets</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {PROVIDER_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className="rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-[#143326]/40 hover:bg-slate-100 whitespace-nowrap cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {formError && (
            <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
              {formError}
            </p>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Provider Label *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Primary Groq Llama or Backup OpenAI"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#143326] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Provider Protocol *
              </label>
              <select
                value={providerType}
                onChange={(e) => setProviderType(e.target.value as AiProviderType)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#143326] focus:outline-none"
              >
                <option value="openai_compatible">Custom OpenAI-Compatible API URL</option>
                <option value="gemini">Google Gemini (Native SDK)</option>
              </select>
            </div>
          </div>

          {providerType === 'openai_compatible' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Base Endpoint URL *
              </label>
              <input
                type="url"
                required
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder="https://api.openai.com/v1 or https://your-gateway.com/v1"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono-num text-sm text-slate-900 focus:border-[#143326] focus:outline-none"
              />
              <p className="mt-1 text-xs text-slate-500">
                Accepts standard OpenAI-compatible base URLs (auto-resolves <span className="font-mono-num">/chat/completions</span>).
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                API Key {editingId ? '(leave blank to keep current key)' : providerType === 'gemini' ? '(optional if server GEMINI_API_KEY is set)' : '*'}
              </label>
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                required={!editingId && providerType === 'openai_compatible'}
                placeholder={editingId && providers.find((provider) => provider.id === editingId)?.hasApiKey ? 'Saved key is hidden; leave blank to keep it' : 'Enter API key'}
                autoComplete="new-password"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono-num text-sm text-slate-900 focus:border-[#143326] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Failover Timeout (ms)
              </label>
              <input
                type="number"
                min={2000}
                max={25000}
                step={500}
                value={timeoutMs}
                onChange={(e) => setTimeoutMs(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono-num text-sm text-slate-900 focus:border-[#143326] focus:outline-none"
              />
              <p className="mt-1 text-xs text-slate-500">
                Recommended: 6000–8000ms for fast failover to backup providers.
              </p>
            </div>
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="block text-xs font-semibold text-slate-700">
                Model ID *
              </label>
              <button
                type="button"
                onClick={() => void handleFetchModels()}
                disabled={fetchingModels}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#143326] hover:underline disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw className={`h-3 w-3 ${fetchingModels ? 'animate-spin' : ''}`} />
                {fetchingModels ? 'Fetching & testing…' : 'Fetch & verify selected model'}
              </button>
            </div>
            <div className="mt-1 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="text"
                required
                value={model}
                onChange={(e) => {
                  setModel(e.target.value);
                  setVerifiedModel(null);
                }}
                placeholder={providerType === 'gemini' ? 'gemini-4-hydrogen' : 'gpt-4o-mini'}
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono-num text-sm text-slate-900 focus:border-[#143326] focus:outline-none"
              />
              {fetchedModels.length > 0 && (
                <select
                  value={fetchedModels.includes(model) ? model : ''}
                  onChange={(e) => {
                    if (e.target.value) {
                      setModel(e.target.value);
                      setVerifiedModel(null);
                    }
                  }}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono-num text-xs text-slate-800"
                >
                  <option value="">Select from fetched models ({fetchedModels.length})...</option>
                  {fetchedModels.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const candidate = model.trim();
                  if (candidate) setModels((current) => Array.from(new Set([...current, candidate])));
                }}
                disabled={!model.trim() || models.includes(model.trim()) || verifiedModel !== model.trim()}
                className="rounded border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              >
                Add selected model
              </button>
              <span className="text-xs text-slate-500">A short live prompt verifies a model before it can be added. Saved models share this provider&apos;s priority route.</span>
            </div>
            {models.length > 0 && (
              <ul aria-label="Models in this provider route" className="mt-3 flex flex-wrap gap-2">
                {models.map((savedModel) => (
                  <li key={savedModel} className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono-num text-xs text-slate-700">
                    <span>{savedModel}</span>
                    <button
                      type="button"
                      onClick={() => setModels((current) => current.filter((item) => item !== savedModel))}
                      aria-label={`Remove model ${savedModel}`}
                      className="font-sans text-slate-500 hover:text-slate-900 cursor-pointer"
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-4">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
              />
              Enable this provider in live customer routing
            </label>

            <button
              type="submit"
              disabled={saving || models.length === 0}
              className="rounded-md bg-[#143326] px-5 py-2 text-xs font-semibold text-white hover:bg-[#1B4332] disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Saving...' : editingId ? 'Save Provider Changes' : 'Save & Add to Router'}
            </button>
          </div>
        </form>
      )}

      {/* Priority Routing List */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Configured Providers & Priority Order
            </h3>
            <p className="text-xs text-slate-500">
              Top active provider handles requests first. On any failure or timeout, routing steps down cleanly to the next active provider.
            </p>
          </div>
        </div>

        {providers.length === 0 ? (
          <div className="p-8 text-center">
            <Cpu className="mx-auto h-8 w-8 text-slate-300" aria-hidden="true" />
            <p className="mt-2 text-sm font-semibold text-slate-800">No AI providers added yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Add at least one OpenAI-compatible endpoint or Google Gemini provider above to power the storefront assistant. Add 2 or more for automatic failover.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {providers.map((p, index) => (
              <div
                key={p.id}
                className={`flex flex-col gap-4 px-6 py-4 lg:flex-row lg:items-center lg:justify-between ${
                  !p.active ? 'bg-slate-50/70 opacity-75' : ''
                }`}
              >
                <div className="flex items-start gap-4">
                  <div className="flex flex-col items-center gap-1 pt-0.5">
                    <span className="font-mono-num text-xs font-semibold text-[#143326]">
                      #{p.priority}
                    </span>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        disabled={index === 0 || reordering}
                        onClick={() => void handleMovePriority(index, -1)}
                        aria-label={`Move ${p.name} up in priority`}
                        className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        disabled={index === providers.length - 1 || reordering}
                        onClick={() => void handleMovePriority(index, 1)}
                        aria-label={`Move ${p.name} down in priority`}
                        className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-semibold text-slate-900">{p.name}</span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="text-xs font-medium text-slate-600">
                        {index === 0 ? 'Primary Route' : `Failover #${index}`}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="text-xs font-medium text-slate-600">
                        {p.active ? 'Active' : 'Paused'}
                      </span>
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span className="font-mono-num text-slate-700">{p.models?.length ? p.models.join(', ') : p.model}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {p.providerType === 'gemini' ? 'Google Gemini SDK' : p.baseUrl}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">
                        {p.hasApiKey ? 'Credential saved · hidden' : 'Using server credential'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">{p.timeoutMs}ms timeout</span>
                    </div>

                    {p.lastStatus && p.lastStatus !== 'untested' && (
                      <div className="mt-1.5 flex items-center gap-1.5 text-xs">
                        {p.lastStatus === 'ok' ? (
                          <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Healthy{p.lastLatencyMs ? ` · ${p.lastLatencyMs}ms` : ''}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-medium text-amber-800">
                            <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            Last attempt failed: {p.lastError || 'Upstream error'}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={testingId === p.id}
                    onClick={() => void handleTestConnection(p)}
                    className="inline-flex items-center gap-1.5 rounded border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                  >
                    <Zap className={`h-3.5 w-3.5 ${testingId === p.id ? 'animate-pulse text-amber-600' : ''}`} />
                    {testingId === p.id ? 'Testing...' : 'Test'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleActive(p)}
                    className="rounded border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                  >
                    {p.active ? 'Pause' : 'Enable'}
                  </button>
                  <button
                    type="button"
                    onClick={() => startEditProvider(p)}
                    className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteProvider(p)}
                    className="inline-flex items-center gap-1 rounded border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 whitespace-nowrap cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Live Router Sandbox Test */}
      <div className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Test Live Business Q&A & Failover Router
            </h3>
            <p className="text-xs text-slate-500">
              Verify how the assistant answers product & pricing questions in English or Yoruba using your priority route.
            </p>
          </div>
          <div className="flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setSandboxLang('en')}
              className={`rounded px-2.5 py-1 cursor-pointer ${
                sandboxLang === 'en' ? 'bg-[#143326] text-white' : 'text-slate-600'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setSandboxLang('yo')}
              className={`rounded px-2.5 py-1 cursor-pointer ${
                sandboxLang === 'yo' ? 'bg-[#143326] text-white' : 'text-slate-600'
              }`}
            >
              Yorùbá
            </button>
          </div>
        </div>

        <form onSubmit={handleSandboxTest} className="mt-4 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={sandboxInput}
            onChange={(e) => setSandboxInput(e.target.value)}
            placeholder={
              sandboxLang === 'yo'
                ? 'Àpẹẹrẹ: Kí ni iṣẹ́ HypertesB àti iye owó rẹ̀?'
                : 'e.g. What does HypertesB do and how much is delivery to Lagos?'
            }
            className="flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#143326] focus:outline-none"
          />
          <button
            type="submit"
            disabled={sandboxLoading || !sandboxInput.trim()}
            className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#143326] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1B4332] disabled:opacity-60 whitespace-nowrap cursor-pointer"
          >
            <Play className="h-3.5 w-3.5" />
            {sandboxLoading ? 'Routing...' : 'Run Test'}
          </button>
        </form>

        {sandboxResult && (
          <div className="mt-4 rounded-md border border-slate-200 bg-slate-50 p-4 space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-slate-800">
                Routed via: {sandboxResult.providerUsed}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">{sandboxResult.latencyMs}ms</span>
              {sandboxResult.fallbackUsed && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-amber-800">Failover triggered</span>
                </>
              )}
            </div>
            <p className="text-sm leading-relaxed text-slate-800">{sandboxResult.reply}</p>
            {sandboxResult.recommendedProducts.length > 0 && (
              <p className="text-xs text-slate-600">
                Recommended cards:{' '}
                <span className="font-semibold text-slate-900">
                  {sandboxResult.recommendedProducts.map((p) => p.name).join(', ')}
                </span>
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
