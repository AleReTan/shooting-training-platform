// Состояние проигрывания упражнения поверх схемы (спека §7).

export interface PlaybackState {
  phase: 'idle' | 'playing' | 'done';
  /** Идентификатор мишени, которую обстреливают прямо сейчас. */
  activeTarget?: string;
  /** Текущее перемещение стрелка. */
  activeMove?: { from: string; to: string; progress: number };
  /** Идёт перезарядка. */
  reloading: boolean;
  /** Номер шага серии, который идёт прямо сейчас; на конце и в покое не задан. */
  activeStep?: number;
  /** Сколько выстрелов уже сделано по каждой мишени. */
  shotsDone: Record<string, number>;
}
