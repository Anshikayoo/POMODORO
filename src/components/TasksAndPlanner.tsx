import React, { useState } from 'react';
import {
  Plus,
  Trash2,
  Check,
  Edit3,
  Target,
  GripVertical,
  ArrowUp,
  ArrowDown,
  Calendar,
  GraduationCap,
} from 'lucide-react';
import { ExamCountdown, Language, SubjectTag, TodoTask } from '../types';
import { formatDateKey } from '../utils/badges';
import { formatLocalDate, formatLocalNumber, getFirstDayOfWeek, tr } from '../utils/i18n';

interface TasksAndPlannerProps {
  lang: Language;
  tasks: TodoTask[];
  currentTaskId: string | null;
  subjects: SubjectTag[];
  exams: ExamCountdown[];
  onSetCurrentTask: (id: string | null) => void;
  onAddTask: (task: Omit<TodoTask, 'id' | 'createdAt' | 'completed' | 'completedPomodoros'>) => void;
  onUpdateTask: (id: string, patch: Partial<TodoTask>) => void;
  onDeleteTask: (id: string) => void;
  onReorderTasks: (nextTasks: TodoTask[]) => void;
  onAddExam: (exam: Omit<ExamCountdown, 'id'>) => void;
  onDeleteExam: (id: string) => void;
}

