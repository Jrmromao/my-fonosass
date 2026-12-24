/** Limits and constants for clinics (docs/specs/clinicas). Safe for client code. */

export const CLINIC_LIMITS = {
  name: 80,
  street: 120,
  number: 10,
  complement: 60,
  neighborhood: 60,
  hours: 120,
  bio: 600,
  rejectionReason: 300,
} as const;

export const INVITE_LIMITS = {
  emailMax: 254,
  /** Days an invitation link stays valid. */
  expiresInDays: 14,
  /** Invitations (new + resent) per clinic per hour. */
  perHour: 20,
} as const;

/** A professional can be on at most this many clinic teams (R4). */
export const MAX_CLINICS_PER_PROFESSIONAL = 5;

/** Access kept after the clinic stops paying (R4c). */
export const GRACE_DAYS = 14;

/** Reminder sent this many days before clinic access ends (R4d). */
export const REMINDER_DAYS_BEFORE = 3;

export const DEFAULT_SEAT_LIMIT = 5;

export const DAY_MS = 86_400_000;
