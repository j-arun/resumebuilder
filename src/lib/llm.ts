import {
  SECTION_SCHEMAS,
  type LLMSettings,
  type ResumeData,
  type SectionKey,
} from '@/src/types/resume';
import {
  BASE_SYSTEM_PROMPT,
  buildRetryUserPrompt,
  buildSectionUserPrompt,
} from '@/src/lib/prompts';
import { getMockSectionResult } from '@/src/lib/mockData';

function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

function buildHeaders(settings: LLMSettings): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (settings.apiKey.trim()) {
    headers['Authorization'] = `Bearer ${settings.apiKey.trim()}`;
  }
  return headers;
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    return fenceMatch[1].trim();
  }
  // Extract outermost JSON object if local model added lead/trail prose
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

export interface ConnectionTestResult {
  ok: boolean;
  message: string;
  models: string[];
  latencyMs?: number;
}

export async function fetchLocalModels(
  settings: LLMSettings
): Promise<string[]> {
  const baseUrl = normalizeBaseUrl(settings.baseUrl);
  const res = await fetch(`${baseUrl}/models`, {
    method: 'GET',
    headers: buildHeaders(settings),
  });
  if (!res.ok) {
    throw new Error(`Endpoint returned HTTP ${res.status} (${res.statusText})`);
  }
  const data = await res.json();
  if (Array.isArray(data?.data)) {
    return data.data
      .map((m: { id?: string }) => m.id)
      .filter((id: unknown): id is string => typeof id === 'string');
  }
  return [];
}

export async function testLocalConnection(
  settings: LLMSettings
): Promise<ConnectionTestResult> {
  if (settings.mockMode) {
    return {
      ok: true,
      message: 'Mock LLM mode is active — no network call required.',
      models: ['mock-deterministic-v1'],
      latencyMs: 0,
    };
  }

  const baseUrl = normalizeBaseUrl(settings.baseUrl);
  const model = settings.model.trim();
  if (!model) {
    return {
      ok: false,
      message: 'Please enter or select a model name before testing.',
      models: [],
    };
  }

  let models: string[] = [];
  try {
    models = await fetchLocalModels(settings);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      message: `Could not reach ${baseUrl} (${detail}). Ensure Ollama is running with CORS enabled (OLLAMA_ORIGINS="*") or turn on Mock LLM mode.`,
      models: [],
    };
  }

  if (models.length > 0) {
    const exactMatch = models.some(
      (m) => m === model || m === `${model}:latest`
    );
    const prefixMatch = models.find((m) => m.startsWith(`${model}:`));
    if (!exactMatch && !prefixMatch) {
      const suggestions = models.slice(0, 6).join(', ');
      return {
        ok: false,
        message: `Model "${model}" was not found at ${baseUrl}. Available models: ${suggestions}${models.length > 6 ? '…' : ''}. Select one from the list above and test again.`,
        models,
      };
    }
  }

  // Send a minimal live completion probe against the exact selected model
  const started = performance.now();
  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: buildHeaders(settings),
      body: JSON.stringify({
        model,
        temperature: 0,
        max_tokens: 8,
        messages: [
          { role: 'system', content: 'Reply with OK.' },
          { role: 'user', content: 'Test' },
        ],
      }),
    });
    const latencyMs = Math.max(1, Math.round(performance.now() - started));
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return {
        ok: false,
        message: `Model "${model}" test failed (HTTP ${res.status}): ${errText.slice(0, 220) || res.statusText}`,
        models,
        latencyMs,
      };
    }
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim()) {
      return {
        ok: false,
        message: `Model "${model}" responded with empty output. Check your server logs or try another model.`,
        models,
        latencyMs,
      };
    }
    return {
      ok: true,
      message: `Verified "${model}" at ${baseUrl} (${latencyMs} ms). Click Save & Use to apply it for processing.`,
      models,
      latencyMs,
    };
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      message: `Test call to model "${model}" failed: ${detail}`,
      models,
    };
  }
}

