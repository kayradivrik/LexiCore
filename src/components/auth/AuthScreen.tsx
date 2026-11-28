import React, { useState } from 'react';
import {
  KeyRound,
  Mail,
  Lock,
  User,
  ArrowRight,
  Loader2,
  AlertCircle,
  WifiOff,
  ShieldCheck,
} from 'lucide-react';
import {
  ApiError,
  loginAccount,
  registerAccount,
  type AuthUser,
} from '../../utils/api';
import { LanguageSwitcher, useI18n } from '../../utils/i18n';

interface AuthScreenProps {
  isOnline: boolean;
  onAuthenticated: (payload: {
    token: string;
    user: AuthUser;
    isNewRegistration: boolean;
  }) => Promise<void>;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ isOnline, onAuthenticated }) => {
  const { t } = useI18n();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isOnline) {
      setError(t.auth.offlineErr);
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'register') {
        const res = await registerAccount({
          username: username.trim(),
          email: email.trim(),
          password,
          inviteCode: inviteCode.trim(),
        });
        await onAuthenticated({
          token: res.token,
          user: res.user,
          isNewRegistration: true,
        });
      } else {
        const res = await loginAccount({
          identifier: identifier.trim(),
          password,
        });
        await onAuthenticated({
          token: res.token,
          user: res.user,
          isNewRegistration: false,
        });
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError(t.auth.genericErr);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="lc-wp-grid flex min-h-screen flex-col items-center justify-center bg-[var(--lc-bg)] px-4 py-8 text-zinc-100"
      style={{
        backgroundImage:
          'radial-gradient(ellipse 65% 45% at 50% 0%, var(--lc-glow), transparent 70%), linear-gradient(to right, rgba(255,255,255,0.025) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.025) 1px, transparent 1px)',
        backgroundSize: '100% 100%, 40px 40px, 40px 40px',
      }}
    >
      <div className="animate-fade-in w-full max-w-md space-y-6">
        {/* Language Switcher (TR / DE / RU / EN) */}
        <div className="flex justify-center">
          <LanguageSwitcher />
        </div>

        {/* Brand Header */}
        <div className="text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#27272A] bg-[#18181B] shadow-xl">
            <span className="font-mono text-xl font-extrabold tracking-tight text-white">
              L<span className="text-[#FF4D00]">C</span>
            </span>
          </div>
          <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-white">LexiCore</h1>
          <p className="mt-1 text-xs text-zinc-400">{t.auth.subtitle}</p>
        </div>

        {/* Offline Warning */}
        {!isOnline && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs text-amber-200">
            <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <span>{t.auth.offlineWarn}</span>
          </div>
        )}

        {/* Auth Card */}
        <div className="card-surface rounded-3xl p-5 shadow-2xl shadow-black/50 sm:p-6">
          {/* Mode Tabs */}
          <div className="grid grid-cols-2 rounded-xl border border-[#27272A] bg-[#09090B] p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`rounded-lg py-2.5 text-xs font-bold transition ${
                mode === 'login'
                  ? 'bg-[#FF4D00] text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {t.auth.loginTab}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`rounded-lg py-2.5 text-xs font-bold transition ${
                mode === 'register'
                  ? 'bg-[#FF4D00] text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {t.auth.registerTab}
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
            {mode === 'login' ? (
              <div>
                <label className="text-[11px] font-semibold text-zinc-400">
                  {t.auth.identifierLabel}
                </label>
                <div className="relative mt-1">
                  <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                  <input
                    type="text"
                    required
                    autoComplete="username"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={t.auth.identifierPlaceholder}
                    className="w-full rounded-xl border border-[#27272A] bg-[#09090B] py-3 pl-10 pr-3 text-sm text-white placeholder-zinc-600 focus:border-[#FF4D00] focus:outline-none"
                  />
                </div>
              </div>
            ) : (
              <>
                {/* Invite Code Field */}
                <div>
                  <label className="text-[11px] font-semibold text-[#FF4D00]">
                    {t.auth.inviteLabel}
                  </label>
                  <div className="relative mt-1">
                    <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#FF4D00]" />
                    <input
                      type="text"
                      required
                      autoCapitalize="characters"
                      spellCheck={false}
                      value={inviteCode}
                      onChange={(e) => setInviteCode(e.target.value)}
                      placeholder={t.auth.invitePlaceholder}
                      className="w-full rounded-xl border border-[#FF4D00]/45 bg-[#09090B] py-3 pl-10 pr-3 font-mono text-sm font-bold uppercase tracking-wider text-white placeholder-zinc-600 focus:border-[#FF4D00] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-zinc-400">
                    {t.auth.usernameLabel}
                  </label>
                  <div className="relative mt-1">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                    <input
                      type="text"
                      required
                      minLength={3}
                      maxLength={24}
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="kayra"
                      className="w-full rounded-xl border border-[#27272A] bg-[#09090B] py-3 pl-10 pr-3 text-sm text-white placeholder-zinc-600 focus:border-[#FF4D00] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-zinc-400">
                    {t.auth.emailLabel}
                  </label>
                  <div className="relative mt-1">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@mail.com"
                      className="w-full rounded-xl border border-[#27272A] bg-[#09090B] py-3 pl-10 pr-3 text-sm text-white placeholder-zinc-600 focus:border-[#FF4D00] focus:outline-none"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="text-[11px] font-semibold text-zinc-400">
                {t.auth.passwordLabel}{' '}
                {mode === 'register' && (
                  <span className="font-normal text-zinc-500">{t.auth.passwordHint}</span>
                )}
              </label>
              <div className="relative mt-1">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input
                  type="password"
                  required
                  minLength={mode === 'register' ? 8 : 6}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-[#27272A] bg-[#09090B] py-3 pl-10 pr-3 text-sm text-white placeholder-zinc-600 focus:border-[#FF4D00] focus:outline-none"
                />
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !isOnline}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#FF4D00] py-3.5 text-sm font-extrabold text-white shadow-lg shadow-[#FF4D00]/20 transition hover:bg-[#FF621F] active:scale-[0.98] disabled:opacity-45"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {mode === 'login' ? t.auth.loginBusy : t.auth.registerBusy}
                </>
              ) : (
                <>
                  {mode === 'login' ? t.auth.loginBtn : t.auth.registerBtn}
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          <div className="mt-5 flex items-center justify-center gap-1.5 border-t border-[#27272A] pt-4 text-[11px] text-zinc-500">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            <span>{t.auth.footer}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
