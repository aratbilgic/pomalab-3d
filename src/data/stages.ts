export interface FeatureMeta {
  tr: string;
  num: string;
  instrumentName: string;
  instrumentDesc: string;
  accent: string;
  camPos: [number, number, number];
  camTarget: [number, number, number];
  insight: string;
}

export interface StageDef {
  id: string;
  label: string;
  group: 'factory' | 'tunnel' | 'lab';
  accent: string;
  instrument?: string;
  camPos?: [number, number, number];
  camTarget?: [number, number, number];
}

export const FEATURE_META: Record<string, FeatureMeta> = {
  Size: {
    tr: 'Boyut',
    num: '01',
    instrumentName: 'CNC Lazer Optik Kumpas & Mikrometre Tarayıcı',
    instrumentDesc:
      'Çift vidalı CNC raylarında kapanan motorlu titanyum çeneler ve dönen mikrometre tamburu elmanın çapını ölçerken, çift lazer halkası 3D hacmi tarar.',
    accent: '#7ef9d6',
    camPos: [0.85, 2.58, 7.25],
    camTarget: [1.18, 1.72, 0],
    insight:
      'İyi elmaların ortalama boyutu (-0,034), kötü elmalardan (-0,974) belirgin biçimde yüksektir; kalite ile +0,244 pozitif korelasyon gösterir.',
  },
  Weight: {
    tr: 'Ağırlık',
    num: '02',
    instrumentName: 'Draft-Shield Analitik Terazi & Çift Yaylı Yük Hücresi',
    instrumentDesc:
      'İç içe çift helisel yaylı yük hücresi platformu elmanın kütlesiyle sönümlü çöker; çift ibreli arka aydınlatmalı kadran kütle yanıtını gösterir.',
    accent: '#f5c45e',
    camPos: [-0.85, 2.55, 7.35],
    camTarget: [1.05, 1.58, 0.1],
    insight:
      'Tek başına doğrusal korelasyonu neredeyse sıfırdır (r = +0,001); ancak Boyut ile birlikte yoğunluk dengesi üzerinden RBF sınırında kritik etkileşim oluşturur.',
  },
  Sweetness: {
    tr: 'Tatlılık',
    num: '03',
    instrumentName: 'NIR Kızılötesi Brix Spektrometresi & 7-Bant Gonyometre',
    instrumentDesc:
      'Soğutma kanatlı NIR lazer namlusu elmadan geçip dönen gonyometre prizmasında 7 spektral banda ayrılarak şeker (Brix) yoğunluğunu ölçer.',
    accent: '#ffb347',
    camPos: [0.65, 2.72, 7.75],
    camTarget: [1.35, 1.8, 0],
    insight:
      'Veri setindeki en güçlü 3. pozitif kalite göstergesidir (r = +0,251). İyi kalite ortalaması +0,016 iken kötü kalite ortalaması -0,959 seviyesindedir.',
  },
  Crunchiness: {
    tr: 'Gevreklik',
    num: '04',
    instrumentName: 'Çift Vidalı Hidrolik Akustik Penetrometre',
    instrumentDesc:
      'Dönen pirinç vidalı köprü tungsten probu elma dokusuna bastırır; akustik şok dalgaları parabolik mikrofon ve 16 çubuklu 3D spektrum analizöründe okunur.',
    accent: '#5cc8ff',
    camPos: [1.45, 2.95, 7.35],
    camTarget: [1.18, 1.95, 0.1],
    insight:
      'Tekil doğrusal korelasyonu düşüktür (r = -0,012); sululuk ve olgunluk ile birleştiğinde elmanın doku bütünlüğünü doğrusal olmayan RBF yüzeyinde ayrıştırır.',
  },
  Juiciness: {
    tr: 'Sululuk',
    num: '05',
    instrumentName: 'Hidrolik Mikro-Ekstraksiyon Presi & Sıvı Küvet İstasyonu',
    instrumentDesc:
      'Basınç göstergeli hidrolik pres plakaları mikro basınç uygular; cam oluktan akan damlacıklar referans tüplü dereceli küveti doldurur.',
    accent: '#38e8d6',
    camPos: [-0.65, 2.55, 7.25],
    camTarget: [0.95, 1.48, 0.2],
    insight:
      'Sınıflar arasında en büyük ortalama farkı (+1,004) ve en yüksek pozitif korelasyonu (r = +0,260) üreten özelliktir (İyi: +1,013 vs Kötü: +0,009).',
  },
  Ripeness: {
    tr: 'Olgunluk',
    num: '06',
    instrumentName: 'UV-Floresans Kubbesi & Etilen Gaz Kromatografi Ünitesi',
    instrumentDesc:
      '6 UV-mor kuvars lamba klorofil floresansını tararken tepe türbini yükselen etilen gazını cam manifold üzerinden yan GC kromatografi kulesine aktarır.',
    accent: '#b57cff',
    camPos: [-0.72, 2.82, 7.25],
    camTarget: [1.12, 2.05, 0],
    insight:
      'Veri setindeki en güçlü mutlak korelasyona sahiptir (r = -0,264). Aşırı olgunlaşma (Kötü ort.: +0,995 vs İyi ort.: +0,004) kaliteyi belirgin biçimde düşürür.',
  },
  Acidity: {
    tr: 'Asitlik',
    num: '07',
    instrumentName: 'Otomatik pH Titratör, Manyetik Karıştırıcı & pH Elektrodu',
    instrumentDesc:
      'Büretten damlayan reaktif manyetik karıştırıcı çubukla dönen behere düşerken, çift uçlu cam pH elektrotu ve termal prob kolormetrik pH geçişini ölçer.',
    accent: '#ff6b8b',
    camPos: [-0.45, 2.65, 7.35],
    camTarget: [1.08, 1.68, 0.2],
    insight:
      'Doğrusal korelasyonu sıfıra yakındır (r = -0,008), ancak uç değerler (ör. kötü örnekte -3,117) diğer 6 özellikle birlikte karar sınırında güçlü ayrım yaratır.',
  },
};

