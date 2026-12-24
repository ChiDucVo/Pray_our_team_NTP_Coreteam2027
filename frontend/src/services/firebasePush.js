const DEVICE_ID_KEY = 'pray_push_device_id_v1';
const LAST_FCM_TOKEN_KEY = 'pray_push_last_fcm_token_v1';
const PUSH_PUBLIC_CFG_CACHE_KEY = 'pray_push_public_cfg_v1';

export function getCachedPushPublicConfig(gasUrl = '') {
  try {
    const raw = window.localStorage.getItem(PUSH_PUBLIC_CFG_CACHE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw);
    const key = String(gasUrl || 'local').trim() || 'local';
    const entry = map && typeof map === 'object' ? map[key] : null;
    if (entry && entry.configured && entry.webConfig && entry.vapidKey) {
      return entry;
    }
  } catch {}
  return null;
}

export function setCachedPushPublicConfig(gasUrl = '', cfg = null) {
  try {
    const raw = window.localStorage.getItem(PUSH_PUBLIC_CFG_CACHE_KEY);
    const map = raw ? JSON.parse(raw) : {};
    const nextMap = map && typeof map === 'object' && !Array.isArray(map) ? map : {};
    const key = String(gasUrl || 'local').trim() || 'local';
    if (cfg && cfg.configured && cfg.webConfig && cfg.vapidKey) {
      nextMap[key] = {
        configured: true,
        serverReady: Boolean(cfg.serverReady),
        webConfig: cfg.webConfig,
        vapidKey: String(cfg.vapidKey),
      };
    } else {
      delete nextMap[key];
    }
    window.localStorage.setItem(PUSH_PUBLIC_CFG_CACHE_KEY, JSON.stringify(nextMap));
  } catch {}
}

export function getOrCreatePushDeviceId() {
  try {
    let existing = window.localStorage.getItem(DEVICE_ID_KEY);
    if (existing && existing.length >= 8) return existing;
    const generated =
      'dev_' +
      (window.crypto?.randomUUID?.() ||
        `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`);
    window.localStorage.setItem(DEVICE_ID_KEY, generated);
    return generated;
  } catch {
    return 'dev_mem_' + Date.now().toString(36);
  }
}

