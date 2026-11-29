import type { ThemeId, TriviaQuestion } from '../types/trip';

export interface GeneratedWaypointGuide {
  storyTitle: string;
  storyBody: string;
  funFacts: string[];
  trivia: TriviaQuestion[];
}

export class GeminiWaypointError extends Error {
  code?: string;
  constructor(message: string, code?: string) {
    super(message);
    this.name = 'GeminiWaypointError';
    this.code = code;
  }
}

export async function checkGeminiStatus(): Promise<{ configured: boolean }> {
  try {
    const res = await fetch('/api/gemini/status');
    if (!res.ok) return { configured: false };
    const data = (await res.json()) as { configured?: boolean };
    return { configured: Boolean(data.configured) };
  } catch {
    return { configured: false };
  }
}

export async function generateWaypointStoryAndTrivia(input: {
  name: string;
  address?: string;
  lat?: number;
  lng?: number;
  theme?: ThemeId;
  customLabel?: string;
}): Promise<GeneratedWaypointGuide> {
  const res = await fetch('/api/gemini/waypoint-guide', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });

  const data = (await res.json().catch(() => ({}))) as Partial<GeneratedWaypointGuide> & {
    error?: string;
    code?: string;
  };

  if (!res.ok) {
    throw new GeminiWaypointError(
      data.error || 'Could not generate a story and trivia for this waypoint.',
      data.code
    );
  }

  return {
    storyTitle: data.storyTitle || `Exploring ${input.name}`,
    storyBody:
      data.storyBody ||
      `We are heading to ${input.name}! Look out the window for cool sights along the way.`,
    funFacts: Array.isArray(data.funFacts) ? data.funFacts : [],
    trivia: Array.isArray(data.trivia) ? data.trivia : [],
  };
}

/**
 * Strips markdown code fences (```json ... ```) or surrounding commentary and
 * parses a Gemini-format waypoint story & trivia JSON payload.
 */
export function parseWaypointGuideJson(
  rawText: string,
  fallbackPlaceName = 'this stop'
): Partial<GeneratedWaypointGuide> {
  let cleaned = rawText.trim();
  if (!cleaned) {
    throw new Error('Paste or upload a JSON object first.');
  }

  // Strip ```json ... ``` or ``` ... ``` fences if present
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    cleaned = fenceMatch[1].trim();
  }

  let parsedUnknown: unknown;
  try {
    parsedUnknown = JSON.parse(cleaned);
  } catch {
    // Fallback: extract outermost {...} block if extra prose surrounded the JSON
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      try {
        parsedUnknown = JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
      } catch (innerErr) {
        throw new Error(
          innerErr instanceof Error
            ? `Invalid JSON syntax: ${innerErr.message}`
            : 'Invalid JSON syntax.'
        );
      }
    } else {
      throw new Error('Invalid JSON syntax. Expecting a JSON object starting with { and ending with }.');
    }
  }

  // Unwrap single-element array or wrapper keys if present
  if (Array.isArray(parsedUnknown)) {
    parsedUnknown = parsedUnknown[0];
  }
  if (!parsedUnknown || typeof parsedUnknown !== 'object') {
    throw new Error('JSON must be an object containing storyTitle, storyBody, funFacts, or trivia.');
  }

  let obj = parsedUnknown as Record<string, unknown>;
  if (
    obj.guide &&
    typeof obj.guide === 'object' &&
    !('storyBody' in obj) &&
    !('trivia' in obj)
  ) {
    obj = obj.guide as Record<string, unknown>;
  } else if (
    obj.data &&
    typeof obj.data === 'object' &&
    !('storyBody' in obj) &&
    !('trivia' in obj)
  ) {
    obj = obj.data as Record<string, unknown>;
  }

  const out: Partial<GeneratedWaypointGuide> = {};

  if (typeof obj.storyTitle === 'string' && obj.storyTitle.trim()) {
    out.storyTitle = obj.storyTitle.trim().slice(0, 120);
  }
  if (typeof obj.storyBody === 'string' && obj.storyBody.trim()) {
    out.storyBody = obj.storyBody.trim().slice(0, 1600);
  }

  if (Array.isArray(obj.funFacts)) {
    out.funFacts = obj.funFacts
      .filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
      .map((f) => f.trim().slice(0, 300))
      .slice(0, 10);
  }

  if (Array.isArray(obj.trivia)) {
    const nowStamp = Date.now();
    const mappedTrivia: TriviaQuestion[] = [];
    obj.trivia.forEach((rawItem, idx) => {
      if (!rawItem || typeof rawItem !== 'object') return;
      const item = rawItem as Record<string, unknown>;
      const question =
        typeof item.question === 'string' ? item.question.trim().slice(0, 260) : '';
      const rawOptions = Array.isArray(item.options)
        ? item.options
            .filter((o): o is string => typeof o === 'string' && o.trim().length > 0)
            .map((o) => o.trim().slice(0, 140))
            .slice(0, 6)
        : [];
      if (!question || rawOptions.length < 2) return;

      const parsedIdx = Number(item.correctIndex);
      const safeIdx = Number.isFinite(parsedIdx)
        ? Math.max(0, Math.min(rawOptions.length - 1, Math.round(parsedIdx)))
        : 0;
      const explanation =
        typeof item.explanation === 'string' && item.explanation.trim()
          ? item.explanation.trim().slice(0, 320)
          : 'Great guess!';
      const id =
        typeof item.id === 'string' && item.id.trim()
          ? item.id.trim().slice(0, 64)
          : `trv-${nowStamp}-${idx}`;

      mappedTrivia.push({
        id,
        question,
        options: rawOptions,
        correctIndex: safeIdx,
        explanation,
      });
    });
    out.trivia = mappedTrivia.slice(0, 12);
  }

  const hasAnyValidContent =
    Boolean(out.storyTitle) ||
    Boolean(out.storyBody) ||
    (out.funFacts !== undefined && out.funFacts.length > 0) ||
    (out.trivia !== undefined && out.trivia.length > 0);

  if (!hasAnyValidContent) {
    throw new Error(
      `No valid storyTitle, storyBody, funFacts, or trivia array found for ${fallbackPlaceName}.`
    );
  }

  return out;
}

