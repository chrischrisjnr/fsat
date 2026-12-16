// The native shell (Capacitor, iOS + Android). Everything here is a no-op in a
// plain browser, and every plugin is imported lazily so the web bundle stays lean.
import { Capacitor } from '@capacitor/core';

export const isNative = Capacitor.isNativePlatform();
export const platform = Capacitor.getPlatform(); // 'ios' | 'android' | 'web'

/** iOS drops an idle app's audio session; hold it open with silence during a walk. */
export const holdsAudioSession = platform === 'ios';

/** A short double pulse on arrival. Taptic engine on iOS, vibrator elsewhere. */
export async function arrivalHaptic() {
  if (isNative) {
    const { Haptics, NotificationType } = await import('@capacitor/haptics');
    return Haptics.notification({ type: NotificationType.Success }).catch(() => {});
  }
  navigator.vibrate?.([120, 60, 120]);
}

/** Keep the screen on while walking. Native: KeepAwake; web: Screen Wake Lock. */
export function createScreenLock() {
  let sentinel = null;
  return {
    async acquire() {
      if (isNative) {
        const { KeepAwake } = await import('@capacitor-community/keep-awake');
        return KeepAwake.keepAwake().catch(() => {});
      }
      if (!('wakeLock' in navigator) || sentinel) return;
      try {
        sentinel = await navigator.wakeLock.request('screen');
        sentinel.addEventListener('release', () => (sentinel = null));
      } catch {
        /* denied / low battery: not critical */
      }
    },
    async release() {
      if (isNative) {
        const { KeepAwake } = await import('@capacitor-community/keep-awake');
        return KeepAwake.allowSleep().catch(() => {});
      }
      sentinel?.release().catch(() => {});
      sentinel = null;
    },
  };
}

/** Android 13+ needs notification permission for the "guiding you" foreground-service notice. */
export async function ensureNotificationPermission() {
  if (platform !== 'android') return;
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  const { display } = await LocalNotifications.checkPermissions();
  if (display !== 'granted') await LocalNotifications.requestPermissions().catch(() => {});
}

/**
 * One-time native chrome setup: status bar to match the paper header, splash
 * screen away once the first view has painted, hardware back button on Android.
 */
export async function initShell({ onBack }) {
  if (!isNative) return;
  document.documentElement.classList.add('is-native', `is-${platform}`);
  const [{ StatusBar, Style }, { SplashScreen }, { App }] = await Promise.all([
    import('@capacitor/status-bar'),
    import('@capacitor/splash-screen'),
    import('@capacitor/app'),
  ]);
  StatusBar.setStyle({ style: Style.Light }).catch(() => {}); // dark text on paper
  if (platform === 'android') StatusBar.setBackgroundColor({ color: '#f6f4ef' }).catch(() => {});
  App.addListener('backButton', ({ canGoBack }) => {
    if (!onBack(canGoBack)) App.minimizeApp(); // at the root: leave the tour running in the background
  });
  requestAnimationFrame(() => SplashScreen.hide({ fadeOutDuration: 200 }).catch(() => {}));
}

/** Open the OS settings page for this app (after location permission was denied). */
export async function openAppSettings() {
  const { BackgroundGeolocation } = await import('./geolocation.js');
  return BackgroundGeolocation.openSettings();
}