export const TasksAndPlanner: React.FC<TasksAndPlannerProps> = ({
  lang,
  tasks,
  currentTaskId,
  subjects,
  exams,
  onSetCurrentTask,
  onAddTask,
  onUpdateTask,
  onDeleteTask,
  onReorderTasks,
  onAddExam,
  onDeleteExam,
}) => {
  const [subView, setSubView] = useState<'tasks' | 'planner'>('tasks');
  const [title, setTitle] = useState('');
  const [est, setEst] = useState(2);
  const [subjId, setSubjId] = useState<string>('');
  const [scheduledDay, setScheduledDay] = useState<string>(formatDateKey(new Date()));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  const [examName, setExamName] = useState('');
  const [examDate, setExamDate] = useState('');

  const today = new Date();
  const todayKey = formatDateKey(today);

  // Respect locale's first day of the week in Weekly Planner view
  const firstDow = getFirstDayOfWeek(lang);
  const currDow = today.getDay();
  const offsetToStart = (currDow - firstDow + 7) % 7;
  const weekStart = new Date(today);
  weekStart.setDate(today.getDate() - offsetToStart);

  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart);
    d.setDate(weekStart.getDate() + i);
    const key = formatDateKey(d);
    return {
      key,
      label:
        key === todayKey
          ? tr(lang, 'today')
          : formatLocalDate(lang, d, { weekday: 'short', month: 'short', day: 'numeric' }),
    };
  });

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = title.trim();
    if (!cleaned) return;
    onAddTask({
      title: cleaned,
      estimatedPomodoros: Math.max(1, Math.min(20, est)),
      subjectId: subjId || null,
      scheduledDay: subView === 'planner' ? scheduledDay : todayKey,
    });
    setTitle('');
    setEst(2);
  };

  const moveTask = (from: number, to: number) => {
    if (to < 0 || to >= tasks.length) return;
    const copy = [...tasks];
    const [moved] = copy.splice(from, 1);
    copy.splice(to, 0, moved);
    onReorderTasks(copy);
  };

  const handleAddExam = (e: React.FormEvent) => {
    e.preventDefault();
    if (!examName.trim() || !examDate) return;
    onAddExam({ name: examName.trim(), date: examDate });
    setExamName('');
    setExamDate('');
  };

  const getDaysLeft = (dateStr: string) => {
    const target = new Date(dateStr + 'T00:00:00');
    const now = new Date(todayKey + 'T00:00:00');
    return Math.ceil((target.getTime() - now.getTime()) / 86400000);
  };

  return (
    <div className="w-full max-w-4xl mx-auto space-y-6 text-slate-900 dark:text-slate-100">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        <div className="lg:col-span-2 rounded-2xl backdrop-blur-xl bg-white/85 dark:bg-slate-900/75 border border-slate-900/10 dark:border-white/15 p-5 shadow-lg space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold">{tr(lang, 'tasksTitle')}</h2>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-900/5 dark:bg-white/10">
              <button
                type="button"
                onClick={() => setSubView('tasks')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  subView === 'tasks' ? 'bg-white dark:bg-slate-800 shadow-sm' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {tr(lang, 'todoList')}
              </button>
              <button
                type="button"
                onClick={() => setSubView('planner')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 transition-colors ${
                  subView === 'planner' ? 'bg-white dark:bg-slate-800 shadow-sm' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>{tr(lang, 'weeklyPlanner')}</span>
              </button>
            </div>
          </div>

          <form onSubmit={handleCreateTask} className="flex flex-wrap gap-2">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={tr(lang, 'addTaskPlaceholder')}
              className="flex-1 min-w-[180px] px-3 py-2 text-sm rounded-xl bg-slate-900/5 dark:bg-white/10 border border-slate-900/10 dark:border-white/15"
            />
            <select
              aria-label="Subject tag"
              value={subjId}
              onChange={(e) => setSubjId(e.target.value)}
              className="px-2.5 py-2 text-xs rounded-xl bg-slate-900/5 dark:bg-slate-800 border border-slate-900/10 dark:border-white/15"
            >
              <option value="">{tr(lang, 'generalSubject')}</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            {subView === 'planner' && (
              <select
                aria-label="Scheduled day"
                value={scheduledDay}
                onChange={(e) => setScheduledDay(e.target.value)}
                className="px-2.5 py-2 text-xs rounded-xl bg-slate-900/5 dark:bg-slate-800 border border-slate-900/10 dark:border-white/15"
              >
                {weekDays.map((d) => (
                  <option key={d.key} value={d.key}>
                    {d.label}
                  </option>
                ))}
              </select>
            )}
            <label className="flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-xl bg-slate-900/5 dark:bg-white/10">
              <span>Est</span>
              <input
                type="number"
                min={1}
                max={20}
                value={est}
                onChange={(e) => setEst(Number(e.target.value))}
                className="w-10 bg-transparent text-center font-mono"
              />
            </label>
            <button
              type="submit"
              className="min-h-[40px] px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap"
              style={{ backgroundColor: 'var(--fn-accent)', color: 'var(--fn-accent-fg)' }}
            >
              <Plus className="w-4 h-4" />
              <span>{tr(lang, 'addBtn')}</span>
            </button>
          </form>

          {subView === 'tasks' && (
            <div className="divide-y divide-slate-900/10 dark:divide-white/10">
              {tasks.length === 0 && (
                <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  {tr(lang, 'noTaskSelected')}
                </p>
              )}
              {tasks.map((task, idx) => {
                const isCurrent = task.id === currentTaskId;
                const subj = subjects.find((s) => s.id === task.subjectId);
                return (
                  <div
                    key={task.id}
                    draggable
                    onDragStart={() => setDragIdx(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragIdx !== null && dragIdx !== idx) moveTask(dragIdx, idx);
                      setDragIdx(null);
                    }}
                    className={`py-3 flex items-center gap-2.5 transition-colors ${
                      isCurrent ? 'bg-amber-500/10 -mx-3 px-3 rounded-xl' : ''
                    }`}
                  >
                    <span className="cursor-grab text-slate-400 hidden sm:inline">
                      <GripVertical className="w-4 h-4" />
                    </span>

                    <button
                      type="button"
                      aria-label={task.completed ? 'Mark incomplete' : 'Mark complete'}
                      onClick={() => onUpdateTask(task.id, { completed: !task.completed })}
                      className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                        task.completed
                          ? 'bg-emerald-500 border-emerald-500 text-white'
                          : 'border-slate-400 dark:border-slate-500'
                      }`}
                    >
                      {task.completed && <Check className="w-3.5 h-3.5" />}
                    </button>

                    <div className="flex-1 min-w-0">
                      {editingId === task.id ? (
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                onUpdateTask(task.id, { title: editTitle.trim() || task.title });
                                setEditingId(null);
                              }
                            }}
                            className="flex-1 px-2 py-1 text-sm rounded-lg border border-slate-400/40 bg-transparent"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={() => {
                              onUpdateTask(task.id, { title: editTitle.trim() || task.title });
                              setEditingId(null);
                            }}
                            className="text-xs font-medium px-2 py-1 rounded bg-emerald-500 text-white"
                          >
                            {tr(lang, 'saveNote')}
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className={`text-sm font-medium truncate ${task.completed ? 'line-through opacity-55' : ''}`}>
                            {task.title}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2 tabular-nums">
                            <span>
                              {formatLocalNumber(lang, task.completedPomodoros)}/
                              {formatLocalNumber(lang, task.estimatedPomodoros)}
                            </span>
                            {subj && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span style={{ color: subj.color }}>{subj.name}</span>
                              </>
                            )}
                            {task.scheduledDay && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {task.scheduledDay === todayKey
                                    ? tr(lang, 'today')
                                    : formatLocalDate(lang, new Date(task.scheduledDay + 'T00:00:00'), {
                                        month: 'short',
                                        day: 'numeric',
                                      })}
                                </span>
                              </>
                            )}
                          </div>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onSetCurrentTask(isCurrent ? null : task.id)}
                        title={tr(lang, 'currentTask')}
                        className={`p-2 rounded-lg text-xs transition-colors ${
                          isCurrent ? 'text-amber-500 bg-amber-500/15' : 'text-slate-400 hover:text-slate-700 dark:hover:text-white'
                        }`}
                      >
                        <Target className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveTask(idx, idx - 1)}
                        disabled={idx === 0}
                        aria-label="Move up"
                        className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveTask(idx, idx + 1)}
                        disabled={idx === tasks.length - 1}
                        aria-label="Move down"
                        className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(task.id);
                          setEditTitle(task.title);
                        }}
                        aria-label="Edit task"
                        className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteTask(task.id)}
                        aria-label="Delete task"
                        className="p-1.5 text-slate-400 hover:text-rose-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {subView === 'planner' && (
            <div className="space-y-3">
              {weekDays.map((day) => {
                const dayTasks = tasks.filter((t) => (t.scheduledDay || todayKey) === day.key);
                return (
                  <div
                    key={day.key}
                    className="p-3 rounded-xl border border-slate-900/10 dark:border-white/10 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span>{day.label}</span>
                      <span className="text-slate-500 tabular-nums">{formatLocalNumber(lang, dayTasks.length)}</span>
                    </div>
                    {dayTasks.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">—</p>
                    ) : (
                      <div className="space-y-1.5">
                        {dayTasks.map((t) => (
                          <div key={t.id} className="flex items-center justify-between gap-2 text-xs">
                            <button
                              type="button"
                              onClick={() => onUpdateTask(t.id, { completed: !t.completed })}
                              className={`text-start truncate flex-1 ${t.completed ? 'line-through opacity-55' : ''}`}
                            >
                              {t.completed ? '✓ ' : '○ '}
                              {t.title}
                            </button>
                            <select
                              aria-label={`Move ${t.title} to day`}
                              value={t.scheduledDay || todayKey}
                              onChange={(e) => onUpdateTask(t.id, { scheduledDay: e.target.value })}
                              className="bg-transparent border border-slate-900/15 dark:border-white/15 rounded px-1.5 py-0.5 text-[11px]"
                            >
                              {weekDays.map((d) => (
                                <option key={d.key} value={d.key} className="dark:bg-slate-900">
                                  {d.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Exam Countdown Widget */}
        <div className="rounded-2xl backdrop-blur-xl bg-white/85 dark:bg-slate-900/75 border border-slate-900/10 dark:border-white/15 p-5 shadow-lg space-y-4">
          <div className="flex items-center gap-2">
            <GraduationCap className="w-5 h-5" style={{ color: 'var(--fn-accent)' }} />
            <h3 className="text-base font-bold">{tr(lang, 'examCountdown')}</h3>
          </div>

          <form onSubmit={handleAddExam} className="space-y-2">
            <input
              type="text"
              value={examName}
              onChange={(e) => setExamName(e.target.value)}
              placeholder="Exam name"
              className="w-full px-3 py-2 text-xs rounded-xl bg-slate-900/5 dark:bg-white/10 border border-slate-900/10 dark:border-white/15"
            />
            <div className="flex gap-2">
              <input
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className="flex-1 px-3 py-2 text-xs rounded-xl bg-slate-900/5 dark:bg-white/10 border border-slate-900/10 dark:border-white/15"
              />
              <button
                type="submit"
                className="px-3 py-2 rounded-xl text-xs font-semibold"
                style={{ backgroundColor: 'var(--fn-accent)', color: 'var(--fn-accent-fg)' }}
              >
                {tr(lang, 'addBtn')}
              </button>
            </div>
          </form>

          <div className="divide-y divide-slate-900/10 dark:divide-white/10">
            {exams
              .slice()
              .sort((a, b) => a.date.localeCompare(b.date))
              .map((exam) => {
                const daysLeft = getDaysLeft(exam.date);
                return (
                  <div key={exam.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">{exam.name}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {formatLocalDate(lang, new Date(exam.date + 'T00:00:00'), {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                        })}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-xs font-bold tabular-nums ${
                          daysLeft < 0
                            ? 'text-slate-400'
                            : daysLeft <= 7
                              ? 'text-rose-500'
                              : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {daysLeft === 0
                          ? tr(lang, 'today')
                          : daysLeft < 0
                            ? 'Passed'
                            : `${formatLocalNumber(lang, daysLeft)}d`}
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove ${exam.name}`}
                        onClick={() => onDeleteExam(exam.id)}
                        className="p-1 text-slate-400 hover:text-rose-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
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
