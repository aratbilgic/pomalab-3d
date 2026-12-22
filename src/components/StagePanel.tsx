import React, { useMemo, useState } from 'react';
import { DATASET_STATS, REFERENCE_CHECKS, TRAINED_MODEL } from '../data/pomalabModel.ts';
import { FEATURE_META, STAGES, fmt, fmtPct, fmtSigned } from '../data/stages.ts';
import { predict, predictDetailed } from '../lib/inference.ts';

interface StagePanelProps {
  stageIndex: number;
  collapsed: boolean;
  liveInputs: Record<string, number>;
  onChangeInputs: (next: Record<string, number>, activeInstrument?: string | null) => void;
  onHoverInstrument: (instrument: string | null) => void;
  onJumpStage: (index: number) => void;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export const StagePanel: React.FC<StagePanelProps> = ({
  stageIndex,
  collapsed,
  liveInputs,
  onChangeInputs,
  onHoverInstrument,
  onJumpStage,
}) => {
  const [checkCursor, setCheckCursor] = useState(0);
  const [activeLiveRow, setActiveLiveRow] = useState<string | null>(null);
  const [numDrafts, setNumDrafts] = useState<Record<string, string>>({});

  const stage = STAGES[stageIndex] || STAGES[0];
  const hidden = stageIndex < 2 || collapsed;

  const refCheckStats = useMemo(() => {
    let maxDiff = 0;
    let passed = 0;
    for (const c of REFERENCE_CHECKS) {
      const r = predict(TRAINED_MODEL, c.inputs);
      const diff = Math.abs(r.probabilities.bad - c.p_bad);
      if (diff > maxDiff) maxDiff = diff;
      if (r.quality === c.quality && diff < 1e-9) passed++;
    }
    return { maxDiff, passed };
  }, []);

  const liveRes = useMemo(() => predictDetailed(TRAINED_MODEL, liveInputs), [liveInputs]);

  if (stage.id === 'intro' || stage.id === 'descent') return null;

  return (
    <aside className={`stage-panel${hidden ? ' hidden' : ''}`} aria-live="polite">
      {stage.id === 'overview' && (
        <>
          <div className="panel-eyebrow">YERALTI LABORATUVARI · GENEL BAKIŞ</div>
          <h2 className="panel-title">PomaLab Proje Mimarisi &amp; Veri Seti</h2>
          <p className="panel-lead">
            Elmanın <strong>7 sayısal özelliğinden</strong> iyi (<code>good</code>) veya kötü (
            <code>bad</code>) kalite tahmini yapan, Python ile eğitilip{' '}
            <strong>sunucusuz olarak doğrudan tarayıcıda</strong> çalışan makine öğrenmesi sistemi.
          </p>

          <div className="kpi-grid cols-3">
            <div className="kpi">
              <strong>{DATASET_STATS.validSamples.toLocaleString('tr-TR')}</strong>
              <span>Geçerli Kayıt</span>
            </div>
            <div className="kpi">
              <strong>{TRAINED_MODEL.train_count.toLocaleString('tr-TR')}</strong>
              <span>Eğitim (%80)</span>
            </div>
            <div className="kpi">
              <strong>{TRAINED_MODEL.test_count.toLocaleString('tr-TR')}</strong>
              <span>Test (%20)</span>
            </div>
          </div>

          <div className="section-block">
            <h3>
              Veri Seti &amp; Temizleme (<code>train.py</code>)
            </h3>
            <ul className="fact-list">
              <li>
                <b>Kaynak:</b> Apple Quality (Nidula Elgiriyewithana) —{' '}
                <code>data/apple_quality.csv</code> ({DATASET_STATS.rawLines.toLocaleString('tr-TR')}{' '}
                ham satır).
              </li>
              <li>
                <b>Temizleme:</b> Geçersiz satırlar ayıklanarak{' '}
                <b>{DATASET_STATS.validSamples.toLocaleString('tr-TR')} geçerli kayıt</b> bırakılır.
              </li>
              <li>
                <b>Sınıf Dengesi:</b>{' '}
                <span className="tag-good">
                  {DATASET_STATS.goodCount.toLocaleString('tr-TR')} good (%
                  {fmt(DATASET_STATS.goodPct, 1)})
                </span>{' '}
                vs{' '}
                <span className="tag-bad">
                  {DATASET_STATS.badCount.toLocaleString('tr-TR')} bad (%
                  {fmt(DATASET_STATS.badPct, 1)})
                </span>
                .
              </li>
              <li>
                <b>Bölme Stratejisi:</b>{' '}
                <code>train_test_split(test_size=0.2, random_state=42, stratify=y)</code> ile
                katmanlı ayrım.
              </li>
            </ul>
          </div>

          <div className="callout">
            <b>Ölçek Notu:</b> 7 girdi veri setinin kendi sayısal ölçeğindedir; fiziksel birim (gram,
            cm, pH) değildir. Negatif değerler tamamen geçerlidir.
          </div>

          <div className="panel-footer-action">
            <button type="button" className="btn-primary" onClick={() => onJumpStage(3)}>
              7 Kategori Deneyine İlerle (Scroll ↓)
            </button>
          </div>
        </>
      )}

      {FEATURE_META[stage.id] && (() => {
        const key = stage.id;
        const meta = FEATURE_META[key];
        const fIdx = TRAINED_MODEL.features.indexOf(key);
        const range = TRAINED_MODEL.ranges[key];
        const fs = DATASET_STATS.featureStats[key];
        const goodEx = TRAINED_MODEL.examples.good[key];
        const badEx = TRAINED_MODEL.examples.bad[key];
        const scaleVal = TRAINED_MODEL.scale[fIdx];
        const offsetVal = TRAINED_MODEL.offset[fIdx];
        const posPct = (v: number) => clamp(((v - range.min) / (range.max - range.min)) * 100, 2, 98);
        const corrClass = fs.corrGood > 0.1 ? 'tag-good' : fs.corrGood < -0.1 ? 'tag-bad' : 'tag-neutral';

        return (
          <>
            <div className="panel-eyebrow">DENEY {meta.num} / 07 · KATEGORİ ANALİZİ</div>
            <h2 className="panel-title">
              {key} <span className="title-tr">— {meta.tr}</span>
            </h2>

            <div className="instrument-box">
              <div className="inst-badge">AKTİF LABORATUVAR ARACI</div>
              <strong>{meta.instrumentName}</strong>
              <p>{meta.instrumentDesc}</p>
            </div>

            <div className="kpi-grid cols-3">
              <div className="kpi">
                <strong>{fmt(range.min, 2)}</strong>
                <span>Min Değer</span>
              </div>
              <div className="kpi">
                <strong>{fmt(range.median, 3)}</strong>
                <span>Medyan</span>
              </div>
              <div className="kpi">
                <strong>{fmt(range.max, 2)}</strong>
                <span>Max Değer</span>
              </div>
            </div>

            <div className="section-block">
              <h3>Sınıf Karşılaştırması (4.000 Kayıt)</h3>
              <div className="compare-bars">
                <div className="cbar-row">
                  <span>İyi Elma Ort. (good)</span>
                  <b className="tag-good">{fmtSigned(fs.goodMean, 3)}</b>
                </div>
                <div className="range-track">
                  <div
                    className="range-marker good"
                    style={{ left: `${posPct(fs.goodMean)}%` }}
                    title="İyi Ortalama"
                  />
                  <div
                    className="range-marker bad"
                    style={{ left: `${posPct(fs.badMean)}%` }}
                    title="Kötü Ortalama"
                  />
                </div>
                <div className="cbar-row">
                  <span>Kötü Elma Ort. (bad)</span>
                  <b className="tag-bad">{fmtSigned(fs.badMean, 3)}</b>
                </div>
              </div>
              <ul className="fact-list compact">
                <li>
                  <b>Kalite Korelasyonu (good):</b>{' '}
                  <span className={corrClass}>r = {fmtSigned(fs.corrGood, 3)}</span> (Std:{' '}
                  {fmt(fs.std, 3)})
                </li>
                <li>
                  <b>Referans Örnekler:</b> İyi{' '}
                  <code className="tag-good">{fmtSigned(goodEx, 3)}</code> · Kötü{' '}
                  <code className="tag-bad">{fmtSigned(badEx, 3)}</code>
                </li>
                <li>
                  <b>MinMaxScaler:</b>{' '}
                  <code>
                    x&apos; = x · {scaleVal.toFixed(6)} + {offsetVal.toFixed(6)}
                  </code>
                </li>
              </ul>
            </div>

            <div className="callout">{meta.insight}</div>

            <div className="live-tweak-mini">
              <label htmlFor="miniSlider">
                Bu Cihazı Canlı Test Et (<b>{key}</b>:{' '}
                <span>{fmt(liveInputs[key], 3)}</span>)
              </label>
              <input
                id="miniSlider"
                type="range"
                min={range.min}
                max={range.max}
                step="0.01"
                value={liveInputs[key]}
                onChange={(e) => {
                  onChangeInputs({ ...liveInputs, [key]: Number(e.target.value) }, key);
                }}
              />
            </div>
          </>
        );
      })()}

      {stage.id === 'model' && (
        <>
          <div className="panel-eyebrow">MAKİNE ÖĞRENMESİ ÇEKİRDEĞİ</div>
          <h2 className="panel-title">MinMaxScaler → RBF SVC → Kalibrasyon</h2>
          <p className="panel-lead">
            3D sahnede <code>model/model.json</code> içindeki{' '}
            <strong>{TRAINED_MODEL.support_vectors.length} gerçek destek vektörünün</strong> en
            yüksek ağırlıklı noktaları (<span className="tag-good">good</span> /{' '}
            <span className="tag-bad">bad</span>) ve doğrusal olmayan karar yüzeyi görselleştirilir.
          </p>

          <div className="kpi-grid cols-3">
            <div className="kpi">
              <strong>{TRAINED_MODEL.support_vectors.length}</strong>
              <span>Destek Vektörü</span>
            </div>
            <div className="kpi">
              <strong>C = 10</strong>
              <span>Düzenlileştirme</span>
            </div>
            <div className="kpi">
              <strong>{fmt(TRAINED_MODEL.gamma, 4)}</strong>
              <span>RBF Gamma (γ)</span>
            </div>
          </div>

          <div className="section-block">
            <h3>
              1. Sızıntısız Ölçekleme (<code>MinMaxScaler</code>)
            </h3>
            <p className="mono-formula">x&apos;ᵢ = xᵢ · scaleᵢ + offsetᵢ</p>
            <p className="small-note">
              Yalnızca 3.200 eğitim verisine fit edilerek veri sızıntısı (data leakage) önlenir.
            </p>
          </div>

          <div className="section-block">
            <h3>
              2. RBF Çekirdek Karar Skoru (<code>SVC</code>)
            </h3>
            <p className="mono-formula">
              s(x&apos;) = {fmt(TRAINED_MODEL.intercept, 6)} + Σᵢ₌₁⁸⁶⁹ αᵢ · exp(−
              {fmt(TRAINED_MODEL.gamma, 4)} · ‖x&apos; − vᵢ‖²)
            </p>
          </div>

          <div className="section-block">
            <h3>3. Çapraz Doğrulamalı Olasılık Kalibrasyonu</h3>
            <p className="mono-formula">
              z = {fmt(TRAINED_MODEL.calibration.coefficient, 6)} · s(x&apos;) +{' '}
              {fmt(TRAINED_MODEL.calibration.intercept, 6)}
            </p>
            <p className="mono-formula">P(bad) = 1 / (1 + e⁻ᶻ) , P(good) = 1 − P(bad)</p>
          </div>
        </>
      )}

      {stage.id === 'performance' && (
        <>
          <div className="panel-eyebrow">DOĞRULAMA &amp; SUNUCUSUZ MİMARİ</div>
          <h2 className="panel-title">Test Performansı &amp; Tarayıcı Eşitliği</h2>

          <div className="kpi-grid cols-3">
            <div className="kpi">
              <strong>{fmtPct(TRAINED_MODEL.metrics.accuracy, 3)}</strong>
              <span>Test Doğruluğu</span>
            </div>
            <div className="kpi">
              <strong>{fmt(TRAINED_MODEL.metrics.roc_auc, 4)}</strong>
              <span>ROC-AUC</span>
            </div>
            <div className="kpi">
              <strong>{fmt(TRAINED_MODEL.metrics.f1_bad, 4)}</strong>
              <span>F1 (Bad)</span>
            </div>
          </div>

          <div className="section-block">
            <h3>Karmaşıklık Matrisi (800 Bağımsız Test)</h3>
            <table className="cm-table">
              <thead>
                <tr>
                  <th>Gerçek \ Tahmin</th>
                  <th>Tahmin: İyi</th>
                  <th>Tahmin: Kötü</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    <b>Gerçek İyi (401)</b>
                  </td>
                  <td className="cm-good">{TRAINED_MODEL.metrics.confusion_matrix[0][0]} (Doğru)</td>
                  <td className="cm-err">{TRAINED_MODEL.metrics.confusion_matrix[0][1]} (FP)</td>
                </tr>
                <tr>
                  <td>
                    <b>Gerçek Kötü (399)</b>
                  </td>
                  <td className="cm-err">{TRAINED_MODEL.metrics.confusion_matrix[1][0]} (FN)</td>
                  <td className="cm-good">{TRAINED_MODEL.metrics.confusion_matrix[1][1]} (Doğru)</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="section-block">
            <h3>Canlı Python ↔ JS Eşitlik Doğrulaması</h3>
            <ul className="fact-list compact">
              <li>
                <b>Canlı Tarayıcı Testi:</b>{' '}
                <span className="tag-good">
                  {refCheckStats.passed}/{REFERENCE_CHECKS.length} PASS
                </span>{' '}
                · Maks. fark: <code>{refCheckStats.maxDiff.toExponential(2)}</code> (&lt; 10⁻⁹).
              </li>
              <li>
                <b>Sıfır Sunucu Bağımlılığı:</b> Tüm 869 destek vektörü ve 3D sahne doğrudan
                istemci tarafında çalışır.
              </li>
            </ul>
          </div>

          <div className="callout">
            <b>Sorumluluk Notu:</b> Sonuç istatistiksel model tahminidir; gıda güvenliği veya
            fiziksel kalite garantisi değildir.
          </div>
        </>
      )}

      {stage.id === 'live' && (
        <>
          <div className="panel-eyebrow">CANLI LABORATUVAR · GERÇEK RBF SVC MOTORU</div>
          <h2 className="panel-title">İnteraktif Elma Kalite Analizi</h2>
          <p className="panel-lead">
            Kaydırıcıyı oynat: ilgili <strong>3D cihaz otomatik devreye girer</strong> ve gerçek
            869 destek vektörlü model anlık tahmin üretir.
          </p>

          <div className="preset-row">
            <button
              type="button"
              className="pill-btn good"
              onClick={() => {
                setNumDrafts({});
                setActiveLiveRow(null);
                onChangeInputs({ ...TRAINED_MODEL.examples.good }, 'model');
              }}
            >
              İyi Örnek
            </button>
            <button
              type="button"
              className="pill-btn bad"
              onClick={() => {
                setNumDrafts({});
                setActiveLiveRow(null);
                onChangeInputs({ ...TRAINED_MODEL.examples.bad }, 'model');
              }}
            >
              Kötü Örnek
            </button>
            <button
              type="button"
              className="pill-btn"
              onClick={() => {
                const chosen = REFERENCE_CHECKS[checkCursor];
                setNumDrafts({});
                setActiveLiveRow(null);
                onChangeInputs({ ...chosen.inputs }, 'model');
                setCheckCursor((checkCursor + 1) % REFERENCE_CHECKS.length);
              }}
            >
              Python Ref #{checkCursor + 1}
            </button>
            <button
              type="button"
              className="pill-btn"
              onClick={() => {
                setActiveLiveRow(null);
                onHoverInstrument('model');
              }}
            >
              RBF Küresi
            </button>
          </div>

          <div className={`live-verdict ${liveRes.quality}`} id="liveVerdict">
            <div className="verdict-top">
              <div>
                <span className="verdict-badge">
                  {liveRes.quality === 'good' ? 'GOOD · İYİ KALİTE' : 'BAD · KÖTÜ KALİTE'}
                </span>
                <div className="verdict-score">
                  s(x&apos;) = {fmtSigned(liveRes.decisionScore, 3)} · z ={' '}
                  {fmtSigned(liveRes.calibratedLogit, 3)}
                </div>
              </div>
              <strong className="verdict-pct">{fmtPct(liveRes.confidence, 1)}</strong>
            </div>
            <div className="prob-bars">
              <div className="pb">
                <span>
                  İyi: <b>{fmtPct(liveRes.probabilities.good, 2)}</b>
                </span>
                <div className="pb-track">
                  <i style={{ width: `${liveRes.probabilities.good * 100}%` }} />
                </div>
              </div>
              <div className="pb bad">
                <span>
                  Kötü: <b>{fmtPct(liveRes.probabilities.bad, 2)}</b>
                </span>
                <div className="pb-track">
                  <i style={{ width: `${liveRes.probabilities.bad * 100}%` }} />
                </div>
              </div>
            </div>
          </div>

          <div className="live-sliders">
            {TRAINED_MODEL.features.map((f) => {
              const r = TRAINED_MODEL.ranges[f];
              const meta = FEATURE_META[f];
              const val = liveInputs[f];
              return (
                <div
                  key={f}
                  className={`live-row${activeLiveRow === f ? ' active-inst' : ''}`}
                  onMouseEnter={() => {
                    setActiveLiveRow(f);
                    onHoverInstrument(f);
                  }}
                >
                  <div className="live-row-head">
                    <label htmlFor={`live-${f}`}>
                      <b>{f}</b> <span>{meta.tr}</span>
                    </label>
                    <input
                      className="live-num"
                      id={`num-${f}`}
                      type="number"
                      step="0.01"
                      min={r.min}
                      max={r.max}
                      value={
                        numDrafts[f] !== undefined
                          ? numDrafts[f]
                          : Number.isFinite(val)
                            ? String(Number(val.toFixed(3)))
                            : '0'
                      }
                      onChange={(e) => {
                        const raw = e.target.value;
                        setActiveLiveRow(f);
                        setNumDrafts((prev) => ({ ...prev, [f]: raw }));
                        if (raw === '' || raw === '-' || raw === '.' || raw === '-.') return;
                        const parsed = Number(raw);
                        if (!Number.isFinite(parsed)) return;
                        const clamped = clamp(parsed, r.min, r.max);
                        onChangeInputs({ ...liveInputs, [f]: clamped }, f);
                      }}
                      onBlur={() => {
                        setNumDrafts((prev) => {
                          if (!(f in prev)) return prev;
                          const next = { ...prev };
                          delete next[f];
                          return next;
                        });
                      }}
                    />
                  </div>
                  <input
                    className="live-range"
                    id={`live-${f}`}
                    type="range"
                    step="0.01"
                    min={r.min}
                    max={r.max}
                    value={val}
                    onChange={(e) => {
                      setActiveLiveRow(f);
                      setNumDrafts((prev) => {
                        if (!(f in prev)) return prev;
                        const next = { ...prev };
                        delete next[f];
                        return next;
                      });
                      onChangeInputs({ ...liveInputs, [f]: Number(e.target.value) }, f);
                    }}
                  />
                </div>
              );
            })}
          </div>
        </>
      )}
    </aside>
  );
};
