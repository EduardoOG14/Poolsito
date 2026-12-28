import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

const GITHUB_OWNER = 'EduardoOG14';
const GITHUB_REPO = 'Poolsito';
const LATEST_RELEASE_API = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;

export type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'up-to-date'
  | 'available'
  | 'downloading'
  | 'installing'
  | 'permission-needed'
  | 'error';

export interface ReleaseInfo {
  tag: string;
  version: string;
  apkUrl: string | null;
  apkName: string | null;
  releaseUrl: string;
  notes: string;
}

export interface UpdaterState {
  status: UpdateStatus;
  currentVersion: string;
  latest: ReleaseInfo | null;
  progress: number; // 0..100
  message: string;
  isNativeAndroid: boolean;
}

interface NativeUpdaterPlugin {
  getVersion(): Promise<{ versionName: string; versionCode: number }>;
  canInstallPackages(): Promise<{ allowed: boolean }>;
  openInstallPermissionSettings(): Promise<void>;
  downloadAndInstall(options: {
    url: string;
    fileName: string;
  }): Promise<{ started: boolean; reason?: string }>;
  addListener(
    eventName: 'updateProgress',
    listener: (data: {
      stage: string;
      percent?: number;
      message?: string;
    }) => void,
  ): Promise<PluginListenerHandle>;
}

const NativeUpdater = registerPlugin<NativeUpdaterPlugin>('InAppUpdater');

function normalizeVersion(v: string): string {
  return v.trim().replace(/^v/i, '').split('-')[0];
}

export function compareVersions(remote: string, local: string): number {
  const rParts = normalizeVersion(remote).split('.').map((n) => parseInt(n, 10) || 0);
  const lParts = normalizeVersion(local).split('.').map((n) => parseInt(n, 10) || 0);
  const maxLen = Math.max(rParts.length, lParts.length, 3);
  for (let i = 0; i < maxLen; i++) {
    const a = rParts[i] ?? 0;
    const b = lParts[i] ?? 0;
    if (a > b) return 1;
    if (a < b) return -1;
  }
  return 0;
}

export class AppUpdater {
  private readonly isNativeAndroid: boolean;
  private readonly onChange: (state: UpdaterState) => void;
  private state: UpdaterState;
  private listenerHandle: PluginListenerHandle | null = null;
  private initialized = false;

  constructor(onChange: (state: UpdaterState) => void) {
    this.isNativeAndroid =
      Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
    this.onChange = onChange;
    this.state = {
      status: 'idle',
      currentVersion: __APP_VERSION__,
      latest: null,
      progress: 0,
      message: `Versión actual v${__APP_VERSION__}`,
      isNativeAndroid: this.isNativeAndroid,
    };
  }

  public getState(): UpdaterState {
    return this.state;
  }

  public async initAndAutoCheck(): Promise<void> {
    if (!this.initialized) {
      this.initialized = true;
      if (this.isNativeAndroid) {
        try {
          const info = await NativeUpdater.getVersion();
          this.state.currentVersion = normalizeVersion(info.versionName);
          this.state.message = `Versión actual v${this.state.currentVersion}`;
          this.emit();
        } catch {
          // Keep injected __APP_VERSION__ fallback
        }

        try {
          this.listenerHandle = await NativeUpdater.addListener(
            'updateProgress',
            (evt) => this.handleNativeProgress(evt),
          );
        } catch {
          // Ignore listener registration errors in web fallback
        }
      }
    }

    // Silent background check every time the game opens
    const hasUpdate = await this.checkForUpdates(true);
    if (hasUpdate && this.isNativeAndroid && this.state.latest?.apkUrl) {
      // Automatically download inside the app so the experience is as seamless as possible
      await this.installUpdate();
    }
  }

