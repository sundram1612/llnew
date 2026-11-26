import { z } from "zod";

export const createBookingSchema = z.object({
  resourceId: z.string().uuid("Invalid seat selection"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date format (YYYY-MM-DD)"),
  startHour: z.number().min(0).max(23),
  startMinute: z.number().min(0).max(59).default(0),
  durationHours: z.number().min(1).max(12).default(4),
  notes: z.string().max(200).optional(),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;
