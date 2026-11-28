import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';
import {
  Flame,
  BookOpenCheck,
  Clock,
  ListChecks,
  FileSearch,
  Mic,
  ArrowRight,
  BookMarked,
  NotebookPen,
  MessageSquare,
  CheckCircle2,
} from 'lucide-react';
import type { NavTab } from '../../types';
import type { DashboardStats } from '../../hooks/useStats';
import type { PWAInstallState } from '../../hooks/usePWAInstall';
import { useI18n } from '../../utils/i18n';

interface DashboardProps {
  stats: DashboardStats;
  pwa: PWAInstallState;
  onNavigate: (tab: NavTab) => void;
  onStartDeckReview: (deckId: string) => void;
}

export const Dashboard: React.FC<DashboardProps> = ({ stats, onNavigate, onStartDeckReview }) => {
  const { t } = useI18n();
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!rootRef.current) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        '.dash-reveal',
        { opacity: 0, y: 14 },
        {
          opacity: 1,
          y: 0,
          duration: 0.4,
          stagger: 0.06,
          ease: 'power3.out',
          clearProps: 'transform',
        }
      );
    }, rootRef);
    return () => ctx.revert();
  }, []);

  const tiles: Array<{
    id: NavTab;
    label: string;
    icon: React.FC<{ className?: string }>;
    color: string;
  }> = [
    { id: 'quiz', label: t.nav.quizShort, icon: ListChecks, color: '#38BDF8' },
    { id: 'context', label: t.nav.contextShort, icon: FileSearch, color: '#C084FC' },
    { id: 'shadowing', label: t.nav.shadowingShort, icon: Mic, color: '#34D399' },
    { id: 'notes', label: t.nav.notesShort, icon: NotebookPen, color: '#FBBF24' },
    { id: 'social', label: t.nav.socialShort, icon: MessageSquare, color: '#22D3EE' },
    { id: 'vocab', label: t.nav.vocabShort, icon: BookMarked, color: '#FB7185' },
  ];

  return (
    <div ref={rootRef} className="space-y-5">
      {/* Hero: one headline, one primary action, one progress bar */}
      <section
        className="dash-reveal card-surface rounded-3xl p-5 sm:p-6"
        style={{
          backgroundImage:
            'radial-gradient(ellipse 70% 90% at 100% 0%, var(--lc-glow), transparent 65%)',
        }}
      >
        <h2 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
          {t.dashboard.title}
        </h2>

        <button
          type="button"
          onClick={() => onNavigate('review')}
          className="mt-4 flex w-full items-center justify-between gap-3 rounded-2xl bg-[#FF4D00] px-5 py-3.5 text-left text-white shadow-lg shadow-[#FF4D00]/25 transition hover:bg-[#FF621F] active:scale-[0.99] sm:w-auto sm:min-w-[320px]"
        >
          <span className="text-sm font-extrabold">{t.dashboard.reviewCta}</span>
          <span className="inline-flex items-center gap-2 font-mono text-xs font-bold">
            {stats.dueTodayCount} {t.dashboard.cardsUnit}
            <ArrowRight className="h-4 w-4" />
          </span>
        </button>

        <div className="mt-5">
          <div className="flex items-center justify-between font-mono text-xs text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              {stats.dailyGoalPercent >= 100 && (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              )}
              {t.dashboard.dailyProgress}
            </span>
            <span>
              <strong className="text-white">{stats.totalActivityToday}</strong>/{stats.dailyGoal}
            </span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-black/40 ring-1 ring-white/5">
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
        </div>
      </section>

      {/* 3 numbers, no extra text */}
      <section className="dash-reveal grid grid-cols-3 gap-2 sm:gap-3">
        <div className="card-surface min-w-0 rounded-2xl p-3 text-center sm:p-4">
          <Flame className="mx-auto h-4 w-4 text-[#FF4D00]" />
          <div className="mt-1.5 font-mono text-xl font-extrabold text-white sm:text-2xl">
            {stats.activeStreak}
          </div>
          <div className="truncate text-[10px] text-zinc-500 sm:text-xs">{t.dashboard.streak}</div>
        </div>
        <div className="card-surface min-w-0 rounded-2xl p-3 text-center sm:p-4">
          <BookOpenCheck className="mx-auto h-4 w-4 text-emerald-400" />
          <div className="mt-1.5 font-mono text-xl font-extrabold text-white sm:text-2xl">
            {stats.learnedCards}
          </div>
          <div className="truncate text-[10px] text-zinc-500 sm:text-xs">{t.dashboard.learned}</div>
        </div>
        <div className="card-surface min-w-0 rounded-2xl p-3 text-center sm:p-4">
          <Clock className="mx-auto h-4 w-4 text-amber-400" />
          <div
            className={`mt-1.5 font-mono text-xl font-extrabold sm:text-2xl ${
              stats.dueTodayCount > 0 ? 'text-[#FF4D00]' : 'text-emerald-400'
            }`}
          >
            {stats.dueTodayCount}
          </div>
          <div className="truncate text-[10px] text-zinc-500 sm:text-xs">{t.dashboard.due}</div>
        </div>
      </section>

      {/* Quick access: icon + one short word */}
      <section className="dash-reveal grid grid-cols-3 gap-2.5 sm:grid-cols-6">
        {tiles.map((tile) => {
          const Icon = tile.icon;
          return (
            <button
              key={tile.id}
              type="button"
              onClick={() => onNavigate(tile.id)}
              className="card-surface card-interactive relative flex flex-col items-center gap-2 rounded-2xl px-2 py-4 active:scale-95"
            >
              <span
                className="flex h-10 w-10 items-center justify-center rounded-xl"
                style={{ backgroundColor: `${tile.color}1f`, color: tile.color }}
              >
                <Icon className="h-5 w-5" />
              </span>
              <span className="max-w-full truncate text-xs font-bold text-zinc-200">
                {tile.label}
              </span>
              {tile.id === 'quiz' && stats.quizMistakesCount > 0 && (
                <span className="absolute right-2 top-2 rounded-full bg-rose-600 px-1.5 font-mono text-[9px] font-bold text-white">
                  {stats.quizMistakesCount}
                </span>
              )}
            </button>
          );
        })}
      </section>

      {/* Decks: one tidy row each */}
      <section className="dash-reveal space-y-2">
        <h3 className="px-1 text-xs font-semibold uppercase tracking-wider text-zinc-500">
          {t.dashboard.decksTitle}
        </h3>
        <div className="card-surface divide-y divide-white/5 overflow-hidden rounded-2xl">
          {stats.deckSummaries.map(({ deck, totalCards, dueCards, learnedCards }) => {
            const pct = totalCards > 0 ? Math.round((learnedCards / totalCards) * 100) : 0;
            return (
              <button
                key={deck.id}
                type="button"
                onClick={() => onStartDeckReview(deck.id)}
                className="flex w-full min-w-0 items-center gap-3 px-4 py-3 text-left transition hover:bg-white/[0.03]"
              >
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: deck.color }}
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold text-white">{deck.name}</div>
                  <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-black/40">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${pct}%`, backgroundColor: deck.color }}
                    />
                  </div>
                </div>
                <span
                  className={`shrink-0 font-mono text-[11px] font-bold ${
                    dueCards > 0 ? 'text-[#FF4D00]' : 'text-emerald-400'
                  }`}
                >
                  {dueCards > 0 ? dueCards : '✓'}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
