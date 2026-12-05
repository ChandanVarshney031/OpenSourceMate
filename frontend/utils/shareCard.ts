export type ShareCardTheme = "dark" | "light";

export interface ShareCardSkillInput {
  name: string;
  percentage?: number;
  repository_count?: number;
}

export interface ShareCardSkillItem {
  name: string;
  percentage?: number;
  label: string;
}

export interface BuildShareCardInput {
  username: string;
  name?: string | null;
  skills?: ShareCardSkillInput[];
  activeSkillNames?: string[];
  matchCount?: number;
  repositoriesCount?: number;
  theme?: ShareCardTheme;
  maxSkills?: number;
  date?: Date;
}

export interface ShareCardData {
  username: string;
  displayName: string;
  handle: string;
  topSkills: ShareCardSkillItem[];
  matchCount: number;
  matchesLabel: string;
  repositoriesCount?: number;
  theme: ShareCardTheme;
  altText: string;
  filename: string;
  generatedDate: string;
}

export interface ShareCardPalette {
  canvasBg: string;
  cardBg: string;
  cardBorder: string;
  glowPrimary: string;
  glowSecondary: string;
  brandBg: string;
  brandBorder: string;
  brandText: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  statBg: string;
  statBorder: string;
  pillBg: string;
  pillBorder: string;
  pillText: string;
}

export const SHARE_CARD_WIDTH = 960;
export const SHARE_CARD_HEIGHT = 500;
export const DEFAULT_MAX_CARD_SKILLS = 4;

const XML_UNSAFE_CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/**
 * Strips XML-invalid control characters and normalizes line breaks into spaces.
 */
