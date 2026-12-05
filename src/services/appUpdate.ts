import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';

export interface AppVersionInfo {
  versionCode: number;
  versionName?: string;
  downloadUrl?: string;
  releaseUrl?: string;
  releaseNotes?: string;
}

export function isNewerVersion(localVersionCode: number, remoteVersionCode: number): boolean {
  return Number.isFinite(localVersionCode)
    && Number.isFinite(remoteVersionCode)
    && remoteVersionCode > localVersionCode;
}

export async function checkForApkUpdate(): Promise<{ local: AppVersionInfo; remote: AppVersionInfo } | null> {
  if (!Capacitor.isNativePlatform()) return null;

  const localInfo = await App.getInfo();
  const localVersionCode = Number.parseInt(localInfo.build, 10);
  if (!Number.isFinite(localVersionCode)) return null;

  const response = await fetch(`${import.meta.env.BASE_URL}app-version.json`, {
    cache: 'no-store',
  });
  if (!response.ok) throw new Error(`Metadata versi gagal dimuat (${response.status})`);

  const remote = await response.json() as Partial<AppVersionInfo>;
  const remoteVersionCode = Number(remote.versionCode);
  if (!Number.isFinite(remoteVersionCode)) throw new Error('Metadata versi tidak valid');

  const remoteInfo: AppVersionInfo = {
    versionCode: remoteVersionCode,
    versionName: typeof remote.versionName === 'string' ? remote.versionName : undefined,
    downloadUrl: typeof remote.downloadUrl === 'string' ? remote.downloadUrl : undefined,
    releaseUrl: typeof remote.releaseUrl === 'string' ? remote.releaseUrl : undefined,
    releaseNotes: typeof remote.releaseNotes === 'string' ? remote.releaseNotes : undefined,
  };

  if (!isNewerVersion(localVersionCode, remoteVersionCode)) return null;

  return {
    local: {
      versionCode: localVersionCode,
      versionName: localInfo.version,
    },
    remote: remoteInfo,
  };
}

export function openApkDownload(info: AppVersionInfo): void {
  const url = info.downloadUrl || info.releaseUrl;
  if (!url) return;
  window.open(url, '_blank', 'noopener,noreferrer');
}
