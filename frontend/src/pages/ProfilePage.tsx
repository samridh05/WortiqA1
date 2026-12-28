import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  ApiError,
  changePassword,
  getStats,
  updateProfile,
} from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { StatsResponse } from '../types/api';

const USERNAME_PATTERN = /^[a-z0-9_]{3,30}$/;

function getUserInitial(displayName: string): string {
  const trimmed = displayName.trim();
  return trimmed.length > 0 ? trimmed.charAt(0).toUpperCase() : '?';
}

function formatMemberSince(createdAt: string | null): string {
  if (!createdAt) return 'Active member';
  const parsed = new Date(createdAt);
  if (Number.isNaN(parsed.getTime())) return 'Active member';
  return `Member since ${parsed.toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
  })}`;
}

function formatAuthProvider(provider: string): string {
  switch (provider?.toUpperCase()) {
    case 'GOOGLE':
      return 'Google';
    case 'BOTH':
      return 'Google + Local';
    default:
      return 'Local Password';
  }
}

function extractApiError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.status === 0) {
      return 'Server is waking up or temporarily unreachable. Please try again in a few seconds.';
    }
    return err.message || fallback;
  }
  if (err instanceof Error && err.message.trim().length > 0) {
    return err.message;
  }
  return fallback;
}

export function ProfilePage(): JSX.Element {
  const { user, updateUser } = useAuth();

  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [username, setUsername] = useState(user?.username ?? '');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordNotice, setPasswordNotice] = useState<string | null>(null);

  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    setDisplayName(user.displayName);
    setUsername(user.username);
  }, [user]);

  useEffect(() => {
    const controller = new AbortController();
    setStatsLoading(true);
    getStats(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setStats(data);
        }
      })
      .catch(() => {
        // Keep stats summary optional if offline
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setStatsLoading(false);
        }
      });
    return () => controller.abort();
  }, []);

  if (!user) {
    return <div />;
  }

  const normalizedUsername = username.trim().toLowerCase();
  const profileDirty =
    displayName.trim() !== user.displayName || normalizedUsername !== user.username;

  const handleProfileSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setProfileError(null);
    setProfileNotice(null);

    const trimmedName = displayName.trim();
    if (trimmedName.length < 2 || trimmedName.length > 40) {
      setProfileError('Display name must be between 2 and 40 characters.');
      return;
    }
    if (!USERNAME_PATTERN.test(normalizedUsername)) {
      setProfileError(
        'Username must be 3–30 lowercase letters, numbers, or underscores.'
      );
      return;
    }

    setProfileSaving(true);
    try {
      const updated = await updateProfile({
        displayName: trimmedName,
        username: normalizedUsername,
      });
      updateUser(updated);
      setDisplayName(updated.displayName);
      setUsername(updated.username);
      setProfileNotice('Account details updated.');
    } catch (err) {
      setProfileError(extractApiError(err, 'Could not update profile details.'));
    } finally {
      setProfileSaving(false);
    }
  };

  const handlePasswordSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordNotice(null);

    if (user.hasPassword && !currentPassword) {
      setPasswordError('Please enter your current password.');
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }

    setPasswordSaving(true);
    try {
      const res = await changePassword({
        currentPassword: user.hasPassword ? currentPassword : '',
        newPassword,
      });
      updateUser(res.user);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordNotice(res.message);
    } catch (err) {
      setPasswordError(extractApiError(err, 'Could not update password.'));
    } finally {
      setPasswordSaving(false);
    }
  };

  return (
    <div className="w-full max-w-4xl mx-auto pt-2 pb-8 space-y-6">
      {/* Page Title */}
      <div>
        <h1 className="font-sans text-3xl font-semibold text-[#e2e2e2] tracking-tight">
          Profile
        </h1>
        <p className="text-sm text-[#e5bcc4]/80 mt-1">
          Manage your account details, username, and password.
        </p>
      </div>

      {/* Identity Header Card */}
      <section
        aria-label="Account Overview"
        className="rounded-xl bg-[#1c1b1b] border border-[#e2e2e2]/[0.08] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div className="flex items-center gap-4 min-w-0">
          <div
            aria-hidden="true"
            className="w-14 h-14 rounded-full bg-[#2a2a2a] border border-[#e2e2e2]/[0.1] flex items-center justify-center text-xl font-semibold text-[#ffb1c3] shrink-0"
          >
            {getUserInitial(user.displayName)}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-sans text-xl font-semibold text-[#e2e2e2] truncate">
                {user.displayName}
              </h2>
              <span className="text-sm text-[#00dbe9] font-medium">
                @{user.username}
              </span>
            </div>
            <p className="text-sm text-[#d6c2c5] truncate mt-0.5">{user.email}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:justify-end shrink-0">
          <span className="px-2.5 py-1 rounded-md bg-[#2a2a2a] border border-[#e2e2e2]/[0.08] text-xs font-medium text-[#e2e2e2]">
            {formatAuthProvider(user.authProvider)}
          </span>
          <span className="text-xs text-[#9e8d91] tabular-nums">
            {formatMemberSince(user.createdAt)}
          </span>
        </div>
      </section>

      {/* Two-Column Editorial Forms */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Account Details Form */}
        <section
          aria-label="Account Details"
          className="rounded-xl bg-[#1c1b1b] border border-[#e2e2e2]/[0.08] p-6"
        >
          <h3 className="font-sans text-lg font-semibold text-[#e2e2e2]">
            Account Details
          </h3>
          <p className="text-xs text-[#9e8d91] mt-1">
            Update how your name and handle appear across WortiqA1.
          </p>

          <form onSubmit={(e) => void handleProfileSubmit(e)} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="profile-display-name"
                className="block text-xs font-medium text-[#d6c2c5] mb-1.5"
              >
                Display Name
              </label>
              <input
                id="profile-display-name"
                type="text"
                required
                minLength={2}
                maxLength={40}
                value={displayName}
                onChange={(e) => {
                  setDisplayName(e.target.value);
                  setProfileError(null);
                  setProfileNotice(null);
                }}
                disabled={profileSaving}
                className="w-full rounded-lg bg-[#0e0e0e] border border-[#e2e2e2]/[0.12] px-3.5 py-2.5 text-sm text-[#e2e2e2] focus:outline-none focus:border-[#ffb1c3] transition-colors"
                placeholder="Your name"
              />
            </div>

            <div>
              <label
                htmlFor="profile-username"
                className="block text-xs font-medium text-[#d6c2c5] mb-1.5"
              >
                Username
              </label>
              <div className="flex items-center rounded-lg bg-[#0e0e0e] border border-[#e2e2e2]/[0.12] focus-within:border-[#ffb1c3] transition-colors overflow-hidden">
                <span className="pl-3.5 pr-1 text-sm text-[#9e8d91] select-none">
                  @
                </span>
                <input
                  id="profile-username"
                  type="text"
                  required
                  minLength={3}
                  maxLength={30}
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''));
                    setProfileError(null);
                    setProfileNotice(null);
                  }}
                  disabled={profileSaving}
                  className="w-full bg-transparent pr-3.5 py-2.5 text-sm text-[#e2e2e2] focus:outline-none"
                  placeholder="username"
                />
              </div>
              <p className="mt-1.5 text-[11px] text-[#9e8d91]">
                3–30 lowercase letters, numbers, or underscores.
              </p>
            </div>

            <div>
              <label
                htmlFor="profile-email"
                className="block text-xs font-medium text-[#d6c2c5] mb-1.5"
              >
                Email
              </label>
              <input
                id="profile-email"
                type="email"
                value={user.email}
                readOnly
                disabled
                className="w-full rounded-lg bg-[#161616] border border-[#e2e2e2]/[0.06] px-3.5 py-2.5 text-sm text-[#9e8d91] cursor-not-allowed"
              />
              <p className="mt-1.5 text-[11px] text-[#9e8d91]">
                Used for sign-in, Google linking, and password recovery.
              </p>
            </div>

            {profileError && (
              <div
                role="alert"
                className="rounded-lg bg-[#93000a]/30 border border-[#ffb4ab]/40 px-3.5 py-2.5 text-xs text-[#ffb4ab]"
              >
                {profileError}
              </div>
            )}

            {profileNotice && (
              <div
                role="status"
                className="rounded-lg bg-[#002f33]/70 border border-[#00a0aa]/50 px-3.5 py-2.5 text-xs text-[#7cf4ff]"
              >
                {profileNotice}
              </div>
            )}

            <button
              type="submit"
              disabled={profileSaving || !profileDirty}
              className="cta-primary px-5 py-2.5 rounded-lg text-sm font-semibold disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {profileSaving ? 'Saving changes...' : 'Save Changes'}
            </button>
          </form>
        </section>

        {/* Password & Security Form */}
        <section
          aria-label="Password and Security"
          className="rounded-xl bg-[#1c1b1b] border border-[#e2e2e2]/[0.08] p-6"
        >
          <h3 className="font-sans text-lg font-semibold text-[#e2e2e2]">
            Password &amp; Security
          </h3>
          <p className="text-xs text-[#9e8d91] mt-1">
            {user.hasPassword
              ? 'Change your account password.'
              : 'You currently sign in with Google. Set a password if you also want email sign-in.'}
          </p>

          <form onSubmit={(e) => void handlePasswordSubmit(e)} className="mt-5 space-y-4">
            {user.hasPassword && (
              <div>
                <label
                  htmlFor="profile-current-password"
                  className="block text-xs font-medium text-[#d6c2c5] mb-1.5"
                >
                  Current Password
                </label>
                <div className="relative">
                  <input
                    id="profile-current-password"
                    type={showCurrentPassword ? 'text' : 'password'}
                    required
                    value={currentPassword}
                    onChange={(e) => {
                      setCurrentPassword(e.target.value);
                      setPasswordError(null);
                      setPasswordNotice(null);
                    }}
                    disabled={passwordSaving}
                    className="w-full rounded-lg bg-[#0e0e0e] border border-[#e2e2e2]/[0.12] px-3.5 py-2.5 pr-11 text-sm text-[#e2e2e2] focus:outline-none focus:border-[#ffb1c3] transition-colors"
                    placeholder="Enter current password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPassword((prev) => !prev)}
                    aria-label={showCurrentPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9e8d91] hover:text-[#e2e2e2] p-1"
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      {showCurrentPassword ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="profile-new-password"
                className="block text-xs font-medium text-[#d6c2c5] mb-1.5"
              >
                {user.hasPassword ? 'New Password' : 'Create Password'}
              </label>
              <div className="relative">
                <input
                  id="profile-new-password"
                  type={showNewPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  maxLength={100}
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    setPasswordError(null);
                    setPasswordNotice(null);
                  }}
                  disabled={passwordSaving}
                  className="w-full rounded-lg bg-[#0e0e0e] border border-[#e2e2e2]/[0.12] px-3.5 py-2.5 pr-11 text-sm text-[#e2e2e2] focus:outline-none focus:border-[#ffb1c3] transition-colors"
                  placeholder="At least 8 characters"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((prev) => !prev)}
                  aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9e8d91] hover:text-[#e2e2e2] p-1"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    {showNewPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="profile-confirm-password"
                className="block text-xs font-medium text-[#d6c2c5] mb-1.5"
              >
                Confirm New Password
              </label>
              <input
                id="profile-confirm-password"
                type="password"
                required
                minLength={8}
                maxLength={100}
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  setPasswordError(null);
                  setPasswordNotice(null);
                }}
                disabled={passwordSaving}
                className="w-full rounded-lg bg-[#0e0e0e] border border-[#e2e2e2]/[0.12] px-3.5 py-2.5 text-sm text-[#e2e2e2] focus:outline-none focus:border-[#ffb1c3] transition-colors"
                placeholder="Re-enter new password"
              />
            </div>

            {passwordError && (
              <div
                role="alert"
                className="rounded-lg bg-[#93000a]/30 border border-[#ffb4ab]/40 px-3.5 py-2.5 text-xs text-[#ffb4ab]"
              >
                {passwordError}
              </div>
            )}

            {passwordNotice && (
              <div
                role="status"
                className="rounded-lg bg-[#002f33]/70 border border-[#00a0aa]/50 px-3.5 py-2.5 text-xs text-[#7cf4ff]"
              >
                {passwordNotice}
              </div>
            )}

            <button
              type="submit"
              disabled={passwordSaving}
              className="cta-secondary px-5 py-2.5 rounded-lg text-sm font-semibold disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {passwordSaving
                ? 'Updating password...'
                : user.hasPassword
                  ? 'Update Password'
                  : 'Set Password'}
            </button>
          </form>
        </section>
      </div>

      {/* Study Summary Snapshot */}
      <section
        aria-label="Study Summary"
        className="rounded-xl bg-[#1c1b1b] border border-[#e2e2e2]/[0.08] p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-sans text-base font-semibold text-[#e2e2e2]">
            Learning Summary
          </h3>
          <Link
            to="/stats"
            className="text-xs font-medium text-[#ffb1c3] hover:underline"
          >
            View full stats →
          </Link>
        </div>

        {statsLoading ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={idx}
                className="h-20 rounded-lg bg-[#161616] border border-[#e2e2e2]/[0.06]"
              />
            ))}
          </div>
        ) : stats ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-lg bg-[#161616] border border-[#e2e2e2]/[0.06] p-4">
              <p className="text-xs text-[#9e8d91]">Words Learned</p>
              <p className="mt-1 text-xl font-semibold text-[#e2e2e2] tabular-nums">
                {stats.totalLearned.toLocaleString()}
                <span className="text-xs font-normal text-[#9e8d91]">
                  {' '}
                  / {stats.totalWords.toLocaleString()}
                </span>
              </p>
            </div>
            <div className="rounded-lg bg-[#161616] border border-[#e2e2e2]/[0.06] p-4">
              <p className="text-xs text-[#9e8d91]">Due Today</p>
              <p className="mt-1 text-xl font-semibold text-[#00dbe9] tabular-nums">
                {stats.dueToday.toLocaleString()}
              </p>
            </div>
            <div className="rounded-lg bg-[#161616] border border-[#e2e2e2]/[0.06] p-4">
              <p className="text-xs text-[#9e8d91]">Accuracy</p>
              <p className="mt-1 text-xl font-semibold text-[#ffb1c3] tabular-nums">
                {Math.round(stats.accuracyPercent)}%
              </p>
            </div>
            <div className="rounded-lg bg-[#161616] border border-[#e2e2e2]/[0.06] p-4">
              <p className="text-xs text-[#9e8d91]">Total Attempts</p>
              <p className="mt-1 text-xl font-semibold text-[#e2e2e2] tabular-nums">
                {stats.totalAttempts.toLocaleString()}
              </p>
            </div>
          </div>
        ) : (
          <p className="text-xs text-[#9e8d91]">
            Study metrics are temporarily unavailable.
          </p>
        )}
      </section>
    </div>
  );
}
