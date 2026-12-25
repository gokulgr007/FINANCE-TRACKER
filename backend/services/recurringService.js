const RecurringTransaction = require('../models/RecurringTransaction');
const Transaction = require('../models/Transaction');

function toUTCDateOnly(date) {
  const d = new Date(date);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function formatDateKey(date) {
  const d = toUTCDateOnly(date);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Advances a UTC date by frequency while clamping month-end dates safely
 * (e.g., Jan 31 + 1 month -> Feb 28/29 instead of rolling into March).
 */
function advanceDateByFrequency(currentDate, frequency, anchorDay = null) {
  const d = toUTCDateOnly(currentDate);
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth();
  const day = anchorDay || d.getUTCDate();

  if (frequency === 'weekly') {
    return new Date(Date.UTC(year, month, d.getUTCDate() + 7));
  }

  if (frequency === 'monthly') {
    const nextMonthIndex = month + 1;
    const targetYear = year + Math.floor(nextMonthIndex / 12);
    const targetMonth = nextMonthIndex % 12;
    const lastDayOfTargetMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
    return new Date(Date.UTC(targetYear, targetMonth, Math.min(day, lastDayOfTargetMonth)));
  }

  if (frequency === 'yearly') {
    const targetYear = year + 1;
    const lastDayOfTargetMonth = new Date(Date.UTC(targetYear, month + 1, 0)).getUTCDate();
    return new Date(Date.UTC(targetYear, month, Math.min(day, lastDayOfTargetMonth)));
  }

  throw new Error(`Unsupported recurring frequency: ${frequency}`);
}

/**
 * Idempotently processes due and overdue recurring transactions up to `asOfDate`.
 * Enforces duplicate prevention via unique MongoDB index on (userId, occurrenceKey).
 */
async function processRecurringTransactions({ userId = null, asOfDate = new Date() } = {}) {
  const today = toUTCDateOnly(asOfDate);
  const filter = {
    enabled: true,
    nextExecutionDate: { $lte: today },
  };
  if (userId) {
    filter.userId = userId;
  }

  const dueSchedules = await RecurringTransaction.find(filter);
  let createdCount = 0;
  let skippedDuplicates = 0;

  for (const schedule of dueSchedules) {
    const anchorDay = toUTCDateOnly(schedule.startDate).getUTCDate();
    const endDate = schedule.endDate ? toUTCDateOnly(schedule.endDate) : null;
    let cursor = toUTCDateOnly(schedule.nextExecutionDate);

    // Safety cap: max 366 occurrences per single pass to avoid pathological loops
    let iterations = 0;
    const MAX_ITERATIONS = 366;

    while (cursor <= today && iterations < MAX_ITERATIONS) {
      if (endDate && cursor > endDate) {
        schedule.enabled = false;
        break;
      }

      const occurrenceKey = `${schedule._id.toString()}:${formatDateKey(cursor)}`;

      try {
        await Transaction.create({
          userId: schedule.userId,
          type: schedule.type,
          amount: schedule.amount,
          category: schedule.category,
          description: schedule.description,
          paymentMethod: schedule.paymentMethod,
          date: cursor,
          notes: `Auto-generated (${schedule.frequency} recurring)`,
          recurringId: schedule._id,
          occurrenceKey,
        });
        createdCount += 1;
      } catch (err) {
        if (err && err.code === 11000) {
          // Idempotent guard: already generated for this occurrence date
          skippedDuplicates += 1;
        } else {
          throw err;
        }
      }

      cursor = advanceDateByFrequency(cursor, schedule.frequency, anchorDay);
      iterations += 1;

      if (endDate && cursor > endDate) {
        schedule.enabled = false;
        break;
      }
    }

    schedule.nextExecutionDate = cursor;
    await schedule.save();
  }

  return {
    processedSchedules: dueSchedules.length,
    createdCount,
    skippedDuplicates,
  };
}

let schedulerTimer = null;

function startRecurringScheduler(intervalMs = 15 * 60 * 1000) {
  if (schedulerTimer) return;
  // Initial safe sweep shortly after startup
  setTimeout(() => {
    processRecurringTransactions().catch((err) => {
      console.error('[Recurring Scheduler Initial Error]', err.message);
    });
  }, 5000);

  schedulerTimer = setInterval(() => {
    processRecurringTransactions().catch((err) => {
      console.error('[Recurring Scheduler Error]', err.message);
    });
  }, intervalMs);
  schedulerTimer.unref();
}

function stopRecurringScheduler() {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
}

module.exports = {
  toUTCDateOnly,
  formatDateKey,
  advanceDateByFrequency,
  processRecurringTransactions,
  startRecurringScheduler,
  stopRecurringScheduler,
};
