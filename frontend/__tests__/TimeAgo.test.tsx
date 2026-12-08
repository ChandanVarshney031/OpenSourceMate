import React from "react";
import { render, screen, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import TimeAgo from "../components/TimeAgo";
import { formatTimeAgo, formatFullDate } from "../utils/timeAgo";

describe("formatTimeAgo utility thresholds (Issue #472)", () => {
  const baseTime = new Date("2026-11-29T12:00:00Z").getTime();

  it("handles future dates and < 45 seconds as 'just now'", () => {
    const future = new Date(baseTime + 10000).toISOString();
    expect(formatTimeAgo(future, baseTime)).toBe("just now");

    const thirtySecAgo = new Date(baseTime - 30 * 1000).toISOString();
    expect(formatTimeAgo(thirtySecAgo, baseTime)).toBe("just now");
  });

  it("handles seconds/minutes thresholds (45s to < 90s => 1 minute ago, 90s to < 45m => X minutes ago)", () => {
    const oneMinAgo = new Date(baseTime - 60 * 1000).toISOString();
    expect(formatTimeAgo(oneMinAgo, baseTime)).toBe("1 minute ago");

    const fiveMinsAgo = new Date(baseTime - 5 * 60 * 1000).toISOString();
    expect(formatTimeAgo(fiveMinsAgo, baseTime)).toBe("5 minutes ago");

    const fortyMinsAgo = new Date(baseTime - 40 * 60 * 1000).toISOString();
    expect(formatTimeAgo(fortyMinsAgo, baseTime)).toBe("40 minutes ago");
  });

  it("handles hour thresholds (45m to < 90m => 1 hour ago, 90m to < 22h => X hours ago)", () => {
    const oneHourAgo = new Date(baseTime - 60 * 60 * 1000).toISOString();
    expect(formatTimeAgo(oneHourAgo, baseTime)).toBe("1 hour ago");

    const fiveHoursAgo = new Date(baseTime - 5 * 60 * 60 * 1000).toISOString();
    expect(formatTimeAgo(fiveHoursAgo, baseTime)).toBe("5 hours ago");

    const twentyHoursAgo = new Date(baseTime - 20 * 60 * 60 * 1000).toISOString();
    expect(formatTimeAgo(twentyHoursAgo, baseTime)).toBe("20 hours ago");
  });

  it("handles day thresholds (22h to < 36h => yesterday, 36h to < 25d => X days ago)", () => {
    const yesterday = new Date(baseTime - 26 * 60 * 60 * 1000).toISOString();
    expect(formatTimeAgo(yesterday, baseTime)).toBe("yesterday");

    const threeDaysAgo = new Date(baseTime - 3 * 24 * 60 * 60 * 1000).toISOString();
    expect(formatTimeAgo(threeDaysAgo, baseTime)).toBe("3 days ago");

    const twentyDaysAgo = new Date(baseTime - 20 * 24 * 60 * 60 * 1000).toISOString();
    expect(formatTimeAgo(twentyDaysAgo, baseTime)).toBe("20 days ago");
  });

  it("handles month thresholds (25d to < 45d => 1 month ago, 45d to < 320d => X months ago)", () => {
    const oneMonthAgo = new Date(baseTime - 32 * 24 * 60 * 60 * 1000).toISOString();
    expect(formatTimeAgo(oneMonthAgo, baseTime)).toBe("1 month ago");

    const threeMonthsAgo = new Date(baseTime - 90 * 24 * 60 * 60 * 1000).toISOString();
    expect(formatTimeAgo(threeMonthsAgo, baseTime)).toBe("3 months ago");
  });

  it("handles year thresholds (320d to < 540d => 1 year ago, >= 540d => X years ago)", () => {
    const oneYearAgo = new Date(baseTime - 365 * 24 * 60 * 60 * 1000).toISOString();
    expect(formatTimeAgo(oneYearAgo, baseTime)).toBe("1 year ago");

    const twoYearsAgo = new Date(baseTime - 730 * 24 * 60 * 60 * 1000).toISOString();
    expect(formatTimeAgo(twoYearsAgo, baseTime)).toBe("2 years ago");

    const fiveYearsAgo = new Date(baseTime - 5 * 365 * 24 * 60 * 60 * 1000).toISOString();
    expect(formatTimeAgo(fiveYearsAgo, baseTime)).toBe("5 years ago");
  });

  it("gracefully falls back on invalid dates", () => {
    expect(formatTimeAgo("not-a-valid-date")).toBe("recently");
  });
});

describe("TimeAgo Component (Issue #472)", () => {
  it("renders a semantic <time> element with ISO dateTime, relative text, and tooltip", () => {
    const dateStr = "2026-11-20T10:00:00Z";
    render(<TimeAgo date={dateStr} prefix="opened" />);

    const timeEl = screen.getByRole("time", { hidden: true }) || document.querySelector("time");
    expect(timeEl).toBeInTheDocument();
    expect(timeEl).toHaveAttribute("datetime", new Date(dateStr).toISOString());
    expect(timeEl).toHaveAttribute("title");
    expect(timeEl?.getAttribute("title")).not.toBe("");
  });

  it("renders with custom className and prefix", () => {
    const dateStr = "2026-11-25T14:30:00Z";
    const { container } = render(<TimeAgo date={dateStr} prefix="updated" className="custom-test-class" />);
    const timeEl = container.querySelector("time");
    expect(timeEl).toBeInTheDocument();
    expect(timeEl?.className).toContain("custom-test-class");
    expect(timeEl?.textContent).toContain("updated");
  });

  it("returns null for invalid dates without throwing errors", () => {
    const { container } = render(<TimeAgo date="invalid-date-string" />);
    expect(container.querySelector("time")).toBeNull();
  });
});
