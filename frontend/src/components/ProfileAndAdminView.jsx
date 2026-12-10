import React, { useEffect, useState } from 'react';
import {
  Database,
  Edit2,
  KeyRound,
  LogOut,
  Plus,
  RefreshCw,
  Settings,
  Shield,
  Smile,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { callApi, getGasApiUrl, setGasApiUrl } from '../services/api.js';
import {
  countGraphemes,
  MAX_NICKNAME_GRAPHEMES,
  sliceGraphemes,
  slugifyVietnameseUsername,
  validateNickname,
} from '../utils/text.js';
import EmojiPickerPopover from './EmojiPickerPopover.jsx';

const AVATAR_COLORS = ['#D66885', '#74649B', '#C96D63', '#4B9377', '#C77B96', '#A67B38'];

export default function ProfileAndAdminView({
  state,
  onProfileUpdated,
  onDataChanged,
  onLogout,
  initialSection = 'profile',
}) {
  const { user, settings, members } = state;
  const isAdmin = user.role === 'admin';

  // Profile state
  const [nickname, setNickname] = useState(user.displayName || user.fullName || '');
  const [avatarColor, setAvatarColor] = useState(user.avatarColor || '#D66885');
  const [showEmoji, setShowEmoji] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');

  // Self password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwdMsg, setPwdMsg] = useState('');

  // GAS URL config
  const [gasUrlInput, setGasUrlInput] = useState(getGasApiUrl());
  const [gasMsg, setGasMsg] = useState('');

  // Admin: create member state
  const [newFullName, setNewFullName] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newUserPwd, setNewUserPwd] = useState('123456');
  const [adminMsg, setAdminMsg] = useState('');

  // Admin: editing member
  const [editingMember, setEditingMember] = useState(null);
  const [editFullName, setEditFullName] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editPassword, setEditPassword] = useState('');

  // Admin: system settings
  const [focusTitle, setFocusTitle] = useState(settings.pinnedFocusTitle || '');
  const [focusBody, setFocusBody] = useState(settings.pinnedFocusBody || '');
  const [maxImageKb, setMaxImageKb] = useState(String(settings.maxImageKb || 500));
  const [maxMemeKb, setMaxMemeKb] = useState(String(settings.maxMemeKb || 300));

  useEffect(() => {
    setFocusTitle(settings.pinnedFocusTitle || '');
    setFocusBody(settings.pinnedFocusBody || '');
    setMaxImageKb(String(settings.maxImageKb || 500));
    setMaxMemeKb(String(settings.maxMemeKb || 300));
  }, [
    settings.pinnedFocusTitle,
    settings.pinnedFocusBody,
    settings.maxImageKb,
    settings.maxMemeKb,
  ]);

  // Admin: cleanup
  const [cleanupTarget, setCleanupTarget] = useState('chat');
  const [cleanupDays, setCleanupDays] = useState('90');

  const charCount = countGraphemes(nickname);

  function handleNicknameChange(e) {
    const val = e.target.value;
    setNickname(
      countGraphemes(val) <= MAX_NICKNAME_GRAPHEMES
        ? val
        : sliceGraphemes(val, MAX_NICKNAME_GRAPHEMES)
    );
  }

  async function submitProfile(e) {
    e.preventDefault();
    setProfileMsg('');
    const check = validateNickname(nickname);
    if (!check.valid) {
      setProfileMsg(check.error);
      return;
    }
    try {
      const res = await callApi('updateProfile', { displayName: check.value, avatarColor });
      onProfileUpdated(res.user);
      setProfileMsg('Đã lưu biệt danh & màu đại diện thành công!');
    } catch (err) {
      setProfileMsg(err.message);
    }
  }

  async function submitChangePassword(e) {
    e.preventDefault();
    setPwdMsg('');
    if (newPassword.length < 4) {
      setPwdMsg('Mật khẩu mới cần tối thiểu 4 ký tự.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdMsg('Mật khẩu xác nhận không khớp.');
      return;
    }
    try {
      const res = await callApi('changePassword', { currentPassword, newPassword });
      onProfileUpdated(res.user);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwdMsg('Đã đổi mật khẩu thành công!');
    } catch (err) {
      setPwdMsg(err.message);
    }
  }

  async function saveGasConnection() {
    setGasMsg('');
    const cleaned = gasUrlInput.trim();
    if (!cleaned) {
      setGasApiUrl('');
      setGasMsg('Đã chuyển về Local Demo. Vui lòng đăng nhập lại khi đổi nguồn dữ liệu.');
      return;
    }
    try {
      await callApi('health', {}, cleaned);
      setGasApiUrl(cleaned);
      setGasMsg('Kết nối Google Apps Script thành công! Hãy đăng xuất và đăng nhập lại trên GAS.');
    } catch (err) {
      setGasMsg(`Lỗi kết nối: ${err.message}`);
    }
  }

  async function handleAdminCreateMember(e) {
    e.preventDefault();
    setAdminMsg('');
    try {
      await callApi('adminCreateUser', {
        fullName: newFullName.trim(),
        username: (newUsername || slugifyVietnameseUsername(newFullName)).trim(),
        password: newUserPwd || '123456',
      });
      setNewFullName('');
      setNewUsername('');
      setNewUserPwd('123456');
      setAdminMsg('Đã tạo tài khoản thành viên mới!');
      await onDataChanged();
    } catch (err) {
      setAdminMsg(err.message);
    }
  }

  function startEditMember(m) {
    setEditingMember(m);
    setEditFullName(m.fullName || '');
    setEditUsername(m.username || '');
    setEditDisplayName(m.hasCustomNickname ? m.displayName : '');
    setEditPassword('');
  }

  async function saveEditedMember(e) {
    e.preventDefault();
    if (!editingMember) return;
    setAdminMsg('');
    try {
      await callApi('adminUpdateUser', {
        userId: editingMember.userId,
        fullName: editFullName,
        username: editUsername,
        displayName: editDisplayName,
        newPassword: editPassword || undefined,
      });
      setEditingMember(null);
      setAdminMsg('Đã cập nhật tài khoản thành công!');
      await onDataChanged();
    } catch (err) {
      setAdminMsg(err.message);
    }
  }

  async function deleteMember(m) {
    if (!window.confirm(`Xóa tài khoản "${m.fullName}" (@${m.username})?`)) return;
    setAdminMsg('');
    try {
      await callApi('adminDeleteUser', { userId: m.userId });
      setAdminMsg(`Đã xóa tài khoản ${m.fullName}.`);
      await onDataChanged();
    } catch (err) {
      setAdminMsg(err.message);
    }
  }

  async function saveSystemSettings(e) {
    e.preventDefault();
    setAdminMsg('');
    try {
      await callApi('adminUpdateSettings', {
        pinnedFocusTitle: focusTitle,
        pinnedFocusBody: focusBody,
        maxImageKb: Number(maxImageKb),
        maxMemeKb: Number(maxMemeKb),
      });
      setAdminMsg('Đã cập nhật Tiêu điểm & giới hạn KB cho toàn nhóm!');
      await onDataChanged();
    } catch (err) {
      setAdminMsg(err.message);
    }
  }

  async function runDatabaseCleanup() {
    if (
      !window.confirm(
        `Bạn chắc chắn muốn xóa các bản ghi "${cleanupTarget}" cũ hơn ${cleanupDays} ngày?`
      )
    ) {
      return;
    }
    setAdminMsg('');
    try {
      const res = await callApi('adminCleanupDatabase', {
        target: cleanupTarget,
        olderThanDays: Number(cleanupDays),
      });
      setAdminMsg(`Đã dọn dẹp xong ${res.deletedCount} bản ghi cũ khỏi database.`);
      await onDataChanged();
    } catch (err) {
      setAdminMsg(err.message);
    }
  }

  const regularMembersCount = members.filter((m) => m.role === 'member').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif-letter text-xl font-bold text-[var(--text-primary)]">
            {initialSection === 'admin' && isAdmin
              ? '🛡️ Quản Trị Người Quan Sát (Admin)'
              : '🌸 Hồ Sơ Cá Nhân & Cài Đặt'}
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Tài khoản: <strong>@{user.username}</strong> ({user.fullName})
          </p>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center gap-1.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
        >
          <LogOut className="h-4 w-4" />
          Đăng xuất
        </button>
      </div>

      {/* Personal Profile & Self Password Change */}
      <div className="grid gap-5 lg:grid-cols-2">
        <form onSubmit={submitProfile} className="card-sanctuary rounded-3xl p-5 sm:p-6">
          <h3 className="mb-3 text-sm font-bold text-[var(--text-primary)]">
            ✨ Biệt danh & Icon hiển thị (Dưới 40 ký tự)
          </h3>

          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="text-[var(--text-secondary)]">Tên hiển thị kèm icon/emoji</span>
            <span
              className={`font-semibold ${
                charCount >= 34 ? 'text-[var(--group-accent)]' : 'text-[var(--text-muted)]'
              }`}
            >
              {charCount} / {MAX_NICKNAME_GRAPHEMES}
            </span>
          </div>

          <div className="relative mb-4 flex gap-2">
            <input
              type="text"
              value={nickname}
              onChange={handleNicknameChange}
              className="flex-1 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3.5 py-2 text-sm outline-none focus:border-[var(--rose-primary)]"
            />
            <button
              type="button"
              onClick={() => setShowEmoji((v) => !v)}
              className="flex h-10 w-10 items-center justify-center rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-soft)] text-[var(--rose-primary)]"
            >
              <Smile className="h-5 w-5" />
            </button>
            {showEmoji && (
              <EmojiPickerPopover
                align="right"
                onSelect={(em) => {
                  if (countGraphemes(nickname + em) <= MAX_NICKNAME_GRAPHEMES) {
                    setNickname((prev) => prev + em);
                  }
                }}
                onClose={() => setShowEmoji(false)}
              />
            )}
          </div>

          <div className="mb-4 flex items-center gap-2">
            <span className="text-xs text-[var(--text-secondary)]">Màu avatar:</span>
            {AVATAR_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setAvatarColor(c)}
                className={`h-7 w-7 rounded-full ${
                  avatarColor === c ? 'ring-2 ring-[var(--text-primary)] ring-offset-2' : 'opacity-80'
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>

          {profileMsg && (
            <p className="mb-3 text-xs font-medium text-[var(--rose-primary)]">{profileMsg}</p>
          )}

          <button type="submit" className="btn-rose rounded-2xl px-4 py-2 text-xs font-semibold">
            Lưu biệt danh
          </button>
        </form>

        {/* Self Change Password */}
        <form onSubmit={submitChangePassword} className="card-sanctuary rounded-3xl p-5 sm:p-6">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
            <KeyRound className="h-4 w-4 text-[var(--rose-primary)]" />
            Tự đổi mật khẩu của bạn
          </h3>
          <div className="space-y-3">
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Mật khẩu hiện tại (mặc định ban đầu: 123456)"
              required
              className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3.5 py-2 text-xs outline-none focus:border-[var(--rose-primary)]"
            />
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Mật khẩu mới (tối thiểu 4 ký tự, đơn giản dễ nhớ)"
              required
              className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3.5 py-2 text-xs outline-none focus:border-[var(--rose-primary)]"
            />
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Nhập lại mật khẩu mới"
              required
              className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3.5 py-2 text-xs outline-none focus:border-[var(--rose-primary)]"
            />
          </div>

          {pwdMsg && (
            <p className="mt-3 text-xs font-medium text-[var(--rose-primary)]">{pwdMsg}</p>
          )}

          <button type="submit" className="btn-rose mt-4 rounded-2xl px-4 py-2 text-xs font-semibold">
            Cập nhật mật khẩu
          </button>
        </form>
      </div>

      {/* ADMIN SECTION ("Người quan sát") */}
      {isAdmin && (
        <div className="space-y-5 border-t border-[var(--border-strong)] pt-6">
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-[var(--admin-accent)]" />
            <h3 className="font-serif-letter text-lg font-bold text-[var(--text-primary)]">
              Bảng Quyền Hạn Admin — Người Quan Sát
            </h3>
          </div>

          {adminMsg && (
            <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-bg)] px-4 py-2.5 text-xs font-semibold text-[var(--admin-accent)]">
              {adminMsg}
            </div>
          )}

          {/* 1. Create Member Account */}
          <form onSubmit={handleAdminCreateMember} className="card-sanctuary rounded-3xl p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h4 className="flex items-center gap-1.5 text-sm font-bold text-[var(--text-primary)]">
                <UserPlus className="h-4 w-4 text-[var(--rose-primary)]" />
                Tạo tài khoản sẵn cho thành viên ({regularMembersCount}/{settings.maxMembers || 10} thành viên)
              </h4>
              <span className="text-[11px] text-[var(--text-secondary)]">
                Mật khẩu mặc định chung: <code>123456</code>
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              <input
                type="text"
                value={newFullName}
                onChange={(e) => {
                  const val = e.target.value;
                  setNewFullName(val);
                  setNewUsername(slugifyVietnameseUsername(val));
                }}
                placeholder="Họ và Tên (vd: Nguyễn Văn A)"
                required
                className="rounded-xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3 py-2 text-xs outline-none focus:border-[var(--rose-primary)]"
              />
              <input
                type="text"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                placeholder="Username (tự gợi ý)"
                required
                className="rounded-xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3 py-2 text-xs outline-none focus:border-[var(--rose-primary)]"
              />
              <input
                type="text"
                value={newUserPwd}
                onChange={(e) => setNewUserPwd(e.target.value)}
                placeholder="Mật khẩu (mặc định 123456)"
                className="rounded-xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3 py-2 text-xs outline-none focus:border-[var(--rose-primary)]"
              />
              <button
                type="submit"
                className="btn-rose inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
              >
                <Plus className="h-4 w-4" />
                Tạo tài khoản
              </button>
            </div>
          </form>

          {/* 2. Manage Member Accounts */}
          <div className="card-sanctuary overflow-hidden rounded-3xl">
            <div className="border-b border-[var(--border-soft)] bg-[var(--bg-soft)] px-5 py-3">
              <h4 className="text-sm font-bold text-[var(--text-primary)]">
                Quản lý tài khoản (Đổi tên, mật khẩu, biệt danh, xóa tài khoản)
              </h4>
            </div>
            <div className="divide-y divide-[var(--border-soft)] p-4">
              {members.map((m) => (
                <div
                  key={m.userId}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className="flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold text-white"
                      style={{ backgroundColor: m.avatarColor }}
                    >
                      {(m.displayName?.[0] || '🌸').toUpperCase()}
                    </div>
                    <div>
                      <p className="text-xs font-bold text-[var(--text-primary)]">
                        {m.fullName}{' '}
                        <span className="font-normal text-[var(--text-muted)]">(@{m.username})</span>
                        {m.role === 'admin' && (
                          <span className="ml-1.5 rounded-full bg-[var(--admin-bg)] px-2 py-0.5 text-[10px] text-[var(--admin-accent)]">
                            Admin
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        Biệt danh: {m.hasCustomNickname ? m.displayName : '(Chưa tự đặt biệt danh)'}
                        {m.isDefaultPassword ? ' • Đang dùng MK mặc định' : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => startEditMember(m)}
                      className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--rose-tint)]"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                      Sửa / Đổi MK
                    </button>
                    {m.username !== 'admin' && (
                      <button
                        type="button"
                        onClick={() => deleteMember(m)}
                        className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Xóa
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Edit Member Modal */}
          {editingMember && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm">
              <form
                onSubmit={saveEditedMember}
                className="card-sanctuary w-full max-w-md rounded-3xl p-6 space-y-3"
              >
                <h4 className="font-serif-letter text-base font-bold">
                  Chỉnh sửa: {editingMember.fullName}
                </h4>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Họ và Tên</label>
                  <input
                    type="text"
                    value={editFullName}
                    onChange={(e) => setEditFullName(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Tên đăng nhập (Username)</label>
                  <input
                    type="text"
                    value={editUsername}
                    disabled={editingMember.username === 'admin'}
                    onChange={(e) => setEditUsername(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3 py-2 text-xs disabled:opacity-60"
                  />
                </div>
                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <label className="font-semibold">
                      Biệt danh (&lt; 40 ký tự, để trống nếu muốn tự đặt lại)
                    </label>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {countGraphemes(editDisplayName)} / {MAX_NICKNAME_GRAPHEMES}
                    </span>
                  </div>
                  <input
                    type="text"
                    value={editDisplayName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEditDisplayName(
                        countGraphemes(val) <= MAX_NICKNAME_GRAPHEMES
                          ? val
                          : sliceGraphemes(val, MAX_NICKNAME_GRAPHEMES)
                      );
                    }}
                    className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">
                    Đặt lại mật khẩu mới (để trống nếu giữ nguyên)
                  </label>
                  <input
                    type="text"
                    value={editPassword}
                    onChange={(e) => setEditPassword(e.target.value)}
                    placeholder="Nhập mật khẩu mới (vd: 123456)"
                    className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3 py-2 text-xs"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditingMember(null)}
                    className="rounded-xl px-4 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-soft)]"
                  >
                    Hủy
                  </button>
                  <button type="submit" className="btn-rose rounded-xl px-4 py-2 text-xs font-semibold">
                    Lưu thay đổi
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* 3. System Settings & Database Cleanup */}
          <div className="grid gap-5 lg:grid-cols-2">
            <form onSubmit={saveSystemSettings} className="card-sanctuary rounded-3xl p-5 space-y-3">
              <h4 className="flex items-center gap-1.5 text-sm font-bold">
                <Settings className="h-4 w-4 text-[var(--rose-primary)]" />
                Tiêu điểm Trang chủ & Giới hạn KB Chat
              </h4>
              <div>
                <label className="mb-1 block text-xs font-semibold">Tiêu đề Tiêu điểm ghim</label>
                <input
                  type="text"
                  value={focusTitle}
                  onChange={(e) => setFocusTitle(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Lời nhắn cầu nguyện trong ngày</label>
                <textarea
                  rows={3}
                  value={focusBody}
                  onChange={(e) => setFocusBody(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Giới hạn Ảnh (KB)</label>
                  <input
                    type="number"
                    min={50}
                    max={5000}
                    value={maxImageKb}
                    onChange={(e) => setMaxImageKb(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Giới hạn Meme (KB)</label>
                  <input
                    type="number"
                    min={50}
                    max={3000}
                    value={maxMemeKb}
                    onChange={(e) => setMaxMemeKb(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <button type="submit" className="btn-rose rounded-xl px-4 py-2 text-xs font-semibold">
                Lưu cấu hình nhóm
              </button>
            </form>

            {/* Database Cleanup */}
            <div className="card-sanctuary rounded-3xl p-5 space-y-3">
              <h4 className="flex items-center gap-1.5 text-sm font-bold">
                <Database className="h-4 w-4 text-[var(--admin-accent)]" />
                Dọn dẹp & Xóa bớt Database cũ
              </h4>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                Dữ liệu được lưu vĩnh viễn trên Google Sheet & Google Drive của bạn. Khi muốn giải phóng dung lượng lâu dài, bạn có thể xóa bớt các mục cũ hơn số ngày tùy chọn tại đây (hoặc xóa trực tiếp trong file Google Sheet).
              </p>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Dữ liệu cần dọn</label>
                  <select
                    value={cleanupTarget}
                    onChange={(e) => setCleanupTarget(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3 py-2 text-xs"
                  >
                    <option value="chat">Tin nhắn Chat tổng</option>
                    <option value="notifications">Thông báo cũ</option>
                    <option value="answered_letters">Thư đã nhậm lời (Lời chứng)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Cũ hơn (số ngày)</label>
                  <input
                    type="number"
                    min={0}
                    value={cleanupDays}
                    onChange={(e) => setCleanupDays(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={runDatabaseCleanup}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Xóa bớt dữ liệu cũ
              </button>

              {/* GAS Connection box */}
              <div className="border-t border-[var(--border-soft)] pt-3">
                <label className="mb-1 block text-xs font-semibold">
                  URL Google Apps Script Web App
                </label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={gasUrlInput}
                    onChange={(e) => setGasUrlInput(e.target.value)}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className="flex-1 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={saveGasConnection}
                    className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-strong)] px-3 py-1.5 text-xs font-semibold hover:bg-[var(--rose-tint)]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Lưu
                  </button>
                </div>
                {gasMsg && <p className="mt-1.5 text-[11px] text-[var(--text-secondary)]">{gasMsg}</p>}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
