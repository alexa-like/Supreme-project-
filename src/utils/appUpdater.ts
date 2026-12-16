import type { AppTarget, AppUpdateCheckResponse } from '../types/domain';
import { apiUrl, getApiBaseUrl, isCapacitorNative } from './api';

export interface InstalledAppVersion {
  versionCode: number;
  versionName: string;
  packageName?: string;
}

export interface NativeDownloadProgressEvent {
  status: 'idle' | 'downloading' | 'completed' | 'failed';
  progress: number;
  bytesDownloaded?: number;
  totalBytes?: number;
  downloadId?: number;
  filePath?: string;
  targetVersionCode?: number;
  targetVersionName?: string;
  error?: string;
}

interface NativeAppUpdaterPlugin {
  getAppVersion: () => Promise<InstalledAppVersion>;
  startBackgroundDownload: (opts: {
    url: string;
    fileName: string;
    title: string;
    versionCode: number;
    versionName: string;
  }) => Promise<{ started: boolean; downloadId: number; filePath: string }>;
  getDownloadState: () => Promise<NativeDownloadProgressEvent>;
  installDownloadedUpdate: (opts?: {
    filePath?: string;
  }) => Promise<{ launched: boolean; needsInstallPermission: boolean }>;
  clearDownloadedUpdate: () => Promise<void>;
  addListener?: (
    eventName: 'updateDownloadProgress',
    cb: (data: NativeDownloadProgressEvent) => void
  ) => Promise<{ remove: () => Promise<void> }> | { remove: () => void };
}

function getNativeUpdaterPlugin(): NativeAppUpdaterPlugin | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as unknown as {
    Capacitor?: {
      Plugins?: { AppUpdater?: NativeAppUpdaterPlugin };
    };
  }).Capacitor;
  return cap?.Plugins?.AppUpdater ?? null;
}

function getSkippedStorageKey(target: AppTarget): string {
  return `sts_skipped_update_version_${target}`;
}

export function getSkippedVersionCode(target: AppTarget): number {
  if (typeof window === 'undefined') return 0;
  try {
    return Math.max(0, Number(window.localStorage.getItem(getSkippedStorageKey(target)) || 0));
  } catch {
    return 0;
  }
}

export function skipUpdateVersion(target: AppTarget, versionCode: number): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getSkippedStorageKey(target), String(versionCode));
  } catch {
    // Ignore storage error
  }
}

export function clearSkippedUpdateVersion(target: AppTarget): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(getSkippedStorageKey(target));
  } catch {
    // Ignore storage error
  }
}

export function getEnvFallbackVersion(): InstalledAppVersion {
  const code = Math.max(1, Number(import.meta.env.VITE_APP_VERSION_CODE || 1) || 1);
  const name = String(import.meta.env.VITE_APP_VERSION_NAME || `1.0.${code}`).trim();
  return { versionCode: code, versionName: name };
}

export async function getInstalledAppVersion(): Promise<InstalledAppVersion> {
  const plugin = getNativeUpdaterPlugin();
  if (plugin?.getAppVersion) {
    try {
      const info = await plugin.getAppVersion();
      if (info && Number.isFinite(Number(info.versionCode))) {
        return {
          versionCode: Number(info.versionCode),
          versionName: String(info.versionName || `1.0.${info.versionCode}`),
          packageName: info.packageName,
        };
      }
    } catch {
      // Fallback to build-time env version
    }
  }
  return getEnvFallbackVersion();
}

export async function checkForAppUpdate(
  target: AppTarget,
  options?: { forceRefresh?: boolean }
): Promise<{ installed: InstalledAppVersion; result: AppUpdateCheckResponse }> {
  const installed = await getInstalledAppVersion();
  if (isCapacitorNative() && !getApiBaseUrl()) {
    throw new Error('Connect this app to your live Vercel backend URL first.');
  }

  const params = new URLSearchParams({
    target,
    currentVersionCode: String(installed.versionCode),
  });
  if (options?.forceRefresh) {
    params.set('refresh', '1');
  }

  const res = await fetch(apiUrl(`/api/app/updates/check?${params.toString()}`));
  if (!res.ok) {
    throw new Error(`Update check failed (${res.status}).`);
  }
  const result = (await res.json()) as AppUpdateCheckResponse;
  return { installed, result };
}

export async function getBackgroundDownloadState(): Promise<NativeDownloadProgressEvent> {
  const plugin = getNativeUpdaterPlugin();
  if (!plugin?.getDownloadState) {
    return { status: 'idle', progress: 0 };
  }
  try {
    return await plugin.getDownloadState();
  } catch {
    return { status: 'idle', progress: 0 };
  }
}

export function subscribeBackgroundDownloadProgress(
  onProgress: (event: NativeDownloadProgressEvent) => void
): () => void {
  const plugin = getNativeUpdaterPlugin();
  if (!plugin?.addListener) {
    return () => undefined;
  }
  let handle: { remove: () => Promise<void> | void } | null = null;
  let cancelled = false;

  const maybePromise = plugin.addListener('updateDownloadProgress', (ev) => {
    if (!cancelled) onProgress(ev);
  });

  if (maybePromise && typeof (maybePromise as Promise<{ remove: () => Promise<void> }>).then === 'function') {
    void (maybePromise as Promise<{ remove: () => Promise<void> }>).then((resolved) => {
      if (cancelled) {
        void resolved.remove();
      } else {
        handle = resolved;
      }
    });
  } else if (maybePromise && 'remove' in maybePromise) {
    handle = maybePromise as { remove: () => void };
  }

  return () => {
    cancelled = true;
    if (handle) {
      void handle.remove();
    }
  };
}

export async function startNativeBackgroundUpdateDownload(opts: {
  target: AppTarget;
  apkUrl: string;
  versionCode: number;
  versionName: string;
}): Promise<{ started: boolean; nativeSupported: boolean; filePath?: string }> {
  const plugin = getNativeUpdaterPlugin();
  if (!plugin?.startBackgroundDownload) {
    return { started: false, nativeSupported: false };
  }

  const fileName =
    opts.target === 'admin'
      ? `supreme-admin-v${opts.versionName}.apk`
      : `supreme-talented-v${opts.versionName}.apk`;
  const title =
    opts.target === 'admin'
      ? `Supreme Admin v${opts.versionName}`
      : `Supreme Talented v${opts.versionName}`;

  const res = await plugin.startBackgroundDownload({
    url: opts.apkUrl,
    fileName,
    title,
    versionCode: opts.versionCode,
    versionName: opts.versionName,
  });

  return { started: Boolean(res?.started), nativeSupported: true, filePath: res?.filePath };
}

export async function triggerNativeApkInstall(filePath?: string): Promise<{
  launched: boolean;
  needsInstallPermission: boolean;
  nativeSupported: boolean;
}> {
  const plugin = getNativeUpdaterPlugin();
  if (!plugin?.installDownloadedUpdate) {
    return { launched: false, needsInstallPermission: false, nativeSupported: false };
  }
  const res = await plugin.installDownloadedUpdate(filePath ? { filePath } : undefined);
  return {
    launched: Boolean(res?.launched),
    needsInstallPermission: Boolean(res?.needsInstallPermission),
    nativeSupported: true,
  };
}

export async function clearNativeDownloadedApk(): Promise<void> {
  const plugin = getNativeUpdaterPlugin();
  if (!plugin?.clearDownloadedUpdate) return;
  try {
    await plugin.clearDownloadedUpdate();
  } catch {
    // Ignore cleanup errors
  }
}

export function formatBytesCompact(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
