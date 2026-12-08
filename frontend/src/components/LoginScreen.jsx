import React, { useState } from 'react';
import {
  Eye,
  EyeOff,
  HeartHandshake,
  Lock,
  Moon,
  Settings2,
  Sparkles,
  Sun,
  User,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import {
  callApi,
  getGasApiUrl,
  getRememberedAccount,
  saveRememberedAccount,
  setGasApiUrl,
} from '../services/api.js';

export default function LoginScreen({ onLoggedIn, theme, onToggleTheme }) {
  const remembered = getRememberedAccount();
  const [username, setUsername] = useState(remembered?.username || '');
  const [password, setPassword] = useState(remembered?.password || '');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [showGasConfig, setShowGasConfig] = useState(false);
  const [gasUrlInput, setGasUrlInput] = useState(getGasApiUrl());
  const [gasStatus, setGasStatus] = useState('');

  const currentGasUrl = getGasApiUrl();

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await callApi('login', { username: username.trim(), password });
      saveRememberedAccount(username.trim(), password, rememberMe);
      onLoggedIn(res);
    } catch (err) {
      setError(err.message || 'Đăng nhập thất bại.');
    } finally {
      setLoading(false);
    }
  }

  async function handleTestAndSaveGas() {
    setGasStatus('Đang kiểm tra kết nối...');
    const cleaned = gasUrlInput.trim();
    if (!cleaned) {
      setGasApiUrl('');
      setGasStatus('Đã chuyển về Chế độ Local Demo (lưu trên trình duyệt).');
      return;
    }
    try {
      const res = await callApi('health', {}, cleaned);
      setGasApiUrl(cleaned);
      setGasStatus(`Kết nối thành công: ${res.service || 'Apps Script Ready'}`);
    } catch (err) {
      setGasStatus(`Lỗi kết nối: ${err.message}`);
    }
  }

  function fillQuickDemo(u) {
    setUsername(u);
    setPassword('123456');
    setError('');
  }

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center px-4 py-10">
      {/* Subtle decorative blush orbs */}
      <div
        className="pointer-events-none fixed -top-24 -left-24 h-80 w-80 rounded-full opacity-35 blur-3xl"
        style={{ background: 'radial-gradient(circle, #F4B6C7 0%, transparent 70%)' }}
      />
      <div
        className="pointer-events-none fixed -right-24 -bottom-24 h-80 w-80 rounded-full opacity-30 blur-3xl"
        style={{ background: 'radial-gradient(circle, #D8CCF2 0%, transparent 70%)' }}
      />

      {/* Top right theme toggle */}
      <button
        type="button"
        onClick={onToggleTheme}
        className="card-sanctuary fixed top-4 right-4 flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--rose-primary)]"
      >
        {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        {theme === 'dark' ? 'Nền sáng' : 'Chế độ đêm'}
      </button>

      <div className="card-sanctuary relative w-full max-w-md rounded-3xl p-7 sm:p-8">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--rose-tint)] text-[var(--rose-primary)] shadow-inner">
            <HeartHandshake className="h-7 w-7" />
          </div>
          <h1 className="font-serif-letter text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Pray For Our Team
          </h1>
          <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
            Ngôi nhà cầu nguyện riêng tư dành cho Core Team 🌸
          </p>
        </div>

        {/* Connection badge */}
        <div className="mb-5 flex items-center justify-between rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-soft)] px-3.5 py-2 text-xs">
          <span className="flex items-center gap-1.5 font-medium text-[var(--text-secondary)]">
            <span
              className={`h-2 w-2 rounded-full ${
                currentGasUrl ? 'bg-[var(--mint-accent)]' : 'bg-[var(--rose-primary)]'
              }`}
            />
            {currentGasUrl ? 'Đã liên kết Google Apps Script' : 'Chế độ Local Demo (Chưa gắn GAS URL)'}
          </span>
          <button
            type="button"
            onClick={() => setShowGasConfig((v) => !v)}
            className="flex items-center gap-1 font-semibold text-[var(--rose-primary)] hover:underline"
          >
            <Settings2 className="h-3.5 w-3.5" />
            Cấu hình
          </button>
        </div>

        {showGasConfig && (
          <div className="mb-5 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-main)] p-3.5 text-xs">
            <label className="mb-1 block font-semibold text-[var(--text-primary)]">
              URL Web App Google Apps Script (để trống = chạy Local Demo)
            </label>
            <input
              type="url"
              value={gasUrlInput}
              onChange={(e) => setGasUrlInput(e.target.value)}
              placeholder="https://script.google.com/macros/s/.../exec"
              className="mb-2 w-full rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-3 py-2 text-xs outline-none focus:border-[var(--rose-primary)]"
            />
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleTestAndSaveGas}
                className="btn-rose rounded-xl px-3 py-1.5 text-xs font-semibold"
              >
                Lưu & Kiểm tra kết nối
              </button>
              <button
                type="button"
                onClick={() => setShowGasConfig(false)}
                className="text-[var(--text-secondary)] hover:underline"
              >
                Đóng
              </button>
            </div>
            {gasStatus && (
              <p className="mt-2 flex items-start gap-1 text-[11px] text-[var(--text-secondary)]">
                {gasStatus.startsWith('Lỗi') ? (
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-500" />
                ) : (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--mint-accent)]" />
                )}
                <span>{gasStatus}</span>
              </p>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
              Tên đăng nhập (do Admin cấp)
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Ví dụ: vochiduc"
                autoComplete="username"
                required
                className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] py-2.5 pr-4 pl-10 text-sm outline-none transition focus:border-[var(--rose-primary)] focus:ring-2 focus:ring-[var(--rose-tint)]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
              Mật khẩu (mặc định ban đầu: 123456)
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Nhập mật khẩu..."
                autoComplete="current-password"
                required
                className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] py-2.5 pr-11 pl-10 text-sm outline-none transition focus:border-[var(--rose-primary)] focus:ring-2 focus:ring-[var(--rose-tint)]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute top-1/2 right-3 -translate-y-1/2 rounded-lg p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                aria-label="Hiện/ẩn mật khẩu"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 text-xs text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="h-4 w-4 rounded accent-[var(--rose-primary)]"
            />
            <span>Ghi nhớ tài khoản & mật khẩu trên thiết bị này</span>
          </label>

          {error && (
            <div className="rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="btn-rose flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm font-semibold shadow-sm"
          >
            <Sparkles className="h-4 w-4" />
            {loading ? 'Đang vào không gian cầu nguyện...' : 'Đăng nhập'}
          </button>
        </form>

        {/* Quick account helper ONLY visible in Local Demo mode */}
        {!currentGasUrl && (
          <div className="mt-6 rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-soft)] p-3.5 text-xs">
            <p className="mb-2 font-semibold text-[var(--text-primary)]">
              🌸 Chọn nhanh tài khoản khởi tạo để dùng thử (mật khẩu: <code>123456</code>):
            </p>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => fillQuickDemo('admin')}
                className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-bg)] px-2.5 py-1 font-medium text-[var(--admin-accent)] hover:opacity-90"
              >
                admin (Người quan sát)
              </button>
              <button
                type="button"
                onClick={() => fillQuickDemo('vochiduc')}
                className="rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-2.5 py-1 font-medium text-[var(--rose-primary)] hover:opacity-90"
              >
                vochiduc (Võ Chí Đức)
              </button>
              <button
                type="button"
                onClick={() => fillQuickDemo('tranlamphuongnhi')}
                className="rounded-xl border border-[var(--personal-border)] bg-[var(--personal-bg)] px-2.5 py-1 font-medium text-[var(--personal-accent)] hover:opacity-90"
              >
                tranlamphuongnhi (Trần Lâm Phương Nhi)
              </button>
            </div>
          </div>
        )}

        <p className="mt-5 text-center text-[11px] text-[var(--text-muted)]">
          Chưa có tài khoản hoặc quên mật khẩu? Hãy liên hệ Admin (Người quan sát) để được cấp hoặc đặt lại.
        </p>
      </div>
    </div>
  );
}
