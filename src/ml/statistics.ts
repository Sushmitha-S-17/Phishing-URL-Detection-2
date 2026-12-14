import { FEATURE_DEFINITIONS } from './featureExtractor';
import { EnrichedDatasetRecord, FeatureComparisonStat, FeatureKey } from './types';

function mean(values: number[]): number {
  if (!values.length) return 0;
  let sum = 0;
  for (let i = 0; i < values.length; i++) sum += values[i];
  return sum / values.length;
}

function stdDev(values: number[], avg: number): number {
  if (values.length < 2) return 0;
  let sumSq = 0;
  for (let i = 0; i < values.length; i++) {
    const d = values[i] - avg;
    sumSq += d * d;
  }
  return Math.sqrt(sumSq / values.length);
}

function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

export function computeFeatureComparisons(
  records: EnrichedDatasetRecord[]
): FeatureComparisonStat[] {
  const safeRecords = records.filter((r) => r.label === 0);
  const phishingRecords = records.filter((r) => r.label === 1);

  return FEATURE_DEFINITIONS.map((def) => {
    const safeVals = safeRecords.map((r) => r.analysis.features[def.key]);
    const phishVals = phishingRecords.map((r) => r.analysis.features[def.key]);

    const safeSorted = [...safeVals].sort((a, b) => a - b);
    const phishSorted = [...phishVals].sort((a, b) => a - b);

    const safeMean = mean(safeVals);
    const phishingMean = mean(phishVals);
    const safeStd = stdDev(safeVals, safeMean);
    const phishingStd = stdDev(phishVals, phishingMean);

    const pooledStd = Math.sqrt((safeStd * safeStd + phishingStd * phishingStd) / 2);
    const cohensD = pooledStd > 1e-6 ? Math.abs(phishingMean - safeMean) / pooledStd : 0;

    return {
      key: def.key,
      label: def.label,
      shortLabel: def.shortLabel,
      category: def.category,
      unit: def.unit,
      isBinary: def.isBinary,
      safeMean,
      phishingMean,
      safeMedian: percentile(safeSorted, 0.5),
      phishingMedian: percentile(phishSorted, 0.5),
      safeStd,
      phishingStd,
      safeP90: percentile(safeSorted, 0.9),
      phishingP90: percentile(phishSorted, 0.9),
      separationScore: Number(cohensD.toFixed(2)),
    };
  });
}

export interface HistogramBucket {
  label: string;
  min: number;
  max: number;
  safeCount: number;
  phishingCount: number;
  safePct: number;
  phishingPct: number;
}

export function buildFeatureHistogram(
  records: EnrichedDatasetRecord[],
  key: FeatureKey,
  bucketCount = 8
): HistogramBucket[] {
  const def = FEATURE_DEFINITIONS.find((f) => f.key === key);
  const safeRecords = records.filter((r) => r.label === 0);
  const phishRecords = records.filter((r) => r.label === 1);
  const safeTotal = Math.max(1, safeRecords.length);
  const phishTotal = Math.max(1, phishRecords.length);

  if (def?.isBinary) {
    const safeZero = safeRecords.filter((r) => r.analysis.features[key] === 0).length;
    const safeOne = safeRecords.length - safeZero;
    const phishZero = phishRecords.filter((r) => r.analysis.features[key] === 0).length;
    const phishOne = phishRecords.length - phishZero;

    return [
      {
        label: 'Absent (0)',
        min: 0,
        max: 0,
        safeCount: safeZero,
        phishingCount: phishZero,
        safePct: (safeZero / safeTotal) * 100,
        phishingPct: (phishZero / phishTotal) * 100,
      },
      {
        label: 'Present (1)',
        min: 1,
        max: 1,
        safeCount: safeOne,
        phishingCount: phishOne,
        safePct: (safeOne / safeTotal) * 100,
        phishingPct: (phishOne / phishTotal) * 100,
      },
    ];
  }

  // Domain age uses intuitive cybersecurity age brackets instead of raw linear bins
  if (key === 'domainAgeDays') {
    const brackets: Array<{ label: string; min: number; max: number }> = [
      { label: '0d (IP)', min: 0, max: 0 },
      { label: '1–30d', min: 1, max: 30 },
      { label: '31–180d', min: 31, max: 180 },
      { label: '181–365d', min: 181, max: 365 },
      { label: '1–5 yrs', min: 366, max: 1825 },
      { label: '5–15 yrs', min: 1826, max: 5475 },
      { label: '15+ yrs', min: 5476, max: Infinity },
    ];
    return brackets.map((b) => {
      const safeCount = safeRecords.filter((r) => {
        const v = r.analysis.features[key];
        return v >= b.min && v <= b.max;
      }).length;
      const phishingCount = phishRecords.filter((r) => {
        const v = r.analysis.features[key];
        return v >= b.min && v <= b.max;
      }).length;
      return {
        label: b.label,
        min: b.min,
        max: b.max,
        safeCount,
        phishingCount,
        safePct: (safeCount / safeTotal) * 100,
        phishingPct: (phishingCount / phishTotal) * 100,
      };
    });
  }

  const allVals = records.map((r) => r.analysis.features[key]);
  const minVal = Math.min(...allVals);
  const maxVal = Math.max(...allVals);

  if (maxVal - minVal < 1e-6) {
    return [
      {
        label: String(minVal),
        min: minVal,
        max: maxVal,
        safeCount: safeRecords.length,
        phishingCount: phishRecords.length,
        safePct: 100,
        phishingPct: 100,
      },
    ];
  }

  const step = (maxVal - minVal) / bucketCount;
  const buckets: HistogramBucket[] = [];

  for (let i = 0; i < bucketCount; i++) {
    const lo = minVal + i * step;
    const hi = i === bucketCount - 1 ? maxVal + 1e-9 : minVal + (i + 1) * step;
    const safeCount = safeRecords.filter((r) => {
      const v = r.analysis.features[key];
      return v >= lo && v < hi;
    }).length;
    const phishingCount = phishRecords.filter((r) => {
      const v = r.analysis.features[key];
      return v >= lo && v < hi;
    }).length;

    const fmt = (n: number) => (step < 1 ? n.toFixed(2) : String(Math.round(n)));
    buckets.push({
      label: `${fmt(lo)}–${fmt(i === bucketCount - 1 ? maxVal : hi)}`,
      min: lo,
      max: hi,
      safeCount,
      phishingCount,
      safePct: (safeCount / safeTotal) * 100,
      phishingPct: (phishingCount / phishTotal) * 100,
    });
  }

  return buckets;
}
