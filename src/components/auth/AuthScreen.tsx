import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Autoplay, Pagination } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/pagination';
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
  BookMarked,
  MessageSquare,
  Award,
  Code2,
  Sparkles,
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

const SHOWCASE_SLIDES = [
  {
    id: 'lexicon',
    icon: BookMarked,
    tag: 'SM-2 + 45.000 SÖZLÜK',
    title: 'Çevrimdışı 45.000+ Kelime & Akıllı Tekrar',
    desc: 'WordNet 3.1 + CMU IPA fonetik destekli devasa sözlük, A–B–C–D kelime testi ve gerçek SM-2 algoritması.',
    accent: '#FF4D00',
  },
  {
    id: 'social',
    icon: MessageSquare,
    tag: 'ENGLISH-ONLY SOSYAL',
    title: 'Sadece İngilizce Sosyal Akış & Canlı Chat',
    desc: 'İngilizce gönderi paylaş, görsel ekle, anlamadığın kelimeye dokun ve anında çevrimdışı sözlükten gör.',
    accent: '#06B6D4',
  },
  {
    id: 'steam',
    icon: Award,
    tag: 'STEAM PROFİL VİTRİNİ',
    title: 'Steam Tarzı Profil, Banner & Çerçeveler',
    desc: 'Özel banner, parlak avatar çerçeveleri, XP seviyesi, rozetler ve PC masaüstü temalarıyla kendi alanını kur.',
    accent: '#8B5CF6',
  },
  {
    id: 'it',
    icon: Code2,
    tag: 'IT PRO & DERS NOTLARI',
    title: 'Yazılım & Siber Güvenlik İngilizcesi + Notlar',
    desc: '48+ ileri düzey IT/DevOps terimi ve görsel destekli gelişmiş Markdown ders notları her cihazda eşitlenir.',
    accent: '#10B981',
  },
];

