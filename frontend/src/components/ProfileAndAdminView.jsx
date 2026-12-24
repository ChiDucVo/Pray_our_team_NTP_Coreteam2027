import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  Bookmark,
  BookOpen,
  Calendar,
  Check,
  Copy,
  Download,
  Edit3,
  Eye,
  EyeOff,
  HeartHandshake,
  KeyRound,
  Moon,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Smile,
  Sparkles,
  Sun,
  Trash2,
  UserPlus,
  Users,
  Wrench,
} from 'lucide-react';
import {
  callApi,
  createMutationId,
  getGasApiUrl,
  isProductionBuild,
  setDevGasApiUrl,
  setStoredToken,
} from '../services/api.js';
import { resetLocalDemoDb } from '../services/localStoreBackend.js';
import {
  buildViewQueryKey,
  getCachedViewQuery,
  setCachedViewQuery,
} from '../services/viewCache.js';
import {
  countGraphemes,
  formatDateVN,
  formatRelativeTime,
  getTodayDateKey,
  MAX_NICKNAME_GRAPHEMES,
  sliceGraphemes,
  slugifyVietnameseUsername,
  suggestAvailableUsername,
  validateNickname,
  validateSimplePassword,
} from '../utils/text.js';
import EmojiPickerPopover from './EmojiPickerPopover.jsx';
import NotificationSettingsPanel from './NotificationSettingsPanel.jsx';
import PostCard from './PostCard.jsx';

const AVATAR_COLORS = ['#D66885', '#74649B', '#C96D63', '#4B9377', '#C77B96', '#8E7AB5'];

const EMPTY_DEVOTION_FORM = (todayKey) => ({
  devotionId: '',
  dateKey: todayKey || getTodayDateKey(),
  title: '',
  verseRef: '',
  verseText: '',
  blessing: '',
  sourceNote: '',
  publishStatus: 'draft',
});

