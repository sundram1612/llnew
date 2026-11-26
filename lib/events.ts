export const BOOKING_UPDATED_EVENT = "studyspot:booking-updated";

export function notifyBookingUpdated(bookingDetail?: unknown) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(BOOKING_UPDATED_EVENT, { detail: bookingDetail }));
  }
}
