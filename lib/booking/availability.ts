import { isHourInBookingShift, isMultiDayOrOngoing } from "./monthly";

export interface TimeInterval {
  start: Date;
  end: Date;
}

export interface HourSlot {
  hour: number; // 0 to 23
  label: string; // "00:00", "01:00", ... "23:00"
  status: "VACANT" | "BOOKED" | "BLOCKED";
  reference?: string;
  isMyBooking?: boolean;
}

export interface ResourceAvailability {
  resourceId: string;
  code: string;
  type: string;
  capacity: number;
  seatNumber: number;
  notes?: string | null;
  zoneId: string;
  zoneName: string;
  isVacantNow: boolean;
  hasBookedShift?: boolean;
  isFullyVacant?: boolean;
  slots: HourSlot[];
  freeIntervals: { start: string; end: string; durationMinutes: number }[];
}

/**
 * Pure function: Subtract busy intervals from a master continuous window.
 * Returns a list of strictly vacant, non-overlapping intervals.
 */
export function subtractIntervals(
  window: TimeInterval,
  busy: TimeInterval[]
): TimeInterval[] {
  const sortedBusy = [...busy]
    .filter((b) => b.end > window.start && b.start < window.end)
    .sort((a, b) => a.start.getTime() - b.start.getTime());

  const free: TimeInterval[] = [];

  if (sortedBusy.length === 0) {
    return [{ start: window.start, end: window.end }];
  }

  let pointer = new Date(window.start);

  for (const b of sortedBusy) {
    const clampedStart = new Date(Math.max(b.start.getTime(), window.start.getTime()));
    const clampedEnd = new Date(Math.min(b.end.getTime(), window.end.getTime()));

    if (clampedStart > pointer) {
      free.push({ start: new Date(pointer), end: clampedStart });
    }

    if (clampedEnd > pointer) {
      pointer = new Date(clampedEnd);
    }
  }

  if (pointer < window.end) {
    free.push({ start: new Date(pointer), end: window.end });
  }

  return free;
}

/**
 * Generates the 24-hour timeline slots (00:00 to 23:59) for a single resource on a given day.
 */
export function generate24HourSlots(
  dayStart: Date,
  bookings: { startsAt: Date; endsAt: Date; reference: string; userId: string; status: string }[],
  blocks: { startsAt: Date; endsAt: Date; reason: string }[],
  currentUserId?: string
): HourSlot[] {
  const slots: HourSlot[] = [];

  for (let hour = 0; hour < 24; hour++) {
    const slotStart = new Date(dayStart.getTime() + hour * 60 * 60 * 1000);
    const slotEnd = new Date(slotStart.getTime() + 60 * 60 * 1000);

    const isBlocked = blocks.some(
      (block) => block.startsAt < slotEnd && block.endsAt > slotStart
    );

    if (isBlocked) {
      slots.push({
        hour,
        label: `${hour.toString().padStart(2, "0")}:00`,
        status: "BLOCKED",
      });
      continue;
    }

    const matchingBooking = bookings.find((b) => {
      if (!["CONFIRMED", "CHECKED_IN"].includes(b.status)) return false;

      // For multi-day / ongoing bookings (endsAt = 2099): only check shift hour match.
      // These bookings occupy the same daily time slot every day indefinitely.
      if (isMultiDayOrOngoing(b.startsAt, b.endsAt)) {
        return isHourInBookingShift(hour, b);
      }

      // For legacy single-day bookings: use exact timestamp overlap.
      return b.startsAt < slotEnd && b.endsAt > slotStart;
    });

    if (matchingBooking) {
      slots.push({
        hour,
        label: `${hour.toString().padStart(2, "0")}:00`,
        status: "BOOKED",
        reference: matchingBooking.reference,
        isMyBooking: currentUserId ? matchingBooking.userId === currentUserId : false,
      });
    } else {
      slots.push({
        hour,
        label: `${hour.toString().padStart(2, "0")}:00`,
        status: "VACANT",
      });
    }
  }

  return slots;
}
