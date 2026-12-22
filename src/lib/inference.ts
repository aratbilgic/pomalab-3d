import type { ModelData } from '../data/pomalabModel.ts';

export type QualityLabel = 'good' | 'bad';

export interface PredictionResult {
  quality: QualityLabel;
  probabilities: {
    good: number;
    bad: number;
  };
  confidence: number;
}

export interface DetailedPredictionResult extends PredictionResult {
  decisionScore: number;
  calibratedLogit: number;
  scaled: number[];
}

export interface ValidationError {
  error: string;
  fields?: Record<string, string>;
}

export function predict(model: ModelData, inputs: Record<string, number>): PredictionResult {
  const x = model.features.map((f, i) => inputs[f] * model.scale[i] + model.offset[i]);
  let score = model.intercept;
  for (let i = 0; i < model.support_vectors.length; i++) {
    const sv = model.support_vectors[i];
    let d = 0;
    for (let j = 0; j < x.length; j++) {
      const diff = x[j] - sv[j];
      d += diff * diff;
    }
    score += model.dual_coef[i] * Math.exp(-model.gamma * d);
  }
  const z = model.calibration.coefficient * score + model.calibration.intercept;
  const bad = 1 / (1 + Math.exp(-z));
  const good = 1 - bad;
  return {
    quality: bad >= 0.5 ? 'bad' : 'good',
    probabilities: { good, bad },
    confidence: Math.max(good, bad),
  };
}

export function predictDetailed(
  model: ModelData,
  inputs: Record<string, number>,
): DetailedPredictionResult {
  const scaled = model.features.map((f, i) => inputs[f] * model.scale[i] + model.offset[i]);
  let score = model.intercept;
  for (let i = 0; i < model.support_vectors.length; i++) {
    const sv = model.support_vectors[i];
    let d = 0;
    for (let j = 0; j < scaled.length; j++) {
      const diff = scaled[j] - sv[j];
      d += diff * diff;
    }
    score += model.dual_coef[i] * Math.exp(-model.gamma * d);
  }
  const z = model.calibration.coefficient * score + model.calibration.intercept;
  const bad = 1 / (1 + Math.exp(-z));
  const good = 1 - bad;
  return {
    quality: bad >= 0.5 ? 'bad' : 'good',
    probabilities: { good, bad },
    confidence: Math.max(good, bad),
    decisionScore: score,
    calibratedLogit: z,
    scaled,
  };
}

export function validate(
  model: ModelData,
  inputs: unknown,
): ValidationError | null {
  if (!inputs || typeof inputs !== 'object' || Array.isArray(inputs)) {
    return { error: 'JSON nesnesi gerekli.' };
  }
  const rec = inputs as Record<string, unknown>;
  const errors: Record<string, string> = {};
  for (const f of model.features) {
    const val = rec[f];
    const { min, max } = model.ranges[f];
    if (typeof val !== 'number' || !Number.isFinite(val)) {
      errors[f] = 'Geçerli bir sayı girin.';
    } else if (val < min || val > max) {
      errors[f] = `Değer ${min.toFixed(4)} ile ${max.toFixed(4)} arasında olmalı.`;
    }
  }
  return Object.keys(errors).length ? { error: 'Girişleri kontrol edin.', fields: errors } : null;
}

export function publicInfo(model: ModelData) {
  const { features, ranges, train_count, test_count, metrics, examples } = model;
  return {
    features,
    ranges,
    train_count,
    test_count,
    metrics,
    examples,
    model: 'RBF SVC',
    version: '1.0.0',
  };
}