export const AuthScreen: React.FC<AuthScreenProps> = ({ isOnline, onAuthenticated }) => {
  const { t } = useI18n();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const formFieldsRef = useRef<HTMLDivElement | null>(null);

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Choreographed GSAP entrance + floating ambient orbs
  useEffect(() => {
    if (!rootRef.current) return;
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
      tl.fromTo(
        '.auth-logo',
        { opacity: 0, scale: 0.72, rotate: -8 },
        { opacity: 1, scale: 1, rotate: 0, duration: 0.65, ease: 'back.out(1.6)' }
      )
        .fromTo(
          '.auth-stagger',
          { opacity: 0, y: 18 },
          { opacity: 1, y: 0, duration: 0.5, stagger: 0.08, clearProps: 'transform' },
          '-=0.35'
        )
        .fromTo(
          '.auth-card',
          { opacity: 0, y: 26, scale: 0.97 },
          { opacity: 1, y: 0, scale: 1, duration: 0.55, clearProps: 'transform' },
          '-=0.35'
        );

      gsap.to('.auth-orb-1', {
        x: 34,
        y: -26,
        scale: 1.08,
        duration: 7.5,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
      gsap.to('.auth-orb-2', {
        x: -28,
        y: 30,
        scale: 0.94,
        duration: 9,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
    }, rootRef);
    return () => ctx.revert();
  }, []);

  // Subtle GSAP transition when switching between Login & Register tabs
  useEffect(() => {
    if (!formFieldsRef.current) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        formFieldsRef.current,
        { opacity: 0, y: 8 },
        { opacity: 1, y: 0, duration: 0.25, ease: 'power2.out', clearProps: 'transform' }
      );
    });
    return () => ctx.revert();
  }, [mode]);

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
      ref={rootRef}
      className="lc-wp-grid relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[var(--lc-bg)] px-4 py-6 text-zinc-100 sm:py-10"
    >
      {/* GSAP Animated Ambient Glow Orbs */}
      <div
        aria-hidden="true"
        className="auth-orb-1 pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full blur-[110px] sm:h-96 sm:w-96"
        style={{ background: 'radial-gradient(circle, rgba(255,77,0,0.28), transparent 70%)' }}
      />
      <div
        aria-hidden="true"
        className="auth-orb-2 pointer-events-none absolute -bottom-24 -right-24 h-72 w-72 rounded-full blur-[110px] sm:h-96 sm:w-96"
        style={{ background: 'radial-gradient(circle, rgba(6,182,212,0.22), transparent 70%)' }}
      />

      <div className="relative z-10 w-full max-w-5xl space-y-6">
        {/* Top Language Switcher Bar */}
        <div className="auth-stagger flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-[#18181B]/80 px-3 py-1 font-mono text-[10.5px] font-bold text-zinc-300 backdrop-blur-md">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
            <span>LEXICORE.TECH • PRIVATE VPS</span>
          </div>
          <LanguageSwitcher compact />
        </div>

        {/* Main Responsive Split Grid */}
        <div className="grid items-center gap-6 lg:grid-cols-12 lg:gap-10">
          {/* LEFT: Animated Brand Hero + Swiper Feature Showcase */}
          <div className="space-y-5 lg:col-span-6">
            <div className="flex items-center gap-3.5 lg:block">
              <div
                className="auth-logo flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-[#FF4D00]/35 bg-[#18181B] shadow-2xl"
                style={{ boxShadow: '0 0 36px -6px rgba(255, 77, 0, 0.45)' }}
              >
                <span className="font-mono text-2xl font-extrabold tracking-tight text-white">
                  L<span className="text-[#FF4D00]">C</span>
                </span>
              </div>
              <div className="lg:mt-5">
                <div className="auth-stagger inline-flex items-center gap-1.5 rounded-full border border-[#FF4D00]/30 bg-[#FF4D00]/10 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#FF4D00]">
                  <Sparkles className="h-3 w-3" />
                  Invite-Only English Mastery
                </div>
                <h1 className="auth-stagger mt-1.5 text-2xl font-extrabold tracking-tight text-white sm:text-4xl">
                  LexiCore
                </h1>
                <p className="auth-stagger mt-1 text-xs leading-relaxed text-zinc-400 sm:text-sm">
                  {t.auth.subtitle}
                </p>
              </div>
            </div>

            {/* Swiper Auto-Playing Feature Showcase */}
            <div className="auth-stagger overflow-hidden">
              <Swiper
                modules={[Autoplay, Pagination]}
                slidesPerView={1}
                spaceBetween={12}
                loop
                autoplay={{ delay: 3600, disableOnInteraction: false }}
                pagination={{ clickable: true }}
                className="lexicore-swiper"
              >
                {SHOWCASE_SLIDES.map((slide) => {
                  const Icon = slide.icon;
                  return (
                    <SwiperSlide key={slide.id}>
                      <div className="card-surface rounded-2xl p-4 sm:p-5">
                        <div className="flex items-start gap-3.5">
                          <div
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                            style={{
                              backgroundColor: `${slide.accent}1f`,
                              color: slide.accent,
                              boxShadow: `inset 0 0 0 1px ${slide.accent}40`,
                            }}
                          >
                            <Icon className="h-5 w-5" />
                          </div>
                          <div className="min-w-0">
                            <div
                              className="font-mono text-[10px] font-bold uppercase tracking-widest"
                              style={{ color: slide.accent }}
                            >
                              {slide.tag}
                            </div>
                            <h2 className="mt-0.5 text-sm font-extrabold text-white sm:text-base">
                              {slide.title}
                            </h2>
                            <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                              {slide.desc}
                            </p>
                          </div>
                        </div>
                      </div>
                    </SwiperSlide>
                  );
                })}
              </Swiper>
            </div>

            {/* Desktop Key Metrics Strip */}
            <div className="auth-stagger hidden grid-cols-3 gap-2.5 lg:grid">
              {[
                { val: '45,000+', lbl: 'Offline Words' },
                { val: 'TR·DE·RU·EN', lbl: 'UI Languages' },
                { val: '100% EN', lbl: 'Social & Chat' },
              ].map((m) => (
                <div
                  key={m.lbl}
                  className="rounded-2xl border border-white/10 bg-[#121216]/80 px-3.5 py-2.5 backdrop-blur-md"
                >
                  <div className="font-mono text-sm font-extrabold text-white">{m.val}</div>
                  <div className="text-[11px] text-zinc-500">{m.lbl}</div>
                </div>
              ))}
            </div>
          </div>

          {/* RIGHT: Glass Auth Card */}
          <div className="lg:col-span-6">
            {!isOnline && (
              <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs text-amber-200">
                <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <span>{t.auth.offlineWarn}</span>
              </div>
            )}

            <div className="auth-card card-surface mx-auto w-full max-w-md rounded-3xl p-5 shadow-2xl shadow-black/60 sm:p-6">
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
                      ? 'bg-[#FF4D00] text-white shadow-md shadow-[#FF4D00]/25'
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
                      ? 'bg-[#FF4D00] text-white shadow-md shadow-[#FF4D00]/25'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {t.auth.registerTab}
                </button>
              </div>

              <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
                <div ref={formFieldsRef} className="space-y-3.5">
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
                </div>

                {error && (
                  <div className="animate-slide-up flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || !isOnline}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#FF4D00] py-3.5 text-sm font-extrabold text-white shadow-lg shadow-[#FF4D00]/25 transition hover:bg-[#FF621F] active:scale-[0.98] disabled:opacity-45"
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
      </div>
    </div>
  );
};
