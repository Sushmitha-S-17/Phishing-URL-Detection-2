import { FEATURE_DEFINITIONS, FEATURE_KEYS } from './featureExtractor';
import {
  ClassificationMetrics,
  ConfusionMatrix,
  CrossValidationSummary,
  EnrichedDatasetRecord,
  FeatureContribution,
  FeatureImportanceItem,
  FeatureMap,
  ModelType,
  PredictionResult,
  RocPoint,
  TestPredictionRow,
  TrainedModelEvaluation,
  UrlLabel,
} from './types';

// Mulberry32 deterministic PRNG for reproducible splits & Random Forest subsampling
function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWithRng<T>(items: T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function stratifiedSplit(
  records: EnrichedDatasetRecord[],
  trainRatio: number,
  seed: number
): { train: EnrichedDatasetRecord[]; test: EnrichedDatasetRecord[] } {
  const rng = createRng(seed);
  const safe = shuffleWithRng(records.filter((r) => r.label === 0), rng);
  const phish = shuffleWithRng(records.filter((r) => r.label === 1), rng);

  const safeTrainCount = Math.max(1, Math.min(safe.length - 1, Math.round(safe.length * trainRatio)));
  const phishTrainCount = Math.max(
    1,
    Math.min(phish.length - 1, Math.round(phish.length * trainRatio))
  );

  const train = shuffleWithRng(
    [...safe.slice(0, safeTrainCount), ...phish.slice(0, phishTrainCount)],
    rng
  );
  const test = shuffleWithRng(
    [...safe.slice(safeTrainCount), ...phish.slice(phishTrainCount)],
    rng
  );

  return { train, test };
}

function featureMapToVector(features: FeatureMap): number[] {
  return FEATURE_KEYS.map((k) => {
    const v = features[k];
    // Log-compress domainAgeDays (0..15000) so linear and Gaussian models separate young vs aged domains cleanly
    if (k === 'domainAgeDays') {
      return Math.log1p(Math.max(0, v));
    }
    return v;
  });
}

function sigmoid(z: number): number {
  if (z >= 0) {
    const ez = Math.exp(-z);
    return 1 / (1 + ez);
  }
  const ez = Math.exp(z);
  return ez / (1 + ez);
}

interface Scaler {
  means: number[];
  stds: number[];
}

function fitScaler(vectors: number[][]): Scaler {
  const d = vectors[0]?.length ?? 0;
  const n = Math.max(1, vectors.length);
  const means = new Array<number>(d).fill(0);
  const stds = new Array<number>(d).fill(1);

  for (let i = 0; i < vectors.length; i++) {
    for (let j = 0; j < d; j++) means[j] += vectors[i][j];
  }
  for (let j = 0; j < d; j++) means[j] /= n;

  for (let j = 0; j < d; j++) {
    let varSum = 0;
    for (let i = 0; i < vectors.length; i++) {
      const diff = vectors[i][j] - means[j];
      varSum += diff * diff;
    }
    const sd = Math.sqrt(varSum / n);
    stds[j] = sd > 1e-6 ? sd : 1;
  }

  return { means, stds };
}

function transformVector(vec: number[], scaler: Scaler): number[] {
  return vec.map((v, j) => (v - scaler.means[j]) / scaler.stds[j]);
}

// ---------- MODEL 1: L2-Regularized Logistic Regression ----------
interface LogisticRegressionArtifact {
  weights: number[];
  bias: number;
  scaler: Scaler;
}

function trainLogisticRegression(train: EnrichedDatasetRecord[]): LogisticRegressionArtifact {
  const Xraw = train.map((r) => featureMapToVector(r.analysis.features));
  const y = train.map((r) => r.label);
  const scaler = fitScaler(Xraw);
  const X = Xraw.map((v) => transformVector(v, scaler));

  const n = X.length;
  const d = FEATURE_KEYS.length;
  const weights = new Array<number>(d).fill(0);
  let bias = 0;

  const learningRate = 0.25;
  const lambda = 0.08; // L2 regularization
  const epochs = 380;

  for (let epoch = 0; epoch < epochs; epoch++) {
    const gradW = new Array<number>(d).fill(0);
    let gradB = 0;

    for (let i = 0; i < n; i++) {
      let z = bias;
      const xi = X[i];
      for (let j = 0; j < d; j++) z += weights[j] * xi[j];
      const pred = sigmoid(z);
      const err = pred - y[i];
      gradB += err;
      for (let j = 0; j < d; j++) {
        gradW[j] += err * xi[j];
      }
    }

    bias -= (learningRate * gradB) / n;
    for (let j = 0; j < d; j++) {
      weights[j] -= learningRate * (gradW[j] / n + (lambda * weights[j]) / n);
    }
  }

  return { weights, bias, scaler };
}

function predictLogisticRegression(
  artifact: LogisticRegressionArtifact,
  features: FeatureMap,
  threshold = 0.5
): PredictionResult {
  const rawVec = featureMapToVector(features);
  const zVec = transformVector(rawVec, artifact.scaler);
  let logit = artifact.bias;
  const contributions: FeatureContribution[] = FEATURE_DEFINITIONS.map((def, j) => {
    const contrib = artifact.weights[j] * zVec[j];
    logit += contrib;
    return {
      key: def.key,
      label: def.label,
      value: features[def.key],
      contribution: Number(contrib.toFixed(4)),
      direction: contrib > 0.05 ? 'phishing' : contrib < -0.05 ? 'safe' : 'neutral',
    };
  });

  contributions.sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));
  const prob = sigmoid(logit);
  const label: UrlLabel = prob >= threshold ? 1 : 0;

  return {
    model: 'logistic_regression',
    label,
    labelText: label === 1 ? 'Phishing' : 'Safe',
    phishingProbability: prob,
    confidence: label === 1 ? prob : 1 - prob,
    thresholdUsed: threshold,
    contributions,
    modelDetail: `Logit z = ${logit.toFixed(2)} (bias ${artifact.bias.toFixed(2)})`,
  };
}

