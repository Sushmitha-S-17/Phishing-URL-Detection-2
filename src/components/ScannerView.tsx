import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Globe,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { SAMPLE_SCAN_URLS } from '../ml/dataset';
import { extractUrlFeatures, FEATURE_DEFINITIONS } from '../ml/featureExtractor';
import {
  FeatureComparisonStat,
  ModelType,
  TrainedModelEvaluation,
} from '../ml/types';

interface ScannerViewProps {
  models: Record<ModelType, TrainedModelEvaluation>;
  activeModel: ModelType;
  onSelectModel: (model: ModelType) => void;
  threshold: number;
  featureStats: FeatureComparisonStat[];
  initialUrl?: string;
}

interface RdapState {
  loading: boolean;
  domain: string | null;
  available: boolean;
  domainAgeDays: number | null;
  registrationDate: string | null;
  registrar: string | null;
  reason?: string;
}

function formatFeatureValue(val: number, unit: string, isBinary: boolean): string {
  if (isBinary) return val === 1 ? 'Yes (1)' : 'No (0)';
  if (unit === 'ratio') return `${(val * 100).toFixed(1)}%`;
  if (unit === 'bits') return `${val.toFixed(2)} bits`;
  if (unit === 'days') {
    if (val === 0) return '0 days';
    if (val >= 365) return `${val.toLocaleString()} d (${(val / 365).toFixed(1)} yr)`;
    return `${val.toLocaleString()} days`;
  }
  return `${val} ${unit}`;
}

