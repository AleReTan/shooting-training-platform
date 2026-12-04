// Рендер мишенной обстановки в SVG (спека §5, §7).
// Чистая геометрия: масштаб S px/м, дальняя граница — сверху.

import type { Layout, LayoutPosition, LayoutTargetRef } from '../../data/types';
import type { PlaybackState } from './types';
import type { PostureLink } from './sequence';
import { POSTURE_LABELS } from '../i18n';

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
  /** Смена положений на месте: у позиции — цепочка положений, подсвечен шаг activeStep. */
  postures?: Map<string, PostureLink[]>;
}) {
  const { layout, playback, focus, postures } = props;
  const off = (...ids: string[]) => !!focus && ids.some((id) => !focus.has(id));

  const chainText = (chain: PostureLink[]): string => chain.map((l) => POSTURE_LABELS[l.posture]).join(' → ');
  const CHAIN = 16; // полоса под меткой позиции под цепочку положений
  const W = layout.width * S + 2 * M;
  const px = (x: number) => x * S + M;
  const py = (y: number) => (layout.depth - y) * S + M + CAP;

  const posById = new Map(layout.positions.map((p) => [p.id, p]));

  const nearestPos = (t: LayoutTargetRef): LayoutPosition =>
    layout.positions.reduce((best, p) => (dist(p, t) < dist(best, t) ? p : best));
  // штрафная мишень вплотную к зачётной считается приклеенной к ней
  const attached = (t: LayoutTargetRef): boolean =>
    layout.targets.some((s) => !isNoShoot(s) && dist(s, t) < 0.3);

  // Подписи мишеней раскладываются сами: на бланках классифайеров мишени стоят парами и
  // четвёрками вплотную и на разных глубинах. Подпись ищет место сверху, снизу, ярусом
  // выше/ниже — там, где её рамка не задевает другую подпись, силуэт мишени (с контуром
  // «ношота»), укрытие с его подписью или метку позиции; свободного места нет — берёт
  // вариант с наименьшим пересечением. Данные хранят реальные координаты.
  interface Box {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
  }
  // ширина текста при кегле 11 px: узкие знаки (пробел, точка, разделитель) — 3 px, прочие — 6.5
  const textWidth = (text: string): number => [...text].reduce((s, ch) => s + (/[ ·,.]/.test(ch) ? 3 : 6.5), 0);
  const overlap = (a: Box, b: Box): number => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));

  // Цепочка положений рисуется под меткой позиции. Когда снизу вплотную стоит другая
  // позиция (тесты Дифура: зигзаг с шагом около метра), текст лёг бы на её кружок —
  // там цепочка не рисуется: одно положение и так названо в легенде.
  // shortcut: в тесном месте не рисуется и цепочка из 2+ положений; when to upgrade — если появится такая карточка, размещать цепочку сбоку от метки.
  const chainOf = (p: LayoutPosition): PostureLink[] | undefined => {
    const chain = postures?.get(p.id);
    if (!chain?.length) return undefined;
    const half = Math.max(9, textWidth(chainText(chain)) / 2);
    const crowded = layout.positions.some((q) => {
      const below = py(q.y) - py(p.y); // экранные координаты: > 0, когда q ниже p
      const w = Math.max(9, textWidth(q.id) / 2);
      return q !== p && below > 0 && below <= 44 && px(q.x) + w > px(p.x) - half && px(q.x) - w < px(p.x) + half;
    });
    return crowded ? undefined : chain;
  };
  const H = layout.depth * S + 2 * M + CAP + (layout.positions.some((p) => chainOf(p)) ? CHAIN : 0);
  const obstacles: Box[] = [];
  for (const t of layout.targets) {
    const steel = t.type.includes('steel') && !t.type.includes('steel-square');
    const outline = !isNoShoot(t) && layout.targets.some((n) => isNoShoot(n) && dist(n, t) < 0.3);
    const hw = steel ? 9 : outline ? 11 : 7;
    const hh = steel ? 9 : outline ? 14 : 10;
    obstacles.push({ x0: px(t.x) - hw, y0: py(t.y) - hh, x1: px(t.x) + hw, y1: py(t.y) + hh });
  }
  for (const b of layout.barriers ?? []) {
    const half = Math.max(8, textWidth(String(b.kind)) / 2); // квадрат укрытия и подпись под ним
    obstacles.push({ x0: px(b.x) - half, y0: py(b.y) - 9, x1: px(b.x) + half, y1: py(b.y) + 25 });
  }
  for (const p of layout.positions) {
    // кружок и метка «P1», а под ними — цепочка положений, когда она есть
    const chain = chainOf(p);
    const half = chain ? Math.max(9, textWidth(chainText(chain)) / 2) : 9;
    obstacles.push({ x0: px(p.x) - half, y0: py(p.y) - 8, x1: px(p.x) + half, y1: py(p.y) + (chain ? 38 : 24) });
  }
  const labelY = new Map<string, number>();
  const rowOf = (t: LayoutTargetRef): number => Math.round(t.y * 2) / 2;
  layout.targets
    .filter((t) => !isNoShoot(t) || !attached(t))
    .sort((a, b) => rowOf(b) - rowOf(a) || a.x - b.x)
    .forEach((t) => {
      // дистанция в подписи — до 0,1 м: точное значение живёт в данных, длинная подпись ложится на соседей
      const half = textWidth(isNoShoot(t) ? t.id : `${t.id} · ${t.distance != null ? Math.round(t.distance * 10) / 10 : '?'} м`) / 2;
      const x0 = Math.max(2, Math.min(px(t.x) - half, W - 2 - half * 2));
      let best: Box | undefined;
      let bestOverlap = Infinity;
      search: for (let level = 0; level < 10; level++) {
        for (const y of [py(t.y) - 14 - 14 * level, py(t.y) + 24 + 14 * level]) {
          const box: Box = { x0, y0: y - 11, x1: x0 + half * 2, y1: y + 3 };
          // сверху — не выше подписи дальней границы (занимает верхние ~16 px); снизу — не за нижнюю кромку
          if (box.y0 < 14 || box.y1 > H - 4) continue;
          const score = obstacles.reduce((sum, o) => sum + overlap(box, o), 0);
          if (score < bestOverlap) {
            best = box;
            bestOverlap = score;
          }
          if (score === 0) break search;
        }
      }
      const box: Box = best ?? { x0, y0: py(t.y) - 25, x1: x0 + half * 2, y1: py(t.y) - 11 };
      obstacles.push(box);
      labelY.set(t.id, box.y1 - 3);
    });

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
        // в подписи — до 0,1 м («8,2 м»): точное значение живёт в данных, длинная подпись ложится на соседей
        const d = t.distance != null ? Math.round(t.distance * 10) / 10 : Math.round(dist(t, near));
        const shots = playback?.shotsDone?.[t.id] ?? 0;
        const active = playback?.activeTarget === t.id;
        // сталь: круглая пластина и поппер — кругом, квадратная — квадратом
        const isSteel = t.type.includes('steel');
        const isSquare = t.type.includes('steel-square');
        const cls = 'diagram-target' + (active ? ' diagram-target--active' : '');
        const labelHalf = textWidth(`${t.id} · ${d} м`) / 2;
        const labelX = Math.min(Math.max(px(t.x), 2 + labelHalf), W - 2 - labelHalf);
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
            {isSteel && !isSquare ? (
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
            <text x={Math.min(Math.max(px(t.x), 15), W - 15)} y={labelY.get(t.id) ?? py(t.y) - 14} class="diagram-target-label">
              {t.id}
            </text>
          </g>
        );
      })}

      {/* Позиции стрелка; смена положений на месте — цепочкой под меткой,
          текущий шаг (activeStep) подсвечен */}
      {layout.positions.map((p) => {
        const chain = chainOf(p);
        const half = chain ? textWidth(chainText(chain)) / 2 : 0;
        const step = playback?.activeStep;
        return (
          <g key={p.id} data-position={p.id} class={off(p.id) ? 'diagram--dim' : undefined}>
            <circle cx={px(p.x)} cy={py(p.y)} r="7" class="diagram-position" />
            <text x={px(p.x)} y={py(p.y) + 20} class="diagram-position-label">
              {p.id}
            </text>
            {chain?.length ? (
              <text x={Math.min(Math.max(px(p.x), 2 + half), W - 2 - half)} y={py(p.y) + 34} class="diagram-posture">
                {chain.flatMap((l, i) => [
                  ...(i > 0 ? [' → '] : []),
                  <tspan
                    key={i}
                    class={step != null && l.from <= step && step <= l.to ? 'diagram-posture--active' : undefined}
                  >
                    {POSTURE_LABELS[l.posture]}
                  </tspan>,
                ])}
              </text>
            ) : null}
          </g>
        );
      })}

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