export function getStoredLastFcmToken() {
  try {
    return window.localStorage.getItem(LAST_FCM_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredLastFcmToken(token) {
  try {
    if (token) {
      window.localStorage.setItem(LAST_FCM_TOKEN_KEY, String(token));
    } else {
      window.localStorage.removeItem(LAST_FCM_TOKEN_KEY);
    }
  } catch {}
}

export function detectPushCapabilities() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      supported: false,
      iosNeedsHomeScreen: false,
      permission: 'unsupported',
      platform: 'desktop',
      browser: 'Unknown',
      userAgentShort: '',
      isPwa: false,
    };
  }

  const ua = String(navigator.userAgent || '');
  const isIos = /iPad|iPhone|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const isStandalone = Boolean(
    window.matchMedia?.('(display-mode: standalone)')?.matches || window.navigator?.standalone === true
  );
  const inAppBrowserBlocked = Boolean(
    !isStandalone && /FBAN|FBAV|Messenger|Zalo|Line\/|Instagram|; wv\)/i.test(ua)
  );

  const hasNotification = typeof Notification !== 'undefined';
  const hasSw = 'serviceWorker' in navigator;
  const hasPush = 'PushManager' in window;
  const iosNeedsHomeScreen = isIos && !isStandalone;
  const supported = Boolean(
    hasNotification && hasSw && hasPush && !iosNeedsHomeScreen && !inAppBrowserBlocked
  );

  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Microsoft Edge';
  else if (/SamsungBrowser\//i.test(ua)) browser = 'Samsung Internet';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Chrome\//i.test(ua) || /CriOS\//i.test(ua)) browser = isAndroid ? 'Chrome Android' : 'Chrome';
  else if (/Safari\//i.test(ua)) browser = isIos ? (isStandalone ? 'Safari PWA (iOS)' : 'Safari (iOS)') : 'Safari';

  const platform = isIos ? 'ios' : isAndroid ? 'android' : 'desktop';
  const permission = hasNotification ? Notification.permission : 'unsupported';
  const userAgentShort = `${platform.toUpperCase()} • ${browser}${isStandalone ? ' (PWA)' : ''}`;

  return {
    supported,
    iosNeedsHomeScreen,
    inAppBrowserBlocked,
    isIos,
    isAndroid,
    permission,
    platform,
    browser,
    userAgentShort,
    isPwa: isStandalone,
    hasSw,
    hasPush,
  };
}

export function getEnvFallbackWebPushConfig() {
  try {
    const env = import.meta?.env || {};
    if (
      env.VITE_FIREBASE_API_KEY &&
      env.VITE_FIREBASE_PROJECT_ID &&
      env.VITE_FIREBASE_MESSAGING_SENDER_ID &&
      env.VITE_FIREBASE_APP_ID &&
      env.VITE_FIREBASE_VAPID_KEY
    ) {
      return {
        configured: true,
        webConfig: {
          apiKey: env.VITE_FIREBASE_API_KEY,
          authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || `${env.VITE_FIREBASE_PROJECT_ID}.firebaseapp.com`,
          projectId: env.VITE_FIREBASE_PROJECT_ID,
          storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || `${env.VITE_FIREBASE_PROJECT_ID}.firebasestorage.app`,
          messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
          appId: env.VITE_FIREBASE_APP_ID,
        },
        vapidKey: env.VITE_FIREBASE_VAPID_KEY,
      };
    }
  } catch {}
  return { configured: false, webConfig: null, vapidKey: '' };
}

async function getReadyAppServiceWorkerRegistration() {
  if (!('serviceWorker' in navigator)) return null;
  let reg = await navigator.serviceWorker.getRegistration('./');
  if (!reg) {
    reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
  }
  const readyReg = await navigator.serviceWorker.ready;
  return readyReg || reg;
}

async function getFirebaseMessagingInstance(webConfig) {
  if (!webConfig || !webConfig.apiKey || !webConfig.projectId || !webConfig.appId || !webConfig.messagingSenderId) {
    return null;
  }
  const [{ initializeApp, getApps, getApp }, messagingMod] = await Promise.all([
    import('firebase/app'),
    import('firebase/messaging'),
  ]);
  const supported = await messagingMod.isSupported().catch(() => false);
  if (!supported) return null;

  const appName = `pray_push_${webConfig.projectId}`;
  const existing = getApps().find((a) => a.name === appName);
  const app = existing ? getApp(appName) : initializeApp(webConfig, appName);
  const messaging = messagingMod.getMessaging(app);
  return { messaging, messagingMod };
}

/**
 * Silently refreshes existing registration ONLY when Notification.permission === 'granted'.
 * Never prompts OS permission on page load.
 */
export async function getExistingPushTokenSilently({ webConfig, vapidKey }) {
  const caps = detectPushCapabilities();
  if (!caps.supported || caps.permission !== 'granted') return null;
  if (!webConfig || !vapidKey) return null;

  const fb = await getFirebaseMessagingInstance(webConfig);
  if (!fb) return null;
  const swReg = await getReadyAppServiceWorkerRegistration();
  if (!swReg) return null;

  const token = await fb.messagingMod.getToken(fb.messaging, {
    vapidKey,
    serviceWorkerRegistration: swReg,
  });
  if (token) {
    setStoredLastFcmToken(token);
  }
  return token || null;
}

/**
 * Explicitly triggered only by user click in Notification Settings UI.
 */
export async function requestPermissionAndSubscribePush({ webConfig, vapidKey }) {
  const caps = detectPushCapabilities();
  if (caps.iosNeedsHomeScreen) {
    throw new Error(
      'Trên iPhone/iPad, bạn cần bấm Chia sẻ (Share) -> Thêm vào Màn hình chính (Add to Home Screen), sau đó mở ứng dụng từ biểu tượng ngoài màn hình để bật thông báo.'
    );
  }
  if (caps.inAppBrowserBlocked) {
    throw new Error(
      'Bạn đang mở link trong trình duyệt nhúng (Zalo/Messenger/Facebook). Hãy bấm menu (⋮) chọn Mở bằng Chrome / Samsung Internet để bật thông báo.'
    );
  }
  if (!caps.supported) {
    throw new Error('Trình duyệt này chưa hỗ trợ Web Push Notification.');
  }
  if (!webConfig || !vapidKey) {
    throw new Error('Hệ thống chưa cấu hình Firebase Web Push (VAPID / Web Config).');
  }

  let permission = Notification.permission;
  if (permission === 'default') {
    permission = await Notification.requestPermission();
  }
  if (permission === 'denied') {
    throw new Error(
      'Trình duyệt đang chặn thông báo. Hãy vào Cài đặt trang web (biểu tượng ổ khóa trên thanh địa chỉ) và chuyển Quyền Thông báo sang Cho phép.'
    );
  }
  if (permission !== 'granted') {
    throw new Error('Bạn chưa cấp quyền nhận thông báo.');
  }

  const swReg = await getReadyAppServiceWorkerRegistration();
  if (!swReg) {
    throw new Error('Service Worker chưa sẵn sàng trên trình duyệt này.');
  }

  const fb = await getFirebaseMessagingInstance(webConfig);
  if (!fb) {
    throw new Error('Firebase Messaging không được hỗ trợ trên môi trường trình duyệt này.');
  }

  let fcmToken = '';
  try {
    fcmToken = await fb.messagingMod.getToken(fb.messaging, {
      vapidKey,
      serviceWorkerRegistration: swReg,
    });
  } catch (err) {
    const rawMsg = String(err?.message || err || '');
    if (/push service not available|messaging\/unsupported-browser|AbortError/i.test(rawMsg)) {
      throw new Error(
        'Trình duyệt hiện tại không có dịch vụ Web Push (ví dụ trình duyệt nhúng WebView hoặc tab Ẩn danh). Hãy mở bằng Chrome/Edge/Safari PWA chính thức để nhận thông báo.'
      );
    }
    if (/messaging\/permission-blocked|NotAllowedError/i.test(rawMsg)) {
      throw new Error(
        'Quyền thông báo đang bị chặn trên trình duyệt. Hãy bật lại quyền Thông báo trong cài đặt trang web.'
      );
    }
    throw new Error('Không thể kết nối Firebase Push: ' + rawMsg);
  }
  if (!fcmToken) {
    throw new Error('Không lấy được mã đăng ký thiết bị từ Firebase Cloud Messaging.');
  }

  setStoredLastFcmToken(fcmToken);
  return {
    fcmToken,
    deviceId: getOrCreatePushDeviceId(),
    platform: caps.platform,
    browser: caps.browser,
    userAgentShort: caps.userAgentShort,
    isPwa: caps.isPwa,
    permissionState: permission,
  };
}

export async function revokePushOnCurrentDevice({ webConfig } = {}) {
  const deviceId = getOrCreatePushDeviceId();
  const prevToken = getStoredLastFcmToken();
  try {
    if (webConfig && Notification?.permission === 'granted') {
      const fb = await getFirebaseMessagingInstance(webConfig);
      if (fb) {
        await fb.messagingMod.deleteToken(fb.messaging).catch(() => {});
      }
    }
  } catch {}
  setStoredLastFcmToken('');
  return { deviceId, fcmToken: prevToken };
}

export async function syncAppBadge(unreadCount) {
  try {
    if (typeof navigator === 'undefined') return;
    const count = Math.max(0, Number(unreadCount || 0));
    if (count > 0 && typeof navigator.setAppBadge === 'function') {
      await navigator.setAppBadge(count);
    } else if (count === 0 && typeof navigator.clearAppBadge === 'function') {
      await navigator.clearAppBadge();
    }
  } catch {}
}
