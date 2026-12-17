export interface CapLocalNotificationsPlugin {
  checkPermissions(): Promise<{ display: string }>;
  requestPermissions(): Promise<{ display: string }>;
  createChannel(channel: Record<string, unknown>): Promise<void>;
  schedule(options: { notifications: Record<string, unknown>[] }): Promise<void>;
  addListener(event: string, cb: (data: any) => void): Promise<unknown>;
}

export interface CapPushNotificationsPlugin {
  requestPermissions(): Promise<{ receive: string }>;
  register(): Promise<void>;
  addListener(event: string, cb: (data: any) => void): Promise<unknown>;
}

export interface CapStatusBarPlugin {
  setBackgroundColor(options: { color: string }): Promise<void>;
  setStyle(options: { style: string }): Promise<void>;
}

export interface CapAppPlugin {
  addListener(event: string, cb: (data: any) => void): Promise<unknown>;
  minimizeApp(): Promise<void>;
}

interface CapacitorGlobal {
  isNativePlatform?: () => boolean;
  Plugins?: {
    LocalNotifications?: CapLocalNotificationsPlugin;
    PushNotifications?: CapPushNotificationsPlugin;
    StatusBar?: CapStatusBarPlugin;
    App?: CapAppPlugin;
  };
}

function cap(): CapacitorGlobal | undefined {
  return (globalThis as { Capacitor?: CapacitorGlobal }).Capacitor;
}

export function isNativeMobile(): boolean {
  return Boolean(cap()?.isNativePlatform?.());
}

export function nativePlugins() {
  return cap()?.Plugins;
}
