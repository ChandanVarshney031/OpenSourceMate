"use client";

import React, { useEffect, useState } from "react";
import { formatTimeAgo, formatFullDate } from "../utils/timeAgo";

export interface TimeAgoProps {
  date: string | Date | number;
  prefix?: string;
  className?: string;
}

/**
 * Shared TimeAgo component.
 *
 * Displays relative time (e.g. "3 weeks ago") with the exact localized date in a tooltip.
 * Uses a semantic <time> element with standard ISO dateTime attribute.
 * Implements hydration-safe mounting to prevent SSR/client time difference mismatches.
 */
export default function TimeAgo({
  date,
  prefix = "",
  className = "",
}: TimeAgoProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const dateObj = new Date(date);
  const isValid = !isNaN(dateObj.getTime());
  const isoString = isValid ? dateObj.toISOString() : "";
  const fullDate = isValid ? formatFullDate(date) : "";

  // Before hydration, render a deterministic ISO date representation or base formatted date
  // so server HTML matches client initial HTML identically, avoiding React hydration mismatch warnings.
  const displayRelative = mounted && isValid ? formatTimeAgo(date) : isValid ? dateObj.toISOString().split("T")[0] : "";

  if (!isValid) {
    return null;
  }

  const textContent = prefix ? `${prefix} ${displayRelative}` : displayRelative;

  return (
    <time
      dateTime={isoString}
      title={fullDate}
      aria-label={fullDate ? `${textContent} (${fullDate})` : textContent}
      className={`cursor-help transition-opacity hover:opacity-100 ${className}`}
    >
      {textContent}
    </time>
  );
}