  public async checkForUpdates(silent = false): Promise<boolean> {
    if (this.state.status === 'checking' || this.state.status === 'downloading') {
      return false;
    }

    if (!silent) {
      this.setState({
        status: 'checking',
        progress: 0,
        message: 'Buscando actualizaciones…',
      });
    }

    try {
      const res = await fetch(LATEST_RELEASE_API, {
        headers: {
          Accept: 'application/vnd.github+json',
        },
        cache: 'no-store',
      });

      if (res.status === 404) {
        if (!silent) {
          this.setState({
            status: 'up-to-date',
            message: `Tienes la última versión (v${this.state.currentVersion})`,
          });
        }
        return false;
      }

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const json = (await res.json()) as {
        tag_name?: string;
        html_url?: string;
        body?: string;
        assets?: Array<{ name?: string; browser_download_url?: string }>;
      };

      const tag = json.tag_name?.trim();
      if (!tag) {
        if (!silent) {
          this.setState({
            status: 'up-to-date',
            message: `Tienes la última versión (v${this.state.currentVersion})`,
          });
        }
        return false;
      }

      const remoteVer = normalizeVersion(tag);
      const apkAsset = (json.assets ?? []).find(
        (a) => typeof a.name === 'string' && a.name.toLowerCase().endsWith('.apk'),
      );

      const release: ReleaseInfo = {
        tag,
        version: remoteVer,
        apkUrl: apkAsset?.browser_download_url ?? null,
        apkName: apkAsset?.name ?? `Poolsito-${tag}.apk`,
        releaseUrl:
          json.html_url ??
          `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`,
        notes: json.body ?? '',
      };

      if (compareVersions(remoteVer, this.state.currentVersion) > 0) {
        this.setState({
          status: 'available',
          latest: release,
          progress: 0,
          message: `Nueva versión ${tag} disponible`,
        });
        return true;
      }

      if (!silent) {
        this.setState({
          status: 'up-to-date',
          latest: release,
          progress: 0,
          message: `Estás al día (v${this.state.currentVersion})`,
        });
      }
      return false;
    } catch {
      if (!silent) {
        this.setState({
          status: 'error',
          progress: 0,
          message: 'No se pudo comprobar actualizaciones. Revisa tu conexión.',
        });
      }
      return false;
    }
  }

  public async installUpdate(): Promise<void> {
    const release = this.state.latest;
    if (!release) return;

    if (this.isNativeAndroid) {
      if (!release.apkUrl) {
        this.setState({
          status: 'error',
          message: `La release ${release.tag} aún no tiene APK adjunto.`,
        });
        return;
      }

      try {
        this.setState({
          status: 'downloading',
          progress: 0,
          message: `Descargando ${release.tag}… 0%`,
        });
        const res = await NativeUpdater.downloadAndInstall({
          url: release.apkUrl,
          fileName: release.apkName ?? `Poolsito-${release.tag}.apk`,
        });
        if (!res.started && res.reason === 'permission-needed') {
          this.setState({
            status: 'permission-needed',
            message: 'Activa "Instalar apps desconocidas" para actualizar dentro de la app.',
          });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error al descargar.';
        this.setState({ status: 'error', message: msg });
      }
      return;
    }

    // Web: clean in-app cache-busting reload (no leaving the tab!)
    const url = new URL(window.location.href);
    url.searchParams.set('v', release.tag);
    window.location.replace(url.toString());
  }

  public async openInstallPermission(): Promise<void> {
    if (!this.isNativeAndroid) return;
    try {
      await NativeUpdater.openInstallPermissionSettings();
      this.setState({
        status: 'available',
        message: `Permiso abierto. Vuelve y pulsa Actualizar (${this.state.latest?.tag ?? ''}).`,
      });
    } catch {
      this.setState({
        status: 'error',
        message: 'No se pudo abrir la configuración de permisos.',
      });
    }
  }

  private handleNativeProgress(evt: {
    stage: string;
    percent?: number;
    message?: string;
  }): void {
    const tag = this.state.latest?.tag ?? '';
    if (evt.stage === 'downloading') {
      const pct = typeof evt.percent === 'number' && evt.percent >= 0 ? evt.percent : 0;
      this.setState({
        status: 'downloading',
        progress: pct,
        message: `Descargando ${tag}… ${pct}%`,
      });
    } else if (evt.stage === 'installing') {
      this.setState({
        status: 'installing',
        progress: 100,
        message: `Listo. Confirma la actualización a ${tag}.`,
      });
    } else if (evt.stage === 'permission-needed') {
      this.setState({
        status: 'permission-needed',
        message: 'Activa "Instalar apps desconocidas" para actualizar dentro de la app.',
      });
    } else if (evt.stage === 'error') {
      this.setState({
        status: 'error',
        message: evt.message ?? 'Error al descargar la actualización.',
      });
    }
  }

  private setState(patch: Partial<UpdaterState>): void {
    this.state = { ...this.state, ...patch };
    this.emit();
  }

  private emit(): void {
    this.onChange({ ...this.state });
  }

  public destroy(): void {
    void this.listenerHandle?.remove();
  }
}