// ---------- MODEL 2: Random Forest (Bagged CART Decision Trees) ----------
interface CartNode {
  isLeaf: boolean;
  phishingProb: number;
  featureIdx?: number;
  threshold?: number;
  left?: CartNode;
  right?: CartNode;
}

interface RandomForestArtifact {
  trees: CartNode[];
  featureImportancesRaw: number[];
  directionalSign: number[];
  scaler: Scaler;
}

function giniImpurity(posCount: number, total: number): number {
  if (total === 0) return 0;
  const p = posCount / total;
  return 1 - p * p - (1 - p) * (1 - p);
}

function buildCartTree(
  X: number[][],
  y: UrlLabel[],
  indices: number[],
  depth: number,
  maxDepth: number,
  minLeaf: number,
  featureSubsetSize: number,
  rng: () => number,
  importanceAccumulator: number[]
): CartNode {
  const n = indices.length;
  let posCount = 0;
  for (let i = 0; i < n; i++) {
    if (y[indices[i]] === 1) posCount++;
  }
  const prob = n > 0 ? posCount / n : 0.5;

  if (depth >= maxDepth || n < minLeaf * 2 || posCount === 0 || posCount === n) {
    return { isLeaf: true, phishingProb: prob };
  }

  const d = X[0].length;
  const allFeatures = Array.from({ length: d }, (_, idx) => idx);
  const candidateFeatures = shuffleWithRng(allFeatures, rng).slice(0, featureSubsetSize);

  const parentGini = giniImpurity(posCount, n);
  let bestGain = 0;
  let bestFeature = -1;
  let bestThreshold = 0;
  let bestLeft: number[] = [];
  let bestRight: number[] = [];

  for (const fIdx of candidateFeatures) {
    const vals = Array.from(new Set(indices.map((idx) => X[idx][fIdx]))).sort((a, b) => a - b);
    if (vals.length < 2) continue;

    // Sample up to 12 midpoints for speed
    const step = Math.max(1, Math.floor((vals.length - 1) / 12));
    for (let v = 0; v < vals.length - 1; v += step) {
      const thresh = (vals[v] + vals[v + 1]) / 2;
      const left: number[] = [];
      const right: number[] = [];
      let leftPos = 0;
      let rightPos = 0;

      for (let i = 0; i < n; i++) {
        const idx = indices[i];
        if (X[idx][fIdx] <= thresh) {
          left.push(idx);
          if (y[idx] === 1) leftPos++;
        } else {
          right.push(idx);
          if (y[idx] === 1) rightPos++;
        }
      }

      if (left.length < minLeaf || right.length < minLeaf) continue;

      const weightedGini =
        (left.length / n) * giniImpurity(leftPos, left.length) +
        (right.length / n) * giniImpurity(rightPos, right.length);
      const gain = parentGini - weightedGini;

      if (gain > bestGain) {
        bestGain = gain;
        bestFeature = fIdx;
        bestThreshold = thresh;
        bestLeft = left;
        bestRight = right;
      }
    }
  }

  if (bestFeature === -1 || bestGain <= 1e-6) {
    return { isLeaf: true, phishingProb: prob };
  }

  importanceAccumulator[bestFeature] += bestGain * n;

  return {
    isLeaf: false,
    phishingProb: prob,
    featureIdx: bestFeature,
    threshold: bestThreshold,
    left: buildCartTree(
      X,
      y,
      bestLeft,
      depth + 1,
      maxDepth,
      minLeaf,
      featureSubsetSize,
      rng,
      importanceAccumulator
    ),
    right: buildCartTree(
      X,
      y,
      bestRight,
      depth + 1,
      maxDepth,
      minLeaf,
      featureSubsetSize,
      rng,
      importanceAccumulator
    ),
  };
}

