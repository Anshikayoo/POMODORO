import { BadgeDef, BadgeId, FocusSessionRecord, Language, SubjectTag } from '../types';
import { tr } from '../i18n';

export const BADGE_DEFINITIONS: BadgeDef[] = [
  { id: 'first-pomodoro', titleKey: 'badgeFirstTitle', descKey: 'badgeFirstDesc', icon: '🌱' },
  { id: 'streak-7', titleKey: 'badgeStreakTitle', descKey: 'badgeStreakDesc', icon: '🔥' },
  { id: 'hours-100', titleKey: 'badgeHoursTitle', descKey: 'badgeHoursDesc', icon: '🏆' },
  { id: 'early-bird', titleKey: 'badgeEarlyTitle', descKey: 'badgeEarlyDesc', icon: '🌅' },
  { id: 'night-owl', titleKey: 'badgeNightTitle', descKey: 'badgeNightDesc', icon: '🦉' },
  { id: 'deep-worker', titleKey: 'badgeDeepTitle', descKey: 'badgeDeepDesc', icon: '🧠' },
  { id: 'distraction-fighter', titleKey: 'badgeLaserTitle', descKey: 'badgeLaserDesc', icon: '🎯' },
];

export function formatDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function calculateStreaks(sessions: FocusSessionRecord[]): { current: number; longest: number } {
  const uniqueDays = Array.from(new Set(sessions.map((s) => s.dateKey))).sort();
  if (uniqueDays.length === 0) return { current: 0, longest: 0 };

  let longest = 1;
  let run = 1;
  for (let i = 1; i < uniqueDays.length; i++) {
    const prev = new Date(uniqueDays[i - 1] + 'T00:00:00');
    const curr = new Date(uniqueDays[i] + 'T00:00:00');
    const diffDays = Math.round((curr.getTime() - prev.getTime()) / 86400000);
    if (diffDays === 1) {
      run++;
      if (run > longest) longest = run;
    } else {
      run = 1;
    }
  }

  const todayKey = formatDateKey(new Date());
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayKey = formatDateKey(yesterday);

  let current = 0;
  const cursorKey = uniqueDays.includes(todayKey)
    ? todayKey
    : uniqueDays.includes(yesterdayKey)
      ? yesterdayKey
      : '';

  if (cursorKey) {
    const daySet = new Set(uniqueDays);
    const cursor = new Date(cursorKey + 'T00:00:00');
    while (daySet.has(formatDateKey(cursor))) {
      current++;
      cursor.setDate(cursor.getDate() - 1);
    }
  }

  return { current, longest };
}

export function evaluateEarnedBadges(sessions: FocusSessionRecord[]): BadgeId[] {
  const earned = new Set<BadgeId>();
  if (sessions.length >= 1) earned.add('first-pomodoro');
  const { longest } = calculateStreaks(sessions);
  if (longest >= 7) earned.add('streak-7');
  const totalMinutes = sessions.reduce((s, r) => s + r.durationMinutes, 0);
  if (totalMinutes >= 6000) earned.add('hours-100');
  if (sessions.some((s) => s.hour < 8)) earned.add('early-bird');
  if (sessions.some((s) => s.hour >= 22)) earned.add('night-owl');
  if (sessions.some((s) => s.durationMinutes >= 50)) earned.add('deep-worker');
  if (sessions.filter((s) => s.distractions === 0).length >= 5) earned.add('distraction-fighter');
  return Array.from(earned);
}

export function downloadWeeklySummaryCard(params: {
  sessions: FocusSessionRecord[];
  subjects: SubjectTag[];
  lang: Language;
}) {
  const now = new Date();
  const weekAgo = new Date();
  weekAgo.setDate(now.getDate() - 6);
  const startKey = formatDateKey(weekAgo);

  const weekSessions = params.sessions.filter((s) => s.dateKey >= startKey);
  const totalMins = weekSessions.reduce((acc, s) => acc + s.durationMinutes, 0);
  const { current } = calculateStreaks(params.sessions);
  const earned = evaluateEarnedBadges(params.sessions);

  const bySubject: Record<string, number> = {};
  for (const s of weekSessions) {
    const k = s.subjectId || 'general';
    bySubject[k] = (bySubject[k] || 0) + s.durationMinutes;
  }
  const topSubjectId = Object.entries(bySubject).sort((a, b) => b[1] - a[1])[0]?.[0];
  const topSubjectName =
    params.subjects.find((sub) => sub.id === topSubjectId)?.name || tr(params.lang, 'generalSubject');

  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 540;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const grad = ctx.createLinearGradient(0, 0, 960, 540);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.55, '#1e1b4b');
  grad.addColorStop(1, '#134e4a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 960, 540);

  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 28, 904, 484);

  ctx.fillStyle = '#f59e0b';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('FOCUSNEST · WEEKLY STUDY REPORT', 64, 86);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 42px system-ui, sans-serif';
  ctx.fillText(tr(params.lang, 'thisWeek'), 64, 144);

  const boxes = [
    { label: tr(params.lang, 'totalFocusedHours'), value: `${(totalMins / 60).toFixed(1)} hrs` },
    { label: 'Sessions', value: `${weekSessions.length}` },
    { label: tr(params.lang, 'streaks'), value: `${current}d` },
    { label: 'Top Subject', value: topSubjectName.slice(0, 14) },
  ];

  boxes.forEach((box, idx) => {
    const x = 64 + idx * 212;
    const y = 195;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(x, y, 194, 130);
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.strokeRect(x, y, 194, 130);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillText(box.label, x + 18, y + 40);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText(box.value, x + 18, y + 92);
  });

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 18px system-ui, sans-serif';
  const badgeIcons = earned
    .map((id) => BADGE_DEFINITIONS.find((b) => b.id === id)?.icon || '')
    .join('  ');
  ctx.fillText(
    `Badges Earned (${earned.length}/${BADGE_DEFINITIONS.length}): ${badgeIcons || 'Keep going!'}`,
    64,
    395
  );

  ctx.fillStyle = '#94a3b8';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText(`Generated on ${formatDateKey(now)} · FocusNest Study Sanctuary`, 64, 468);

  const link = document.createElement('a');
  link.download = `focusnest-weekly-${formatDateKey(now)}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
