import { test, expect } from 'vitest';
import {
  computeTimeline,
  stateAt,
  stepStates,
  splitStrings,
  STEP_DURATIONS,
} from './sequence';
import type { SequenceStep } from '../../data/types';

// Из seed Билл Дрилла: engage T1 ×2, move P1→P2, reload, engage T2 ×5
const sequence: SequenceStep[] = [
  { action: 'engage', target: 'T1', shots: 2 },
  { action: 'move', from: 'P1', to: 'P2' },
  { action: 'reload' },
  { action: 'engage', target: 'T2', shots: 5 },
];

test('таймлайн: длительности и старты арифметически верны', () => {
  const tl = computeTimeline(sequence);
  // engage×2 = 1200 + 400*2 = 2000; move = 1800; reload = 2200; engage×5 = 1200 + 400*5 = 3200
  const step = (i: number) => {
    const s = tl.steps[i];
    if (!s) throw new Error(`нет шага #${i}`);
    return s;
  };
  const a = step(0);
  const b = step(1);
  const c = step(2);
  const d = step(3);
  expect(a.start).toBe(0);
  expect(a.duration).toBe(STEP_DURATIONS.engageBase + 2 * STEP_DURATIONS.engagePerShot);
  expect(b.start).toBe(2000);
  expect(b.duration).toBe(1800);
  expect(c.start).toBe(3800);
  expect(c.duration).toBe(2200);
  expect(d.start).toBe(6000);
  expect(d.duration).toBe(3200);
  expect(tl.total).toBe(9200);
});

test('stateAt внутри engage: активная мишень и счёт выстрелов', () => {
  const tl = computeTimeline(sequence);
  const st = stateAt(tl, 1000); // середина первого engage (2 выстрела за 2000 мс)
  expect(st.phase).toBe('playing');
  expect(st.activeTarget).toBe('T1');
  expect(st.shotsDone.T1).toBe(1);
});

test('stateAt: повторный engage той же мишени накапливает счётчик', () => {
  // el presidente-паттерн: T1 ×2, затем снова T1 ×2
  const tl = computeTimeline([
    { action: 'engage', target: 'T1', shots: 2 },
    { action: 'engage', target: 'T1', shots: 2 },
  ]);
  const first = 2000; // engage×2 = 2000 мс
  const st = stateAt(tl, first + 1000); // середина второй серии: 2 + 1 выстрел
  expect(st.shotsDone.T1).toBe(3);
});

test('stateAt внутри move: интерполяция прогресса', () => {
  const tl = computeTimeline(sequence);
  const st = stateAt(tl, 2000 + 900); // середина move
  expect(st.activeMove?.from).toBe('P1');
  expect(st.activeMove?.to).toBe('P2');
  expect(st.activeMove?.progress).toBeCloseTo(0.5, 5);
  expect(st.activeTarget).toBeUndefined();
});

test('stateAt внутри reload', () => {
  const tl = computeTimeline(sequence);
  const st = stateAt(tl, 4000);
  expect(st.reloading).toBe(true);
  expect(st.shotsDone.T1).toBe(2);
});

test('stateAt за пределами: done, все выстрелы сделаны', () => {
  const tl = computeTimeline(sequence);
  const st = stateAt(tl, 99999);
  expect(st.phase).toBe('done');
  expect(st.shotsDone).toEqual({ T1: 2, T2: 5 });
});

test('stateAt до старта: idle', () => {
  const tl = computeTimeline(sequence);
  const st = stateAt(tl, -1);
  expect(st.phase).toBe('idle');
  expect(st.shotsDone).toEqual({});
});

test('stepStates: по состоянию на шаг, канонические значения', () => {
  const tl = computeTimeline(sequence);
  const states = stepStates(tl);
  expect(states).toHaveLength(4);
  expect(states[0]?.activeTarget).toBe('T1');
  expect(states[0]?.shotsDone.T1).toBe(2);
  expect(states[1]?.activeMove?.progress).toBe(1);
  expect(states[2]?.reloading).toBe(true);
  expect(states[3]?.activeTarget).toBe('T2');
  expect(states[3]?.shotsDone).toEqual({ T1: 2, T2: 5 });
});

test('stateAt со snapMoves: прогресс перемещения только 0 или 1', () => {
  const tl = computeTimeline(sequence);
  const first = stateAt(tl, 2000 + 100, { snapMoves: true }); // начало move
  expect(first.activeMove?.progress).toBe(0);
  const mid = stateAt(tl, 2000 + 900, { snapMoves: true }); // после середины move
  expect(mid.activeMove?.progress).toBe(1);
});

test('стрельба в движении: move с engage растягивается на выстрелы и ведёт счёт', () => {
  // Скрэмблер: переход A→B, в движении 2 в центральную
  const tl = computeTimeline([
    { action: 'move', from: 'A', to: 'B', engage: [{ target: 'T2', shots: 2 }] },
  ]);
  expect(tl.total).toBe(STEP_DURATIONS.move + 2 * STEP_DURATIONS.engagePerShot);
  const st = stateAt(tl, 1400); // середина перехода: 1 выстрел из 2 сделан
  expect(st.activeMove?.from).toBe('A');
  expect(st.activeTarget).toBe('T2');
  expect(st.shotsDone.T2).toBe(1);
  expect(stateAt(tl, 99999).shotsDone).toEqual({ T2: 2 });
});

