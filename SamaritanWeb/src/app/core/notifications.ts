import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Api } from './api';
import { Auth } from './auth';
import { isNativeMobile, nativePlugins } from './native-bridge';

export interface AppNotification {
  id: number;
  userId: string;
  title: string;
  body: string;
  isRead: boolean;
  sentAt: string;
}

export type PermissionState = 'granted' | 'denied' | 'prompt' | 'unsupported';

const ANDROID_CHANNEL_ID = 'samaritan_alerts';
const RECORD_SEPARATOR = '\u001e';

function parseRequestId(title: string): number | null {
  const match = title.match(/^\s*(\d+)\s*:/);
  return match ? Number(match[1]) : null;
}

@Injectable({ providedIn: 'root' })
export class NotificationsService {
  private readonly api = inject(Api);
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);

  readonly items = signal<AppNotification[]>([]);
  readonly unreadCount = computed(() => this.items().filter(n => !n.isRead).length);
  readonly permission = signal<PermissionState>('prompt');
  readonly connected = signal(false);
  readonly isNative = isNativeMobile();
  readonly pushToken = signal<string | null>(null);
  readonly loading = signal(false);

  private socket: WebSocket | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private seenIds = new Set<number>();
  private initializedBaseline = false;
  private listenersBound = false;
  private activeSession = 0;

  constructor() {
    void this.registerServiceWorker();
    void this.syncPermissionState();
    this.bindPlatformListeners();

    effect(() => {
      const token = this.auth.token();
      const base = this.api.baseUrl();
      void base;
      if (token) {
        void this.start();
      } else {
        this.stop();
      }
    });
  }

  private async registerServiceWorker(): Promise<void> {
    if (this.isNative || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    try {
      await navigator.serviceWorker.register('/sw.js');
    } catch {}
  }

  private bindPlatformListeners(): void {
    if (this.listenersBound) return;
    this.listenersBound = true;

    if (!this.isNative && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', event => {
        const msg = event.data as { type?: string; targetPath?: string; notificationId?: number } | undefined;
        if (msg?.type === 'OPEN_NOTIFICATION') {
          if (msg.notificationId) void this.markRead(msg.notificationId);
          if (msg.targetPath) void this.router.navigateByUrl(msg.targetPath);
        }
      });
    }

    if (!this.isNative) return;
    const plugins = nativePlugins();

    void plugins?.App?.addListener('backButton', ({ canGoBack }: { canGoBack: boolean }) => {
      if (canGoBack && this.router.url !== '/' && this.router.url !== '/login') {
        window.history.back();
      } else {
        void plugins.App?.minimizeApp();
      }
    });

    void plugins?.LocalNotifications?.addListener('localNotificationActionPerformed', action => {
      const extra = action?.notification?.extra as { notificationId?: number; requestId?: number } | undefined;
      if (extra?.notificationId) void this.markRead(extra.notificationId);
      if (extra?.requestId) void this.router.navigate(['/requests', extra.requestId]);
      else void this.router.navigate(['/notifications']);
    });

    void plugins?.PushNotifications?.addListener('registration', (token: { value: string }) => {
      this.pushToken.set(token.value);
    });
    void plugins?.PushNotifications?.addListener('pushNotificationReceived', (notification: { title?: string; body?: string }) => {
      void this.deliverSystemAlert({
        id: Date.now() % 2147483000,
        userId: this.auth.identity()?.id ?? '',
        title: notification.title ?? 'Samaritan Alert',
        body: notification.body ?? '',
        isRead: false,
        sentAt: new Date().toISOString(),
      });
    });
    void plugins?.PushNotifications?.addListener('pushNotificationActionPerformed', action => {
      const requestId = Number(action?.notification?.data?.requestId);
      if (requestId) void this.router.navigate(['/requests', requestId]);
      else void this.router.navigate(['/notifications']);
    });
  }

  async syncPermissionState(): Promise<PermissionState> {
    const localPlugin = nativePlugins()?.LocalNotifications;
    if (this.isNative && localPlugin) {
      try {
        const res = await localPlugin.checkPermissions();
        const state: PermissionState = res.display === 'granted' ? 'granted' : res.display === 'denied' ? 'denied' : 'prompt';
        this.permission.set(state);
        return state;
      } catch {
        this.permission.set('unsupported');
        return 'unsupported';
      }
    }
    if (typeof window === 'undefined' || !('Notification' in window)) {
      this.permission.set('unsupported');
      return 'unsupported';
    }
    const perm = Notification.permission;
    const state: PermissionState = perm === 'granted' ? 'granted' : perm === 'denied' ? 'denied' : 'prompt';
    this.permission.set(state);
    return state;
  }

  async requestPermission(): Promise<PermissionState> {
    const plugins = nativePlugins();
    if (this.isNative && plugins?.LocalNotifications) {
      try {
        await this.ensureAndroidChannel();
        const res = await plugins.LocalNotifications.requestPermissions();
        const state: PermissionState = res.display === 'granted' ? 'granted' : res.display === 'denied' ? 'denied' : 'prompt';
        this.permission.set(state);
        if (state === 'granted' && plugins.PushNotifications) {
          try {
            const pushPerm = await plugins.PushNotifications.requestPermissions();
            if (pushPerm.receive === 'granted') await plugins.PushNotifications.register();
          } catch {}
        }
        return state;
      } catch {
        this.permission.set('unsupported');
        return 'unsupported';
      }
    }
    if (typeof window === 'undefined' || !('Notification' in window)) {
      this.permission.set('unsupported');
      return 'unsupported';
    }
    const perm = await Notification.requestPermission();
    const state: PermissionState = perm === 'granted' ? 'granted' : perm === 'denied' ? 'denied' : 'prompt';
    this.permission.set(state);
    return state;
  }

  private async ensureAndroidChannel(): Promise<void> {
    const localPlugin = nativePlugins()?.LocalNotifications;
    if (!this.isNative || !localPlugin) return;
    try {
      await localPlugin.createChannel({
        id: ANDROID_CHANNEL_ID,
        name: 'Samaritan Care Alerts',
        description: 'Urgent blood donation requests, assignments, and escalations',
        importance: 5,
        visibility: 1,
        vibration: true,
        lights: true,
        lightColor: '#174c43',
      });
    } catch {}
  }

  private async start(): Promise<void> {
    this.stop();
    const session = ++this.activeSession;
    await this.ensureAndroidChannel();
    await this.syncPermissionState();

    if (this.isNative && this.permission() === 'prompt') {
      await this.requestPermission();
    }

    await this.refresh(false);
    if (session !== this.activeSession) return;
    this.initializedBaseline = true;

    this.connectSignalR(session);

    // Fallback mobile background sync every 30s if WebSocket is interrupted
    this.pollTimer = setInterval(() => {
      if (this.auth.token()) void this.refresh(true);
    }, 30000);
  }

  private connectSignalR(session: number): void {
    const token = this.auth.token();
    if (!token || session !== this.activeSession) return;

    const url = `${this.api.wsHubUrl('notifications')}?access_token=${encodeURIComponent(token)}`;
    try {
      const ws = new WebSocket(url);
      this.socket = ws;

      ws.onopen = () => {
        if (session !== this.activeSession) { ws.close(); return; }
        ws.send(JSON.stringify({ protocol: 'json', version: 1 }) + RECORD_SEPARATOR);
      };

      ws.onmessage = event => {
        if (session !== this.activeSession || typeof event.data !== 'string') return;
        const frames = event.data.split(RECORD_SEPARATOR).filter(Boolean);
        for (const frame of frames) {
          try {
            const msg = JSON.parse(frame);
            // Handshake response ({}) confirms live SignalR connection
            if (Object.keys(msg).length === 0) {
              this.connected.set(true);
              continue;
            }
            // Type 6 = Ping -> respond with Ping
            if (msg.type === 6) {
              ws.send(JSON.stringify({ type: 6 }) + RECORD_SEPARATOR);
              continue;
            }
            // Type 1 = Invocation
            if (msg.type === 1 && msg.target === 'ReceiveNotification' && Array.isArray(msg.arguments) && msg.arguments[0]) {
              this.ingest([msg.arguments[0] as AppNotification], true);
            }
          } catch {}
        }
      };

      ws.onerror = () => {
        this.connected.set(false);
      };

      ws.onclose = () => {
        this.connected.set(false);
        if (session === this.activeSession && this.auth.token()) {
          this.reconnectTimer = setTimeout(() => this.connectSignalR(session), 4000);
        }
      };
    } catch {
      this.connected.set(false);
    }
  }

  private stop(): void {
    this.activeSession++;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    if (this.socket) {
      const old = this.socket;
      this.socket = null;
      old.close();
    }
    this.connected.set(false);
    this.items.set([]);
    this.seenIds.clear();
    this.initializedBaseline = false;
  }

  async refresh(alertOnNew = false): Promise<void> {
    if (!this.auth.token()) return;
    this.loading.set(true);
    try {
      const list = await this.api.get<AppNotification[]>('Notification/me');
      this.ingest(list, alertOnNew && this.initializedBaseline);
    } catch {
      // ignore transient offline errors during background sync
    } finally {
      this.loading.set(false);
    }
  }

  private ingest(incoming: AppNotification[], triggerOsAlert: boolean): void {
    const fresh: AppNotification[] = [];
    for (const item of incoming) {
      if (!this.seenIds.has(item.id)) {
        this.seenIds.add(item.id);
        if (triggerOsAlert && !item.isRead) fresh.push(item);
      }
    }
    const merged = new Map<number, AppNotification>();
    for (const item of this.items()) merged.set(item.id, item);
    for (const item of incoming) merged.set(item.id, item);
    const ordered = [...merged.values()].sort((a, b) => b.id - a.id);
    this.items.set(ordered);

    for (const item of fresh) {
      void this.deliverSystemAlert(item);
    }
  }

  /**
   * Dispatches a real OS-level Android notification outside the app (status bar / shade / lock screen):
   * - Native Capacitor Android: LocalNotifications high-importance channel (heads-up + sound + vibrate)
   * - Android Chrome / Installed PWA: ServiceWorkerRegistration.showNotification() (native Android tray)
   * - Desktop fallback: Web Notification API
   */
  async deliverSystemAlert(item: AppNotification): Promise<boolean> {
    const requestId = parseRequestId(item.title);
    const localPlugin = nativePlugins()?.LocalNotifications;

    if (this.isNative && localPlugin) {
      if (this.permission() !== 'granted') return false;
      try {
        await this.ensureAndroidChannel();
        await localPlugin.schedule({
          notifications: [
            {
              id: (item.id || Date.now()) % 2147483000,
              title: item.title,
              body: item.body,
              channelId: ANDROID_CHANNEL_ID,
              extra: { notificationId: item.id, requestId },
            },
          ],
        });
        return true;
      } catch {
        return false;
      }
    }

    if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') {
      return false;
    }

    const options: NotificationOptions & { vibrate?: number[]; renotify?: boolean } = {
      body: item.body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: `samaritan-${item.id}`,
      renotify: true,
      vibrate: [200, 100, 200],
      data: { notificationId: item.id, requestId },
    };

    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.ready;
        if (reg) {
          await reg.showNotification(item.title, options);
          return true;
        }
      }
      const n = new Notification(item.title, options);
      n.onclick = () => {
        window.focus();
        if (requestId) void this.router.navigate(['/requests', requestId]);
        else void this.router.navigate(['/notifications']);
      };
      return true;
    } catch {
      return false;
    }
  }

  async sendTestAlert(title: string, body: string): Promise<void> {
    await this.api.post('Notification/test', { title, body });
  }

  async markRead(id: number): Promise<void> {
    this.items.update(list => list.map(n => (n.id === id ? { ...n, isRead: true } : n)));
    try {
      await this.api.put(`Notification/${id}/read`);
    } catch {}
  }

  async markAllRead(): Promise<void> {
    this.items.update(list => list.map(n => ({ ...n, isRead: true })));
    try {
      await this.api.put('Notification/read-all');
    } catch {}
  }
}