function traverseTreeWithPath(
  node: CartNode,
  vec: number[],
  deltas: number[]
): number {
  let curr = node;
  while (!curr.isLeaf && curr.featureIdx !== undefined && curr.threshold !== undefined) {
    const next = vec[curr.featureIdx] <= curr.threshold ? curr.left! : curr.right!;
    // Track exact probability delta contributed by each split feature along the decision path (Saabas attribution)
    deltas[curr.featureIdx] += next.phishingProb - curr.phishingProb;
    curr = next;
  }
  return curr.phishingProb;
}

function trainRandomForest(train: EnrichedDatasetRecord[], seed: number): RandomForestArtifact {
  const X = train.map((r) => featureMapToVector(r.analysis.features));
  const y = train.map((r) => r.label);
  const scaler = fitScaler(X);
  const n = X.length;
  const d = FEATURE_KEYS.length;
  const rng = createRng(seed + 7919);

  const numTrees = 25;
  const maxDepth = 6;
  const minLeaf = 2;
  const featureSubsetSize = Math.max(4, Math.round(Math.sqrt(d)) + 1);

  const trees: CartNode[] = [];
  const importanceAccumulator = new Array<number>(d).fill(0);

  for (let t = 0; t < numTrees; t++) {
    const bootstrapIndices: number[] = [];
    for (let i = 0; i < n; i++) {
      bootstrapIndices.push(Math.floor(rng() * n));
    }
    trees.push(
      buildCartTree(
        X,
        y,
        bootstrapIndices,
        0,
        maxDepth,
        minLeaf,
        featureSubsetSize,
        rng,
        importanceAccumulator
      )
    );
  }

  // Compute class-mean sign for display orientation
  const directionalSign = FEATURE_KEYS.map((_, j) => {
    let s0 = 0;
    let c0 = 0;
    let s1 = 0;
    let c1 = 0;
    for (let i = 0; i < n; i++) {
      if (y[i] === 0) {
        s0 += X[i][j];
        c0++;
      } else {
        s1 += X[i][j];
        c1++;
      }
    }
    const m0 = c0 ? s0 / c0 : 0;
    const m1 = c1 ? s1 / c1 : 0;
    return m1 >= m0 ? 1 : -1;
  });

  return { trees, featureImportancesRaw: importanceAccumulator, directionalSign, scaler };
}

