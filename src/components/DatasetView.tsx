import React, { useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Download, RefreshCw, RotateCcw, Search, Upload } from 'lucide-react';
import { exportFeatureMatrixCsv, parseUploadedCsv } from '../ml/dataset';
import { DatasetRecord, EnrichedDatasetRecord } from '../ml/types';

interface DatasetViewProps {
  records: EnrichedDatasetRecord[];
  isCustomDataset: boolean;
  trainRatio: number;
  seed: number;
  onChangeTrainRatio: (ratio: number) => void;
  onReshuffleSeed: () => void;
  onUploadCustomDataset: (records: DatasetRecord[]) => void;
  onResetBenchmark: () => void;
  onInspectUrl: (url: string) => void;
}

export const DatasetView: React.FC<DatasetViewProps> = ({
  records,
  isCustomDataset,
  trainRatio,
  seed,
  onChangeTrainRatio,
  onReshuffleSeed,
  onUploadCustomDataset,
  onResetBenchmark,
  onInspectUrl,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [classFilter, setClassFilter] = useState<'all' | 'safe' | 'phishing'>('all');
  const [uploadStatus, setUploadStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [visibleLimit, setVisibleLimit] = useState(50);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const safeCount = useMemo(() => records.filter((r) => r.label === 0).length, [records]);
  const phishCount = records.length - safeCount;

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((rec) => {
      if (classFilter === 'safe' && rec.label !== 0) return false;
      if (classFilter === 'phishing' && rec.label !== 1) return false;
      if (!q) return true;
      return (
        rec.url.toLowerCase().includes(q) ||
        rec.category.toLowerCase().includes(q) ||
        rec.id.toLowerCase().includes(q)
      );
    });
  }, [records, searchQuery, classFilter]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const { records: parsed, errors } = parseUploadedCsv(text);

      const safeParsed = parsed.filter((r) => r.label === 0).length;
      const phishParsed = parsed.length - safeParsed;

      if (parsed.length < 10 || safeParsed < 3 || phishParsed < 3) {
        setUploadStatus({
          type: 'error',
          message:
            errors[0] ||
            'Uploaded CSV needs at least 10 valid rows with at least 3 Safe and 3 Phishing URLs to train and evaluate.',
        });
        return;
      }

      onUploadCustomDataset(parsed);
      setUploadStatus({
        type: 'success',
        message: `Loaded ${parsed.length} URLs (${safeParsed} safe, ${phishParsed} phishing) from ${file.name} and retrained all 3 classifiers.`,
      });
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleDownloadMatrix = () => {
    const csv = exportFeatureMatrixCsv(records);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'phishlens-extracted-feature-matrix.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      {/* Training & Dataset Controls */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-slate-900 tracking-tight">
              Phishing URL Dataset &amp; Training Controls
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Active corpus: <strong className="font-medium text-slate-900">{isCustomDataset ? 'Custom Uploaded CSV' : 'UCI / Kaggle Phishing URL Benchmark'}</strong> ·{' '}
              <span className="font-mono tabular-nums">{records.length}</span> records ({safeCount} safe · {phishCount} phishing).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-3.5 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              Import Kaggle / UCI CSV
            </button>
            <button
              type="button"
              onClick={handleDownloadMatrix}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Export Feature Matrix CSV
            </button>
            {isCustomDataset && (
              <button
                type="button"
                onClick={() => {
                  onResetBenchmark();
                  setUploadStatus(null);
                }}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Restore Benchmark
              </button>
            )}
          </div>
        </div>

        {uploadStatus && (
          <div
            className={`mt-4 px-4 py-3 rounded-md border text-xs ${
              uploadStatus.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            {uploadStatus.message}
          </div>
        )}

        {/* Split Ratio & Reseed Controls */}
        <div className="mt-5 pt-5 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-medium text-slate-700">Train / Test Split:</span>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
              {[0.7, 0.75, 0.8, 0.85].map((ratio) => (
                <button
                  key={ratio}
                  type="button"
                  onClick={() => onChangeTrainRatio(ratio)}
                  className={`px-2.5 py-1 text-xs font-mono tabular-nums font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    trainRatio === ratio
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {Math.round(ratio * 100)}/{Math.round((1 - ratio) * 100)}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs font-mono tabular-nums text-slate-500">
              Stratified split seed: #{seed}
            </span>
            <button
              type="button"
              onClick={onReshuffleSeed}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              Reshuffle &amp; Retrain
            </button>
          </div>
        </div>

        <p className="mt-3 text-xs text-slate-500">
          CSV import format: header with <code className="font-mono text-slate-700">url,label</code> (optional <code className="font-mono text-slate-700">domain_age_days</code>). Labels accept <code className="font-mono text-slate-700">0/1</code>, <code className="font-mono text-slate-700">safe/phishing</code>, or <code className="font-mono text-slate-700">good/bad</code>.
        </p>
      </section>

      {/* Dataset Records Browser */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5">
          <div className="relative flex-1 max-w-md">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setVisibleLimit(50);
              }}
              placeholder="Search URL, category, or record ID..."
              aria-label="Search dataset URLs"
              className="w-full h-9 pl-9 pr-3 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-600"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md self-start md:self-auto">
            {(
              [
                { id: 'all', label: `All (${records.length})` },
                { id: 'safe', label: `Safe (${safeCount})` },
                { id: 'phishing', label: `Phishing (${phishCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setClassFilter(tab.id);
                  setVisibleLimit(50);
                }}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  classFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 pr-3 font-medium">ID</th>
                <th className="py-2.5 pr-3 font-medium">URL</th>
                <th className="py-2.5 pr-3 font-medium">Label</th>
                <th className="py-2.5 pr-3 font-medium">Category</th>
                <th className="py-2.5 pr-3 font-medium text-right">Length</th>
                <th className="py-2.5 pr-3 font-medium text-right">Special</th>
                <th className="py-2.5 pr-3 font-medium text-right">IP</th>
                <th className="py-2.5 pr-3 font-medium text-right">Domain Age</th>
                <th className="py-2.5 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.slice(0, visibleLimit).map((rec) => (
                <tr key={rec.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-400 whitespace-nowrap">
                    {rec.id}
                  </td>
                  <td
                    className="py-2.5 pr-3 font-mono text-slate-900 max-w-[300px] truncate"
                    title={rec.url}
                  >
                    {rec.url}
                  </td>
                  <td
                    className={`py-2.5 pr-3 font-semibold whitespace-nowrap ${
                      rec.label === 1 ? 'text-red-700' : 'text-emerald-700'
                    }`}
                  >
                    {rec.label === 1 ? 'Phishing' : 'Safe'}
                  </td>
                  <td className="py-2.5 pr-3 text-slate-600 whitespace-nowrap">{rec.category}</td>
                  <td className="py-2.5 pr-3 font-mono tabular-nums text-right text-slate-700">
                    {rec.analysis.features.urlLength}
                  </td>
                  <td className="py-2.5 pr-3 font-mono tabular-nums text-right text-slate-700">
                    {rec.analysis.features.specialCharCount}
                  </td>
                  <td className="py-2.5 pr-3 font-mono tabular-nums text-right text-slate-700">
                    {rec.analysis.features.hasIpAddress ? 'Yes' : 'No'}
                  </td>
                  <td className="py-2.5 pr-3 font-mono tabular-nums text-right text-slate-700 whitespace-nowrap">
                    {rec.domainAgeDays.toLocaleString()} d
                  </td>
                  <td className="py-2.5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onInspectUrl(rec.url)}
                      className="inline-flex items-center gap-1 text-blue-700 hover:text-blue-900 font-medium cursor-pointer"
                    >
                      Inspect
                      <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {filtered.length > visibleLimit && (
          <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>
              Showing {visibleLimit} of {filtered.length} matching records
            </span>
            <button
              type="button"
              onClick={() => setVisibleLimit((prev) => prev + 50)}
              className="px-3 py-1.5 font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer"
            >
              Load 50 more
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
