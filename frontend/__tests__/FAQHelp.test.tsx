import fs from "node:fs";
import path from "node:path";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import FAQ, { FAQ_CATEGORIES } from "../components/FAQ";
import { RateLimitBanner } from "../components/RateLimitBanner";
import ServiceUnavailableBanner from "../components/ServiceUnavailableBanner";
import { resolveFaqLinkForError } from "../utils/faqLinks";

describe("FAQ & Troubleshooting Help System (Issue #531)", () => {
  it("renders grouped FAQ categories and required troubleshooting topics", () => {
    render(<FAQ theme="dark" />);

    expect(screen.getByRole("heading", { name: /Troubleshooting & Common Errors/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Matching & Scoring/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Data, Caching & Privacy/i })).toBeInTheDocument();

    expect(screen.getByText(/User not found/i)).toBeInTheDocument();
    expect(screen.getByText(/private profiles, private repositories, or organization accounts/i)).toBeInTheDocument();
    expect(screen.getByText(/Rate limit reached/i)).toBeInTheDocument();
    expect(screen.getByText(/Why were no matching issues found/i)).toBeInTheDocument();
    expect(screen.getByText(/How does compatibility and skill scoring work/i)).toBeInTheDocument();
    expect(screen.getByText(/How do I report a problem/i)).toBeInTheDocument();
  });

  it("filters questions by search query and allows clearing search", () => {
    render(<FAQ theme="light" />);

    const searchInput = screen.getByRole("searchbox", { name: /Search Help and FAQ/i });
    fireEvent.change(searchInput, { target: { value: "429" } });

    expect(screen.getByText(/Rate limit reached/i)).toBeInTheDocument();
    expect(screen.queryByText(/Is OpenSourceMate free/i)).not.toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: "zzzz-no-match" } });
    expect(screen.getByText(/No FAQ entries matched/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Reset search & filters/i }));
    expect(screen.getByText(/Is OpenSourceMate free/i)).toBeInTheDocument();
  });

  it("filters questions by category pills", () => {
    render(<FAQ theme="dark" />);

    const scoringTab = screen.getByRole("button", { name: /Matching & Scoring/i });
    fireEvent.click(scoringTab);

    expect(screen.getByText(/How does compatibility and skill scoring work/i)).toBeInTheDocument();
    expect(screen.queryByText(/Is OpenSourceMate free/i)).not.toBeInTheDocument();
  });

  it("automatically opens the answer matching initialOpenId", () => {
    render(<FAQ theme="dark" initialOpenId="rate-limit-reached" />);

    const trigger = screen.getByRole("button", { name: /Why did I see "Rate limit reached"/i });
    expect(trigger).toHaveAttribute("aria-expanded", "true");
  });

  it("maps error statuses and messages to the matching FAQ section", () => {
    expect(resolveFaqLinkForError({ status: 404 }).href).toBe("/faq#user-not-found");
    expect(resolveFaqLinkForError({ code: "INVALID_USERNAME" }).href).toBe("/faq#user-not-found");
    expect(resolveFaqLinkForError({ status: 429 }).href).toBe("/faq#rate-limit-reached");
    expect(resolveFaqLinkForError({ status: 422, code: "ORGANIZATION_ACCOUNT" }).href).toBe(
      "/faq#private-profile"
    );
    expect(resolveFaqLinkForError({ message: "No matching open issues found" }).href).toBe(
      "/faq#no-issues-found"
    );
    expect(resolveFaqLinkForError({ status: 503 }).href).toBe("/faq#how-to-report-problem");
  });

  it("links to FAQ answers from RateLimitBanner and ServiceUnavailableBanner", () => {
    render(<RateLimitBanner retryAfterSeconds={60} />);
    expect(screen.getByRole("link", { name: /Why did I hit a rate limit/i })).toHaveAttribute(
      "href",
      "/faq#rate-limit-reached"
    );

    render(<ServiceUnavailableBanner theme="dark" onRetry={jest.fn()} />);
    expect(screen.getByRole("link", { name: /Troubleshooting FAQ/i })).toHaveAttribute(
      "href",
      "/faq#how-to-report-problem"
    );
  });

  it("keeps docs/FAQ.md synchronized with frontend/data/faq.json", () => {
    const docsFaqPath = path.resolve(__dirname, "..", "..", "docs", "FAQ.md");
    const content = fs.readFileSync(docsFaqPath, "utf8");

    for (const category of FAQ_CATEGORIES) {
      expect(content).toContain(category.title);
      for (const item of category.items) {
        expect(content).toContain(item.id);
        expect(content).toContain(item.question);
      }
    }
  });
});
