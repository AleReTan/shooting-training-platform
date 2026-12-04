// Схема данных — спека §4, §4.1, §5, §6, §7

export type Localized = { ru: string; en?: string };
export type LocalizedList = { ru: string[]; en?: string[] };

export type Discipline = 'carbine' | 'shotgun' | 'pistol-traumatic';
export type FireMode = 'live' | 'dry';

export type SourceKind =
  | 'classic'
  | 'uspsa-classifier'
  | 'steel-challenge'
  | 'book'
  | 'forum'
  | 'adaptation'
  | 'course';

export interface Source {
  origin: string;
  kind: SourceKind;
  url?: string;
}

export interface TargetSpec {
  type: string; // справочник типов мишеней — taxonomy.targetTypes
  count: number;
}

export type ParLevel = 'novice' | 'intermediate' | 'advanced' | 'master';

export interface ParTime {
  level: ParLevel;
  time: number; // секунды
}

export type ScoringType = 'par-time' | 'hit-factor' | 'points' | 'none';

/** Цены зон для листа подсчёта хит-фактора (штрафы — отрицательные). */
export interface ZonePrices {
  A: number;
  C: number;
  D: number;
  miss: number;
  noShoot?: number; // нет — берётся −10: «ношот» могут добавить на месте
}

export interface Scoring {
  type: ScoringType;
  points?: number; // обязателен при type === 'hit-factor'
  /** Лист подсчёта хит-фактора: цены зон (нет — по умолчанию) и число серий в прогоне (нет — 1). */
  zones?: ZonePrices;
  strings?: number;
}

export interface LayoutPosition {
  id: string;
  x: number;
  y: number; // метры от линии старта
  label?: Localized;
}

export interface LayoutTargetRef {
  id: string;
  x: number;
  y: number;
  type: string;
  distance?: number; // реальная дистанция до ближайшей позиции, если мишень придвинута на схеме
}

export interface LayoutBarrier {
  x: number;
  y: number;
  kind: string; // barrel | wall | …
}

export type MovementStyle = 'advance' | 'retreat' | 'lateral';

/** Положение стрелка на шаге стрельбы — смена положений на месте (стоя → с колена → лёжа). */
export type Posture = 'standing' | 'kneeling' | 'sitting' | 'prone';

export interface LayoutMovement {
  from: string;
  to: string;
  style: MovementStyle;
  /** Реальная дистанция перехода в метрах, если он сжат на схеме
   *  (например, спринт 50 м между соседними позициями). */
  distance?: number;
}

/** Шаг с string начинает серию многосерийного упражнения (первая серия — с первого
 *  шага sequence, метки идут 2, 3, …). at — позиция, откуда серия стартует, если это
 *  не конец предыдущей серии: между сериями стрелок просто доходит до места старта. */
export type SequenceStep =
  | {
      action: 'engage';
      target: string;
      shots: number;
      string?: number;
      at?: string;
      /** Положение стрелка на этом шаге — когда оно названо в описании серии. */
      posture?: Posture;
    }
  | {
      action: 'move';
      from: string;
      to: string;
      /** Стрельба в движении: выстрелы распределены по переходу, по порядку списка. */
      engage?: { target: string; shots: number }[];
      string?: number;
      at?: string;
    }
  | { action: 'reload'; string?: number; at?: string };

export interface Layout {
  unit: 'm';
  width: number;
  depth: number;
  realDepth?: number; // реальная глубина рубежа, если ось глубины сжата; подпись дальнего края
  positions: LayoutPosition[];
  targets: LayoutTargetRef[];
  barriers?: LayoutBarrier[];
  movement?: LayoutMovement[];
  sequence?: SequenceStep[];
}

export interface MediaImage {
  url: string;
  credit?: string;
  /** Подпись блока вместо «Бланк» (напр. «Схема из бланка», если в файле одна схема). */
  caption?: string;
  /** Локальная копия в public/ (напр. «media/trex/x.webp»): CDN источника может
   *  быть недоступен или чрезмерно медленным. */
  file?: string;
}

export interface MediaVideo {
  provider: string;
  id: string;
  credit?: string;
}

export interface Media {
  images?: MediaImage[];
  video?: MediaVideo[];
}

export interface Drill {
  schemaVersion: 1;
  id: string; // kebab-case, = имени файла
  name: Localized;
  discipline: Discipline[]; // MVP: ['carbine']
  source: Source;
  tags: string[]; // ⊆ taxonomy.tags (навыки + условия)
  difficulty: 1 | 2 | 3 | 4 | 5;
  fireMode: FireMode[];
  rounds: number; // патронов на один проход
  distance: { min: number; max: number; unit: 'm' };
  targets: TargetSpec[];
  parTimes?: ParTime[];
  scoring: Scoring;
  goal: Localized;
  setup?: Localized; // разметка рубежа: показывается до «Выполнения», вне нумерации серий
  steps: LocalizedList;
  safety?: Localized;
  equipment: string[];
  layout?: Layout;
  media?: Media;
  variants?: LocalizedList;
  related?: string[];
  needsReview?: boolean; // true для необработанного импорта
}

export interface CourseStructureEntry {
  label: Localized;
}

export interface CourseItem {
  drillId: string;
  order: number;
  structureIndex?: number;
  note?: Localized;
}

export interface Course {
  schemaVersion: 1;
  id: string;
  name: Localized;
  source: Source;
  description: Localized;
  structure?: CourseStructureEntry[];
  items: CourseItem[];
  media?: Media;
}

export type TagGroup = 'skill' | 'condition';

export interface TaxonomyTag {
  id: string;
  label: Localized;
  group: TagGroup;
  parent?: string;
}

export interface Taxonomy {
  tags: TaxonomyTag[];
  targetTypes: { id: string; label: Localized }[];
  parLevels: ParLevel[];
}