function predictRandomForest(
  artifact: RandomForestArtifact,
  features: FeatureMap,
  threshold = 0.5
): PredictionResult {
  const vec = featureMapToVector(features);
  const d = FEATURE_KEYS.length;
  const deltas = new Array<number>(d).fill(0);

  let probSum = 0;
  let phishingVotes = 0;

  for (const tree of artifact.trees) {
    const p = traverseTreeWithPath(tree, vec, deltas);
    probSum += p;
    if (p >= 0.5) phishingVotes++;
  }

  const numTrees = artifact.trees.length;
  const prob = probSum / numTrees;
  const label: UrlLabel = prob >= threshold ? 1 : 0;

  const contributions: FeatureContribution[] = FEATURE_DEFINITIONS.map((def, j) => {
    const avgDelta = deltas[j] / numTrees;
    return {
      key: def.key,
      label: def.label,
      value: features[def.key],
      contribution: Number((avgDelta * 4).toFixed(4)),
      direction: avgDelta > 0.01 ? 'phishing' : avgDelta < -0.01 ? 'safe' : 'neutral',
    };
  });

  contributions.sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));

  return {
    model: 'random_forest',
    label,
    labelText: label === 1 ? 'Phishing' : 'Safe',
    phishingProbability: prob,
    confidence: label === 1 ? prob : 1 - prob,
    thresholdUsed: threshold,
    contributions,
    modelDetail: `${phishingVotes} of ${numTrees} decision trees voted Phishing`,
  };
}

// ---------- MODEL 3: Gaussian Naive Bayes ----------
interface NaiveBayesArtifact {
  priorPos: number;
  priorNeg: number;
  meanPos: number[];
  varPos: number[];
  meanNeg: number[];
  varNeg: number[];
}

function trainNaiveBayes(train: EnrichedDatasetRecord[]): NaiveBayesArtifact {
  const X = train.map((r) => featureMapToVector(r.analysis.features));
  const y = train.map((r) => r.label);
  const d = FEATURE_KEYS.length;

  const posRows = X.filter((_, i) => y[i] === 1);
  const negRows = X.filter((_, i) => y[i] === 0);

  const priorPos = Math.max(0.01, posRows.length / Math.max(1, X.length));
  const priorNeg = Math.max(0.01, negRows.length / Math.max(1, X.length));

  const computeStats = (rows: number[][]) => {
    const means = new Array<number>(d).fill(0);
    const vars = new Array<number>(d).fill(1);
    const n = Math.max(1, rows.length);
    for (let i = 0; i < rows.length; i++) {
      for (let j = 0; j < d; j++) means[j] += rows[i][j];
    }
    for (let j = 0; j < d; j++) means[j] /= n;

    for (let j = 0; j < d; j++) {
      let s = 0;
      for (let i = 0; i < rows.length; i++) {
        const diff = rows[i][j] - means[j];
        s += diff * diff;
      }
      // Variance smoothing prevents zero-variance division issues on rare binary flags
      vars[j] = s / n + 0.08;
    }
    return { means, vars };
  };

  const posStats = computeStats(posRows);
  const negStats = computeStats(negRows);

  return {
    priorPos,
    priorNeg,
    meanPos: posStats.means,
    varPos: posStats.vars,
    meanNeg: negStats.means,
    varNeg: negStats.vars,
  };
}

function gaussianLogPdf(x: number, mean: number, variance: number): number {
  return -0.5 * Math.log(2 * Math.PI * variance) - ((x - mean) * (x - mean)) / (2 * variance);
}

