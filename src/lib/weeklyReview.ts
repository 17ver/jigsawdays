import { weekDays, type ISODate } from './dates';
import { dayStatus, getLog, indexLogs, isWeekly, weeklyScore, weekProgress } from './rules';
import type { DayStatus, Habit, HabitLog } from './types';

type ReviewStatus = DayStatus | 'future';

/** หน้าทบทวนอ่านกฎเดียวกับหน้า “วันนี้” ไม่เขียนหรือเปลี่ยนคะแนนย้อนหลัง */
export function weeklyReview(habits: Habit[], logs: HabitLog[], weekStart: ISODate, today: ISODate) {
  const days = weekDays(weekStart);
  const lastDay = days[6];
  const index = indexLogs(logs);
  const inWeek = habits.filter((habit) => habit.startDate <= lastDay && habit.startDate <= today);
  const rows = inWeek.map((habit) => ({
    habit,
    weekly: isWeekly(habit) ? weekProgress(habit, index, weekStart, today) : null,
    cells: days.map((date) => {
      const log = date <= today ? getLog(index, habit.id, date) : undefined;
      const status: ReviewStatus = date > today ? 'future' : dayStatus(habit, date, today, log);
      return { date, status, kind: status === 'done' ? log?.kind : undefined };
    }),
  }));
  return { days, rows, score: weeklyScore(inWeek, logs, weekStart, today) };
}
