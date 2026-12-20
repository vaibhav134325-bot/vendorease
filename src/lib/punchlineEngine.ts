import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import {
  INITIAL_HINDI_PUNCHLINES,
  hashNormalizedPunchline,
  normalizePunchlineText,
} from '../data/hindiPunchlines';
import { PunchlineCategory, PunchlineDocument } from '../types/vendorease';
import {
  ALL_PUNCHLINE_CATEGORIES,
  CandidatePunchline,
  generateFallbackHindiPunchlines,
  getReadOnlyLegacyPunchline,
  pickUnusedCandidate,
} from './punchlineCore';

export type { CandidatePunchline };
export {
  generateFallbackHindiPunchlines,
  getReadOnlyLegacyPunchline,
  pickUnusedCandidate,
};

const ALL_CATEGORIES = ALL_PUNCHLINE_CATEGORIES;

/**
 * Calls server-side Gemini endpoint (/api/punchlines/generate) with short timeout so checkout
 * never stalls if network or Gemini API is unavailable.
 */
export async function fetchAiPunchlinesFromServer(
  count: number,
  excludeNormalized: string[] = [],
  categories?: PunchlineCategory[]
): Promise<Array<{ text: string; category: PunchlineCategory; normalizedText: string }>> {
  try {
    if (typeof fetch === 'undefined') return [];
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const idToken = await auth.currentUser?.getIdToken().catch(() => '');
      const resp = await fetch('/api/punchlines/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        },
        body: JSON.stringify({
          count: Math.min(40, Math.max(5, count)),
          excludeNormalized: excludeNormalized.slice(-150),
          categories,
        }),
        signal: controller.signal,
      });
      if (!resp.ok) return [];
      const data = (await resp.json()) as {
        lines?: Array<{ text?: string; category?: PunchlineCategory }>;
      };
      if (!Array.isArray(data.lines)) return [];

      const excludeSet = new Set(excludeNormalized);
      const validCats = new Set<PunchlineCategory>(ALL_CATEGORIES);
      const cleaned: Array<{
        text: string;
        category: PunchlineCategory;
        normalizedText: string;
      }> = [];

      for (const item of data.lines) {
        const text = typeof item?.text === 'string' ? item.text.trim().slice(0, 220) : '';
        if (text.length < 6) continue;
        const normalizedText = normalizePunchlineText(text);
        if (!normalizedText || excludeSet.has(normalizedText)) continue;
        excludeSet.add(normalizedText);
        const category =
          item.category && validCats.has(item.category) ? item.category : 'food_humor';
        cleaned.push({ text, category, normalizedText });
      }
      return cleaned;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return [];
  }
}

/**
 * Prepares candidate punchlines for an atomic Firestore checkout transaction.
 * Priority:
 *  1) Unused docs from `/restaurants/{restaurantId}/punchlines`
 *  2) Curated 550+ seed lines whose `punchlineClaims/{hash}` is unclaimed
 *  3) Server Gemini AI lines (when online & key available)
 *  4) Deterministic original Hindi synthesis engine
 */
export async function prepareCheckoutPunchlineCandidates(
  restaurantId: string,
  extraExcludeNormalized?: Set<string>
): Promise<CandidatePunchline[]> {
  const candidates: CandidatePunchline[] = [];
  const exclude = new Set<string>(extraExcludeNormalized);

  try {
    const unusedSnap = await getDocs(
      query(
        collection(db, 'restaurants', restaurantId, 'punchlines'),
        where('status', '==', 'unused'),
        limit(20)
      )
    );
    for (const d of unusedSnap.docs) {
      const data = d.data();
      const text = String(data.text ?? '').trim();
      const normalizedText = String(data.normalizedText ?? normalizePunchlineText(text));
      if (!text || !normalizedText || exclude.has(normalizedText)) continue;
      candidates.push({
        id: d.id,
        text,
        normalizedText,
        category: (data.category as PunchlineCategory) || 'food_humor',
        source: (data.source as PunchlineDocument['source']) || 'curated',
        fromFirestoreDoc: true,
      });
    }
  } catch {
    // Proceed cleanly to curated/AI/engine fallback if unused docs query fails or is empty
  }

  // Shuffle curated lines for variety as fallback backups inside transaction
  const startOffset = Math.floor(Math.random() * INITIAL_HINDI_PUNCHLINES.length);
  const curatedBackups: CandidatePunchline[] = [];
  for (let i = 0; i < Math.min(25, INITIAL_HINDI_PUNCHLINES.length); i += 1) {
    const entry =
      INITIAL_HINDI_PUNCHLINES[(startOffset + i * 7) % INITIAL_HINDI_PUNCHLINES.length];
    if (exclude.has(entry.normalizedText)) continue;
    curatedBackups.push({
      id: entry.id,
      text: entry.text,
      normalizedText: entry.normalizedText,
      category: entry.category,
      source: 'curated',
      fromFirestoreDoc: false,
    });
  }

  // Also include deterministic original synthesized lines so even full 550+ exhaustion works offline
  const synthBackups = generateFallbackHindiPunchlines(10, exclude).map((s) => ({
    text: s.text,
    normalizedText: s.normalizedText,
    category: s.category,
    source: 'engine' as const,
    fromFirestoreDoc: false,
  }));

  // Randomize unused Firestore candidates order so consecutive bills don't pick strictly same order
  const shuffledUnused = [...candidates].sort(() => Math.random() - 0.5);

  return [...shuffledUnused, ...curatedBackups, ...synthBackups];
}

