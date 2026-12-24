import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { isNativeAndroid } from './native';
import { cachedBlob, downloadMedia, removeMedia } from './mediaCache';
import type { AudioTrack } from '../types/audio';

export interface PlayerState {
  id?: string;
  playing?: boolean;
  buffering?: boolean;
  position?: number;
  duration?: number;
}

interface PlayerPlugin {
  play(options: {
    items: { id: string; url: string; title: string; artist: string }[];
    index: number;
    position: number;
    rate: number;
  }): Promise<void>;
  resume(): Promise<void>;
  pause(): Promise<void>;
  seek(options: { position: number }): Promise<void>;
  setRate(options: { rate: number }): Promise<void>;
  sleepAfter(options: { seconds: number }): Promise<void>;
  getState(): Promise<PlayerState>;
  download(options: { id: string; url: string }): Promise<void>;
  listDownloads(): Promise<{ ids: string[] }>;
  deleteDownload(options: { id: string }): Promise<void>;
  addListener(event: 'state', handler: (state: PlayerState) => void): Promise<PluginListenerHandle>;
  addListener(event: 'error', handler: (error: { code: string }) => void): Promise<PluginListenerHandle>;
  addListener(
    event: 'download',
    handler: (progress: { id: string; percent: number }) => void,
  ): Promise<PluginListenerHandle>;
}

/** android/app/src/main/java/app/sakina/quran/PlayerPlugin.java */
export const Player = registerPlugin<PlayerPlugin>('Player');

const WEB_CACHE = 'sakina-audio-cache';

export async function saveTrack(track: AudioTrack): Promise<void> {
  if (isNativeAndroid()) {
    await Player.download({ id: track.id, url: track.audioUrl });
    return;
  }
  const { failed } = await downloadMedia(WEB_CACHE, [track.audioUrl]);
  if (failed > 0) throw new Error('Download failed');
}

export async function deleteSavedTrack(track: AudioTrack): Promise<void> {
  if (isNativeAndroid()) await Player.deleteDownload({ id: track.id });
  else await removeMedia(WEB_CACHE, [track.audioUrl]);
}

/** Browsers only: Android resolves saved files itself. */
export const savedTrackBlob = (track: AudioTrack) => cachedBlob(WEB_CACHE, track.audioUrl);