async function callChatCompletion(
  settings: LLMSettings,
  systemPrompt: string,
  userPrompt: string,
  useJsonFormat: boolean
): Promise<string> {
  const baseUrl = normalizeBaseUrl(settings.baseUrl);
  const payload: Record<string, unknown> = {
    model: settings.model.trim() || 'llama3.1',
    temperature: 0.1,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
  };

  if (useJsonFormat) {
    payload.response_format = { type: 'json_object' };
  }

  let res: Response;
  try {
    res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: buildHeaders(settings),
      body: JSON.stringify(payload),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Network/CORS error contacting ${baseUrl}: ${msg}. Verify your local Ollama server is running and allows browser origin requests, or enable Mock LLM mode in Settings.`
    );
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    // Fallback if endpoint does not support response_format
    if (useJsonFormat && res.status === 400 && /response_format|json_object/i.test(errText)) {
      return callChatCompletion(settings, systemPrompt, userPrompt, false);
    }
    throw new Error(
      `LLM endpoint error (HTTP ${res.status}): ${errText.slice(0, 220) || res.statusText}`
    );
  }

  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) {
    throw new Error('LLM returned an empty completion.');
  }
  return content;
}

export interface ProcessSectionOutcome<K extends SectionKey> {
  data: ResumeData[K];
  attempts: number;
  rawResponse: string;
}

/**
 * Deduplicates skills across all groups (case-insensitive) as a strict
 * post-validation safety guarantee on top of the LLM prompt.
 */
function deduplicateSkills(data: ResumeData['skills']): ResumeData['skills'] {
  const seen = new Set<string>();
  const groups = data.groups
    .map((group) => {
      const uniqueItems: string[] = [];
      for (const item of group.items) {
        const key = item.trim().toLowerCase();
        if (key && !seen.has(key)) {
          seen.add(key);
          uniqueItems.push(item.trim());
        }
      }
      return {
        category: group.category.trim(),
        items: uniqueItems,
      };
    })
    .filter((g) => g.items.length > 0);

  return { groups };
}

export async function processSectionWithLLM<K extends SectionKey>(
  sectionKey: K,
  sectionText: string,
  settings: LLMSettings,
  onAttempt?: (attempt: number, status: 'running' | 'retrying') => void
): Promise<ProcessSectionOutcome<K>> {
  const schema = SECTION_SCHEMAS[sectionKey];

  // If section has no source text at all, return empty valid object without hallucinating
  if (!sectionText.trim() && !settings.mockMode) {
    const emptyParsed = schema.parse(
      sectionKey === 'contact'
        ? {}
        : sectionKey === 'summary'
          ? { text: null }
          : sectionKey === 'skills'
            ? { groups: [] }
            : { items: [] }
    ) as ResumeData[K];
    return {
      data: emptyParsed,
      attempts: 1,
      rawResponse: JSON.stringify(emptyParsed, null, 2),
    };
  }

  // Mock LLM mode (deterministic local dummy data for testing the full wizard)
  if (settings.mockMode) {
    onAttempt?.(1, 'running');
    await new Promise((resolve) => setTimeout(resolve, 260));
    const mockRaw = getMockSectionResult(sectionKey);
    const parsed = schema.parse(mockRaw) as ResumeData[K];
    const finalized =
      sectionKey === 'skills'
        ? (deduplicateSkills(parsed as ResumeData['skills']) as ResumeData[K])
        : parsed;
    return {
      data: finalized,
      attempts: 1,
      rawResponse: JSON.stringify(finalized, null, 2),
    };
  }

  // Attempt 1
  onAttempt?.(1, 'running');
  const firstPrompt = buildSectionUserPrompt(sectionKey, sectionText);
  let lastRaw = await callChatCompletion(
    settings,
    BASE_SYSTEM_PROMPT,
    firstPrompt,
    true
  );

  let validationError = '';
  try {
    const candidate = JSON.parse(stripJsonFences(lastRaw));
    const validated = schema.parse(candidate) as ResumeData[K];
    const finalized =
      sectionKey === 'skills'
        ? (deduplicateSkills(validated as ResumeData['skills']) as ResumeData[K])
        : validated;
    return { data: finalized, attempts: 1, rawResponse: lastRaw };
  } catch (err) {
    validationError =
      err instanceof Error ? err.message : 'Invalid JSON or schema mismatch';
  }

  // Attempt 2 (Retry once with exact validation error)
  onAttempt?.(2, 'retrying');
  const retryPrompt = buildRetryUserPrompt(
    sectionKey,
    sectionText,
    lastRaw,
    validationError
  );
  lastRaw = await callChatCompletion(
    settings,
    BASE_SYSTEM_PROMPT,
    retryPrompt,
    true
  );

  try {
    const candidate = JSON.parse(stripJsonFences(lastRaw));
    const validated = schema.parse(candidate) as ResumeData[K];
    const finalized =
      sectionKey === 'skills'
        ? (deduplicateSkills(validated as ResumeData['skills']) as ResumeData[K])
        : validated;
    return { data: finalized, attempts: 2, rawResponse: lastRaw };
  } catch (err) {
    const finalErr =
      err instanceof Error ? err.message : 'Invalid JSON on retry';
    throw new Error(
      `Failed Zod/JSON validation after 2 attempts for "${sectionKey}": ${finalErr}`
    );
  }
}
