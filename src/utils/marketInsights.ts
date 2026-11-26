import type { MarketInsightSection } from '../types';

const ALLOWED_AUDIO_MIME_MAP: Record<string, string> = {
  'audio/webm': 'audio/webm',
  'audio/mp4': 'audio/mp4',
  'audio/m4a': 'audio/mp4',
  'audio/x-m4a': 'audio/mp4',
  'audio/mpeg': 'audio/mp3',
  'audio/mp3': 'audio/mp3',
  'audio/wav': 'audio/wav',
  'audio/wave': 'audio/wav',
  'audio/x-wav': 'audio/wav',
  'audio/ogg': 'audio/ogg',
  'audio/flac': 'audio/flac',
  'audio/aac': 'audio/aac',
};

/**
 * Strips codec suffixes (e.g. "audio/webm;codecs=opus") and validates
 * against supported Gemini audio transcription MIME types.
 */
export function normalizeAudioMimeType(rawMime: unknown): string | null {
  if (typeof rawMime !== 'string') return null;
  const base = rawMime.split(';')[0].trim().toLowerCase();
  return ALLOWED_AUDIO_MIME_MAP[base] || null;
}

/**
 * Formats recording duration in whole seconds as M:SS (e.g., 65 -> "1:05").
 */
export function formatRecordingTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

/**
 * Normalizes Gemini audio transcription text by removing outer quotes and
 * converting silence / no-speech placeholders into an empty string.
 */
export function cleanTranscriptOutput(raw: unknown): string {
  let text = String(raw ?? '').trim();
  if (!text) return '';
  if (
    (text.startsWith('"') && text.endsWith('"')) ||
    (text.startsWith("'") && text.endsWith("'"))
  ) {
    text = text.slice(1, -1).trim();
  }
  if (/^[\[\(\s]*\d{1,2}:\d{2}(?::\d{2})?(?:\s*[-–—]\s*\d{1,2}:\d{2}(?::\d{2})?)?[\]\)\s.,]*$/.test(text)) {
    return '';
  }
  const normalized = text.replace(/[\[\]().,!?]/g, '').trim().toLowerCase();
  if (
    !normalized ||
    normalized === 'silence' ||
    normalized === 'no speech' ||
    normalized === 'no speech detected' ||
    normalized === 'inaudible' ||
    normalized === 'empty' ||
    normalized === 'none'
  ) {
    return '';
  }
  return text;
}

function classifyHeading(heading: string): MarketInsightSection['key'] | null {
  const lower = heading.toLowerCase();
  if (lower.includes('trend') || lower.includes('industry') || lower.includes('shift')) {
    return 'trends';
  }
  if (lower.includes('growth') || lower.includes('demand') || lower.includes('job') || lower.includes('hiring')) {
    return 'growth';
  }
  if (lower.includes('timeline') || lower.includes('preparation') || lower.includes('prep') || lower.includes('ready')) {
    return 'timelines';
  }
  return null;
}

const SECTION_TITLES: Record<MarketInsightSection['key'], string> = {
  trends: 'Current Industry Trends',
  growth: 'Entry-Level Job Growth & Demand',
  timelines: 'Average Preparation Timelines',
};

/**
 * Parses Google Search grounded Markdown into 3 consistent Market Insights cards:
 * Industry Trends, Entry-Level Job Growth, and Average Preparation Timelines.
 */
export function parseMarketInsightsMarkdown(rawText: string): MarketInsightSection[] {
  const buckets: Record<MarketInsightSection['key'], { summaryLines: string[]; bullets: string[] }> = {
    trends: { summaryLines: [], bullets: [] },
    growth: { summaryLines: [], bullets: [] },
    timelines: { summaryLines: [], bullets: [] },
  };

  let activeKey: MarketInsightSection['key'] | null = null;
  const lines = String(rawText || '').split(/\r?\n/);

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    // Match Markdown headings (##, ###) or standalone bold section labels (**Industry Trends**)
    const headingMatch =
      trimmed.match(/^#{1,4}\s*(.+)$/) ||
      trimmed.match(/^\d+\.\s*\*\*([^*]+)\*\*:?\s*$/) ||
      trimmed.match(/^\*\*([^*]{4,70})\*\*:?\s*$/);

    if (headingMatch) {
      const detected = classifyHeading(headingMatch[1]);
      if (detected) {
        activeKey = detected;
        continue;
      }
    }

    if (!activeKey) {
      // Check inline bold prefix like "**Industry Trends:** ..."
      const inlineMatch = trimmed.match(/^\*\*([^*]{4,60})\*\*:?\s+(.+)$/);
      if (inlineMatch) {
        const detected = classifyHeading(inlineMatch[1]);
        if (detected) {
          activeKey = detected;
          buckets[activeKey].summaryLines.push(inlineMatch[2].trim());
          continue;
        }
      }
      continue;
    }

    const bulletMatch = trimmed.match(/^(?:[-*•]|\d+\.)\s+(.+)$/);
    if (bulletMatch) {
      buckets[activeKey].bullets.push(bulletMatch[1].trim());
    } else {
      buckets[activeKey].summaryLines.push(trimmed);
    }
  }

  const orderedKeys: MarketInsightSection['key'][] = ['trends', 'growth', 'timelines'];
  const parsed = orderedKeys
    .map((key): MarketInsightSection => {
      const bucket = buckets[key];
      const summary = bucket.summaryLines.join(' ').trim();
      const bullets = bucket.bullets.slice(0, 6);
      return {
        key,
        title: SECTION_TITLES[key],
        summary,
        bullets,
      };
    })
    .filter((sec) => sec.summary.length > 0 || sec.bullets.length > 0);

  if (parsed.length > 0) {
    return parsed;
  }

  // Graceful fallback if the search summary returned unheaded prose
  const cleanProse = String(rawText || '').trim();
  if (!cleanProse) return [];
  return [
    {
      key: 'trends',
      title: 'Current Industry Trends & Outlook',
      summary: cleanProse,
      bullets: [],
    },
  ];
}
