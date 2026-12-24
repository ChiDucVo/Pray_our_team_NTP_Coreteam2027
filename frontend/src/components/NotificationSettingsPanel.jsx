import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  CheckCircle2,
  Clock,
  Info,
  Loader2,
  Moon,
  RefreshCw,
  Send,
  ShieldAlert,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { callApi, getGasApiUrl, kickPushOutboxDispatch } from '../services/api';
import {
  detectPushCapabilities,
  getCachedPushPublicConfig,
  getEnvFallbackWebPushConfig,
  getExistingPushTokenSilently,
  getOrCreatePushDeviceId,
  requestPermissionAndSubscribePush,
  revokePushOnCurrentDevice,
  setCachedPushPublicConfig,
} from '../services/firebasePush';

const EVENT_TOGGLE_ITEMS = [
  {
    key: 'prefNewPrayer',
    icon: '🙏',
    label: 'Nan đề mới',
    desc: 'Khi có thành viên gửi nan đề cầu nguyện mới trong Core Team.',
  },
  {
    key: 'prefNewThanksgiving',
    icon: '🌸',
    label: 'Tâm tình và cảm tạ',
    desc: 'Khi có lời tâm tình, cảm tạ mới được chia sẻ.',
  },
  {
    key: 'prefPrayerAnswered',
    icon: '✨',
    label: 'Nan đề được nhậm lời',
    desc: 'Tin vui khi một nan đề trong nhóm được Chúa nhậm lời.',
  },
  {
    key: 'prefCommentReply',
    icon: '💬',
    label: 'Bình luận và reply',
    desc: 'Khi có người bình luận bài của bạn hoặc trả lời bình luận của bạn.',
  },
  {
    key: 'prefReaction',
    icon: '💖',
    label: 'Reaction / Cảm xúc',
    desc: 'Tự động gộp cảm xúc liên tiếp để tránh làm phiền.',
  },
  {
    key: 'prefPrayerJoined',
    icon: '🙌',
    label: 'Hiệp ý cầu nguyện & Cùng cảm tạ',
    desc: 'Khi anh chị em bấm hiệp ý cầu nguyện hoặc cùng cảm tạ trên bài viết của bạn.',
  },
  {
    key: 'prefPrivateEncouragement',
    icon: '💌',
    label: 'Khích lệ riêng',
    desc: 'Khi có lời động viên riêng tư gửi đến bạn (ẩn nội dung trên màn hình khóa).',
  },
  {
    key: 'prefDailyDevotion',
    icon: '📖',
    label: 'Lời Chúa hằng ngày',
    badge: 'Tắt mặc định',
    desc: 'Thông báo khi Lời Chúa VIE1925 mới trong ngày được phát hành.',
  },
  {
    key: 'prefCheckIn',
    icon: '✋',
    label: 'Điểm danh',
    badge: 'Tắt mặc định',
    desc: 'Thông báo khi thành viên khác điểm danh hằng ngày.',
  },
];

const DEFAULT_PREFS = {
  pushEnabled: true,
  prefNewPrayer: true,
  prefNewThanksgiving: true,
  prefPrayerAnswered: true,
  prefCommentReply: true,
  prefReaction: true,
  prefPrayerJoined: true,
  prefPrivateEncouragement: true,
  prefDailyDevotion: false,
  prefCheckIn: false,
  dndEnabled: false,
  dndStart: '22:00',
  dndEnd: '07:00',
};

function ToggleRow({ icon, label, desc, badge, checked, disabled, onChange }) {
  return (
    <div
      className={`flex items-start justify-between gap-3 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-soft)]/55 px-3.5 py-2.5 transition ${
        disabled ? 'opacity-60' : ''
      }`}
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-sm">{icon}</span>
          <span className="text-sm font-semibold text-[var(--text-primary)]">{label}</span>
          {badge && (
            <span className="rounded-full bg-[var(--bg-card)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)] border border-[var(--border-soft)]">
              {badge}
            </span>
          )}
        </div>
        <p className="mt-0.5 text-xs text-[var(--text-secondary)] leading-relaxed">{desc}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={Boolean(checked)}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus:outline-none focus:ring-2 focus:ring-[#D66885]/50 ${
          checked
            ? 'border-[var(--active-pill-border)] bg-[var(--active-pill-bg)]'
            : 'border-[var(--border-strong)] bg-[var(--bg-card)]'
        } ${disabled ? 'cursor-not-allowed' : ''}`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full shadow-sm transition-transform ${
            checked ? 'translate-x-5.5 bg-[var(--active-pill-fg)]' : 'translate-x-1 bg-[var(--text-secondary)]'
          }`}
        />
      </button>
    </div>
  );
}

