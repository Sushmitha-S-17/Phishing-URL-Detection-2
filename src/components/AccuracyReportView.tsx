import React, { useMemo, useState } from 'react';
import { ArrowUpRight, CheckCircle2, XCircle } from 'lucide-react';
import { evaluateTestRowsAtThreshold } from '../ml/classifiers';
import { ModelType, TrainedModelEvaluation } from '../ml/types';

interface AccuracyReportViewProps {
  models: Record<ModelType, TrainedModelEvaluation>;
  activeModel: ModelType;
  onSelectModel: (model: ModelType) => void;
  threshold: number;
  onChangeThreshold: (t: number) => void;
  onInspectUrl: (url: string) => void;
}

const MODEL_ORDER: ModelType[] = ['random_forest', 'logistic_regression', 'naive_bayes'];

const MODEL_COLORS: Record<ModelType, { stroke: string; text: string }> = {
  random_forest: { stroke: '#1d4ed8', text: 'text-blue-700' },
  logistic_regression: { stroke: '#0f766e', text: 'text-teal-700' },
  naive_bayes: { stroke: '#b45309', text: 'text-amber-700' },
};

function pct(v: number): string {
  return `${(v * 100).toFixed(1)}%`;
}

export const AccuracyReportView: React.FC<AccuracyReportViewProps> = ({
  models,
  activeModel,
  onSelectModel,
  threshold,
  onChangeThreshold,
  onInspectUrl,
}) => {
  const [outcomeFilter, setOutcomeFilter] = useState<'ALL' | 'ERRORS' | 'TP' | 'TN' | 'FP' | 'FN'>('ALL');

  const currentEval = models[activeModel];

  const dynamicEval = useMemo(
    () => evaluateTestRowsAtThreshold(currentEval.testRows, threshold, currentEval.metrics.rocAuc),
    [currentEval.testRows, threshold, currentEval.metrics.rocAuc]
  );

  const { metrics, rows } = dynamicEval;
  const { confusion } = metrics;

  const filteredRows = useMemo(() => {
    if (outcomeFilter === 'ALL') return rows;
    if (outcomeFilter === 'ERRORS') return rows.filter((r) => !r.correct);
    return rows.filter((r) => r.outcome === outcomeFilter);
  }, [rows, outcomeFilter]);

  // Compute active operating point (FPR, TPR) on ROC chart
  const activeFpr =
    confusion.fp + confusion.tn > 0 ? confusion.fp / (confusion.fp + confusion.tn) : 0;
  const activeTpr =
    confusion.tp + confusion.fn > 0 ? confusion.tp / (confusion.tp + confusion.fn) : 0;

  const topImportances = currentEval.featureImportances.slice(0, 10);

  return (
    <div className="space-y-8">
      {/* Header + Model & Threshold Controls */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-slate-900 tracking-tight">
              Classifier Accuracy &amp; Evaluation Report
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Evaluated on <span className="font-mono tabular-nums font-medium text-slate-800">{currentEval.testSize}</span> held-out test URLs (trained on{' '}
              <span className="font-mono tabular-nums font-medium text-slate-800">{currentEval.trainSize}</span>) plus 5-fold stratified cross-validation.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md self-start lg:self-auto">
            {MODEL_ORDER.map((m) => (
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

        {/* Threshold Tuning Bar */}
        <div className="mt-5 pt-5 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1 max-w-md">
            <label htmlFor="threshold-slider" className="text-xs font-medium text-slate-700 whitespace-nowrap">
              Decision Threshold
            </label>
            <input
              id="threshold-slider"
              type="range"
              min={0.1}
              max={0.9}
              step={0.05}
              value={threshold}
              onChange={(e) => onChangeThreshold(Number(e.target.value))}
              className="flex-1 accent-blue-700 cursor-pointer"
            />
            <span className="font-mono tabular-nums text-xs font-semibold text-blue-700 w-10 text-right">
              {threshold.toFixed(2)}
            </span>
            {threshold !== 0.5 && (
              <button
                type="button"
                onClick={() => onChangeThreshold(0.5)}
                className="text-xs text-slate-500 hover:text-slate-900 underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>

          <div className="text-xs text-slate-500 font-mono tabular-nums">
            5-Fold CV Mean: <strong className="text-slate-900">{pct(currentEval.crossValidation.meanAccuracy)}</strong> ± {pct(currentEval.crossValidation.stdAccuracy)} · Train time: {currentEval.trainTimeMs} ms
          </div>
        </div>
      </section>

      {/* Primary KPI Strip */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {[
          {
            label: 'Test Accuracy',
            value: pct(metrics.accuracy),
            sub: `${confusion.tp + confusion.tn} / ${currentEval.testSize} correct`,
          },
          {
            label: 'Precision (Phishing)',
            value: pct(metrics.precision),
            sub: `${confusion.fp} false positive${confusion.fp === 1 ? '' : 's'}`,
          },
          {
            label: 'Recall (Sensitivity)',
            value: pct(metrics.recall),
            sub: `${confusion.fn} missed phishing`,
          },
          {
            label: 'F1-Score',
            value: pct(metrics.f1Score),
            sub: `Specificity ${pct(metrics.specificity)}`,
          },
          {
            label: 'ROC-AUC',
            value: metrics.rocAuc.toFixed(3),
            sub: 'Threshold-independent',
          },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="text-xs font-medium text-slate-500">{kpi.label}</div>
            <div className="text-2xl font-mono font-semibold tabular-nums text-slate-900 mt-1.5">
              {kpi.value}
            </div>
            <div className="text-xs text-slate-500 mt-1 tabular-nums">{kpi.sub}</div>
          </div>
        ))}
      </section>

      {/* Confusion Matrix + Multi-Model ROC Curve */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Interactive Confusion Matrix */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-lg p-6 flex flex-col justify-between">
          <div>
            <h3 className="text-lg font-semibold text-slate-900">Confusion Matrix</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Click any quadrant to inspect those exact test URLs in the table below.
            </p>
          </div>

          <div className="mt-5">
            <div className="grid grid-cols-3 gap-2 text-xs text-slate-500 mb-2">
              <div />
              <div className="text-center font-medium text-slate-700">Predicted Safe</div>
              <div className="text-center font-medium text-slate-700">Predicted Phishing</div>
            </div>

            <div className="grid grid-cols-3 gap-2 items-stretch">
              <div className="flex items-center justify-end pr-3 text-xs font-medium text-slate-700">
                Actual Safe
              </div>
              <button
                type="button"
                onClick={() => setOutcomeFilter((prev) => (prev === 'TN' ? 'ALL' : 'TN'))}
                className={`p-5 rounded-md border text-center transition-colors cursor-pointer ${
                  outcomeFilter === 'TN'
                    ? 'border-emerald-700 bg-emerald-50 ring-1 ring-emerald-700'
                    : 'border-emerald-200 bg-emerald-50/50 hover:bg-emerald-50'
                }`}
              >
                <div className="text-xs font-medium text-emerald-800">True Negative (TN)</div>
                <div className="text-3xl font-mono font-semibold tabular-nums text-emerald-900 mt-1">
                  {confusion.tn}
                </div>
                <div className="text-xs text-emerald-700 mt-1">Safe cleared</div>
              </button>

              <button
                type="button"
                onClick={() => setOutcomeFilter((prev) => (prev === 'FP' ? 'ALL' : 'FP'))}
                className={`p-5 rounded-md border text-center transition-colors cursor-pointer ${
                  outcomeFilter === 'FP'
                    ? 'border-amber-700 bg-amber-50 ring-1 ring-amber-700'
                    : 'border-slate-200 bg-slate-50/70 hover:bg-amber-50/50'
                }`}
              >
                <div className="text-xs font-medium text-amber-800">False Positive (FP)</div>
                <div className="text-3xl font-mono font-semibold tabular-nums text-amber-900 mt-1">
                  {confusion.fp}
                </div>
                <div className="text-xs text-amber-700 mt-1">False alarm</div>
              </button>

              <div className="flex items-center justify-end pr-3 text-xs font-medium text-slate-700">
                Actual Phishing
              </div>
              <button
                type="button"
                onClick={() => setOutcomeFilter((prev) => (prev === 'FN' ? 'ALL' : 'FN'))}
                className={`p-5 rounded-md border text-center transition-colors cursor-pointer ${
                  outcomeFilter === 'FN'
                    ? 'border-red-700 bg-red-50 ring-1 ring-red-700'
                    : 'border-slate-200 bg-slate-50/70 hover:bg-red-50/50'
                }`}
              >
                <div className="text-xs font-medium text-red-800">False Negative (FN)</div>
                <div className="text-3xl font-mono font-semibold tabular-nums text-red-900 mt-1">
                  {confusion.fn}
                </div>
                <div className="text-xs text-red-700 mt-1">Missed threat</div>
              </button>

              <button
                type="button"
                onClick={() => setOutcomeFilter((prev) => (prev === 'TP' ? 'ALL' : 'TP'))}
                className={`p-5 rounded-md border text-center transition-colors cursor-pointer ${
                  outcomeFilter === 'TP'
                    ? 'border-blue-700 bg-blue-50 ring-1 ring-blue-700'
                    : 'border-blue-200 bg-blue-50/50 hover:bg-blue-50'
                }`}
              >
                <div className="text-xs font-medium text-blue-800">True Positive (TP)</div>
                <div className="text-3xl font-mono font-semibold tabular-nums text-blue-900 mt-1">
                  {confusion.tp}
                </div>
                <div className="text-xs text-blue-700 mt-1">Phishing caught</div>
              </button>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100 text-xs text-slate-500 flex items-center justify-between">
            <span>False Positive Rate: <strong className="font-mono text-slate-800">{pct(activeFpr)}</strong></span>
            <span>True Positive Rate: <strong className="font-mono text-slate-800">{pct(activeTpr)}</strong></span>
          </div>
        </div>

        {/* Multi-Model ROC Curve */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-lg p-6 flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div>
              <h3 className="text-lg font-semibold text-slate-900">ROC Curve Comparison</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                True Positive Rate vs. False Positive Rate across all decision thresholds.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 text-xs">
              {MODEL_ORDER.map((m) => (
                <span key={m} className={`font-mono tabular-nums font-medium ${MODEL_COLORS[m].text}`}>
                  {models[m].shortName}: {models[m].metrics.rocAuc.toFixed(3)}
                </span>
              ))}
            </div>
          </div>

          <div className="mt-4">
            <svg
              viewBox="0 0 380 260"
              className="w-full h-64"
              role="img"
              aria-label="ROC curve comparing Random Forest, Logistic Regression, and Naive Bayes models"
            >
              {/* Grid */}
              {[0, 0.25, 0.5, 0.75, 1].map((v) => {
                const x = 48 + v * 308;
                const y = 218 - v * 194;
                return (
                  <g key={v}>
                    <line x1="48" y1={y} x2="356" y2={y} stroke="#e2e8f0" strokeDasharray="3 3" />
                    <line x1={x} y1="24" x2={x} y2="218" stroke="#e2e8f0" strokeDasharray="3 3" />
                    <text x="40" y={y + 4} textAnchor="end" className="fill-slate-400 text-[10px] font-mono">
                      {v.toFixed(2)}
                    </text>
                    <text x={x} y="234" textAnchor="middle" className="fill-slate-400 text-[10px] font-mono">
                      {v.toFixed(2)}
                    </text>
                  </g>
                );
              })}

              {/* Random Chance Diagonal */}
              <line x1="48" y1="218" x2="356" y2="24" stroke="#94a3b8" strokeDasharray="5 4" strokeWidth="1.2" />

              {/* Model Curves */}
              {MODEL_ORDER.map((m) => {
                const pts = models[m].rocCurve
                  .map((p) => `${(48 + p.fpr * 308).toFixed(1)},${(218 - p.tpr * 194).toFixed(1)}`)
                  .join(' ');
                const isSelected = m === activeModel;
                return (
                  <polyline
                    key={m}
                    fill="none"
                    stroke={MODEL_COLORS[m].stroke}
                    strokeWidth={isSelected ? 2.6 : 1.5}
                    strokeOpacity={isSelected ? 1 : 0.45}
                    points={pts}
                  />
                );
              })}

              {/* Operating Point Marker for Active Model & Threshold */}
              <circle
                cx={48 + activeFpr * 308}
                cy={218 - activeTpr * 194}
                r="5"
                fill={MODEL_COLORS[activeModel].stroke}
                stroke="#ffffff"
                strokeWidth="2"
              >
                <title>{`Threshold ${threshold.toFixed(2)}: FPR=${pct(activeFpr)}, TPR=${pct(activeTpr)}`}</title>
              </circle>

              {/* Axis Labels */}
              <text x="202" y="252" textAnchor="middle" className="fill-slate-600 text-[11px] font-medium">
                False Positive Rate (1 − Specificity)
              </text>
              <text
                x="14"
                y="121"
                textAnchor="middle"
                transform="rotate(-90 14 121)"
                className="fill-slate-600 text-[11px] font-medium"
              >
                True Positive Rate (Recall)
              </text>
            </svg>
          </div>
        </div>
      </section>

      {/* Model Benchmark Table + Feature Importance */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* All 3 Models Side-by-Side Comparison + 5-Fold CV */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6">
          <h3 className="text-lg font-semibold text-slate-900">
            Model Benchmark Comparison
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Hold-out test metrics at 0.50 threshold alongside 5-fold stratified cross-validation.
          </p>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-3 font-medium">Classifier</th>
                  <th className="py-2.5 pr-3 font-medium text-right">Accuracy</th>
                  <th className="py-2.5 pr-3 font-medium text-right">Precision</th>
                  <th className="py-2.5 pr-3 font-medium text-right">Recall</th>
                  <th className="py-2.5 pr-3 font-medium text-right">F1</th>
                  <th className="py-2.5 pr-3 font-medium text-right">AUC</th>
                  <th className="py-2.5 font-medium text-right">5-Fold CV</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {MODEL_ORDER.map((m) => {
                  const ev = models[m];
                  const selected = m === activeModel;
                  return (
                    <tr
                      key={m}
                      onClick={() => onSelectModel(m)}
                      className={`cursor-pointer transition-colors ${
                        selected ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-3 pr-3 font-medium text-slate-900 whitespace-nowrap">
                        {ev.shortName}
                      </td>
                      <td className="py-3 pr-3 font-mono tabular-nums text-right font-semibold text-slate-900">
                        {pct(ev.metrics.accuracy)}
                      </td>
                      <td className="py-3 pr-3 font-mono tabular-nums text-right text-slate-700">
                        {pct(ev.metrics.precision)}
                      </td>
                      <td className="py-3 pr-3 font-mono tabular-nums text-right text-slate-700">
                        {pct(ev.metrics.recall)}
                      </td>
                      <td className="py-3 pr-3 font-mono tabular-nums text-right text-slate-700">
                        {pct(ev.metrics.f1Score)}
                      </td>
                      <td className="py-3 pr-3 font-mono tabular-nums text-right text-slate-700">
                        {ev.metrics.rocAuc.toFixed(3)}
                      </td>
                      <td className="py-3 font-mono tabular-nums text-right text-slate-800 whitespace-nowrap">
                        {pct(ev.crossValidation.meanAccuracy)} ± {pct(ev.crossValidation.stdAccuracy)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* 5-Fold Breakdown for Active Model */}
          <div className="mt-6 pt-5 border-t border-slate-100">
            <div className="flex items-baseline justify-between text-xs mb-3">
              <span className="font-semibold text-slate-800">
                5-Fold Stratified Cross-Validation ({currentEval.shortName})
              </span>
              <span className="font-mono tabular-nums text-slate-500">
                Mean F1: {pct(currentEval.crossValidation.meanF1)}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-3">
              {currentEval.crossValidation.foldAccuracies.map((acc, idx) => (
                <div key={idx} className="bg-slate-50 border border-slate-200 rounded-md p-2.5 text-center">
                  <div className="text-[11px] text-slate-500">Fold {idx + 1}</div>
                  <div className="font-mono tabular-nums text-sm font-semibold text-slate-900 mt-0.5">
                    {pct(acc)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Ranked Feature Importances */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6">
          <h3 className="text-lg font-semibold text-slate-900">
            Top Predictive Features
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Relative feature weight learned by {currentEval.shortName}.
          </p>

          <div className="mt-5 space-y-3">
            {topImportances.map((item) => (
              <div key={item.key}>
                <div className="flex items-baseline justify-between text-xs mb-1">
                  <span className="font-medium text-slate-800">{item.label}</span>
                  <span className="font-mono tabular-nums text-slate-600">
                    {item.importance.toFixed(0)} / 100
                  </span>
                </div>
                <div className="h-2 bg-slate-100 rounded-xs overflow-hidden">
                  <div
                    className={`h-full ${item.signedWeight >= 0 ? 'bg-blue-700' : 'bg-emerald-600'}`}
                    style={{ width: `${Math.max(4, item.importance)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-blue-700 inline-block" aria-hidden="true" />
              Higher value = Phishing signal
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" aria-hidden="true" />
              Higher value = Safe signal
            </span>
          </div>
        </div>
      </section>

      {/* Held-Out Test Set Predictions & Error Analysis */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
          <div>
            <h3 className="text-lg font-semibold text-slate-900">
              Test Set Predictions &amp; Error Analysis
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Showing {filteredRows.length} of {rows.length} held-out test URLs at threshold {threshold.toFixed(2)}.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md overflow-x-auto">
            {(
              [
                { id: 'ALL', label: `All (${rows.length})` },
                { id: 'ERRORS', label: `Misclassified (${confusion.fp + confusion.fn})` },
                { id: 'TP', label: `TP (${confusion.tp})` },
                { id: 'TN', label: `TN (${confusion.tn})` },
                { id: 'FP', label: `FP (${confusion.fp})` },
                { id: 'FN', label: `FN (${confusion.fn})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setOutcomeFilter(tab.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  outcomeFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredRows.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-md">
            No test URLs fall in the <strong className="text-slate-700">{outcomeFilter}</strong> category at threshold {threshold.toFixed(2)}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-3 font-medium">URL</th>
                  <th className="py-2.5 pr-3 font-medium">Actual</th>
                  <th className="py-2.5 pr-3 font-medium">Predicted</th>
                  <th className="py-2.5 pr-3 font-medium text-right">P(Phish)</th>
                  <th className="py-2.5 pr-3 font-medium text-right">Domain Age</th>
                  <th className="py-2.5 pr-3 font-medium">Outcome</th>
                  <th className="py-2.5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.map((row) => (
                  <tr key={row.record.id} className="hover:bg-slate-50/70">
                    <td
                      className="py-2.5 pr-3 font-mono text-slate-900 max-w-[340px] truncate"
                      title={row.record.url}
                    >
                      {row.record.url}
                    </td>
                    <td
                      className={`py-2.5 pr-3 font-medium whitespace-nowrap ${
                        row.record.label === 1 ? 'text-red-700' : 'text-emerald-700'
                      }`}
                    >
                      {row.record.label === 1 ? 'Phishing' : 'Safe'}
                    </td>
                    <td
                      className={`py-2.5 pr-3 font-medium whitespace-nowrap ${
                        row.predictedLabel === 1 ? 'text-red-700' : 'text-emerald-700'
                      }`}
                    >
                      {row.predictedLabel === 1 ? 'Phishing' : 'Safe'}
                    </td>
                    <td className="py-2.5 pr-3 font-mono tabular-nums text-right text-slate-800 whitespace-nowrap">
                      {(row.phishingProbability * 100).toFixed(1)}%
                    </td>
                    <td className="py-2.5 pr-3 font-mono tabular-nums text-right text-slate-600 whitespace-nowrap">
                      {row.record.domainAgeDays.toLocaleString()} d
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 font-mono font-medium ${
                          row.correct ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {row.correct ? (
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        {row.outcome}
                      </span>
                    </td>
                    <td className="py-2.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onInspectUrl(row.record.url)}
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
        )}
      </section>
    </div>
  );
};
