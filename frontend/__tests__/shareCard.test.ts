import {
  buildShareCardAltText,
  buildShareCardData,
  downloadShareCardPng,
  escapeXmlText,
  getShareCardFilename,
  getShareCardPalette,
  renderShareCardPngBlob,
  renderShareCardSvg,
  SHARE_CARD_HEIGHT,
  SHARE_CARD_WIDTH,
} from "../utils/shareCard";

describe("shareCard data builder and renderer", () => {
  const fixedDate = new Date("2026-12-05T10:30:00Z");

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("escapeXmlText", () => {
    it("escapes XML reserved characters and strips unsafe control characters", () => {
      const escaped = escapeXmlText("Alice <dev> & \"Bob\" 'Team'\u0000\nNext");
      expect(escaped).toBe("Alice &lt;dev&gt; &amp; &quot;Bob&quot; &#39;Team&#39; Next");
    });

    it("preserves international accented characters and emojis", () => {
      expect(escapeXmlText("José Ramón 🚀")).toBe("José Ramón 🚀");
    });

    it("returns an empty string for null or undefined", () => {
      expect(escapeXmlText(null)).toBe("");
      expect(escapeXmlText(undefined)).toBe("");
    });
  });

  describe("getShareCardFilename", () => {
    it("produces a descriptive sanitized filename with username, date, and .png extension", () => {
      expect(getShareCardFilename("@OctoCat", fixedDate)).toBe(
        "opensourcemate-octocat-card-2026-12-05.png"
      );
      expect(getShareCardFilename("weird/user<name>", fixedDate)).toBe(
        "opensourcemate-weirdusername-card-2026-12-05.png"
      );
      expect(getShareCardFilename("   ", fixedDate)).toBe(
        "opensourcemate-developer-card-2026-12-05.png"
      );
    });
  });

  describe("buildShareCardData", () => {
    it("builds compact card data with username, top skills, match count, alt text, and filename", () => {
      const data = buildShareCardData({
        username: "@octocat",
        name: "The Octocat",
        skills: [
          { name: "TypeScript", percentage: 52.4, repository_count: 6 },
          { name: "Python", percentage: 29.6, repository_count: 4 },
          { name: "Go", percentage: 18, repository_count: 2 },
          { name: "Rust", percentage: 10, repository_count: 1 },
          { name: "Shell", percentage: 5, repository_count: 1 },
        ],
        matchCount: 14,
        repositoriesCount: 8,
        theme: "dark",
        date: fixedDate,
      });

      expect(data.username).toBe("octocat");
      expect(data.handle).toBe("@octocat");
      expect(data.displayName).toBe("The Octocat");
      expect(data.topSkills).toHaveLength(4);
      expect(data.topSkills[0]).toEqual({
        name: "TypeScript",
        percentage: 52,
        label: "TypeScript · 52%",
      });
      expect(data.matchCount).toBe(14);
      expect(data.matchesLabel).toBe("14 matched issues");
      expect(data.repositoriesCount).toBe(8);
      expect(data.theme).toBe("dark");
      expect(data.filename).toBe("opensourcemate-octocat-card-2026-12-05.png");
      expect(data.altText).toContain("The Octocat (@octocat)");
      expect(data.altText).toContain("TypeScript (52%)");
      expect(data.altText).toContain("14 matched issues");
    });

    it("respects activeSkillNames edits and preserves custom added skills", () => {
      const data = buildShareCardData({
        username: "octocat",
        skills: [
          { name: "TypeScript", percentage: 60 },
          { name: "Python", percentage: 40 },
        ],
        activeSkillNames: ["Python", "Rust"],
        matchCount: 1,
        theme: "light",
        date: fixedDate,
      });

      expect(data.topSkills).toEqual([
        { name: "Python", percentage: 40, label: "Python · 40%" },
        { name: "Rust", percentage: undefined, label: "Rust" },
      ]);
      expect(data.matchesLabel).toBe("1 matched issue");
      expect(data.theme).toBe("light");
    });

    it("handles empty skills and invalid match counts safely", () => {
      const data = buildShareCardData({
        username: "newbie",
        name: null,
        skills: [],
        matchCount: -3,
        date: fixedDate,
      });

      expect(data.displayName).toBe("newbie");
      expect(data.topSkills).toEqual([]);
      expect(data.matchCount).toBe(0);
      expect(data.matchesLabel).toBe("0 matched issues");
      expect(data.altText).toContain("No top skills detected");
    });
  });

  describe("buildShareCardAltText", () => {
    it("avoids duplicating identity when displayName equals handle without @", () => {
      const alt = buildShareCardAltText({
        displayName: "octocat",
        handle: "@octocat",
        topSkills: [{ name: "C++", percentage: 75, label: "C++ · 75%" }],
        matchesLabel: "3 matched issues",
      });

      expect(alt).toBe(
        "OpenSourceMate summary card for @octocat — Top skills: C++ (75%); 3 matched issues."
      );
    });
  });

  describe("renderShareCardSvg", () => {
    it("escapes special characters in names and skills and makes no external requests", () => {
      const data = buildShareCardData({
        username: "josé-dev",
        name: "José <O'Connor> & Co.",
        skills: [
          { name: "C++ & Rust", percentage: 60 },
          { name: "C# <NET>", percentage: 40 },
        ],
        matchCount: 7,
        date: fixedDate,
      });

      const svg = renderShareCardSvg(data);

      expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
      expect(svg).toContain(`width="${SHARE_CARD_WIDTH}"`);
      expect(svg).toContain(`height="${SHARE_CARD_HEIGHT}"`);
      expect(svg).toContain("<title>");
      expect(svg).toContain('role="img"');
      expect(svg).toContain("José &lt;O&#39;Connor&gt; &amp; Co.");
      expect(svg).toContain("C++ &amp; Rust · 60%");
      expect(svg).toContain("C# &lt;NET&gt; · 40%");
      expect(svg).toContain("7 matched issues");
      expect(svg).not.toContain("<O'Connor>");
      const urls = svg.match(/https?:\/\/[^\s"'<>]+/gi) ?? [];
      expect(urls).toEqual(["http://www.w3.org/2000/svg"]);
    });

    it("uses theme palettes matching light and dark modes", () => {
      const darkData = buildShareCardData({ username: "alice", theme: "dark", date: fixedDate });
      const lightData = buildShareCardData({ username: "alice", theme: "light", date: fixedDate });

      const darkSvg = renderShareCardSvg(darkData);
      const lightSvg = renderShareCardSvg(lightData);

      expect(darkSvg).toContain(getShareCardPalette("dark").cardBg);
      expect(lightSvg).toContain(getShareCardPalette("light").cardBg);
      expect(darkSvg).not.toEqual(lightSvg);
    });
  });

  describe("PNG rendering and download", () => {
    it("renders PNG blob via SVG image + canvas and triggers download", async () => {
      const fakePngBlob = new Blob(["png-bytes"], { type: "image/png" });
      const drawImageMock = jest.fn();
      const clearRectMock = jest.fn();
      const toBlobMock = jest.fn((cb: (blob: Blob | null) => void) => cb(fakePngBlob));

      const originalImage = window.Image;
      const originalCreateObjectURL = URL.createObjectURL;
      const originalRevokeObjectURL = URL.revokeObjectURL;

      class MockImage {
        alt = "";
        onload: (() => void) | null = null;
        onerror: (() => void) | null = null;
        set src(_value: string) {
          setTimeout(() => this.onload?.(), 0);
        }
      }

      Object.defineProperty(window, "Image", { value: MockImage, writable: true });
      URL.createObjectURL = jest.fn(() => "blob:share-card-test");
      URL.revokeObjectURL = jest.fn();

      const originalCreateElement = document.createElement.bind(document);
      const clickMock = jest.fn();
      let capturedAnchor: HTMLAnchorElement | null = null;

      jest.spyOn(document, "createElement").mockImplementation((tagName: string) => {
        if (tagName.toLowerCase() === "canvas") {
          return {
            width: 0,
            height: 0,
            getContext: () => ({
              clearRect: clearRectMock,
              drawImage: drawImageMock,
            }),
            toBlob: toBlobMock,
          } as unknown as HTMLCanvasElement;
        }
        if (tagName.toLowerCase() === "a") {
          const anchor = originalCreateElement("a");
          anchor.click = clickMock;
          capturedAnchor = anchor;
          return anchor;
        }
        return originalCreateElement(tagName);
      });

      try {
        const result = await downloadShareCardPng({
          username: "octocat",
          name: "The Octocat",
          skills: [{ name: "TypeScript", percentage: 70 }],
          matchCount: 5,
          theme: "light",
          date: fixedDate,
        });

        expect(result.filename).toBe("opensourcemate-octocat-card-2026-12-05.png");
        expect(drawImageMock).toHaveBeenCalledTimes(1);
        expect(toBlobMock).toHaveBeenCalledWith(expect.any(Function), "image/png");
        expect(clickMock).toHaveBeenCalledTimes(1);
        expect(capturedAnchor?.getAttribute("download")).toBe(
          "opensourcemate-octocat-card-2026-12-05.png"
        );
        expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:share-card-test");
      } finally {
        Object.defineProperty(window, "Image", { value: originalImage, writable: true });
        URL.createObjectURL = originalCreateObjectURL;
        URL.revokeObjectURL = originalRevokeObjectURL;
      }
    });

    it("throws a friendly error if canvas 2D context is unavailable", async () => {
      const originalImage = window.Image;
      class MockImage {
        alt = "";
        onload: (() => void) | null = null;
        onerror: (() => void) | null = null;
        set src(_value: string) {
          setTimeout(() => this.onload?.(), 0);
        }
      }
      Object.defineProperty(window, "Image", { value: MockImage, writable: true });

      const originalCreateElement = document.createElement.bind(document);
      jest.spyOn(document, "createElement").mockImplementation((tagName: string) => {
        if (tagName.toLowerCase() === "canvas") {
          return {
            width: 0,
            height: 0,
            getContext: () => null,
          } as unknown as HTMLCanvasElement;
        }
        return originalCreateElement(tagName);
      });

      try {
        const data = buildShareCardData({ username: "octocat", date: fixedDate });
        await expect(renderShareCardPngBlob(data)).rejects.toThrow(
          /Canvas 2D rendering is unavailable/i
        );
      } finally {
        Object.defineProperty(window, "Image", { value: originalImage, writable: true });
      }
    });

    it("throws a friendly error when SVG image loading fails", async () => {
      const originalImage = window.Image;
      class FailingImage {
        alt = "";
        onload: (() => void) | null = null;
        onerror: (() => void) | null = null;
        set src(_value: string) {
          setTimeout(() => this.onerror?.(), 0);
        }
      }
      Object.defineProperty(window, "Image", { value: FailingImage, writable: true });

      try {
        const data = buildShareCardData({ username: "octocat", date: fixedDate });
        await expect(renderShareCardPngBlob(data)).rejects.toThrow(
          /Could not render the share card image/i
        );
      } finally {
        Object.defineProperty(window, "Image", { value: originalImage, writable: true });
      }
    });
  });
});