export function buildManualGeminiPromptForStop(input: {
  name: string;
  address?: string;
  lat?: number;
  lng?: number;
  theme?: ThemeId | string;
  customLabel?: string;
}): string {
  const lines = [
    'Create a kid-friendly destination guide for this road trip waypoint:',
    `Place: ${input.name}`,
    input.address ? `Location/Address: ${input.address}` : '',
    typeof input.lat === 'number' && typeof input.lng === 'number'
      ? `Coordinates: ${input.lat.toFixed(4)}, ${input.lng.toFixed(4)}.`
      : '',
    input.customLabel && input.customLabel.trim() && input.customLabel.trim() !== input.name
      ? `Family nickname for stop: "${input.customLabel.trim()}".`
      : '',
    `Trip visual vibe: ${input.theme || 'family road trip'}.`,
    'Write an exciting 3-5 sentence story for kids ages 4-12 riding in the car, 2-3 accurate fun facts about this place or nearby area, and 3 engaging multiple-choice trivia questions (4 options each) about the location or its history/nature/landmarks.',
    '',
    'Return ONLY valid JSON (no extra commentary) matching this exact schema:',
    JSON.stringify(
      {
        storyTitle: 'Catchy 3 to 7 word storybook title',
        storyBody: 'Engaging 3 to 5 sentence kid-friendly story about this stop.',
        funFacts: ['Short fun fact #1', 'Short fun fact #2'],
        trivia: [
          {
            question: 'Fun multiple-choice question about this stop?',
            options: ['Option A', 'Option B', 'Option C', 'Option D'],
            correctIndex: 0,
            explanation: 'One upbeat sentence explaining why that answer is right.',
          },
        ],
      },
      null,
      2
    ),
  ];
  return lines.filter((l) => l !== '').join('\n');
}

export function formatWaypointGuideAsJson(guide: GeneratedWaypointGuide): string {
  return JSON.stringify(
    {
      storyTitle: guide.storyTitle,
      storyBody: guide.storyBody,
      funFacts: guide.funFacts,
      trivia: guide.trivia.map((q) => ({
        question: q.question,
        options: q.options,
        correctIndex: q.correctIndex,
        explanation: q.explanation,
      })),
    },
    null,
    2
  );
}