export default function NotificationSettingsPanel({ notify, initialPushConfig = null }) {
  const currentDeviceId = useMemo(() => getOrCreatePushDeviceId(), []);
  const [caps, setCaps] = useState(() => detectPushCapabilities());
  const [loading, setLoading] = useState(true);
  const [configLoadError, setConfigLoadError] = useState('');
  const [subscribing, setSubscribing] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [testingDelay, setTestingDelay] = useState(null);
  const [revokingId, setRevokingId] = useState('');
  const [serverConfig, setServerConfig] = useState(() => {
    if (initialPushConfig?.configured && initialPushConfig?.webConfig && initialPushConfig?.vapidKey) {
      return initialPushConfig;
    }
    return (
      getCachedPushPublicConfig(getGasApiUrl()) || {
        configured: false,
        serverReady: false,
        webConfig: null,
        vapidKey: '',
      }
    );
  });
  const [preferences, setPreferences] = useState(DEFAULT_PREFS);
  const [devices, setDevices] = useState([]);
  const [dndDraftStart, setDndDraftStart] = useState('22:00');
  const [dndDraftEnd, setDndDraftEnd] = useState('07:00');

  useEffect(() => {
    if (initialPushConfig?.configured && initialPushConfig?.webConfig && initialPushConfig?.vapidKey) {
      setServerConfig((prev) => (prev?.configured ? prev : initialPushConfig));
    }
  }, [initialPushConfig]);

  const resolvedConfig = useMemo(() => {
    if (serverConfig?.configured && serverConfig?.webConfig && serverConfig?.vapidKey) {
      return serverConfig;
    }
    if (initialPushConfig?.configured && initialPushConfig?.webConfig && initialPushConfig?.vapidKey) {
      return initialPushConfig;
    }
    const envCfg = getEnvFallbackWebPushConfig();
    if (envCfg.configured) {
      return { ...serverConfig, ...envCfg };
    }
    return serverConfig;
  }, [serverConfig, initialPushConfig]);

  const isCurrentDeviceRegistered = useMemo(
    () => devices.some((d) => d.deviceId === currentDeviceId),
    [devices, currentDeviceId]
  );

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setConfigLoadError('');
    try {
      setCaps(detectPushCapabilities());
      const res = await callApi('getPushSettings', { deviceId: currentDeviceId });
      if (res?.config) {
        setServerConfig(res.config);
        setCachedPushPublicConfig(getGasApiUrl(), res.config);
      }
      if (res?.preferences) {
        setPreferences({ ...DEFAULT_PREFS, ...res.preferences });
        setDndDraftStart(res.preferences.dndStart || '22:00');
        setDndDraftEnd(res.preferences.dndEnd || '07:00');
      }
      if (Array.isArray(res?.devices)) setDevices(res.devices);
    } catch (err) {
      const msg = err.message || 'Không thể tải cài đặt thông báo.';
      setConfigLoadError(msg);
      notify?.(msg, 'error');
    } finally {
      setLoading(false);
    }
  }, [currentDeviceId, notify]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const waitingInitialConfig = loading && !resolvedConfig?.configured;

  const handleEnableThisDevice = async () => {
    if (waitingInitialConfig) {
      notify?.('Đang tải cấu hình Push từ máy chủ, vui lòng đợi một lát...', 'info');
      return;
    }
    setSubscribing(true);
    try {
      let regPayload;
      if (resolvedConfig?.configured) {
        regPayload = await requestPermissionAndSubscribePush({
          webConfig: resolvedConfig.webConfig,
          vapidKey: resolvedConfig.vapidKey,
        });
      } else {
        const latestCaps = detectPushCapabilities();
        if (latestCaps.iosNeedsHomeScreen) {
          throw new Error(
            'Trên iPhone/iPad, bạn hãy Thêm vào Màn hình chính trước rồi mở app từ biểu tượng ngoài màn hình để bật thông báo.'
          );
        }
        if (latestCaps.inAppBrowserBlocked) {
          throw new Error(
            'Bạn đang mở app trong trình duyệt nhúng (Zalo/Messenger/Facebook). Hãy chọn Mở bằng trình duyệt Chrome hoặc Samsung Internet để bật thông báo.'
          );
        }
        if (configLoadError) {
          throw new Error(
            'Chưa tải được cấu hình Push từ máy chủ (' + configLoadError + '). Hãy bấm Làm mới rồi thử lại.'
          );
        }
        throw new Error(
          'Môi trường này chưa được cấu hình Firebase Web Push (FCM_VAPID_KEY / Web Config).'
        );
      }

      const res = await callApi('registerPushDevice', {
        ...regPayload,
        enableMaster: true,
      });
      if (res?.preferences) setPreferences({ ...DEFAULT_PREFS, ...res.preferences });
      if (Array.isArray(res?.devices)) setDevices(res.devices);
      setCaps(detectPushCapabilities());
      notify?.('Đã bật thông báo trên thiết bị này!', 'success');
    } catch (err) {
      setCaps(detectPushCapabilities());
      notify?.(err.message || 'Không thể bật thông báo trên thiết bị này.', 'error');
    } finally {
      setSubscribing(false);
    }
  };

  const handleRevokeDevice = async (deviceId) => {
    setRevokingId(deviceId);
    try {
      if (deviceId === currentDeviceId) {
        await revokePushOnCurrentDevice({ webConfig: resolvedConfig?.webConfig });
      }
      const res = await callApi('unregisterPushDevice', { deviceId });
      if (Array.isArray(res?.devices)) setDevices(res.devices);
      notify?.('Đã gỡ đăng ký thông báo cho thiết bị.', 'success');
    } catch (err) {
      notify?.(err.message || 'Không thể gỡ thiết bị.', 'error');
    } finally {
      setRevokingId('');
    }
  };

  const handleUpdatePrefs = async (patch) => {
    const prev = preferences;
    const optimistic = { ...preferences, ...patch };
    setPreferences(optimistic);
    setSavingPrefs(true);
    try {
      const res = await callApi('savePushPreferences', patch);
      if (res?.preferences) {
        setPreferences({ ...DEFAULT_PREFS, ...res.preferences });
      }
    } catch (err) {
      setPreferences(prev);
      notify?.(err.message || 'Không lưu được tùy chọn thông báo.', 'error');
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleToggleMaster = async (nextVal) => {
    if (nextVal && (!isCurrentDeviceRegistered || caps.permission !== 'granted')) {
      await handleEnableThisDevice();
      return;
    }
    await handleUpdatePrefs({ pushEnabled: nextVal });
  };

  const handleApplyDndTimes = async () => {
    const timeRe = /^([01]\d|2[0-3]):([0-5]\d)$/;
    if (!timeRe.test(dndDraftStart) || !timeRe.test(dndDraftEnd)) {
      notify?.('Vui lòng chọn đúng giờ bắt đầu và kết thúc.', 'error');
      return;
    }
    await handleUpdatePrefs({ dndStart: dndDraftStart, dndEnd: dndDraftEnd });
    notify?.('Đã cập nhật khung giờ Không làm phiền.', 'success');
  };

  const handleSendTestPush = async (delaySeconds = 0) => {
    setTestingDelay(delaySeconds);
    try {
      // Ensure latest token is registered if user just granted permission
      if (!isCurrentDeviceRegistered && caps.permission === 'granted' && resolvedConfig?.configured) {
        const existingToken = await getExistingPushTokenSilently({
          webConfig: resolvedConfig.webConfig,
          vapidKey: resolvedConfig.vapidKey,
        });
        if (existingToken) {
          await callApi('registerPushDevice', {
            fcmToken: existingToken,
            deviceId: currentDeviceId,
            platform: caps.platform,
            browser: caps.browser,
            userAgentShort: caps.userAgentShort,
            isPwa: caps.isPwa,
            permissionState: 'granted',
          });
        }
      }

      const queueRes = await callApi('sendTestPush', { deviceId: currentDeviceId });
      if (queueRes?.localSimulated) {
        notify?.('Đã mô phỏng tạo thông báo thử (Local Demo không gửi FCM thật).', 'success');
        return;
      }

      if (delaySeconds > 0) {
        notify?.(
          `Đã lên lịch thông báo thử sau ${delaySeconds} giây! Bạn có thể thu nhỏ app hoặc tắt màn hình ngay bây giờ.`,
          'success'
        );
        kickPushOutboxDispatch({ delayMs: delaySeconds * 1000, force: true });
      } else {
        const dispatchRes = await kickPushOutboxDispatch({ force: true });
        if (dispatchRes?.sent > 0) {
          notify?.('Đã gửi thông báo thử nghiệm thành công!', 'success');
        } else if (dispatchRes?.retrying > 0 || dispatchRes?.permanentFailed > 0) {
          notify?.(
            'Thông báo đã vào hàng đợi nhưng Firebase trả về lỗi cấu hình hoặc token chưa hợp lệ.',
            'error'
          );
        } else {
          notify?.('Đã kích hoạt hàng đợi gửi thông báo thử.', 'success');
        }
      }
      await loadSettings();
    } catch (err) {
      notify?.(err.message || 'Không gửi được thông báo thử.', 'error');
    } finally {
      setTestingDelay(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="card-sanctuary p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 font-serif-letter text-lg font-semibold text-[var(--text-primary)]">
              <BellRing size={19} className="text-[#D66885]" />
              Thông báo trên điện thoại & trình duyệt
            </h3>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Nhận thông báo đẩy kể cả khi không mở trang web. Nội dung nan đề và khích lệ riêng được ẩn trên màn hình khóa để bảo mật.
            </p>
          </div>
          <button
            type="button"
            onClick={loadSettings}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[#D66885]/50"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            Làm mới
          </button>
        </div>

        {/* Runtime Capability / iOS PWA / Denied Permission Guidance */}
        {caps.iosNeedsHomeScreen && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-[var(--text-primary)] space-y-1.5">
            <div className="flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-300">
              <Smartphone size={15} />
              Hướng dẫn bắt buộc cho iPhone / iPad (iOS Safari)
            </div>
            <p className="text-[var(--text-secondary)] leading-relaxed">
              Apple chỉ hỗ trợ thông báo Web Push khi bạn cài ứng dụng ra Màn hình chính (PWA):
            </p>
            <ol className="list-decimal list-inside space-y-1 text-[var(--text-secondary)]">
              <li>Mở trang web bằng trình duyệt <strong>Safari</strong> trên iOS 16.4+.</li>
              <li>Nhấn nút <strong>Chia sẻ (Share)</strong> ở thanh dưới -&gt; chọn <strong>Thêm vào Màn hình chính (Add to Home Screen)</strong>.</li>
              <li>Đóng Safari, mở lại biểu tượng <strong>Pray Team</strong> từ Màn hình chính rồi quay lại mục này để bấm Bật thông báo.</li>
            </ol>
          </div>
        )}

        {caps.inAppBrowserBlocked && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-[var(--text-primary)] space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-300">
              <Smartphone size={15} />
              Trình duyệt trong ứng dụng chưa hỗ trợ thông báo đẩy
            </div>
            <p className="text-[var(--text-secondary)] leading-relaxed">
              Bạn đang mở link bên trong ứng dụng như Zalo, Messenger hoặc Facebook. Hãy bấm nút menu (<strong>⋮</strong>) ở góc trên và chọn <strong>Mở bằng trình duyệt Chrome / Samsung Internet</strong> để bật thông báo điện thoại.
            </p>
          </div>
        )}

        {caps.permission === 'denied' && !caps.iosNeedsHomeScreen && !caps.inAppBrowserBlocked && (
          <div className="rounded-xl border border-red-400/40 bg-red-500/10 p-3.5 text-xs text-[var(--text-primary)] space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-red-600 dark:text-red-300">
              <ShieldAlert size={15} />
              Trình duyệt đang chặn quyền thông báo
            </div>
            <p className="text-[var(--text-secondary)]">
              Bạn đã từ chối quyền thông báo trước đó. Hãy bấm vào biểu tượng ổ khóa / Cài đặt trang web trên thanh địa chỉ trình duyệt -&gt; chuyển mục <strong>Thông báo (Notifications)</strong> sang <strong>Cho phép (Allow)</strong>, sau đó tải lại trang.
            </p>
          </div>
        )}

        {!loading && configLoadError && !resolvedConfig?.configured && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-[var(--text-primary)] flex items-center justify-between gap-2">
            <div className="flex items-start gap-2">
              <Info size={15} className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-300" />
              <span>Không tải được cấu hình Push ({configLoadError}). Vui lòng kiểm tra mạng và thử lại.</span>
            </div>
            <button
              type="button"
              onClick={loadSettings}
              className="shrink-0 rounded-lg border border-[var(--border-soft)] bg-[var(--bg-card)] px-2.5 py-1 text-[11px] font-semibold"
            >
              Thử lại
            </button>
          </div>
        )}

        {!loading && !configLoadError && !resolvedConfig?.configured && (
          <div className="rounded-xl border border-[var(--border-soft)] bg-[var(--bg-soft)] p-3 text-xs text-[var(--text-secondary)] flex items-start gap-2">
            <Info size={15} className="mt-0.5 shrink-0 text-[#D66885]" />
            <span>
              Chưa phát hiện cấu hình Firebase Web Push (<code>FCM_VAPID_KEY</code> / Web Config) trên backend hiện tại. Bạn vẫn có thể thiết lập trước tùy chọn thông báo.
            </span>
          </div>
        )}

        {/* Current device activation card */}
        <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-soft)]/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-[var(--text-primary)]">
                Thiết bị hiện tại: {caps.browser}
              </span>
              {isCurrentDeviceRegistered && caps.permission === 'granted' ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 size={12} /> Đã kết nối Push
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-card)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)] border border-[var(--border-soft)]">
                  <BellOff size={12} /> Chưa bật trên máy này
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              Chỉ xin quyền thông báo của trình duyệt khi bạn chủ động bấm nút kích hoạt.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(!isCurrentDeviceRegistered || caps.permission !== 'granted') ? (
              <button
                type="button"
                onClick={handleEnableThisDevice}
                disabled={subscribing || !caps.supported || waitingInitialConfig}
                className="btn-rose inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold disabled:opacity-50"
              >
                {subscribing || waitingInitialConfig ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Bell size={14} />
                )}
                {waitingInitialConfig
                  ? 'Đang tải cấu hình...'
                  : 'Bật thông báo trên thiết bị này'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleRevokeDevice(currentDeviceId)}
                disabled={revokingId === currentDeviceId}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-red-500"
              >
                {revokingId === currentDeviceId ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <BellOff size={13} />
                )}
                Ngắt kết nối máy này
              </button>
            )}
          </div>
        </div>

        {/* Master switch */}
        <ToggleRow
          icon="🔔"
          label="Nhận thông báo đẩy (Master)"
          desc="Tắt để tạm dừng tất cả thông báo điện thoại cho tài khoản của bạn mà không cần gỡ thiết bị."
          checked={preferences.pushEnabled}
          disabled={loading}
          onChange={handleToggleMaster}
        />
      </div>

      {/* Granular Event Toggles */}
      <div className="card-sanctuary p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h4 className="font-serif-letter text-base font-semibold text-[var(--text-primary)]">
              Loại thông báo muốn nhận
            </h4>
            <p className="text-xs text-[var(--text-secondary)]">
              Không bao giờ gửi thông báo trùng cho chính thao tác do bạn tự thực hiện.
            </p>
          </div>
          {savingPrefs && (
            <span className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)]">
              <Loader2 size={12} className="animate-spin" /> Đang lưu...
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2">
          {EVENT_TOGGLE_ITEMS.map((item) => (
            <ToggleRow
              key={item.key}
              icon={item.icon}
              label={item.label}
              desc={item.desc}
              badge={item.badge}
              checked={Boolean(preferences[item.key])}
              disabled={loading || !preferences.pushEnabled}
              onChange={(val) => handleUpdatePrefs({ [item.key]: val })}
            />
          ))}
        </div>
      </div>

      {/* Quiet Hours (DND) */}
      <div className="card-sanctuary p-5 space-y-3">
        <ToggleRow
          icon="🌙"
          label="Chế độ Không làm phiền (DND)"
          desc="Tạm ngưng gửi Push trong khung giờ nghỉ ngơi (tính theo giờ Việt Nam Asia/Ho_Chi_Minh). Thông báo vẫn được lưu trong Chuông ứng dụng."
          checked={Boolean(preferences.dndEnabled)}
          disabled={loading}
          onChange={(val) => handleUpdatePrefs({ dndEnabled: val })}
        />
        {preferences.dndEnabled && (
          <div className="flex flex-wrap items-end gap-3 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-soft)]/50 p-3.5">
            <div>
              <label className="mb-1 flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)]">
                <Clock size={12} /> Bắt đầu từ
              </label>
              <input
                type="time"
                value={dndDraftStart}
                onChange={(e) => setDndDraftStart(e.target.value)}
                className="input-sanctuary text-xs py-1.5 px-2.5"
              />
            </div>
            <div>
              <label className="mb-1 flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)]">
                <Moon size={12} /> Đến hết
              </label>
              <input
                type="time"
                value={dndDraftEnd}
                onChange={(e) => setDndDraftEnd(e.target.value)}
                className="input-sanctuary text-xs py-1.5 px-2.5"
              />
            </div>
            <button
              type="button"
              onClick={handleApplyDndTimes}
              disabled={savingPrefs}
              className="btn-rose px-3.5 py-2 text-xs font-semibold"
            >
              Áp dụng khung giờ
            </button>
          </div>
        )}
      </div>

      {/* Test Push & Registered Devices */}
      <div className="card-sanctuary p-5 space-y-4">
        <div>
          <h4 className="font-serif-letter text-base font-semibold text-[var(--text-primary)]">
            Kiểm tra thông báo thử
          </h4>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Dùng thử khi đang mở trang web hoặc hẹn sau 5 giây để khóa màn hình/thu nhỏ trình duyệt kiểm tra thông báo nền.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleSendTestPush(0)}
              disabled={testingDelay !== null || !isCurrentDeviceRegistered}
              className="btn-rose inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold disabled:opacity-50"
            >
              {testingDelay === 0 ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
              Gửi thông báo thử
            </button>
            <button
              type="button"
              onClick={() => handleSendTestPush(5)}
              disabled={testingDelay !== null || !isCurrentDeviceRegistered}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D66885]/50 bg-[var(--bg-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[#D66885] disabled:opacity-50"
            >
              {testingDelay === 5 ? <Loader2 size={13} className="animate-spin" /> : <Clock size={13} />}
              Gửi thử sau 5s (test nền)
            </button>
          </div>
        </div>

        <div className="border-t border-[var(--border-soft)] pt-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold text-[var(--text-primary)]">
              Quản lý thiết bị đang nhận thông báo ({devices.length})
            </h4>
          </div>
          {devices.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)]">
              Chưa có thiết bị nào đăng ký nhận thông báo cho tài khoản này.
            </p>
          ) : (
            <div className="space-y-2">
              {devices.map((dev) => {
                const isSelf = dev.deviceId === currentDeviceId;
                return (
                  <div
                    key={dev.deviceId}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-soft)]/50 px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Smartphone size={14} className="text-[#D66885] shrink-0" />
                        <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                          {dev.userAgentShort || `${dev.platform} • ${dev.browser}`}
                        </span>
                        {isSelf && (
                          <span className="rounded-full bg-[#D66885]/15 px-2 py-0.5 text-[10px] font-semibold text-[#B84768] dark:text-[#F49EB4]">
                            Máy này
                          </span>
                        )}
                        {dev.isPwa && (
                          <span className="rounded-full bg-[var(--bg-card)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)] border border-[var(--border-soft)]">
                            PWA
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                        Hoạt động: {dev.lastActiveAt ? new Date(dev.lastActiveAt).toLocaleString('vi-VN') : 'Vừa xong'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRevokeDevice(dev.deviceId)}
                      disabled={revokingId === dev.deviceId}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-soft)] bg-[var(--bg-card)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-red-500"
                    >
                      {revokingId === dev.deviceId ? (
                        <Loader2 size={12} className="animate-spin" />
                      ) : (
                        <Trash2 size={12} />
                      )}
                      Thu hồi
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Quick Mobile Guides */}
      <div className="card-sanctuary p-5 space-y-2.5">
        <h4 className="font-serif-letter text-sm font-semibold text-[var(--text-primary)]">
          Hướng dẫn bật thông báo nhanh trên điện thoại
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[var(--text-secondary)]">
          <div className="rounded-xl border border-[var(--border-soft)] bg-[var(--bg-soft)]/50 p-3 space-y-1">
            <div className="font-semibold text-[var(--text-primary)]">🤖 Android (Chrome / Edge)</div>
            <p>1. Mở app trên Chrome và đăng nhập.</p>
            <p>2. Nên chọn Menu (⋮) -&gt; <strong>Cài đặt ứng dụng / Thêm vào MH chính</strong>.</p>
            <p>3. Vào <strong>Hồ sơ -&gt; Cài đặt thông báo</strong> bấm <strong>Bật thông báo</strong> và chọn <strong>Cho phép</strong>.</p>
          </div>
          <div className="rounded-xl border border-[var(--border-soft)] bg-[var(--bg-soft)]/50 p-3 space-y-1">
            <div className="font-semibold text-[var(--text-primary)]">🍎 iPhone / iPad (iOS 16.4+)</div>
            <p>1. Mở trang web bằng trình duyệt <strong>Safari</strong>.</p>
            <p>2. Bấm biểu tượng <strong>Chia sẻ (Share)</strong> -&gt; <strong>Thêm vào Màn hình chính</strong>.</p>
            <p>3. Mở icon <strong>Pray Team</strong> ngoài màn hình chính -&gt; vào <strong>Thông báo ĐT</strong> để bật.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
