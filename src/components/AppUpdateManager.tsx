import {
  CheckCircle2,
  Download,
  ExternalLink,
  Minimize2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { AppReleaseInfo, AppTarget } from '../types/domain';
import { isCapacitorNative } from '../utils/api';
import {
  checkForAppUpdate,
  clearNativeDownloadedApk,
  clearSkippedUpdateVersion,
  formatBytesCompact,
  getBackgroundDownloadState,
  getEnvFallbackVersion,
  getInstalledAppVersion,
  getSkippedVersionCode,
  skipUpdateVersion,
  startNativeBackgroundUpdateDownload,
  subscribeBackgroundDownloadProgress,
  triggerNativeApkInstall,
  type InstalledAppVersion,
  type NativeDownloadProgressEvent,
} from '../utils/appUpdater';

interface AppUpdateManagerProps {
  target: AppTarget;
  manualCheckTick: number;
  onVersionResolved?: (versionLabel: string) => void;
}

export function AppUpdateManager({
  target,
  manualCheckTick,
  onVersionResolved,
}: AppUpdateManagerProps) {
  const [installed, setInstalled] = useState<InstalledAppVersion>(() => getEnvFallbackVersion());
  const [latestRelease, setLatestRelease] = useState<AppReleaseInfo | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [checking, setChecking] = useState(false);
  const [manualMode, setManualMode] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [permissionNotice, setPermissionNotice] = useState(false);

  const [downloadState, setDownloadState] = useState<NativeDownloadProgressEvent>({
    status: 'idle',
    progress: 0,
  });

  const isNative = isCapacitorNative();
  const appDisplayName = target === 'admin' ? 'Supreme Admin' : 'Supreme Talented';

  const runCheck = useCallback(
    async (opts: { manual: boolean }) => {
      if (opts.manual) {
        setManualMode(true);
        setModalOpen(true);
      }
      setChecking(true);
      setStatusError(null);
      try {
        const { installed: currentVer, result } = await checkForAppUpdate(target, {
          forceRefresh: opts.manual,
        });
        setInstalled(currentVer);
        onVersionResolved?.(`v${currentVer.versionName}`);

        if (result.updateAvailable && result.latest) {
          setLatestRelease(result.latest);
          const skippedCode = getSkippedVersionCode(target);
          if (opts.manual || result.latest.mandatory || skippedCode !== result.latest.versionCode) {
            setModalOpen(true);
          }
        } else {
          setLatestRelease(result.latest ?? null);
          if (opts.manual) {
            setModalOpen(true);
          }
        }
      } catch (err) {
        if (opts.manual) {
          setStatusError(
            err instanceof Error ? err.message : 'Unable to check for updates right now.'
          );
          setModalOpen(true);
        }
      } finally {
        setChecking(false);
      }
    },
    [onVersionResolved, target]
  );

  // Restore any ongoing or completed background download + run startup update check
  useEffect(() => {
    let active = true;

    async function init() {
      const currentVer = await getInstalledAppVersion();
      if (!active) return;
      setInstalled(currentVer);
      onVersionResolved?.(`v${currentVer.versionName}`);

      const bgState = await getBackgroundDownloadState();
      if (!active) return;

      if (bgState.status === 'completed' || bgState.status === 'downloading') {
        if (
          bgState.targetVersionCode &&
          bgState.targetVersionCode <= currentVer.versionCode
        ) {
          // Already installed! Clean up old APK file
          void clearNativeDownloadedApk();
        } else {
          setDownloadState(bgState);
          if (bgState.status === 'completed') {
            setModalOpen(true);
          }
        }
      }

      if (isNative) {
        setTimeout(() => {
          if (active) {
            void runCheck({ manual: false });
          }
        }, 1200);
      }
    }

    void init();

    const unsubscribe = subscribeBackgroundDownloadProgress((ev) => {
      if (!active) return;
      setDownloadState(ev);
      if (ev.status === 'completed') {
        setPermissionNotice(false);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [isNative, onVersionResolved, runCheck]);

  // Respond to manual "Check for Updates" triggers from header/footer/admin
  useEffect(() => {
    if (manualCheckTick > 0) {
      void runCheck({ manual: true });
    }
  }, [manualCheckTick, runCheck]);

  async function handleStartDownload() {
    if (!latestRelease?.apkUrl) return;
    setStatusError(null);
    setPermissionNotice(false);
    clearSkippedUpdateVersion(target);

    try {
      const res = await startNativeBackgroundUpdateDownload({
        target,
        apkUrl: latestRelease.apkUrl,
        versionCode: latestRelease.versionCode,
        versionName: latestRelease.versionName,
      });

      if (!res.nativeSupported) {
        // Browser fallback: download APK file directly
        const link = document.createElement('a');
        link.href = latestRelease.apkUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        document.body.appendChild(link);
        link.click();
        link.remove();
        return;
      }

      setDownloadState({
        status: 'downloading',
        progress: 0,
        filePath: res.filePath,
        targetVersionCode: latestRelease.versionCode,
        targetVersionName: latestRelease.versionName,
      });
    } catch (err) {
      setStatusError(
        err instanceof Error ? err.message : 'Could not start background download.'
      );
    }
  }

  async function handleInstallNow() {
    setStatusError(null);
    setPermissionNotice(false);
    try {
      const res = await triggerNativeApkInstall(downloadState.filePath);
      if (res.needsInstallPermission) {
        setPermissionNotice(true);
        setModalOpen(true);
      } else if (!res.nativeSupported && latestRelease?.apkUrl) {
        const link = document.createElement('a');
        link.href = latestRelease.apkUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        document.body.appendChild(link);
        link.click();
        link.remove();
      }
    } catch (err) {
      setStatusError(
        err instanceof Error ? err.message : 'Unable to launch Android installer.'
      );
    }
  }

  function handleSkipVersion() {
    if (latestRelease && !latestRelease.mandatory) {
      skipUpdateVersion(target, latestRelease.versionCode);
    }
    setModalOpen(false);
  }

  const updateAvailable = Boolean(
    latestRelease && latestRelease.versionCode > installed.versionCode
  );
  const isDownloading = downloadState.status === 'downloading';
  const isDownloadedReady =
    downloadState.status === 'completed' &&
    (!downloadState.targetVersionCode ||
      downloadState.targetVersionCode > installed.versionCode);

  const showFloatingBackgroundPill = !modalOpen && (isDownloading || isDownloadedReady);

  return (
    <>
      {/* Minimized floating bar when downloading or ready to install in the background */}
      {showFloatingBackgroundPill && (
        <div className="fixed bottom-4 left-4 z-50 max-w-xs rounded-lg border border-[#C89342]/40 bg-[#143326] p-3 text-[#FAF8F4] shadow-xl">
          {isDownloading ? (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="w-full text-left cursor-pointer"
            >
              <div className="flex items-center justify-between gap-3 text-xs font-semibold">
                <span className="inline-flex items-center gap-1.5">
                  <RefreshCw className="h-3.5 w-3.5 animate-spin text-[#C89342]" />
                  Downloading Update...
                </span>
                <span className="font-mono-num text-[#C89342]">{downloadState.progress}%</span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full bg-[#C89342] transition-all duration-300"
                  style={{ width: `${Math.max(6, downloadState.progress)}%` }}
                />
              </div>
              <p className="mt-1.5 text-[10px] text-[#FAF8F4]/75">
                Working in background — tap for details
              </p>
            </button>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                <span className="inline-flex items-center gap-1.5 text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Update v{downloadState.targetVersionName || latestRelease?.versionName} Ready
                </span>
                <button
                  type="button"
                  onClick={() => setModalOpen(true)}
                  aria-label="Open update details"
                  className="text-[10px] underline text-[#FAF8F4]/80 cursor-pointer"
                >
                  Details
                </button>
              </div>
              <button
                type="button"
                onClick={() => void handleInstallNow()}
                className="w-full rounded bg-[#C89342] px-3 py-1.5 text-xs font-semibold text-[#143326] hover:bg-[#d8a352] cursor-pointer"
              >
                Install Update Now
              </button>
            </div>
          )}
        </div>
      )}

      {/* Update Notice / Progress / Check Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${appDisplayName} Update`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 px-4 py-6"
        >
          <div className="w-full max-w-md rounded-lg border border-[#143326]/20 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2 text-[#143326]">
                <Sparkles className="h-5 w-5 text-[#C89342]" aria-hidden="true" />
                <div>
                  <h2 className="font-display text-lg font-semibold text-[#143326]">
                    {isDownloadedReady
                      ? 'Update Ready to Install'
                      : updateAvailable
                        ? 'App Update Available'
                        : `${appDisplayName} Updates`}
                  </h2>
                  <p className="font-mono-num text-[11px] text-slate-500">
                    Installed: v{installed.versionName} (build {installed.versionCode})
                  </p>
                </div>
              </div>

              {(!latestRelease?.mandatory || !updateAvailable) && (
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  aria-label="Close update notice"
                  className="rounded p-1 text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {checking && (
              <div className="mt-5 flex items-center gap-2.5 rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700">
                <RefreshCw className="h-4 w-4 animate-spin text-[#143326]" />
                <span>Checking for latest {appDisplayName} release...</span>
              </div>
            )}

            {statusError && (
              <p
                role="alert"
                className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
              >
                {statusError}
              </p>
            )}

            {permissionNotice && (
              <div className="mt-4 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                <p className="flex items-center gap-1.5 font-semibold">
                  <ShieldAlert className="h-4 w-4 text-amber-700" />
                  Allow App Updates Permission
                </p>
                <p className="mt-1 leading-relaxed">
                  Enable <strong>Allow from this source</strong> in the Android Settings screen that opened, then return here and tap <strong>Install Update</strong>.
                </p>
              </div>
            )}

            {!checking && isDownloadedReady && (
              <div className="mt-4 space-y-4">
                <div className="rounded-md border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-950">
                  <p className="font-semibold">
                    Version {downloadState.targetVersionName || latestRelease?.versionName} downloaded in background
                  </p>
                  <p className="mt-1 text-emerald-900/80">
                    Your orders, saved remedies, and settings stay intact during the update.
                  </p>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => void handleInstallNow()}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md bg-[#143326] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1B4332] cursor-pointer"
                  >
                    <Download className="h-4 w-4" />
                    Install Update Now
                  </button>
                  {!latestRelease?.mandatory && (
                    <button
                      type="button"
                      onClick={() => setModalOpen(false)}
                      className="rounded-md border border-slate-300 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Later
                    </button>
                  )}
                </div>
              </div>
            )}

            {!checking && !isDownloadedReady && isDownloading && (
              <div className="mt-4 space-y-4">
                <div className="rounded-md border border-[#143326]/15 bg-[#FAF8F4] p-4">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#143326]">
                    <span>
                      Downloading v{downloadState.targetVersionName || latestRelease?.versionName}
                    </span>
                    <span className="font-mono-num">{downloadState.progress}%</span>
                  </div>
                  <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#143326]/15">
                    <div
                      className="h-full bg-[#143326] transition-all duration-300"
                      style={{ width: `${Math.max(6, downloadState.progress)}%` }}
                    />
                  </div>
                  <p className="mt-2 text-[11px] text-slate-600">
                    The download runs in the background — you can hide this window and keep using the app.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Minimize2 className="h-3.5 w-3.5" />
                  Continue Downloading in Background
                </button>
              </div>
            )}

            {!checking && !isDownloadedReady && !isDownloading && updateAvailable && latestRelease && (
              <div className="mt-4 space-y-4">
                <div className="rounded-md border border-[#143326]/15 bg-[#FAF8F4] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-num text-xs font-semibold text-[#143326]">
                      New Version: v{latestRelease.versionName} (build {latestRelease.versionCode})
                    </span>
                    {latestRelease.fileSizeBytes ? (
                      <span className="font-mono-num text-[11px] text-slate-500">
                        {formatBytesCompact(latestRelease.fileSizeBytes)}
                      </span>
                    ) : null}
                  </div>
                  {latestRelease.releaseNotes && (
                    <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-slate-700">
                      {latestRelease.releaseNotes}
                    </p>
                  )}
                </div>

                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => void handleStartDownload()}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-[#143326] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1B4332] cursor-pointer"
                  >
                    {isNative ? (
                      <>
                        <Download className="h-4 w-4" />
                        Download Update in Background
                      </>
                    ) : (
                      <>
                        <ExternalLink className="h-4 w-4" />
                        Download Latest Android APK
                      </>
                    )}
                  </button>

                  {!latestRelease.mandatory && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={handleSkipVersion}
                        className="flex-1 rounded-md border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Skip This Version
                      </button>
                      <button
                        type="button"
                        onClick={() => setModalOpen(false)}
                        className="flex-1 rounded-md border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                      >
                        Remind Later
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {!checking && !isDownloadedReady && !isDownloading && !updateAvailable && manualMode && (
              <div className="mt-4 space-y-4">
                <div className="flex items-start gap-2.5 rounded-md border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-950">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                  <div>
                    <p className="font-semibold">You are on the latest version</p>
                    <p className="mt-0.5 text-emerald-900/80">
                      {appDisplayName} v{installed.versionName} (build {installed.versionCode}) is up to date.
                    </p>
                  </div>
                </div>

                {latestRelease?.apkUrl && !isNative && (
                  <a
                    href={latestRelease.apkUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-[#143326]/25 px-4 py-2 text-xs font-semibold text-[#143326] hover:bg-[#143326]/5"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Download Android APK (v{latestRelease.versionName})
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => void runCheck({ manual: true })}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Check Again
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