export const STAGES: StageDef[] = [
  { id: 'intro', label: 'Çiftlik Bandı', group: 'factory', accent: '#4c8c38' },
  { id: 'descent', label: 'Yeraltı İnişi', group: 'tunnel', accent: '#d99b4e' },
  {
    id: 'overview',
    label: 'Proje & Veri',
    group: 'lab',
    accent: '#c9f480',
    instrument: 'overview',
    camPos: [1.0, 3.15, 7.55],
    camTarget: [1.25, 1.75, 0],
  },
  {
    id: 'Size',
    label: '1 Boyut',
    group: 'lab',
    accent: FEATURE_META.Size.accent,
    instrument: 'Size',
    camPos: FEATURE_META.Size.camPos,
    camTarget: FEATURE_META.Size.camTarget,
  },
  {
    id: 'Weight',
    label: '2 Ağırlık',
    group: 'lab',
    accent: FEATURE_META.Weight.accent,
    instrument: 'Weight',
    camPos: FEATURE_META.Weight.camPos,
    camTarget: FEATURE_META.Weight.camTarget,
  },
  {
    id: 'Sweetness',
    label: '3 Tatlılık',
    group: 'lab',
    accent: FEATURE_META.Sweetness.accent,
    instrument: 'Sweetness',
    camPos: FEATURE_META.Sweetness.camPos,
    camTarget: FEATURE_META.Sweetness.camTarget,
  },
  {
    id: 'Crunchiness',
    label: '4 Gevreklik',
    group: 'lab',
    accent: FEATURE_META.Crunchiness.accent,
    instrument: 'Crunchiness',
    camPos: FEATURE_META.Crunchiness.camPos,
    camTarget: FEATURE_META.Crunchiness.camTarget,
  },
  {
    id: 'Juiciness',
    label: '5 Sululuk',
    group: 'lab',
    accent: FEATURE_META.Juiciness.accent,
    instrument: 'Juiciness',
    camPos: FEATURE_META.Juiciness.camPos,
    camTarget: FEATURE_META.Juiciness.camTarget,
  },
  {
    id: 'Ripeness',
    label: '6 Olgunluk',
    group: 'lab',
    accent: FEATURE_META.Ripeness.accent,
    instrument: 'Ripeness',
    camPos: FEATURE_META.Ripeness.camPos,
    camTarget: FEATURE_META.Ripeness.camTarget,
  },
  {
    id: 'Acidity',
    label: '7 Asitlik',
    group: 'lab',
    accent: FEATURE_META.Acidity.accent,
    instrument: 'Acidity',
    camPos: FEATURE_META.Acidity.camPos,
    camTarget: FEATURE_META.Acidity.camTarget,
  },
  {
    id: 'model',
    label: 'RBF SVC',
    group: 'lab',
    accent: '#c9f480',
    instrument: 'model',
    camPos: [1.35, 2.95, 7.75],
    camTarget: [1.28, 1.72, 0],
  },
  {
    id: 'performance',
    label: 'Performans',
    group: 'lab',
    accent: '#8ef5a8',
    instrument: 'performance',
    camPos: [0.95, 2.95, 7.65],
    camTarget: [1.25, 1.85, -0.45],
  },
  {
    id: 'live',
    label: 'Canlı Lab',
    group: 'lab',
    accent: '#c9f480',
    instrument: 'model',
    camPos: [1.15, 2.85, 7.65],
    camTarget: [1.22, 1.55, 0],
  },
];

export const MAX_STAGE = STAGES.length - 1;

export const fmt = (v: number, d = 2): string =>
  Number(v).toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });

export const fmtSigned = (v: number, d = 3): string => (v > 0 ? '+' : '') + fmt(v, d);

export const fmtPct = (x: number, d = 1): string => '%' + fmt(x * 100, d);
