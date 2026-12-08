import fs from "fs";
import path from "path";

describe("Print Stylesheet (@media print in globals.css) - Issue #471", () => {
  let cssContent: string;

  beforeAll(() => {
    const cssPath = path.resolve(__dirname, "../app/globals.css");
    cssContent = fs.readFileSync(cssPath, "utf-8");
  });

  it("contains an @media print block", () => {
    expect(cssContent).toContain("@media print");
  });

  it("hides navigation, header, footer, buttons, inputs, and decorative elements", () => {
    const printBlock = cssContent.slice(cssContent.indexOf("@media print"));
    expect(printBlock).toContain("nav");
    expect(printBlock).toContain("header");
    expect(printBlock).toContain("footer");
    expect(printBlock).toContain("button");
    expect(printBlock).toContain(".no-print");
    expect(printBlock).toContain("pointer-events-none");
    expect(printBlock).toMatch(/display:\s*none\s*!important/);
  });

  it("forces pure high-contrast black text on white background", () => {
    const printBlock = cssContent.slice(cssContent.indexOf("@media print"));
    expect(printBlock).toMatch(/background:\s*#ffffff\s*!important/);
    expect(printBlock).toMatch(/color:\s*#000000\s*!important/);
  });

  it("avoids page breaks inside cards, articles, sections, and issue cards", () => {
    const printBlock = cssContent.slice(cssContent.indexOf("@media print"));
    expect(printBlock).toContain("break-inside: avoid");
    expect(printBlock).toContain("page-break-inside: avoid");
    expect(printBlock).toContain("article");
    expect(printBlock).toContain('[data-testid="profile-card"]');
    expect(printBlock).toContain('[data-testid="issue-card"]');
  });

  it("renders external hyperlink URLs after link text", () => {
    const printBlock = cssContent.slice(cssContent.indexOf("@media print"));
    expect(printBlock).toContain('a[href^="http"]:after');
    expect(printBlock).toContain('content: " (" attr(href) ")"');
  });
});
