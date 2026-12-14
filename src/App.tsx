import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Database,
  Download,
  FileSpreadsheet,
  Menu,
  Scale,
  Search,
  X,
} from 'lucide-react';
import { AccuracyReportView } from './components/AccuracyReportView';
import { BatchScannerView } from './components/BatchScannerView';
import { DatasetView } from './components/DatasetView';
import { FeatureAnalysisView } from './components/FeatureAnalysisView';
import { ScannerView } from './components/ScannerView';
import { trainAndEvaluateSuite } from './ml/classifiers';
import { BENCHMARK_DATASET, enrichDataset } from './ml/dataset';
import { computeFeatureComparisons } from './ml/statistics';
import { DatasetRecord, ModelType } from './ml/types';

type TabId = 'scanner' | 'analysis' | 'accuracy' | 'batch' | 'dataset';

const NAV_ITEMS: Array<{
  id: TabId;
  label: string;
  breadcrumb: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'scanner', label: 'URL Scanner', breadcrumb: 'Feature Extractor & Live Classifier', icon: Search },
  { id: 'analysis', label: 'Feature Analysis', breadcrumb: 'Phishing vs. Safe Comparative Study', icon: BarChart3 },
  { id: 'accuracy', label: 'Accuracy Report', breadcrumb: 'Confusion Matrix, ROC & Validation', icon: Scale },
  { id: 'batch', label: 'Batch Classifier', breadcrumb: 'Bulk URL Classification', icon: FileSpreadsheet },
  { id: 'dataset', label: 'Dataset & Training', breadcrumb: 'Corpus Explorer & Model Training', icon: Database },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('scanner');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Dataset & ML pipeline state
  const [rawRecords, setRawRecords] = useState<DatasetRecord[]>(BENCHMARK_DATASET);
  const [isCustomDataset, setIsCustomDataset] = useState(false);
  const [trainRatio, setTrainRatio] = useState<number>(0.75);
  const [seed, setSeed] = useState<number>(42);
  const [activeModel, setActiveModel] = useState<ModelType>('random_forest');
  const [threshold, setThreshold] = useState<number>(0.5);
  const [inspectedUrl, setInspectedUrl] = useState<string | undefined>(undefined);

  const enrichedRecords = useMemo(() => enrichDataset(rawRecords), [rawRecords]);

  const featureStats = useMemo(
    () => computeFeatureComparisons(enrichedRecords),
    [enrichedRecords]
  );

  const models = useMemo(
    () => trainAndEvaluateSuite(enrichedRecords, trainRatio, seed),
    [enrichedRecords, trainRatio, seed]
  );

  const activeNav = NAV_ITEMS.find((item) => item.id === activeTab) ?? NAV_ITEMS[0];
  const currentModelEval = models[activeModel];

  const handleInspectUrl = (url: string) => {
    setInspectedUrl(url);
    setActiveTab('scanner');
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleUploadCustomDataset = (records: DatasetRecord[]) => {
    setRawRecords(records);
    setIsCustomDataset(true);
  };

  const handleResetBenchmark = () => {
    setRawRecords(BENCHMARK_DATASET);
    setIsCustomDataset(false);
  };

  const handleExportReport = () => {
    const report = {
      generatedAt: new Date().toISOString(),
      dataset: {
        source: isCustomDataset ? 'Custom CSV Upload' : 'UCI / Kaggle Phishing URL Benchmark',
        totalRecords: enrichedRecords.length,
        safeRecords: enrichedRecords.filter((r) => r.label === 0).length,
        phishingRecords: enrichedRecords.filter((r) => r.label === 1).length,
        trainTestSplit: `${Math.round(trainRatio * 100)}/${Math.round((1 - trainRatio) * 100)}`,
        seed,
      },
      activeClassifier: activeModel,
      decisionThreshold: threshold,
      models: Object.values(models).map((m) => ({
        model: m.displayName,
        trainSize: m.trainSize,
        testSize: m.testSize,
        trainTimeMs: m.trainTimeMs,
        metricsAt050: m.metrics,
        fiveFoldCrossValidation: m.crossValidation,
        topFeatures: m.featureImportances.slice(0, 10),
      })),
      featureComparison: featureStats,
    };

    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `phishlens-accuracy-report-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar Navigation */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="h-16 px-6 flex items-center border-b border-slate-200">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
            PhishLens
          </span>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1" aria-label="Workspace sections">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-blue-50 text-blue-800'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-blue-700' : 'text-slate-400'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Grounded Active Model Summary (real values, zero fake telemetry) */}
        <div className="p-4 m-3 bg-slate-50 border border-slate-200 rounded-md space-y-2 text-xs">
          <div className="font-semibold text-slate-800">{currentModelEval.shortName}</div>
          <div className="flex items-center justify-between text-slate-600">
            <span>Test Accuracy</span>
            <span className="font-mono tabular-nums font-semibold text-slate-900">
              {(currentModelEval.metrics.accuracy * 100).toFixed(1)}%
            </span>
          </div>
          <div className="flex items-center justify-between text-slate-600">
            <span>5-Fold CV</span>
            <span className="font-mono tabular-nums text-slate-900">
              {(currentModelEval.crossValidation.meanAccuracy * 100).toFixed(1)}%
            </span>
          </div>
          <div className="flex items-center justify-between text-slate-600">
            <span>ROC-AUC</span>
            <span className="font-mono tabular-nums text-slate-900">
              {currentModelEval.metrics.rocAuc.toFixed(3)}
            </span>
          </div>
          <div className="pt-2 border-t border-slate-200 text-[11px] text-slate-500 font-mono tabular-nums">
            {enrichedRecords.length} URLs · 18 features
          </div>
        </div>
      </aside>

      {/* Mobile Drawer Navigation */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-[80vw] bg-white h-full flex flex-col border-r border-slate-200 z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200">
              <span className="font-display text-lg font-bold tracking-tight text-slate-900">
                PhishLens
              </span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-blue-50 text-blue-800'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-blue-700' : 'text-slate-400'}`} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Workspace Column */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb on left, 1 primary action on right */}
        <header className="sticky top-0 z-20 h-16 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-semibold text-slate-900 whitespace-nowrap shrink-0">
                {activeNav.label}
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="text-slate-500 truncate hidden sm:inline">
                {activeNav.breadcrumb}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleExportReport}
            className="px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Export Report
          </button>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-8 py-8">
          {activeTab === 'scanner' && (
            <ScannerView
              models={models}
              activeModel={activeModel}
              onSelectModel={setActiveModel}
              threshold={threshold}
              featureStats={featureStats}
              initialUrl={inspectedUrl}
            />
          )}

          {activeTab === 'analysis' && (
            <FeatureAnalysisView
              records={enrichedRecords}
              featureStats={featureStats}
            />
          )}

          {activeTab === 'accuracy' && (
            <AccuracyReportView
              models={models}
              activeModel={activeModel}
              onSelectModel={setActiveModel}
              threshold={threshold}
              onChangeThreshold={setThreshold}
              onInspectUrl={handleInspectUrl}
            />
          )}

          {activeTab === 'batch' && (
            <BatchScannerView
              models={models}
              activeModel={activeModel}
              threshold={threshold}
              onInspectUrl={handleInspectUrl}
            />
          )}

          {activeTab === 'dataset' && (
            <DatasetView
              records={enrichedRecords}
              isCustomDataset={isCustomDataset}
              trainRatio={trainRatio}
              seed={seed}
              onChangeTrainRatio={setTrainRatio}
              onReshuffleSeed={() => setSeed((s) => s + 17)}
              onUploadCustomDataset={handleUploadCustomDataset}
              onResetBenchmark={handleResetBenchmark}
              onInspectUrl={handleInspectUrl}
            />
          )}
        </main>
      </div>
    </div>
  );
}