function predictNaiveBayes(
  artifact: NaiveBayesArtifact,
  features: FeatureMap,
  threshold = 0.5
): PredictionResult {
  const vec = featureMapToVector(features);
  let logOdds = Math.log(artifact.priorPos / artifact.priorNeg);

  const contributions: FeatureContribution[] = FEATURE_DEFINITIONS.map((def, j) => {
    const lpPos = gaussianLogPdf(vec[j], artifact.meanPos[j], artifact.varPos[j]);
    const lpNeg = gaussianLogPdf(vec[j], artifact.meanNeg[j], artifact.varNeg[j]);
    const llr = Math.max(-6, Math.min(6, lpPos - lpNeg));
    logOdds += llr;
    return {
      key: def.key,
      label: def.label,
      value: features[def.key],
      contribution: Number(llr.toFixed(4)),
      direction: llr > 0.08 ? 'phishing' : llr < -0.08 ? 'safe' : 'neutral',
    };
  });

  contributions.sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));
  const prob = sigmoid(logOdds);
  const label: UrlLabel = prob >= threshold ? 1 : 0;

  return {
    model: 'naive_bayes',
    label,
    labelText: label === 1 ? 'Phishing' : 'Safe',
    phishingProbability: prob,
    confidence: label === 1 ? prob : 1 - prob,
    thresholdUsed: threshold,
    contributions,
    modelDetail: `Log-likelihood ratio = ${logOdds.toFixed(2)}`,
  };
}

// ---------- METRICS, ROC CURVE, & 5-FOLD CROSS-VALIDATION ----------
export function computeConfusionAndMetrics(
  probs: number[],
  labels: UrlLabel[],
  threshold = 0.5,
  rocAuc?: number
): ClassificationMetrics {
  let tp = 0;
  let tn = 0;
  let fp = 0;
  let fn = 0;

  for (let i = 0; i < labels.length; i++) {
    const pred: UrlLabel = probs[i] >= threshold ? 1 : 0;
    const actual = labels[i];
    if (actual === 1 && pred === 1) tp++;
    else if (actual === 0 && pred === 0) tn++;
    else if (actual === 0 && pred === 1) fp++;
    else fn++;
  }

  const total = Math.max(1, tp + tn + fp + fn);
  const accuracy = (tp + tn) / total;
  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const specificity = tn + fp > 0 ? tn / (tn + fp) : 0;
  const f1Score = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

  const computedAuc = rocAuc ?? computeRocAndAuc(probs, labels).auc;
  const confusion: ConfusionMatrix = { tp, tn, fp, fn };

  return {
    accuracy,
    precision,
    recall,
    f1Score,
    specificity,
    rocAuc: computedAuc,
    confusion,
  };
}

export function computeRocAndAuc(
  probs: number[],
  labels: UrlLabel[]
): { curve: RocPoint[]; auc: number } {
  const totalPos = labels.filter((l) => l === 1).length;
  const totalNeg = labels.length - totalPos;

  const thresholds = Array.from(new Set([1.01, ...probs, 0.0, -0.01])).sort((a, b) => b - a);
  const points: RocPoint[] = thresholds.map((t) => {
    let tp = 0;
    let fp = 0;
    for (let i = 0; i < labels.length; i++) {
      if (probs[i] >= t) {
        if (labels[i] === 1) tp++;
        else fp++;
      }
    }
    return {
      threshold: Math.max(0, Math.min(1, t)),
      tpr: totalPos > 0 ? tp / totalPos : 0,
      fpr: totalNeg > 0 ? fp / totalNeg : 0,
    };
  });

  // Trapezoidal integration for AUC
  let auc = 0;
  for (let i = 1; i < points.length; i++) {
    const dx = points[i].fpr - points[i - 1].fpr;
    const avgY = (points[i].tpr + points[i - 1].tpr) / 2;
    auc += dx * avgY;
  }

  return { curve: points, auc: Math.max(0, Math.min(1, auc)) };
}

export function evaluateTestRowsAtThreshold(
  testRows: TestPredictionRow[],
  threshold: number,
  rocAuc: number
): { metrics: ClassificationMetrics; rows: TestPredictionRow[] } {
  const updatedRows: TestPredictionRow[] = testRows.map((row) => {
    const predictedLabel: UrlLabel = row.phishingProbability >= threshold ? 1 : 0;
    const actual = row.record.label;
    const outcome: 'TP' | 'TN' | 'FP' | 'FN' =
      actual === 1 && predictedLabel === 1
        ? 'TP'
        : actual === 0 && predictedLabel === 0
          ? 'TN'
          : actual === 0 && predictedLabel === 1
            ? 'FP'
            : 'FN';
    return {
      ...row,
      predictedLabel,
      correct: predictedLabel === actual,
      outcome,
    };
  });

  const probs = updatedRows.map((r) => r.phishingProbability);
  const labels = updatedRows.map((r) => r.record.label);
  const metrics = computeConfusionAndMetrics(probs, labels, threshold, rocAuc);

  return { metrics, rows: updatedRows };
}

