import { test, expect } from 'vitest';
import { render } from '@testing-library/preact';
import { multiTargetLayout as layout } from './testFixtures';
import type { Layout } from '../../data/types';
import { LayoutDiagram } from './render';

// Мишени в ряд у дальнего края (CoF 50): подписи мишеней — у верхней кромки поля
const farRow: Layout = {
  unit: 'm',
  width: 12,
  depth: 25,
  positions: [{ id: 'P1', x: 6, y: 20 }],
  targets: [
    { id: 'T1', x: 1, y: 25, type: 'ipsc-metric' },
    { id: 'T2', x: 6, y: 25, type: 'ipsc-metric' },
  ],
};

test('схема содержит svg, позиции и мишени', () => {
  const { container } = render(<LayoutDiagram layout={layout} />);
  expect(container.querySelector('svg')).toBeTruthy();
  expect(container.textContent).toContain('P1');
  expect(container.textContent).toContain('T1');
  expect(container.textContent).toContain('T2');
  const targets = container.querySelectorAll('[data-target]');
  expect(targets.length).toBe(layout.targets.length);
});

test('подписи дистанций: евклид по координатам, округлённые метры', () => {
  const { container } = render(<LayoutDiagram layout={layout} />);
  const text = container.textContent ?? '';
  // T1→ближайшая позиция P2: hypot(2,10) ≈ 10.2 → «10 м»; T2→P2: 13.4 → «13 м»
  expect(text).toContain('T1 · 10 м');
  expect(text).toContain('T2 · 13 м');
});

test('барьер и стрелка движения рендерятся', () => {
  const { container } = render(<LayoutDiagram layout={layout} />);
  expect(container.textContent).toContain('barrel');
  expect(container.textContent).toContain('Движение P1→P2');
});

test('сжатый переход подписан реальной дистанцией (спринт 50 м)', () => {
  const { container } = render(<LayoutDiagram layout={layout} />);
  expect(container.textContent).toContain('50 м');
});

test('переход без distance подписан округлённой длиной отрезка', () => {
  const noDistance = { ...layout, movement: [{ from: 'P1', to: 'P2', style: 'advance' as const }] };
  const { container } = render(<LayoutDiagram layout={noDistance} />);
  // P1(4,1)→P2(6,3): hypot(2,2) ≈ 2.8 → «3 м»
  expect(container.textContent).toContain('3 м');
});

test('придвинутая дальняя мишень подписана реальной дистанцией', () => {
  // ось сжата: мишень нарисована в 20 м, реально — 200 м
  const far: Layout = {
    unit: 'm',
    width: 8,
    depth: 24,
    positions: [{ id: 'P1', x: 4, y: 1 }],
    targets: [{ id: 'T1', x: 4, y: 21, type: 'ipsc-classic', distance: 200 }],
  };
  const { container } = render(<LayoutDiagram layout={far} />);
  expect(container.textContent).toContain('T1 · 200 м');
});

test('сжатая схема подписывает дальнюю границу реальной глубиной', () => {
  const far: Layout = {
    unit: 'm',
    width: 8,
    depth: 24,
    realDepth: 202,
    positions: [{ id: 'P1', x: 4, y: 1 }],
    targets: [{ id: 'T1', x: 4, y: 21, type: 'ipsc-classic', distance: 200 }],
  };
  const { container } = render(<LayoutDiagram layout={far} />);
  expect(container.textContent).toContain('дальняя граница 202 м');
});

test('подпись дальней границы — над полем, а не на мишенях у дальнего края', () => {
  const { container } = render(<LayoutDiagram layout={farRow} />);
  const caption = container.querySelector('.diagram-caption');
  const field = container.querySelector('.diagram-field');
  // низ подписи (базовая линия + выносные) выше верха подписей мишеней
  expect(Number(caption?.getAttribute('y'))).toBeLessThan(
    Number(container.querySelector('.diagram-target-label')?.getAttribute('y')) - 12,
  );
  expect(Number(caption?.getAttribute('y'))).toBeLessThan(Number(field?.getAttribute('y')));
});

