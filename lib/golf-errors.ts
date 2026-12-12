const MESSAGES: Record<string, string> = {
  GOLF_INVALID_CONTACT:
    "Enter a valid first name, last name, phone number and email address.",

  GOLF_INVALID_PLAYERS:
    "Choose a player count within the bay's capacity (up to four).",

  GOLF_INVALID_HOLES:
    "Choose 9 or 18 holes.",

  GOLF_INVALID_TIME:
    "Choose a valid reservation date and start time.",

  GOLF_OUTSIDE_HOURS:
    "Choose one of the listed start times. Sessions must finish by 10:00 PM.",

  GOLF_TIME_PAST:
    "Choose a start time that has not passed.",

  GOLF_TIME_TAKEN:
    "That time is no longer available. Please choose another.",

  GOLF_RESOURCE_INACTIVE:
    "This simulator bay is unavailable.",

  GOLF_RESOURCE_NOT_FOUND:
    "This simulator bay is unavailable.",

  GOLF_MEMBER_NOT_FOUND:
    "The Golf member could not be found.",

  GOLF_BOOKING_CHANGED:
    "This reservation has changed or is no longer available. Refresh and try again.",

  GOLF_UNAUTHORIZED:
    "You do not have permission to perform this operation.",

  GOLF_INVALID_TRANSITION:
    "This status change is not allowed.",

  GOLF_RATE_LIMIT:
    "This contact has reached the hourly reservation limit. Please try again later.",

  "23P01":
    "That time is no longer available. Please choose another.",

  "23514":
    "Check the details and try again.",

  "23502":
    "Please fill in all required fields.",

  "42501":
    "You do not have permission to perform this operation.",
};

const AVAILABILITY_ERRORS = new Set([
  "GOLF_INVALID_PLAYERS",
  "GOLF_INVALID_TIME",
  "GOLF_OUTSIDE_HOURS",
  "GOLF_TIME_PAST",
  "GOLF_TIME_TAKEN",
  "GOLF_RESOURCE_INACTIVE",
  "GOLF_RESOURCE_NOT_FOUND",
]);

export function golfError(
  error: unknown,
  fallback: string
): string {
  if (typeof error !== "object" || error === null) {
    return fallback;
  }

  if (
    "code" in error &&
    typeof error.code === "string" &&
    Object.hasOwn(MESSAGES, error.code)
  ) {
    return MESSAGES[error.code];
  }

  if (
    "message" in error &&
    typeof error.message === "string" &&
    Object.hasOwn(MESSAGES, error.message)
  ) {
    return MESSAGES[error.message];
  }

  return fallback;
}

export function golfAvailabilityChanged(
  error: unknown
): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }

  return (
    ("code" in error && error.code === "23P01") ||
    (
      "message" in error &&
      typeof error.message === "string" &&
      AVAILABILITY_ERRORS.has(error.message)
    )
  );
}