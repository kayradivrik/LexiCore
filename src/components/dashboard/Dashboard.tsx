import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Pagination } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/pagination';
import {
  Flame,
  BookOpenCheck,
  Clock,
  Layers,
  ListChecks,
  FileSearch,
  Mic,
  ArrowRight,
  Sparkles,
  CheckCircle2,
  Database,
  BookMarked,
  NotebookPen,
  MessageSquare,
} from 'lucide-react';
import type { NavTab } from '../../types';
import type { DashboardStats } from '../../hooks/useStats';
import type { PWAInstallState } from '../../hooks/usePWAInstall';
import { InstallBanner } from '../layout/InstallBanner';
import { useI18n } from '../../utils/i18n';

interface DashboardProps {
  stats: DashboardStats;
  pwa: PWAInstallState;
  onNavigate: (tab: NavTab) => void;
  onStartDeckReview: (deckId: string) => void;
}

export const Dashboard: React.FC<DashboardProps> = ({
  stats,
  pwa,
  onNavigate,
  onStartDeckReview,
}) => {
  const { t } = useI18n();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const maxDayCount = Math.max(
    stats.dailyGoal,
    ...stats.weeklyActivity.map((d) => d.count),
    1
  );

  useEffect(() => {
    if (!rootRef.current) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        '.dash-reveal',
        { opacity: 0, y: 16 },
        {
          opacity: 1,
          y: 0,
          duration: 0.42,
          stagger: 0.055,
          ease: 'power3.out',
          clearProps: 'transform',
        }
      );
    }, rootRef);
    return () => ctx.revert();
  }, []);

  return (
    <div ref={rootRef} className="space-y-6">
      {/* Install PWA Notification Banner */}
      <InstallBanner pwa={pwa} />

      {/* Top Hero Greeting & Primary Metrics */}
      <section className="space-y-4">
        <div
          className="dash-reveal card-surface relative overflow-hidden rounded-3xl p-4 sm:p-6"
          style={{
            backgroundImage:
              'radial-gradient(ellipse 70% 90% at 100% 0%, var(--lc-glow), transparent 65%)',
          }}
        >
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[#FF4D00]">
                {t.dashboard.eyebrow}
              </p>
              <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                {t.dashboard.title}
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('vocab')}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#FF4D00]/35 bg-[#FF4D00]/10 px-3 py-1 font-mono text-xs font-semibold text-[#FF4D00] transition hover:bg-[#FF4D00]/20"
              >
                <BookMarked className="h-3.5 w-3.5" />
                {t.dashboard.lexiconBadge}
              </button>
              {stats.shadowingAvgAccuracy !== null && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-mono text-xs text-emerald-300">
                  <Mic className="h-3 w-3" />
                  {t.dashboard.pronunciationAvg}: {stats.shadowingAvgAccuracy}%
                </span>
              )}
              <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/30 px-3 py-1 text-xs text-zinc-400">
                <Database className="h-3.5 w-3.5 text-emerald-400" />
                <span>{t.dashboard.localZeroCost}</span>
              </div>
            </div>
          </div>
        </div>

        {/* 3 Core Stat Cards (320px safe) */}
        <div className="dash-reveal grid grid-cols-3 gap-2 sm:gap-4">
          <div className="card-surface min-w-0 overflow-hidden rounded-2xl p-2.5 sm:p-5">
            <div className="flex items-center justify-between gap-1">
              <span className="truncate text-[10px] font-medium text-zinc-400 sm:text-xs">
                {t.dashboard.streak}
              </span>
              <Flame className="h-3.5 w-3.5 shrink-0 text-[#FF4D00] sm:h-4 sm:w-4" />
            </div>
            <div className="mt-1.5 flex items-baseline gap-1 sm:mt-2">
              <span className="font-mono text-xl font-bold text-white sm:text-3xl">
                {stats.activeStreak}
              </span>
              <span className="text-[10px] text-zinc-500 sm:text-xs">{t.shell.days}</span>
            </div>
            <p className="mt-1 hidden font-mono text-[11px] text-zinc-500 sm:block">
              {t.dashboard.record}: {stats.settings.longestStreak} {t.shell.days}
            </p>
          </div>

          <div className="card-surface min-w-0 overflow-hidden rounded-2xl p-2.5 sm:p-5">
            <div className="flex items-center justify-between gap-1">
              <span className="truncate text-[10px] font-medium text-zinc-400 sm:text-xs">
                {t.dashboard.learned}
              </span>
              <BookOpenCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400 sm:h-4 sm:w-4" />
            </div>
            <div className="mt-1.5 flex items-baseline gap-1 sm:mt-2">
              <span className="font-mono text-xl font-bold text-white sm:text-3xl">
                {stats.learnedCards}
              </span>
              <span className="truncate font-mono text-[10px] text-zinc-500 sm:text-xs">
                /{stats.totalCards}
              </span>
            </div>
            <p className="mt-1 hidden font-mono text-[11px] text-zinc-500 sm:block">
              {t.dashboard.mastered}: {stats.masteredCards}
            </p>
          </div>

          <div className="card-surface min-w-0 overflow-hidden rounded-2xl p-2.5 sm:p-5">
            <div className="flex items-center justify-between gap-1">
              <span className="truncate text-[10px] font-medium text-zinc-400 sm:text-xs">
                {t.dashboard.due}
              </span>
              <Clock className="h-3.5 w-3.5 shrink-0 text-amber-400 sm:h-4 sm:w-4" />
            </div>
            <div className="mt-1.5 flex items-baseline gap-1 sm:mt-2">
              <span
                className={`font-mono text-xl font-bold sm:text-3xl ${
                  stats.dueTodayCount > 0 ? 'text-[#FF4D00]' : 'text-emerald-400'
                }`}
              >
                {stats.dueTodayCount}
              </span>
              <span className="text-[10px] text-zinc-500 sm:text-xs">{t.dashboard.cardsUnit}</span>
            </div>
            <p className="mt-1 hidden font-mono text-[11px] text-zinc-500 sm:block">
              {stats.dueTodayCount > 0 ? t.dashboard.sm2Ready : t.dashboard.allDone}
            </p>
          </div>
        </div>

        {/* Daily Progress Bar & 7-Day Activity */}
        <div className="dash-reveal card-surface rounded-2xl p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {stats.dailyGoalPercent >= 100 ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              ) : (
                <Sparkles className="h-4 w-4 text-[#FF4D00]" />
              )}
              <span className="text-sm font-semibold text-zinc-100">
                {t.dashboard.dailyProgress}
              </span>
            </div>
            <div className="font-mono text-xs font-semibold text-zinc-300">
              <span className="text-[#FF4D00]">{stats.totalActivityToday}</span> /{' '}
              {stats.dailyGoal} {t.dashboard.activityUnit} ({stats.dailyGoalPercent}%)
            </div>
          </div>

          <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[#09090B] ring-1 ring-[#27272A]">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                stats.dailyGoalPercent >= 100
                  ? 'bg-emerald-500'
                  : 'bg-gradient-to-r from-[#FF4D00] to-orange-400'
              }`}
              style={{
                width: `${Math.max(stats.dailyGoalPercent, stats.totalActivityToday > 0 ? 4 : 0)}%`,
              }}
            />
          </div>

          {stats.practiceTodayCount > 0 && (
            <p className="mt-2 font-mono text-[11px] text-zinc-500">
              Bugün: {stats.reviewsTodayCount} SM-2 tekrar + {stats.practiceTodayCount} Cloze /
              Shadowing pratiği
            </p>
          )}

          {/* 7-Day Compact Bar Chart */}
          <div className="mt-4 grid grid-cols-7 gap-2">
            {stats.weeklyActivity.map((day) => {
              const heightPct = Math.max(8, Math.round((day.count / maxDayCount) * 100));
              return (
                <div key={day.dateKey} className="flex flex-col items-center gap-1.5">
                  <div className="flex h-12 w-full items-end justify-center rounded-lg bg-[#09090B] p-1">
                    <div
                      title={`${day.dateKey}: ${day.count} aktivite`}
                      className={`w-full max-w-[20px] rounded transition-all ${
                        day.count === 0
                          ? 'bg-zinc-800'
                          : day.isToday
                            ? 'bg-[#FF4D00]'
                            : 'bg-zinc-500'
                      }`}
                      style={{ height: `${day.count === 0 ? 12 : heightPct}%` }}
                    />
                  </div>
                  <span
                    className={`font-mono text-[10px] ${
                      day.isToday ? 'font-bold text-[#FF4D00]' : 'text-zinc-500'
                    }`}
                  >
                    {day.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* One-Click Learning Module Cards (Mobile Swiper Carousel + Desktop Grid) */}
      <section className="dash-reveal space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            {t.dashboard.modulesHeader}
          </h3>
          <span className="font-mono text-[10px] text-zinc-500 sm:hidden">Kaydır →</span>
        </div>

        {/* Mobile Premium Swiper Carousel */}
        <div className="overflow-hidden sm:hidden">
          <Swiper
            modules={[Pagination]}
            slidesPerView={1.16}
            spaceBetween={12}
            pagination={{ clickable: true }}
            className="lexicore-swiper"
          >
            <SwiperSlide className="!h-auto">
              <button
                type="button"
                onClick={() => onNavigate('review')}
                className="flex h-full w-full flex-col justify-between rounded-2xl border border-[#FF4D00]/45 bg-gradient-to-br from-[#FF4D00]/18 via-[#18181B] to-[#18181B] p-4 text-left"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FF4D00] text-white shadow-lg shadow-[#FF4D00]/20">
                      <Layers className="h-5 w-5" />
                    </div>
                    <span className="rounded-full bg-[#FF4D00]/20 px-2.5 py-0.5 font-mono text-xs font-bold text-[#FF4D00]">
                      {stats.dueTodayCount} {t.dashboard.cardsUnit}
                    </span>
                  </div>
                  <h4 className="mt-3.5 text-base font-bold text-white">{t.dashboard.reviewTitle}</h4>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-400">{t.dashboard.reviewDesc}</p>
                </div>
                <div className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF4D00]">
                  <span>{t.dashboard.reviewCta}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </div>
              </button>
            </SwiperSlide>

            <SwiperSlide className="!h-auto">
              <button
                type="button"
                onClick={() => onNavigate('quiz')}
                className="card-surface flex h-full w-full flex-col justify-between rounded-2xl p-4 text-left"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400 ring-1 ring-sky-500/30">
                      <ListChecks className="h-5 w-5" />
                    </div>
                    <span className="rounded-full bg-zinc-800 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-zinc-300">
                      {stats.quizMistakesCount > 0
                        ? `${stats.quizMistakesCount} ${t.shell.mistakesSuffix}`
                        : 'A • B • C • D'}
                    </span>
                  </div>
                  <h4 className="mt-3.5 text-base font-bold text-white">{t.dashboard.quizTitle}</h4>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-400">{t.dashboard.quizDesc}</p>
                </div>
                <div className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
                  <span>{t.dashboard.quizCta}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </div>
              </button>
            </SwiperSlide>

            <SwiperSlide className="!h-auto">
              <button
                type="button"
                onClick={() => onNavigate('context')}
                className="card-surface flex h-full w-full flex-col justify-between rounded-2xl p-4 text-left"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-500/15 text-purple-400 ring-1 ring-purple-500/30">
                      <FileSearch className="h-5 w-5" />
                    </div>
                    <span className="rounded-full bg-zinc-800 px-2.5 py-0.5 font-mono text-[11px] text-zinc-400">
                      Cloze + Lexicon
                    </span>
                  </div>
                  <h4 className="mt-3.5 text-base font-bold text-white">{t.dashboard.contextTitle}</h4>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-400">{t.dashboard.contextDesc}</p>
                </div>
                <div className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
                  <span>{t.dashboard.contextCta}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </div>
              </button>
            </SwiperSlide>

            <SwiperSlide className="!h-auto">
              <button
                type="button"
                onClick={() => onNavigate('shadowing')}
                className="card-surface flex h-full w-full flex-col justify-between rounded-2xl p-4 text-left"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
                      <Mic className="h-5 w-5" />
                    </div>
                    <span className="rounded-full bg-zinc-800 px-2.5 py-0.5 font-mono text-[11px] text-zinc-400">
                      TTS + STT
                    </span>
                  </div>
                  <h4 className="mt-3.5 text-base font-bold text-white">{t.dashboard.shadowingTitle}</h4>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-400">{t.dashboard.shadowingDesc}</p>
                </div>
                <div className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
                  <span>{t.dashboard.shadowingCta}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </div>
              </button>
            </SwiperSlide>
          </Swiper>
        </div>

        <div className="hidden gap-3 sm:grid sm:grid-cols-2 lg:grid-cols-4">
          {/* Daily Review */}
          <button
            type="button"
            onClick={() => onNavigate('review')}
            className="card-interactive group relative flex flex-col justify-between rounded-2xl border border-[#FF4D00]/45 bg-gradient-to-br from-[#FF4D00]/15 via-[#18181B] to-[#18181B] p-5 text-left active:scale-[0.99]"
          >
            <div>
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FF4D00] text-white shadow-lg shadow-[#FF4D00]/20">
                  <Layers className="h-5 w-5" />
                </div>
                <span className="rounded-full bg-[#FF4D00]/20 px-2.5 py-0.5 font-mono text-xs font-bold text-[#FF4D00]">
                  {stats.dueTodayCount} {t.dashboard.cardsUnit}
                </span>
              </div>
              <h4 className="mt-4 text-base font-bold text-white">{t.dashboard.reviewTitle}</h4>
              <p className="mt-1 text-xs leading-relaxed text-zinc-400">{t.dashboard.reviewDesc}</p>
            </div>
            <div className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF4D00]">
              <span>{t.dashboard.reviewCta}</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
            </div>
          </button>

          {/* A-B-C-D Quiz + Mistake Bank */}
          <button
            type="button"
            onClick={() => onNavigate('quiz')}
            className="card-surface card-interactive group flex flex-col justify-between rounded-2xl p-5 text-left active:scale-[0.99]"
          >
            <div>
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400 ring-1 ring-sky-500/30">
                  <ListChecks className="h-5 w-5" />
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                    stats.quizMistakesCount > 0
                      ? 'bg-rose-500/20 text-rose-300'
                      : 'bg-zinc-800 text-zinc-400'
                  }`}
                >
                  {stats.quizMistakesCount > 0
                    ? `${stats.quizMistakesCount} ${t.shell.mistakesSuffix}`
                    : 'A • B • C • D'}
                </span>
              </div>
              <h4 className="mt-4 text-base font-bold text-white">{t.dashboard.quizTitle}</h4>
              <p className="mt-1 text-xs leading-relaxed text-zinc-400">{t.dashboard.quizDesc}</p>
            </div>
            <div className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-200 group-hover:text-white">
              <span>{t.dashboard.quizCta}</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
            </div>
          </button>

          {/* Context Studio */}
          <button
            type="button"
            onClick={() => onNavigate('context')}
            className="card-surface card-interactive group flex flex-col justify-between rounded-2xl p-5 text-left active:scale-[0.99]"
          >
            <div>
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-500/15 text-purple-400 ring-1 ring-purple-500/30">
                  <FileSearch className="h-5 w-5" />
                </div>
                <span className="rounded-full bg-zinc-800 px-2.5 py-0.5 font-mono text-[11px] text-zinc-400">
                  Cloze + Lexicon
                </span>
              </div>
              <h4 className="mt-4 text-base font-bold text-white">{t.dashboard.contextTitle}</h4>
              <p className="mt-1 text-xs leading-relaxed text-zinc-400">{t.dashboard.contextDesc}</p>
            </div>
            <div className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-200 group-hover:text-white">
              <span>{t.dashboard.contextCta}</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
            </div>
          </button>

          {/* Shadowing Lab */}
          <button
            type="button"
            onClick={() => onNavigate('shadowing')}
            className="card-surface card-interactive group flex min-w-0 w-full flex-col justify-between overflow-hidden rounded-2xl p-4 text-left active:scale-[0.99] sm:p-5"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
                  <Mic className="h-5 w-5" />
                </div>
                <span className="rounded-full bg-zinc-800 px-2.5 py-0.5 font-mono text-[11px] text-zinc-400">
                  TTS + STT
                </span>
              </div>
              <h4 className="mt-4 text-base font-bold text-white">{t.dashboard.shadowingTitle}</h4>
              <p className="mt-1 text-xs leading-relaxed text-zinc-400">{t.dashboard.shadowingDesc}</p>
            </div>
            <div className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-200 group-hover:text-white">
              <span>{t.dashboard.shadowingCta}</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
            </div>
          </button>
        </div>

        {/* Quick Banners: Study Notes + English Chat & Friends */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => onNavigate('notes')}
            className="card-surface card-interactive group flex w-full min-w-0 items-center justify-between gap-3 overflow-hidden rounded-2xl p-4 text-left active:scale-[0.99]"
          >
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/30">
                <NotebookPen className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h4 className="truncate text-sm font-bold text-white">
                  {t.dashboard.notesBannerTitle}
                </h4>
                <p className="truncate text-xs text-zinc-400">
                  {t.dashboard.notesBannerDesc} ({stats.notesCount} {t.dashboard.notesUnit})
                </p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-zinc-400 transition-transform group-hover:translate-x-1 group-hover:text-[#FF4D00]" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('social')}
            className="card-surface card-interactive group flex w-full min-w-0 items-center justify-between gap-3 overflow-hidden rounded-2xl p-4 text-left active:scale-[0.99]"
          >
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400 ring-1 ring-sky-500/30">
                <MessageSquare className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h4 className="truncate text-sm font-bold text-white">
                  {t.dashboard.chatBannerTitle}
                </h4>
                <p className="truncate text-xs text-zinc-400">{t.dashboard.chatBannerDesc}</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-zinc-400 transition-transform group-hover:translate-x-1 group-hover:text-[#FF4D00]" />
          </button>
        </div>
      </section>

      {/* Built-in & Custom Decks Overview */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            {t.dashboard.decksTitle} ({stats.deckSummaries.length})
          </h3>
          <button
            type="button"
            onClick={() => onNavigate('vocab')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF4D00] hover:underline"
          >
            <BookMarked className="h-3.5 w-3.5" />
            {t.dashboard.manageDecks}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {stats.deckSummaries.map(({ deck, totalCards, dueCards, learnedCards }) => {
            const pct = totalCards > 0 ? Math.round((learnedCards / totalCards) * 100) : 0;
            return (
              <button
                key={deck.id}
                type="button"
                onClick={() => onStartDeckReview(deck.id)}
                className="card-surface card-interactive group flex w-full min-w-0 flex-col justify-between overflow-hidden rounded-2xl p-3.5 text-left active:scale-[0.99] sm:p-4"
              >
                <div className="flex w-full min-w-0 items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: deck.color }}
                      />
                      <h4 className="min-w-0 truncate text-sm font-bold text-white">{deck.name}</h4>
                    </div>
                    <p className="mt-1 line-clamp-2 break-words text-xs text-zinc-400">
                      {deck.description}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 whitespace-nowrap rounded-lg px-2 py-0.5 font-mono text-[11px] font-bold sm:py-1 sm:text-xs ${
                      dueCards > 0
                        ? 'bg-[#FF4D00]/15 text-[#FF4D00]'
                        : 'bg-emerald-500/15 text-emerald-400'
                    }`}
                  >
                    {dueCards > 0 ? `${dueCards} ${t.dashboard.dueSuffix}` : t.dashboard.doneLabel}
                  </span>
                </div>

                <div className="mt-3.5 w-full min-w-0 sm:mt-4">
                  <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-zinc-500">
                    <span className="truncate">
                      {learnedCards}/{totalCards} {t.dashboard.learnedSuffix}
                    </span>
                    <span className="shrink-0">{pct}%</span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#09090B]">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: deck.color,
                      }}
                    />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