export default function ProfileAndAdminView({
  state,
  postActions,
  onOpenPost,
  onThemeChange,
  onReload,
  onPasswordUpdated,
  onNotifyToast,
  requestedSectionTab = '',
}) {
  const { user, settings, members = [], notifications = {}, todayKey, revisions } = state;
  const isAdmin = user.role === 'admin';
  const isProd = isProductionBuild();
  const revKey = JSON.stringify(revisions || {});

  const [sectionTab, setSectionTab] = useState(requestedSectionTab || 'settings'); // settings | push_notifications | bookmarks | my_posts | encouragements | admin
  useEffect(() => {
    if (requestedSectionTab) {
      setSectionTab(requestedSectionTab);
    }
  }, [requestedSectionTab]);
  const [adminTab, setAdminTab] = useState('devotions'); // devotions | members | followup | system

  // Personal Profile
  const [displayName, setDisplayName] = useState(user.displayName || user.fullName || '');
  const [avatarColor, setAvatarColor] = useState(user.avatarColor || '#D66885');
  const [showEmoji, setShowEmoji] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  // Change Password
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [showCurPw, setShowCurPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [savingPw, setSavingPw] = useState(false);

  // User Posts / Bookmarks
  const [userPostMode, setUserPostMode] = useState('my_posts'); // my_posts | my_praying
  const [loadedPosts, setLoadedPosts] = useState([]);
  const [loadingPosts, setLoadingPosts] = useState(false);

  // Dev GAS Config (non-prod only)
  const [gasUrlInput, setGasUrlInput] = useState(getGasApiUrl());

  // Admin: Members
  const [newFullName, setNewFullName] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newUsernameEdited, setNewUsernameEdited] = useState(false);
  const [newUserPw, setNewUserPw] = useState('123456');
  const [showNewUserPw, setShowNewUserPw] = useState(false);
  const [creatingMember, setCreatingMember] = useState(false);
  const [lastCreatedAccount, setLastCreatedAccount] = useState(null);
  const [lastResetAccount, setLastResetAccount] = useState(null);
  const [editingMemberId, setEditingMemberId] = useState('');
  const [showEditMemberPw, setShowEditMemberPw] = useState(false);
  const [editMemberForm, setEditMemberForm] = useState({
    fullName: '',
    username: '',
    displayName: '',
    newPassword: '',
  });
  const [savingMember, setSavingMember] = useState(false);

  // Admin: Daily Devotions (VIE1925)
  const [devotionsList, setDevotionsList] = useState([]);
  const [loadingDevotions, setLoadingDevotions] = useState(false);
  const [devForm, setDevForm] = useState(() => EMPTY_DEVOTION_FORM(todayKey));
  const [showDevPreview, setShowDevPreview] = useState(false);
  const [savingDevotion, setSavingDevotion] = useState(false);

  // Admin: Follow-up >30d & Year Summary & Export
  const [staleDays, setStaleDays] = useState(30);
  const [followUpPosts, setFollowUpPosts] = useState([]);
  const [followUpTotal, setFollowUpTotal] = useState(0);
  const [loadingFollowUp, setLoadingFollowUp] = useState(false);
  const currentYear = String(todayKey || getTodayDateKey()).slice(0, 4);
  const [summaryYear, setSummaryYear] = useState(currentYear);
  const [closingReflection, setClosingReflection] = useState('');
  const [nextYearDirection, setNextYearDirection] = useState('');
  const [summaryStatus, setSummaryStatus] = useState('draft');
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [savingSummary, setSavingSummary] = useState(false);
  const [exportYear, setExportYear] = useState(currentYear);
  const [exportingCsv, setExportingCsv] = useState(false);

  // Admin: Pinned Focus & Technical Log Cleanup
  const [pinnedTitle, setPinnedTitle] = useState(settings.pinnedFocusTitle || '');
  const [pinnedBody, setPinnedBody] = useState(settings.pinnedFocusBody || '');
  const [savingSettings, setSavingSettings] = useState(false);
  const [cleanupTarget, setCleanupTarget] = useState('notifications');
  const [cleanupDays, setCleanupDays] = useState(90);
  const [cleaningLogs, setCleaningLogs] = useState(false);

  function notify(text, type = 'success') {
    if (onNotifyToast) onNotifyToast(text, type);
  }

  useEffect(() => {
    setDisplayName(user.displayName || user.fullName || '');
    setAvatarColor(user.avatarColor || '#D66885');
  }, [user.userId, user.displayName, user.avatarColor]);

  useEffect(() => {
    setPinnedTitle(settings.pinnedFocusTitle || '');
    setPinnedBody(settings.pinnedFocusBody || '');
  }, [settings.pinnedFocusTitle, settings.pinnedFocusBody]);

  // Load Bookmark or My Posts when user opens those tabs (0ms cache / instant local seed + SWR)
  useEffect(() => {
    if (sectionTab !== 'bookmarks' && sectionTab !== 'my_posts') return;
    let active = true;
    const mode = sectionTab === 'bookmarks' ? 'bookmarks' : userPostMode;
    const cacheKey = buildViewQueryKey('profilePosts', { mode });
    const cached = getCachedViewQuery(cacheKey);
    if (cached && cached.revKey === revKey) {
      setLoadedPosts(cached.data || []);
      setLoadingPosts(false);
      return () => {
        active = false;
      };
    }

    if (cached?.data) {
      setLoadedPosts(cached.data);
    } else if (postActions?.getInstantSeedPosts) {
      const seed = postActions.getInstantSeedPosts((p) => {
        if (mode === 'bookmarks') return Boolean(p.isBookmarked);
        if (mode === 'my_posts') return Boolean(p.isMine);
        if (mode === 'my_praying') return Boolean(p.hasPrayed);
        return false;
      }, 30);
      if (seed.length > 0) setLoadedPosts(seed);
    }

    setLoadingPosts(true);
    callApi('getPosts', { mode, limit: 30 })
      .then((res) => {
        if (!active) return;
        const incoming = res.posts || [];
        if (postActions?.onIngestServerPost) {
          for (const item of incoming) postActions.onIngestServerPost(item);
        }
        setCachedViewQuery(cacheKey, revKey, incoming);
        setLoadedPosts(incoming);
      })
      .catch((err) => {
        if (active) notify(err.message || 'Không thể tải danh sách bài viết.', 'error');
      })
      .finally(() => {
        if (active) setLoadingPosts(false);
      });
    return () => {
      active = false;
    };
  }, [sectionTab, userPostMode, revKey]);

  // Load Admin Devotions
  async function loadAdminDevotions(forceRemote = false) {
    if (!isAdmin) return;
    const devCacheKey = buildViewQueryKey('adminDevotions', {});
    const devRev = String(revisions?.devotions || '');
    const cached = getCachedViewQuery(devCacheKey);
    if (!forceRemote && cached && cached.revKey === devRev) {
      setDevotionsList(cached.data || []);
      setLoadingDevotions(false);
      return;
    }
    if (cached?.data) setDevotionsList(cached.data);
    setLoadingDevotions(true);
    try {
      const res = await callApi('getDevotions', { scope: 'admin_all' });
      const list = res.devotions || [];
      setCachedViewQuery(devCacheKey, devRev, list);
      setDevotionsList(list);
    } catch (err) {
      notify(err.message || 'Không thể tải danh sách Lời Chúa.', 'error');
    } finally {
      setLoadingDevotions(false);
    }
  }

  async function loadFollowUpPosts(days = staleDays, forceRemote = false) {
    if (!isAdmin) return;
    const fuKey = buildViewQueryKey('adminFollowUp', { staleDays: Number(days || 30) });
    const cached = getCachedViewQuery(fuKey);
    if (!forceRemote && cached && cached.revKey === revKey) {
      setFollowUpPosts(cached.data.list || []);
      setFollowUpTotal(Number(cached.data.total ?? 0));
      setLoadingFollowUp(false);
      return;
    }
    if (cached?.data) {
      setFollowUpPosts(cached.data.list || []);
      setFollowUpTotal(Number(cached.data.total ?? 0));
    }
    setLoadingFollowUp(true);
    try {
      const res = await callApi('adminGetFollowUpPosts', {
        staleDays: Number(days || 30),
        limit: 30,
      });
      const list = (res.posts || []).slice(0, 30);
      const total = Number(res.totalCount ?? list.length);
      setCachedViewQuery(fuKey, revKey, { list, total });
      setFollowUpPosts(list);
      setFollowUpTotal(total);
    } catch (err) {
      notify(err.message || 'Không thể tải nan đề cần theo dõi.', 'error');
    } finally {
      setLoadingFollowUp(false);
    }
  }

  async function loadYearSummaryAdmin(yr, forceRemote = false) {
    const sumKey = buildViewQueryKey('adminYearSummary', { year: yr });
    const cached = getCachedViewQuery(sumKey);
    if (!forceRemote && cached && cached.revKey === revKey) {
      const refCached = cached.data;
      setClosingReflection(refCached?.closingReflection || '');
      setNextYearDirection(refCached?.nextYearDirection || '');
      setSummaryStatus(refCached?.publishStatus || 'draft');
      setLoadingSummary(false);
      return;
    }
    setLoadingSummary(true);
    try {
      const res = await callApi('getYearSummary', { year: yr });
      const ref = res.adminReflection || res.summary?.adminReflection || null;
      setCachedViewQuery(sumKey, revKey, ref);
      setClosingReflection(ref?.closingReflection || '');
      setNextYearDirection(ref?.nextYearDirection || '');
      setSummaryStatus(ref?.publishStatus || 'draft');
    } catch {
      // keep editable blank
    } finally {
      setLoadingSummary(false);
    }
  }

  useEffect(() => {
    if (!isAdmin || sectionTab !== 'admin') return;
    if (adminTab === 'devotions') loadAdminDevotions();
    if (adminTab === 'followup') loadFollowUpPosts(staleDays);
  }, [isAdmin, sectionTab, adminTab]);

  useEffect(() => {
    if (isAdmin && sectionTab === 'admin' && adminTab === 'followup') {
      loadYearSummaryAdmin(summaryYear);
    }
  }, [isAdmin, sectionTab, adminTab, summaryYear]);

  function handleNicknameChange(val) {
    setDisplayName(
      countGraphemes(val) <= MAX_NICKNAME_GRAPHEMES
        ? val
        : sliceGraphemes(val, MAX_NICKNAME_GRAPHEMES)
    );
  }

  async function handleSaveProfile(e) {
    e.preventDefault();
    const check = validateNickname(displayName);
    if (!check.valid) {
      notify(check.error, 'error');
      return;
    }
    setSavingProfile(true);
    try {
      await callApi('updateProfile', {
        displayName: check.value,
        avatarColor,
        clientMutationId: createMutationId(),
      });
      notify('Đã cập nhật hồ sơ hiển thị.');
      if (onReload) await onReload(true);
    } catch (err) {
      notify(err.message || 'Không thể cập nhật hồ sơ.', 'error');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePassword(e) {
    e.preventDefault();
    if (!curPw) {
      notify('Vui lòng nhập mật khẩu hiện tại.', 'error');
      return;
    }
    const pwCheck = validateSimplePassword(newPw);
    if (!pwCheck.valid) {
      notify(pwCheck.error, 'error');
      return;
    }
    if (newPw !== confirmPw) {
      notify('Mật khẩu xác nhận chưa trùng khớp.', 'error');
      return;
    }
    setSavingPw(true);
    try {
      const res = await callApi('changePassword', {
        currentPassword: curPw,
        newPassword: newPw,
        clientMutationId: createMutationId(),
      });
      setCurPw('');
      setNewPw('');
      setConfirmPw('');
      notify('Đã cập nhật mật khẩu mới và bảo mật phiên hiện tại.');
      if (res.newToken && onPasswordUpdated) {
        onPasswordUpdated(res.newToken, res.user);
      } else {
        if (res.newToken) setStoredToken(res.newToken);
        if (onReload) await onReload(true);
      }
    } catch (err) {
      notify(err.message || 'Không thể đổi mật khẩu.', 'error');
    } finally {
      setSavingPw(false);
    }
  }

  // Dev-only Backend Connection
  function handleSaveDevGas(e) {
    e.preventDefault();
    if (isProd) return;
    setDevGasApiUrl(gasUrlInput.trim());
    notify('Đã lưu URL Apps Script cho môi trường DEV. Bấm Làm mới để áp dụng.');
    if (onReload) onReload(true);
  }

  function handleResetLocalDemo() {
    if (isProd) return;
    if (!window.confirm('Khôi phục toàn bộ dữ liệu Local Demo về mặc định?')) return;
    resetLocalDemoDb();
    window.location.reload();
  }

  // Admin: Members
  const effectiveNewUsername = (newUsername.trim() || slugifyVietnameseUsername(newFullName)).toLowerCase();
  const createUsernameCheck = suggestAvailableUsername(effectiveNewUsername, members);

  async function handleCopyAccountInfo(info, typeLabel = 'khởi tạo') {
    if (!info) return;
    const text = `Họ tên: ${info.fullName}\nTài khoản: ${info.username}\nMật khẩu ${typeLabel}: ${info.password}`;
    try {
      await navigator.clipboard.writeText(text);
      notify('Đã sao chép thông tin tài khoản để gửi riêng cho thành viên.');
    } catch {
      notify('Không thể sao chép tự động — bạn hãy chọn và copy trực tiếp từ khung thông tin.', 'info');
    }
  }

  async function handleCreateMember(e) {
    e.preventDefault();
    const cleanFullName = newFullName.trim();
    if (!cleanFullName) {
      notify('Vui lòng nhập họ tên thành viên.', 'error');
      return;
    }
    const suggested = effectiveNewUsername;
    if (!/^[a-z0-9._-]{3,32}$/.test(suggested)) {
      notify('Tên đăng nhập chỉ gồm chữ thường không dấu, số, ".", "_", "-" (3–32 ký tự).', 'error');
      return;
    }
    if (createUsernameCheck.isDuplicate) {
      notify(
        `Tên đăng nhập "${suggested}" đã tồn tại. Gợi ý thử: ${createUsernameCheck.suggestion}`,
        'error'
      );
      return;
    }
    const initPassword = newUserPw === '' ? '123456' : newUserPw;
    const pwCheck = validateSimplePassword(initPassword);
    if (!pwCheck.valid) {
      notify(pwCheck.error, 'error');
      return;
    }
    setCreatingMember(true);
    try {
      await callApi('adminCreateUser', {
        fullName: cleanFullName,
        username: suggested,
        password: initPassword,
        clientMutationId: createMutationId(),
      });
      setLastCreatedAccount({
        fullName: cleanFullName,
        username: suggested,
        password: initPassword,
      });
      setNewFullName('');
      setNewUsername('');
      setNewUsernameEdited(false);
      setNewUserPw('123456');
      notify(`Đã tạo tài khoản "${suggested}".`);
      if (onReload) await onReload(true);
    } catch (err) {
      notify(err.message || 'Không thể tạo tài khoản.', 'error');
    } finally {
      setCreatingMember(false);
    }
  }

  function startEditMember(m) {
    setEditingMemberId(m.userId);
    setShowEditMemberPw(false);
    setEditMemberForm({
      fullName: m.fullName || '',
      username: m.username || '',
      displayName: m.displayName || '',
      newPassword: '',
    });
  }

  async function handleSaveMemberEdit(e) {
    e.preventDefault();
    const trimmedNewPw = editMemberForm.newPassword.trim();
    if (trimmedNewPw) {
      const pwCheck = validateSimplePassword(trimmedNewPw);
      if (!pwCheck.valid) {
        notify(pwCheck.error, 'error');
        return;
      }
    }
    setSavingMember(true);
    try {
      const payload = {
        userId: editingMemberId,
        fullName: editMemberForm.fullName.trim(),
        username: editMemberForm.username.trim(),
        displayName: editMemberForm.displayName.trim(),
        clientMutationId: createMutationId(),
      };
      if (trimmedNewPw) {
        payload.newPassword = trimmedNewPw;
      }
      await callApi('adminUpdateUser', payload);
      if (trimmedNewPw) {
        setLastResetAccount({
          fullName: payload.fullName,
          username: payload.username,
          password: trimmedNewPw,
        });
      }
      setEditingMemberId('');
      setShowEditMemberPw(false);
      notify(
        trimmedNewPw
          ? `Đã cập nhật thông tin & đặt lại mật khẩu cho "${payload.username}" (các phiên cũ đã bị thu hồi).`
          : 'Đã cập nhật tài khoản thành viên.'
      );
      if (onReload) await onReload(true);
    } catch (err) {
      notify(err.message || 'Không thể cập nhật tài khoản.', 'error');
    } finally {
      setSavingMember(false);
    }
  }

  async function handleToggleActiveMember(m) {
    try {
      await callApi('adminUpdateUser', {
        userId: m.userId,
        isActive: !m.isActive,
        clientMutationId: createMutationId(),
      });
      notify(m.isActive ? `Đã tạm khóa ${m.fullName}.` : `Đã kích hoạt lại ${m.fullName}.`);
      if (onReload) await onReload(true);
    } catch (err) {
      notify(err.message || 'Không thể thay đổi trạng thái.', 'error');
    }
  }

  async function handleDeleteMember(m) {
    if (!window.confirm(`Xác nhận xóa tài khoản "${m.fullName}" (${m.username})?`)) return;
    try {
      await callApi('adminDeleteUser', {
        userId: m.userId,
        clientMutationId: createMutationId(),
      });
      notify(`Đã xóa tài khoản ${m.fullName}.`);
      if (onReload) await onReload(true);
    } catch (err) {
      notify(err.message || 'Không thể xóa tài khoản.', 'error');
    }
  }

  // Admin: Daily Devotions
  async function handleSaveDevotion(publishStatus) {
    if (!devForm.title.trim() || !devForm.verseRef.trim() || !devForm.verseText.trim()) {
      notify('Vui lòng nhập đủ Chủ đề, Địa chỉ câu và Nguyên văn Kinh Thánh VIE1925.', 'error');
      return;
    }
    setSavingDevotion(true);
    try {
      await callApi('adminSaveDevotion', {
        ...devForm,
        publishStatus,
        clientMutationId: createMutationId(),
      });
      notify(
        publishStatus === 'published'
          ? `Đã xuất bản Lời Chúa ngày ${formatDateVN(devForm.dateKey)}.`
          : 'Đã lưu bản nháp Lời Chúa.'
      );
      setDevForm(EMPTY_DEVOTION_FORM(todayKey));
      await loadAdminDevotions(true);
      if (onReload) await onReload(true);
    } catch (err) {
      notify(err.message || 'Không thể lưu Lời Chúa.', 'error');
    } finally {
      setSavingDevotion(false);
    }
  }

  async function handleDeleteDevotion(devId) {
    if (!window.confirm('Xóa mục Lời Chúa này?')) return;
    try {
      await callApi('adminDeleteDevotion', { devotionId: devId, clientMutationId: createMutationId() });
      notify('Đã xóa Lời Chúa.');
      await loadAdminDevotions(true);
      if (onReload) await onReload(true);
    } catch (err) {
      notify(err.message || 'Không thể xóa.', 'error');
    }
  }

  function handleCopyDevotion(d) {
    setDevForm({
      devotionId: '',
      dateKey: todayKey || getTodayDateKey(),
      title: d.title || '',
      verseRef: d.verseRef || '',
      verseText: d.verseText || '',
      blessing: d.blessing || '',
      sourceNote: d.sourceNote || '',
      publishStatus: 'draft',
    });
    setShowDevPreview(false);
    notify('Đã sao chép nội dung sang biểu mẫu mới (hãy chọn ngày đích phù hợp).');
  }

  // Admin: Year Summary & CSV Export
  async function handleSaveYearSummary(publishStatus) {
    setSavingSummary(true);
    try {
      await callApi('adminSaveYearSummary', {
        year: summaryYear,
        closingReflection,
        nextYearDirection,
        publishStatus,
        clientMutationId: createMutationId(),
      });
      setSummaryStatus(publishStatus);
      notify(
        publishStatus === 'published'
          ? `Đã xuất bản Lời tổng kết năm ${summaryYear}.`
          : `Đã lưu nháp tổng kết năm ${summaryYear}.`
      );
    } catch (err) {
      notify(err.message || 'Không thể lưu tổng kết năm.', 'error');
    } finally {
      setSavingSummary(false);
    }
  }

  async function handleExportCsv() {
    setExportingCsv(true);
    try {
      const res = await callApi('adminExportReport', { year: exportYear });
      const blob = new Blob([`\uFEFF${res.csvContent || ''}`], {
        type: 'text/csv;charset=utf-8;',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = res.fileName || `pray_team_report_${exportYear}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      notify(`Đã xuất báo cáo ${res.rowCount || 0} bản ghi (đã ẩn danh hoàn toàn bài ẩn danh).`);
    } catch (err) {
      notify(err.message || 'Không thể xuất báo cáo.', 'error');
    } finally {
      setExportingCsv(false);
    }
  }

  // Admin: Pinned & Cleanup
  async function handleSavePinnedSettings(e) {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await callApi('adminUpdateSettings', {
        pinnedFocusTitle: pinnedTitle,
        pinnedFocusBody: pinnedBody,
        clientMutationId: createMutationId(),
      });
      notify('Đã cập nhật Tiêu điểm cầu nguyện trên Trang chủ.');
      if (onReload) await onReload(true);
    } catch (err) {
      notify(err.message || 'Không thể lưu cài đặt.', 'error');
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleCleanupLogs() {
    const label = cleanupTarget === 'notifications' ? 'Thông báo cũ' : 'Mutation Ledger kỹ thuật';
    if (
      !window.confirm(
        `Dọn "${label}" cũ hơn ${cleanupDays} ngày? Dữ liệu Nan đề, Cảm tạ, Bình luận và Lời Chúa KHÔNG bị ảnh hưởng.`
      )
    ) {
      return;
    }
    setCleaningLogs(true);
    try {
      const res = await callApi('adminCleanupTechnicalLogs', {
        target: cleanupTarget,
        olderThanDays: Number(cleanupDays || 90),
        clientMutationId: createMutationId(),
      });
      notify(`Đã dọn ${res.deletedCount ?? 0} bản ghi log kỹ thuật cũ.`);
      if (onReload) await onReload(true);
    } catch (err) {
      notify(err.message || 'Không thể dọn log kỹ thuật.', 'error');
    } finally {
      setCleaningLogs(false);
    }
  }

  const nickCount = countGraphemes(displayName);
  const memberOnlyCount = members.filter((m) => m.role !== 'admin' && m.isActive).length;
  const personalEncouragements = (notifications.personal || []).slice(0, 40);

  return (
    <div className="min-w-0 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-lg font-bold text-white shadow-sm"
            style={{ backgroundColor: avatarColor }}
          >
            {sliceGraphemes(displayName || '🌸', 1).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate font-serif-letter text-lg font-bold text-[var(--text-primary)]">
                {user.displayName || user.fullName}
              </h2>
              {isAdmin && (
                <span className="rounded-full bg-[var(--rose-tint)] px-2.5 py-0.5 text-[10px] font-bold text-[var(--rose-primary)]">
                  🛡️ Admin • Người quan sát
                </span>
              )}
              {user.isDefaultPassword && (
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-semibold text-amber-800">
                  Nên đổi mật khẩu mặc định
                </span>
              )}
            </div>
            <p className="truncate text-xs text-[var(--text-secondary)]">
              Tài khoản: <span className="font-semibold">@{user.username}</span> • {user.fullName}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onThemeChange && onThemeChange(state.theme === 'dark' ? 'light' : 'dark')}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--rose-tint)]"
        >
          {state.theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          {state.theme === 'dark' ? 'Giao diện Sáng' : 'Chế độ Đêm'}
        </button>
      </div>

      {/* Sub-Navigation Pills */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'settings', label: 'Hồ sơ & Bảo mật', icon: KeyRound },
          { id: 'push_notifications', label: 'Cài đặt thông báo', icon: BellRing },
          { id: 'bookmarks', label: 'Sổ cầu nguyện cá nhân', icon: Bookmark },
          { id: 'my_posts', label: 'Bài của tôi & Hiệp ý', icon: BookOpen },
          { id: 'encouragements', label: 'Khích lệ riêng nhận được', icon: HeartHandshake },
          ...(isAdmin ? [{ id: 'admin', label: 'Quản trị Core Team', icon: ShieldCheck }] : []),
        ].map((tab) => {
          const Icon = tab.icon;
          const active = sectionTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSectionTab(tab.id)}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-2xl px-3.5 py-2 text-xs font-semibold transition ${
                active ? 'tab-active-rose' : 'tab-inactive'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: SETTINGS & PASSWORD */}
      {sectionTab === 'settings' && (
        <div className="grid gap-5 lg:grid-cols-2">
          {/* Edit Nickname + Avatar */}
          <form onSubmit={handleSaveProfile} className="card-sanctuary rounded-3xl p-5">
            <h3 className="mb-1 text-sm font-bold text-[var(--text-primary)]">
              🌸 Biệt danh & Màu nhận diện
            </h3>
            <p className="mb-4 text-xs text-[var(--text-secondary)]">
              Giới hạn dưới 40 ký tự ({MAX_NICKNAME_GRAPHEMES} ký tự gồm cả chữ, khoảng trắng và emoji).
            </p>

            <div className="space-y-4">
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <label className="font-semibold text-[var(--text-secondary)]">Tên hiển thị</label>
                  <span
                    className={`font-semibold ${
                      nickCount >= 34 ? 'text-[var(--group-accent)]' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {nickCount} / {MAX_NICKNAME_GRAPHEMES}
                  </span>
                </div>
                <div className="relative flex items-center gap-2">
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => handleNicknameChange(e.target.value)}
                    className="min-w-0 flex-1 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--rose-primary)]"
                    placeholder="VD: Minh Anh 🌸"
                  />
                  <button
                    type="button"
                    onClick={() => setShowEmoji((v) => !v)}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-soft)] text-[var(--rose-primary)] hover:bg-[var(--rose-tint)]"
                    title="Chọn emoji"
                  >
                    <Smile className="h-4 w-4" />
                  </button>
                  {showEmoji && (
                    <EmojiPickerPopover
                      align="right"
                      onSelect={(em) => handleNicknameChange(`${displayName}${em}`)}
                      onClose={() => setShowEmoji(false)}
                    />
                  )}
                </div>
              </div>

              <div>
                <label className="mb-2 block text-xs font-semibold text-[var(--text-secondary)]">
                  Màu đại diện
                </label>
                <div className="flex flex-wrap gap-2.5">
                  {AVATAR_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setAvatarColor(c)}
                      className={`h-8 w-8 rounded-full transition ${
                        avatarColor === c ? 'scale-110 ring-2 ring-[var(--text-primary)] ring-offset-2' : ''
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={savingProfile}
                className="btn-rose inline-flex min-h-[40px] items-center gap-2 rounded-2xl px-5 py-2 text-xs font-semibold"
              >
                <Save className="h-3.5 w-3.5" />
                {savingProfile ? 'Đang lưu...' : 'Lưu biệt danh'}
              </button>
            </div>
          </form>

          {/* Change Password */}
          <form onSubmit={handleChangePassword} className="card-sanctuary rounded-3xl p-5">
            <h3 className="mb-1 text-sm font-bold text-[var(--text-primary)]">
              🔑 Đổi mật khẩu cá nhân
            </h3>
            <p className="mb-3 text-xs text-[var(--text-secondary)]">
              Đặt mật khẩu đơn giản tối thiểu 6 ký tự (chấp nhận chữ, số hoặc kết hợp; không bắt buộc chữ hoa hay ký tự đặc biệt). Sau khi đổi, các phiên cũ trên thiết bị khác sẽ tự động đăng xuất.
            </p>
            {user.isDefaultPassword && (
              <p className="mb-3 rounded-2xl bg-[var(--rose-tint)] px-3 py-2 text-[11px] text-[var(--text-secondary)]">
                💡 Bạn đang dùng mật khẩu khởi tạo <strong>123456</strong>. Bạn vẫn có thể sử dụng bình thường hoặc đổi sang mật khẩu riêng bên dưới nếu muốn.
              </p>
            )}

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  Mật khẩu hiện tại
                </label>
                <div className="relative">
                  <input
                    type={showCurPw ? 'text' : 'password'}
                    value={curPw}
                    onChange={(e) => setCurPw(e.target.value)}
                    autoComplete="current-password"
                    className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] py-2.5 pr-10 pl-3.5 text-sm outline-none focus:border-[var(--rose-primary)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurPw((v) => !v)}
                    aria-label="Hiện hoặc ẩn mật khẩu hiện tại"
                    className="absolute top-1/2 right-3 -translate-y-1/2 rounded-lg p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    {showCurPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  Mật khẩu mới (tối thiểu 6 ký tự)
                </label>
                <div className="relative">
                  <input
                    type={showNewPw ? 'text' : 'password'}
                    value={newPw}
                    onChange={(e) => setNewPw(e.target.value)}
                    minLength={6}
                    autoComplete="new-password"
                    className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] py-2.5 pr-10 pl-3.5 text-sm outline-none focus:border-[var(--rose-primary)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPw((v) => !v)}
                    aria-label="Hiện hoặc ẩn mật khẩu mới"
                    className="absolute top-1/2 right-3 -translate-y-1/2 rounded-lg p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    {showNewPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  Nhập lại mật khẩu mới
                </label>
                <div className="relative">
                  <input
                    type={showConfirmPw ? 'text' : 'password'}
                    value={confirmPw}
                    onChange={(e) => setConfirmPw(e.target.value)}
                    minLength={6}
                    autoComplete="new-password"
                    className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] py-2.5 pr-10 pl-3.5 text-sm outline-none focus:border-[var(--rose-primary)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPw((v) => !v)}
                    aria-label="Hiện hoặc ẩn mật khẩu xác nhận"
                    className="absolute top-1/2 right-3 -translate-y-1/2 rounded-lg p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    {showConfirmPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <button
                type="submit"
                disabled={savingPw}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-soft)] px-5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--rose-tint)]"
              >
                <KeyRound className="h-3.5 w-3.5" />
                {savingPw ? 'Đang cập nhật...' : 'Lưu thay đổi'}
              </button>
            </div>
          </form>

          {/* Environment & Storage Notice */}
          <div className="card-sanctuary rounded-3xl p-5 lg:col-span-2">
            <h3 className="mb-1 text-sm font-bold text-[var(--text-primary)]">
              🌐 Trạng thái kết nối & Bảo mật
            </h3>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              Phiên bản v2 chỉ lưu token phiên đăng nhập an toàn (không lưu mật khẩu gốc trên trình duyệt).
              {isProd
                ? ' Môi trường Production khóa cấu hình backend tin cậy để bảo vệ dữ liệu Core Team.'
                : ' Bạn đang ở chế độ Development / TEST nên có thể cấu hình riêng URL Apps Script TEST bên dưới.'}
            </p>

            {!isProd && (
              <form onSubmit={handleSaveDevGas} className="mt-4 space-y-3 border-t border-[var(--border-soft)] pt-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">
                    DEV / TEST ONLY
                  </span>
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    Google Apps Script Web App URL (Để trống nếu dùng Local Demo)
                  </span>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="url"
                    value={gasUrlInput}
                    onChange={(e) => setGasUrlInput(e.target.value)}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className="min-w-0 flex-1 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3.5 py-2 text-xs outline-none focus:border-[var(--rose-primary)]"
                  />
                  <button
                    type="submit"
                    className="btn-rose shrink-0 rounded-2xl px-4 py-2 text-xs font-semibold"
                  >
                    Lưu URL DEV
                  </button>
                  <button
                    type="button"
                    onClick={handleResetLocalDemo}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-soft)] px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--rose-tint)]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Reset Local Demo
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* TAB 1B: MOBILE WEB PUSH NOTIFICATION SETTINGS */}
      {sectionTab === 'push_notifications' && (
        <NotificationSettingsPanel notify={onNotifyToast} initialPushConfig={state.pushConfig} />
      )}

      {/* TAB 2: PRIVATE BOOKMARKS (SỔ CẦU NGUYỆN CÁ NHÂN) */}
      {sectionTab === 'bookmarks' && (
        <div className="space-y-4">
          <div className="card-sanctuary rounded-2xl p-4 text-xs text-[var(--text-secondary)]">
            🔖 <strong>Sổ cầu nguyện cá nhân:</strong> Danh sách bài đăng bạn đã lưu để tiện cầu nguyện hằng ngày. Chỉ riêng bạn nhìn thấy danh sách đã lưu này.
          </div>
          {loadingPosts && loadedPosts.length === 0 ? (
            <div className="card-sanctuary rounded-3xl p-8 text-center text-xs text-[var(--text-muted)]">
              <RefreshCw className="mx-auto mb-2 h-5 w-5 animate-spin text-[var(--rose-primary)]" />
              Đang tải Sổ cầu nguyện cá nhân...
            </div>
          ) : loadedPosts.length === 0 ? (
            <div className="card-sanctuary rounded-3xl p-8 text-center text-xs text-[var(--text-secondary)]">
              Bạn chưa lưu nan đề hoặc lời cảm tạ nào vào Sổ cá nhân. Hãy bấm biểu tượng 🔖 trên bất kỳ bài đăng nào nhé!
            </div>
          ) : (
            <div className="space-y-4">
              {loadingPosts && (
                <div className="flex items-center gap-2 text-[11px] font-medium text-[var(--text-secondary)]">
                  <RefreshCw className="h-3.5 w-3.5 animate-spin text-[var(--rose-primary)]" />
                  Đang cập nhật dữ liệu mới nhất...
                </div>
              )}
              {loadedPosts
                .map((p) => (postActions?.resolvePost ? postActions.resolvePost(p) : p))
                .filter(Boolean)
                .map((resolved) => {
                  const { resolvePost, getOptimisticPosts, onIngestServerPost, ...cardHandlers } =
                    postActions || {};
                  return (
                    <PostCard
                      key={resolved.postId}
                      post={resolved}
                      currentUser={user}
                      {...cardHandlers}
                      onOpenDetail={() => onOpenPost(resolved.postId)}
                    />
                  );
                })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: MY POSTS & MY PRAYING */}
      {sectionTab === 'my_posts' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'my_posts', label: '📝 Bài tôi đã đăng' },
              { id: 'my_praying', label: '🙏 Bài tôi đang hiệp ý' },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setUserPostMode(m.id)}
                className={`rounded-2xl px-4 py-2 text-xs font-semibold transition ${
                  userPostMode === m.id ? 'tab-active-lavender' : 'tab-inactive'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {loadingPosts && loadedPosts.length === 0 ? (
            <div className="card-sanctuary rounded-3xl p-8 text-center text-xs text-[var(--text-muted)]">
              <RefreshCw className="mx-auto mb-2 h-5 w-5 animate-spin text-[var(--rose-primary)]" />
              Đang tải...
            </div>
          ) : loadedPosts.length === 0 ? (
            <div className="card-sanctuary rounded-3xl p-8 text-center text-xs text-[var(--text-secondary)]">
              Chưa có bài viết nào trong mục này.
            </div>
          ) : (
            <div className="space-y-4">
              {loadingPosts && (
                <div className="flex items-center gap-2 text-[11px] font-medium text-[var(--text-secondary)]">
                  <RefreshCw className="h-3.5 w-3.5 animate-spin text-[var(--rose-primary)]" />
                  Đang đồng bộ danh sách...
                </div>
              )}
              {loadedPosts
                .map((p) => (postActions?.resolvePost ? postActions.resolvePost(p) : p))
                .filter(Boolean)
                .map((resolved) => {
                  const { resolvePost, getOptimisticPosts, onIngestServerPost, ...cardHandlers } =
                    postActions || {};
                  return (
                    <PostCard
                      key={resolved.postId}
                      post={resolved}
                      currentUser={user}
                      {...cardHandlers}
                      onOpenDetail={() => onOpenPost(resolved.postId)}
                    />
                  );
                })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: PRIVATE ENCOURAGEMENTS RECEIVED */}
      {sectionTab === 'encouragements' && (
        <div className="space-y-3">
          <div className="card-sanctuary rounded-2xl p-4 text-xs text-[var(--text-secondary)]">
            💌 <strong>Khích lệ riêng bạn nhận được:</strong> Các tin nhắn khích lệ và tương tác riêng tư từ thành viên khác gửi vào nan đề/cảm tạ của bạn (được bảo mật riêng tư theo quyền truy cập).
          </div>
          {personalEncouragements.length === 0 ? (
            <div className="card-sanctuary rounded-3xl p-8 text-center text-xs text-[var(--text-secondary)]">
              Bạn chưa nhận được lời khích lệ riêng mới nào.
            </div>
          ) : (
            <div className="space-y-2.5">
              {personalEncouragements.map((n) => (
                <button
                  key={n.notifId}
                  type="button"
                  onClick={() => n.refLetterId && onOpenPost(n.refLetterId)}
                  className="card-sanctuary block w-full rounded-2xl p-4 text-left transition hover:border-[var(--rose-primary)]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-bold text-[var(--text-primary)]">{n.title}</p>
                    <span className="shrink-0 text-[10px] text-[var(--text-muted)]">
                      {formatRelativeTime(n.createdAt)}
                    </span>
                  </div>
                  {n.body && (
                    <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-[var(--text-secondary)]">
                      {n.body}
                    </p>
                  )}
                  {n.refLetterId && (
                    <p className="mt-2 text-[11px] font-semibold text-[var(--rose-primary)]">
                      Xem bài viết liên quan →
                    </p>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: ADMIN PANEL */}
      {sectionTab === 'admin' && isAdmin && (
        <div className="space-y-5">
          {/* Anonymity Guarantee Banner */}
          <div className="rounded-3xl border border-[var(--lavender-border)] bg-[var(--lavender-bg)] p-4 text-xs text-[var(--lavender-accent)]">
            <p className="font-bold">🔒 Cam kết bảo mật ẩn danh trên giao diện Admin</p>
            <p className="mt-1 leading-relaxed">
              Chế độ xem danh tính người gửi ẩn danh đã được tắt hoàn toàn trên ứng dụng và báo cáo xuất file. Admin (Người quan sát) vẫn có thể theo dõi tiến độ các nan đề lâu chưa cập nhật và gửi lời khích lệ riêng trực tiếp qua bài đăng mà không làm lộ danh tính tác giả.
            </p>
          </div>

          {/* Admin Sub-tabs */}
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'devotions', label: '📖 Lời Chúa mỗi ngày (VIE1925)' },
              { id: 'members', label: `👥 Thành viên (${memberOnlyCount}/${settings.maxMembers || 10})` },
              { id: 'followup', label: '🕯️ Theo dõi & Tổng kết năm' },
              { id: 'system', label: '⚙️ Tiêu điểm & Dọn log' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setAdminTab(t.id)}
                className={`rounded-2xl px-3.5 py-2 text-xs font-semibold transition ${
                  adminTab === t.id ? 'tab-active-neutral' : 'tab-inactive'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* ADMIN SUB-TAB A: DAILY DEVOTIONS (VIE1925) */}
          {adminTab === 'devotions' && (
            <div className="grid gap-5 lg:grid-cols-12">
              <div className="card-sanctuary rounded-3xl p-5 lg:col-span-7">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[var(--text-primary)]">
                      {devForm.devotionId ? '✏️ Chỉnh sửa Lời Chúa' : '📖 Soạn Lời Chúa mỗi ngày (VIE1925)'}
                    </h3>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Vui lòng nhập nguyên văn Kinh Thánh Bản Truyền Thống 1925 (không tự chỉnh sửa câu gốc).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowDevPreview((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-soft)] px-3 py-1.5 text-[11px] font-semibold text-[var(--text-primary)]"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    {showDevPreview ? 'Ẩn xem trước' : 'Xem trước'}
                  </button>
                </div>

                {showDevPreview && (
                  <div className="mb-4 rounded-2xl border border-[var(--border-soft)] bg-gradient-to-br from-[#FBF4EB] to-[#FDF1F4] p-4 dark:from-[#2C2024] dark:to-[#241B1E]">
                    <div className="mb-1 flex items-center justify-between text-[10px] font-bold uppercase text-[var(--rose-primary)]">
                      <span>Xem trước Trang chủ • {formatDateVN(devForm.dateKey)}</span>
                      <span>Bản Truyền Thống 1925 (VIE1925)</span>
                    </div>
                    <p className="font-serif-letter text-base font-bold text-[var(--text-primary)]">
                      {devForm.title || '(Chưa nhập chủ đề)'}
                    </p>
                    <blockquote className="mt-2 border-l-2 border-[var(--rose-primary)] pl-3 font-serif-letter text-xs italic text-[var(--text-primary)]">
                      “{devForm.verseText || '...'}”
                      {devForm.verseRef && (
                        <footer className="mt-1 font-sans text-[11px] font-semibold not-italic text-[var(--rose-primary)]">
                          — {devForm.verseRef} (VIE1925)
                        </footer>
                      )}
                    </blockquote>
                    {devForm.blessing && (
                      <p className="mt-2 text-xs text-[var(--text-secondary)]">🌸 {devForm.blessing}</p>
                    )}
                    {devForm.sourceNote && (
                      <p className="mt-1 text-[11px] text-[var(--text-muted)]">💬 {devForm.sourceNote}</p>
                    )}
                  </div>
                )}

                <div className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                        Ngày hiển thị (Giờ VN)
                      </label>
                      <input
                        type="date"
                        value={devForm.dateKey}
                        onChange={(e) => setDevForm((p) => ({ ...p, dateKey: e.target.value }))}
                        className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3.5 py-2 text-xs outline-none focus:border-[var(--rose-primary)]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                        Địa chỉ câu Kinh Thánh
                      </label>
                      <input
                        type="text"
                        value={devForm.verseRef}
                        onChange={(e) => setDevForm((p) => ({ ...p, verseRef: e.target.value }))}
                        placeholder="VD: Phi-líp 4:6-7"
                        className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3.5 py-2 text-xs outline-none focus:border-[var(--rose-primary)]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                      Chủ đề cầu nguyện trong ngày
                    </label>
                    <input
                      type="text"
                      value={devForm.title}
                      onChange={(e) => setDevForm((p) => ({ ...p, title: e.target.value }))}
                      placeholder="VD: Bình an trong Chúa khi đối diện thử thách"
                      className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3.5 py-2 text-xs outline-none focus:border-[var(--rose-primary)]"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                      Nguyên văn Kinh Thánh (Bản Truyền Thống 1925 - VIE1925)
                    </label>
                    <textarea
                      rows={3}
                      value={devForm.verseText}
                      onChange={(e) => setDevForm((p) => ({ ...p, verseText: e.target.value }))}
                      placeholder="Dán nguyên văn câu Kinh Thánh VIE1925..."
                      className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3.5 py-2 text-xs leading-relaxed outline-none focus:border-[var(--rose-primary)]"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                      Lời chúc (tùy chọn)
                    </label>
                    <input
                      type="text"
                      value={devForm.blessing}
                      onChange={(e) => setDevForm((p) => ({ ...p, blessing: e.target.value }))}
                      placeholder="Chúc cả nhóm một ngày mới tràn ngập bình an..."
                      className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3.5 py-2 text-xs outline-none focus:border-[var(--rose-primary)]"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                      Lời chia sẻ từ nhóm trưởng (tùy chọn)
                    </label>
                    <textarea
                      rows={2}
                      value={devForm.sourceNote}
                      onChange={(e) => setDevForm((p) => ({ ...p, sourceNote: e.target.value }))}
                      placeholder="Gợi ý suy ngẫm hoặc điểm cầu nguyện trọng tâm..."
                      className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3.5 py-2 text-xs outline-none focus:border-[var(--rose-primary)]"
                    />
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      disabled={savingDevotion}
                      onClick={() => handleSaveDevotion('published')}
                      className="btn-rose inline-flex items-center gap-1.5 rounded-2xl px-4 py-2 text-xs font-semibold"
                    >
                      <Check className="h-3.5 w-3.5" />
                      {devForm.dateKey > todayKey ? 'Lên lịch xuất bản' : 'Xuất bản Lời Chúa'}
                    </button>
                    <button
                      type="button"
                      disabled={savingDevotion}
                      onClick={() => handleSaveDevotion('draft')}
                      className="inline-flex items-center gap-1.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-soft)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)]"
                    >
                      <Save className="h-3.5 w-3.5" /> Lưu nháp
                    </button>
                    {devForm.devotionId && (
                      <button
                        type="button"
                        onClick={() => setDevForm(EMPTY_DEVOTION_FORM(todayKey))}
                        className="rounded-2xl px-3 py-2 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        Hủy sửa
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* History List */}
              <div className="card-sanctuary rounded-3xl p-5 lg:col-span-5">
                <div className="mb-3 flex items-center justify-between">
                  <h4 className="text-sm font-bold text-[var(--text-primary)]">
                    Lịch sử & Lên lịch ({devotionsList.length})
                  </h4>
                  <button
                    type="button"
                    onClick={() => loadAdminDevotions(true)}
                    className="rounded-xl p-1.5 text-[var(--text-secondary)] hover:bg-[var(--rose-tint)]"
                    title="Tải lại"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${loadingDevotions ? 'animate-spin' : ''}`} />
                  </button>
                </div>

                <div className="max-h-[480px] space-y-2.5 overflow-y-auto pr-1">
                  {devotionsList.length === 0 ? (
                    <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                      Chưa có Lời Chúa nào được lưu.
                    </p>
                  ) : (
                    devotionsList.map((d) => {
                      const isToday = d.dateKey === todayKey;
                      const isFuture = d.dateKey > todayKey;
                      return (
                        <div
                          key={d.devotionId}
                          className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] p-3 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className="font-bold text-[var(--text-primary)]">
                              📅 {formatDateVN(d.dateKey)}
                              {isToday && ' (Hôm nay)'}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                d.publishStatus === 'draft'
                                  ? 'bg-amber-100 text-amber-800'
                                  : isFuture
                                  ? 'bg-[var(--lavender-bg)] text-[var(--lavender-accent)]'
                                  : 'bg-[var(--mint-bg)] text-[var(--mint-accent)]'
                              }`}
                            >
                              {d.publishStatus === 'draft'
                                ? 'Bản nháp'
                                : isFuture
                                ? 'Đã lên lịch'
                                : 'Đã xuất bản'}
                            </span>
                          </div>
                          <p className="mt-1 font-semibold text-[var(--text-primary)]">{d.title}</p>
                          <p className="text-[11px] text-[var(--rose-primary)]">{d.verseRef}</p>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setDevForm({
                                  devotionId: d.devotionId,
                                  dateKey: d.dateKey,
                                  title: d.title,
                                  verseRef: d.verseRef,
                                  verseText: d.verseText,
                                  blessing: d.blessing || '',
                                  sourceNote: d.sourceNote || '',
                                  publishStatus: d.publishStatus,
                                });
                                setShowDevPreview(false);
                              }}
                              className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-soft)] px-2.5 py-1 text-[10px] font-semibold hover:bg-[var(--rose-tint)]"
                            >
                              <Edit3 className="h-3 w-3" /> Sửa
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopyDevotion(d)}
                              className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-soft)] px-2.5 py-1 text-[10px] font-semibold hover:bg-[var(--rose-tint)]"
                            >
                              <Copy className="h-3 w-3" /> Nhân bản
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteDevotion(d.devotionId)}
                              className="inline-flex items-center gap-1 rounded-xl border border-red-200 px-2.5 py-1 text-[10px] font-semibold text-red-600 hover:bg-red-50"
                            >
                              <Trash2 className="h-3 w-3" /> Xóa
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ADMIN SUB-TAB B: MEMBERS MANAGEMENT */}
          {adminTab === 'members' && (
            <div className="space-y-5">
              <form onSubmit={handleCreateMember} className="card-sanctuary rounded-3xl p-5">
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
                    <UserPlus className="h-4 w-4 text-[var(--rose-primary)]" />
                    Tạo tài khoản Core Team ({memberOnlyCount}/{settings.maxMembers || 10})
                  </h3>
                  <span className="rounded-full bg-[var(--bg-soft)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)]">
                    Vai trò mặc định: Member
                  </span>
                </div>
                <p className="mb-3 text-xs text-[var(--text-secondary)]">
                  Tự động gợi ý username từ họ tên (Admin chỉnh sửa được trước khi tạo). Mật khẩu khởi tạo mặc định <code className="font-bold">123456</code> (tối thiểu 6 ký tự).
                </p>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                      Họ và tên
                    </label>
                    <input
                      type="text"
                      value={newFullName}
                      onChange={(e) => {
                        const val = e.target.value;
                        setNewFullName(val);
                        if (!newUsernameEdited) {
                          setNewUsername(slugifyVietnameseUsername(val));
                        }
                      }}
                      placeholder="VD: Trần Lâm Phương Nhi"
                      className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3.5 py-2 text-xs outline-none focus:border-[var(--rose-primary)]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                      Tên đăng nhập (có thể sửa)
                    </label>
                    <input
                      type="text"
                      value={newUsername}
                      onChange={(e) => {
                        const nextVal = e.target.value.toLowerCase();
                        setNewUsername(nextVal);
                        setNewUsernameEdited(Boolean(nextVal.trim()));
                      }}
                      placeholder="VD: tranlamphuongnhi"
                      className={`w-full rounded-2xl border bg-[var(--bg-main)] px-3.5 py-2 text-xs outline-none ${
                        createUsernameCheck.isDuplicate
                          ? 'border-amber-500 focus:border-amber-600'
                          : 'border-[var(--border-soft)] focus:border-[var(--rose-primary)]'
                      }`}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                      Mật khẩu khởi tạo (≥6 ký tự)
                    </label>
                    <div className="relative">
                      <input
                        type={showNewUserPw ? 'text' : 'password'}
                        value={newUserPw}
                        onChange={(e) => setNewUserPw(e.target.value)}
                        placeholder="123456"
                        className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] py-2 pr-9 pl-3.5 text-xs outline-none focus:border-[var(--rose-primary)]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewUserPw((v) => !v)}
                        aria-label="Hiện hoặc ẩn mật khẩu khởi tạo"
                        className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        {showNewUserPw ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>

                {createUsernameCheck.isDuplicate && (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
                    <span className="flex items-center gap-1.5 font-medium">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                      Tên đăng nhập <strong>@{createUsernameCheck.normalized}</strong> đã tồn tại.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setNewUsername(createUsernameCheck.suggestion);
                        setNewUsernameEdited(true);
                      }}
                      className="rounded-xl bg-amber-200/80 px-2.5 py-1 font-bold text-amber-950 hover:bg-amber-300"
                    >
                      Dùng gợi ý: @{createUsernameCheck.suggestion}
                    </button>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={creatingMember || createUsernameCheck.isDuplicate}
                  className="btn-rose mt-3 inline-flex items-center gap-1.5 rounded-2xl px-4 py-2 text-xs font-semibold disabled:opacity-60"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {creatingMember ? 'Đang tạo...' : 'Tạo tài khoản'}
                </button>

                {lastCreatedAccount && (
                  <div className="mt-3 rounded-2xl border border-[var(--mint-border)] bg-[var(--mint-bg)] p-3 text-xs text-[var(--text-primary)]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-bold text-[var(--mint-accent)]">
                        ✅ Đã tạo tài khoản thành công (chỉ hiển thị tạm thời để sao chép gửi riêng):
                      </p>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleCopyAccountInfo(lastCreatedAccount, 'khởi tạo')}
                          className="inline-flex items-center gap-1 rounded-xl border border-[var(--mint-border)] bg-[var(--bg-card)] px-2.5 py-1 text-[11px] font-semibold text-[var(--mint-accent)] hover:opacity-90"
                        >
                          <Copy className="h-3 w-3" />
                          Sao chép thông tin tài khoản
                        </button>
                        <button
                          type="button"
                          onClick={() => setLastCreatedAccount(null)}
                          className="rounded-xl px-2 py-1 text-[11px] text-[var(--text-muted)] hover:underline"
                        >
                          Đóng
                        </button>
                      </div>
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                      Họ tên: <strong>{lastCreatedAccount.fullName}</strong> • Tài khoản:{' '}
                      <strong>{lastCreatedAccount.username}</strong> • Mật khẩu khởi tạo:{' '}
                      <code>{lastCreatedAccount.password}</code>
                    </p>
                  </div>
                )}

                {lastResetAccount && (
                  <div className="mt-3 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-soft)] p-3 text-xs text-[var(--text-primary)]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-bold text-[var(--rose-primary)]">
                        🔑 Đã đặt lại mật khẩu cho @{lastResetAccount.username}:
                      </p>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleCopyAccountInfo(lastResetAccount, 'mới')}
                          className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-2.5 py-1 text-[11px] font-semibold hover:bg-[var(--rose-tint)]"
                        >
                          <Copy className="h-3 w-3" />
                          Sao chép
                        </button>
                        <button
                          type="button"
                          onClick={() => setLastResetAccount(null)}
                          className="rounded-xl px-2 py-1 text-[11px] text-[var(--text-muted)] hover:underline"
                        >
                          Đóng
                        </button>
                      </div>
                    </div>
                    <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                      Mật khẩu mới tạm thời: <code>{lastResetAccount.password}</code> (các phiên cũ của thành viên đã bị thu hồi).
                    </p>
                  </div>
                )}
              </form>

              <div className="card-sanctuary overflow-hidden rounded-3xl">
                <div className="border-b border-[var(--border-soft)] bg-[var(--bg-soft)] px-5 py-3 text-xs font-bold text-[var(--text-primary)]">
                  Danh sách tài khoản Core Team ({members.length})
                </div>
                <div className="divide-y divide-[var(--border-soft)]">
                  {members.map((m) => (
                    <div key={m.userId} className="p-4">
                      {editingMemberId === m.userId ? (
                        <form onSubmit={handleSaveMemberEdit} className="grid gap-2.5 sm:grid-cols-4">
                          <input
                            type="text"
                            value={editMemberForm.fullName}
                            onChange={(e) => setEditMemberForm((p) => ({ ...p, fullName: e.target.value }))}
                            placeholder="Họ tên"
                            className="rounded-xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3 py-1.5 text-xs"
                          />
                          <input
                            type="text"
                            value={editMemberForm.username}
                            onChange={(e) =>
                              setEditMemberForm((p) => ({ ...p, username: e.target.value.toLowerCase() }))
                            }
                            disabled={m.username === 'admin'}
                            placeholder="Username"
                            className="rounded-xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3 py-1.5 text-xs disabled:opacity-60"
                          />
                          <input
                            type="text"
                            value={editMemberForm.displayName}
                            onChange={(e) =>
                              setEditMemberForm((p) => ({ ...p, displayName: e.target.value }))
                            }
                            placeholder="Biệt danh (trống để reset)"
                            className="rounded-xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3 py-1.5 text-xs"
                          />
                          <div className="flex gap-1.5">
                            <div className="relative flex-1">
                              <input
                                type={showEditMemberPw ? 'text' : 'password'}
                                value={editMemberForm.newPassword}
                                onChange={(e) =>
                                  setEditMemberForm((p) => ({ ...p, newPassword: e.target.value }))
                                }
                                placeholder="Đặt lại MK mới (≥6 ký tự)"
                                className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--bg-main)] py-1.5 pr-8 pl-3 text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => setShowEditMemberPw((v) => !v)}
                                aria-label="Hiện hoặc ẩn mật khẩu đặt lại"
                                className="absolute top-1/2 right-2 -translate-y-1/2 p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                              >
                                {showEditMemberPw ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setEditMemberForm((p) => ({ ...p, newPassword: '123456' }))
                              }
                              title="Điền nhanh mật khẩu mặc định 123456"
                              className="shrink-0 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-soft)] px-2.5 py-1.5 text-[11px] font-semibold hover:bg-[var(--rose-tint)]"
                            >
                              123456
                            </button>
                          </div>
                          <div className="flex gap-2 sm:col-span-4">
                            <button
                              type="submit"
                              disabled={savingMember}
                              className="btn-rose rounded-xl px-4 py-1.5 text-xs font-semibold"
                            >
                              {savingMember ? 'Đang lưu...' : 'Lưu thay đổi'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingMemberId('')}
                              className="rounded-xl border border-[var(--border-soft)] px-3 py-1.5 text-xs"
                            >
                              Hủy
                            </button>
                          </div>
                        </form>
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <div
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                              style={{ backgroundColor: m.avatarColor || '#D66885' }}
                            >
                              {sliceGraphemes(m.displayName || m.fullName || '👤', 1).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-xs font-bold text-[var(--text-primary)]">
                                {m.displayName || '(Chưa đặt biệt danh)'}{' '}
                                <span className="font-normal text-[var(--text-muted)]">({m.fullName})</span>
                              </p>
                              <p className="text-[11px] text-[var(--text-secondary)]">
                                @{m.username} • {m.role === 'admin' ? 'Admin' : 'Thành viên'} •{' '}
                                {m.isActive ? (
                                  <span className="text-[var(--mint-accent)]">Đang hoạt động</span>
                                ) : (
                                  <span className="text-red-500">Đã tạm khóa</span>
                                )}
                              </p>
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => startEditMember(m)}
                              className="rounded-xl border border-[var(--border-soft)] px-3 py-1 text-[11px] font-semibold hover:bg-[var(--rose-tint)]"
                            >
                              Sửa / Đổi MK
                            </button>
                            {m.username !== 'admin' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleToggleActiveMember(m)}
                                  className="rounded-xl border border-[var(--border-soft)] px-3 py-1 text-[11px] font-semibold hover:bg-[var(--bg-soft)]"
                                >
                                  {m.isActive ? 'Tạm khóa' : 'Mở khóa'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteMember(m)}
                                  className="rounded-xl border border-red-200 px-3 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-50"
                                >
                                  Xóa
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ADMIN SUB-TAB C: STALE PRAYERS FOLLOW-UP + YEAR SUMMARY + CSV EXPORT */}
          {adminTab === 'followup' && (
            <div className="space-y-5">
              {/* Stale Follow-up */}
              <div className="card-sanctuary rounded-3xl p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[var(--text-primary)]">
                      🕯️ Nan đề lâu chưa cập nhật (&gt;{staleDays} ngày)
                      {followUpTotal > 0 ? ` — Tổng ${followUpTotal} bài` : ''}
                    </h3>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Giúp nhóm trưởng quan tâm và gửi lời khích lệ riêng (hiển thị tối đa 30 bài cũ nhất chưa cập nhật). Đối với bài ẩn danh, tác giả vẫn được giữ kín danh tính.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={staleDays}
                      onChange={(e) => {
                        const d = Number(e.target.value);
                        setStaleDays(d);
                        loadFollowUpPosts(d, true);
                      }}
                      className="rounded-xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3 py-1.5 text-xs"
                    >
                      <option value={14}>&gt; 14 ngày</option>
                      <option value={30}>&gt; 30 ngày (mặc định)</option>
                      <option value={60}>&gt; 60 ngày</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => loadFollowUpPosts(staleDays, true)}
                      className="rounded-xl border border-[var(--border-soft)] p-2 hover:bg-[var(--rose-tint)]"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${loadingFollowUp ? 'animate-spin' : ''}`} />
                    </button>
                  </div>
                </div>

                {loadingFollowUp && followUpPosts.length === 0 ? (
                  <p className="rounded-2xl bg-[var(--bg-main)] p-4 text-center text-xs text-[var(--text-muted)]">
                    Đang tải danh sách nan đề cần theo dõi...
                  </p>
                ) : followUpPosts.length === 0 ? (
                  <p className="rounded-2xl bg-[var(--bg-main)] p-4 text-center text-xs text-[var(--text-muted)]">
                    Hiện không có nan đề nào quá {staleDays} ngày chưa được cập nhật ✨
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {followUpPosts.map((p) => (
                      <div
                        key={p.postId}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] p-3.5 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-[var(--text-primary)]">
                            {p.title || '(Không tiêu đề)'}
                          </p>
                          <p className="text-[11px] text-[var(--text-secondary)]">
                            Tác giả: <strong>{p.authorDisplay}</strong> • Gửi {formatDateVN(p.createdAt)} •{' '}
                            {p.prayerCount || 0} hiệp ý
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onOpenPost(p.postId)}
                          className="btn-rose shrink-0 rounded-xl px-3.5 py-1.5 text-[11px] font-semibold"
                        >
                          Xem & Gửi khích lệ
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Year Summary Editor */}
              <div className="card-sanctuary rounded-3xl p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[var(--text-primary)]">
                      ✨ Lời Tổng Kết “Một Năm Trong Ân Điển”
                    </h3>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Soạn lời tổng kết hành trình cùng Chúa và định hướng năm mới cho mục Hành trình.
                    </p>
                  </div>
                  <input
                    type="number"
                    min="2024"
                    max="2035"
                    value={summaryYear}
                    onChange={(e) => setSummaryYear(String(e.target.value))}
                    className="w-24 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3 py-1.5 text-xs font-bold"
                  />
                </div>
                <div className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                      Lời tổng kết cuối năm ({summaryYear})
                    </label>
                    <textarea
                      rows={3}
                      value={closingReflection}
                      onChange={(e) => setClosingReflection(e.target.value)}
                      placeholder="Nhìn lại một năm qua, Chúa đã thành tín gìn giữ Core Team như thế nào..."
                      className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3.5 py-2 text-xs outline-none focus:border-[var(--rose-primary)]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                      Định hướng năm mới
                    </label>
                    <textarea
                      rows={2}
                      value={nextYearDirection}
                      onChange={(e) => setNextYearDirection(e.target.value)}
                      placeholder="Trọng tâm đời sống cầu nguyện & phục vụ sắp tới..."
                      className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3.5 py-2 text-xs outline-none focus:border-[var(--rose-primary)]"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={savingSummary}
                      onClick={() => handleSaveYearSummary('published')}
                      className="btn-rose rounded-2xl px-4 py-2 text-xs font-semibold"
                    >
                      Xuất bản tổng kết ({summaryYear})
                    </button>
                    <button
                      type="button"
                      disabled={savingSummary}
                      onClick={() => handleSaveYearSummary('draft')}
                      className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-soft)] px-4 py-2 text-xs font-semibold"
                    >
                      Lưu nháp
                    </button>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {loadingSummary
                        ? 'Đang tải dữ liệu năm...'
                        : `Trạng thái hiện tại: ${summaryStatus === 'published' ? 'Đã xuất bản' : 'Bản nháp'}`}
                    </span>
                  </div>
                </div>
              </div>

              {/* Safe CSV Export */}
              <div className="card-sanctuary rounded-3xl p-5">
                <h3 className="mb-1 text-sm font-bold text-[var(--text-primary)]">
                  📥 Xuất báo cáo tổng kết năm (CSV An toàn)
                </h3>
                <p className="mb-3 text-xs text-[var(--text-secondary)]">
                  File CSV được chống lỗi thực thi công thức Excel và luôn giữ nguyên nhãn “Thành viên ẩn danh” cho các bài viết chọn ẩn danh.
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  <input
                    type="number"
                    min="2024"
                    max="2035"
                    value={exportYear}
                    onChange={(e) => setExportYear(String(e.target.value))}
                    className="w-24 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3 py-2 text-xs font-bold"
                  />
                  <button
                    type="button"
                    disabled={exportingCsv}
                    onClick={handleExportCsv}
                    className="btn-rose inline-flex items-center gap-1.5 rounded-2xl px-4 py-2 text-xs font-semibold"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {exportingCsv ? 'Đang xuất...' : `Tải file CSV năm ${exportYear}`}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ADMIN SUB-TAB D: PINNED FOCUS & TECHNICAL LOG CLEANUP */}
          {adminTab === 'system' && (
            <div className="grid gap-5 lg:grid-cols-2">
              <form onSubmit={handleSavePinnedSettings} className="card-sanctuary rounded-3xl p-5">
                <h3 className="mb-1 text-sm font-bold text-[var(--text-primary)]">
                  📌 Tiêu điểm cầu nguyện ghim trên Trang chủ
                </h3>
                <p className="mb-3 text-xs text-[var(--text-secondary)]">
                  Hiển thị gọn trên Trang chủ cùng với thẻ Lời Chúa hôm nay.
                </p>
                <div className="space-y-3">
                  <input
                    type="text"
                    value={pinnedTitle}
                    onChange={(e) => setPinnedTitle(e.target.value)}
                    placeholder="Tiêu đề tiêu điểm..."
                    className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3.5 py-2 text-xs outline-none focus:border-[var(--rose-primary)]"
                  />
                  <textarea
                    rows={3}
                    value={pinnedBody}
                    onChange={(e) => setPinnedBody(e.target.value)}
                    placeholder="Nội dung khích lệ hoặc lưu ý chung..."
                    className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3.5 py-2 text-xs outline-none focus:border-[var(--rose-primary)]"
                  />
                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="btn-rose inline-flex items-center gap-1.5 rounded-2xl px-4 py-2 text-xs font-semibold"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {savingSettings ? 'Đang lưu...' : 'Lưu Tiêu điểm'}
                  </button>
                </div>
              </form>

              <div className="card-sanctuary rounded-3xl p-5">
                <h3 className="mb-1 flex items-center gap-1.5 text-sm font-bold text-[var(--text-primary)]">
                  <Wrench className="h-4 w-4 text-[var(--rose-primary)]" />
                  Dọn log kỹ thuật (Bảo toàn dữ liệu lịch sử)
                </h3>
                <p className="mb-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                  Chỉ dọn thông báo cũ hoặc ledger chống trùng giao dịch để giữ bảng nhẹ. Tuyệt đối KHÔNG xóa Nan đề, Cảm tạ, Lời Chúa hay Bình luận qua nhiều năm.
                </p>
                <div className="space-y-3">
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <select
                      value={cleanupTarget}
                      onChange={(e) => setCleanupTarget(e.target.value)}
                      className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3.5 py-2 text-xs"
                    >
                      <option value="notifications">Thông báo cũ (Notifications)</option>
                      <option value="mutation_ledger">Log chống trùng (MutationLedger)</option>
                    </select>
                    <select
                      value={cleanupDays}
                      onChange={(e) => setCleanupDays(Number(e.target.value))}
                      className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3.5 py-2 text-xs"
                    >
                      <option value={30}>Cũ hơn 30 ngày</option>
                      <option value={60}>Cũ hơn 60 ngày</option>
                      <option value={90}>Cũ hơn 90 ngày (Khuyên dùng)</option>
                      <option value={180}>Cũ hơn 180 ngày</option>
                    </select>
                  </div>
                  <button
                    type="button"
                    disabled={cleaningLogs}
                    onClick={handleCleanupLogs}
                    className="inline-flex items-center gap-1.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {cleaningLogs ? 'Đang dọn log...' : 'Thực hiện dọn log kỹ thuật'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