function runStratifiedKFoldCV(
  records: EnrichedDatasetRecord[],
  modelType: ModelType,
  folds = 5,
  seed = 42
): CrossValidationSummary {
  const rng = createRng(seed + 1337);
  const safe = shuffleWithRng(records.filter((r) => r.label === 0), rng);
  const phish = shuffleWithRng(records.filter((r) => r.label === 1), rng);

  const safeBuckets: EnrichedDatasetRecord[][] = Array.from({ length: folds }, () => []);
  const phishBuckets: EnrichedDatasetRecord[][] = Array.from({ length: folds }, () => []);

  safe.forEach((rec, i) => safeBuckets[i % folds].push(rec));
  phish.forEach((rec, i) => phishBuckets[i % folds].push(rec));

  const foldAccuracies: number[] = [];
  const foldF1s: number[] = [];

  for (let k = 0; k < folds; k++) {
    const valSet = [...safeBuckets[k], ...phishBuckets[k]];
    const trainSet: EnrichedDatasetRecord[] = [];
    for (let j = 0; j < folds; j++) {
      if (j !== k) trainSet.push(...safeBuckets[j], ...phishBuckets[j]);
    }
    if (trainSet.length < 4 || valSet.length < 2) continue;

    let predictor: (features: FeatureMap) => PredictionResult;
    if (modelType === 'logistic_regression') {
      const art = trainLogisticRegression(trainSet);
      predictor = (f) => predictLogisticRegression(art, f, 0.5);
    } else if (modelType === 'random_forest') {
      const art = trainRandomForest(trainSet, seed + k * 31);
      predictor = (f) => predictRandomForest(art, f, 0.5);
    } else {
      const art = trainNaiveBayes(trainSet);
      predictor = (f) => predictNaiveBayes(art, f, 0.5);
    }

    const probs = valSet.map((r) => predictor(r.analysis.features).phishingProbability);
    const labels = valSet.map((r) => r.label);
    const m = computeConfusionAndMetrics(probs, labels, 0.5);
    foldAccuracies.push(m.accuracy);
    foldF1s.push(m.f1Score);
  }

  const meanAccuracy =
    foldAccuracies.reduce((acc, v) => acc + v, 0) / Math.max(1, foldAccuracies.length);
  const meanF1 = foldF1s.reduce((acc, v) => acc + v, 0) / Math.max(1, foldF1s.length);
  const variance =
    foldAccuracies.reduce((acc, v) => acc + (v - meanAccuracy) ** 2, 0) /
    Math.max(1, foldAccuracies.length);

  return {
    folds: foldAccuracies.length,
    meanAccuracy,
    stdAccuracy: Math.sqrt(variance),
    meanF1,
    foldAccuracies,
  };
}

function normalizeFeatureImportances(rawWeights: number[]): FeatureImportanceItem[] {
  const maxAbs = Math.max(1e-6, ...rawWeights.map((w) => Math.abs(w)));
  return FEATURE_DEFINITIONS.map((def, j) => ({
    key: def.key,
    label: def.label,
    shortLabel: def.shortLabel,
    importance: Number(((Math.abs(rawWeights[j]) / maxAbs) * 100).toFixed(1)),
    signedWeight: Number(rawWeights[j].toFixed(4)),
  })).sort((a, b) => b.importance - a.importance);
}

