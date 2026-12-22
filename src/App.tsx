import { useEffect, useRef, useState } from 'react';
import { StagePanel } from './components/StagePanel.tsx';
import { TRAINED_MODEL } from './data/pomalabModel.ts';
import { MAX_STAGE, STAGES } from './data/stages.ts';
import {
  mountPomalabScene,
  type HudSnapshot,
  type PomalabController,
} from './scene/pomalabController.ts';

declare global {
  interface Window {
    __POMALAB__?: {
      goToStage: (idx: number, instant?: boolean) => void;
      getState: () => ReturnType<PomalabController['getStateSummary']> | null;
      setCameraCollapsed: (collapsed: boolean) => void;
    };
  }
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<PomalabController | null>(null);

  const [webglFailed, setWebglFailed] = useState(false);
  const [autoPlay, setAutoPlay] = useState(false);
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [controlMode, setControlMode] = useState<'apple' | 'camera'>('apple');
  const [autoSpin, setAutoSpin] = useState(true);
  const [liveInputs, setLiveInputs] = useState<Record<string, number>>(() => ({
    ...TRAINED_MODEL.examples.good,
  }));

  const [hud, setHud] = useState<HudSnapshot>({
    stageIndex: 0,
    scrollRatio: 0,
    depthText: '0,0 m',
    zoneText: '3D ELMA BAHÇESİ · AYIRMA BANDI',
    theme: 'factory',
    accentHex: '#4c8c38',
    introStatus: 'Çiftlik ayırma bandından elmalar ilerliyor ve hunide birikiyor…',
    descentPct: 0,
    descentText: 'Yüzeyden toprak katmanına giriliyor',
    descentU: 0,
  });

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const ctrl = mountPomalabScene(el, {
      onHudUpdate: (snap) => setHud(snap),
      onWebGLFailed: () => setWebglFailed(true),
      onAutoPlayChange: (on) => setAutoPlay(on),
      onAutoSpinChange: (spin) => setAutoSpin(spin),
    });
    controllerRef.current = ctrl;

    window.__POMALAB__ = {
      goToStage: (idx: number, instant?: boolean) => ctrl?.scrollToStage(idx, instant),
      getState: () => ctrl?.getStateSummary() ?? null,
      setCameraCollapsed: (collapsed: boolean) => {
        setPanelCollapsed(collapsed);
        ctrl?.setPanelCollapsed(collapsed);
      },
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === ' ' && tag === 'BUTTON') return;
      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') {
        e.preventDefault();
        setAutoPlay(false);
        ctrl?.setAutoPlay(false);
        const st = ctrl?.getStateSummary();
        ctrl?.scrollToStage((st ? Math.round(st.scrollProgress) : 0) + 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        setAutoPlay(false);
        ctrl?.setAutoPlay(false);
        const st = ctrl?.getStateSummary();
        ctrl?.scrollToStage((st ? Math.round(st.scrollProgress) : 0) - 1);
      } else if (e.key === 'r' || e.key === 'R') {
        setAutoPlay(false);
        ctrl?.replayFactory();
      } else if (e.key === 'h' || e.key === 'H') {
        setPanelCollapsed((prev) => {
          const next = !prev;
          ctrl?.setPanelCollapsed(next);
          return next;
        });
      } else if (e.key === 'f' || e.key === 'F') {
        if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
        else document.exitFullscreen?.().catch(() => {});
      } else if (e.key >= '1' && e.key <= '7') {
        setAutoPlay(false);
        ctrl?.setAutoPlay(false);
        ctrl?.scrollToStage(2 + Number(e.key));
      }
    };

    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      delete window.__POMALAB__;
      ctrl?.dispose();
      controllerRef.current = null;
    };
  }, []);

  const handleJumpStage = (idx: number) => {
    setAutoPlay(false);
    controllerRef.current?.setAutoPlay(false);
    controllerRef.current?.scrollToStage(idx);
  };

  const handleTogglePanel = () => {
    setPanelCollapsed((prev) => {
      const next = !prev;
      controllerRef.current?.setPanelCollapsed(next);
      return next;
    });
  };

  const handleChangeInputs = (next: Record<string, number>, activeInstrument?: string | null) => {
    setLiveInputs(next);
    controllerRef.current?.setLiveInputs(next, activeInstrument);
  };

  const handleHoverInstrument = (inst: string | null) => {
    controllerRef.current?.setActiveInstrument(inst);
  };

  const isTunnel = hud.stageIndex === 1;
  const isLab = hud.stageIndex >= 2;

  return (
    <>
      <div className="scroll-runway" aria-hidden="true" />

      {/* Underground Backdrops ONLY — Stage 0 opening scene is 100% real-time 3D WebGL */}
      <div className="mixed-backdrop" aria-hidden="true">
        <div className="bg-layer bg-tunnel">
          <div className="strata-elevator">
            <svg className="strata-svg" viewBox="0 0 1440 2200" preserveAspectRatio="none">
              <defs>
                <linearGradient id="earthCross" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#87b35d" />
                  <stop offset="8%" stopColor="#5d422a" />
                  <stop offset="28%" stopColor="#473120" />
                  <stop offset="52%" stopColor="#2a282c" />
                  <stop offset="76%" stopColor="#131c29" />
                  <stop offset="100%" stopColor="#050912" />
                </linearGradient>
              </defs>
              <rect width="1440" height="2200" fill="url(#earthCross)" />
              <path d="M0,0 L1440,0 L1440,145 Q1080,190 720,150 T0,165 Z" fill="#5e8c42" />
              <g stroke="#3d2716" strokeWidth="4" fill="none" opacity="0.65">
                <path d="M180,150 Q165,240 120,310 M180,150 Q210,235 240,295" />
                <path d="M420,155 Q400,255 360,335 M420,155 Q450,245 475,305" />
                <path d="M1080,158 Q1060,260 1010,330 M1080,158 Q1120,250 1165,315" />
                <path d="M1280,150 Q1255,230 1220,290" />
              </g>
              <path
                d="M0,380 Q360,330 720,390 T1440,360 L1440,680 Q1080,730 720,670 T0,700 Z"
                fill="rgba(96,62,36,0.45)"
              />
              <path
                d="M0,740 Q380,690 760,760 T1440,720 L1440,1150 Q1040,1200 680,1140 T0,1180 Z"
                fill="rgba(34,36,44,0.68)"
              />
              <g stroke="rgba(160,180,210,0.12)" strokeWidth="2" fill="none">
                <polyline points="0,920 220,960 440,910 640,975 960,930 1220,980 1440,940" />
                <polyline points="0,1260 280,1220 580,1290 890,1240 1180,1300 1440,1255" />
                <polyline points="0,1580 340,1620 720,1565 1100,1615 1440,1575" />
              </g>
              <g stroke="rgba(82,229,255,0.16)" strokeWidth="1.5" fill="none">
                <line x1="0" y1="1760" x2="1440" y2="1760" />
                <line x1="0" y1="1940" x2="1440" y2="1940" />
                <line x1="260" y1="1680" x2="260" y2="2200" />
                <line x1="1180" y1="1680" x2="1180" y2="2200" />
              </g>
              <rect x="520" y="130" width="400" height="2070" fill="rgba(4,10,18,0.42)" />
              <line x1="520" y1="130" x2="520" y2="2200" stroke="rgba(82,229,255,0.22)" strokeWidth="2" />
              <line x1="920" y1="130" x2="920" y2="2200" stroke="rgba(82,229,255,0.22)" strokeWidth="2" />
            </svg>
          </div>
        </div>

        <div className="bg-layer bg-lab">
          <div className="lab-plasma-a" />
          <div className="lab-plasma-b" />
          <svg className="bg-svg" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
            <defs>
              <pattern id="chemHex" width="96" height="83.14" patternUnits="userSpaceOnUse">
                <polygon
                  points="48,2 94,25 94,58 48,81 2,58 2,25"
                  fill="none"
                  stroke="rgba(82,229,255,0.055)"
                  strokeWidth="1"
                />
              </pattern>
            </defs>
            <rect width="1440" height="900" fill="url(#chemHex)" />
            <g
              className="chem-molecule"
              stroke="rgba(82,229,255,0.20)"
              strokeWidth="1.4"
              fill="none"
            >
              <polygon points="150,240 202,210 254,240 254,300 202,330 150,300" />
              <polygon points="254,240 306,210 358,240 358,300 306,330 254,300" />
              <line x1="202" y1="210" x2="202" y2="152" />
              <line x1="358" y1="240" x2="412" y2="208" />
              <line x1="150" y1="300" x2="96" y2="332" />
              <circle cx="202" cy="146" r="7" fill="rgba(201,244,128,0.35)" />
              <circle cx="418" cy="204" r="6" fill="rgba(82,229,255,0.4)" />
              <circle cx="90" cy="336" r="6" fill="rgba(181,124,255,0.4)" />
              <text x="184" y="132" fill="rgba(201,244,128,0.45)" fontFamily="monospace" fontSize="11">
                OH · BRIX
              </text>
              <text x="398" y="192" fill="rgba(82,229,255,0.42)" fontFamily="monospace" fontSize="11">
                C₄H₆O₅
              </text>
            </g>
            <g className="chem-reticle" stroke="rgba(82,229,255,0.14)" fill="none">
              <circle cx="540" cy="460" r="265" strokeDasharray="10 12" />
              <circle cx="540" cy="460" r="345" strokeDasharray="3 16" strokeWidth="2" />
              <path
                d="M220,460 A320,320 0 0,1 860,460"
                stroke="rgba(201,244,128,0.12)"
                strokeWidth="1.2"
              />
            </g>
          </svg>
        </div>
      </div>

      {/* Dedicated Full-Viewport WebGL Mount */}
      <div ref={mountRef} className="webgl-mount" />

      {webglFailed && (
        <div className="webgl-error">
          <div>
            <h2>3D Görüntü Başlatılamadı (WebGL)</h2>
            <p>
              Bu tarayıcıda WebGL veya donanım hızlandırma kapalı olabilir. Ayarlardan grafik
              hızlandırmayı açıp sayfayı yenileyin.
            </p>
          </div>
        </div>
      )}

      <div className="scroll-rail" aria-hidden="true">
        <div
          className="scroll-rail-fill"
          style={{ height: `${(hud.scrollRatio * 100).toFixed(2)}%` }}
        />
      </div>

      <header className="topbar">
        <div className="brand-pill">
          <div className="brand-mark" aria-hidden="true" />
          <div className="brand-text">
            <strong>PomaLab</strong>
            <span>3D Proje Sunumu</span>
          </div>
        </div>

        <div className="telemetry-pill" aria-live="polite">
          <span className="status-dot" />
          <span className="telemetry-depth">{hud.depthText}</span>
          <span className="telemetry-sep" />
          <span className="telemetry-zone">{hud.zoneText}</span>
        </div>

        <div className="controls-pill">
          <button
            type="button"
            className="top-btn"
            onClick={() => {
              setAutoPlay(false);
              controllerRef.current?.replayFactory();
            }}
            title="Çiftlik akışını başa sar (R)"
          >
            Başa Sar
          </button>
          <button
            type="button"
            className={`top-btn${autoPlay ? ' active' : ''}`}
            onClick={() => {
              setAutoPlay((prev) => {
                const next = !prev;
                controllerRef.current?.setAutoPlay(next);
                return next;
              });
            }}
          >
            {autoPlay ? 'Otomatik: AÇIK' : 'Otomatik Sunum'}
          </button>
          <button
            type="button"
            className={`top-btn${panelCollapsed ? ' active' : ''}`}
            onClick={handleTogglePanel}
            title="Bilgi panelini gizle / göster (H)"
          >
            {panelCollapsed ? 'Bilgileri Göster (H)' : 'Bilgileri Gizle (H)'}
          </button>
          <button
            type="button"
            className="top-btn"
            onClick={() => {
              if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
              else document.exitFullscreen?.().catch(() => {});
            }}
            title="Tam Ekran (F)"
          >
            Tam Ekran
          </button>
        </div>
      </header>

      {/* Stage 0: Intro Card */}
      <section className={`intro-hero${hud.stageIndex !== 0 || panelCollapsed ? ' hidden' : ''}`}>
        <div className="intro-eyebrow">GERÇEK ZAMANLI 3D ELMA BAHÇESİ</div>
        <h1>Elma Kalite Analizi</h1>
        <p>
          Çiftlik ayırma bandından dökülüp hunide biriken elmalardan biri toprak ve kaya
          katmanlarından yeraltına inerek{' '}
          <strong>PomaLab Kimyasal Analiz Laboratuvarı</strong>’nda 7 özel cihazla RBF SVC analizine
          girer.
        </p>
        <div className="intro-metrics">
          <div className="intro-metric">
            <strong>4.000</strong>
            <span>Veri Kaydı</span>
          </div>
          <div className="intro-metric">
            <strong>%89,88</strong>
            <span>Test Doğruluğu</span>
          </div>
          <div className="intro-metric">
            <strong>0,964</strong>
            <span>ROC-AUC</span>
          </div>
        </div>
        <div className="intro-status">
          <span className="status-dot" />
          <span>{hud.introStatus}</span>
        </div>
        <button type="button" className="btn-primary" onClick={() => handleJumpStage(2)}>
          Yeraltı Laboratuvarına İn ↓
        </button>
        <div className="scroll-cue">
          <span>Aşağı kaydırarak yeraltına inin</span>
          <span className="bounce-arrow">↓</span>
        </div>
      </section>

      {/* Stage 1: Underground Descent Banner */}
      <section className={`descent-banner${!isTunnel ? ' hidden' : ''}`} aria-live="polite">
        <div className="descent-head">
          <strong>YERALTI GEÇİŞİ</strong>
          <span>{hud.descentText}</span>
        </div>
        <div className="descent-track">
          <div className="descent-fill" style={{ width: `${hud.descentPct.toFixed(1)}%` }} />
        </div>
      </section>

      <button
        type="button"
        className={`drawer-toggle-btn${isTunnel ? ' hidden' : ''}${panelCollapsed ? ' collapsed' : ''}`}
        onClick={handleTogglePanel}
        title="Bilgi panelini gizle veya aç (H)"
      >
        {panelCollapsed ? (
          <>
            <span className="dt-icon">‹</span>
            <span>Bilgi Paneli</span>
          </>
        ) : (
          <>
            <span>Gizle</span>
            <span className="dt-icon">›</span>
          </>
        )}
      </button>

      <StagePanel
        stageIndex={hud.stageIndex}
        collapsed={panelCollapsed}
        liveInputs={liveInputs}
        onChangeInputs={handleChangeInputs}
        onHoverInstrument={handleHoverInstrument}
        onJumpStage={handleJumpStage}
      />

      <div
        className={`apple-controls-bar${!isLab ? ' hidden' : ''}`}
        role="toolbar"
        aria-label="Laboratuvar Elma Kontrolleri"
      >
        <span className="apple-ctrl-label">Elma Kontrolü</span>
        <button
          type="button"
          className={`ctrl-chip${controlMode === 'apple' ? ' active' : ''}`}
          onClick={() => {
            const next = controlMode === 'apple' ? 'camera' : 'apple';
            setControlMode(next);
            controllerRef.current?.setControlMode(next);
          }}
        >
          {controlMode === 'apple' ? 'Sürükle: Elma' : 'Sürükle: Kamera'}
        </button>
        <button
          type="button"
          className={`ctrl-chip${autoSpin ? ' active' : ''}`}
          onClick={() => {
            const next = !autoSpin;
            setAutoSpin(next);
            controllerRef.current?.setAutoSpin(next);
          }}
        >
          {autoSpin ? 'Dönüş: Açık' : 'Dönüş: Kapalı'}
        </button>
        <button
          type="button"
          className="ctrl-chip"
          onClick={() => controllerRef.current?.triggerBounce()}
        >
          Zıplat
        </button>
        <button
          type="button"
          className="ctrl-chip"
          onClick={() => {
            setAutoSpin(true);
            controllerRef.current?.resetAppleView();
          }}
        >
          Sıfırla
        </button>
      </div>

      <footer className="bottombar">
        <div className="hint-chip">Scroll: İlerle · Sürükle: Döndür · H: Paneli Gizle</div>
        <nav className="dock-wrap" aria-label="Sunum Bölümleri">
          <button
            type="button"
            className="nav-arrow"
            aria-label="Önceki Bölüm"
            disabled={hud.stageIndex === 0}
            onClick={() => handleJumpStage(hud.stageIndex - 1)}
          >
            ‹
          </button>
          <div className="stage-dock">
            {STAGES.map((st, idx) => (
              <button
                key={st.id}
                type="button"
                className={`dock-step${idx === hud.stageIndex ? ' active' : ''}${
                  idx < hud.stageIndex ? ' done' : ''
                }`}
                onClick={() => handleJumpStage(idx)}
              >
                <span className="dock-dot" />
                <span>{st.label}</span>
              </button>
            ))}
          </div>
          <span className="slide-counter">
            {hud.stageIndex + 1} / {STAGES.length}
          </span>
          <button
            type="button"
            className="nav-arrow"
            aria-label="Sonraki Bölüm"
            disabled={hud.stageIndex === MAX_STAGE}
            onClick={() => handleJumpStage(hud.stageIndex + 1)}
          >
            ›
          </button>
        </nav>
      </footer>
    </>
  );
}
