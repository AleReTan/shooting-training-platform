// Рендер мишенной обстановки в SVG (спека §5, §7).
// Чистая геометрия: масштаб S px/м, дальняя граница — сверху.

import type { Layout, LayoutPosition, LayoutTargetRef } from '../../data/types';
import type { PlaybackState } from './types';

const S = 20; // px на метр
const M = 30; // поля схемы, px
const CAP = 10; // полоса подписи дальней границы над полем: внутри поля она ложилась на мишени у дальнего края

interface Point {
  x: number;
  y: number;
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const isNoShoot = (t: LayoutTargetRef): boolean => t.type.includes('no-shoot');

/** SVG-схема мишенной обстановки; playback подсвечивает текущее действие.
 *  focus — позиции выбранной серии: остальные и линии движения вне её бледнеют. */
export function LayoutDiagram(props: {
  layout: Layout;
  playback?: PlaybackState;
  focus?: ReadonlySet<string>;
}) {
  const { layout, playback, focus } = props;
  const off = (...ids: string[]) => !!focus && ids.some((id) => !focus.has(id));

  const W = layout.width * S + 2 * M;
  const H = layout.depth * S + 2 * M + CAP;
  const px = (x: number) => x * S + M;
  const py = (y: number) => (layout.depth - y) * S + M + CAP;

  const posById = new Map(layout.positions.map((p) => [p.id, p]));

  const nearestPos = (t: LayoutTargetRef): LayoutPosition =>
    layout.positions.reduce((best, p) => (dist(p, t) < dist(best, t) ? p : best));
  // штрафная мишень вплотную к зачётной считается приклеенной к ней
  const attached = (t: LayoutTargetRef): boolean =>
    layout.targets.some((s) => !isNoShoot(s) && dist(s, t) < 0.3);

  // Подписи мишеней: текст по центру, ширина ~3 м схемы (у «ношота» ~1,2 м). На бланках
  // классифайеров мишени стоят парами и четвёрками вплотную — подписи раскладываются
  // сами: поочерёдно сверху и снизу, а когда и это занято — ярусом выше/ниже. Данные
  // при этом хранят реальные координаты, раздвигать мишени ради подписей не нужно.
  const rowOf = (t: LayoutTargetRef): number => Math.round(t.y * 2) / 2;
  const labelWidth = (t: LayoutTargetRef): number => (isNoShoot(t) ? 1.2 : 3);
  const labelY = new Map<string, number>();
  const rows = new Map<number, LayoutTargetRef[]>();
  for (const t of layout.targets) {
    if (isNoShoot(t) && attached(t)) continue;
    rows.set(rowOf(t), [...(rows.get(rowOf(t)) ?? []), t]);
  }
  for (const row of rows.values()) {
    const placed: { side: 'top' | 'bottom'; level: number; x: number; w: number }[] = [];
    for (const t of [...row].sort((a, b) => a.x - b.x)) {
      const w = labelWidth(t);
      const top = (level: number) => py(t.y) - 14 - 14 * level;
      const bottom = (level: number) => py(t.y) + 24 + 14 * level;
      const fits = (side: 'top' | 'bottom', level: number) =>
        (side === 'top' ? top(level) >= 20 : bottom(level) <= H - 4) && // сверху — не выше подписи дальней границы
        !placed.some((p) => p.side === side && p.level === level && Math.abs(p.x - t.x) < (p.w + w) / 2);
      let side: 'top' | 'bottom' = 'top';
      let level = 0;
      for (; level < 8 && !fits(side, level); level++) {
        side = 'bottom';
        if (fits(side, level)) break;
        side = 'top';
      }
      placed.push({ side, level, x: t.x, w });
      labelY.set(t.id, side === 'top' ? top(level) : bottom(level));
    }
  }

  const shooterAt = (): { x: number; y: number } | null => {
    const move = playback?.activeMove;
    if (!move) return null;
    const from = posById.get(move.from);
    const to = posById.get(move.to);
    if (!from || !to) return null;
    const k = move.progress;
    return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
  };
  const shooter = shooterAt();

  return (
    <svg
      class="diagram"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label="Схема мишенной обстановки"
    >
      {/* Рубеж */}
      <rect
        x={M / 2}
        y={M / 2 + CAP}
        width={layout.width * S + M}
        height={layout.depth * S + M}
        rx="8"
        class="diagram-field"
      />
      <text x={M / 2 + 8} y={M / 2 - 2} class="diagram-caption">
        дальняя граница {layout.realDepth ?? layout.depth} м
      </text>

      {/* Линии движения: сжатые переходы (спринт/марш) подписаны
          реальной дистанцией из m.distance */}
      {(layout.movement ?? []).map((m, i) => {
        const from = posById.get(m.from);
        const to = posById.get(m.to);
        if (!from || !to) return null;
        const meters = m.distance ?? Math.round(dist(from, to));
        const midX = (px(from.x) + px(to.x)) / 2;
        const midY = (py(from.y) + py(to.y)) / 2;
        return (
          <g
            key={`mv-${i}`}
            data-move={`${m.from}→${m.to}`}
            class={off(m.from, m.to) ? 'diagram--dim' : undefined}
          >
            <title>{`Движение ${m.from}→${m.to} (${m.style})`}</title>
            <line
              x1={px(from.x)}
              y1={py(from.y)}
              x2={px(to.x)}
              y2={py(to.y)}
              class="diagram-movement"
            />
            <circle cx={px(to.x)} cy={py(to.y)} r="3" class="diagram-movement-arrow" />
            <text x={midX} y={midY - 6} class="diagram-movement-label">
              {meters} м
            </text>
          </g>
        );
      })}

      {/* Барьеры */}
      {(layout.barriers ?? []).map((b, i) => (
        <g key={`bar-${i}`}>
          <title>{`Барьер ${b.kind}`}</title>
          <rect
            x={px(b.x) - 8}
            y={py(b.y) - 8}
            width="16"
            height="16"
            rx="3"
            class="diagram-barrier"
          />
          <text x={px(b.x)} y={py(b.y) + 22} class="diagram-barrier-label">
            {b.kind}
          </text>
        </g>
      ))}

      {/* Мишени: подпись с округлёнными метрами, у краёв — прижата внутрь.
          Придвинутые дальние мишени подписаны реальной дистанцией из t.distance.
          Штрафные (no-shoot) — пунктирным контуром цветом штрафа: приклеенный к
          зачётной мишени (те же координаты) — контуром вокруг неё без своей подписи,
          отдельный — своим контуром и короткой подписью */}
      {layout.targets.filter((t) => !isNoShoot(t)).map((t) => {
        const near = nearestPos(t);
        const d = t.distance ?? Math.round(dist(t, near));
        const shots = playback?.shotsDone?.[t.id] ?? 0;
        const active = playback?.activeTarget === t.id;
        const isSteel = t.type.includes('steel');
        const cls = 'diagram-target' + (active ? ' diagram-target--active' : '');
        const labelX = Math.min(Math.max(px(t.x), (labelWidth(t) / 2) * S), W - (labelWidth(t) / 2) * S);
        return (
          <g key={t.id} data-target={t.id} class={cls}>
            {layout.targets
              .filter((n) => isNoShoot(n) && dist(n, t) < 0.3)
              .map((n) => (
                <rect
                  key={n.id}
                  x={px(t.x) - 11}
                  y={py(t.y) - 14}
                  width="22"
                  height="28"
                  rx="2"
                  class="diagram-noshoot"
                />
              ))}
            {isSteel ? (
              <circle cx={px(t.x)} cy={py(t.y)} r="9" class="diagram-target-shape" />
            ) : (
              <rect
                x={px(t.x) - 7}
                y={py(t.y) - 10}
                width="14"
                height="20"
                rx="2"
                class="diagram-target-shape"
              />
            )}
            <text x={labelX} y={labelY.get(t.id) ?? py(t.y) - 14} class="diagram-target-label">
              {t.id} · {d} м{shots > 0 ? ` · ×${shots}` : ''}
            </text>
          </g>
        );
      })}
      {layout.targets.filter((t) => isNoShoot(t) && !attached(t)).map((t) => {
        return (
          <g key={t.id} data-target={t.id} class="diagram-target diagram-target--noshoot">
            <rect
              x={px(t.x) - 7}
              y={py(t.y) - 10}
              width="14"
              height="20"
              rx="2"
              class="diagram-target-shape"
            />
            <text x={Math.min(Math.max(px(t.x), 12), W - 12)} y={labelY.get(t.id) ?? py(t.y) - 14} class="diagram-target-label">
              {t.id}
            </text>
          </g>
        );
      })}

      {/* Позиции стрелка */}
      {layout.positions.map((p) => (
        <g key={p.id} data-position={p.id} class={off(p.id) ? 'diagram--dim' : undefined}>
          <circle cx={px(p.x)} cy={py(p.y)} r="7" class="diagram-position" />
          <text x={px(p.x)} y={py(p.y) + 20} class="diagram-position-label">
            {p.id}
          </text>
        </g>
      ))}

      {/* Стрелок при движении */}
      {shooter && (
        <circle cx={px(shooter.x)} cy={py(shooter.y)} r="5" class="diagram-shooter" />
      )}

      {playback?.reloading && (
        <text x={W - M} y={H - 8} class="diagram-reload">
          перезарядка…
        </text>
      )}
    </svg>
  );
}
