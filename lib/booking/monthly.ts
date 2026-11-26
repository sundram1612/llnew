/**
 * Library Shift Assignment Utilities
 *
 * In StudySpot 24/7 library, seats are assigned on an ongoing basis.
 * A booked shift remains occupied / non-vacant everyday across all dates
 * until either the student releases the seat or the library admin removes them.
 */

export const ONGOING_END_YEAR = 2099;

export function createOngoingEndDate(startsAt: Date, durationHours: number): Date {
  const endHour = (startsAt.getHours() + durationHours) % 24;
  return new Date(ONGOING_END_YEAR, 11, 31, endHour, startsAt.getMinutes(), 0, 0);
}

export function isMultiDayOrOngoing(startsAt: Date, endsAt: Date): boolean {
  return endsAt.getTime() - startsAt.getTime() > 24 * 60 * 60 * 1000;
}

export function isOngoingBooking(endsAt: Date): boolean {
  return endsAt.getFullYear() >= 2099;
}

/**
 * Normalizes daily shift hours into one or two contiguous 0..24 intervals.
 * Handles shifts crossing midnight (e.g. 22:00 to 02:00 becomes [22, 24] and [0, 2]).
 */
export function getNormalizedIntervals(startHour: number, endHour: number): { s: number; e: number }[] {
  if (endHour > startHour) {
    return [{ s: startHour, e: endHour }];
  } else if (endHour < startHour) {
    // Crosses midnight
    return [
      { s: startHour, e: 24 },
      { s: 0, e: endHour },
    ];
  } else {
    // 24-hour full day
    return [{ s: 0, e: 24 }];
  }
}

/**
 * Checks whether an hour slot (0..23) falls inside a booking's daily shift hours.
 */
export function isHourInBookingShift(
  hour: number,
  booking: { startsAt: Date; endsAt: Date }
): boolean {
  const isMultiDay = isMultiDayOrOngoing(booking.startsAt, booking.endsAt);

  if (!isMultiDay) {
    // Single-day booking
    const startHour = booking.startsAt.getHours();
    const endHour = booking.endsAt.getHours();
    if (endHour > startHour) {
      return hour >= startHour && hour < endHour;
    } else {
      return hour >= startHour || hour < endHour;
    }
  }

  // Ongoing recurring daily shift
  const startHour = booking.startsAt.getHours();
  const endHour = booking.endsAt.getHours();
  const intervals = getNormalizedIntervals(startHour, endHour);

  return intervals.some((interval) => hour >= interval.s && hour < interval.e);
}

/**
 * Checks if two daily shifts collide in their time-of-day hours.
 */
export function doDailyShiftsOverlap(
  startHour1: number,
  endHour1: number,
  startHour2: number,
  endHour2: number
): boolean {
  const intervals1 = getNormalizedIntervals(startHour1, endHour1);
  const intervals2 = getNormalizedIntervals(startHour2, endHour2);

  for (const i1 of intervals1) {
    for (const i2 of intervals2) {
      if (Math.max(i1.s, i2.s) < Math.min(i1.e, i2.e)) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Generates the local busy interval for a booking on a given target date.
 */
export function getBusyIntervalForDay(
  booking: { startsAt: Date; endsAt: Date },
  dayStart: Date
): { start: Date; end: Date }[] {
  const isMultiDay = isMultiDayOrOngoing(booking.startsAt, booking.endsAt);

  if (!isMultiDay) {
    return [{ start: booking.startsAt, end: booking.endsAt }];
  }

  const startHour = booking.startsAt.getHours();
  const startMin = booking.startsAt.getMinutes();
  const endHour = booking.endsAt.getHours();
  const endMin = booking.endsAt.getMinutes();

  const intervals: { start: Date; end: Date }[] = [];

  if (endHour >= startHour) {
    const s = new Date(dayStart.getFullYear(), dayStart.getMonth(), dayStart.getDate(), startHour, startMin, 0);
    const e = new Date(dayStart.getFullYear(), dayStart.getMonth(), dayStart.getDate(), endHour, endMin, 0);
    intervals.push({ start: s, end: e });
  } else {
    // Crosses midnight
    const s = new Date(dayStart.getFullYear(), dayStart.getMonth(), dayStart.getDate(), startHour, startMin, 0);
    const mid = new Date(dayStart.getFullYear(), dayStart.getMonth(), dayStart.getDate(), 23, 59, 59, 999);
    intervals.push({ start: s, end: mid });

    const morningStart = new Date(dayStart.getFullYear(), dayStart.getMonth(), dayStart.getDate(), 0, 0, 0);
    const morningEnd = new Date(dayStart.getFullYear(), dayStart.getMonth(), dayStart.getDate(), endHour, endMin, 0);
    intervals.push({ start: morningStart, end: morningEnd });
  }

  return intervals;
}