/**
 * Safely seeds missing entries from INITIAL_HINDI_PUNCHLINES into `/restaurants/{restaurantId}/punchlines`
 * without ever overwriting existing `used` documents or resetting usage history.
 */
export async function seedMissingCuratedPunchlines(
  restaurantId: string,
  maxToWrite = 120
): Promise<{ added: number; totalCurated: number }> {
  const existingSnap = await getDocs(
    query(collection(db, 'restaurants', restaurantId, 'punchlines'), limit(700))
  );
  const existingIds = new Set<string>();
  const existingNormalized = new Set<string>();
  for (const d of existingSnap.docs) {
    existingIds.add(d.id);
    const norm = String(d.data().normalizedText ?? '').trim();
    if (norm) existingNormalized.add(norm);
  }

  const missing = INITIAL_HINDI_PUNCHLINES.filter(
    (entry) => !existingIds.has(entry.id) && !existingNormalized.has(entry.normalizedText)
  ).slice(0, maxToWrite);

  let added = 0;
  // Firestore batch write limit is 500 ops; chunk cleanly at 100
  for (let i = 0; i < missing.length; i += 100) {
    const chunk = missing.slice(i, i + 100);
    const batch = writeBatch(db);
    for (const item of chunk) {
      const ref = doc(db, 'restaurants', restaurantId, 'punchlines', item.id);
      batch.set(ref, {
        restaurantId,
        text: item.text,
        normalizedText: item.normalizedText,
        category: item.category,
        status: 'unused',
        source: 'curated',
        createdAt: serverTimestamp(),
      });
      added += 1;
    }
    await batch.commit();
  }

  return { added, totalCurated: INITIAL_HINDI_PUNCHLINES.length };
}

/**
 * Replenishes unused Hindi punchlines for a restaurant (Owner action or auto-maintenance).
 * Pulls unused curated entries first; once exhausted, calls Gemini AI (/api/punchlines/generate)
 * and supplements with the original Hindi generator while enforcing normalized deduplication.
 */