export function normalizeCardText(value: string | number | null | undefined): string {
  if (value === null || value === undefined) {
    return "";
  }
  return String(value)
    .replace(XML_UNSAFE_CONTROL_CHARS, "")
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Escapes all XML/SVG reserved characters so arbitrary user names and skills render safely.
 */
export function escapeXmlText(value: string | number | null | undefined): string {
  const normalized = normalizeCardText(value);
  if (!normalized) {
    return "";
  }
  return normalized
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Truncates plain text cleanly with an ellipsis when exceeding maxLength.
 */
export function truncateCardText(value: string, maxLength: number): string {
  const normalized = normalizeCardText(value);
  if (maxLength <= 1) {
    return normalized.slice(0, Math.max(0, maxLength));
  }
  if (normalized.length <= maxLength) {
    return normalized;
  }
  return `${normalized.slice(0, maxLength - 1).trimEnd()}…`;
}

/**
 * Formats a descriptive, filesystem-safe PNG filename for the downloaded share card.
 */
export function getShareCardFilename(username: string, date: Date = new Date()): string {
  const cleaned = normalizeCardText(username)
    .replace(/^@+/, "")
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "");
  const safeUser = cleaned || "developer";
  const validDate = Number.isNaN(date.getTime()) ? new Date() : date;
  const dateStr = validDate.toISOString().split("T")[0] || "snapshot";
  return `opensourcemate-${safeUser}-card-${dateStr}.png`;
}

/**
 * Builds accessible alt text summarizing the card's username, top skills, and match count.
 */
export function buildShareCardAltText(params: {
  displayName: string;
  handle: string;
  topSkills: ShareCardSkillItem[];
  matchesLabel: string;
}): string {
  const identity =
    params.displayName && params.displayName !== params.handle.replace(/^@/, "")
      ? `${params.displayName} (${params.handle})`
      : params.handle;

  const skillsSummary =
    params.topSkills.length > 0
      ? params.topSkills
          .map((skill) =>
            typeof skill.percentage === "number" && skill.percentage > 0
              ? `${skill.name} (${skill.percentage}%)`
              : skill.name
          )
          .join(", ")
      : "No top skills detected";

  return `OpenSourceMate summary card for ${identity} — Top skills: ${skillsSummary}; ${params.matchesLabel}.`;
}

/**
 * Normalizes profile, skill, and match metrics into a compact ShareCardData model.
 */
export function buildShareCardData(input: BuildShareCardInput): ShareCardData {
  const rawUsername = normalizeCardText(input.username).replace(/^@+/, "");
  const username = rawUsername || "developer";
  const handle = `@${username}`;

  const rawDisplayName = normalizeCardText(input.name);
  const displayName = truncateCardText(rawDisplayName || username, 34);

  const maxSkills =
    typeof input.maxSkills === "number" && Number.isFinite(input.maxSkills) && input.maxSkills > 0
      ? Math.floor(input.maxSkills)
      : DEFAULT_MAX_CARD_SKILLS;

  const skillByLowerName = new Map<string, ShareCardSkillInput>();
  for (const item of input.skills ?? []) {
    const cleanName = normalizeCardText(item?.name);
    if (!cleanName) continue;
    const key = cleanName.toLowerCase();
    if (!skillByLowerName.has(key)) {
      skillByLowerName.set(key, {
        ...item,
        name: cleanName,
      });
    }
  }

  let orderedSkills: ShareCardSkillInput[];
  if (Array.isArray(input.activeSkillNames)) {
    const seen = new Set<string>();
    orderedSkills = [];
    for (const activeName of input.activeSkillNames) {
      const cleanActive = normalizeCardText(activeName);
      if (!cleanActive) continue;
      const key = cleanActive.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const matched = skillByLowerName.get(key);
      orderedSkills.push(matched ?? { name: cleanActive });
    }
  } else {
    orderedSkills = Array.from(skillByLowerName.values());
  }

  const topSkills: ShareCardSkillItem[] = orderedSkills.slice(0, maxSkills).map((skill) => {
    const cleanSkillName = truncateCardText(skill.name, 18);
    const pct =
      typeof skill.percentage === "number" && Number.isFinite(skill.percentage) && skill.percentage > 0
        ? Math.round(skill.percentage)
        : undefined;
    const label = pct !== undefined ? `${cleanSkillName} · ${pct}%` : cleanSkillName;
    return {
      name: cleanSkillName,
      percentage: pct,
      label,
    };
  });

  const safeMatchCount =
    typeof input.matchCount === "number" && Number.isFinite(input.matchCount) && input.matchCount >= 0
      ? Math.floor(input.matchCount)
      : 0;
  const matchesLabel =
    safeMatchCount === 1 ? "1 matched issue" : `${safeMatchCount} matched issues`;

  const repositoriesCount =
    typeof input.repositoriesCount === "number" &&
    Number.isFinite(input.repositoriesCount) &&
    input.repositoriesCount >= 0
      ? Math.floor(input.repositoriesCount)
      : undefined;

  const theme: ShareCardTheme = input.theme === "light" ? "light" : "dark";
  const date = input.date && !Number.isNaN(input.date.getTime()) ? input.date : new Date();
  const generatedDate = date.toISOString().split("T")[0] || "snapshot";
  const filename = getShareCardFilename(username, date);
  const altText = buildShareCardAltText({
    displayName,
    handle,
    topSkills,
    matchesLabel,
  });

  return {
    username,
    displayName,
    handle,
    topSkills,
    matchCount: safeMatchCount,
    matchesLabel,
    repositoriesCount,
    theme,
    altText,
    filename,
    generatedDate,
  };
}

/**
 * Returns theme-aligned colors for the rendered SVG/PNG share card.
 */
export function getShareCardPalette(theme: ShareCardTheme): ShareCardPalette {
  if (theme === "light") {
    return {
      canvasBg: "#f1f5f9",
      cardBg: "#ffffff",
      cardBorder: "#cbd5e1",
      glowPrimary: "#c084fc",
      glowSecondary: "#38bdf8",
      brandBg: "#f3e8ff",
      brandBorder: "#d8b4fe",
      brandText: "#6b21a8",
      textPrimary: "#0f172a",
      textSecondary: "#475569",
      textMuted: "#64748b",
      accent: "#7c3aed",
      statBg: "#f8fafc",
      statBorder: "#e2e8f0",
      pillBg: "#f5f3ff",
      pillBorder: "#ddd6fe",
      pillText: "#5b21b6",
    };
  }

  return {
    canvasBg: "#05070d",
    cardBg: "#0f172a",
    cardBorder: "#334155",
    glowPrimary: "#9333ea",
    glowSecondary: "#0284c7",
    brandBg: "#2e1065",
    brandBorder: "#7e22ce",
    brandText: "#e9d5ff",
    textPrimary: "#f8fafc",
    textSecondary: "#cbd5e1",
    textMuted: "#94a3b8",
    accent: "#c084fc",
    statBg: "#111c33",
    statBorder: "#24324d",
    pillBg: "#231942",
    pillBorder: "#6b21a8",
    pillText: "#f3e8ff",
  };
}

/**
 * Renders a self-contained SVG card with no external assets or network requests.
 * All dynamic text is XML-escaped and system fonts are used exclusively.
 */
export function renderShareCardSvg(data: ShareCardData): string {
  const p = getShareCardPalette(data.theme);
  const safeAlt = escapeXmlText(data.altText);
  const safeDisplayName = escapeXmlText(data.displayName);
  const safeHandle = escapeXmlText(data.handle);
  const safeMatchesLabel = escapeXmlText(data.matchesLabel);
  const safeDate = escapeXmlText(data.generatedDate);

  const fontStack = "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
  const monoStack = "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";

  const cardLeft = 24;
  const cardTop = 24;
  const cardWidth = SHARE_CARD_WIDTH - 48;
  const cardHeight = SHARE_CARD_HEIGHT - 48;
  const contentLeft = 64;
  const contentRight = SHARE_CARD_WIDTH - 64;

  // Compute compact layout for top skill pills (wrapping to second row if needed)
  let chipX = contentLeft;
  let chipY = 342;
  const chipHeight = 36;
  const chipGap = 12;

  const skillChipsSvg =
    data.topSkills.length > 0
      ? data.topSkills
          .map((skill) => {
            const safeLabel = escapeXmlText(skill.label);
            const estimatedWidth = Math.min(260, Math.max(96, skill.label.length * 9.2 + 34));
            if (chipX > contentLeft && chipX + estimatedWidth > contentRight) {
              chipX = contentLeft;
              chipY += chipHeight + 10;
            }
            const x = chipX;
            const y = chipY;
            chipX += estimatedWidth + chipGap;

            return [
              `<g>`,
              `  <rect x="${x}" y="${y}" width="${estimatedWidth}" height="${chipHeight}" rx="18" fill="${p.pillBg}" stroke="${p.pillBorder}" stroke-width="1.2" />`,
              `  <text x="${x + 17}" y="${y + 23}" fill="${p.pillText}" font-family="${fontStack}" font-size="15" font-weight="600">${safeLabel}</text>`,
              `</g>`,
            ].join("\n");
          })
          .join("\n")
      : `<text x="${contentLeft}" y="366" fill="${p.textMuted}" font-family="${fontStack}" font-size="16">No top skills detected yet</text>`;

  const secondaryStatTitle =
    data.repositoriesCount !== undefined ? "REPOSITORIES ANALYZED" : "TOP SKILLS LISTED";
  const secondaryStatValue =
    data.repositoriesCount !== undefined
      ? String(data.repositoriesCount)
      : String(data.topSkills.length);
  const secondaryStatCaption =
    data.repositoriesCount !== undefined
      ? data.repositoriesCount === 1
        ? "public repository scanned"
        : "public repositories scanned"
      : "highlighted technologies";

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${SHARE_CARD_WIDTH}" height="${SHARE_CARD_HEIGHT}" viewBox="0 0 ${SHARE_CARD_WIDTH} ${SHARE_CARD_HEIGHT}" role="img" aria-label="${safeAlt}">`,
    `  <title>${safeAlt}</title>`,
    `  <desc>${escapeXmlText(`Compact developer skills and open-source matches summary card for ${data.handle}`)}</desc>`,
    `  <defs>`,
    `    <radialGradient id="osmGlowTop" cx="85%" cy="15%" r="55%">`,
    `      <stop offset="0%" stop-color="${p.glowPrimary}" stop-opacity="0.22" />`,
    `      <stop offset="100%" stop-color="${p.glowPrimary}" stop-opacity="0" />`,
    `    </radialGradient>`,
    `    <radialGradient id="osmGlowBottom" cx="15%" cy="90%" r="50%">`,
    `      <stop offset="0%" stop-color="${p.glowSecondary}" stop-opacity="0.18" />`,
    `      <stop offset="100%" stop-color="${p.glowSecondary}" stop-opacity="0" />`,
    `    </radialGradient>`,
    `  </defs>`,
    `  <rect width="${SHARE_CARD_WIDTH}" height="${SHARE_CARD_HEIGHT}" fill="${p.canvasBg}" />`,
    `  <rect x="${cardLeft}" y="${cardTop}" width="${cardWidth}" height="${cardHeight}" rx="28" fill="${p.cardBg}" stroke="${p.cardBorder}" stroke-width="1.5" />`,
    `  <rect x="${cardLeft}" y="${cardTop}" width="${cardWidth}" height="${cardHeight}" rx="28" fill="url(#osmGlowTop)" />`,
    `  <rect x="${cardLeft}" y="${cardTop}" width="${cardWidth}" height="${cardHeight}" rx="28" fill="url(#osmGlowBottom)" />`,
    `  <!-- Header Bar -->`,
    `  <rect x="${contentLeft}" y="54" width="184" height="32" rx="16" fill="${p.brandBg}" stroke="${p.brandBorder}" stroke-width="1" />`,
    `  <circle cx="${contentLeft + 18}" cy="70" r="5" fill="${p.accent}" />`,
    `  <text x="${contentLeft + 32}" y="75" fill="${p.brandText}" font-family="${fontStack}" font-size="14" font-weight="700" letter-spacing="0.4">OpenSourceMate</text>`,
    `  <text x="${contentRight}" y="75" text-anchor="end" fill="${p.textMuted}" font-family="${fontStack}" font-size="13" font-weight="600">DEVELOPER SNAPSHOT</text>`,
    `  <!-- Identity -->`,
    `  <text x="${contentLeft}" y="138" fill="${p.textPrimary}" font-family="${fontStack}" font-size="36" font-weight="800">${safeDisplayName}</text>`,
    `  <text x="${contentLeft}" y="170" fill="${p.accent}" font-family="${monoStack}" font-size="19" font-weight="600">${safeHandle}</text>`,
    `  <!-- Summary Metrics -->`,
    `  <rect x="${contentLeft}" y="198" width="404" height="94" rx="18" fill="${p.statBg}" stroke="${p.statBorder}" stroke-width="1.2" />`,
    `  <text x="${contentLeft + 22}" y="224" fill="${p.textMuted}" font-family="${fontStack}" font-size="12" font-weight="700" letter-spacing="0.8">OPEN-SOURCE MATCHES</text>`,
    `  <text x="${contentLeft + 22}" y="264" fill="${p.textPrimary}" font-family="${fontStack}" font-size="32" font-weight="800">${data.matchCount}</text>`,
    `  <text x="${contentLeft + 22}" y="282" fill="${p.textSecondary}" font-family="${fontStack}" font-size="13">${safeMatchesLabel}</text>`,
    `  <rect x="${contentLeft + 428}" y="198" width="404" height="94" rx="18" fill="${p.statBg}" stroke="${p.statBorder}" stroke-width="1.2" />`,
    `  <text x="${contentLeft + 450}" y="224" fill="${p.textMuted}" font-family="${fontStack}" font-size="12" font-weight="700" letter-spacing="0.8">${escapeXmlText(secondaryStatTitle)}</text>`,
    `  <text x="${contentLeft + 450}" y="264" fill="${p.textPrimary}" font-family="${fontStack}" font-size="32" font-weight="800">${escapeXmlText(secondaryStatValue)}</text>`,
    `  <text x="${contentLeft + 450}" y="282" fill="${p.textSecondary}" font-family="${fontStack}" font-size="13">${escapeXmlText(secondaryStatCaption)}</text>`,
    `  <!-- Top Skills -->`,
    `  <text x="${contentLeft}" y="328" fill="${p.textMuted}" font-family="${fontStack}" font-size="12" font-weight="700" letter-spacing="0.8">TOP SKILLS</text>`,
    skillChipsSvg,
    `  <!-- Footer -->`,
    `  <line x1="${contentLeft}" y1="432" x2="${contentRight}" y2="432" stroke="${p.statBorder}" stroke-width="1" />`,
    `  <text x="${contentLeft}" y="456" fill="${p.textMuted}" font-family="${fontStack}" font-size="13">Generated locally with OpenSourceMate</text>`,
    `  <text x="${contentRight}" y="456" text-anchor="end" fill="${p.textMuted}" font-family="${monoStack}" font-size="13">${safeDate}</text>`,
    `</svg>`,
  ].join("\n");
}

function dataUrlToPngBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(",");
  const base64 = parts[1];
  if (!base64 || !parts[0]?.includes("image/png")) {
    throw new Error("Invalid PNG data URL returned by canvas.");
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: "image/png" });
}

/**
 * Renders a ShareCardData object into a PNG Blob in the browser via SVG + HTML5 Canvas.
 * Throws a user-friendly Error if canvas rendering fails.
 */
export async function renderShareCardPngBlob(data: ShareCardData): Promise<Blob> {
  if (typeof document === "undefined" || typeof window === "undefined") {
    throw new Error("Share card PNG rendering is only available in the browser.");
  }

  const ImageCtor = window.Image;
  if (typeof ImageCtor !== "function") {
    throw new Error("Could not initialize image rendering in this browser.");
  }

  const svgMarkup = renderShareCardSvg(data);
  const svgDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;

  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new ImageCtor();
    img.alt = data.altText;
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(new Error("Could not render the share card image. Please try again."));
    img.src = svgDataUrl;
  });

  const canvas = document.createElement("canvas");
  canvas.width = SHARE_CARD_WIDTH;
  canvas.height = SHARE_CARD_HEIGHT;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D rendering is unavailable in this browser.");
  }

  try {
    ctx.clearRect(0, 0, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT);
    ctx.drawImage(image, 0, 0, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT);
  } catch {
    throw new Error("Could not draw the share card onto the canvas. Please try again.");
  }

  if (typeof canvas.toBlob === "function") {
    try {
      const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob((result) => resolve(result), "image/png");
      });
      if (blob) {
        return blob;
      }
    } catch {
      // Fall back to toDataURL if toBlob throws
    }
  }

  if (typeof canvas.toDataURL === "function") {
    try {
      const dataUrl = canvas.toDataURL("image/png");
      return dataUrlToPngBlob(dataUrl);
    } catch {
      throw new Error("Could not export the share card PNG from canvas. Please try again.");
    }
  }

  throw new Error("Could not encode the share card as a PNG image.");
}

/**
 * Triggers a browser download for a rendered Blob using an anchor element and object URL.
 */
export function triggerBlobDownload(blob: Blob, filename: string): void {
  if (
    typeof document === "undefined" ||
    typeof URL === "undefined" ||
    typeof URL.createObjectURL !== "function"
  ) {
    throw new Error("File downloads are not supported in this environment.");
  }

  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  link.style.display = "none";

  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    document.body.removeChild(link);
    if (typeof URL.revokeObjectURL === "function") {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

/**
 * Builds, renders to PNG in-browser, and downloads a developer's share card.
 */
export async function downloadShareCardPng(
  input: BuildShareCardInput
): Promise<{ filename: string; altText: string }> {
  const cardData = buildShareCardData(input);
  const pngBlob = await renderShareCardPngBlob(cardData);
  triggerBlobDownload(pngBlob, cardData.filename);
  return {
    filename: cardData.filename,
    altText: cardData.altText,
  };
}
