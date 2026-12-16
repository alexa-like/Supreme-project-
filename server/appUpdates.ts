import type {
  AppReleaseInfo,
  AppTarget,
  AppUpdateCheckResponse,
  AppUpdatesConfig,
} from '../src/types/domain';
import { store } from './store';

interface GithubAsset {
  name?: string;
  browser_download_url?: string;
  size?: number;
}

interface GithubRelease {
  tag_name?: string;
  name?: string;
  body?: string;
  draft?: boolean;
  prerelease?: boolean;
  published_at?: string;
  assets?: GithubAsset[];
}

interface CachedGithubReleases {
  repo: string;
  fetchedAt: number;
  customer: AppReleaseInfo | null;
  admin: AppReleaseInfo | null;
}

const CACHE_TTL_MS = 2 * 60 * 1000;
let githubCache: CachedGithubReleases | null = null;

export function isValidGithubRepo(repo: string): boolean {
  return /^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/.test(repo.trim());
}

export function isSafeApkUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function parseVersionFromTag(tag: string, body = ''): { versionCode: number; versionName: string } {
  const bodyCodeMatch = body.match(/versionCode[:\s=]+(\d+)/i);
  const tagDigitsMatch = tag.match(/(\d+)\s*$/);
  const versionMatch = tag.match(/v?(\d+\.\d+\.\d+)/i);

  const versionCode = bodyCodeMatch
    ? Math.max(1, Number(bodyCodeMatch[1]))
    : tagDigitsMatch
      ? Math.max(1, Number(tagDigitsMatch[1]))
      : 1;

  const versionName = versionMatch ? versionMatch[1] : `1.0.${versionCode}`;
  return { versionCode, versionName };
}

function extractReleaseByTarget(
  releases: GithubRelease[],
  target: AppTarget
): AppReleaseInfo | null {
  for (const rel of releases) {
    if (rel.draft) continue;
    const tag = String(rel.tag_name ?? '').trim();
    const assets = Array.isArray(rel.assets) ? rel.assets : [];
    const apkAssets = assets.filter(
      (a) =>
        typeof a.name === 'string' &&
        a.name.toLowerCase().endsWith('.apk') &&
        typeof a.browser_download_url === 'string' &&
        isSafeApkUrl(a.browser_download_url)
    );
    if (apkAssets.length === 0) continue;

    let matchedAsset: GithubAsset | undefined;
    if (target === 'admin') {
      if (tag.toLowerCase().startsWith('admin-')) {
        matchedAsset =
          apkAssets.find((a) => a.name?.toLowerCase().includes('admin')) ?? apkAssets[0];
      } else {
        matchedAsset = apkAssets.find((a) => a.name?.toLowerCase().includes('admin'));
      }
    } else {
      if (tag.toLowerCase().startsWith('admin-')) continue;
      matchedAsset =
        apkAssets.find((a) => a.name?.toLowerCase().includes('customer')) ??
        apkAssets.find((a) => !a.name?.toLowerCase().includes('admin'));
    }

    if (!matchedAsset?.browser_download_url) continue;

    const { versionCode, versionName } = parseVersionFromTag(tag, rel.body ?? '');
    const cleanNotes = String(rel.body ?? '')
      .replace(/<!--[\s\S]*?-->/g, '')
      .trim()
      .slice(0, 800);

    return {
      target,
      versionCode,
      versionName,
      apkUrl: matchedAsset.browser_download_url,
      releaseNotes:
        cleanNotes ||
        (target === 'admin'
          ? `Supreme Admin v${versionName} operations update.`
          : `Supreme Talented v${versionName} storefront update.`),
      mandatory: false,
      publishedAt: rel.published_at || new Date().toISOString(),
      fileSizeBytes: typeof matchedAsset.size === 'number' ? matchedAsset.size : undefined,
      source: 'github_releases',
      tagName: tag,
    };
  }
  return null;
}

export async function fetchGithubReleasesCached(
  repo: string,
  forceRefresh = false
): Promise<{ customer: AppReleaseInfo | null; admin: AppReleaseInfo | null }> {
  const cleanRepo = repo.trim();
  if (!isValidGithubRepo(cleanRepo)) {
    return { customer: null, admin: null };
  }

  if (
    !forceRefresh &&
    githubCache &&
    githubCache.repo === cleanRepo &&
    Date.now() - githubCache.fetchedAt < CACHE_TTL_MS
  ) {
    return { customer: githubCache.customer, admin: githubCache.admin };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'Supreme-Talented-App-Updater',
    };
    const token = process.env.GITHUB_TOKEN?.trim();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const res = await fetch(
      `https://api.github.com/repos/${cleanRepo}/releases?per_page=20`,
      { headers, signal: controller.signal }
    );
    if (!res.ok) {
      return githubCache && githubCache.repo === cleanRepo
        ? { customer: githubCache.customer, admin: githubCache.admin }
        : { customer: null, admin: null };
    }

    const data = (await res.json()) as GithubRelease[];
    if (!Array.isArray(data)) {
      return { customer: null, admin: null };
    }

    const customer = extractReleaseByTarget(data, 'customer');
    const admin = extractReleaseByTarget(data, 'admin');

    githubCache = {
      repo: cleanRepo,
      fetchedAt: Date.now(),
      customer,
      admin,
    };

    return { customer, admin };
  } catch {
    return githubCache && githubCache.repo === cleanRepo
      ? { customer: githubCache.customer, admin: githubCache.admin }
      : { customer: null, admin: null };
  } finally {
    clearTimeout(timer);
  }
}

function pickBestRelease(
  manual: AppReleaseInfo,
  github: AppReleaseInfo | null
): AppReleaseInfo | null {
  const manualHasApk = isSafeApkUrl(manual.apkUrl);
  if (github && (!manualHasApk || github.versionCode > manual.versionCode)) {
    return {
      ...github,
      mandatory: manual.mandatory && github.versionCode === manual.versionCode ? true : github.mandatory,
    };
  }
  if (manualHasApk) {
    return { ...manual, source: 'manual' };
  }
  return github ?? null;
}

export async function resolveEffectiveUpdatesConfig(
  forceRefresh = false
): Promise<AppUpdatesConfig> {
  const saved = await store.getAppUpdatesConfig();
  if (!saved.autoSyncGithub || !isValidGithubRepo(saved.githubRepo)) {
    return saved;
  }

  const gh = await fetchGithubReleasesCached(saved.githubRepo, forceRefresh);
  return {
    ...saved,
    customer: pickBestRelease(saved.customer, gh.customer) ?? saved.customer,
    admin: pickBestRelease(saved.admin, gh.admin) ?? saved.admin,
  };
}

export async function checkAppUpdateForTarget(opts: {
  target: AppTarget;
  currentVersionCode: number;
  forceRefresh?: boolean;
}): Promise<AppUpdateCheckResponse> {
  const effective = await resolveEffectiveUpdatesConfig(opts.forceRefresh);
  const candidate = effective[opts.target];
  const hasApk = Boolean(candidate && isSafeApkUrl(candidate.apkUrl));
  const latest = hasApk ? candidate : null;
  const updateAvailable = Boolean(
    latest && latest.versionCode > Math.max(0, Math.floor(opts.currentVersionCode))
  );

  return {
    target: opts.target,
    currentVersionCode: opts.currentVersionCode,
    updateAvailable,
    latest,
    checkedAt: new Date().toISOString(),
  };
}
