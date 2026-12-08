import React from 'react';
import { Download, Award, Image as ImageIcon, Flame, AlertCircle } from 'lucide-react';
import { FocusSessionRecord, Language, SubjectTag } from '../types';
import {
  BADGE_DEFINITIONS,
  calculateStreaks,
  downloadWeeklySummaryCard,
  evaluateEarnedBadges,
  formatDateKey,
} from '../utils/badges';
import { exportSessionsAsCsv } from '../utils/storage';
import { formatLocalDate, formatLocalNumber, tr } from '../utils/i18n';
import type { TranslationKey } from '../i18n/types';

interface StatsViewProps {
  sessions: FocusSessionRecord[];
  subjects: SubjectTag[];
  dailyGoalMinutes: number;
  lang: Language;
  onUpdateDailyGoal: (mins: number) => void;
}

export const StatsView: React.FC<StatsViewProps> = ({
  sessions,
  subjects,
  dailyGoalMinutes,
  lang,
  onUpdateDailyGoal,
}) => {
  const now = new Date();
  const todayKey = formatDateKey(now);
  const weekAgo = new Date(now);
  weekAgo.setDate(now.getDate() - 6);
  const weekStartKey = formatDateKey(weekAgo);
  const monthPrefix = todayKey.slice(0, 7);

  const todayMins = sessions
    .filter((s) => s.dateKey === todayKey)
    .reduce((sum, s) => sum + s.durationMinutes, 0);
  const weekMins = sessions
    .filter((s) => s.dateKey >= weekStartKey)
    .reduce((sum, s) => sum + s.durationMinutes, 0);
  const monthMins = sessions
    .filter((s) => s.dateKey.startsWith(monthPrefix))
    .reduce((sum, s) => sum + s.durationMinutes, 0);

  const totalDistractions = sessions
    .filter((s) => s.dateKey >= weekStartKey)
    .reduce((sum, s) => sum + (s.distractions || 0), 0);

  const { current: currentStreak, longest: longestStreak } = calculateStreaks(sessions);
  const earnedBadges = evaluateEarnedBadges(sessions);

  const last7Days = Array.from({ length: 7 }, (_, idx) => {
    const d = new Date(now);
    d.setDate(now.getDate() - (6 - idx));
    const key = formatDateKey(d);
    const mins = sessions
      .filter((s) => s.dateKey === key)
      .reduce((sum, s) => sum + s.durationMinutes, 0);
    return {
      key,
      label: formatLocalDate(lang, d, { weekday: 'short' }),
      mins,
    };
  });
  const maxDayMins = Math.max(60, ...last7Days.map((d) => d.mins));

  const last30Days = Array.from({ length: 30 }, (_, idx) => {
    const d = new Date(now);
    d.setDate(now.getDate() - (29 - idx));
    const key = formatDateKey(d);
    const mins = sessions
      .filter((s) => s.dateKey === key)
      .reduce((sum, s) => sum + s.durationMinutes, 0);
    return { key, day: formatLocalNumber(lang, d.getDate()), mins };
  });

  const subjectTotals = subjects
    .map((sub) => ({
      ...sub,
      mins: sessions.filter((s) => s.subjectId === sub.id).reduce((sum, s) => sum + s.durationMinutes, 0),
    }))
    .concat({
      id: 'general',
      name: tr(lang, 'generalSubject'),
      color: '#94a3b8',
      mins: sessions.filter((s) => !s.subjectId).reduce((sum, s) => sum + s.durationMinutes, 0),
    })
    .filter((s) => s.mins > 0)
    .sort((a, b) => b.mins - a.mins);

  const goalPercent = Math.min(100, Math.round((todayMins / Math.max(1, dailyGoalMinutes)) * 100));

  return (
    <div className="w-full max-w-5xl mx-auto space-y-6 text-slate-900 dark:text-slate-100">
      {/* Header & Exports */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl backdrop-blur-xl bg-white/85 dark:bg-slate-900/75 border border-slate-900/10 dark:border-white/15 p-5 shadow-lg">
        <div>
          <h2 className="text-lg font-bold">{tr(lang, 'statsTitle')}</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tr(lang, 'worksOffline')} · {formatLocalNumber(lang, sessions.length)} sessions
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => downloadWeeklySummaryCard({ sessions, subjects, lang })}
            className="min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 border border-slate-900/15 dark:border-white/20 hover:bg-slate-900/5 dark:hover:bg-white/10"
          >
            <ImageIcon className="w-4 h-4" />
            <span>{tr(lang, 'shareWeeklyCard')}</span>
          </button>
          <button
            type="button"
            onClick={() => exportSessionsAsCsv(sessions, subjects)}
            className="min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5"
            style={{ backgroundColor: 'var(--fn-accent)', color: 'var(--fn-accent-fg)' }}
          >
            <Download className="w-4 h-4" />
            <span>{tr(lang, 'exportCsv')}</span>
          </button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="rounded-2xl backdrop-blur-xl bg-white/85 dark:bg-slate-900/75 border border-slate-900/10 dark:border-white/15 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">{tr(lang, 'today')}</div>
          <div className="text-2xl font-bold tabular-nums mt-1">{formatLocalNumber(lang, todayMins)} min</div>
        </div>
        <div className="rounded-2xl backdrop-blur-xl bg-white/85 dark:bg-slate-900/75 border border-slate-900/10 dark:border-white/15 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">{tr(lang, 'thisWeek')}</div>
          <div className="text-2xl font-bold tabular-nums mt-1">
            {formatLocalNumber(lang, Math.round((weekMins / 60) * 10) / 10)} hrs
          </div>
        </div>
        <div className="rounded-2xl backdrop-blur-xl bg-white/85 dark:bg-slate-900/75 border border-slate-900/10 dark:border-white/15 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">{tr(lang, 'thisMonth')}</div>
          <div className="text-2xl font-bold tabular-nums mt-1">
            {formatLocalNumber(lang, Math.round((monthMins / 60) * 10) / 10)} hrs
          </div>
        </div>
        <div className="rounded-2xl backdrop-blur-xl bg-white/85 dark:bg-slate-900/75 border border-slate-900/10 dark:border-white/15 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
            <Flame className="w-3.5 h-3.5 text-amber-500" />
            <span>{tr(lang, 'streaks')}</span>
          </div>
          <div className="text-2xl font-bold tabular-nums mt-1">
            {formatLocalNumber(lang, currentStreak)}d{' '}
            <span className="text-xs font-normal text-slate-500">/ {formatLocalNumber(lang, longestStreak)}d</span>
          </div>
        </div>
        <div className="rounded-2xl backdrop-blur-xl bg-white/85 dark:bg-slate-900/75 border border-slate-900/10 dark:border-white/15 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
            <AlertCircle className="w-3.5 h-3.5 text-rose-500" />
            <span>{tr(lang, 'distractions7d')}</span>
          </div>
          <div className="text-2xl font-bold tabular-nums mt-1">{formatLocalNumber(lang, totalDistractions)}</div>
        </div>
      </div>

      {/* Daily Goal Progress */}
      <div className="rounded-2xl backdrop-blur-xl bg-white/85 dark:bg-slate-900/75 border border-slate-900/10 dark:border-white/15 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="font-semibold">
            {tr(lang, 'dailyGoal')}: {formatLocalNumber(lang, todayMins)} / {formatLocalNumber(lang, dailyGoalMinutes)} min ({formatLocalNumber(lang, goalPercent)}%)
          </span>
          <label className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>Target (min):</span>
            <input
              type="number"
              min={15}
              max={720}
              step={15}
              value={dailyGoalMinutes}
              onChange={(e) => onUpdateDailyGoal(Math.max(15, Number(e.target.value) || 60))}
              className="w-20 px-2 py-1 rounded-lg bg-slate-900/5 dark:bg-white/10 border border-slate-900/10 dark:border-white/15 tabular-nums"
            />
          </label>
        </div>
        <div className="h-3 rounded-full bg-slate-900/10 dark:bg-white/10 overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{ width: `${goalPercent}%`, backgroundColor: 'var(--fn-accent)' }}
          />
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl backdrop-blur-xl bg-white/85 dark:bg-slate-900/75 border border-slate-900/10 dark:border-white/15 p-5">
          <h3 className="text-sm font-bold mb-4">{tr(lang, 'thisWeek')} (min)</h3>
          <svg viewBox="0 0 360 160" className="w-full h-44">
            {last7Days.map((d, i) => {
              const barH = Math.round((d.mins / maxDayMins) * 110);
              const x = 14 + i * 49;
              const y = 128 - barH;
              return (
                <g key={d.key}>
                  <rect
                    x={x}
                    y={y}
                    width="32"
                    height={Math.max(4, barH)}
                    rx="6"
                    fill="var(--fn-accent)"
                    opacity={d.mins > 0 ? 0.9 : 0.2}
                  />
                  <text
                    x={x + 16}
                    y={148}
                    textAnchor="middle"
                    className="fill-slate-500 dark:fill-slate-400 text-[10px]"
                  >
                    {d.label}
                  </text>
                  {d.mins > 0 && (
                    <text
                      x={x + 16}
                      y={y - 5}
                      textAnchor="middle"
                      className="fill-slate-700 dark:fill-slate-200 text-[10px] font-mono"
                    >
                      {formatLocalNumber(lang, d.mins)}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        <div className="rounded-2xl backdrop-blur-xl bg-white/85 dark:bg-slate-900/75 border border-slate-900/10 dark:border-white/15 p-5">
          <h3 className="text-sm font-bold mb-4">30-Day Focus Heatmap</h3>
          <div className="grid grid-cols-10 gap-2">
            {last30Days.map((cell) => {
              const intensity =
                cell.mins === 0
                  ? 'bg-slate-900/10 dark:bg-white/10'
                  : cell.mins < 30
                    ? 'bg-emerald-500/35'
                    : cell.mins < 90
                      ? 'bg-emerald-500/65'
                      : 'bg-emerald-500';
              return (
                <div
                  key={cell.key}
                  title={`${cell.key}: ${cell.mins} min`}
                  className={`aspect-square rounded-md flex items-center justify-center text-[10px] tabular-nums ${intensity}`}
                >
                  {cell.day}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Subject Breakdown & Badges */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl backdrop-blur-xl bg-white/85 dark:bg-slate-900/75 border border-slate-900/10 dark:border-white/15 p-5 space-y-3">
          <h3 className="text-sm font-bold">Subject Breakdown</h3>
          {subjectTotals.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Complete a session with a subject tag to view your distribution here.
            </p>
          ) : (
            <div className="space-y-2.5">
              {subjectTotals.map((sub) => {
                const maxSub = subjectTotals[0].mins || 1;
                const pct = Math.round((sub.mins / maxSub) * 100);
                return (
                  <div key={sub.id} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium">{sub.name}</span>
                      <span className="tabular-nums text-slate-500">{formatLocalNumber(lang, sub.mins)} min</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-900/10 dark:bg-white/10 overflow-hidden">
                      <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: sub.color }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Badges using translation keys */}
        <div className="rounded-2xl backdrop-blur-xl bg-white/85 dark:bg-slate-900/75 border border-slate-900/10 dark:border-white/15 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4" style={{ color: 'var(--fn-accent)' }} />
            <h3 className="text-sm font-bold">
              Badges ({formatLocalNumber(lang, earnedBadges.length)}/{formatLocalNumber(lang, BADGE_DEFINITIONS.length)})
            </h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {BADGE_DEFINITIONS.map((b) => {
              const unlocked = earnedBadges.includes(b.id);
              return (
                <div
                  key={b.id}
                  className={`p-3 rounded-xl border flex items-start gap-2.5 ${
                    unlocked ? 'border-amber-500/40 bg-amber-500/10' : 'border-slate-900/10 dark:border-white/10 opacity-50'
                  }`}
                >
                  <span className="text-xl" aria-hidden="true">
                    {b.icon}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold">{tr(lang, b.titleKey as TranslationKey)}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {tr(lang, b.descKey as TranslationKey)}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
