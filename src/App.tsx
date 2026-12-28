import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_LLM_SETTINGS,
  SECTION_ORDER,
  createEmptyResumeData,
  createInitialSectionStatuses,
  getDefaultLayoutForTemplate,
  normalizeResumeData,
  normalizeSectionStatuses,
  normalizeTemplateLayout,
  type CachedResumeRecord,
  type HybridResumeMap,
  type LLMSettings,
  type MissingFieldQuestion,
  type ModelTier,
  type PublishedFormat,
  type PublishedResumeRecord,
  type RawSectionBlock,
  type ResumeData,
  type SectionKey,
  type SectionProcessState,
  type SectionVariantsMap,
  type TemplateId,
  type TemplateLayout,
} from '@/src/types/resume';
import {
  clearAllCachedResumes,
  clearAllPublishedResumes,
  deleteCachedResume,
  deletePublishedResume,
  deleteResumeCompletely,
  getStorageStatus,
  listCachedResumes,
  listPublishedResumes,
  loadLLMSettings,
  publishResumeVersion,
  saveCachedResume,
  saveLLMSettings,
  setActiveProfileId,
  type StorageStatus,
} from '@/src/lib/db';
import {
  DEFAULT_PROFILE_ID,
  buildDefaultUrlWithoutProfile,
  buildProfileUrl,
  isMultiProfileEnabled,
  resolveInitialProfile,
  setMultiProfileEnabled,
  type ProfileId,
} from '@/src/lib/profiles';
import { combineBlocksForSection, splitIntoSectionBlocks } from '@/src/lib/parser';
import { scanTextForProjects } from '@/src/lib/projectParser';
import { processSectionWithLLM } from '@/src/lib/llm';
import {
  resolvePhase2ModelForSection,
  runHybridMapScan,
  type HybridScanProgress,
} from '@/src/lib/hybrid';
import { applyQuestionAnswer, detectMissingFields } from '@/src/lib/gapCheck';
import { MOCK_RESUME_DATA } from '@/src/lib/mockData';
import {
  exportLoadedResumeJson,
  parseLoadedResumeJson,
} from '@/src/lib/loadedResumeJson';
import { TopHeader } from '@/src/components/TopHeader';
import { WizardStepper } from '@/src/components/WizardStepper';
import { SettingsModal } from '@/src/components/SettingsModal';
import { CompareProfilesModal } from '@/src/components/CompareProfilesModal';
import { CompareSectionVariantsModal } from '@/src/components/CompareSectionVariantsModal';
import { SavedResumesDrawer } from '@/src/components/SavedResumesDrawer';
import {
  Step1Upload,
  type UploadedPayload,
} from '@/src/components/Step1Upload';
import { Step2Split } from '@/src/components/Step2Split';
import { Step3Process } from '@/src/components/Step3Process';
import { Step4Review } from '@/src/components/Step4Review';
import { Step5Template } from '@/src/components/Step5Template';
import { Step6Export } from '@/src/components/Step6Export';
import { PrePublishGapModal } from '@/src/components/PrePublishGapModal';

