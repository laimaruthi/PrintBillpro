export const APP_VERSION = "1.2.0";
export const DEFAULT_GITHUB_REPO = "laimaruthi/PrintBillpro";
const STORAGE_KEY = "pbp_updater_settings_v1";

export interface UpdaterSettings {
  githubRepo: string;
  autoCheckOnLaunch: boolean;
  lastCheckedAt: string | null;
}

export interface GitHubReleaseAsset {
  name: string;
  browser_download_url: string;
  size: number;
}

export interface UpdateCheckResult {
  status: "up_to_date" | "update_available" | "error";
  currentVersion: string;
  latestVersion?: string;
  releaseName?: string;
  releaseNotes?: string;
  publishedAt?: string;
  htmlUrl?: string;
  installerAsset?: GitHubReleaseAsset | null;
  errorMessage?: string;
}

export function loadUpdaterSettings(): UpdaterSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { githubRepo: DEFAULT_GITHUB_REPO, autoCheckOnLaunch: false, lastCheckedAt: null };
    }
    const parsed = JSON.parse(raw) as Partial<UpdaterSettings>;
    return {
      githubRepo: (parsed.githubRepo || DEFAULT_GITHUB_REPO).trim(),
      autoCheckOnLaunch: Boolean(parsed.autoCheckOnLaunch),
      lastCheckedAt: parsed.lastCheckedAt ?? null,
    };
  } catch {
    return { githubRepo: DEFAULT_GITHUB_REPO, autoCheckOnLaunch: false, lastCheckedAt: null };
  }
}

export function saveUpdaterSettings(settings: UpdaterSettings): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}

export function compareSemver(current: string, latest: string): number {
  const clean = (v: string) =>
    v
      .trim()
      .replace(/^v/i, "")
      .split("-")[0]!
      .split(".")
      .map((n) => parseInt(n, 10) || 0);
  const a = clean(current);
  const b = clean(latest);
  const len = Math.max(a.length, b.length, 3);
  for (let i = 0; i < len; i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (y > x) return 1; // latest is newer
    if (y < x) return -1;
  }
  return 0;
}

export function normalizeRepoSlug(raw: string): string | null {
  const trimmed = raw
    .trim()
    .replace(/^https?:\/\/github\.com\//i, "")
    .replace(/\.git$/i, "")
    .replace(/^\/+|\/+$/g, "");
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(trimmed)) return null;
  return trimmed;
}

export async function checkGitHubRelease(rawRepo: string): Promise<UpdateCheckResult> {
  const repo = normalizeRepoSlug(rawRepo);
  if (!repo) {
    return {
      status: "error",
      currentVersion: APP_VERSION,
      errorMessage: "Enter a valid GitHub repo in owner/repo format (e.g. laimaruthi/printbill-pro).",
    };
  }

  try {
    const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
      headers: { Accept: "application/vnd.github+json" },
    });

    if (res.status === 404) {
      return {
        status: "error",
        currentVersion: APP_VERSION,
        errorMessage: `No published release found for "${repo}" (or repo is private). Publish a Release tag like v1.0.1 on GitHub first.`,
      };
    }
    if (res.status === 403) {
      return {
        status: "error",
        currentVersion: APP_VERSION,
        errorMessage: "GitHub API rate limit reached. Try again in a few minutes.",
      };
    }
    if (!res.ok) {
      return {
        status: "error",
        currentVersion: APP_VERSION,
        errorMessage: `GitHub returned HTTP ${res.status}.`,
      };
    }

    const data = (await res.json()) as {
      tag_name?: string;
      name?: string;
      body?: string;
      published_at?: string;
      html_url?: string;
      assets?: GitHubReleaseAsset[];
    };

    const latestVersion = (data.tag_name ?? "").replace(/^v/i, "") || APP_VERSION;
    const assets = Array.isArray(data.assets) ? data.assets : [];
    const installerAsset =
      assets.find((a) => /\.(exe|msi)$/i.test(a.name)) ?? assets[0] ?? null;

    const isNewer = compareSemver(APP_VERSION, latestVersion) > 0;
    return {
      status: isNewer ? "update_available" : "up_to_date",
      currentVersion: APP_VERSION,
      latestVersion,
      releaseName: data.name || `v${latestVersion}`,
      releaseNotes: data.body || "Bug fixes and improvements.",
      publishedAt: data.published_at,
      htmlUrl: data.html_url,
      installerAsset,
    };
  } catch (err) {
    return {
      status: "error",
      currentVersion: APP_VERSION,
      errorMessage: `Unable to reach GitHub (offline or blocked). ${err instanceof Error ? err.message : ""}`.trim(),
    };
  }
}
