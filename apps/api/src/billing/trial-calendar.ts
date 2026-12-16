interface LocalDateParts {
  year: number;
  month: number; // 1..12
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function getLocalParts(date: Date, timeZone: string): LocalDateParts {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const parts = formatter.formatToParts(date);
  const map = new Map<string, number>();
  for (const p of parts) {
    if (p.type !== 'literal') {
      map.set(p.type, Number(p.value));
    }
  }
  return {
    year: map.get('year') ?? date.getUTCFullYear(),
    month: map.get('month') ?? date.getUTCMonth() + 1,
    day: map.get('day') ?? date.getUTCDate(),
    hour: map.get('hour') ?? date.getUTCHours(),
    minute: map.get('minute') ?? date.getUTCMinutes(),
    second: map.get('second') ?? date.getUTCSeconds(),
  };
}

function daysInGregorianMonth(year: number, month1To12: number): number {
  return new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
}

/**
 * Converts a wall-clock date/time in `timeZone` into a UTC Date.
 * Uses two-pass offset resolution so DST transitions at the target date are exact.
 */
function zonedWallClockToUtc(parts: LocalDateParts, timeZone: string): Date {
  const utcGuessMs = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  const guessDate = new Date(utcGuessMs);
  const observed = getLocalParts(guessDate, timeZone);
  const observedAsUtcMs = Date.UTC(
    observed.year,
    observed.month - 1,
    observed.day,
    observed.hour,
    observed.minute,
    observed.second,
  );
  const offsetMs = observedAsUtcMs - utcGuessMs;
  const refined = new Date(utcGuessMs - offsetMs);

  // Second pass handles rare boundary shifts across DST transitions.
  const refinedObserved = getLocalParts(refined, timeZone);
  const refinedObservedAsUtcMs = Date.UTC(
    refinedObserved.year,
    refinedObserved.month - 1,
    refinedObserved.day,
    refinedObserved.hour,
    refinedObserved.minute,
    refinedObserved.second,
  );
  return new Date(refined.getTime() - (refinedObservedAsUtcMs - utcGuessMs));
}

/**
 * Adds `months` calendar months to `activatedAt` in `billingTimezone`,
 * clipping end-of-month dates (e.g. Jan 31 + 1m -> Feb 28 or Feb 29 on leap years).
 * Period end is exclusive (§5).
 */
export function addCalendarMonthsClipped(
  activatedAt: Date,
  months: number,
  billingTimezone: string,
): Date {
  const local = getLocalParts(activatedAt, billingTimezone);
  const totalMonths = (local.year * 12 + (local.month - 1)) + months;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (totalMonths % 12) + 1;
  const maxDay = daysInGregorianMonth(targetYear, targetMonth);
  const clippedDay = Math.min(local.day, maxDay);

  return zonedWallClockToUtc(
    {
      year: targetYear,
      month: targetMonth,
      day: clippedDay,
      hour: local.hour,
      minute: local.minute,
      second: local.second,
    },
    billingTimezone,
  );
}