test('playback подсвечивает активную мишень и счёт выстрелов', () => {
  const { container } = render(
    <LayoutDiagram
      layout={layout}
      playback={{
        phase: 'playing',
        activeTarget: 'T2',
        reloading: false,
        shotsDone: { T2: 3 },
      }}
    />,
  );
  const active = container.querySelector('[data-target="T2"]');
  expect(active?.getAttribute('class')).toContain('diagram-target--active');
  expect(container.textContent).toContain('×3');
});

test('focus: позиции и линии движения вне выбранной серии бледнеют, мишени — нет', () => {
  // в fixture позиции P1, P2 и одна линия P1→P2
  const dimmed = (focus?: ReadonlySet<string>) => {
    const { container, unmount } = render(<LayoutDiagram layout={layout} focus={focus} />);
    const out = (['[data-position="P1"]', '[data-position="P2"]', '[data-move="P1→P2"]', '[data-target="T1"]']).map(
      (sel) => (container.querySelector(sel)?.getAttribute('class') ?? '').includes('diagram--dim'),
    );
    unmount();
    return out;
  };
  expect(dimmed()).toEqual([false, false, false, false]);
  expect(dimmed(new Set(['P1', 'P2']))).toEqual([false, false, false, false]);
  // серия только на P2: P1 и линия до неё бледнеют
  expect(dimmed(new Set(['P2']))).toEqual([true, false, true, false]);
});

test('штрафная мишень (no-shoot) — пунктирным контуром, класс у группы', () => {
  const withNs: Layout = {
    unit: 'm',
    width: 8,
    depth: 12,
    positions: [{ id: 'P1', x: 4, y: 0 }],
    targets: [
      { id: 'T1', x: 4, y: 12, type: 'ipsc-metric' },
      { id: 'NS1', x: 4.8, y: 12, type: 'ipsc-no-shoot' },
    ],
  };
  const { container } = render(<LayoutDiagram layout={withNs} />);
  expect(container.querySelector('[data-target="NS1"]')?.getAttribute('class')).toContain('diagram-target--noshoot');
  expect(container.querySelector('[data-target="T1"]')?.getAttribute('class')).not.toContain('diagram-target--noshoot');
});

test('«ношот», приклеенный к зачётной мишени (те же координаты), — пунктирный контур вокруг неё без своей подписи', () => {
  const pasted: Layout = {
    unit: 'm',
    width: 8,
    depth: 12,
    positions: [{ id: 'P1', x: 4, y: 0 }],
    targets: [
      { id: 'T1', x: 4, y: 12, type: 'ipsc-metric', distance: 11 },
      { id: 'NS1', x: 4, y: 12, type: 'ipsc-no-shoot', distance: 11 },
    ],
  };
  const { container } = render(<LayoutDiagram layout={pasted} />);
  expect(container.querySelectorAll('[data-target]').length).toBe(1); // одна группа — зачётной мишени
  expect(container.querySelector('[data-target="T1"] .diagram-noshoot')).toBeTruthy();
  expect(container.querySelectorAll('.diagram-target-label').length).toBe(1); // подпись только у T1
});

test('пара мишеней вплотную: вторая подпись уходит под мишень — текст не накладывается', () => {
  const pair: Layout = {
    unit: 'm',
    width: 8,
    depth: 12,
    positions: [{ id: 'P1', x: 4, y: 0 }],
    targets: [
      { id: 'T1', x: 3.8, y: 12, type: 'ipsc-metric', distance: 11 },
      { id: 'T2', x: 4.25, y: 12, type: 'ipsc-metric', distance: 11 },
      { id: 'T3', x: 7.6, y: 12, type: 'ipsc-metric', distance: 11 }, // дальше: подписи T1 и T3 не мешают друг другу
    ],
  };
  const { container } = render(<LayoutDiagram layout={pair} />);
  const labelY = (id: string) =>
    Number(container.querySelector(`[data-target="${id}"] .diagram-target-label`)?.getAttribute('y'));
  const shapeTop = Number(container.querySelector('[data-target="T2"] .diagram-target-shape')?.getAttribute('y'));
  // T1 и T3 — над мишенями (как всегда), T2 между ними по x — под своей мишенью
  expect(labelY('T1')).toBe(labelY('T3'));
  expect(labelY('T2')).toBeGreaterThan(shapeTop);
});

