/**
 * Relative time and exact date formatting utilities.
 */

/**
 * Returns a human-friendly relative time string.
 *
 * Thresholds:
 * - < 45 seconds: "just now"
 * - 45s to < 90s: "1 minute ago"
 * - 90s to < 45m: "X minutes ago"
 * - 45m to < 90m: "1 hour ago"
 * - 90m to < 22h: "X hours ago"
 * - 22h to < 36h: "yesterday"
 * - 36h to < 25d: "X days ago"
 * - 25d to < 45d: "1 month ago"
 * - 45d to < 320d: "X months ago"
 * - 320d to < 540d: "1 year ago"
 * - >= 540d: "X years ago"
 */
export function formatTimeAgo(dateInput: string | Date | number, baseDateInput?: Date | number): string {
  try {
    const target = new Date(dateInput);
    if (isNaN(target.getTime())) return "recently";

    const base = baseDateInput ? new Date(baseDateInput) : new Date();
    const diffMs = base.getTime() - target.getTime();

    // Future dates or negative diff
    if (diffMs < 0) return "just now";

    const seconds = Math.floor(diffMs / 1000);
    if (seconds < 45) return "just now";
    if (seconds < 90) return "1 minute ago";

    const minutes = Math.floor(seconds / 60);
    if (minutes < 45) return `${minutes} minutes ago`;
    if (minutes < 90) return "1 hour ago";

    const hours = Math.floor(minutes / 60);
    if (hours < 22) return `${hours} hours ago`;
    if (hours < 36) return "yesterday";

    const days = Math.floor(hours / 24);
    if (days < 25) return `${days} days ago`;
    if (days < 45) return "1 month ago";

    const months = Math.floor(days / 30);
    if (days < 320) return `${months} months ago`;
    if (days < 540) return "1 year ago";

    const years = Math.max(2, Math.floor(days / 365));
    return `${years} years ago`;
  } catch {
    return "recently";
  }
}

/**
 * Formats a date into a full, localized exact date and time string.
 * e.g. "November 29, 2026 at 9:30 AM" or ISO-safe UTC representation.
 */
export function formatFullDate(dateInput: string | Date | number): string {
  try {
    const date = new Date(dateInput);
    if (isNaN(date.getTime())) return "";

    return date.toLocaleString("en-US", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return "";
  }
}