export async function replenishPunchlinesPool(
  restaurantId: string,
  opts?: { targetUnused?: number; preferAi?: boolean; batchSize?: number }
): Promise<{ added: number; source: 'curated' | 'ai_generated' | 'engine' }> {
  const targetUnused = opts?.targetUnused ?? 30;
  const batchSize = opts?.batchSize ?? 25;

  const existingSnap = await getDocs(
    query(collection(db, 'restaurants', restaurantId, 'punchlines'), limit(1200))
  );
  const existingIds = new Set<string>();
  const usedOrExistingNormalized = new Set<string>();
  let unusedCount = 0;

  for (const d of existingSnap.docs) {
    existingIds.add(d.id);
    const data = d.data();
    const norm = String(data.normalizedText ?? '').trim();
    if (norm) usedOrExistingNormalized.add(norm);
    if (data.status === 'unused') unusedCount += 1;
  }

  // Also include normalized claims so exhausted/archived claims never re-seed
  try {
    const claimsSnap = await getDocs(
      query(collection(db, 'restaurants', restaurantId, 'punchlineClaims'), limit(1200))
    );
    for (const c of claimsSnap.docs) {
      const norm = String(c.data().normalizedText ?? '').trim();
      if (norm) usedOrExistingNormalized.add(norm);
    }
  } catch {
    // Ignore if claims list fails
  }

  if (unusedCount >= targetUnused && !opts?.preferAi) {
    return { added: 0, source: 'curated' };
  }

  // Try unused curated entries first unless owner explicitly pressed AI generate
  if (!opts?.preferAi) {
    const missingCurated = INITIAL_HINDI_PUNCHLINES.filter(
      (e) => !existingIds.has(e.id) && !usedOrExistingNormalized.has(e.normalizedText)
    ).slice(0, Math.max(batchSize, targetUnused - unusedCount));

    if (missingCurated.length > 0) {
      for (let i = 0; i < missingCurated.length; i += 100) {
        const chunk = missingCurated.slice(i, i + 100);
        const batch = writeBatch(db);
        for (const item of chunk) {
          batch.set(doc(db, 'restaurants', restaurantId, 'punchlines', item.id), {
            restaurantId,
            text: item.text,
            normalizedText: item.normalizedText,
            category: item.category,
            status: 'unused',
            source: 'curated',
            createdAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
      return { added: missingCurated.length, source: 'curated' };
    }
  }

  // Next try Gemini AI server endpoint
  const aiLines = await fetchAiPunchlinesFromServer(
    batchSize,
    Array.from(usedOrExistingNormalized)
  );
  const toSave: Array<{
    id: string;
    text: string;
    normalizedText: string;
    category: PunchlineCategory;
    source: 'ai_generated' | 'engine';
  }> = [];

  for (const line of aiLines) {
    if (usedOrExistingNormalized.has(line.normalizedText)) continue;
    usedOrExistingNormalized.add(line.normalizedText);
    const id = `pl-ai-${Date.now()}-${hashNormalizedPunchline(line.normalizedText).slice(3, 10)}`;
    toSave.push({
      id,
      text: line.text,
      normalizedText: line.normalizedText,
      category: line.category,
      source: 'ai_generated',
    });
  }

  let primarySource: 'ai_generated' | 'engine' = 'ai_generated';
  if (toSave.length < batchSize) {
    if (toSave.length === 0) primarySource = 'engine';
    const remainingNeeded = batchSize - toSave.length;
    const engineLines = generateFallbackHindiPunchlines(
      remainingNeeded,
      usedOrExistingNormalized
    );
    for (const line of engineLines) {
      usedOrExistingNormalized.add(line.normalizedText);
      const id = `pl-eng-${Date.now()}-${hashNormalizedPunchline(line.normalizedText).slice(3, 10)}`;
      toSave.push({
        id,
        text: line.text,
        normalizedText: line.normalizedText,
        category: line.category,
        source: 'engine',
      });
    }
  }

  if (toSave.length > 0) {
    for (let i = 0; i < toSave.length; i += 100) {
      const chunk = toSave.slice(i, i + 100);
      const batch = writeBatch(db);
      for (const item of chunk) {
        batch.set(doc(db, 'restaurants', restaurantId, 'punchlines', item.id), {
          restaurantId,
          text: item.text,
          normalizedText: item.normalizedText,
          category: item.category,
          status: 'unused',
          source: item.source,
          createdAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  }

  return { added: toSave.length, source: primarySource };
}

/**
 * Adds an owner-written custom Hindi punchline while checking normalized duplicate history.
 */
export async function addCustomOwnerPunchline(
  restaurantId: string,
  rawText: string,
  category: PunchlineCategory
): Promise<void> {
  const text = rawText.trim();
  if (text.length < 4 || text.length > 220) {
    throw new Error('Punchline must be between 4 and 220 characters.');
  }
  const normalizedText = normalizePunchlineText(text);
  if (normalizedText.length < 3) {
    throw new Error('Punchline must contain readable Hindi/Latin words.');
  }

  const claimId = hashNormalizedPunchline(normalizedText);
  const claimSnap = await getDoc(
    doc(db, 'restaurants', restaurantId, 'punchlineClaims', claimId)
  );
  if (claimSnap.exists()) {
    throw new Error('This punchline (or a near-duplicate) has already been used on a bill.');
  }

  const existingMatch = await getDocs(
    query(
      collection(db, 'restaurants', restaurantId, 'punchlines'),
      where('normalizedText', '==', normalizedText),
      limit(1)
    )
  );
  if (!existingMatch.empty) {
    throw new Error('This punchline already exists in your VendorEase bill bank.');
  }

  const punchlineId = `pl-own-${Date.now()}-${claimId.slice(3, 9)}`;
  await setDoc(doc(db, 'restaurants', restaurantId, 'punchlines', punchlineId), {
    restaurantId,
    text,
    normalizedText,
    category,
    status: 'unused',
    source: 'owner_custom',
    createdAt: serverTimestamp(),
  });
}
