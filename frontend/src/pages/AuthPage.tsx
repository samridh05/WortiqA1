import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ApiError,
  forgotPassword,
  resetPassword,
  verifyOtp,
} from '../api/client';
import { useAuth } from '../context/AuthContext';

type AuthMode = 'login' | 'register' | 'reset';
type ResetStep = 'email' | 'otp' | 'newPassword';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_PATTERN = /^\d{6}$/;
const GOOGLE_GSI_SRC = 'https://accounts.google.com/gsi/client';
const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '').trim();

const EDITORIAL_ROWS: ReadonlyArray<{ label: string; tag: string }> = [
  { label: '12 Chapters · A1.1 to A1.2', tag: 'Structured' },
  { label: '1,956 PDF-verified entries · der / die / das & verb forms', tag: 'Verified' },
  { label: 'SM-2 spaced review · Due queue, typed recall & AI tutor', tag: 'Adaptive' },
];

interface GoogleCredentialResponse {
  credential?: string;
}

interface GoogleIdentityAccounts {
  id: {
    initialize: (config: {
      client_id: string;
      callback: (response: GoogleCredentialResponse) => void;
    }) => void;
    renderButton: (
      parent: HTMLElement,
      options: {
        theme: 'outline' | 'filled_blue' | 'filled_black';
        shape: 'rectangular' | 'pill' | 'circle' | 'square';
        size: 'large' | 'medium' | 'small';
        text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
        logo_alignment?: 'left' | 'center';
        width?: number;
      }
    ) => void;
  };
}

declare global {
  interface Window {
    google?: {
      accounts?: GoogleIdentityAccounts;
    };
  }
}

function extractAuthError(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 0) {
      return 'Server is waking up or temporarily unreachable. Please wait a few seconds and try again.';
    }
    return err.message || 'Authentication failed. Please try again.';
  }
  if (err instanceof Error && err.message.trim().length > 0) {
    return err.message;
  }
  return 'Something went wrong. Please try again.';
}

