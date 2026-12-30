"use client";
import Link from "next/link";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import CopyBadgeButton from "../components/CopyBadgeButton";
import ExportMenu from "../components/ExportMenu";
import DownloadShareCardButton from "../components/DownloadShareCardButton";
import PrintReportButton from "../components/PrintReportButton";
import GitHubLink from "../components/GitHubLink";
import UserAuthButton from "../components/UserAuthButton";
import ProfileCard from "../components/ProfileCard";
import ExampleProfilesRow from "../components/ExampleProfilesRow";
import RecentSearches from "../components/RecentSearches";
import RefreshAnalysisButton from "../components/RefreshAnalysisButton";
import ServiceUnavailableBanner from "../components/ServiceUnavailableBanner";
import SkillProficiencyBadge from "../components/SkillProficiencyBadge";

const SkillChart = dynamic(() => import("../components/SkillChart"), {
  ssr: false,
  loading: () => (
    <div
      data-testid="skill-chart-loading-placeholder"
      role="status"
      aria-label="Loading skill distribution chart"
      className="mt-8 h-[340px] w-full animate-pulse rounded-2xl border border-white/10 bg-white/[0.03] p-6"
    />
  ),
});
import SkillEvidenceToggle from "../components/SkillEvidenceToggle";
import SkillsToLearn from "../components/SkillsToLearn";
import TechIcon from "../components/TechIcon";
import SkillsEditor from "../components/SkillsEditor";
import IssueCard from "../components/IssueCard";
import WhyNotRecommendedChecker from "../components/WhyNotRecommendedChecker";
import RecommendedRepositoriesList from "../components/RecommendedRepositoriesList";
import { rankRepositoriesFromIssues } from "../utils/repoRecommendations";
import ExternalContributions, { type ExternalPrHistory } from "../components/ExternalContributions";
import { ThemeSegmentedToggle } from "../components/ThemeToggle";
import { useTheme } from "../hooks/useTheme";
import JobOpportunitiesList from "../components/JobOpportunitiesList";
import ProgramSelector from "../components/ProgramSelector";
import { KeyboardShortcutsDialog } from "../components/KeyboardShortcutsDialog";
import OnboardingTour, { ONBOARDING_TOUR_STORAGE_KEY } from "../components/OnboardingTour";
import { issueMatchesProgram } from "../utils/programs";
import { hiddenIssueId, useHiddenIssues } from "../hooks/useHiddenIssues";
import { useIssueKeyboardNavigation } from "../hooks/useIssueKeyboardNavigation";
import {
  computeIssueFacets,
  extractAvailableCustomLabels,
  extractAvailableLanguages,
} from "../utils/issueFacets";
import { getMockRecommendedIssues } from "../data/mockIssues";
import {
  rankIssuesForLearningMode,
  filterAndRankByLearningGoal,
  COMMON_TARGET_SKILLS,
} from "../utils/learningMode";
import { exportRecommendedIssues, type IssueExportFormat } from "../utils/exportIssues";
import {
  type GitHubUserProfile as Profile,
  type SkillItem as Skill,
  type UserSkillsResponse as SkillsData,
  type IssueRecommendation as Recommendation,
} from "../types/api";
import {
  fetchUserProfile,
  fetchUserSkills,
  fetchExternalPrs,
  fetchMatchedIssues as apiFetchMatchedIssues,
  createSearchSignal,
  cancelPendingSearch,
  isAbortError,
  ApiClientError,
} from "../utils/apiClient";
import {
  isNetworkOrServerError,
  resolveServiceErrorDetails,
  sanitizeErrorMessage,
} from "../utils/errorHandling";
import { exportAnalysisData, type ExportFormat, type ExportPayload } from "../utils/exportAnalysis";
import {
  getRecentSearches,
  saveRecentSearch,
  removeRecentSearch,
  clearRecentSearches,
} from "../utils/recentSearches";
import { validateGitHubUsername, resolveAnalyzerErrorMessage } from "../utils/validation";
import { analyzerReducer, initialAnalyzerState, type AnalyzerData } from "../utils/analyzerState";
import BuildVersionBadge from "../components/BuildVersionBadge";
import ContributorsWall from "../components/ContributorsWall";
import OfflineBanner from "../components/OfflineBanner";
import LanguageSwitcher from "../components/LanguageSwitcher";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import { useI18n } from "../utils/i18n";
import {
  saveLastAnalysisResult,
  getLastAnalysisResult,
  formatFetchedAt,
  formatRelativeTime,
  type CachedAnalysisData,
} from "../utils/offlineStorage";
export default function Home() {
  const { theme, themePreference, setThemePreference, toggleTheme } = useTheme();
  const { t, locale } = useI18n();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Handle keyboard navigation: close mobile menu on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && mobileMenuOpen) {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileMenuOpen]);

  const [activeSection, setActiveSection] = useState<string>("analyzer");
  const usernameInputRef = useRef<HTMLInputElement>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  // IntersectionObserver for active section highlighting in the navbar
  useEffect(() => {
    const sectionIds = ["analyzer", "how-it-works"];
    const elements = sectionIds
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);

    if (elements.length === 0) return;
    if (typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setActiveSection(entry.target.id);
          }
        });
      },
      {
        rootMargin: "-20% 0px -60% 0px",
        threshold: 0,
      }
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const pathname = usePathname();
  const openedFromLink = useRef(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [username, setUsername] = useState("");
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [analyzerState, dispatchAnalyzer] = useReducer(analyzerReducer, initialAnalyzerState);
  const requestIdRef = useRef(0);
  const analysisData = analyzerState.status === "idle" ? undefined : analyzerState.data;
  const profile: Profile | null = analysisData?.profile ?? null;
  const skills: SkillsData | null = analysisData?.skills ?? null;
  const loading = analyzerState.status === "loading";
  const error =
    analyzerState.status === "error" || analyzerState.status === "rate-limited"
      ? analyzerState.message
      : "";
  const serviceError = analyzerState.status === "error" ? analyzerState.serviceError : undefined;
  const lastAnalyzed = analyzerState.status === "idle" ? "" : analyzerState.username;
  const canRetry =
    analyzerState.status === "error" || analyzerState.status === "rate-limited"
      ? analyzerState.canRetry
      : false;
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [loadingMatching, setLoadingMatching] = useState(false);
  const [matchingError, setMatchingError] = useState("");
  const [isDemoData, setIsDemoData] = useState(false);
  const [nextCursor, setNextCursor] = useState<number | null>(null);
  const [totalRecommendations, setTotalRecommendations] = useState<number>(0);
  const [loadingMore, setLoadingMore] = useState(false);

  // Analysis progress step tracking and synchronous submission lock
  const [analysisStep, setAnalysisStep] = useState<AnalysisStep>("idle");
  const isAnalyzingRef = useRef(false);
  const isAnalyzing =
    loading ||
    (loadingMatching && !profile) ||
    analysisStep === "fetching-profile" ||
    analysisStep === "detecting-skills" ||
    analysisStep === "finding-issues";

  // First-visit onboarding tour state (Issue #439)
  const [tourOpen, setTourOpen] = useState(false);
  const [tourStep, setTourStep] = useState(0);

  useEffect(() => {
    try {
      const forceTour =
        typeof window !== "undefined" &&
        new URLSearchParams(window.location.search).get("tour") === "1";
      const done = window.localStorage.getItem(ONBOARDING_TOUR_STORAGE_KEY);
      if (forceTour || !done) {
        setTourOpen(true);
        setTourStep(0);
      }
    } catch {
      // Ignore localStorage errors
    }
  }, []);

  const dismissTour = () => {
    setTourOpen(false);
    try {
      window.localStorage.setItem(ONBOARDING_TOUR_STORAGE_KEY, "true");
    } catch {
      // Ignore localStorage errors
    }
  };

  const startTour = () => {
    setTourStep(0);
    setTourOpen(true);
  };

  // Learning Mode & Learning Goal state (Issue #418)
  const [learningGoal, setLearningGoal] = useState<string>("");
  const [isLearningMode, setIsLearningMode] = useState(false);
  const [targetSkills, setTargetSkills] = useState<string[]>([]);

  // Filters for recommended issues (Issue #47)
  const [languageFilter, setLanguageFilter] = useState("all");
  const [labelFilter, setLabelFilter] = useState("all");
  const [selectedProgram, setSelectedProgram] = useState("");
  const [minScoreFilter, setMinScoreFilter] = useState<number>(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [showHidden, setShowHidden] = useState(false);
  const { hiddenIds, isHidden, hideIssue, restoreIssue, clearAll } = useHiddenIssues();
  const hiddenCount = recommendations.filter((issue) =>
    hiddenIds.includes(hiddenIssueId(issue))
  ).length;

  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [externalPrs, setExternalPrs] = useState<ExternalPrHistory | null>(null);
  const [loadingExternalPrs, setLoadingExternalPrs] = useState<boolean>(false);

  const { isOnline } = useOnlineStatus();
  const [cachedData, setCachedData] = useState<CachedAnalysisData | null>(null);
  const [isViewingCached, setIsViewingCached] = useState(false);
  const [cachedFetchedAt, setCachedFetchedAt] = useState<string | null>(null);

  const loadCachedAnalysis = (data: CachedAnalysisData) => {
    setUsername(data.username);
    dispatchAnalyzer({
      type: "load-cache",
      requestId: ++requestIdRef.current,
      username: data.username,
      data: { profile: data.profile, skills: data.skills },
    });
    setRecommendations(data.recommendations || []);
    setIsViewingCached(true);
    setCachedFetchedAt(data.fetchedAt);
    setAnalysisStep("complete");
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    const lastResult = getLastAnalysisResult();
    if (lastResult) {
      setCachedData(lastResult);
      // Auto-restore last analysis if opening while offline
      if (!isOnline && (!profile || analyzerState.status === "idle")) {
        loadCachedAnalysis(lastResult);
      }
    }
  }, [isOnline]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setRecentSearches(getRecentSearches());
    }, 0);

    return () => clearTimeout(timer);
  }, []);

  const handleSelectRecent = (recentUser: string) => {
    setUsername(recentUser);
    analyzeProfile(recentUser);
  };

  const handleRemoveRecent = (recentUser: string) => {
    const updated = removeRecentSearch(recentUser);
    setRecentSearches(updated);
  };

  const handleClearRecent = () => {
    clearRecentSearches();
    setRecentSearches([]);
  };

  useEffect(() => {
    return () => {
      cancelPendingSearch();
    };
  }, []);

  // Custom skills state
  const [customSkills, setCustomSkills] = useState<string[] | null>(null);

  const detectedSkills = useMemo(() => {
    return skills?.skills?.map((s) => s.name) || [];
  }, [skills]);

  const activeSkills = useMemo(() => {
    return customSkills !== null ? customSkills : detectedSkills;
  }, [customSkills, detectedSkills]);

  const isSkillsEdited = customSkills !== null;

  const handleSkillsChange = (newSkills: string[]) => {
    setCustomSkills(newSkills);
    const target = profile?.username || username;
    if (target) {
      fetchMatchedIssues(target, undefined, newSkills);
    }
  };

  const handleResetSkills = () => {
    setCustomSkills(null);
    const target = profile?.username || username;
    if (target) {
      fetchMatchedIssues(target, undefined, detectedSkills);
    }
  };

  const saveAnalysisToCache = (
    targetUser: string,
    recs: Recommendation[],
    overrideProfile?: Profile,
    overrideSkills?: SkillsData
  ) => {
    const prof = overrideProfile || profile;
    const sk = overrideSkills || skills;
    if (prof && sk) {
      const timestamp = new Date().toISOString();
      const payload: CachedAnalysisData = {
        username: targetUser,
        profile: prof,
        skills: sk,
        recommendations: recs,
        fetchedAt: timestamp,
      };
      saveLastAnalysisResult(payload);
      setCachedData(payload);
      setCachedFetchedAt(timestamp);
      setIsViewingCached(false);
    }
  };

  const fetchMatchedIssues = async (
    targetUsername: string,
    signal?: AbortSignal,
    overrideSkills?: string[],
    overrideProgram?: string,
    freshProfile?: Profile,
    freshSkills?: SkillsData
  ) => {
    setLoadingMatching(true);
    setMatchingError("");
    setIsDemoData(false);

    const skillsToUse =
      overrideSkills !== undefined
        ? overrideSkills
        : customSkills !== null
          ? customSkills
          : skills?.skills.map((s) => s.name);

    const programToUse = overrideProgram !== undefined ? overrideProgram : selectedProgram;

    try {
      const matchData = await apiFetchMatchedIssues(targetUsername, {
        signal,
        skills: skillsToUse,
        program: programToUse || undefined,
        limit: 20,
        cursor: 0,
        learning_goal: learningGoal || undefined,
      });
      if (matchData.recommendations && matchData.recommendations.length > 0) {
        setRecommendations(matchData.recommendations);
        setTotalRecommendations(matchData.total ?? matchData.recommendations.length);
        setNextCursor(matchData.next_cursor ?? null);
        setIsDemoData(false);
        saveAnalysisToCache(targetUsername, matchData.recommendations, freshProfile, freshSkills);
      } else if (skillsToUse && skillsToUse.length === 0) {
        // User explicitly removed all skills
        setRecommendations([]);
        setTotalRecommendations(0);
        setNextCursor(null);
        setIsDemoData(false);
        saveAnalysisToCache(targetUsername, [], freshProfile, freshSkills);
      } else {
        const fallback = getMockRecommendedIssues(skillsToUse, {
          filterBySkills: customSkills !== null || overrideSkills !== undefined,
          program: programToUse || undefined,
        });
        setRecommendations(fallback);
        setTotalRecommendations(fallback.length);
        setNextCursor(null);
        setIsDemoData(true);
        saveAnalysisToCache(targetUsername, fallback, freshProfile, freshSkills);
      }
    } catch (err: unknown) {
      if (isAbortError(err)) return;
      if (skillsToUse && skillsToUse.length === 0) {
        setRecommendations([]);
        setTotalRecommendations(0);
        setNextCursor(null);
        setIsDemoData(false);
        saveAnalysisToCache(targetUsername, [], freshProfile, freshSkills);
      } else {
        const fallback = getMockRecommendedIssues(skillsToUse, {
          filterBySkills: customSkills !== null || overrideSkills !== undefined,
          program: programToUse || undefined,
        });
        setRecommendations(fallback);
        setTotalRecommendations(fallback.length);
        setNextCursor(null);
        setIsDemoData(true);
        saveAnalysisToCache(targetUsername, fallback, freshProfile, freshSkills);
      }
    } finally {
      setLoadingMatching(false);
    }
  };

  const handleLoadMore = async () => {
    if (loadingMore || nextCursor === null) return;
    const targetUsername = profile?.username || username;
    if (!targetUsername) return;

    setLoadingMore(true);
    const skillsToUse = customSkills !== null ? customSkills : skills?.skills.map((s) => s.name);

    try {
      const matchData = await apiFetchMatchedIssues(targetUsername, {
        skills: skillsToUse,
        program: selectedProgram || undefined,
        limit: 20,
        cursor: nextCursor,
      });

      if (matchData.recommendations && matchData.recommendations.length > 0) {
        setRecommendations((prev) => {
          const existingIds = new Set(prev.map((i) => i.id));
          const newItems = matchData.recommendations.filter((i) => !existingIds.has(i.id));
          const combined = [...prev, ...newItems];
          saveAnalysisToCache(targetUsername, combined, profile || undefined, skills || undefined);
          return combined;
        });
        setTotalRecommendations(
          matchData.total ?? recommendations.length + matchData.recommendations.length
        );
        setNextCursor(matchData.next_cursor ?? null);
      } else {
        setNextCursor(null);
      }
    } catch (err: unknown) {
      console.error("Failed to load more recommendations:", err);
    } finally {
      setLoadingMore(false);
    }
  };

  const handleProgramChange = (newProgram: string) => {
    setSelectedProgram(newProgram);
    const target = profile?.username || username;
    if (target) {
      fetchMatchedIssues(target, undefined, undefined, newProgram);
    }
  };

  const handleExport = (format: ExportFormat) => {
    if (!profile) return;

    const payload: ExportPayload = {
      username: profile.username,
      name: profile.name,
      bio: profile.bio,
      profileUrl: profile.profile_url,
      repositoriesCount: profile.public_repositories,
      followers: profile.followers,
      following: profile.following,
      skills: skills?.skills || [],
      recommendedIssues: recommendations.map((rec) => ({
        repository: rec.repository,
        title: rec.title,
        url: rec.url,
        language: rec.language,
        difficulty: rec.difficulty,
        match_score: rec.match_score ?? rec.score,
      })),
      totalRepositoriesAnalyzed: skills?.total_repositories_analyzed || 0,
      exportedAt: new Date().toISOString().split("T")[0],
    };

    exportAnalysisData(payload, format);
  };

  const handleExportIssues = (format: IssueExportFormat) => {
    exportRecommendedIssues(filteredRecommendations, format, {
      username: profile?.username || username,
    });
  };

  // Dynamic language and custom label options extracted from recommendations
  const availableLanguages = useMemo(
    () => extractAvailableLanguages(recommendations),
    [recommendations]
  );

  const availableLabels = useMemo(
    () => extractAvailableCustomLabels(recommendations),
    [recommendations]
  );

  // Dynamic set of selectable target skills for learning mode
  const selectableSkills = useMemo(() => {
    const set = new Set<string>(COMMON_TARGET_SKILLS);
    recommendations.forEach((i) => {
      if (i.language) set.add(i.language);
    });
    return Array.from(set).sort();
  }, [recommendations]);

  // Re-rank recommendations when learning goal or learning mode is active
  const rankedRecommendations = useMemo(() => {
    if (learningGoal && learningGoal.trim()) {
      return filterAndRankByLearningGoal(recommendations, learningGoal);
    }
    return rankIssuesForLearningMode(recommendations, targetSkills, isLearningMode);
  }, [recommendations, targetSkills, isLearningMode, learningGoal]);

  // Client-side filtering logic (Issue #47)
  const filteredRecommendations = useMemo(() => {
    const filtered = rankedRecommendations.filter((rec) => {
      if (!showHidden && hiddenIds.includes(hiddenIssueId(rec))) return false;
      if (
        languageFilter !== "all" &&
        rec.language?.toLowerCase() !== languageFilter.toLowerCase()
      ) {
        return false;
      }

      if (labelFilter === "good-first-issue") {
        const hasGFI = rec.labels?.some(
          (l) =>
            l.toLowerCase().includes("good first") || l.toLowerCase().includes("good-first-issue")
        );
        if (!hasGFI) return false;
      } else if (labelFilter === "help-wanted") {
        const hasHW = rec.labels?.some(
          (l) => l.toLowerCase().includes("help wanted") || l.toLowerCase().includes("help-wanted")
        );
        if (!hasHW) return false;
      } else if (labelFilter !== "all") {
        const hasLabel = rec.labels?.some((l) => l.toLowerCase() === labelFilter.toLowerCase());
        if (!hasLabel) return false;
      }

      if (!matchesStarRange(rec, starRangeFilter)) {
        return false;
      }

      if (!matchesActivity(rec, activityFilter)) {
        return false;
      }

      if (selectedProgram) {
        if (!issueMatchesProgram(rec, selectedProgram)) return false;
      }

      const score = rec.match_score ?? rec.score ?? 0;
      if (score < minScoreFilter) {
        return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesTitle = rec.title?.toLowerCase().includes(q);
        const matchesRepo = rec.repository?.toLowerCase().includes(q);
        if (!matchesTitle && !matchesRepo) return false;
      }

      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === "newest") {
        const dateA = new Date(a.created_at || 0).getTime();
        const dateB = new Date(b.created_at || 0).getTime();
        return dateB - dateA;
      }
      if (sortBy === "recently_updated") {
        const dateA = new Date(a.updated_at || a.created_at || 0).getTime();
        const dateB = new Date(b.updated_at || b.created_at || 0).getTime();
        return dateB - dateA;
      }
      // Default: match_score
      const scoreA = a.match_score ?? a.score ?? 0;
      const scoreB = b.match_score ?? b.score ?? 0;
      return scoreB - scoreA;
    });
  }, [
    rankedRecommendations,
    hiddenIds,
    showHidden,
    languageFilter,
    labelFilter,
    selectedProgram,
    minScoreFilter,
    searchQuery,
  ]);

  // Keyboard navigation for results list (j/k to move, o/Enter to open, ? for help) (Issue #449)
  const {
    focusedIndex: focusedRecommendationIndex,
    isHelpOpen: isShortcutsHelpOpen,
    setIsHelpOpen: setIsShortcutsHelpOpen,
  } = useIssueKeyboardNavigation({
    issues: filteredRecommendations,
    enabled: filteredRecommendations.length > 0,
  });

  // Client-side faceted counts for language and label filters (Issue #521)
  const recommendationFacets = useMemo(
    () =>
      computeIssueFacets(
        rankedRecommendations,
        {
          languageFilter,
          labelFilter,
          programFilter: selectedProgram,
          minScoreFilter,
          searchQuery,
          showHidden,
          hiddenIds,
          getIssueId: hiddenIssueId,
        },
        {
          languages: availableLanguages,
          customLabels: availableLabels,
        }
      ),
    [
      rankedRecommendations,
      languageFilter,
      labelFilter,
      selectedProgram,
      minScoreFilter,
      searchQuery,
      showHidden,
      hiddenIds,
      availableLanguages,
      availableLabels,
    ]
  );

  // Focus input with "/" shortcut
  useEffect(() => {
    const handleFocusInputShortcut = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const activeEl = document.activeElement;
      const isEditing =
        activeEl instanceof HTMLInputElement ||
        activeEl instanceof HTMLTextAreaElement ||
        activeEl instanceof HTMLSelectElement ||
        (activeEl as HTMLElement)?.isContentEditable;
      if (isEditing) return;

      if (e.key === "/") {
        e.preventDefault();
        usernameInputRef.current?.focus();
        usernameInputRef.current?.select();
      } else if (e.key === "?" && filteredRecommendations.length === 0) {
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
      }
    };

    window.addEventListener("keydown", handleFocusInputShortcut);
    return () => window.removeEventListener("keydown", handleFocusInputShortcut);
  }, [filteredRecommendations.length]);

  const hasActiveFilters =
    languageFilter !== "all" ||
    labelFilter !== "all" ||
    selectedProgram !== "" ||
    minScoreFilter > 0 ||
    searchQuery.trim().length > 0;

  const resetFilters = () => {
    setLanguageFilter("all");
    setLabelFilter("all");
    setStarRangeFilter("all");
    setActivityFilter("all");
    setSortBy("match_score");
    setMinScoreFilter(0);
    setSearchQuery("");
    handleProgramChange("");
  };

  const analyzeProfile = async (override?: string) => {
    // Prevent duplicate concurrent requests (e.g. double click)
    if (isAnalyzingRef.current || loading || loadingMatching) return;

    const raw = override ?? username;
    const validation = validateGitHubUsername(raw);

    if (!validation.isValid) {
      dispatchAnalyzer({
        type: "validation-error",
        message: validation.error || "Please enter a valid GitHub username.",
      });
      setAnalysisStep("idle");
      return;
    }

    const cleanUsername = validation.cleanUsername;

    // Handle offline state: restore cached result if matches, or inform user
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      const saved = getLastAnalysisResult();
      if (saved && saved.username.toLowerCase() === cleanUsername.toLowerCase()) {
        loadCachedAnalysis(saved);
        setAnalysisStep("complete");
        return;
      }
      setUsername(cleanUsername);
      const requestId = ++requestIdRef.current;
      dispatchAnalyzer({
        type: "error",
        requestId,
        message: `You are currently offline. Cannot analyze @${cleanUsername} without an internet connection.`,
        canRetry: true,
      });
      setAnalysisStep("error");
      return;
    }

    isAnalyzingRef.current = true;
    setAnalysisStep("fetching-profile");
    setUsername(cleanUsername);
    const requestId = ++requestIdRef.current;
    const previousData =
      profile?.username.toLowerCase() === cleanUsername.toLowerCase() && skills
        ? ({ profile, skills } satisfies AnalyzerData)
        : undefined;
    dispatchAnalyzer({
      type: "submit",
      requestId,
      username: cleanUsername,
      data: previousData,
    });

    // Only clear previous analysis if analyzing a different username
    if (!previousData) {
      setRecommendations([]);
      setCustomSkills(null);
      setExternalPrs(null);
    } else {
      setCustomSkills(null);
    }

    const searchSignal = createSearchSignal();

    try {
      setLoadingExternalPrs(true);
      // Fetch external contributions concurrently with profile
      fetchExternalPrs(cleanUsername, { signal: searchSignal })
        .then((data) => setExternalPrs(data))
        .catch(() => setExternalPrs(null))
        .finally(() => setLoadingExternalPrs(false));

      const profileData = await fetchUserProfile(cleanUsername, { signal: searchSignal });
      setAnalysisStep("detecting-skills");
      const skillsData = await fetchUserSkills(cleanUsername, { signal: searchSignal });

      dispatchAnalyzer({
        type: "success",
        requestId,
        data: { profile: profileData, skills: skillsData },
      });

      // Save to recent searches on successful analysis
      const updatedSearches = saveRecentSearch(cleanUsername);
      setRecentSearches(updatedSearches);

      setIsViewingCached(false);
      setCachedFetchedAt(null);

      setAnalysisStep("finding-issues");
      await fetchMatchedIssues(
        cleanUsername,
        searchSignal,
        undefined,
        undefined,
        profileData,
        skillsData
      );
      setAnalysisStep("complete");
    } catch (err: unknown) {
      if (isAbortError(err)) {
        return; // Prior in-flight search was aborted by a new search
      }
      setAnalysisStep("error");
      // Detect network failure or 5xx server-side response (Issue #128)
      if (isNetworkOrServerError(err)) {
        const details = resolveServiceErrorDetails(err, {
          username: cleanUsername,
          endpoint: `/api/github/users/${cleanUsername}`,
        });
        dispatchAnalyzer({
          type: "error",
          requestId,
          message: details.message,
          canRetry: true,
          serviceError: details,
        });
        return;
      }

      if (err instanceof ApiClientError) {
        if (err.status === 404) {
          dispatchAnalyzer({
            type: "error",
            requestId,
            message: resolveAnalyzerErrorMessage(404, { username: cleanUsername }),
            canRetry: true,
          });
          return;
        }
        if (err.status === 429 || err.code === "RATE_LIMIT_EXCEEDED") {
          dispatchAnalyzer({
            type: "rate-limited",
            requestId,
            message: resolveAnalyzerErrorMessage(429, { resetAt: err.resetAt }),
            resetAt: err.resetAt,
            canRetry: true,
          });
          return;
        }
      }
      dispatchAnalyzer({
        type: "error",
        requestId,
        message: sanitizeErrorMessage(resolveAnalyzerErrorMessage(err)),
        canRetry: true,
      });
    } finally {
      isAnalyzingRef.current = false;
    }
  };

  // Shared result pages: /u/<username> runs the analysis straight away.
  useEffect(() => {
    if (openedFromLink.current) return;
    const match = pathname?.match(/^\/u\/([^/]+)\/?$/);
    if (!match) return;
    openedFromLink.current = true;
    const shared = decodeURIComponent(match[1]);
    setUsername(shared);
    analyzeProfile(shared);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  const copyShareLink = async () => {
    if (!profile?.username) return;
    const url = `${window.location.origin}/u/${encodeURIComponent(profile.username)}`;
    try {
      await navigator.clipboard.writeText(url);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      window.prompt("Copy this link", url);
    }
  };

  const handleRefresh = async () => {
    if (!profile?.username || loading || isRefreshing) return;
    setIsRefreshing(true);
    const searchSignal = createSearchSignal();
    try {
      const [profileData, skillsData] = await Promise.all([
        fetchUserProfile(profile.username, { signal: searchSignal, refresh: true }),
        fetchUserSkills(profile.username, { signal: searchSignal, refresh: true }),
      ]);
      if (analyzerState.status !== "idle") {
        dispatchAnalyzer({
          type: "success",
          requestId: analyzerState.requestId,
          data: { profile: profileData, skills: skillsData },
        });
      }
      setIsViewingCached(false);
      setCachedFetchedAt(null);
      fetchMatchedIssues(
        profile.username,
        searchSignal,
        undefined,
        undefined,
        profileData,
        skillsData
      );
    } catch (err: unknown) {
      if (isAbortError(err)) return;
      if (err instanceof ApiClientError && err.status === 429) {
        if (analyzerState.status !== "idle") {
          dispatchAnalyzer({
            type: "rate-limited",
            requestId: analyzerState.requestId,
            message: resolveAnalyzerErrorMessage(429, { resetAt: err.resetAt }),
            resetAt: err.resetAt,
            canRetry: true,
          });
        }
      }
    } finally {
      setIsRefreshing(false);
    }
  };

  return (
    <>
      {/* Skip to Main Content Link for Keyboard Accessibility (WCAG 2.1 AA) */}
      <a href="#main-content" className="skip-link">
        {t("nav.skipLink", "Skip to main content")}
      </a>

      <div
        className={`min-h-screen transition-colors duration-300 ${
          theme === "dark" ? "bg-[#05070d] text-white" : "bg-gray-50 text-gray-900"
        }`}
      >
        {/* Background decorative gradient */}
        <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
          <div className="absolute left-1/2 top-[-250px] h-[500px] w-[700px] -translate-x-1/2 rounded-full bg-purple-500/10 blur-[120px]" />
          <div className="absolute right-[-200px] top-[400px] h-[400px] w-[400px] rounded-full bg-blue-500/5 blur-[100px]" />
        </div>

        {/* Offline Banner (PWA Offline Support) */}
        <OfflineBanner
          isOnline={isOnline}
          isViewingCached={isViewingCached}
          cachedUsername={cachedData?.username || profile?.username}
          cachedFetchedAt={cachedFetchedAt || undefined}
          onRefresh={handleRefresh}
          onRetryConnection={() => {
            if (typeof navigator !== "undefined" && navigator.onLine) {
              if (profile?.username) {
                handleRefresh();
              }
            }
          }}
        />

        {/* Header and Navigation */}
        <header
          role="banner"
          className={`sticky top-0 z-40 border-b backdrop-blur-xl transition-colors duration-300 ${
            theme === "dark" ? "border-white/5 bg-[#05070d]/80" : "border-gray-200 bg-white/90"
          }`}
        >
          <nav
            aria-label="Main Navigation"
            className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 sm:py-5"
          >
            <div className="flex items-center gap-3">
              <div
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-lg"
                aria-hidden="true"
              >
                ✦
              </div>

              <span className="text-lg font-semibold tracking-tight">OpenSourceMate</span>
            </div>

            {/* Desktop Navigation */}
            <div
              className={`hidden items-center gap-6 text-sm md:flex lg:gap-8 ${
                theme === "dark" ? "text-gray-300" : "text-gray-700"
              }`}
            >
              <Link
                href="/how-it-works"
                className="rounded-lg px-2 py-1 transition hover:text-purple-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
              >
                {t("nav.howItWorks", "How it works")}
              </Link>

              <a
                href="#analyzer"
                aria-current={activeSection === "analyzer" ? "location" : undefined}
                className={`rounded-lg px-2 py-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 ${
                  activeSection === "analyzer"
                    ? "font-semibold text-purple-400 underline decoration-purple-400 decoration-2 underline-offset-8"
                    : "hover:text-purple-400"
                }`}
              >
                {t("nav.analyzer", "Analyzer")}
              </a>

              <Link
                href="/how-it-works#faq"
                className="rounded-lg px-2 py-1 transition hover:text-purple-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
              >
                FAQ
              </Link>

              <Link
                href="/compare"
                className="rounded-lg px-2 py-1 transition hover:text-purple-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
              >
                {t("nav.compare", "Compare")}
              </Link>

              <Link
                href="/team"
                className="rounded-lg px-2 py-1 transition hover:text-purple-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
              >
                Team
              </Link>

              <GitHubLink className="rounded-lg px-2 py-1 transition hover:text-purple-400" />

              <LanguageSwitcher theme={theme} />

              <UserAuthButton theme={theme} />

              <ThemeSegmentedToggle
                preference={themePreference}
                resolvedTheme={theme}
                onChangePreference={setThemePreference}
              />
            </div>

            {/* Mobile Hamburger Button */}
            <div className="flex items-center gap-2 md:hidden">
              <LanguageSwitcher theme={theme} />

              <UserAuthButton theme={theme} />

              <ThemeSegmentedToggle
                preference={themePreference}
                resolvedTheme={theme}
                onChangePreference={setThemePreference}
              />

              <button
                type="button"
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                aria-label={
                  mobileMenuOpen
                    ? t("nav.menuClose", "Close navigation menu")
                    : t("nav.menuOpen", "Open navigation menu")
                }
                aria-expanded={mobileMenuOpen}
                aria-controls="mobile-navigation"
                className="inline-flex items-center justify-center rounded-xl border border-white/10 bg-white/5 p-2 text-gray-400 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
              >
                {mobileMenuOpen ? (
                  <svg
                    className="h-6 w-6"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth="2"
                    stroke="currentColor"
                    aria-hidden="true"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                ) : (
                  <svg
                    className="h-6 w-6"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth="2"
                    stroke="currentColor"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M4 6h16M4 12h16M4 18h16"
                    />
                  </svg>
                )}
              </button>
            </div>
          </nav>

          {/* Mobile dropdown menu */}
          {mobileMenuOpen && (
            <div
              id="mobile-navigation"
              role="region"
              aria-label="Mobile Navigation Menu"
              className={`border-t px-6 py-4 shadow-2xl backdrop-blur-2xl md:hidden ${
                theme === "dark"
                  ? "border-white/5 bg-[#05070d]/95 text-gray-200"
                  : "border-gray-200 bg-white/95 text-gray-800"
              }`}
            >
              <div className="flex flex-col gap-3 text-sm">
                <Link
                  href="/how-it-works"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-xl px-3 py-2 transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
                >
                  {t("nav.howItWorks", "How it works")}
                </Link>

                <a
                  href="#analyzer"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-current={activeSection === "analyzer" ? "location" : undefined}
                  className={`rounded-xl px-3 py-2 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 ${
                    activeSection === "analyzer"
                      ? "bg-purple-500/10 font-semibold text-purple-400"
                      : "hover:bg-white/10"
                  }`}
                >
                  {t("nav.analyzer", "Analyzer")}
                </a>

                <Link
                  href="/how-it-works#faq"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-xl px-3 py-2 transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
                >
                  FAQ
                </Link>

                <Link
                  href="/compare"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-xl px-3 py-2 transition hover:bg-white/10"
                >
                  {t("nav.compare", "Compare")}
                </Link>

                <div
                  className="rounded-xl px-3 py-2 transition hover:bg-white/10"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <GitHubLink className="transition hover:text-purple-400" />
                </div>

                <div className="pt-2 border-t border-white/5">
                  <LanguageSwitcher theme={theme} className="w-full justify-start py-1" />
                </div>
              </div>
            </div>
          )}
        </header>

        {/* Main Content Landmark */}
        <main id="main-content" tabIndex={-1} className="outline-none">
          {/* Hero Section */}
          <section
            aria-labelledby="hero-heading"
            className="px-4 pb-12 pt-16 sm:px-6 sm:pb-16 sm:pt-24 lg:pt-28"
          >
            <div className="mx-auto max-w-5xl text-center">
              <div
                className={`mb-6 inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs sm:text-sm font-medium break-words ${
                  theme === "dark"
                    ? "border-white/10 bg-white/[0.04] text-gray-200"
                    : "border-gray-300 bg-white text-gray-800 shadow-sm"
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full bg-emerald-400 flex-shrink-0"
                  aria-hidden="true"
                />
                {t("hero.badge", "Open-source contribution discovery")}
              </div>

              <h1
                id="hero-heading"
                className="mx-auto max-w-4xl text-3xl font-extrabold tracking-tight sm:text-5xl md:text-6xl lg:text-7xl break-words"
              >
                {t("hero.titlePrefix", "Find the open-source issues")}{" "}
                <span
                  className={`block bg-clip-text text-transparent ${
                    theme === "dark"
                      ? "bg-gradient-to-r from-white via-gray-200 to-gray-400"
                      : "bg-gradient-to-r from-purple-700 via-indigo-800 to-blue-700"
                  }`}
                >
                  {t("hero.titleHighlight", "that fit your skills.")}
                </span>
              </h1>

              <p
                className={`mx-auto mt-6 max-w-2xl text-sm leading-6 sm:text-base sm:leading-7 md:text-lg break-words ${
                  theme === "dark" ? "text-gray-300" : "text-gray-700"
                }`}
              >
                {t(
                  "hero.subtitle",
                  "OpenSourceMate analyzes your GitHub profile and technical experience to help you discover meaningful open-source contribution opportunities."
                )}
              </p>
            </div>
          </section>

          {/* Analyzer Section */}
          <section
            id="analyzer"
            aria-labelledby="analyzer-heading"
            className="px-4 pb-16 sm:px-6 sm:pb-20"
          >
            <div className="mx-auto max-w-3xl">
              <h2 id="analyzer-heading" className="sr-only">
                {t("analyzer.title", "GitHub Profile Analyzer")}
              </h2>

              <div
                className={`rounded-3xl border p-3 shadow-2xl backdrop-blur-xl sm:p-4 ${
                  theme === "dark"
                    ? "border-white/10 bg-white/[0.035] shadow-black/30"
                    : "border-gray-200 bg-white shadow-gray-300/40"
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row">
                  <div
                    className={`flex flex-1 items-center rounded-2xl border px-3 sm:px-5 ${
                      theme === "dark"
                        ? "border-white/10 bg-black/30 focus-within:border-purple-400/50"
                        : "border-gray-300 bg-white focus-within:border-purple-500"
                    }`}
                  >
                    <span className="mr-2 text-gray-500 sm:mr-3" aria-hidden="true">
                      @
                    </span>

                    <label htmlFor="github-username-input" className="sr-only">
                      {t("analyzer.inputAriaLabel", "GitHub username")}
                    </label>

                    <input
                      ref={usernameInputRef}
                      id="github-username-input"
                      type="text"
                      placeholder={t("analyzer.inputPlaceholder", "Enter your GitHub username")}
                      value={username}
                      onChange={(e) => {
                        setUsername(e.target.value);
                        if (
                          analyzerState.status === "error" ||
                          analyzerState.status === "rate-limited"
                        ) {
                          dispatchAnalyzer({ type: "clear-error" });
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !isAnalyzing) {
                          analyzeProfile();
                        }
                      }}
                      aria-label={t("analyzer.inputAriaLabel", "GitHub username")}
                      aria-required="true"
                      aria-invalid={Boolean(error)}
                      aria-describedby={error ? "analyzer-error" : "username-hint"}
                      autoComplete="username"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      className={`w-full bg-transparent py-3.5 text-sm outline-none sm:py-4 sm:text-base ${
                        theme === "dark"
                          ? "text-white placeholder:text-gray-500"
                          : "text-gray-900 placeholder:text-gray-500"
                      }`}
                    />

                    <kbd
                      className="hidden items-center rounded border border-white/20 bg-white/5 px-2 py-0.5 font-mono text-xs text-gray-400 sm:inline-flex"
                      title="Press / to focus search"
                      aria-label="Keyboard shortcut: press / to focus search"
                    >
                      /
                    </kbd>
                  </div>

                  <button
                    type="button"
                    onClick={() => analyzeProfile()}
                    disabled={isAnalyzing}
                    aria-busy={isAnalyzing}
                    data-testid="analyze-button"
                    className="rounded-2xl bg-white px-6 py-3.5 text-sm font-semibold text-black transition hover:bg-gray-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 sm:px-7 sm:py-4 sm:text-base flex-shrink-0"
                  >
                    {isAnalyzing
                      ? t("analyzer.analyzing", "Analyzing...")
                      : t("analyzer.analyzeButton", "Analyze Profile")}
                  </button>
                </div>

                <ExampleProfilesRow
                  disabled={isAnalyzing}
                  activeUsername={profile?.username}
                  theme={theme}
                  onSelect={(exampleUsername) => {
                    setUsername(exampleUsername);
                    analyzeProfile(exampleUsername);
                  }}
                />

                {/* "I want to learn" Selector on Analyzer (Issue #418) */}
                <div
                  data-testid="analyzer-learning-goal-container"
                  className={`mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3 text-xs ${
                    learningGoal
                      ? theme === "dark"
                        ? "border-amber-500/30 bg-amber-500/5 text-amber-200"
                        : "border-amber-200 bg-amber-50/70 text-amber-900"
                      : theme === "dark"
                        ? "border-white/5 bg-white/[0.02] text-gray-300"
                        : "border-gray-200 bg-gray-50/50 text-gray-700"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-amber-400">🌱 I want to learn:</span>
                    <span className="text-[11px] text-gray-400">
                      (Optional language or framework entry point)
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <label htmlFor="analyzer-learning-goal-select" className="sr-only">
                      I want to learn (language or framework)
                    </label>
                    <select
                      id="analyzer-learning-goal-select"
                      data-testid="analyzer-learning-goal-selector"
                      value={learningGoal}
                      onChange={(e) => setLearningGoal(e.target.value)}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-medium outline-none transition ${
                        theme === "dark"
                          ? "border-white/10 bg-[#0c101d] text-white focus:border-amber-400"
                          : "border-gray-300 bg-white text-gray-900 focus:border-amber-500"
                      }`}
                    >
                      <option value="">None (Skill matching only)</option>
                      {COMMON_TARGET_SKILLS.map((tech) => (
                        <option key={tech} value={tech}>
                          {tech}
                        </option>
                      ))}
                    </select>

                    {learningGoal && (
                      <button
                        type="button"
                        data-testid="analyzer-clear-learning-goal"
                        onClick={() => setLearningGoal("")}
                        className="text-xs text-gray-400 hover:text-white underline"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                <RecentSearches
                  searches={recentSearches}
                  onSelect={handleSelectRecent}
                  onRemove={handleRemoveRecent}
                  onClear={handleClearRecent}
                  theme={theme}
                />

                {cachedData && (!profile || !isViewingCached) && (
                  <div className="mt-3 flex items-center justify-center border-t border-white/5 pt-3">
                    <button
                      type="button"
                      onClick={() => loadCachedAnalysis(cachedData)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-purple-500/30 bg-purple-500/10 px-3.5 py-1 text-xs font-semibold text-purple-600 dark:text-purple-300 transition hover:bg-purple-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
                    >
                      <svg
                        className="h-3.5 w-3.5"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                        />
                      </svg>
                      <span>
                        {t(
                          "common.offline.openLastCached",
                          { username: cachedData.username },
                          `Open last cached result (@${cachedData.username})`
                        )}
                      </span>
                    </button>
                  </div>
                )}

                <span id="username-hint" className="sr-only">
                  Provide a public GitHub username to analyze technical skills, language
                  proficiencies, and repository breakdowns.
                </span>
              </div>

              {/* Service Unavailable Banner (Issue #128) */}
              {serviceError && (
                <div className="mt-5">
                  <ServiceUnavailableBanner
                    title={serviceError.title}
                    message={serviceError.message}
                    statusCode={serviceError.statusCode}
                    onRetry={() => analyzeProfile(lastAnalyzed || username)}
                    onDismiss={() => dispatchAnalyzer({ type: "clear-service-error" })}
                    reportUrl={serviceError.reportUrl}
                    theme={theme}
                    isRetrying={isAnalyzing}
                  />
                </div>
              )}

              {/* Accessible Error Alert (WCAG 2.1 AA: Assertive live region for validation/404/429) */}
              {error && !serviceError && (
                <div
                  id="analyzer-error"
                  role="alert"
                  aria-live="assertive"
                  aria-atomic="true"
                  className="mt-4 flex flex-col items-center justify-center gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-center text-sm font-medium text-red-300 sm:flex-row"
                >
                  <span>{error}</span>
                  {canRetry && lastAnalyzed && !isAnalyzing && (
                    <button
                      type="button"
                      disabled={isAnalyzing}
                      onClick={() => analyzeProfile(lastAnalyzed)}
                      className="rounded-lg border border-red-400/40 bg-red-500/10 px-3 py-1 text-xs font-semibold text-red-200 transition hover:bg-red-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400 disabled:opacity-50"
                    >
                      {t("analyzer.retry", "Retry")}
                    </button>
                  )}
                  {cachedData && !isOnline && (
                    <button
                      type="button"
                      onClick={() => loadCachedAnalysis(cachedData)}
                      className="rounded-lg border border-red-400/40 bg-red-500/10 px-3 py-1 text-xs font-semibold text-red-200 transition hover:bg-red-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
                    >
                      {t("common.offline.viewCachedUser", { username: cachedData.username })}
                    </button>
                  )}
                </div>
              )}

              <p
                className={`mt-4 text-center text-xs ${
                  theme === "dark" ? "text-gray-400" : "text-gray-600"
                }`}
              >
                {t("hero.noLoginRequired", "No GitHub login required • Public profile data only")}
              </p>
            </div>
          </section>

          {/* Loading Skeletons and Step Progress */}
          {isAnalyzing && !profile && (
            <section
              data-testid="analysis-loading-section"
              className="px-4 pb-24 sm:px-6"
              aria-busy="true"
              aria-label="Analyzing profile in progress"
            >
              <div className="mx-auto max-w-5xl">
                <AnalysisProgressSteps currentStep={analysisStep} theme={theme} t={t} />
                <ProfileSkeleton theme={theme} />
                <SkillsSkeleton theme={theme} />
                <IssuesSkeleton theme={theme} />
              </div>
            </section>
          )}

          {/* Analysis Results (WCAG 2.1 AA: Polite live region) */}
          {(profile || skills) && (
            <section
              id="analysis-results"
              aria-live="polite"
              aria-atomic="false"
              className="px-4 pb-24 sm:px-6"
            >
              <div className="mx-auto max-w-5xl">
                {/* Section heading */}
                <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                  <div>
                    <p className="text-xs font-semibold tracking-wider text-purple-400 uppercase sm:text-sm">
                      {t("profile.heading", "PROFILE ANALYSIS")}
                    </p>

                    <h2 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
                      {t("profile.title", "Your developer profile")}
                    </h2>

                    <p
                      className={`mt-2 text-sm ${
                        theme === "dark" ? "text-gray-300" : "text-gray-600"
                      }`}
                    >
                      {t(
                        "profile.subtitle",
                        "Here's what OpenSourceMate discovered from your GitHub activity."
                      )}
                    </p>

                    {isViewingCached && cachedFetchedAt && (
                      <div
                        data-testid="cached-result-badge"
                        className="mt-3 inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3.5 py-1 text-xs font-medium text-amber-700 dark:text-amber-300"
                      >
                        <svg
                          className="h-3.5 w-3.5 flex-shrink-0"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                          aria-hidden="true"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                          />
                        </svg>
                        <span>
                          {t("common.offline.cachedResult", "Cached Result")} • Fetched{" "}
                          {formatFetchedAt(cachedFetchedAt)} ({formatRelativeTime(cachedFetchedAt)})
                        </span>
                      </div>
                    )}
                  </div>

                  {profile && (
                    <div className="flex flex-wrap items-center gap-2">
                      <RefreshAnalysisButton
                        analyzedAt={skills?.analyzed_at || profile?.fetched_at}
                        onRefresh={handleRefresh}
                        isLoading={isRefreshing}
                        theme={theme}
                      />
                      <button
                        type="button"
                        onClick={copyShareLink}
                        className="rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
                      >
                        {linkCopied
                          ? t("profile.linkCopied", "Link copied")
                          : t("profile.copyLink", "Copy link")}
                      </button>
                      <DownloadShareCardButton
                        username={profile.username}
                        name={profile.name}
                        skills={skills?.skills}
                        activeSkillNames={activeSkills}
                        matchCount={
                          isViewingCached
                            ? recommendations.length
                            : totalRecommendations || recommendations.length
                        }
                        repositoriesCount={
                          skills?.total_repositories_analyzed ?? profile.public_repositories
                        }
                        theme={theme}
                      />
                      <button
                        type="button"
                        onClick={() => handleExport("markdown")}
                        data-testid="export-markdown-button"
                        className={`rounded-xl border px-3 py-2 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 ${
                          theme === "dark"
                            ? "border-white/15 bg-white/5 text-gray-200 hover:bg-white/10"
                            : "border-gray-300 bg-white text-gray-800 hover:bg-gray-100"
                        }`}
                      >
                        Export as Markdown
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExport("csv")}
                        data-testid="export-csv-button"
                        className={`rounded-xl border px-3 py-2 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 ${
                          theme === "dark"
                            ? "border-white/15 bg-white/5 text-gray-200 hover:bg-white/10"
                            : "border-gray-300 bg-white text-gray-800 hover:bg-gray-100"
                        }`}
                      >
                        Export as CSV
                      </button>
                      <CopyBadgeButton username={profile.username} />
                      <ExportMenu onExport={handleExport} />
                      <PrintReportButton
                        theme={theme}
                        reportTitle={`OpenSourceMate Analysis - @${profile?.username || username}`}
                      />
                    </div>
                  )}
                </div>

                {/* Profile card */}
                {profile && (
                  <ProfileCard
                    profile={profile}
                    onExport={(format) => handleExport(format)}
                    className="mb-6"
                  />
                )}

                {/* Open-Source Contribution Summary (Issue #436) */}
                {(externalPrs || loadingExternalPrs) && (
                  <ExternalContributions
                    data={externalPrs}
                    loading={loadingExternalPrs}
                    theme={theme}
                    className="mb-8"
                  />
                )}

                {/* Skills Section */}
                {skills && (
                  <div
                    className={`mt-6 rounded-3xl border p-5 sm:p-8 ${
                      theme === "dark"
                        ? "border-white/10 bg-white/[0.035]"
                        : "border-gray-200 bg-white shadow-sm"
                    }`}
                  >
                    <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
                      <div>
                        <p className="text-xs font-semibold tracking-wider text-purple-400 uppercase sm:text-sm">
                          {t("profile.technicalProfile", "TECHNICAL PROFILE")}
                        </p>

                        <h3 className="mt-2 text-2xl font-bold">
                          {t("profile.technicalSkills", "Your technical skills")}
                        </h3>

                        <p
                          className={`mt-2 text-sm ${
                            theme === "dark" ? "text-gray-300" : "text-gray-600"
                          }`}
                        >
                          {t(
                            "profile.detectedSkillsDesc",
                            "Detected from your public GitHub repositories."
                          )}
                        </p>
                      </div>

                      <div
                        className={`text-xs sm:text-sm ${
                          theme === "dark" ? "text-gray-400" : "text-gray-600"
                        }`}
                      >
                        {skills.total_repositories_analyzed} repositories analyzed
                      </div>
                    </div>

                    {/* Custom Skills Manager with Removable Chips, Add Skill, and Reset */}
                    <SkillsEditor
                      initialSkills={detectedSkills}
                      currentSkills={activeSkills}
                      onSkillsChange={handleSkillsChange}
                      onReset={handleResetSkills}
                      isEdited={isSkillsEdited}
                      theme={theme}
                      className="mt-6"
                    />

                    {activeSkills.length === 0 ? (
                      <div className="space-y-6 mt-6">
                        <div
                          data-testid="no-skills-empty-state"
                          className={`rounded-2xl border border-dashed p-8 text-center ${
                            theme === "dark" ? "border-white/10" : "border-gray-300"
                          }`}
                        >
                          <p className={theme === "dark" ? "text-gray-300" : "text-gray-600"}>
                            All skills have been removed. Add skills above to see matching issues.
                          </p>
                        </div>
                        <SkillsToLearn skills={[]} theme={theme} />
                      </div>
                    ) : (
                      <>
                        <SkillChart
                          skills={skills.skills.filter((s) =>
                            activeSkills.some((as) => as.toLowerCase() === s.name.toLowerCase())
                          )}
                          totalRepositories={skills.total_repositories_analyzed}
                          theme={theme}
                          className="mt-8"
                        />

                        <div
                          data-testid="skill-badge-list"
                          className="mt-8 grid gap-4 sm:grid-cols-2 sm:gap-5"
                        >
                          {activeSkills.map((skillName) => {
                            const detectedSkill = skills.skills.find(
                              (s) => s.name.toLowerCase() === skillName.toLowerCase()
                            );
                            const cardSkill: Skill = detectedSkill || {
                              name: skillName,
                              repository_count: 1,
                              percentage: 100,
                            };
                            return <SkillCard key={skillName} skill={cardSkill} theme={theme} />;
                          })}
                        </div>

                        <SkillsToLearn
                          skills={activeSkills}
                          theme={theme}
                          className="mt-8"
                          issuesPool={recommendations}
                        />
                      </>
                    )}
                  </div>
                )}

                {/* Recommended Repositories Section (Issue #399) */}
                {recommendations.length > 0 && activeSkills.length > 0 && (
                  <RecommendedRepositoriesList
                    repositories={rankRepositoriesFromIssues(recommendations, activeSkills)}
                    theme={theme}
                    onSelectRepository={(repo) => {
                      setSearchQuery(repo);
                      document
                        .getElementById("recommendations")
                        ?.scrollIntoView({ behavior: "smooth" });
                    }}
                  />
                )}

                {/* Recommended Issues Section */}
                <div
                  id="recommendations"
                  className={`mt-6 rounded-3xl border p-5 sm:p-8 ${
                    theme === "dark"
                      ? "border-purple-500/20 bg-white/[0.035]"
                      : "border-purple-200 bg-white shadow-sm"
                  }`}
                >
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
                    <div>
                      <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-purple-400/20 bg-purple-400/10 px-3 py-1 text-xs font-medium text-purple-300">
                        <span aria-hidden="true">🎯</span>{" "}
                        {t("recommendations.badge", "MATCHED ISSUES")}
                      </div>

                      <h3 className="text-2xl font-bold tracking-tight">
                        {t("recommendations.title", "Recommended contribution opportunities")}
                      </h3>

                      <p
                        className={`mt-2 text-sm ${
                          theme === "dark" ? "text-gray-300" : "text-gray-600"
                        }`}
                      >
                        {t(
                          "recommendations.subtitle",
                          "Opportunities matching your skills and experience, ranked by compatibility score."
                        )}
                      </p>

                      {isViewingCached && cachedFetchedAt && (
                        <div
                          data-testid="recommendations-cached-badge"
                          className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300"
                        >
                          <svg
                            className="h-3 w-3 flex-shrink-0"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                            aria-hidden="true"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                            />
                          </svg>
                          <span>
                            {t(
                              "common.offline.cachedRecommendations",
                              { time: formatFetchedAt(cachedFetchedAt) },
                              `Cached recommendations from ${formatFetchedAt(cachedFetchedAt)}`
                            )}
                          </span>
                        </div>
                      )}
                    </div>

                    {recommendations.length > 0 && (
                      <div className="flex flex-col items-end gap-2">
                        <span
                          data-testid="result-count"
                          className={`text-xs sm:text-sm ${
                            theme === "dark" ? "text-gray-400" : "text-gray-600"
                          }`}
                        >
                          {t(
                            "recommendations.showingCount",
                            {
                              filtered: filteredRecommendations.length,
                              total: recommendations.length,
                            },
                            `Showing ${filteredRecommendations.length} of ${recommendations.length} issues`
                          )}
                        </span>
                        {hiddenCount > 0 && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setShowHidden((value) => !value)}
                              aria-expanded={showHidden}
                              className="rounded text-xs font-medium text-purple-400 underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
                            >
                              {showHidden
                                ? t("recommendations.hideHidden", "Hide hidden")
                                : t(
                                    "recommendations.showHidden",
                                    { count: hiddenCount },
                                    `Show hidden (${hiddenCount})`
                                  )}
                            </button>
                            <span className="text-gray-500">•</span>
                            <button
                              type="button"
                              onClick={clearAll}
                              className="rounded text-xs font-medium text-gray-400 hover:text-red-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
                            >
                              Clear all
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Subtle Demo data indicator banner */}
                  {isDemoData && (
                    <div
                      role="note"
                      className={`mt-4 flex items-start gap-3 rounded-2xl border p-4 text-xs ${
                        theme === "dark"
                          ? "border-cyan-500/20 bg-cyan-500/5 text-cyan-200"
                          : "border-cyan-200 bg-cyan-50 text-cyan-900"
                      }`}
                    >
                      <span className="text-base leading-none" aria-hidden="true">
                        ℹ️
                      </span>
                      <div>
                        <p className="font-semibold">
                          Live matching service is currently in preview
                        </p>
                        <p className="mt-0.5 text-[11px] opacity-85">
                          Displaying realistic open-source issues matched to your technical profile.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* "I want to learn" Selector on Results View */}
                  {recommendations.length > 0 && (
                    <div
                      data-testid="page-learning-goal-container"
                      className={`mt-4 rounded-2xl border p-4 transition-all duration-200 ${
                        learningGoal
                          ? theme === "dark"
                            ? "border-amber-500/30 bg-amber-500/5 shadow-sm"
                            : "border-amber-200 bg-amber-50/70 shadow-sm"
                          : theme === "dark"
                            ? "border-white/5 bg-white/[0.02]"
                            : "border-gray-200 bg-gray-50/50"
                      }`}
                    >
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                              🌱 I want to learn
                            </span>
                            {learningGoal && (
                              <span
                                data-testid="page-learning-goal-active-badge"
                                className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-300"
                              >
                                Stretch: {learningGoal}
                              </span>
                            )}
                          </div>
                          <p className={`text-xs ${theme === "dark" ? "text-gray-300" : "text-gray-600"}`}>
                            Return beginner issues in a new language or framework, ranked by approachability.
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <label htmlFor="page-learning-goal-select" className="sr-only">
                            I want to learn (language or framework)
                          </label>
                          <select
                            id="page-learning-goal-select"
                            data-testid="page-learning-goal-selector"
                            value={learningGoal}
                            onChange={(e) => setLearningGoal(e.target.value)}
                            className={`rounded-xl border px-3 py-1.5 text-xs font-medium outline-none transition ${
                              theme === "dark"
                                ? "border-white/10 bg-[#0c101d] text-white focus:border-amber-400"
                                : "border-gray-300 bg-white text-gray-900 focus:border-amber-500"
                            }`}
                          >
                            <option value="">None (Skill matching only)</option>
                            {selectableSkills.map((tech) => (
                              <option key={tech} value={tech}>
                                {tech}
                              </option>
                            ))}
                          </select>

                          {learningGoal && (
                            <button
                              type="button"
                              data-testid="page-clear-learning-goal-button"
                              onClick={() => setLearningGoal("")}
                              className="text-xs text-gray-400 hover:text-white underline"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Learning Mode Toggle & Target Skills Picker */}
                  {recommendations.length > 0 && (
                    <div
                      data-testid="learning-mode-container"
                      className={`mt-4 rounded-2xl border p-4 transition-all duration-200 ${
                        isLearningMode
                          ? theme === "dark"
                            ? "border-emerald-500/30 bg-emerald-500/5 shadow-sm"
                            : "border-emerald-200 bg-emerald-50/70 shadow-sm"
                          : theme === "dark"
                            ? "border-white/5 bg-white/[0.02]"
                            : "border-gray-200 bg-gray-50/50"
                      }`}
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-center gap-3">
                          <label
                            htmlFor="home-learning-mode-toggle"
                            className="relative inline-flex cursor-pointer items-center"
                          >
                            <input
                              id="home-learning-mode-toggle"
                              type="checkbox"
                              data-testid="learning-mode-toggle"
                              checked={isLearningMode}
                              onChange={(e) => setIsLearningMode(e.target.checked)}
                              className="peer sr-only"
                              aria-label="Toggle learning mode"
                            />
                            <div className="peer h-6 w-11 rounded-full bg-gray-700 peer-checked:bg-emerald-500 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-emerald-400 after:absolute after:left-[2px] after:top-[2px] after:h-5 after:w-5 after:rounded-full after:border after:border-gray-300 after:bg-white after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:border-white"></div>
                          </label>

                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                                🌱 {t("recommendations.learningMode", "Learning Mode")}
                              </span>
                              {isLearningMode && (
                                <span
                                  data-testid="learning-mode-active-indicator"
                                  className="rounded-full bg-emerald-500/20 px-2 py-0.2 text-[10px] font-semibold text-emerald-300"
                                >
                                  Active
                                </span>
                              )}
                            </div>
                            <p
                              className={`text-xs ${theme === "dark" ? "text-gray-300" : "text-gray-600"}`}
                            >
                              Prioritize beginner-friendly issues in target skills you want to
                              learn.
                            </p>
                          </div>
                        </div>

                        {isLearningMode && targetSkills.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setTargetSkills([])}
                            className="self-start text-xs text-gray-400 hover:text-white underline sm:self-auto"
                          >
                            Clear target skills
                          </button>
                        )}
                      </div>

                      {/* Target Skills Picker */}
                      {isLearningMode && (
                        <div
                          data-testid="target-skills-picker"
                          className="mt-3.5 border-t border-white/5 pt-3"
                        >
                          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                            <span className="text-xs font-semibold text-gray-300">
                              Select target technologies to learn:
                            </span>
                            {targetSkills.length > 0 && (
                              <span className="text-xs font-medium text-emerald-400">
                                {targetSkills.length} selected: {targetSkills.join(", ")}
                              </span>
                            )}
                          </div>

                          <div
                            className="mt-2.5 flex flex-wrap gap-1.5"
                            role="group"
                            aria-label="Target skills picker"
                          >
                            {selectableSkills.map((skill) => {
                              const isSelected = targetSkills.includes(skill);
                              return (
                                <button
                                  key={skill}
                                  type="button"
                                  data-testid={`target-skill-chip-${skill}`}
                                  aria-pressed={isSelected}
                                  onClick={() => {
                                    setTargetSkills((prev) =>
                                      isSelected
                                        ? prev.filter((s) => s !== skill)
                                        : [...prev, skill]
                                    );
                                  }}
                                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                                    isSelected
                                      ? "border border-emerald-400 bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/50"
                                      : theme === "dark"
                                        ? "border border-white/10 bg-white/5 text-gray-300 hover:bg-white/10 hover:text-white"
                                        : "border border-gray-300 bg-white text-gray-700 hover:bg-gray-100"
                                  }`}
                                >
                                  {isSelected ? "✓ " : "+ "}
                                  {skill}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Why Isn't This Recommended? Checker (Issue #518) */}
                  {profile && (
                    <WhyNotRecommendedChecker
                      username={profile.username}
                      skills={activeSkills}
                      languageFilter={languageFilter}
                      labelFilter={labelFilter}
                      selectedProgram={selectedProgram}
                      minScore={minScoreFilter}
                      theme={theme}
                    />
                  )}

                  {/* Filter Toolbar (Issue #47) */}
                  {recommendations.length > 0 && (
                    <div
                      className={`mt-6 rounded-2xl border p-4 ${
                        theme === "dark"
                          ? "border-white/5 bg-black/20"
                          : "border-gray-200 bg-gray-50/50"
                      }`}
                    >
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                        {/* Search input filter */}
                        <div>
                          <label
                            htmlFor="issue-search-filter"
                            className="block text-xs font-semibold text-gray-400"
                          >
                            Search issues
                          </label>
                          <input
                            id="issue-search-filter"
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder={t(
                              "recommendations.searchPlaceholder",
                              "Search issues by title or repository..."
                            )}
                            className={`mt-1.5 w-full rounded-xl border px-3 py-2 text-xs outline-none transition ${
                              theme === "dark"
                                ? "border-white/10 bg-white/5 text-white placeholder:text-gray-500 focus:border-purple-400"
                                : "border-gray-300 bg-white text-gray-900 placeholder:text-gray-400 focus:border-purple-600"
                            }`}
                          />
                        </div>

                        {/* Language filter dropdown */}
                        <div>
                          <label
                            htmlFor="issue-lang-filter"
                            className="block text-xs font-semibold text-gray-400"
                          >
                            {t("recommendations.filterLanguage", "Language")}
                          </label>
                          <select
                            id="issue-lang-filter"
                            value={languageFilter}
                            onChange={(e) => setLanguageFilter(e.target.value)}
                            aria-label="Filter issues by programming language"
                            className={`mt-1.5 w-full rounded-xl border px-3 py-2 text-xs outline-none transition ${
                              theme === "dark"
                                ? "border-white/10 bg-[#0c101d] text-white focus:border-purple-400"
                                : "border-gray-300 bg-white text-gray-900 focus:border-purple-600"
                            }`}
                          >
                            <option value="all">
                              {t("recommendations.allLanguages", "All Languages")} (
                              {recommendationFacets.languageAllCount})
                            </option>
                            {recommendationFacets.languageOptions.map((opt) => (
                              <option key={opt.value} value={opt.value} disabled={opt.disabled}>
                                {opt.label} ({opt.count})
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Contributor Program selector */}
                        <ProgramSelector
                          value={selectedProgram}
                          onChange={handleProgramChange}
                          theme={theme}
                          showBadge={false}
                        />

                        {/* Label type filter dropdown */}
                        <div>
                          <label
                            htmlFor="issue-label-filter"
                            className="block text-xs font-semibold text-gray-400"
                          >
                            {t("recommendations.filterLabel", "Label")}
                          </label>
                          <select
                            id="issue-label-filter"
                            value={labelFilter}
                            onChange={(e) => setLabelFilter(e.target.value)}
                            aria-label="Filter issues by label type"
                            className={`mt-1.5 w-full rounded-xl border px-3 py-2 text-xs outline-none transition ${
                              theme === "dark"
                                ? "border-white/10 bg-[#0c101d] text-white focus:border-purple-400"
                                : "border-gray-300 bg-white text-gray-900 focus:border-purple-600"
                            }`}
                          >
                            <option value="all">
                              {t("recommendations.allLabels", "All Labels")} (
                              {recommendationFacets.labelAllCount})
                            </option>
                            {recommendationFacets.labelOptions.map((opt) => {
                              const labelText =
                                opt.value === "good-first-issue"
                                  ? t("recommendations.goodFirstIssue", "Good First Issue")
                                  : opt.value === "help-wanted"
                                    ? t("recommendations.helpWanted", "Help Wanted")
                                    : opt.label;
                              return (
                                <option key={opt.value} value={opt.value} disabled={opt.disabled}>
                                  {labelText} ({opt.count})
                                </option>
                              );
                            })}
                          </select>
                        </div>

                        {/* Stars filter dropdown */}
                        <div>
                          <label
                            htmlFor="issue-stars-filter"
                            className="block text-xs font-semibold text-gray-400"
                          >
                            Stars
                          </label>
                          <select
                            id="issue-stars-filter"
                            value={starRangeFilter}
                            onChange={(e) => setStarRangeFilter(e.target.value)}
                            aria-label="Filter issues by repository star range"
                            className={`mt-1.5 w-full rounded-xl border px-3 py-2 text-xs outline-none transition ${
                              theme === "dark"
                                ? "border-white/10 bg-[#0c101d] text-white focus:border-purple-400"
                                : "border-gray-300 bg-white text-gray-900 focus:border-purple-600"
                            }`}
                          >
                            <option value="all">All Star Counts</option>
                            <option value="under-1k">&lt; 1,000 stars</option>
                            <option value="1k-10k">1,000 - 10,000 stars</option>
                            <option value="10k-50k">10,000 - 50,000 stars</option>
                            <option value="50k-plus">50,000+ stars</option>
                          </select>
                        </div>

                        {/* Last activity filter dropdown */}
                        <div>
                          <label
                            htmlFor="issue-activity-filter"
                            className="block text-xs font-semibold text-gray-400"
                          >
                            Last Activity
                          </label>
                          <select
                            id="issue-activity-filter"
                            value={activityFilter}
                            onChange={(e) => setActivityFilter(e.target.value)}
                            aria-label="Filter issues by last activity"
                            className={`mt-1.5 w-full rounded-xl border px-3 py-2 text-xs outline-none transition ${
                              theme === "dark"
                                ? "border-white/10 bg-[#0c101d] text-white focus:border-purple-400"
                                : "border-gray-300 bg-white text-gray-900 focus:border-purple-600"
                            }`}
                          >
                            <option value="all">Any time</option>
                            <option value="7d">Past 7 days</option>
                            <option value="30d">Past 30 days</option>
                            <option value="90d">Past 90 days</option>
                          </select>
                        </div>

                        {/* Sort by dropdown */}
                        <div>
                          <label
                            htmlFor="issue-sort-by"
                            className="block text-xs font-semibold text-gray-400"
                          >
                            Sort By
                          </label>
                          <select
                            id="issue-sort-by"
                            value={sortBy}
                            onChange={(e) =>
                              setSortBy(
                                e.target.value as "match_score" | "newest" | "recently_updated"
                              )
                            }
                            aria-label="Sort recommendations"
                            className={`mt-1.5 w-full rounded-xl border px-3 py-2 text-xs outline-none transition ${
                              theme === "dark"
                                ? "border-white/10 bg-[#0c101d] text-white focus:border-purple-400"
                                : "border-gray-300 bg-white text-gray-900 focus:border-purple-600"
                            }`}
                          >
                            <option value="match_score">Match Score (Highest)</option>
                            <option value="newest">Newest</option>
                            <option value="recently_updated">Recently Updated</option>
                          </select>
                        </div>

                        {/* Minimum match score selector */}
                        <div>
                          <label
                            htmlFor="issue-score-filter"
                            className="block text-xs font-semibold text-gray-400"
                          >
                            Min Match: {minScoreFilter}%
                          </label>
                          <input
                            id="issue-score-filter"
                            type="range"
                            min="0"
                            max="90"
                            step="10"
                            value={minScoreFilter}
                            onChange={(e) => setMinScoreFilter(Number(e.target.value))}
                            className="mt-2.5 w-full accent-purple-500 cursor-pointer"
                          />
                        </div>
                      </div>

                      <p
                        role="status"
                        aria-live="polite"
                        aria-atomic="true"
                        data-testid="filter-facet-announcement"
                        className="sr-only"
                      >
                        {recommendationFacets.announcement}
                      </p>

                      {hasActiveFilters && (
                        <div className="mt-3 flex items-center justify-between border-t border-white/5 pt-3 text-xs">
                          <span className="text-gray-400">Active filters applied</span>
                          <button
                            type="button"
                            onClick={resetFilters}
                            className="text-purple-400 hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-purple-400 rounded"
                          >
                            {t("recommendations.clearFilters", "Clear filters")}
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Loading State */}
                  {loadingMatching && (
                    <div data-testid="matching-issues-skeleton" className="mt-6 space-y-4">
                      {[0, 1, 2].map((i) => (
                        <div
                          key={i}
                          className={`rounded-2xl border p-5 ${
                            theme === "dark"
                              ? "border-white/5 bg-black/20"
                              : "border-gray-100 bg-gray-50"
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <Bar theme={theme} className="h-4 w-44" />
                            <Bar theme={theme} className="h-6 w-16 rounded-full" />
                          </div>
                          <Bar theme={theme} className="mt-3 h-5 w-4/5" />
                          <Bar theme={theme} className="mt-2 h-4 w-2/3" />
                          <div className="mt-4 flex gap-2">
                            <Bar theme={theme} className="h-6 w-20 rounded-md" />
                            <Bar theme={theme} className="h-6 w-24 rounded-md" />
                            <Bar theme={theme} className="h-6 w-16 rounded-md" />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Filter Empty State (Issue #47) */}
                  {!loadingMatching &&
                    recommendations.length > 0 &&
                    filteredRecommendations.length === 0 && (
                      <div
                        data-testid="filter-empty-state"
                        className={`mt-8 rounded-2xl border border-dashed p-8 text-center ${
                          theme === "dark" ? "border-white/10" : "border-gray-300"
                        }`}
                      >
                        <p
                          className={`text-sm font-medium ${
                            theme === "dark" ? "text-gray-300" : "text-gray-700"
                          }`}
                        >
                          {t(
                            "recommendations.noIssuesMatch",
                            "No issues match the selected filter criteria."
                          )}
                        </p>
                        <p
                          className={`mt-1 text-xs ${
                            theme === "dark" ? "text-gray-500" : "text-gray-400"
                          }`}
                        >
                          {t(
                            "recommendations.resetFiltersPrompt",
                            "Try resetting filters to view all recommended contribution opportunities."
                          )}
                        </p>
                        <button
                          type="button"
                          data-testid="clear-filters-button"
                          onClick={resetFilters}
                          className="mt-4 inline-flex items-center rounded-xl bg-purple-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-purple-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
                        >
                          {t("recommendations.clearFilters", "Clear filters")}
                        </button>
                      </div>
                    )}

                  {/* Error State */}
                  {!loadingMatching && matchingError && (
                    <div
                      role="alert"
                      className="mt-6 rounded-2xl border border-red-500/30 bg-red-500/10 p-5 text-center text-sm font-medium text-red-300"
                    >
                      {matchingError}
                    </div>
                  )}

                  {/* Empty State */}
                  {!loadingMatching && !matchingError && recommendations.length === 0 && (
                    <div
                      className={`mt-8 rounded-2xl border border-dashed p-10 text-center ${
                        theme === "dark" ? "border-white/10" : "border-gray-300"
                      }`}
                    >
                      <p className={theme === "dark" ? "text-gray-300" : "text-gray-600"}>
                        No matching open issues found for the detected skills at this time.
                      </p>
                    </div>
                  )}

                  {/* Issue list */}
                  {!loadingMatching && filteredRecommendations.length > 0 && (
                    <div className="mt-6 space-y-4">
                      {filteredRecommendations.map((issue, idx) => (
                        <IssueCard
                          key={issue.id}
                          issue={issue}
                          theme={theme}
                          isMock={isDemoData}
                          username={profile?.username || username}
                          isHidden={isHidden(issue)}
                          isSelected={idx === focusedRecommendationIndex}
                          onHide={() => hideIssue(issue)}
                          onRestore={() => restoreIssue(issue)}
                          isFocused={focusedRecommendationIndex === idx}
                          issueIndex={idx}
                        />
                      ))}

                      {/* Load More Button (Issue #481) */}
                      {nextCursor !== null && (
                        <div className="mt-8 flex flex-col items-center justify-center gap-2 pt-4">
                          <button
                            type="button"
                            onClick={handleLoadMore}
                            disabled={loadingMore}
                            className={`inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 ${
                              loadingMore
                                ? "opacity-60 cursor-not-allowed"
                                : "hover:scale-[1.02] active:scale-[0.98]"
                            } ${
                              theme === "dark"
                                ? "bg-purple-600 text-white hover:bg-purple-500 shadow-lg shadow-purple-900/30"
                                : "bg-purple-600 text-white hover:bg-purple-700 shadow-md shadow-purple-600/20"
                            }`}
                          >
                            {loadingMore ? (
                              <>
                                <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                                <span>Loading more recommendations...</span>
                              </>
                            ) : (
                              <>
                                <span>Load more issues</span>
                                <span className="text-xs opacity-75">
                                  ({recommendations.length} of {totalRecommendations})
                                </span>
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Screen reader live announcement for keyboard navigation */}
                  {focusedRecommendationIndex >= 0 && focusedRecommendationIndex < filteredRecommendations.length && (
                    <div className="sr-only" aria-live="polite" aria-atomic="true">
                      Selected issue {focusedRecommendationIndex + 1} of {filteredRecommendations.length}: {filteredRecommendations[focusedRecommendationIndex].title} in {filteredRecommendations[focusedRecommendationIndex].repository}
                    </div>
                  )}
                </div>

                {/* Student Job & Internship Matches */}
                <JobOpportunitiesList studentSkills={skills?.skills || []} theme={theme} />

                {/* Student Job & Internship Matches */}
                <JobOpportunitiesList studentSkills={skills?.skills || []} theme={theme} />
              </div>
            </section>
          )}

          {/* How it works */}
          <section
            id="how-it-works"
            aria-labelledby="how-it-works-heading"
            className={`border-y px-4 py-16 sm:px-6 sm:py-24 ${
              theme === "dark"
                ? "border-white/5 bg-white/[0.015]"
                : "border-gray-200 bg-gray-100/50"
            }`}
          >
            <div className="mx-auto max-w-5xl">
              <div className="text-center">
                <p className="text-xs font-semibold tracking-wider text-purple-400 uppercase sm:text-sm">
                  {t("howItWorks.badge", "HOW IT WORKS")}
                </p>

                <h2
                  id="how-it-works-heading"
                  className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl md:text-4xl"
                >
                  {t("howItWorks.title", "From profile to contribution")}
                </h2>

                <p
                  className={`mx-auto mt-4 max-w-xl text-sm sm:text-base ${
                    theme === "dark" ? "text-gray-300" : "text-gray-600"
                  }`}
                >
                  {t(
                    "howItWorks.subtitle",
                    "A simple workflow designed to remove the guesswork from getting started with open source."
                  )}
                </p>
              </div>

              <div className="mt-12 grid gap-5 md:grid-cols-3">
                <StepCard
                  number="01"
                  icon="⌕"
                  title={t("howItWorks.step1.title", "Analyze your profile")}
                  description={t(
                    "howItWorks.step1.desc",
                    "Connect your public GitHub profile and understand your existing technical experience."
                  )}
                  theme={theme}
                />

                <StepCard
                  number="02"
                  icon="✦"
                  title={t("howItWorks.step2.title", "Understand your skills")}
                  description={t(
                    "howItWorks.step2.desc",
                    "OpenSourceMate analyzes your repositories to identify the technologies you already work with."
                  )}
                  theme={theme}
                />

                <StepCard
                  number="03"
                  icon="→"
                  title={t("howItWorks.step3.title", "Discover contribution opportunities")}
                  description={t(
                    "howItWorks.step3.desc",
                    "Explore recommended issues and contribution areas matched to your skills (issue matching engine currently in active development)."
                  )}
                  badge="Roadmap"
                  theme={theme}
                />
              </div>
            </div>
          </section>

          {/* Contributors Wall (Issue #201) */}
          <ContributorsWall theme={theme} />

          {/* Call to Action */}
          <section className="px-4 py-16 sm:px-6 sm:py-24">
            <div
              className={`mx-auto max-w-4xl rounded-3xl border px-6 py-12 text-center sm:px-12 sm:py-16 ${
                theme === "dark"
                  ? "border-white/10 bg-white/[0.035]"
                  : "border-gray-200 bg-white shadow-sm"
              }`}
            >
              <div
                className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-xl text-black"
                aria-hidden="true"
              >
                ✦
              </div>

              <h2 className="mt-6 text-2xl font-bold tracking-tight sm:text-3xl md:text-4xl">
                Your next contribution is out there.
              </h2>

              <p
                className={`mx-auto mt-4 max-w-xl text-sm sm:text-base ${
                  theme === "dark" ? "text-gray-300" : "text-gray-600"
                }`}
              >
                Stop scrolling through thousands of issues. Start contributing to projects where
                your skills can make an impact.
              </p>

              <button
                type="button"
                onClick={() => {
                  const prefersReduced =
                    typeof window !== "undefined" &&
                    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
                  document.getElementById("analyzer")?.scrollIntoView({
                    behavior: prefersReduced ? "auto" : "smooth",
                  });
                  document.getElementById("github-username-input")?.focus();
                }}
                className="mt-8 rounded-xl bg-white px-6 py-3.5 text-sm font-semibold text-black transition hover:bg-gray-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 focus-visible:ring-offset-2"
              >
                {t("hero.ctaAnalyze", "Analyze My GitHub →")}
              </button>
            </div>
          </section>
        </main>

        {/* Footer Landmark */}
        <footer
          role="contentinfo"
          className={`border-t px-4 py-8 sm:px-6 ${
            theme === "dark" ? "border-white/5" : "border-gray-200"
          }`}
        >
          <div
            className={`mx-auto flex max-w-7xl flex-col gap-4 text-xs sm:flex-row sm:items-center sm:justify-between sm:text-sm ${
              theme === "dark" ? "text-gray-400" : "text-gray-600"
            }`}
          >
            <p>© {new Date().getFullYear()} OpenSourceMate</p>
            <div className="flex flex-wrap items-center gap-3 sm:gap-4">
              <Link
                href="/how-it-works"
                className="transition hover:text-purple-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 rounded"
              >
                How It Works &amp; FAQ
              </Link>
              <span>•</span>
              <Link
                href="/accessibility"
                className="transition hover:text-purple-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 rounded"
              >
                Accessibility
              </Link>
              <span>•</span>
              <Link
                href="/privacy"
                className="transition hover:text-purple-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 rounded"
              >
                {t("footer.privacy", "Privacy & Data Handling")}
              </Link>
              <span>•</span>
              <button
                type="button"
                onClick={() => setShortcutsOpen(true)}
                data-testid="open-shortcuts-button"
                className="transition hover:text-purple-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 rounded"
              >
                Shortcuts (?)
              </button>
              <span>•</span>
              <button
                type="button"
                onClick={startTour}
                data-testid="take-the-tour-link"
                className="transition hover:text-purple-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 rounded underline underline-offset-2"
              >
                {t("footer.takeTour", "Take the tour")}
              </button>
              <span>•</span>
              <BuildVersionBadge theme={theme} />
              <span>•</span>
              <p>{t("footer.builtWith", "Built for the open-source community.")}</p>
            </div>
            <GitHubLink className="transition hover:text-purple-400">
              {t("footer.viewRepo", "View Repository ↗")}
            </GitHubLink>
          </div>
        </footer>

        {/* Keyboard Shortcuts Help Dialog (Issue #438 / #449) */}
        <KeyboardShortcutsDialog
          isOpen={shortcutsOpen || isShortcutsHelpOpen}
          onClose={() => {
            setShortcutsOpen(false);
            setIsShortcutsHelpOpen(false);
          }}
          theme={theme}
        />

        {/* First-Visit Onboarding Tour (Issue #439) */}
        <OnboardingTour
          isOpen={tourOpen}
          currentStep={tourStep}
          onStepChange={setTourStep}
          onSkip={dismissTour}
          onComplete={dismissTour}
          theme={theme}
        />
      </div>
    </>
  );
}

/* ---------------------------------- */
/* Reusable Components                */
/* ---------------------------------- */

function SkillCard({ skill, theme }: { skill: Skill; theme?: "dark" | "light" }) {
  return (
    <div
      className={`rounded-2xl border p-4 sm:p-5 ${
        theme === "dark" ? "border-white/5 bg-black/20" : "border-gray-200 bg-gray-50"
      }`}
    >
      <div className="flex items-center justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <TechIcon name={skill.name} theme={theme} className="h-5 w-5 shrink-0" />
            <h4 className="font-semibold">{skill.name}</h4>
            <SkillProficiencyBadge
              level={skill.proficiency}
              score={skill.proficiency_score}
              reason={skill.proficiency_reason}
              repositoryCount={skill.repository_count}
              percentage={skill.percentage}
              theme={theme}
            />
            <SkillEvidenceToggle skillName={skill.name} evidence={skill.evidence} theme={theme} />
          </div>

          <p className={`mt-1 text-xs ${theme === "dark" ? "text-gray-400" : "text-gray-600"}`}>
            {skill.repository_count} {skill.repository_count === 1 ? "repository" : "repositories"}
          </p>
        </div>

        <span
          className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
            theme === "dark" ? "bg-white/5 text-gray-300" : "bg-gray-200 text-gray-800"
          }`}
        >
          {skill.percentage}%
        </span>
      </div>

      <div
        className={`mt-4 h-1.5 overflow-hidden rounded-full ${
          theme === "dark" ? "bg-white/5" : "bg-gray-200"
        }`}
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-purple-400 to-blue-400 transition-all duration-700"
          style={{ width: `${skill.percentage}%` }}
        />
      </div>
    </div>
  );
}

function StepCard({
  number,
  icon,
  title,
  description,
  badge,
  theme,
}: {
  number: string;
  icon: string;
  title: string;
  description: string;
  badge?: string;
  theme: "dark" | "light";
}) {
  return (
    <div
      className={`group rounded-3xl border p-6 transition hover:-translate-y-1 ${
        theme === "dark"
          ? "border-white/10 bg-white/[0.025] hover:bg-white/[0.04]"
          : "border-gray-200 bg-white shadow-sm hover:bg-gray-50"
      }`}
    >
      <div className="flex items-center justify-between">
        <div
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-lg"
          aria-hidden="true"
        >
          {icon}
        </div>

        <div className="flex items-center gap-2">
          {badge && (
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase ${
                theme === "dark"
                  ? "bg-purple-500/20 text-purple-300 border border-purple-500/30"
                  : "bg-purple-100 text-purple-700 border border-purple-200"
              }`}
            >
              {badge}
            </span>
          )}
          <span
            className={`text-xs font-semibold tracking-widest ${
              theme === "dark" ? "text-gray-400" : "text-gray-600"
            }`}
          >
            {number}
          </span>
        </div>
      </div>

      <h3 className="mt-7 text-lg font-semibold">{title}</h3>

      <p
        className={`mt-3 text-sm leading-6 ${theme === "dark" ? "text-gray-300" : "text-gray-600"}`}
      >
        {description}
      </p>
    </div>
  );
}

export type AnalysisStep =
  "idle" | "fetching-profile" | "detecting-skills" | "finding-issues" | "complete" | "error";

export function Bar({
  className = "",
  theme = "dark",
}: {
  className?: string;
  theme?: "dark" | "light";
}) {
  return (
    <div
      className={`animate-pulse rounded-lg ${
        theme === "dark" ? "bg-white/10" : "bg-gray-200"
      } ${className}`}
    />
  );
}

export function AnalysisProgressSteps({
  currentStep,
  theme = "dark",
  t,
}: {
  currentStep: AnalysisStep;
  theme?: "dark" | "light";
  t: (key: string, fallback?: string, vars?: Record<string, string | number>) => string;
}) {
  const steps = [
    {
      id: "fetching-profile",
      label: t("analyzer.steps.fetchingProfile", "Fetching GitHub profile..."),
      shortLabel: "Profile",
    },
    {
      id: "detecting-skills",
      label: t("analyzer.steps.detectingSkills", "Detecting technical skills..."),
      shortLabel: "Skills",
    },
    {
      id: "finding-issues",
      label: t("analyzer.steps.findingIssues", "Finding matching issues..."),
      shortLabel: "Issues",
    },
  ];

  const getActiveMessage = () => {
    if (currentStep === "fetching-profile") {
      return t("analyzer.steps.fetchingProfile", "Fetching GitHub profile...");
    }
    if (currentStep === "detecting-skills") {
      return t("analyzer.steps.detectingSkills", "Detecting technical skills...");
    }
    if (currentStep === "finding-issues") {
      return t("analyzer.steps.findingIssues", "Finding matching issues...");
    }
    if (currentStep === "complete") {
      return t("analyzer.steps.complete", "Analysis complete!");
    }
    return "";
  };

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      data-testid="analysis-progress-steps"
      className={`mb-8 rounded-2xl border p-4 sm:p-5 transition-all duration-300 ${
        theme === "dark"
          ? "border-purple-500/30 bg-purple-950/20 text-white"
          : "border-purple-200 bg-purple-50/70 text-gray-900"
      }`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="relative flex h-5 w-5 items-center justify-center flex-shrink-0">
            <span className="absolute h-full w-full animate-ping rounded-full bg-purple-400 opacity-30" />
            <svg
              className="h-4 w-4 animate-spin text-purple-400"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
              />
            </svg>
          </div>

          <p
            data-testid="analysis-step-message"
            className="text-sm font-semibold tracking-wide text-purple-300"
          >
            {getActiveMessage()}
          </p>
        </div>

        <ol className="flex items-center gap-2 sm:gap-3 text-xs" aria-label="Analysis steps">
          {steps.map((step, idx) => {
            const isCurrent = step.id === currentStep;
            const isCompleted =
              (currentStep === "detecting-skills" && idx < 1) ||
              (currentStep === "finding-issues" && idx < 2) ||
              currentStep === "complete";

            return (
              <li
                key={step.id}
                data-testid={`step-${step.id}`}
                aria-current={isCurrent ? "step" : undefined}
                className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium transition-colors ${
                  isCurrent
                    ? "bg-purple-500/20 text-purple-300 ring-1 ring-purple-400/50"
                    : isCompleted
                      ? "bg-emerald-500/10 text-emerald-400"
                      : theme === "dark"
                        ? "bg-white/5 text-gray-500"
                        : "bg-gray-100 text-gray-400"
                }`}
              >
                {isCompleted ? (
                  <span className="text-emerald-400" aria-hidden="true">
                    ✓
                  </span>
                ) : isCurrent ? (
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-purple-400 animate-pulse"
                    aria-hidden="true"
                  />
                ) : (
                  <span aria-hidden="true">{idx + 1}</span>
                )}
                <span>{step.shortLabel}</span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

export function ProfileSkeleton({ theme = "dark" }: { theme?: "dark" | "light" }) {
  const isDark = theme === "dark";
  return (
    <div
      data-testid="profile-skeleton"
      className={`overflow-hidden rounded-3xl border p-5 sm:p-7 md:p-8 mb-8 ${
        isDark ? "border-white/10 bg-white/[0.035]" : "border-gray-200 bg-white shadow-sm"
      }`}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-5">
        <div
          className={`h-20 w-20 flex-shrink-0 animate-pulse rounded-2xl sm:h-24 sm:w-24 ${
            isDark ? "bg-white/10" : "bg-gray-200"
          }`}
        />
        <div className="flex-1 space-y-3">
          <Bar theme={theme} className="h-7 w-48" />
          <Bar theme={theme} className="h-4 w-28" />
          <Bar theme={theme} className="h-4 w-full max-w-xl" />
        </div>
      </div>
      <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className={`rounded-2xl border p-5 ${
              isDark ? "border-white/5 bg-black/20" : "border-gray-100 bg-gray-50"
            }`}
          >
            <Bar theme={theme} className="h-7 w-16" />
            <Bar theme={theme} className="mt-2 h-3 w-20" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function SkillsSkeleton({ theme = "dark" }: { theme?: "dark" | "light" }) {
  const isDark = theme === "dark";
  return (
    <div
      data-testid="skills-skeleton"
      className={`mt-6 rounded-3xl border p-5 sm:p-8 ${
        isDark ? "border-white/10 bg-white/[0.035]" : "border-gray-200 bg-white shadow-sm"
      }`}
    >
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
        <div>
          <Bar theme={theme} className="h-4 w-32" />
          <Bar theme={theme} className="mt-2 h-7 w-56" />
          <Bar theme={theme} className="mt-2 h-4 w-72 max-w-full" />
        </div>
        <Bar theme={theme} className="h-4 w-36" />
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        {[0, 1, 2, 3, 4].map((i) => (
          <Bar key={i} theme={theme} className="h-8 w-20 rounded-xl" />
        ))}
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 sm:gap-5">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className={`rounded-2xl border p-5 ${
              isDark ? "border-white/5 bg-black/20" : "border-gray-100 bg-gray-50"
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <Bar theme={theme} className="h-4 w-24" />
                <Bar theme={theme} className="h-3 w-16" />
              </div>
              <Bar theme={theme} className="h-6 w-12" />
            </div>
            <Bar theme={theme} className="mt-5 h-2 w-full rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function IssuesSkeleton({ theme = "dark" }: { theme?: "dark" | "light" }) {
  const isDark = theme === "dark";
  return (
    <div
      data-testid="issues-skeleton"
      className={`mt-6 rounded-3xl border p-5 sm:p-8 ${
        isDark ? "border-purple-500/20 bg-white/[0.035]" : "border-purple-200 bg-white shadow-sm"
      }`}
    >
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <Bar theme={theme} className="h-5 w-32 rounded-full" />
          <Bar theme={theme} className="mt-3 h-8 w-80 max-w-full" />
          <Bar theme={theme} className="mt-2 h-4 w-96 max-w-full" />
        </div>
        <Bar theme={theme} className="h-4 w-40" />
      </div>

      <div
        className={`mt-6 rounded-2xl border p-4 ${
          isDark ? "border-white/5 bg-black/20" : "border-gray-100 bg-gray-50"
        }`}
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="space-y-2">
              <Bar theme={theme} className="h-3 w-20" />
              <Bar theme={theme} className="h-9 w-full rounded-xl" />
            </div>
          ))}
        </div>
      </div>

      <div className="mt-6 space-y-4">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className={`rounded-2xl border p-5 ${
              isDark ? "border-white/5 bg-black/20" : "border-gray-100 bg-gray-50"
            }`}
          >
            <div className="flex items-center justify-between">
              <Bar theme={theme} className="h-4 w-44" />
              <Bar theme={theme} className="h-6 w-16 rounded-full" />
            </div>
            <Bar theme={theme} className="mt-3 h-5 w-4/5" />
            <Bar theme={theme} className="mt-2 h-4 w-2/3" />
            <div className="mt-4 flex gap-2">
              <Bar theme={theme} className="h-6 w-20 rounded-md" />
              <Bar theme={theme} className="h-6 w-24 rounded-md" />
              <Bar theme={theme} className="h-6 w-16 rounded-md" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