export function trainAndEvaluateSuite(
  records: EnrichedDatasetRecord[],
  trainRatio = 0.75,
  seed = 42
): Record<ModelType, TrainedModelEvaluation> {
  const { train, test } = stratifiedSplit(records, trainRatio, seed);

  // 1. Logistic Regression
  const t0Lr = performance.now();
  const lrArtifact = trainLogisticRegression(train);
  const lrTime = Math.max(0.4, performance.now() - t0Lr);
  const lrPredict = (f: FeatureMap, threshold = 0.5) =>
    predictLogisticRegression(lrArtifact, f, threshold);

  // 2. Random Forest
  const t0Rf = performance.now();
  const rfArtifact = trainRandomForest(train, seed);
  const rfTime = Math.max(0.8, performance.now() - t0Rf);
  const rfPredict = (f: FeatureMap, threshold = 0.5) =>
    predictRandomForest(rfArtifact, f, threshold);

  // 3. Gaussian Naive Bayes
  const t0Nb = performance.now();
  const nbArtifact = trainNaiveBayes(train);
  const nbTime = Math.max(0.2, performance.now() - t0Nb);
  const nbPredict = (f: FeatureMap, threshold = 0.5) =>
    predictNaiveBayes(nbArtifact, f, threshold);

  const buildEval = (
    modelType: ModelType,
    displayName: string,
    shortName: string,
    description: string,
    trainTimeMs: number,
    predictFn: (f: FeatureMap, threshold?: number) => PredictionResult,
    rawFeatureWeights: number[]
  ): TrainedModelEvaluation => {
    const probs = test.map((r) => predictFn(r.analysis.features, 0.5).phishingProbability);
    const labels = test.map((r) => r.label);
    const { curve, auc } = computeRocAndAuc(probs, labels);
    const metrics = computeConfusionAndMetrics(probs, labels, 0.5, auc);

    const testRows: TestPredictionRow[] = test.map((record, i) => {
      const predictedLabel: UrlLabel = probs[i] >= 0.5 ? 1 : 0;
      const actual = record.label;
      const outcome: 'TP' | 'TN' | 'FP' | 'FN' =
        actual === 1 && predictedLabel === 1
          ? 'TP'
          : actual === 0 && predictedLabel === 0
            ? 'TN'
            : actual === 0 && predictedLabel === 1
              ? 'FP'
              : 'FN';
      return {
        record,
        phishingProbability: probs[i],
        predictedLabel,
        correct: predictedLabel === actual,
        outcome,
      };
    });

    const crossValidation = runStratifiedKFoldCV(records, modelType, 5, seed);

    return {
      modelType,
      displayName,
      shortName,
      description,
      trainSize: train.length,
      testSize: test.length,
      trainTimeMs: Number(trainTimeMs.toFixed(1)),
      metrics,
      rocCurve: curve,
      testRows,
      featureImportances: normalizeFeatureImportances(rawFeatureWeights),
      crossValidation,
      predict: predictFn,
    };
  };

  // Naive Bayes feature separation weight (standardized class mean difference)
  const nbSignedWeights = FEATURE_KEYS.map((_, j) => {
    const pooledStd = Math.sqrt((nbArtifact.varPos[j] + nbArtifact.varNeg[j]) / 2);
    return (nbArtifact.meanPos[j] - nbArtifact.meanNeg[j]) / Math.max(0.1, pooledStd);
  });

  const rfSignedWeights = rfArtifact.featureImportancesRaw.map(
    (imp, j) => imp * rfArtifact.directionalSign[j]
  );

  return {
    random_forest: buildEval(
      'random_forest',
      'Random Forest (25 CART Trees)',
      'Random Forest',
      'Bootstrap-aggregated ensemble of 25 Gini-impurity decision trees with random feature subsampling. Captures non-linear feature interactions.',
      rfTime,
      rfPredict,
      rfSignedWeights
    ),
    logistic_regression: buildEval(
      'logistic_regression',
      'Logistic Regression (L2 Regularized)',
      'Logistic Regression',
      'Standardized linear classifier trained via L2-regularized gradient descent. Produces calibrated probabilities and exact per-feature log-odds weights.',
      lrTime,
      lrPredict,
      lrArtifact.weights
    ),
    naive_bayes: buildEval(
      'naive_bayes',
      'Gaussian Naive Bayes',
      'Naive Bayes',
      'Probabilistic generative baseline modeling class-conditional Gaussian distributions over URL lexical and domain-age features.',
      nbTime,
      nbPredict,
      nbSignedWeights
    ),
  };
}
