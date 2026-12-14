import React, { useMemo, useState } from 'react';
import { FEATURE_DEFINITIONS } from '../ml/featureExtractor';
import { buildFeatureHistogram } from '../ml/statistics';
import {
  EnrichedDatasetRecord,
  FeatureComparisonStat,
  FeatureKey,
} from '../ml/types';

interface FeatureAnalysisViewProps {
  records: EnrichedDatasetRecord[];
  featureStats: FeatureComparisonStat[];
}

const CORE_FOUR_KEYS: FeatureKey[] = [
  'urlLength',
  'specialCharCount',
  'hasIpAddress',
  'domainAgeDays',
];

function formatStat(val: number, unit: string, isBinary: boolean): string {
  if (isBinary) return `${(val * 100).toFixed(1)}%`;
  if (unit === 'ratio') return `${(val * 100).toFixed(1)}%`;
  if (unit === 'bits') return `${val.toFixed(2)} bits`;
  if (unit === 'days') return `${Math.round(val).toLocaleString()} d`;
  return val.toFixed(1);
}

export const FeatureAnalysisView: React.FC<FeatureAnalysisViewProps> = ({
  records,
  featureStats,
}) => {
  const [selectedKey, setSelectedKey] = useState<FeatureKey>('urlLength');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [sortBy, setSortBy] = useState<'separation' | 'name'>('separation');

  const safeCount = useMemo(() => records.filter((r) => r.label === 0).length, [records]);
  const phishCount = records.length - safeCount;

  const coreFourStats = useMemo(
    () => CORE_FOUR_KEYS.map((k) => featureStats.find((s) => s.key === k)!).filter(Boolean),
    [featureStats]
  );

  const selectedDef = useMemo(
    () => FEATURE_DEFINITIONS.find((f) => f.key === selectedKey) ?? FEATURE_DEFINITIONS[0],
    [selectedKey]
  );

  const selectedStat = useMemo(
    () => featureStats.find((s) => s.key === selectedKey) ?? featureStats[0],
    [featureStats, selectedKey]
  );

  const histogram = useMemo(
    () => buildFeatureHistogram(records, selectedKey, 7),
    [records, selectedKey]
  );

  const maxPct = useMemo(
    () => Math.max(20, ...histogram.flatMap((b) => [b.safePct, b.phishingPct])),
    [histogram]
  );

  const filteredStats = useMemo(() => {
    const list =
      categoryFilter === 'All'
        ? [...featureStats]
        : featureStats.filter((s) => s.category === categoryFilter);
    if (sortBy === 'separation') {
      list.sort((a, b) => b.separationScore - a.separationScore);
    } else {
      list.sort((a, b) => a.label.localeCompare(b.label));
    }
    return list;
  }, [featureStats, categoryFilter, sortBy]);

  const categories = ['All', 'Length & Structure', 'Special Characters', 'Host & Domain', 'Lexical & Threat'];

  return (
    <div className="space-y-8">
      {/* Intro & Dataset Composition */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 tracking-tight">
            Comparative Feature Study: Phishing vs. Safe URLs
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Statistical comparison of URL length, special characters, IP literals, domain age, and lexical signals across{' '}
            <span className="font-mono tabular-nums font-medium text-slate-800">{records.length}</span> labeled links ({safeCount} safe · {phishCount} phishing).
          </p>
        </div>
      </div>

      {/* Core 4 Features Highlighted in Brief */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {coreFourStats.map((stat) => {
          const isSelected = stat.key === selectedKey;
          return (
            <button
              key={stat.key}
              type="button"
              onClick={() => setSelectedKey(stat.key)}
              className={`text-left p-5 rounded-lg border transition-colors cursor-pointer bg-white ${
                isSelected
                  ? 'border-blue-600 ring-1 ring-blue-600'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900">{stat.label}</span>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  d = {stat.separationScore.toFixed(2)}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 pt-3 border-t border-slate-100">
                <div>
                  <div className="text-xs text-slate-500">Safe avg</div>
                  <div className="text-lg font-mono font-semibold tabular-nums text-emerald-700 mt-0.5">
                    {formatStat(stat.safeMean, stat.unit, stat.isBinary)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Phishing avg</div>
                  <div className="text-lg font-mono font-semibold tabular-nums text-red-700 mt-0.5">
                    {formatStat(stat.phishingMean, stat.unit, stat.isBinary)}
                  </div>
                </div>
              </div>
            </button>
          );
        })}
      </section>

      {/* Interactive Distribution Visualizer */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 pb-5 border-b border-slate-100">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span>{selectedDef.category}</span>
              <span aria-hidden="true">·</span>
              <span>Cohen&apos;s d separation: {selectedStat.separationScore.toFixed(2)}</span>
            </div>
            <h3 className="text-lg font-semibold text-slate-900 mt-1">
              {selectedDef.label} Distribution
            </h3>
            <p className="text-sm text-slate-600 mt-1">{selectedDef.description}</p>
          </div>

          <div className="flex items-center gap-5 text-xs shrink-0 pt-1">
            <span className="flex items-center gap-2 text-slate-700 font-medium">
              <span className="w-3 h-3 rounded-xs bg-emerald-600 inline-block" aria-hidden="true" />
              Safe URLs ({safeCount})
            </span>
            <span className="flex items-center gap-2 text-slate-700 font-medium">
              <span className="w-3 h-3 rounded-xs bg-red-600 inline-block" aria-hidden="true" />
              Phishing URLs ({phishCount})
            </span>
          </div>
        </div>

        {/* Grouped SVG Histogram */}
        <div className="mt-6">
          <div className="w-full overflow-x-auto">
            <svg
              viewBox="0 0 760 250"
              className="w-full min-w-[540px] h-64"
              role="img"
              aria-label={`Distribution chart comparing Safe and Phishing URLs for ${selectedDef.label}`}
            >
              {/* Horizontal gridlines */}
              {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                const y = 205 - frac * 175;
                const labelVal = Math.round(frac * maxPct);
                return (
                  <g key={frac}>
                    <line
                      x1="46"
                      y1={y}
                      x2="744"
                      y2={y}
                      stroke="#e2e8f0"
                      strokeDasharray={frac === 0 ? undefined : '3 3'}
                    />
                    <text
                      x="38"
                      y={y + 4}
                      textAnchor="end"
                      className="fill-slate-400 text-[11px] font-mono"
                    >
                      {labelVal}%
                    </text>
                  </g>
                );
              })}

              {/* Grouped Bars */}
              {histogram.map((bucket, idx) => {
                const plotWidth = 690;
                const groupW = plotWidth / histogram.length;
                const centerX = 50 + idx * groupW + groupW / 2;
                const barW = Math.min(34, groupW * 0.34);

                const safeH = (bucket.safePct / maxPct) * 175;
                const phishH = (bucket.phishingPct / maxPct) * 175;

                return (
                  <g key={bucket.label}>
                    {/* Safe bar */}
                    <rect
                      x={centerX - barW - 2}
                      y={205 - safeH}
                      width={barW}
                      height={Math.max(1, safeH)}
                      rx="2"
                      className="fill-emerald-600"
                    >
                      <title>{`Safe (${bucket.label}): ${bucket.safeCount} URLs (${bucket.safePct.toFixed(1)}%)`}</title>
                    </rect>
                    {bucket.safePct >= 6 && (
                      <text
                        x={centerX - barW / 2 - 2}
                        y={199 - safeH}
                        textAnchor="middle"
                        className="fill-emerald-800 text-[10px] font-mono"
                      >
                        {Math.round(bucket.safePct)}%
                      </text>
                    )}

                    {/* Phishing bar */}
                    <rect
                      x={centerX + 2}
                      y={205 - phishH}
                      width={barW}
                      height={Math.max(1, phishH)}
                      rx="2"
                      className="fill-red-600"
                    >
                      <title>{`Phishing (${bucket.label}): ${bucket.phishingCount} URLs (${bucket.phishingPct.toFixed(1)}%)`}</title>
                    </rect>
                    {bucket.phishingPct >= 6 && (
                      <text
                        x={centerX + barW / 2 + 2}
                        y={199 - phishH}
                        textAnchor="middle"
                        className="fill-red-800 text-[10px] font-mono"
                      >
                        {Math.round(bucket.phishingPct)}%
                      </text>
                    )}

                    {/* X-axis label */}
                    <text
                      x={centerX}
                      y={228}
                      textAnchor="middle"
                      className="fill-slate-600 text-[11px] font-mono"
                    >
                      {bucket.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Summary Quartiles for Selected Feature */}
          <div className="mt-5 pt-4 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            <div>
              <div className="text-slate-500">Safe Mean / Median</div>
              <div className="font-mono tabular-nums font-semibold text-emerald-700 mt-0.5">
                {formatStat(selectedStat.safeMean, selectedStat.unit, selectedStat.isBinary)} /{' '}
                {formatStat(selectedStat.safeMedian, selectedStat.unit, selectedStat.isBinary)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Phishing Mean / Median</div>
              <div className="font-mono tabular-nums font-semibold text-red-700 mt-0.5">
                {formatStat(selectedStat.phishingMean, selectedStat.unit, selectedStat.isBinary)} /{' '}
                {formatStat(selectedStat.phishingMedian, selectedStat.unit, selectedStat.isBinary)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">90th Percentile (Safe vs Phish)</div>
              <div className="font-mono tabular-nums text-slate-800 mt-0.5">
                {formatStat(selectedStat.safeP90, selectedStat.unit, selectedStat.isBinary)} vs{' '}
                {formatStat(selectedStat.phishingP90, selectedStat.unit, selectedStat.isBinary)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Class Separation (Cohen&apos;s d)</div>
              <div className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                {selectedStat.separationScore.toFixed(2)}{' '}
                <span className="font-sans font-normal text-slate-500">
                  ({selectedStat.separationScore >= 0.8
                    ? 'Large effect'
                    : selectedStat.separationScore >= 0.5
                      ? 'Medium effect'
                      : 'Moderate signal'})
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Complete 18-Feature Comparative Statistics Table */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5">
          <div>
            <h3 className="text-lg font-semibold text-slate-900">
              All 18 Extracted Features — Statistical Comparison
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Click any row to plot its Safe vs. Phishing distribution above.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md overflow-x-auto">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    categoryFilter === cat
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setSortBy((prev) => (prev === 'separation' ? 'name' : 'separation'))}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sort: {sortBy === 'separation' ? 'Highest Separation' : 'Alphabetical'}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 pr-4 font-medium">Feature</th>
                <th className="py-2.5 pr-4 font-medium">Category</th>
                <th className="py-2.5 pr-4 font-medium text-right">Safe Mean</th>
                <th className="py-2.5 pr-4 font-medium text-right">Phishing Mean</th>
                <th className="py-2.5 pr-4 font-medium text-right">Safe Median</th>
                <th className="py-2.5 pr-4 font-medium text-right">Phishing Median</th>
                <th className="py-2.5 font-medium text-right">Cohen&apos;s d</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredStats.map((stat) => {
                const active = stat.key === selectedKey;
                return (
                  <tr
                    key={stat.key}
                    onClick={() => setSelectedKey(stat.key)}
                    className={`cursor-pointer transition-colors ${
                      active ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-2.5 pr-4 font-medium text-slate-900 whitespace-nowrap">
                      {stat.label}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-500 whitespace-nowrap">
                      {stat.category}
                    </td>
                    <td className="py-2.5 pr-4 font-mono tabular-nums text-right text-emerald-700 whitespace-nowrap">
                      {formatStat(stat.safeMean, stat.unit, stat.isBinary)}
                    </td>
                    <td className="py-2.5 pr-4 font-mono tabular-nums text-right text-red-700 whitespace-nowrap">
                      {formatStat(stat.phishingMean, stat.unit, stat.isBinary)}
                    </td>
                    <td className="py-2.5 pr-4 font-mono tabular-nums text-right text-slate-600 whitespace-nowrap">
                      {formatStat(stat.safeMedian, stat.unit, stat.isBinary)}
                    </td>
                    <td className="py-2.5 pr-4 font-mono tabular-nums text-right text-slate-600 whitespace-nowrap">
                      {formatStat(stat.phishingMedian, stat.unit, stat.isBinary)}
                    </td>
                    <td className="py-2.5 font-mono tabular-nums text-right font-semibold text-slate-900 whitespace-nowrap">
                      {stat.separationScore.toFixed(2)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