test('стрельба в движении: несколько мишеней на переходе обстреливаются по порядку', () => {
  // CoF 50, серия 7: двигаясь к линии 5 м — по 4 в каждую, всего 12
  const tl = computeTimeline([
    {
      action: 'move',
      from: 'P4',
      to: 'P1',
      engage: [
        { target: 'T1', shots: 4 },
        { target: 'T2', shots: 4 },
        { target: 'T3', shots: 4 },
      ],
    },
  ]);
  const st = stateAt(tl, 2250); // треть перехода: 4 выстрела сделаны, активна вторая мишень
  expect(st.shotsDone).toEqual({ T1: 4 });
  expect(st.activeTarget).toBe('T2');
  expect(stepStates(tl)[0]?.shotsDone).toEqual({ T1: 4, T2: 4, T3: 4 });
});

test('splitStrings: без меток — одна серия, позиции — путь стрелка', () => {
  const strings = splitStrings(sequence); // engage T1×2, move P1→P2, reload, engage T2×5
  expect(strings).toHaveLength(1);
  expect(strings[0]?.steps).toEqual(sequence);
  expect([...(strings[0]?.positions ?? [])]).toEqual(['P1', 'P2']);
});

test('splitStrings: метки режут sequence на серии; позиции — где серия идёт', () => {
  // «The Wall», сокращённо: серия 1 — от декорации к отметке 5 м; серия 2 — на 5 м;
  // серия 3 — старт с центра 10 м (at), уход на крайнюю
  const strings = splitStrings([
    { action: 'engage', target: 'T1', shots: 4 },
    { action: 'move', from: 'P25', to: 'P5' },
    { action: 'engage', target: 'T1', shots: 4 },
    { action: 'engage', target: 'T1', shots: 3, string: 2 },
    { action: 'engage', target: 'T1', shots: 3, string: 3, at: 'P10c' },
    { action: 'move', from: 'P10c', to: 'P10l' },
    { action: 'engage', target: 'T1', shots: 3 },
  ]);
  expect(strings.map((s) => s.steps.length)).toEqual([3, 1, 3]);
  expect(strings.map((s) => [...s.positions])).toEqual([
    ['P25', 'P5'], // старт там, откуда первый переход упражнения
    ['P5'], // без переходов — там, где закончилась предыдущая серия
    ['P10c', 'P10l'], // at: серия стартует не там, где кончилась предыдущая
  ]);
});

test('splitStrings: серия с перехода стартует от него; at бывает и у первой серии; пусто — без серий', () => {
  // «Intermediate Carbine»: серия 1 — с линии огня, серия 2 — спринт со старта
  const strings = splitStrings([
    { action: 'engage', target: 'T50', shots: 6, at: 'LINE' },
    { action: 'engage', target: 'T200', shots: 6, string: 2 },
    { action: 'move', from: 'START', to: 'LINE', string: 3 },
    { action: 'engage', target: 'T200', shots: 6 },
  ]);
  expect(strings.map((s) => [...s.positions])).toEqual([['LINE'], ['LINE'], ['START', 'LINE']]);
  expect(splitStrings([])).toEqual([]);
});

test('activeStep — номер шага серии: по нему схема подсвечивает текущее положение', () => {
  const two: SequenceStep[] = [
    { action: 'engage', target: 'T1', shots: 1 },
    { action: 'engage', target: 'T1', shots: 1 },
  ];
  const tl = computeTimeline(two); // по 1600 мс
  expect(stateAt(tl, 100).activeStep).toBe(0);
  expect(stateAt(tl, 1700).activeStep).toBe(1);
  expect(stateAt(tl, tl.total).activeStep).toBeUndefined(); // конец — ничего не подсвечено
  expect(stepStates(tl).map((s) => s.activeStep)).toEqual([0, 1]);
});

test('смена положений на месте: splitStrings собирает по позициям цепочку с номерами шагов', () => {
  const [only] = splitStrings([
    { action: 'engage', target: 'T1', shots: 2, posture: 'standing' },
    { action: 'engage', target: 'T1', shots: 2, posture: 'kneeling' },
    { action: 'engage', target: 'T1', shots: 2, posture: 'prone' },
    { action: 'move', from: 'P1', to: 'P2' },
    { action: 'engage', target: 'T1', shots: 2, posture: 'standing' },
    { action: 'engage', target: 'T1', shots: 2, posture: 'standing' },
  ]);
  expect(only?.postures.get('P1')).toEqual([
    { posture: 'standing', from: 0, to: 0 },
    { posture: 'kneeling', from: 1, to: 1 },
    { posture: 'prone', from: 2, to: 2 },
  ]);
  // подряд одно и то же положение — один элемент цепочки, диапазон шагов — оба
  expect(only?.postures.get('P2')).toEqual([{ posture: 'standing', from: 4, to: 5 }]);
});
