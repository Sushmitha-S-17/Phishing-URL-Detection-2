import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Download, Play, ShieldAlert, ShieldCheck, Trash2 } from 'lucide-react';
import { extractUrlFeatures } from '../ml/featureExtractor';
import { ModelType, TrainedModelEvaluation } from '../ml/types';

interface BatchScannerViewProps {
  models: Record<ModelType, TrainedModelEvaluation>;
  activeModel: ModelType;
  threshold: number;
  onInspectUrl: (url: string) => void;
}

const DEFAULT_BATCH = [
  'https://www.github.com/torvalds/linux',
  'http://192.168.144.22/paypal-login/webscr.php?cmd=_login-run',
  'https://secure.login.apple.icloud-support-alert.xyz/verify/account?id=9918273',
  'https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers',
  'http://www.chase.com@verify-banking-session.tk/login/confirm',
  'https://xn--pypal-4ve.com/signin/webscr?cmd=_account-update',
  'https://archive.ics.uci.edu/dataset/327/phishing+websites',
  'http://bit.ly/urgent-dhl-customs-payment-2025',
  'https://stripe.com/docs/api/charges',
  'https://netflix.billing.account-suspended.top/update/card?step=2',
].join('\n');

export const BatchScannerView: React.FC<BatchScannerViewProps> = ({
  models,
  activeModel,
  threshold,
  onInspectUrl,
}) => {
  const [rawText, setRawText] = useState(DEFAULT_BATCH);
  const [scannedUrls, setScannedUrls] = useState<string[]>(() =>
    DEFAULT_BATCH.split('\n').filter(Boolean)
  );
  const [filterLabel, setFilterLabel] = useState<'all' | 'phishing' | 'safe'>('all');

  const evaluator = models[activeModel];

  const results = useMemo(() => {
    return scannedUrls.map((url, idx) => {
      const analysis = extractUrlFeatures(url);
      const prediction = evaluator.predict(analysis.features, threshold);

      const flags: string[] = [];
      if (analysis.features.hasIpAddress === 1) flags.push('IP Literal');
      if (analysis.features.hasAtSymbol === 1) flags.push('@ Symbol');
      if (analysis.features.brandImpersonation === 1) flags.push('Brand Spoof');
      if (analysis.features.hasPunycode === 1) flags.push('Punycode');
      if (analysis.features.hasSuspiciousTld === 1) flags.push('Risky TLD');
      if (analysis.features.isShortened === 1) flags.push('Shortener');
      if (analysis.features.hasDoubleSlashRedirect === 1) flags.push('// Redirect');
      if (analysis.features.subdomainCount >= 2) flags.push(`${analysis.features.subdomainCount} Subdomains`);
      if (analysis.features.urlLength > 75) flags.push('Long URL');

      return {
        idx: idx + 1,
        url,
        analysis,
        prediction,
        flags,
      };
    });
  }, [scannedUrls, evaluator, threshold]);

  const phishingCount = results.filter((r) => r.prediction.label === 1).length;
  const safeCount = results.length - phishingCount;

  const visibleResults = useMemo(() => {
    if (filterLabel === 'phishing') return results.filter((r) => r.prediction.label === 1);
    if (filterLabel === 'safe') return results.filter((r) => r.prediction.label === 0);
    return results;
  }, [results, filterLabel]);

  const handleRunBatch = () => {
    const urls = rawText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 500);
    setScannedUrls(urls);
  };

  const handleExportCsv = () => {
    const header = [
      'url',
      'predicted_label',
      'phishing_probability',
      'url_length',
      'special_chars',
      'has_ip',
      'domain_age_days',
      'entropy',
      'triggered_signals',
    ];
    const escape = (v: string | number) => {
      const s = String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const rows = results.map((r) => [
      r.url,
      r.prediction.labelText,
      r.prediction.phishingProbability.toFixed(4),
      r.analysis.features.urlLength,
      r.analysis.features.specialCharCount,
      r.analysis.features.hasIpAddress,
      r.analysis.features.domainAgeDays,
      r.analysis.features.urlEntropy.toFixed(3),
      r.flags.join('; '),
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `phishlens-batch-results-${activeModel}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-4">
          <div>
            <h2 className="text-xl font-semibold text-slate-900 tracking-tight">
              Batch URL Classifier
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Paste up to 500 URLs (one per line) to extract features and classify in bulk using{' '}
              <strong className="font-medium text-slate-800">{evaluator.shortName}</strong>.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setRawText('');
                setScannedUrls([]);
              }}
              className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              Clear
            </button>
            <button
              type="button"
              onClick={handleRunBatch}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              Classify Batch
            </button>
          </div>
        </div>

        <textarea
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          rows={6}
          placeholder="Paste one URL per line..."
          aria-label="URLs for batch classification"
          className="w-full p-3.5 font-mono text-xs bg-slate-50 border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
        />
      </section>

      {/* Results Table */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
          <div>
            <h3 className="text-lg font-semibold text-slate-900">
              Classification Results
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
              {results.length} URLs scanned · {phishingCount} Phishing · {safeCount} Safe
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
              {(
                [
                  { id: 'all', label: `All (${results.length})` },
                  { id: 'phishing', label: `Phishing (${phishingCount})` },
                  { id: 'safe', label: `Safe (${safeCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterLabel(tab.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    filterLabel === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {results.length > 0 && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Export CSV
              </button>
            )}
          </div>
        </div>

        {visibleResults.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-md">
            Paste URLs above and click <strong className="text-slate-700">Classify Batch</strong> to inspect bulk predictions.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-3 font-medium">#</th>
                  <th className="py-2.5 pr-3 font-medium">URL</th>
                  <th className="py-2.5 pr-3 font-medium">Verdict</th>
                  <th className="py-2.5 pr-3 font-medium text-right">P(Phish)</th>
                  <th className="py-2.5 pr-3 font-medium text-right">Length</th>
                  <th className="py-2.5 pr-3 font-medium">Triggered Signals</th>
                  <th className="py-2.5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleResults.map((row) => {
                  const isPhish = row.prediction.label === 1;
                  return (
                    <tr key={`${row.idx}-${row.url}`} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-400">
                        {row.idx}
                      </td>
                      <td
                        className="py-2.5 pr-3 font-mono text-slate-900 max-w-[300px] truncate"
                        title={row.url}
                      >
                        {row.url}
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            isPhish ? 'text-red-700' : 'text-emerald-700'
                          }`}
                        >
                          {isPhish ? (
                            <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          {row.prediction.labelText}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 font-mono tabular-nums text-right font-medium text-slate-800 whitespace-nowrap">
                        {(row.prediction.phishingProbability * 100).toFixed(1)}%
                      </td>
                      <td className="py-2.5 pr-3 font-mono tabular-nums text-right text-slate-600 whitespace-nowrap">
                        {row.analysis.features.urlLength}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-600">
                        {row.flags.length > 0 ? row.flags.join(' · ') : 'No high-risk signals'}
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onInspectUrl(row.url)}
                          className="inline-flex items-center gap-1 text-blue-700 hover:text-blue-900 font-medium cursor-pointer"
                        >
                          Inspect
                          <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