export function AuthPage(): JSX.Element {
  const { user, loading, login, register, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const modeParam = searchParams.get('mode');

  const [mode, setMode] = useState<AuthMode>(() =>
    modeParam === 'register' ? 'register' : 'login'
  );
  const [resetStep, setResetStep] = useState<ResetStep>('email');

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [resending, setResending] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [googleScriptError, setGoogleScriptError] = useState(false);

  const googleButtonRef = useRef<HTMLDivElement | null>(null);
  const googleHandlerRef = useRef<(response: GoogleCredentialResponse) => void>(() => {});
  const [googleButtonWidth, setGoogleButtonWidth] = useState<number>(320);

  useEffect(() => {
    if (modeParam === 'register') {
      setMode('register');
      setError(null);
      setNotice(null);
    } else if (modeParam === 'login') {
      setMode('login');
      setError(null);
      setNotice(null);
    }
  }, [modeParam]);

  useEffect(() => {
    googleHandlerRef.current = (response: GoogleCredentialResponse) => {
      const idToken = response.credential?.trim();
      if (!idToken) {
        setError('Google sign-in did not return a valid credential.');
        return;
      }
      setError(null);
      setNotice(null);
      setSubmitting(true);
      loginWithGoogle(idToken)
        .then(() => {
          navigate('/learn', { replace: true });
        })
        .catch((err: unknown) => {
          setError(extractAuthError(err));
        })
        .finally(() => {
          setSubmitting(false);
        });
    };
  }, [loginWithGoogle, navigate]);

  const showGoogleSection = GOOGLE_CLIENT_ID.length > 0 && mode !== 'reset';

  useEffect(() => {
    if (!showGoogleSection || loading || user) {
      return;
    }

    let cancelled = false;

    const renderGoogleButton = () => {
      if (cancelled || !googleButtonRef.current || !window.google?.accounts?.id) {
        return;
      }
      googleButtonRef.current.innerHTML = '';
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: (res) => googleHandlerRef.current(res),
      });
      const parentWidth = googleButtonRef.current.parentElement?.clientWidth || 320;
      const buttonWidth = Math.min(360, Math.max(220, parentWidth));
      setGoogleButtonWidth(buttonWidth);
      window.google.accounts.id.renderButton(googleButtonRef.current, {
        theme: 'filled_black',
        shape: 'pill',
        size: 'large',
        text: 'continue_with',
        logo_alignment: 'left',
        width: buttonWidth,
      });
      setGoogleScriptError(false);
    };

    if (window.google?.accounts?.id) {
      renderGoogleButton();
      return () => {
        cancelled = true;
      };
    }

    const existingScript = document.querySelector<HTMLScriptElement>(
      `script[src="${GOOGLE_GSI_SRC}"]`
    );

    const handleLoad = () => renderGoogleButton();
    const handleError = () => {
      if (!cancelled) {
        setGoogleScriptError(true);
      }
    };

    if (existingScript) {
      existingScript.addEventListener('load', handleLoad);
      existingScript.addEventListener('error', handleError);
      return () => {
        cancelled = true;
        existingScript.removeEventListener('load', handleLoad);
        existingScript.removeEventListener('error', handleError);
      };
    }

    const script = document.createElement('script');
    script.src = GOOGLE_GSI_SRC;
    script.async = true;
    script.defer = true;
    script.addEventListener('load', handleLoad);
    script.addEventListener('error', handleError);
    document.head.appendChild(script);

    return () => {
      cancelled = true;
      script.removeEventListener('load', handleLoad);
      script.removeEventListener('error', handleError);
    };
  }, [showGoogleSection, loading, user]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#131313] text-[#e2e2e2] flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="flex items-center gap-2.5">
            <img
              src="/wortiq-logo.png"
              alt="WortiqA1"
              className="w-7 h-7 rounded-lg object-cover border border-white/10 shrink-0"
            />
            <span className="text-xl font-semibold tracking-tight text-[#e2e2e2]">
              WortiqA1
            </span>
          </div>
          <div className="w-7 h-7 rounded-full border-2 border-[#5c3f45]/50 border-t-[#ffb1c3] animate-spin" />
        </div>
      </div>
    );
  }

  if (user) {
    return <Navigate to="/learn" replace />;
  }

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError(null);
    setNotice(null);
    if (nextMode === 'reset') {
      setResetStep('email');
      setOtp('');
      setNewPassword('');
      setShowNewPassword(false);
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const trimmedEmail = email.trim();
    const trimmedName = displayName.trim();

    if (mode === 'register') {
      if (trimmedName.length < 2 || trimmedName.length > 40) {
        setError('Display name must be between 2 and 40 characters.');
        return;
      }
    }

    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    if (mode === 'login' && password.length === 0) {
      setError('Please enter your password.');
      return;
    }

    if (mode === 'register' && password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login({ email: trimmedEmail, password });
      } else {
        await register({
          displayName: trimmedName,
          email: trimmedEmail,
          password,
        });
      }
      navigate('/learn', { replace: true });
    } catch (err) {
      setError(extractAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const trimmedEmail = email.trim();
    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    if (resetStep === 'email') {
      setSubmitting(true);
      try {
        const res = await forgotPassword({ email: trimmedEmail });
        setNotice(res.message);
        setOtp('');
        setResetStep('otp');
      } catch (err) {
        setError(extractAuthError(err));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const trimmedOtp = otp.trim();
    if (!OTP_PATTERN.test(trimmedOtp)) {
      setError('Please enter the 6-digit verification code.');
      return;
    }

    if (resetStep === 'otp') {
      setSubmitting(true);
      try {
        const res = await verifyOtp({ email: trimmedEmail, otp: trimmedOtp });
        setNotice(res.message);
        setResetStep('newPassword');
      } catch (err) {
        setError(extractAuthError(err));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (newPassword.length < 8 || newPassword.length > 100) {
      setError('Password must be between 8 and 100 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await resetPassword({
        email: trimmedEmail,
        otp: trimmedOtp,
        newPassword,
      });
      setMode('login');
      setResetStep('email');
      setPassword('');
      setOtp('');
      setNewPassword('');
      setShowNewPassword(false);
      setNotice(res.message);
    } catch (err) {
      setError(extractAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    const trimmedEmail = email.trim();
    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    setError(null);
    setNotice(null);
    setResending(true);
    try {
      const res = await forgotPassword({ email: trimmedEmail });
      setOtp('');
      setNotice(res.message);
    } catch (err) {
      setError(extractAuthError(err));
    } finally {
      setResending(false);
    }
  };

  const resetSteps: { key: ResetStep; label: string }[] = [
    { key: 'email', label: 'Email' },
    { key: 'otp', label: 'Code' },
    { key: 'newPassword', label: 'Password' },
  ];
  const currentResetIndex = resetSteps.findIndex((s) => s.key === resetStep);

  return (
    <div className="min-h-screen bg-[#131313] text-[#e2e2e2] flex flex-col">
      {/* Minimal Header Matching Application Chrome */}
      <header className="w-full border-b border-[#e2e2e2]/[0.08]">
        <div className="max-w-6xl mx-auto h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5 group focus:outline-none">
            <img
              src="/wortiq-logo.png"
              alt="WortiqA1"
              className="w-7 h-7 rounded-lg object-cover border border-white/10 shrink-0"
            />
            <span className="text-[16px] leading-none font-semibold tracking-tight text-[#e2e2e2] group-hover:text-white transition-colors duration-150">
              WortiqA1
            </span>
          </Link>

          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-[14px] font-medium text-[#d6c2c5] hover:text-[#e2e2e2] transition-colors duration-150"
          >
            <span className="material-symbols-outlined text-[16px]">arrow_back</span>
            <span>Back to curriculum</span>
          </Link>
        </div>
      </header>

      {/* Asymmetric Editorial Split */}
      <main className="flex-1 flex items-center">
        <div className="max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-10 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">
          {/* Left Editorial Column (6 cols) */}
          <section className="lg:col-span-6 space-y-8 order-2 lg:order-1">
            <div className="space-y-3">
              <p className="text-[12px] font-medium text-[#ffb1c3]">
                WortiqA1 · German A1
              </p>
              <h1 className="text-3xl sm:text-[40px] leading-[1.14] font-semibold tracking-[-0.02em] text-[#e2e2e2]">
                Continue your daily German A1 deck.
              </h1>
            </div>

            <div className="border-t border-[#e2e2e2]/[0.08]">
              {EDITORIAL_ROWS.map((row) => (
                <div
                  key={row.label}
                  className="py-4 border-b border-[#e2e2e2]/[0.08] flex items-center justify-between gap-4"
                >
                  <span className="text-[14px] text-[#e2e2e2]">{row.label}</span>
                  <span className="text-[12px] font-medium text-[#9e8c8f] shrink-0">
                    {row.tag}
                  </span>
                </div>
              ))}
            </div>

            <div>
              <Link
                to="/"
                className="inline-flex items-center gap-1.5 text-[14px] font-medium text-[#d6c2c5] hover:text-[#ffb1c3] transition-colors duration-150"
              >
                <span>Explore curriculum</span>
                <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
              </Link>
            </div>
          </section>

          {/* Right Form Column (5 cols) */}
          <section className="lg:col-span-5 lg:col-start-8 order-1 lg:order-2">
            <div className="bg-[#1c1b1b] border border-[#e2e2e2]/[0.08] rounded-xl p-6 sm:p-8 space-y-6">
              {mode !== 'reset' ? (
                <>
                  {/* Underline Tab Switcher */}
                  <div
                    role="tablist"
                    aria-label="Authentication mode"
                    className="flex items-center gap-6 border-b border-[#e2e2e2]/[0.08]"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mode === 'login'}
                      onClick={() => switchMode('login')}
                      className={`pb-3 text-[14px] font-medium border-b-2 transition-colors duration-150 ${
                        mode === 'login'
                          ? 'text-[#e2e2e2] border-[#ffb1c3]'
                          : 'text-[#9e8c8f] border-transparent hover:text-[#e2e2e2]'
                      }`}
                    >
                      Sign in
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mode === 'register'}
                      onClick={() => switchMode('register')}
                      className={`pb-3 text-[14px] font-medium border-b-2 transition-colors duration-150 ${
                        mode === 'register'
                          ? 'text-[#e2e2e2] border-[#ffb1c3]'
                          : 'text-[#9e8c8f] border-transparent hover:text-[#e2e2e2]'
                      }`}
                    >
                      Create account
                    </button>
                  </div>

                  <form
                    onSubmit={(e) => void handleSubmit(e)}
                    noValidate
                    className="space-y-4"
                  >
                    {mode === 'register' && (
                      <div>
                        <label
                          htmlFor="auth-display-name"
                          className="block text-[12px] font-medium text-[#d6c2c5] mb-1.5"
                        >
                          Display name
                        </label>
                        <input
                          id="auth-display-name"
                          type="text"
                          autoComplete="name"
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          placeholder="e.g. Anna"
                          disabled={submitting}
                          className="w-full rounded-lg bg-[#1b1b1b] border border-[#e2e2e2]/[0.1] px-3.5 py-2.5 text-[14px] text-[#e2e2e2] placeholder:text-[#9e8c8f]/60 focus:outline-none focus:border-[#ffb1c3] transition-colors duration-150 disabled:opacity-60"
                        />
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="auth-email"
                        className="block text-[12px] font-medium text-[#d6c2c5] mb-1.5"
                      >
                        Email
                      </label>
                      <input
                        id="auth-email"
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        disabled={submitting}
                        className="w-full rounded-lg bg-[#1b1b1b] border border-[#e2e2e2]/[0.1] px-3.5 py-2.5 text-[14px] text-[#e2e2e2] placeholder:text-[#9e8c8f]/60 focus:outline-none focus:border-[#ffb1c3] transition-colors duration-150 disabled:opacity-60"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label
                          htmlFor="auth-password"
                          className="block text-[12px] font-medium text-[#d6c2c5]"
                        >
                          Password
                        </label>
                        {mode === 'login' && (
                          <button
                            type="button"
                            onClick={() => switchMode('reset')}
                            className="text-[12px] font-medium text-[#d6c2c5] hover:text-[#ffb1c3] transition-colors duration-150 focus:outline-none"
                          >
                            Forgot password?
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <input
                          id="auth-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete={
                            mode === 'login' ? 'current-password' : 'new-password'
                          }
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder={
                            mode === 'register'
                              ? 'Minimum 8 characters'
                              : 'Enter your password'
                          }
                          disabled={submitting}
                          className="w-full rounded-lg bg-[#1b1b1b] border border-[#e2e2e2]/[0.1] pl-3.5 pr-10 py-2.5 text-[14px] text-[#e2e2e2] placeholder:text-[#9e8c8f]/60 focus:outline-none focus:border-[#ffb1c3] transition-colors duration-150 disabled:opacity-60"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-[#9e8c8f] hover:text-[#e2e2e2] transition-colors duration-150 focus:outline-none"
                        >
                          <span className="material-symbols-outlined text-[18px]">
                            {showPassword ? 'visibility_off' : 'visibility'}
                          </span>
                        </button>
                      </div>
                    </div>

                    {notice && (
                      <div
                        role="status"
                        className="flex items-start gap-2.5 rounded-lg bg-[#1e2f24]/60 border border-[#3c6e4e]/60 px-3.5 py-2.5 text-[12px] text-[#b8f0c8]"
                      >
                        <span className="material-symbols-outlined text-[16px] text-[#b8f0c8] shrink-0 mt-0.5">
                          check_circle
                        </span>
                        <span className="leading-relaxed">{notice}</span>
                      </div>
                    )}

                    {error && (
                      <div
                        role="alert"
                        className="flex items-start gap-2.5 rounded-lg bg-[#93000a]/35 border border-[#93000a] px-3.5 py-2.5 text-[12px] text-[#ffb4ab]"
                      >
                        <span className="material-symbols-outlined text-[16px] text-[#ffb4ab] shrink-0 mt-0.5">
                          error
                        </span>
                        <span className="leading-relaxed">{error}</span>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full rounded-lg bg-[#ffb1c3] text-[#521f2e] hover:brightness-105 disabled:opacity-50 disabled:cursor-not-allowed py-2.5 px-4 font-semibold text-[14px] flex items-center justify-center gap-2 transition-[filter] duration-150"
                    >
                      {submitting ? (
                        <>
                          <span className="w-4 h-4 rounded-full border-2 border-[#66002c]/30 border-t-[#66002c] animate-spin" />
                          <span>
                            {mode === 'login' ? 'Signing in...' : 'Creating account...'}
                          </span>
                        </>
                      ) : (
                        <span>
                          {mode === 'login' ? 'Sign in' : 'Create account'}
                        </span>
                      )}
                    </button>
                  </form>

                  {showGoogleSection && (
                    <div className="space-y-4">
                      <div className="flex items-center gap-3">
                        <div className="h-px flex-1 bg-[#e2e2e2]/[0.08]" />
                        <span className="text-[12px] text-[#9e8c8f]">or</span>
                        <div className="h-px flex-1 bg-[#e2e2e2]/[0.08]" />
                      </div>
                      <div className="flex justify-center w-full">
                        <div
                          ref={googleButtonRef}
                          style={{
                            colorScheme: 'light',
                            width: `${googleButtonWidth}px`,
                          }}
                          className="h-[40px] max-w-full rounded-full overflow-hidden flex items-center justify-center bg-[#131314] border border-[#e2e2e2]/[0.12]"
                        />
                      </div>
                      {googleScriptError && (
                        <p className="text-center text-[12px] text-[#9e8c8f]">
                          Google Sign-In failed to load. Please use email instead.
                        </p>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <div className="space-y-5">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#e2e2e2]/[0.08]">
                    <h2 className="text-[16px] font-semibold text-[#e2e2e2]">
                      Reset password
                    </h2>
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      className="text-[12px] font-medium text-[#d6c2c5] hover:text-[#ffb1c3] flex items-center gap-1 transition-colors duration-150 focus:outline-none"
                    >
                      <span className="material-symbols-outlined text-[15px]">
                        arrow_back
                      </span>
                      <span>Back to Sign in</span>
                    </button>
                  </div>

                  {/* 3-Step Indicator */}
                  <div
                    className="grid grid-cols-3 gap-1.5"
                    aria-label="Password reset progress"
                  >
                    {resetSteps.map((step, idx) => {
                      const isActive = idx === currentResetIndex;
                      const isDone = idx < currentResetIndex;
                      return (
                        <div
                          key={step.key}
                          className={`rounded-lg px-2 py-1.5 text-center text-[11px] font-medium border tabular-nums transition-colors duration-150 ${
                            isActive
                              ? 'bg-[#2a2a2a] border-[#ffb1c3]/60 text-[#ffb1c3]'
                              : isDone
                                ? 'bg-[#1b1b1b] border-[#3c6e4e]/60 text-[#b8f0c8]'
                                : 'bg-[#131313] border-[#e2e2e2]/[0.06] text-[#9e8c8f]'
                          }`}
                        >
                          {idx + 1}. {step.label}
                        </div>
                      );
                    })}
                  </div>

                  <form
                    onSubmit={(e) => void handleResetSubmit(e)}
                    noValidate
                    className="space-y-4"
                  >
                    {resetStep === 'email' && (
                      <>
                        <p className="text-[13px] text-[#d6c2c5] leading-relaxed">
                          Enter the email address for your account to receive a 6-digit
                          reset code.
                        </p>
                        <div>
                          <label
                            htmlFor="reset-email"
                            className="block text-[12px] font-medium text-[#d6c2c5] mb-1.5"
                          >
                            Email
                          </label>
                          <input
                            id="reset-email"
                            type="email"
                            autoComplete="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="you@example.com"
                            disabled={submitting}
                            className="w-full rounded-lg bg-[#1b1b1b] border border-[#e2e2e2]/[0.1] px-3.5 py-2.5 text-[14px] text-[#e2e2e2] placeholder:text-[#9e8c8f]/60 focus:outline-none focus:border-[#ffb1c3] transition-colors duration-150 disabled:opacity-60"
                          />
                        </div>
                      </>
                    )}

                    {resetStep === 'otp' && (
                      <>
                        <p className="text-[13px] text-[#d6c2c5] leading-relaxed">
                          Enter the 6-digit code sent to{' '}
                          <span className="text-[#e2e2e2] font-medium">
                            {email.trim()}
                          </span>
                          .
                        </p>
                        <div>
                          <label
                            htmlFor="reset-otp"
                            className="block text-[12px] font-medium text-[#d6c2c5] mb-1.5"
                          >
                            6-digit code
                          </label>
                          <input
                            id="reset-otp"
                            type="text"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            maxLength={6}
                            value={otp}
                            onChange={(e) =>
                              setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))
                            }
                            placeholder="000000"
                            disabled={submitting || resending}
                            className="w-full rounded-lg bg-[#1b1b1b] border border-[#e2e2e2]/[0.1] px-3.5 py-2.5 text-[14px] tracking-[0.35em] tabular-nums text-[#e2e2e2] placeholder:text-[#9e8c8f]/50 focus:outline-none focus:border-[#ffb1c3] transition-colors duration-150 disabled:opacity-60"
                          />
                          <div className="flex items-center justify-between mt-2">
                            <button
                              type="button"
                              onClick={() => {
                                setError(null);
                                setNotice(null);
                                setResetStep('email');
                              }}
                              className="text-[12px] text-[#9e8c8f] hover:text-[#e2e2e2] transition-colors duration-150 focus:outline-none"
                            >
                              Change email
                            </button>
                            <button
                              type="button"
                              disabled={resending || submitting}
                              onClick={() => void handleResendOtp()}
                              className="text-[12px] font-medium text-[#ffb1c3] hover:brightness-110 disabled:opacity-50 transition-colors duration-150 focus:outline-none"
                            >
                              {resending ? 'Sending...' : 'Resend code'}
                            </button>
                          </div>
                        </div>
                      </>
                    )}

                    {resetStep === 'newPassword' && (
                      <>
                        <p className="text-[13px] text-[#d6c2c5] leading-relaxed">
                          Choose a new password for your account (at least 8 characters).
                        </p>
                        <div>
                          <label
                            htmlFor="reset-new-password"
                            className="block text-[12px] font-medium text-[#d6c2c5] mb-1.5"
                          >
                            New password
                          </label>
                          <div className="relative">
                            <input
                              id="reset-new-password"
                              type={showNewPassword ? 'text' : 'password'}
                              autoComplete="new-password"
                              value={newPassword}
                              onChange={(e) => setNewPassword(e.target.value)}
                              placeholder="Minimum 8 characters"
                              disabled={submitting}
                              className="w-full rounded-lg bg-[#1b1b1b] border border-[#e2e2e2]/[0.1] pl-3.5 pr-10 py-2.5 text-[14px] text-[#e2e2e2] placeholder:text-[#9e8c8f]/60 focus:outline-none focus:border-[#ffb1c3] transition-colors duration-150 disabled:opacity-60"
                            />
                            <button
                              type="button"
                              onClick={() => setShowNewPassword((prev) => !prev)}
                              aria-label={
                                showNewPassword ? 'Hide password' : 'Show password'
                              }
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-[#9e8c8f] hover:text-[#e2e2e2] transition-colors duration-150 focus:outline-none"
                            >
                              <span className="material-symbols-outlined text-[18px]">
                                {showNewPassword ? 'visibility_off' : 'visibility'}
                              </span>
                            </button>
                          </div>
                        </div>
                      </>
                    )}

                    {notice && (
                      <div
                        role="status"
                        className="flex items-start gap-2.5 rounded-lg bg-[#1e2f24]/60 border border-[#3c6e4e]/60 px-3.5 py-2.5 text-[12px] text-[#b8f0c8]"
                      >
                        <span className="material-symbols-outlined text-[16px] text-[#b8f0c8] shrink-0 mt-0.5">
                          check_circle
                        </span>
                        <span className="leading-relaxed">{notice}</span>
                      </div>
                    )}

                    {error && (
                      <div
                        role="alert"
                        className="flex items-start gap-2.5 rounded-lg bg-[#93000a]/35 border border-[#93000a] px-3.5 py-2.5 text-[12px] text-[#ffb4ab]"
                      >
                        <span className="material-symbols-outlined text-[16px] text-[#ffb4ab] shrink-0 mt-0.5">
                          error
                        </span>
                        <span className="leading-relaxed">{error}</span>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submitting || resending}
                      className="w-full rounded-lg bg-[#ffb1c3] text-[#521f2e] hover:brightness-105 disabled:opacity-50 disabled:cursor-not-allowed py-2.5 px-4 font-semibold text-[14px] flex items-center justify-center gap-2 transition-[filter] duration-150"
                    >
                      {submitting ? (
                        <>
                          <span className="w-4 h-4 rounded-full border-2 border-[#66002c]/30 border-t-[#66002c] animate-spin" />
                          <span>
                            {resetStep === 'email'
                              ? 'Sending code...'
                              : resetStep === 'otp'
                                ? 'Verifying...'
                                : 'Updating password...'}
                          </span>
                        </>
                      ) : (
                        <span>
                          {resetStep === 'email'
                            ? 'Send reset code'
                            : resetStep === 'otp'
                              ? 'Verify code'
                              : 'Reset password'}
                        </span>
                      )}
                    </button>
                  </form>
                </div>
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