test('четыре мишени вплотную в ряд: подписи раскладываются сами (снизу, затем ярусом), координаты не раздвигаются', () => {
  const four: Layout = {
    unit: 'm',
    width: 8,
    depth: 6.4,
    positions: [{ id: 'P1', x: 4, y: 0 }],
    targets: [2.6, 3.47, 4.53, 5.4].map((x, i) => ({ id: `T${i + 1}`, x, y: 6.4, type: 'ipsc-metric', distance: 6.4 })),
  };
  const { container } = render(<LayoutDiagram layout={four} />);
  const y = (id: string) => Number(container.querySelector(`[data-target="${id}"] .diagram-target-label`)?.getAttribute('y'));
  const shapeBottom = Number(container.querySelector('[data-target="T1"] .diagram-target-shape')?.getAttribute('y')) + 20;
  // сверху помещается то, что не мешает соседям: T1 и T4 сверху, T2 снизу, T3 — ярусом ниже
  expect(y('T1')).toBeLessThan(shapeBottom - 20);
  expect(y('T2')).toBeGreaterThan(shapeBottom);
  expect(y('T3')).toBeGreaterThan(y('T2') + 10);
  expect(y('T4')).toBe(y('T1')); // четвёртой хватает места сверху, рядом с первой
  // подписи не выходят за нижнюю кромку схемы (высота = глубина × 20 + поля)
  expect(y('T4')).toBeLessThanOrEqual(6.4 * 20 + 60 + 10);
});

// Смена положений на месте (серия «GO TO PRONE»: стоя → с колена → лёжа с одной точки)
const postures = new Map([
  [
    'P1',
    [
      { posture: 'standing' as const, from: 0, to: 0 },
      { posture: 'kneeling' as const, from: 1, to: 1 },
      { posture: 'prone' as const, from: 2, to: 2 },
    ],
  ],
]);

test('положения стрелка: под позицией цепочка «стоя → с колена → лёжа», подсвечен шаг activeStep', () => {
  const { container, rerender } = render(<LayoutDiagram layout={layout} postures={postures} />);
  const chain = () => container.querySelector('[data-position="P1"] .diagram-posture');
  expect(chain()?.textContent).toBe('стоя → с колена → лёжа');
  expect(container.querySelector('.diagram-posture--active')).toBeNull(); // без проигрывания

  rerender(
    <LayoutDiagram
      layout={layout}
      postures={postures}
      playback={{ phase: 'playing', reloading: false, shotsDone: {}, activeStep: 1 }}
    />,
  );
  expect(chain()?.querySelector('.diagram-posture--active')?.textContent).toBe('с колена');
});

test('без положений цепочки нет, и схема не становится ниже', () => {
  const plain = render(<LayoutDiagram layout={layout} />);
  const box = plain.container.querySelector('svg')?.getAttribute('viewBox');
  plain.unmount();
  const none = render(<LayoutDiagram layout={layout} postures={new Map()} />);
  expect(none.container.querySelector('.diagram-posture')).toBeNull();
  expect(none.container.querySelector('svg')?.getAttribute('viewBox')).toBe(box);
});

// Позиции вплотную друг над другом (тесты Дифура: зигзаг с шагом около метра)
const tight: Layout = {
  unit: 'm',
  width: 8,
  depth: 12,
  positions: [
    { id: 'P1', x: 4, y: 10 },
    { id: 'P2', x: 3, y: 9 },
  ],
  targets: [{ id: 'T1', x: 4, y: 12, type: 'ipsc-metric' }],
};
const twoChains = new Map([
  ['P1', [{ posture: 'kneeling' as const, from: 0, to: 0 }]],
  ['P2', [{ posture: 'prone' as const, from: 1, to: 1 }]],
]);

test('позиции вплотную друг над другом: цепочка верхней не рисуется — легла бы на нижнюю', () => {
  const { container } = render(<LayoutDiagram layout={tight} postures={twoChains} />);
  expect(container.querySelector('[data-position="P1"] .diagram-posture')).toBeNull();
  expect(container.querySelector('[data-position="P2"] .diagram-posture')?.textContent).toBe('лёжа');
});