export default function App() {
  const [multiProfileEnabled, setMultiProfileEnabledState] = useState<boolean>(() =>
    isMultiProfileEnabled()
  );
  const [activeProfile, setActiveProfile] = useState<ProfileId>(() => {
    const enabled = isMultiProfileEnabled();
    const initial = resolveInitialProfile(enabled);
    setActiveProfileId(initial);
    return initial;
  });
  const [compareOpen, setCompareOpen] = useState(false);

  const [settings, setSettings] = useState<LLMSettings>(DEFAULT_LLM_SETTINGS);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [savedOpen, setSavedOpen] = useState(false);
  const [savedDrawerTab, setSavedDrawerTab] = useState<'published' | 'drafts'>('published');
  const [savedRecords, setSavedRecords] = useState<CachedResumeRecord[]>([]);
  const [publishedRecords, setPublishedRecords] = useState<PublishedResumeRecord[]>([]);

  const [currentStep, setCurrentStep] = useState(1);
  const [maxReachedStep, setMaxReachedStep] = useState(1);
  const [step4InitialTab, setStep4InitialTab] = useState<'review' | 'gaps'>('review');

  const [activeFileHash, setActiveFileHash] = useState<string | null>(null);
  const [fileName, setFileName] = useState('');
  const [mimeType, setMimeType] = useState('');
  const [fileSize, setFileSize] = useState(0);
  const [fileBlob, setFileBlob] = useState<ArrayBuffer | null>(null);
  const [pageCount, setPageCount] = useState(1);
  const [extractedText, setExtractedText] = useState('');
  const [usedColumnHeuristic, setUsedColumnHeuristic] = useState(false);
  const [createdAt, setCreatedAt] = useState<number>(Date.now());

  const [blocks, setBlocks] = useState<RawSectionBlock[]>([]);
  const [resumeData, setResumeData] = useState<ResumeData>(createEmptyResumeData());
  const [editedSections, setEditedSections] = useState<SectionKey[]>([]);
  const [statuses, setStatuses] = useState<Record<SectionKey, SectionProcessState>>(
    createInitialSectionStatuses()
  );
  const [isProcessing, setIsProcessing] = useState(false);
  const [reprocessingSection, setReprocessingSection] = useState<SectionKey | null>(null);
  const [storageInfo, setStorageInfo] = useState<StorageStatus | null>(null);

  const [hybridMap, setHybridMap] = useState<HybridResumeMap | null>(null);
  const [sectionVariants, setSectionVariants] = useState<SectionVariantsMap>({});
  const [isScanningHybrid, setIsScanningHybrid] = useState(false);
  const [hybridScanStartedAt, setHybridScanStartedAt] = useState<number | null>(null);
  const [hybridScanProgress, setHybridScanProgress] = useState<HybridScanProgress | null>(null);
  const [hybridScanError, setHybridScanError] = useState<string | null>(null);
  const [phase2Tier, setPhase2Tier] = useState<ModelTier>('light');
  const [keepStrongForExpProj, setKeepStrongForExpProj] = useState(false);
  const [compareVariantSection, setCompareVariantSection] = useState<SectionKey | null>(null);

  const [selectedTemplate, setSelectedTemplate] = useState<TemplateId>('classic');
  const [layout, setLayout] = useState<TemplateLayout>(
    getDefaultLayoutForTemplate('classic')
  );
  const [skippedQuestionIds, setSkippedQuestionIds] = useState<string[]>([]);
  const [showPrePublishGate, setShowPrePublishGate] = useState(false);

  const persistTimerRef = useRef<number | null>(null);
  const activeControllersRef = useRef<Partial<Record<SectionKey, AbortController>>>({});
  const hybridControllerRef = useRef<AbortController | null>(null);
  const cancelBatchRef = useRef(false);

  const resumeDataRef = useRef<ResumeData>(resumeData);
  const statusesRef = useRef<Record<SectionKey, SectionProcessState>>(statuses);
  const hybridMapRef = useRef<HybridResumeMap | null>(hybridMap);
  const sectionVariantsRef = useRef<SectionVariantsMap>(sectionVariants);
  useEffect(() => {
    resumeDataRef.current = resumeData;
  }, [resumeData]);
  useEffect(() => {
    statusesRef.current = statuses;
  }, [statuses]);
  useEffect(() => {
    hybridMapRef.current = hybridMap;
  }, [hybridMap]);
  useEffect(() => {
    sectionVariantsRef.current = sectionVariants;
  }, [sectionVariants]);

  const refreshSavedList = useCallback(
    async (profileId: ProfileId = activeProfile) => {
      try {
        const [list, published] = await Promise.all([
          listCachedResumes(profileId),
          listPublishedResumes(profileId),
        ]);
        setSavedRecords(list);
        setPublishedRecords(published);
      } catch {
        // Ignore IndexedDB unavailability in restricted contexts
      }
    },
    [activeProfile]
  );

  const flushRecordNow = useCallback(
    async (overrides?: {
      resumeData?: ResumeData;
      sectionStatuses?: Record<SectionKey, SectionProcessState>;
      hybridMap?: HybridResumeMap | null;
      sectionVariants?: SectionVariantsMap;
    }) => {
      if (!activeFileHash) return;
      if (persistTimerRef.current) {
        window.clearTimeout(persistTimerRef.current);
        persistTimerRef.current = null;
      }
      const record: CachedResumeRecord = {
        fileHash: activeFileHash,
        fileName,
        mimeType,
        fileSize,
        fileBlob: fileBlob ?? new ArrayBuffer(0),
        pageCount,
        extractedText,
        rawBlocks: blocks,
        resumeData: overrides?.resumeData ?? resumeDataRef.current,
        editedSections,
        sectionStatuses: normalizeSectionStatuses(
          overrides?.sectionStatuses ?? statusesRef.current
        ),
        selectedTemplate,
        templateLayout: layout,
        skippedQuestionIds: [],
        currentStep,
        createdAt,
        updatedAt: Date.now(),
        processingModeUsed:
          settings.processingMode === 'hybrid' ? 'hybrid' : 'light',
        hybridMap:
          overrides && 'hybridMap' in overrides
            ? overrides.hybridMap
            : hybridMapRef.current,
        sectionVariants: overrides?.sectionVariants ?? sectionVariantsRef.current,
      };
      try {
        await saveCachedResume(record, activeProfile);
        await refreshSavedList(activeProfile);
      } catch {
        // Ignore transient write errors cleanly
      }
    },
    [
      activeFileHash,
      activeProfile,
      blocks,
      createdAt,
      currentStep,
      editedSections,
      extractedText,
      fileBlob,
      fileName,
      fileSize,
      layout,
      mimeType,
      pageCount,
      selectedTemplate,
      settings.processingMode,
      refreshSavedList,
    ]
  );

  useEffect(() => {
    setActiveProfileId(activeProfile);
    let cancelled = false;
    getStorageStatus().then((status) => {
      if (!cancelled) setStorageInfo(status);
    });
    loadLLMSettings(activeProfile).then((loaded) => {
      if (!cancelled) setSettings(loaded);
    });
    Promise.all([
      listCachedResumes(activeProfile),
      listPublishedResumes(activeProfile),
    ])
      .then(([list, published]) => {
        if (!cancelled) {
          setSavedRecords(list);
          setPublishedRecords(published);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSavedRecords([]);
          setPublishedRecords([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeProfile]);

  const switchProfileWorkspace = useCallback(
    (nextProfile: ProfileId, syncUrl = true) => {
      if (isProcessing || nextProfile === activeProfile) return;
      if (persistTimerRef.current) {
        window.clearTimeout(persistTimerRef.current);
        persistTimerRef.current = null;
      }
      setActiveProfileId(nextProfile);
      setActiveProfile(nextProfile);
      setSavedOpen(false);
      setShowPrePublishGate(false);
      setActiveFileHash(null);
      setFileName('');
      setMimeType('');
      setFileSize(0);
      setFileBlob(null);
      setPageCount(1);
      setExtractedText('');
      setUsedColumnHeuristic(false);
      setCreatedAt(Date.now());
      setBlocks([]);
      setResumeData(createEmptyResumeData());
      setEditedSections([]);
      setStatuses(createInitialSectionStatuses());
      setHybridMap(null);
      setSectionVariants({});
      setHybridScanError(null);
      setPhase2Tier('light');
      setKeepStrongForExpProj(false);
      setCompareVariantSection(null);
      setSelectedTemplate('classic');
      setLayout(getDefaultLayoutForTemplate('classic'));
      setSkippedQuestionIds([]);
      setStep4InitialTab('review');
      setCurrentStep(1);
      setMaxReachedStep(1);
      if (syncUrl) {
        try {
          window.history.replaceState(null, '', buildProfileUrl(nextProfile));
        } catch {
          // Ignore history errors in restricted contexts
        }
      }
    },
    [activeProfile, isProcessing]
  );

  const handleToggleMultiProfile = (enabled: boolean) => {
    setMultiProfileEnabled(enabled);
    setMultiProfileEnabledState(enabled);
    if (enabled) {
      try {
        window.history.replaceState(null, '', buildProfileUrl(activeProfile));
      } catch {
        // Ignore history errors in restricted contexts
      }
    } else {
      setCompareOpen(false);
      if (activeProfile !== DEFAULT_PROFILE_ID && !isProcessing) {
        switchProfileWorkspace(DEFAULT_PROFILE_ID, false);
      }
      try {
        window.history.replaceState(null, '', buildDefaultUrlWithoutProfile());
      } catch {
        // Ignore history errors in restricted contexts
      }
    }
  };

  // Persist current resume record permanently to local disk JSON (+ IndexedDB fallback)
  useEffect(() => {
    if (!activeFileHash) return;
    const targetProfile = activeProfile;
    if (persistTimerRef.current) {
      window.clearTimeout(persistTimerRef.current);
    }
    persistTimerRef.current = window.setTimeout(async () => {
      const record: CachedResumeRecord = {
        fileHash: activeFileHash,
        fileName,
        mimeType,
        fileSize,
        fileBlob: fileBlob ?? new ArrayBuffer(0),
        pageCount,
        extractedText,
        rawBlocks: blocks,
        resumeData,
        editedSections,
        sectionStatuses: normalizeSectionStatuses(statuses),
        selectedTemplate,
        templateLayout: layout,
        // Never suppress discrepancies permanently across sessions/reopens
        skippedQuestionIds: [],
        currentStep,
        createdAt,
        updatedAt: Date.now(),
        processingModeUsed: settings.processingMode === 'hybrid' ? 'hybrid' : 'light',
        hybridMap,
        sectionVariants,
      };
      try {
        await saveCachedResume(record, targetProfile);
        await refreshSavedList(targetProfile);
      } catch {
        // Ignore quota errors cleanly
      }
    }, 280);

    return () => {
      if (persistTimerRef.current) {
        window.clearTimeout(persistTimerRef.current);
      }
    };
  }, [
    activeProfile,
    activeFileHash,
    fileName,
    mimeType,
    fileSize,
    fileBlob,
    pageCount,
    extractedText,
    blocks,
    resumeData,
    editedSections,
    statuses,
    selectedTemplate,
    layout,
    skippedQuestionIds,
    currentStep,
    createdAt,
    settings.processingMode,
    hybridMap,
    sectionVariants,
    refreshSavedList,
  ]);

  const missingQuestions = useMemo(
    () => detectMissingFields(resumeData, layout),
    [resumeData, layout]
  );

  const openQuestions = useMemo(() => {
    const skipped = new Set(skippedQuestionIds);
    return missingQuestions.filter((q) => !skipped.has(q.id));
  }, [missingQuestions, skippedQuestionIds]);

  const skippedInCurrentCount = useMemo(() => {
    const skipped = new Set(skippedQuestionIds);
    return missingQuestions.filter((q) => skipped.has(q.id)).length;
  }, [missingQuestions, skippedQuestionIds]);

  const goToStep = (step: number) => {
    setCurrentStep(step);
    setMaxReachedStep((prev) => Math.max(prev, step));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const requestPublishStep = () => {
    if (missingQuestions.length > 0 && currentStep !== 6) {
      setShowPrePublishGate(true);
      return;
    }
    goToStep(6);
  };

  const revisitAllGaps = () => {
    setSkippedQuestionIds([]);
    setShowPrePublishGate(false);
    setStep4InitialTab('gaps');
    goToStep(4);
  };

  const handleSaveSettings = async (next: LLMSettings) => {
    setSettings(next);
    await saveLLMSettings(next, activeProfile);
  };

  const handleFreshUpload = (payload: UploadedPayload) => {
    const initialBlocks = splitIntoSectionBlocks(payload.extractedText);
    setActiveFileHash(payload.fileHash);
    setFileName(payload.fileName);
    setMimeType(payload.mimeType);
    setFileSize(payload.fileSize);
    setFileBlob(payload.fileBlob);
    setPageCount(payload.pageCount);
    setExtractedText(payload.extractedText);
    setUsedColumnHeuristic(payload.usedColumnHeuristic);
    setCreatedAt(Date.now());
    setBlocks(initialBlocks);
    setResumeData(createEmptyResumeData());
    setEditedSections([]);
    setStatuses(createInitialSectionStatuses());
    setHybridMap(null);
    setSectionVariants({});
    setHybridScanError(null);
    setPhase2Tier('light');
    setKeepStrongForExpProj(false);
    setCompareVariantSection(null);
    setSelectedTemplate('classic');
    setLayout(getDefaultLayoutForTemplate('classic'));
    setSkippedQuestionIds([]);
    setStep4InitialTab('review');
    setMaxReachedStep(2);
    setCurrentStep(2);
  };

  const handleLoadCached = (record: CachedResumeRecord) => {
    setActiveFileHash(record.fileHash);
    setFileName(record.fileName);
    setMimeType(record.mimeType);
    setFileSize(record.fileSize);
    setFileBlob(record.fileBlob);
    setPageCount(record.pageCount);
    setExtractedText(record.extractedText);
    setUsedColumnHeuristic(false);
    setCreatedAt(record.createdAt);
    setBlocks(record.rawBlocks);
    const hydratedResume = normalizeResumeData(record.resumeData);
    setResumeData(hydratedResume);
    setEditedSections(record.editedSections || []);
    setStatuses(normalizeSectionStatuses(record.sectionStatuses));
    const loadedMap = record.hybridMap ?? null;
    setHybridMap(loadedMap);
    setSectionVariants(record.sectionVariants || {});
    setHybridScanError(null);
    setPhase2Tier('light');
    setKeepStrongForExpProj(false);
    setCompareVariantSection(null);
    const tpl = record.selectedTemplate || 'classic';
    setSelectedTemplate(tpl);
    const normalizedLayout = normalizeTemplateLayout(tpl, record.templateLayout);
    const freshGaps = detectMissingFields(hydratedResume, normalizedLayout);
    setLayout(normalizedLayout);
    // Always re-check discrepancies fresh on reopen, even if skipped previously
    setSkippedQuestionIds([]);
    const targetStep = Math.max(2, Math.min(6, record.currentStep || 2));
    setMaxReachedStep(Math.max(targetStep, 4));
    if (targetStep === 6 && freshGaps.length > 0) {
      setCurrentStep(5);
      setShowPrePublishGate(true);
    } else {
      setShowPrePublishGate(false);
      setCurrentStep(targetStep);
    }
  };

  const getFullSourceText = () => {
    const fromBlocks = blocks
      .map((b) => `${b.heading ? b.heading + '\n' : ''}${b.text}`)
      .join('\n\n')
      .trim();
    return [extractedText, fromBlocks].filter(Boolean).join('\n\n');
  };

  const handleRunHybridScan = async () => {
    // Once Phase 1 is complete and saved for this resume, it is permanently locked
    if (hybridMapRef.current || isScanningHybrid || isProcessing) return;
    setHybridScanError(null);
    setHybridScanProgress({ stage: 'preparing', lineCount: 0, charsReceived: 0 });
    setHybridScanStartedAt(Date.now());
    setIsScanningHybrid(true);
    const controller = new AbortController();
    hybridControllerRef.current = controller;
    try {
      const fullText = getFullSourceText();
      const map = await runHybridMapScan(
        fullText,
        settings,
        blocks,
        controller.signal,
        (progress) => setHybridScanProgress(progress)
      );
      setHybridMap(map);
      hybridMapRef.current = map;
      setPhase2Tier('light');
      setKeepStrongForExpProj(false);
      // Write Phase 1 map immediately to disk so zero scan work can be lost
      void flushRecordNow({ hybridMap: map });
    } catch (err) {
      const isCancelled =
        controller.signal.aborted ||
        (err instanceof Error && err.name === 'AbortError');
      if (!isCancelled) {
        setHybridScanError(
          err instanceof Error ? err.message : 'Phase 1 structural scan failed.'
        );
      }
    } finally {
      if (hybridControllerRef.current === controller) {
        hybridControllerRef.current = null;
      }
      setIsScanningHybrid(false);
      setHybridScanStartedAt(null);
      setHybridScanProgress(null);
    }
  };

  const handleCancelHybridScan = () => {
    hybridControllerRef.current?.abort();
  };

  const handleApplySectionVariant = (key: SectionKey, tier: ModelTier) => {
    const variant = sectionVariants[key]?.[tier];
    if (!variant) return;
    setResumeData((prev) => ({
      ...prev,
      [key]: structuredClone(variant.data) as ResumeData[typeof key],
    }));
    setStatuses((prev) => ({
      ...prev,
      [key]: {
        ...(prev[key] ?? createInitialSectionStatuses()[key]),
        status: 'done',
        error: null,
        updatedAt: Date.now(),
        durationMs: variant.durationMs,
      },
    }));
  };

  const runSingleSection = async (key: SectionKey) => {
    const isHybridMode = settings.processingMode === 'hybrid';
    const mappedBucket = isHybridMode ? hybridMap?.bucketTexts[key]?.trim() : '';
    let text = mappedBucket || combineBlocksForSection(blocks, key);
    let fallbackProjects: ResumeData['projects']['items'] = [];

    if (key === 'projects' && !settings.mockMode) {
      const scanned = scanTextForProjects(getFullSourceText());
      fallbackProjects = scanned.projects;
      if (!text.trim() && scanned.rawSnippet) {
        text = scanned.rawSnippet;
      }
    }

    if (key === 'awards' && !text.trim() && !settings.mockMode) {
      const awardHintRe =
        /\b(award|awards|honor|honors|honour|honours|recognition|recognitions|accolade|commendation|appreciation|spot\s+award|star\s+of\s+the\s+month|employee\s+of\s+the\s+year|best\s+performer)\b/i;
      const candidateBlocks = blocks
        .filter((b) => b.sectionKey === 'certifications' || b.sectionKey === 'other')
        .filter((b) => awardHintRe.test(b.heading) || awardHintRe.test(b.text));
      if (candidateBlocks.length > 0) {
        text = candidateBlocks
          .map((b) => (b.heading ? `${b.heading}\n${b.text}` : b.text))
          .join('\n\n');
      } else {
        const fullText = getFullSourceText();
        if (awardHintRe.test(fullText)) {
          text = fullText;
        }
      }
    }

    const phase2Choice = isHybridMode
      ? resolvePhase2ModelForSection(
          settings,
          key,
          phase2Tier,
          false
        )
      : { tier: 'light' as ModelTier, model: settings.model };

    const effectiveSettings: LLMSettings = isHybridMode
      ? { ...settings, model: phase2Choice.model }
      : settings;

    const startedAt = Date.now();
    const startPerf = performance.now();
    setStatuses((prev) => ({
      ...prev,
      [key]: {
        ...(prev[key] ?? createInitialSectionStatuses()[key]),
        status: 'running',
        attempts: 1,
        error: null,
        startedAt,
        durationMs: null,
      },
    }));

    const controller = new AbortController();
    activeControllersRef.current[key] = controller;

    try {
      const outcome = await processSectionWithLLM(
        key,
        text,
        effectiveSettings,
        (attempt, status) => {
          setStatuses((prev) => ({
            ...prev,
            [key]: {
              ...prev[key],
              status,
              attempts: attempt,
              error: null,
              startedAt,
            },
          }));
        },
        controller.signal
      );

      let resolvedData = outcome.data;
      if (
        key === 'projects' &&
        (resolvedData as ResumeData['projects']).items.length === 0 &&
        fallbackProjects.length > 0
      ) {
        resolvedData = { items: fallbackProjects } as ResumeData[typeof key];
      }

      const durationMs = Math.max(0, Math.round(performance.now() - startPerf));
      const nextResumeData: ResumeData = {
        ...resumeDataRef.current,
        [key]: resolvedData,
        ...(settings.mockMode &&
        key === 'skills' &&
        (!resumeDataRef.current.skillYears ||
          resumeDataRef.current.skillYears.length === 0)
          ? { skillYears: structuredClone(MOCK_RESUME_DATA.skillYears || []) }
          : {}),
      };
      resumeDataRef.current = nextResumeData;
      setResumeData(nextResumeData);

      const nextVariants: SectionVariantsMap = {
        ...sectionVariantsRef.current,
        [key]: {
          ...sectionVariantsRef.current[key],
          [phase2Choice.tier]: {
            model: settings.mockMode
              ? `mock-${phase2Choice.tier}`
              : phase2Choice.model,
            tier: phase2Choice.tier,
            data: structuredClone(resolvedData),
            rawResponse: outcome.rawResponse,
            ranAt: Date.now(),
            durationMs,
          },
        },
      };
      sectionVariantsRef.current = nextVariants;
      setSectionVariants(nextVariants);

      const nextStatuses: Record<SectionKey, SectionProcessState> = {
        ...statusesRef.current,
        [key]: {
          status: 'done',
          attempts: outcome.attempts,
          error: null,
          rawResponse: outcome.rawResponse,
          updatedAt: Date.now(),
          startedAt,
          durationMs,
        },
      };
      statusesRef.current = nextStatuses;
      setStatuses(nextStatuses);

      // Persist immediately after each completed section so no work is ever lost
      await flushRecordNow({
        resumeData: nextResumeData,
        sectionStatuses: nextStatuses,
        sectionVariants: nextVariants,
      });
    } catch (err) {
      const durationMs = Math.max(0, Math.round(performance.now() - startPerf));
      const isCancelled =
        controller.signal.aborted ||
        (err instanceof Error && err.name === 'AbortError');
      if (isCancelled) {
        setStatuses((prev) => ({
          ...prev,
          [key]: {
            ...prev[key],
            status: 'idle',
            error: 'Cancelled by user.',
            updatedAt: Date.now(),
            startedAt: undefined,
            durationMs,
          },
        }));
      } else {
        const msg = err instanceof Error ? err.message : String(err);
        setStatuses((prev) => ({
          ...prev,
          [key]: {
            ...prev[key],
            status: 'error',
            attempts: Math.max(prev[key].attempts, 2),
            error: msg,
            updatedAt: Date.now(),
            startedAt,
            durationMs,
          },
        }));
      }
    } finally {
      if (activeControllersRef.current[key] === controller) {
        delete activeControllersRef.current[key];
      }
    }
  };

  const handleScanDocumentForProjects = (): { found: number } => {
    const scanned = scanTextForProjects(getFullSourceText());
    if (scanned.projects.length === 0) {
      return { found: 0 };
    }
    setResumeData((prev) => {
      const existingNames = new Set(
        prev.projects.items
          .map((p) => (p.name || '').trim().toLowerCase())
          .filter(Boolean)
      );
      const uniqueNew = scanned.projects.filter((p) => {
        const key = (p.name || '').trim().toLowerCase();
        return !key || !existingNames.has(key);
      });
      if (uniqueNew.length === 0) return prev;
      return {
        ...prev,
        projects: {
          items: [...prev.projects.items, ...uniqueNew],
        },
      };
    });
    if (!editedSections.includes('projects')) {
      setEditedSections((prev) => [...prev, 'projects']);
    }
    return { found: scanned.projects.length };
  };

  const handleCancelSection = (key: SectionKey) => {
    const controller = activeControllersRef.current[key];
    if (controller) {
      controller.abort();
      delete activeControllersRef.current[key];
    }
    const nextStatuses: Record<SectionKey, SectionProcessState> = {
      ...statusesRef.current,
      [key]: {
        ...(statusesRef.current[key] ?? createInitialSectionStatuses()[key]),
        status: 'idle',
        startedAt: undefined,
        error: 'Cancelled by user.',
        updatedAt: Date.now(),
      },
    };
    statusesRef.current = nextStatuses;
    setStatuses(nextStatuses);
    if (Object.keys(activeControllersRef.current).length === 0) {
      setIsProcessing(false);
    }
    void flushRecordNow({ sectionStatuses: nextStatuses });
  };

  const handleCancelAllProcessing = () => {
    cancelBatchRef.current = true;
    const controllers = Object.values(activeControllersRef.current);
    for (const c of controllers) {
      c?.abort();
    }
    activeControllersRef.current = {};
    const nextStatuses = normalizeSectionStatuses(statusesRef.current);
    statusesRef.current = nextStatuses;
    setStatuses(nextStatuses);
    setIsProcessing(false);
    void flushRecordNow({ sectionStatuses: nextStatuses });
  };

  const runSectionsSequential = async (keys: SectionKey[]) => {
    cancelBatchRef.current = false;
    setIsProcessing(true);
    try {
      for (const key of keys) {
        if (cancelBatchRef.current) break;
        await runSingleSection(key);
        if (cancelBatchRef.current) break;
      }
    } finally {
      cancelBatchRef.current = false;
      setIsProcessing(false);
    }
  };

  const processableSections = SECTION_ORDER.filter((k) => k !== 'other');

  const handleRunAll = () => runSectionsSequential(processableSections);

  const handleRunFailed = () => {
    const failed = processableSections.filter((k) => statuses[k].status === 'error');
    if (failed.length > 0) {
      runSectionsSequential(failed);
    }
  };

  const handleReprocessFromReview = async (key: SectionKey) => {
    setReprocessingSection(key);
    try {
      await runSingleSection(key);
    } finally {
      setReprocessingSection(null);
    }
  };

  const handleUpdateResume = (next: ResumeData, touchedSection?: SectionKey) => {
    setResumeData(next);
    if (touchedSection && !editedSections.includes(touchedSection)) {
      setEditedSections((prev) => [...prev, touchedSection]);
    }
  };

  const handleAnswerQuestion = (
    question: MissingFieldQuestion,
    answer: string
  ) => {
    setResumeData((prev) => applyQuestionAnswer(prev, question, answer));
    if (!editedSections.includes(question.sectionKey)) {
      setEditedSections((prev) => [...prev, question.sectionKey]);
    }
  };

  const handleSelectTemplate = (templateId: TemplateId) => {
    setSelectedTemplate(templateId);
    const nextDefault = getDefaultLayoutForTemplate(templateId);
    setLayout({
      ...nextDefault,
      accentColor: layout.accentColor || nextDefault.accentColor,
      pageSize: layout.pageSize,
      density: layout.density,
    });
  };

  const handleDeleteSaved = async (hash: string) => {
    await deleteCachedResume(hash, activeProfile);
    if (hash === activeFileHash) {
      setActiveFileHash(null);
      setFileBlob(null);
      setCurrentStep(1);
      setMaxReachedStep(1);
    }
    await refreshSavedList(activeProfile);
  };

  const handleClearAllSaved = async () => {
    await clearAllCachedResumes(activeProfile);
    setActiveFileHash(null);
    setFileBlob(null);
    setCurrentStep(1);
    setMaxReachedStep(1);
    await refreshSavedList(activeProfile);
  };

  const handleDeleteResumeCompletely = async (sourceHash: string) => {
    if (sourceHash === activeFileHash && persistTimerRef.current) {
      window.clearTimeout(persistTimerRef.current);
      persistTimerRef.current = null;
    }
    await deleteResumeCompletely(sourceHash, activeProfile);
    if (sourceHash === activeFileHash) {
      setActiveFileHash(null);
      setFileName('');
      setMimeType('');
      setFileSize(0);
      setFileBlob(null);
      setPageCount(1);
      setExtractedText('');
      setUsedColumnHeuristic(false);
      setBlocks([]);
      setResumeData(createEmptyResumeData());
      setEditedSections([]);
      setStatuses(createInitialSectionStatuses());
      setHybridMap(null);
      setSectionVariants({});
      setHybridScanError(null);
      setPhase2Tier('light');
      setKeepStrongForExpProj(false);
      setCompareVariantSection(null);
      setSelectedTemplate('classic');
      setLayout(getDefaultLayoutForTemplate('classic'));
      setSkippedQuestionIds([]);
      setStep4InitialTab('review');
      setShowPrePublishGate(false);
      setCurrentStep(1);
      setMaxReachedStep(1);
    }
    await refreshSavedList(activeProfile);
  };

  const handlePublishVersion = async (
    format: PublishedFormat
  ): Promise<PublishedResumeRecord | null> => {
    const sourceHash = activeFileHash || `resume-${Date.now()}`;
    const saved = await publishResumeVersion(
      {
        sourceHash,
        fileName: fileName || 'resume.pdf',
        format,
        templateId: selectedTemplate,
        templateLayout: layout,
        resumeData,
        rawBlocks: blocks,
        extractedText,
        pageCount,
      },
      activeProfile
    );
    await refreshSavedList(activeProfile);
    return saved;
  };

  const handleLoadPublished = (
    record: PublishedResumeRecord,
    targetStep: 4 | 5 | 6
  ) => {
    const matchingDraft = savedRecords.find(
      (r) => r.fileHash === record.sourceHash
    );
    setActiveFileHash(record.sourceHash);
    setFileName(record.fileName);
    setMimeType(matchingDraft?.mimeType || 'application/pdf');
    setFileSize(matchingDraft?.fileSize || 0);
    setFileBlob(matchingDraft?.fileBlob || new ArrayBuffer(0));
    setPageCount(record.pageCount || 1);
    setExtractedText(record.extractedText || '');
    setUsedColumnHeuristic(false);
    setCreatedAt(matchingDraft?.createdAt || record.publishedAt);
    setBlocks(structuredClone(record.rawBlocks || []));
    const hydratedResume = normalizeResumeData(structuredClone(record.resumeData));
    setResumeData(hydratedResume);
    setEditedSections(matchingDraft?.editedSections || []);
    setStatuses(normalizeSectionStatuses(matchingDraft?.sectionStatuses));
    const draftMap = matchingDraft?.hybridMap ?? null;
    const draftVariants = matchingDraft?.sectionVariants || {};
    setHybridMap(draftMap);
    hybridMapRef.current = draftMap;
    setSectionVariants(draftVariants);
    sectionVariantsRef.current = draftVariants;
    setHybridScanError(null);
    setPhase2Tier('light');
    setKeepStrongForExpProj(false);
    setCompareVariantSection(null);
    setSelectedTemplate(record.templateId);
    const normalizedLayout = normalizeTemplateLayout(
      record.templateId,
      record.templateLayout
    );
    const freshGaps = detectMissingFields(hydratedResume, normalizedLayout);
    setLayout(normalizedLayout);
    // Always re-check discrepancies fresh on reopen, even if skipped previously
    setSkippedQuestionIds([]);
    setStep4InitialTab('review');
    setMaxReachedStep(6);
    if (targetStep === 6 && freshGaps.length > 0) {
      setCurrentStep(5);
      setShowPrePublishGate(true);
    } else {
      setShowPrePublishGate(false);
      setCurrentStep(targetStep);
    }
  };

  const handleDeletePublished = async (id: string) => {
    await deletePublishedResume(id, activeProfile);
    await refreshSavedList(activeProfile);
  };

  const handleClearPublished = async () => {
    await clearAllPublishedResumes(activeProfile);
    await refreshSavedList(activeProfile);
  };

  const handleExportLoadedJsonFromRecord = (
    source: CachedResumeRecord | PublishedResumeRecord
  ) => {
    exportLoadedResumeJson({
      fileName: source.fileName,
      pageCount: source.pageCount,
      extractedText: source.extractedText,
      rawBlocks: source.rawBlocks,
      resumeData: source.resumeData,
      editedSections: 'editedSections' in source ? source.editedSections : [],
      sectionStatuses:
        'sectionStatuses' in source
          ? source.sectionStatuses
          : createInitialSectionStatuses(),
      selectedTemplate:
        'selectedTemplate' in source
          ? source.selectedTemplate
          : source.templateId,
      templateLayout: source.templateLayout,
    });
  };

  const handleExportCurrentLoadedJson = () => {
    exportLoadedResumeJson({
      fileName,
      pageCount,
      extractedText,
      rawBlocks: blocks,
      resumeData,
      editedSections,
      sectionStatuses: statuses,
      selectedTemplate,
      templateLayout: layout,
    });
  };

  const handleImportLoadedJson = async (file: File) => {
    const record = await parseLoadedResumeJson(file);
    await saveCachedResume(record, activeProfile);
    await refreshSavedList(activeProfile);
    handleLoadCached(record);
  };

  const latestVersionForCurrent = useMemo(() => {
    if (!activeFileHash) return null;
    const versions = publishedRecords.filter(
      (r) => r.sourceHash === activeFileHash
    );
    if (versions.length === 0) return null;
    return versions.reduce((max, r) => Math.max(max, r.version), 0);
  }, [activeFileHash, publishedRecords]);

  return (
    <div className="min-h-screen text-slate-900">
      <TopHeader
        savedCount={publishedRecords.length + savedRecords.length}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenSaved={() => {
          setSavedDrawerTab(publishedRecords.length > 0 ? 'published' : 'drafts');
          setSavedOpen(true);
        }}
        onResetHome={() => setCurrentStep(1)}
      />

      {activeFileHash && (
        <WizardStepper
          currentStep={currentStep}
          maxReachedStep={maxReachedStep}
          missingCount={openQuestions.length}
          onSelectStep={(step) => {
            if (step === 6) {
              requestPublishStep();
              return;
            }
            if (step === 4) setStep4InitialTab('review');
            goToStep(step);
          }}
        />
      )}

      <main className="pb-16">
        {currentStep === 1 && (
          <Step1Upload
            savedRecords={savedRecords}
            publishedRecords={publishedRecords}
            activeProfile={activeProfile}
            multiProfileEnabled={activeProfile !== 'strong'}
            activeFileHash={activeFileHash}
            onFreshUpload={handleFreshUpload}
            onLoadCached={handleLoadCached}
            onLoadPublished={handleLoadPublished}
            onDeleteResumeCompletely={handleDeleteResumeCompletely}
            onImportLoadedJson={handleImportLoadedJson}
            onExportLoadedJson={handleExportLoadedJsonFromRecord}
            onOpenFolder={() => {
              setSavedDrawerTab('published');
              setSavedOpen(true);
            }}
          />
        )}

        {currentStep === 2 && (
          <Step2Split
            fileName={fileName}
            pageCount={pageCount}
            usedColumnHeuristic={usedColumnHeuristic}
            blocks={blocks}
            onChangeBlocks={setBlocks}
            onBack={() => goToStep(1)}
            onContinue={() => goToStep(3)}
          />
        )}

        {currentStep === 3 && (
          <Step3Process
            blocks={blocks}
            resumeData={resumeData}
            statuses={statuses}
            isProcessing={isProcessing}
            activeModelLabel={
              settings.mockMode
                ? `${activeProfile !== 'strong' ? `${activeProfile.toUpperCase()} ARCHIVE · ` : ''}Mock LLM mode`
                : settings.processingMode === 'hybrid'
                  ? `${activeProfile !== 'strong' ? `${activeProfile.toUpperCase()} ARCHIVE · ` : ''}Light: ${settings.model || 'llama3.1'} · Strong: ${(settings.strongModel || '').trim() || settings.model || 'llama3.1'}`
                  : `${activeProfile !== 'strong' ? `${activeProfile.toUpperCase()} ARCHIVE · ` : ''}${settings.model || 'llama3.1'}`
            }
            processingMode={settings.processingMode === 'hybrid' ? 'hybrid' : 'light'}
            lightModelName={settings.model || 'llama3.1'}
            strongModelName={(settings.strongModel || '').trim() || settings.model || 'llama3.1'}
            hybridMap={hybridMap}
            isScanningHybrid={isScanningHybrid}
            hybridScanStartedAt={hybridScanStartedAt}
            hybridScanProgress={hybridScanProgress}
            hybridScanError={hybridScanError}
            phase2Tier={phase2Tier}
            keepStrongForExpProj={keepStrongForExpProj}
            sectionVariants={sectionVariants}
            onChangePhase2Tier={setPhase2Tier}
            onChangeKeepStrongForExpProj={setKeepStrongForExpProj}
            onRunHybridScan={handleRunHybridScan}
            onCancelHybridScan={handleCancelHybridScan}
            onCompareSectionVariants={(key) => setCompareVariantSection(key)}
            onApplySectionVariant={handleApplySectionVariant}
            onRunAll={handleRunAll}
            onRunFailed={handleRunFailed}
            onRunSection={(key) => {
              if (!isProcessing) runSectionsSequential([key]);
            }}
            onCancelSection={handleCancelSection}
            onCancelAll={handleCancelAllProcessing}
            onOpenSettings={() => setSettingsOpen(true)}
            onBack={() => goToStep(2)}
            onContinue={() => {
              setStep4InitialTab('review');
              goToStep(4);
            }}
          />
        )}

        {currentStep === 4 && (
          <Step4Review
            blocks={blocks}
            resumeData={resumeData}
            questions={missingQuestions}
            skippedQuestionIds={skippedQuestionIds}
            initialTab={step4InitialTab}
            reprocessingSection={reprocessingSection}
            onUpdateResume={handleUpdateResume}
            onAnswerQuestion={handleAnswerQuestion}
            onSkipQuestion={(id) =>
              setSkippedQuestionIds((prev) =>
                prev.includes(id) ? prev : [...prev, id]
              )
            }
            onRestoreSkipped={() => setSkippedQuestionIds([])}
            onReprocessSection={handleReprocessFromReview}
            onCancelReprocess={handleCancelSection}
            onScanProjects={handleScanDocumentForProjects}
            onSaveLoadedJson={handleExportCurrentLoadedJson}
            onBack={() => goToStep(3)}
            onContinue={() => goToStep(5)}
          />
        )}

        {currentStep === 5 && (
          <Step5Template
            resumeData={resumeData}
            selectedTemplate={selectedTemplate}
            layout={layout}
            openQuestions={openQuestions}
            skippedGapCount={skippedInCurrentCount}
            onSelectTemplate={handleSelectTemplate}
            onChangeLayout={setLayout}
            onUpdateResume={(next) => setResumeData(next)}
            onScanProjects={handleScanDocumentForProjects}
            onResetLayout={() =>
              setLayout(getDefaultLayoutForTemplate(selectedTemplate))
            }
            onAnswerMissingClick={revisitAllGaps}
            onBack={() => goToStep(4)}
            onContinue={requestPublishStep}
          />
        )}

        {currentStep === 6 && (
          <Step6Export
            resumeData={resumeData}
            selectedTemplate={selectedTemplate}
            layout={layout}
            openGapCount={openQuestions.length}
            skippedGapCount={skippedInCurrentCount}
            latestPublishedVersion={latestVersionForCurrent}
            totalPublishedCount={publishedRecords.length}
            onPublishVersion={handlePublishVersion}
            onOpenFolder={() => {
              setSavedDrawerTab('published');
              setSavedOpen(true);
            }}
            onReviewGaps={revisitAllGaps}
            onBack={() => goToStep(5)}
            onChangeLayout={setLayout}
            onUpdateResume={setResumeData}
          />
        )}
      </main>

      <PrePublishGapModal
        open={showPrePublishGate}
        questions={missingQuestions}
        skippedQuestionIds={skippedQuestionIds}
        onClose={() => setShowPrePublishGate(false)}
        onReviewGaps={revisitAllGaps}
        onContinueAnyway={() => {
          setShowPrePublishGate(false);
          goToStep(6);
        }}
      />

      <SettingsModal
        open={settingsOpen}
        settings={settings}
        activeProfile={activeProfile}
        storageInfo={storageInfo}
        onSelectWorkspace={(pid) => switchProfileWorkspace(pid, true)}
        onOpenCompare={() => setCompareOpen(true)}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveSettings}
      />

      <CompareSectionVariantsModal
        open={Boolean(compareVariantSection)}
        sectionKey={compareVariantSection}
        lightVariant={
          compareVariantSection
            ? sectionVariants[compareVariantSection]?.light
            : undefined
        }
        strongVariant={
          compareVariantSection
            ? sectionVariants[compareVariantSection]?.strong
            : undefined
        }
        activeTier={
          compareVariantSection
            ? (() => {
                const pair = sectionVariants[compareVariantSection];
                if (!pair) return null;
                const currentJson = JSON.stringify(resumeData[compareVariantSection]);
                if (pair.strong && JSON.stringify(pair.strong.data) === currentJson) {
                  return 'strong';
                }
                if (pair.light && JSON.stringify(pair.light.data) === currentJson) {
                  return 'light';
                }
                return null;
              })()
            : null
        }
        onClose={() => setCompareVariantSection(null)}
        onChooseVariant={handleApplySectionVariant}
      />

      <CompareProfilesModal
        open={compareOpen}
        activeProfile={activeProfile}
        onClose={() => setCompareOpen(false)}
        onProfileDataUpdated={(profileId, updatedRecord) => {
          if (profileId !== activeProfile) return;
          if (persistTimerRef.current) {
            window.clearTimeout(persistTimerRef.current);
            persistTimerRef.current = null;
          }
          if (activeFileHash && activeFileHash === updatedRecord.fileHash) {
            // Update only data & edited markers; keep selectedTemplate, layout, and step unchanged.
            setResumeData(structuredClone(updatedRecord.resumeData));
            setEditedSections([...(updatedRecord.editedSections || [])]);
          }
          refreshSavedList(profileId);
        }}
        onProfileDataReverted={(profileId, targetFileHash, restoredRecord) => {
          if (profileId !== activeProfile) return;
          if (persistTimerRef.current) {
            window.clearTimeout(persistTimerRef.current);
            persistTimerRef.current = null;
          }
          if (activeFileHash && activeFileHash === targetFileHash) {
            if (restoredRecord) {
              setResumeData(structuredClone(restoredRecord.resumeData));
              setEditedSections([...(restoredRecord.editedSections || [])]);
            } else {
              const pub = publishedRecords.find((r) => r.sourceHash === targetFileHash);
              if (pub) {
                setResumeData(structuredClone(pub.resumeData));
                setEditedSections([]);
              }
            }
          }
          refreshSavedList(profileId);
        }}
      />

      <SavedResumesDrawer
        key={`${savedOpen}-${savedDrawerTab}`}
        open={savedOpen}
        initialTab={savedDrawerTab}
        records={savedRecords}
        publishedRecords={publishedRecords}
        activeFileHash={activeFileHash}
        onClose={() => setSavedOpen(false)}
        onLoad={handleLoadCached}
        onDelete={handleDeleteSaved}
        onClearAll={handleClearAllSaved}
        onLoadPublished={handleLoadPublished}
        onDeletePublished={handleDeletePublished}
        onClearPublished={handleClearPublished}
      />
    </div>
  );
}