export const ScannerView: React.FC<ScannerViewProps> = ({
  models,
  activeModel,
  onSelectModel,
  threshold,
  featureStats,
  initialUrl,
}) => {
  const [urlInput, setUrlInput] = useState(
    initialUrl || SAMPLE_SCAN_URLS[1].url
  );
  const [submittedUrl, setSubmittedUrl] = useState(
    initialUrl || SAMPLE_SCAN_URLS[1].url
  );
  const [manualAgeEnabled, setManualAgeEnabled] = useState(false);
  const [manualAgeDays, setManualAgeDays] = useState<number>(14);
  const [rdap, setRdap] = useState<RdapState>({
    loading: false,
    domain: null,
    available: false,
    domainAgeDays: null,
    registrationDate: null,
    registrar: null,
  });

  // Sync if user clicks "Inspect" on a URL from Dataset or Accuracy Report
  useEffect(() => {
    if (initialUrl) {
      setUrlInput(initialUrl);
      setSubmittedUrl(initialUrl);
      setManualAgeEnabled(false);
    }
  }, [initialUrl]);

  // Preliminary parse to extract root domain for live RDAP lookup
  const baseAnalysis = useMemo(() => extractUrlFeatures(submittedUrl), [submittedUrl]);

  // Perform real server-side RDAP domain age query whenever root domain changes
  useEffect(() => {
    const targetDomain = baseAnalysis.rootDomain;
    if (!targetDomain || baseAnalysis.features.hasIpAddress === 1 || !targetDomain.includes('.')) {
      setRdap({
        loading: false,
        domain: targetDomain || null,
        available: false,
        domainAgeDays: baseAnalysis.features.hasIpAddress === 1 ? 0 : null,
        registrationDate: null,
        registrar: null,
        reason:
          baseAnalysis.features.hasIpAddress === 1
            ? 'Raw IP literal has no domain registration (age = 0 days).'
            : 'No public registrable domain found for RDAP lookup.',
      });
      return;
    }

    let cancelled = false;
    setRdap((prev) => ({ ...prev, loading: true, domain: targetDomain }));

    fetch(`/api/domain-age?domain=${encodeURIComponent(targetDomain)}`)
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        setRdap({
          loading: false,
          domain: data.domain ?? targetDomain,
          available: Boolean(data.available),
          domainAgeDays: typeof data.domainAgeDays === 'number' ? data.domainAgeDays : null,
          registrationDate: data.registrationDate ?? null,
          registrar: data.registrar ?? null,
          reason: data.reason,
        });
      })
      .catch(() => {
        if (cancelled) return;
        setRdap({
          loading: false,
          domain: targetDomain,
          available: false,
          domainAgeDays: null,
          registrationDate: null,
          registrar: null,
          reason: 'Could not reach RDAP lookup endpoint.',
        });
      });

    return () => {
      cancelled = true;
    };
  }, [baseAnalysis.rootDomain, baseAnalysis.features.hasIpAddress]);

  // Final analysis incorporating live RDAP domain age or user manual override
  const analysis = useMemo(() => {
    if (manualAgeEnabled) {
      return extractUrlFeatures(submittedUrl, {
        domainAgeDays: manualAgeDays,
        domainAgeSource: 'manual',
      });
    }
    if (rdap.available && rdap.domainAgeDays !== null) {
      return extractUrlFeatures(submittedUrl, {
        domainAgeDays: rdap.domainAgeDays,
        domainAgeSource: 'rdap',
        domainRegistrationDate: rdap.registrationDate,
        domainRegistrar: rdap.registrar,
      });
    }
    return baseAnalysis;
  }, [submittedUrl, manualAgeEnabled, manualAgeDays, rdap, baseAnalysis]);

  const activeEvaluation = models[activeModel];
  const prediction = useMemo(
    () => activeEvaluation.predict(analysis.features, threshold),
    [activeEvaluation, analysis.features, threshold]
  );

  // All 3 models consensus
  const allPredictions = useMemo(() => {
    const order: ModelType[] = ['random_forest', 'logistic_regression', 'naive_bayes'];
    return order.map((m) => ({
      modelType: m,
      shortName: models[m].shortName,
      result: models[m].predict(analysis.features, threshold),
    }));
  }, [models, analysis.features, threshold]);

  const statByKey = useMemo(() => {
    const map = new Map<string, FeatureComparisonStat>();
    for (const s of featureStats) map.set(s.key, s);
    return map;
  }, [featureStats]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim()) return;
    setManualAgeEnabled(false);
    setSubmittedUrl(urlInput.trim());
  };

  const handleLoadSample = (sampleUrl: string) => {
    setUrlInput(sampleUrl);
    setSubmittedUrl(sampleUrl);
    setManualAgeEnabled(false);
  };

  const isPhishing = prediction.label === 1;
  const probPct = (prediction.phishingProbability * 100).toFixed(1);
  const topContribs = prediction.contributions.slice(0, 8);
  const maxAbsContrib = Math.max(0.25, ...topContribs.map((c) => Math.abs(c.contribution)));

  return (
    <div className="space-y-8">
      {/* URL Input & Sample Strip */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-5">
          <div>
            <h2 className="text-xl font-semibold text-slate-900 tracking-tight">
              Inspect &amp; Classify URL
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Extracts 18 lexical, structural, string-entropy, and live RDAP domain-age features for real-time classification.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md self-start lg:self-auto">
            {(['random_forest', 'logistic_regression', 'naive_bayes'] as ModelType[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onSelectModel(m)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeModel === m
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {models[m].shortName}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="Enter any URL to inspect (e.g. https://secure.login.apple.verify-account.xyz/auth)"
              aria-label="URL to analyze"
              className="w-full h-11 pl-10 pr-4 text-sm font-mono bg-slate-50 border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-600 focus:ring-2 focus:ring-blue-100 transition-colors"
            />
          </div>
          <button
            type="submit"
            className="h-11 px-5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            Analyze URL
          </button>
        </form>

        {/* Quick Test Samples */}
        <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
          <span className="text-slate-500 font-medium">Test examples:</span>
          {SAMPLE_SCAN_URLS.map((sample) => (
            <button
              key={sample.label}
              type="button"
              onClick={() => handleLoadSample(sample.url)}
              className={`hover:underline transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                submittedUrl === sample.url
                  ? 'text-blue-700 font-semibold underline'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {sample.label}
            </button>
          ))}
        </div>
      </section>

      {/* Classification Verdict & Model Consensus */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg p-6 flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="flex items-start gap-3.5">
              {isPhishing ? (
                <ShieldAlert className="w-8 h-8 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <ShieldCheck className="w-8 h-8 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h3 className="text-2xl font-bold tracking-tight text-slate-900">
                    {isPhishing ? 'Phishing Detected' : 'Safe URL'}
                  </h3>
                  <span
                    className={`text-sm font-semibold tabular-nums ${
                      isPhishing ? 'text-red-700' : 'text-emerald-700'
                    }`}
                  >
                    {probPct}% phishing probability
                  </span>
                </div>
                <p className="text-sm text-slate-600 mt-1">
                  Classified by <strong className="font-medium text-slate-800">{activeEvaluation.displayName}</strong> at decision threshold{' '}
                  <span className="font-mono tabular-nums">{(threshold * 100).toFixed(0)}%</span>
                  {prediction.modelDetail ? ` · ${prediction.modelDetail}` : ''}
                </p>
              </div>
            </div>

            <div className="text-left sm:text-right shrink-0">
              <div className="text-xs text-slate-500">Classification Confidence</div>
              <div className="text-2xl font-mono font-semibold tabular-nums text-slate-900">
                {(prediction.confidence * 100).toFixed(1)}%
              </div>
            </div>
          </div>

          {/* Probability Meter */}
          <div className="mt-6">
            <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5 font-mono tabular-nums">
              <span>0% Safe</span>
              <span>Threshold {(threshold * 100).toFixed(0)}%</span>
              <span>100% Phishing</span>
            </div>
            <div className="relative h-3 bg-slate-100 rounded-sm overflow-hidden">
              <div
                className={`h-full transition-all duration-200 ${
                  isPhishing ? 'bg-red-600' : 'bg-emerald-600'
                }`}
                style={{ width: `${Math.max(2, Math.min(100, prediction.phishingProbability * 100))}%` }}
              />
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-slate-900"
                style={{ left: `${threshold * 100}%` }}
                title={`Decision threshold ${(threshold * 100).toFixed(0)}%`}
              />
            </div>
          </div>

          {/* Multi-Model Consensus Strip */}
          <div className="mt-6 pt-5 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-4">
            {allPredictions.map(({ modelType, shortName, result }) => {
              const flagged = result.label === 1;
              return (
                <button
                  key={modelType}
                  type="button"
                  onClick={() => onSelectModel(modelType)}
                  className={`text-left p-3 rounded-md border transition-colors cursor-pointer ${
                    activeModel === modelType
                      ? 'border-blue-600 bg-blue-50/40'
                      : 'border-slate-200 hover:border-slate-300 bg-slate-50/50'
                  }`}
                >
                  <div className="text-xs text-slate-500 font-medium">{shortName}</div>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span
                      className={`text-sm font-semibold flex items-center gap-1.5 ${
                        flagged ? 'text-red-700' : 'text-emerald-700'
                      }`}
                    >
                      {flagged ? (
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      )}
                      {result.labelText}
                    </span>
                    <span className="text-xs font-mono tabular-nums text-slate-700">
                      {(result.phishingProbability * 100).toFixed(1)}%
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Live RDAP Domain Age & What-If Control */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <Globe className="w-4 h-4 text-slate-500" aria-hidden="true" />
                Domain Age Intelligence
              </h3>
              {rdap.loading && (
                <RefreshCw className="w-3.5 h-3.5 text-blue-600 animate-spin" aria-label="Querying RDAP" />
              )}
            </div>

            <div className="mt-4 space-y-2.5 text-sm">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-slate-500">Root domain</span>
                <span className="font-mono text-slate-900 truncate max-w-[190px]" title={analysis.rootDomain}>
                  {analysis.rootDomain || '—'}
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-slate-500">Active age used</span>
                <span className="font-mono font-semibold tabular-nums text-slate-900">
                  {formatFeatureValue(analysis.features.domainAgeDays, 'days', false)}
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-slate-500">Data source</span>
                <span className="text-slate-700 font-medium capitalize">
                  {analysis.domainAgeSource === 'rdap'
                    ? 'Live RDAP Registry'
                    : analysis.domainAgeSource === 'manual'
                      ? 'Manual Override'
                      : 'Heuristic Estimate'}
                </span>
              </div>
              {rdap.registrationDate && !manualAgeEnabled && (
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-slate-500">Registered</span>
                  <span className="font-mono tabular-nums text-slate-700">
                    {new Date(rdap.registrationDate).toISOString().slice(0, 10)}
                  </span>
                </div>
              )}
              {rdap.registrar && !manualAgeEnabled && (
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-slate-500">Registrar</span>
                  <span className="text-slate-700 truncate max-w-[180px]" title={rdap.registrar}>
                    {rdap.registrar}
                  </span>
                </div>
              )}
            </div>

            {!rdap.loading && !rdap.available && rdap.reason && !manualAgeEnabled && (
              <p className="mt-3 text-xs text-slate-500 leading-relaxed">{rdap.reason}</p>
            )}
          </div>

          {/* Interactive Domain Age What-If Simulator */}
          <div className="mt-5 pt-4 border-t border-slate-100">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="manual-age-toggle"
                className="text-xs font-medium text-slate-700 flex items-center gap-1.5 cursor-pointer"
              >
                <Clock className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                Simulate domain age (what-if)
              </label>
              <input
                id="manual-age-toggle"
                type="checkbox"
                checked={manualAgeEnabled}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setManualAgeEnabled(checked);
                  if (checked) {
                    setManualAgeDays(analysis.features.domainAgeDays);
                  }
                }}
                className="rounded border-slate-300 text-blue-700 focus:ring-blue-600 cursor-pointer"
              />
            </div>

            {manualAgeEnabled && (
              <div className="mt-3 space-y-2">
                <div className="flex items-center justify-between text-xs font-mono tabular-nums text-slate-600">
                  <span>0 days</span>
                  <span className="font-semibold text-blue-700">{manualAgeDays} days</span>
                  <span>5,000 days</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={5000}
                  step={5}
                  value={manualAgeDays}
                  onChange={(e) => setManualAgeDays(Number(e.target.value))}
                  aria-label="Simulated domain age in days"
                  className="w-full accent-blue-700 cursor-pointer"
                />
              </div>
            )}
          </div>
        </div>
      </section>

      {/* DSA I (Strings): URL Anatomy, Special Characters & Entropy */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 mb-4">
          <div>
            <h3 className="text-lg font-semibold text-slate-900">
              String Anatomy &amp; Lexical Dissection
            </h3>
            <p className="text-sm text-slate-600 mt-0.5">
              Character-indexed URL segmentation, Trie pattern matching, and Shannon string entropy analysis.
            </p>
          </div>
          <div className="text-xs text-slate-500 font-mono tabular-nums">
            Length: {analysis.features.urlLength} chars · Entropy: {analysis.features.urlEntropy.toFixed(2)} bits · Special chars: {analysis.features.specialCharCount}
          </div>
        </div>

        {/* Highlighted Monospace URL String */}
        <div className="p-4 bg-slate-50 border border-slate-200 rounded-md font-mono text-sm break-all leading-relaxed">
          {analysis.segments.map((seg, i) => {
            const colorClass =
              seg.risk === 'high'
                ? 'bg-red-100 text-red-900 px-0.5 rounded-xs font-medium'
                : seg.risk === 'caution'
                  ? 'bg-amber-100 text-amber-900 px-0.5 rounded-xs'
                  : seg.type === 'domain'
                    ? 'text-slate-900 font-semibold'
                    : 'text-slate-600';
            return (
              <span
                key={`${seg.type}-${i}`}
                title={`${seg.type} [${seg.start}..${seg.end}]${seg.note ? ` — ${seg.note}` : ''}`}
                className={colorClass}
              >
                {seg.text}
              </span>
            );
          })}
        </div>

        {/* Segment Breakdown Table + Special Characters & Trie Matches */}
        <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-medium">Token</th>
                  <th className="py-2 pr-3 font-medium">Span</th>
                  <th className="py-2 pr-3 font-medium">Substring</th>
                  <th className="py-2 font-medium">Security Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {analysis.segments
                  .filter((s) => s.type !== 'separator' || s.risk === 'high')
                  .map((seg, i) => (
                    <tr key={`row-${seg.type}-${i}`} className="hover:bg-slate-50/70">
                      <td className="py-2 pr-3 font-medium capitalize text-slate-700 whitespace-nowrap">
                        {seg.type}
                      </td>
                      <td className="py-2 pr-3 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                        [{seg.start}..{seg.end}]
                      </td>
                      <td className="py-2 pr-3 font-mono text-slate-900 max-w-[210px] truncate" title={seg.text}>
                        {seg.text}
                      </td>
                      <td
                        className={`py-2 ${
                          seg.risk === 'high'
                            ? 'text-red-700 font-medium'
                            : seg.risk === 'caution'
                              ? 'text-amber-700'
                              : 'text-slate-500'
                        }`}
                      >
                        {seg.note || 'Nominal segment'}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>

          <div className="lg:col-span-5 space-y-5 lg:border-l lg:border-slate-100 lg:pl-6">
            <div>
              <div className="text-xs font-semibold text-slate-700 mb-2">
                Special Character Inventory ({analysis.features.specialCharCount} total)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1.5 text-xs">
                {analysis.specialCharBreakdown.map((item) => (
                  <div
                    key={item.char}
                    className="flex items-center justify-between border-b border-slate-100 py-1"
                  >
                    <span className="font-mono text-slate-600">{item.label}</span>
                    <span
                      className={`font-mono tabular-nums font-semibold ${
                        item.count > 0 && (item.char === '@' || item.char === '//')
                          ? 'text-red-700'
                          : item.count > 0
                            ? 'text-slate-900'
                            : 'text-slate-300'
                      }`}
                    >
                      {item.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 space-y-2 text-xs">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-semibold text-slate-700">Trie Lure Keywords</span>
                <span className="font-mono text-slate-600 text-right">
                  {analysis.matchedKeywords.length > 0
                    ? analysis.matchedKeywords.join(', ')
                    : 'None detected'}
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-semibold text-slate-700">Brand Impersonation</span>
                <span
                  className={`font-mono text-right ${
                    analysis.impersonatedBrands.length > 0
                      ? 'text-red-700 font-semibold'
                      : 'text-slate-500'
                  }`}
                >
                  {analysis.impersonatedBrands.length > 0
                    ? analysis.impersonatedBrands.join(', ')
                    : 'None detected'}
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-semibold text-slate-700">Shannon Entropy H(s)</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {analysis.features.urlEntropy.toFixed(3)} bits / char
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Feature Contributions & Full Extracted Vector */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Per-Feature Model Attribution */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6">
          <h3 className="text-lg font-semibold text-slate-900">
            Decision Attribution
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            Top features pushing {activeEvaluation.shortName} toward Phishing (right) or Safe (left).
          </p>

          <div className="mt-5 space-y-3.5">
            {topContribs.map((item) => {
              const def = FEATURE_DEFINITIONS.find((f) => f.key === item.key)!;
              const pct = Math.min(100, (Math.abs(item.contribution) / maxAbsContrib) * 100);
              const pushesPhish = item.contribution > 0;
              return (
                <div key={item.key}>
                  <div className="flex items-baseline justify-between text-xs mb-1">
                    <span className="font-medium text-slate-800">{item.label}</span>
                    <span className="font-mono tabular-nums text-slate-500">
                      {formatFeatureValue(item.value, def.unit, def.isBinary)} ·{' '}
                      <span className={pushesPhish ? 'text-red-700 font-medium' : 'text-emerald-700 font-medium'}>
                        {pushesPhish ? '+' : ''}
                        {item.contribution.toFixed(2)}
                      </span>
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1 items-center h-2">
                    <div className="h-full bg-slate-100 rounded-l-xs flex justify-end overflow-hidden">
                      {!pushesPhish && (
                        <div className="h-full bg-emerald-600" style={{ width: `${pct}%` }} />
                      )}
                    </div>
                    <div className="h-full bg-slate-100 rounded-r-xs flex justify-start overflow-hidden">
                      {pushesPhish && (
                        <div className="h-full bg-red-600" style={{ width: `${pct}%` }} />
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>← Supports Safe</span>
            <span>Supports Phishing →</span>
          </div>
        </div>

        {/* Full 18-Feature Vector Comparison */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6 overflow-x-auto">
          <div className="flex items-baseline justify-between gap-2 mb-4">
            <div>
              <h3 className="text-lg font-semibold text-slate-900">
                Extracted Feature Vector (18 Features)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Current URL compared against Safe and Phishing dataset means.
              </p>
            </div>
          </div>

          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3 font-medium">Feature</th>
                <th className="py-2 pr-3 font-medium text-right">This URL</th>
                <th className="py-2 pr-3 font-medium text-right">Safe Avg</th>
                <th className="py-2 font-medium text-right">Phishing Avg</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {FEATURE_DEFINITIONS.map((def) => {
                const val = analysis.features[def.key];
                const stat = statByKey.get(def.key);
                const fmtAvg = (n: number) => {
                  if (def.isBinary) return `${(n * 100).toFixed(0)}%`;
                  if (def.unit === 'ratio') return `${(n * 100).toFixed(1)}%`;
                  if (def.unit === 'bits') return n.toFixed(2);
                  return n.toFixed(1);
                };
                // Check whether current value sits closer to phishing mean
                const closerToPhish =
                  stat &&
                  Math.abs(val - stat.phishingMean) < Math.abs(val - stat.safeMean) &&
                  stat.separationScore > 0.25;

                return (
                  <tr key={def.key} className="hover:bg-slate-50/70">
                    <td className="py-2 pr-3">
                      <span className="font-medium text-slate-800">{def.label}</span>
                      <span className="text-slate-400 ml-1.5">· {def.category}</span>
                    </td>
                    <td
                      className={`py-2 pr-3 font-mono tabular-nums text-right font-semibold ${
                        closerToPhish ? 'text-red-700' : 'text-slate-900'
                      }`}
                    >
                      {formatFeatureValue(val, def.unit, def.isBinary)}
                    </td>
                    <td className="py-2 pr-3 font-mono tabular-nums text-right text-emerald-700">
                      {stat ? fmtAvg(stat.safeMean) : '—'}
                    </td>
                    <td className="py-2 font-mono tabular-nums text-right text-red-700">
                      {stat ? fmtAvg(stat.phishingMean) : '—'}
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
