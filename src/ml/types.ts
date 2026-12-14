export type UrlLabel = 0 | 1; // 0 = Safe, 1 = Phishing

export type FeatureKey =
  | 'urlLength'
  | 'hostnameLength'
  | 'pathQueryLength'
  | 'specialCharCount'
  | 'hasIpAddress'
  | 'domainAgeDays'
  | 'subdomainCount'
  | 'isHttps'
  | 'hasAtSymbol'
  | 'hasHyphenInDomain'
  | 'hasDoubleSlashRedirect'
  | 'isShortened'
  | 'hasSuspiciousTld'
  | 'urlEntropy'
  | 'suspiciousKeywordCount'
  | 'brandImpersonation'
  | 'digitRatioHost'
  | 'hasPunycode';

export interface FeatureDefinition {
  key: FeatureKey;
  label: string;
  shortLabel: string;
  category: 'Length & Structure' | 'Special Characters' | 'Host & Domain' | 'Lexical & Threat';
  unit: string;
  isBinary: boolean;
  description: string;
  higherMeansPhishing: boolean;
}

export type FeatureMap = Record<FeatureKey, number>;

export interface UrlSegmentToken {
  text: string;
  type:
    | 'scheme'
    | 'separator'
    | 'userinfo'
    | 'subdomain'
    | 'domain'
    | 'tld'
    | 'port'
    | 'path'
    | 'query'
    | 'fragment';
  start: number;
  end: number;
  risk: 'neutral' | 'caution' | 'high';
  note?: string;
}

export interface SpecialCharBreakdown {
  char: string;
  label: string;
  count: number;
}

export interface ExtractedUrlAnalysis {
  rawUrl: string;
  normalizedUrl: string;
  scheme: string;
  hostname: string;
  rootDomain: string;
  tld: string;
  subdomain: string;
  path: string;
  query: string;
  features: FeatureMap;
  featureVector: number[];
  segments: UrlSegmentToken[];
  matchedKeywords: string[];
  impersonatedBrands: string[];
  specialCharBreakdown: SpecialCharBreakdown[];
  charFrequencyTop: Array<{ char: string; count: number; probability: number }>;
  domainAgeSource: 'rdap' | 'dataset' | 'estimated' | 'manual';
  domainRegistrationDate?: string | null;
  domainRegistrar?: string | null;
}

export interface DatasetRecord {
  id: string;
  url: string;
  label: UrlLabel;
  domainAgeDays: number;
  category: string;
  source: 'UCI/Kaggle Benchmark' | 'Custom CSV';
}

export interface EnrichedDatasetRecord extends DatasetRecord {
  analysis: ExtractedUrlAnalysis;
}

export type ModelType = 'logistic_regression' | 'random_forest' | 'naive_bayes';

export interface FeatureContribution {
  key: FeatureKey;
  label: string;
  value: number;
  contribution: number; // positive pushes toward phishing, negative toward safe
  direction: 'phishing' | 'safe' | 'neutral';
}

export interface PredictionResult {
  model: ModelType;
  label: UrlLabel;
  labelText: 'Safe' | 'Phishing';
  phishingProbability: number;
  confidence: number;
  thresholdUsed: number;
  contributions: FeatureContribution[];
  modelDetail?: string;
}

export interface ConfusionMatrix {
  tp: number; // True Phishing predicted Phishing
  tn: number; // True Safe predicted Safe
  fp: number; // True Safe predicted Phishing
  fn: number; // True Phishing predicted Safe
}

export interface RocPoint {
  threshold: number;
  fpr: number;
  tpr: number;
}

export interface ClassificationMetrics {
  accuracy: number;
  precision: number;
  recall: number;
  f1Score: number;
  specificity: number;
  rocAuc: number;
  confusion: ConfusionMatrix;
}

export interface TestPredictionRow {
  record: EnrichedDatasetRecord;
  phishingProbability: number;
  predictedLabel: UrlLabel;
  correct: boolean;
  outcome: 'TP' | 'TN' | 'FP' | 'FN';
}

export interface CrossValidationSummary {
  folds: number;
  meanAccuracy: number;
  stdAccuracy: number;
  meanF1: number;
  foldAccuracies: number[];
}

export interface FeatureImportanceItem {
  key: FeatureKey;
  label: string;
  shortLabel: string;
  importance: number; // normalized 0..100
  signedWeight: number; // positive = phishing indicator, negative = safe indicator
}

export interface TrainedModelEvaluation {
  modelType: ModelType;
  displayName: string;
  shortName: string;
  description: string;
  trainSize: number;
  testSize: number;
  trainTimeMs: number;
  metrics: ClassificationMetrics;
  rocCurve: RocPoint[];
  testRows: TestPredictionRow[];
  featureImportances: FeatureImportanceItem[];
  crossValidation: CrossValidationSummary;
  predict: (features: FeatureMap, threshold?: number) => PredictionResult;
}

export interface FeatureComparisonStat {
  key: FeatureKey;
  label: string;
  shortLabel: string;
  category: FeatureDefinition['category'];
  unit: string;
  isBinary: boolean;
  safeMean: number;
  phishingMean: number;
  safeMedian: number;
  phishingMedian: number;
  safeStd: number;
  phishingStd: number;
  safeP90: number;
  phishingP90: number;
  separationScore: number; // Cohen's d effect size magnitude
}
