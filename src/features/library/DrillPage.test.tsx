import { test, expect, afterEach, beforeAll, vi } from 'vitest';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/preact';
import { DrillPage } from './DrillPage';
import { sortAuthors } from './authors';
import { loadData, type AppData } from '../../data/load';
import { shortId } from '../../data/shortId';

let data: AppData;
beforeAll(async () => {
  data = await loadData();
});

afterEach(cleanup);

const text = (sel: string) => document.querySelector(sel)?.textContent ?? '';

test('открытое упражнение засчитывается своему автору — в фильтре каталога он поднимется', () => {
  window.localStorage.clear();
  window.localStorage.setItem('shooting-authors-v1', '{"USPSA": 3}');
  render(<DrillPage id="go-to-prone-nods" data={data} />);
  expect(sortAuthors(['USPSA', 'CLIFF'])).toEqual(['USPSA', 'CLIFF']); // одно открытие — ещё не обгон

  cleanup();
  render(<DrillPage id="the-wall" data={data} />);
  render(<DrillPage id="one-target-nods" data={data} />); // три упражнения CLIFF против трёх обращений к USPSA — равный счёт не в её пользу
  expect(sortAuthors(['USPSA', 'CLIFF'])[0]).toBe('CLIFF');
});

test('карточка Bill Drill: имя, шаги, пар-таймы, курс, схема', () => {
  render(<DrillPage id="bill-drill-carbine" data={data} />);

  expect(screen.getByText('Bill Drill (carbine)')).toBeTruthy();
  expect(screen.getByText(/Bill Wilson/)).toBeTruthy();

  // шаги — нумерованным списком
  const steps = document.querySelectorAll('ol li');
  expect(steps.length).toBe(3);
  expect(steps[0]?.textContent).toContain('Карабин в готовности');

  // пар-таймы — таблицей
  expect(document.querySelector('table')).toBeTruthy();
  expect(screen.getByText('2.5 с')).toBeTruthy();

  // SVG-схема с плеером
  expect(document.querySelector('svg.diagram')).toBeTruthy();
  expect(screen.getByText('Шаг вперёд')).toBeTruthy();

  // курс, куда входит упражнение
  expect(screen.getByText('Входит в курсы')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'T-Rex Arms: карабинный путь' })).toBeTruthy();

  // тип тренировки — «огневая», не «боевая»
  const meta = document.querySelector('.drill-card__meta')?.textContent ?? '';
  expect(meta).toContain('огневая');
  expect(meta).not.toContain('боевая');
});

test('карточка Стены: тип «холостая», не «сухая»', () => {
  render(<DrillPage id="wall-dry" data={data} />);
  expect(screen.getByText('Wall Drill (dry)')).toBeTruthy();
  const meta = document.querySelector('.drill-card__meta')?.textContent ?? '';
  expect(meta).toContain('холостая');
  expect(meta).not.toContain('сухая');
  expect(meta).not.toContain('0 патр.'); // без патронов — без пустого счётчика
});

test('«Выполнение» многосерийного упражнения: номер серии бейджем, место — заголовком, действия по строкам', () => {
  render(<DrillPage id="the-wall" data={data} />);
  const ol = document.querySelector('ol.drill-page__steps');
  expect(ol?.classList.contains('drill-page__steps--titled')).toBe(true);
  const items = ol?.querySelectorAll('li');
  expect(items?.length).toBe(8); // 7 серий + итог
  const second = items?.[1];
  expect(second?.querySelector('.drill-page__series')?.textContent).toBe('2');
  // «Серия 2 · » скрыто visually — для читалки оно остаётся в заголовке
  expect(second?.querySelector('.drill-page__label')?.textContent).toBe('Серия 2 · 5 м, «Mozambique»');
  expect([...(second?.querySelectorAll('.drill-page__line') ?? [])].map((n) => n.textContent)).toEqual([
    '2 выстрела в корпус и 1 в голову',
    'перезарядка с сохранением',
    'снова 2 в корпус и 1 в голову — в пассивном режиме',
  ]);
  // блок без серии («Итог по сериям») — с пустым бейджем: текст выровнен с сериями
  expect(items?.[7]?.querySelector('.drill-page__series--empty')).toBeTruthy();
});

test('«Выполнение» обычного упражнения остаётся нумерованным списком без маркеров у одиночных шагов', () => {
  render(<DrillPage id="bill-drill-carbine" data={data} />);
  const ol = document.querySelector('ol.drill-page__steps');
  expect(ol?.classList.contains('drill-page__steps--titled')).toBe(false);
  expect(ol?.querySelectorAll('.drill-page__label').length ?? 0).toBe(0);
  expect(ol?.querySelectorAll('.drill-page__line').length ?? 0).toBe(0);
});

test('«Цель», «Условия» и «Техника безопасности» — по предложениям и «;», а не сплошной абзац', () => {
  render(<DrillPage id="trex-50-round-cof" data={data} />);
  // цель: три предложения — три абзаца, без заголовка и маркеров
  const goal = document.querySelector('h3 + .drill-page__prose');
  expect(goal?.querySelectorAll('.drill-page__para').length).toBe(3);
  expect(goal?.querySelector('.drill-page__label, .drill-page__line')).toBeNull();
  // условия: «Разметка 25×10 м» — заголовок, три факта — с маркерами
  const setup = document.querySelector('.drill-page__setup');
  expect(setup?.querySelector('.drill-page__label')?.textContent).toBe('Разметка 25×10 м');
  expect(setup?.querySelectorAll('.drill-page__line').length).toBe(3);
  // безопасность: одно предложение с «;» — две строки
  const safety = document.querySelectorAll('.drill-page__prose')[3];
  expect(safety?.querySelectorAll('.drill-page__line').length).toBe(2);
});

test('needsReview: на карточке видна пометка «на проверке»', () => {
  // фикстура не зависит от данных: помечаем сверенное упражнение, не трогая общий набор
  const drill = { ...data.drillById.get('the-wall')!, needsReview: true };
  const flagged = { ...data, drillById: new Map(data.drillById).set(drill.id, drill) };
  render(<DrillPage id={drill.id} data={flagged} />);
  expect(screen.getByText('на проверке')).toBeTruthy();
  expect(
    document.querySelector('.drill-page__review')?.textContent,
  ).toContain('сверь с первоисточником');
});

test('печать: кнопка вызывает window.print, шум уходит с листа', () => {
  const orig = window.print;
  window.print = vi.fn();
  try {
    render(<DrillPage id="bill-drill-carbine" data={data} />);
    fireEvent.click(screen.getByText('печать'));
    expect(window.print).toHaveBeenCalled();
    // таймер и прочие не-бумажные блоки помечены no-print (скрыты стилями печати)
    expect(document.querySelector('.no-print .timer')).toBeTruthy();
    expect(document.querySelectorAll('.no-print').length).toBeGreaterThanOrEqual(2);
  } finally {
    window.print = orig;
  }
});

const fold = (name: string) =>
  [...document.querySelectorAll<HTMLDetailsElement>('details.drill-page__fold')].find(
    (d) => d.querySelector(':scope > summary')?.textContent === name,
  );

test('схема и таймер — свёрнутые блоки: раскрываются по запросу, на печать схема попадает', () => {
  render(<DrillPage id="trex-50-round-cof" data={data} />);
  const schema = fold('Схема');
  const timer = fold('Таймер');
  expect(schema?.querySelector('svg.diagram')).toBeTruthy();
  expect(timer?.querySelector('.timer')).toBeTruthy();
  // по умолчанию закрыты: развёрнутые «болтаются на экране»
  expect(schema?.open).toBe(false);
  expect(timer?.open).toBe(false);

  const orig = window.print;
  window.print = vi.fn();
  try {
    fireEvent.click(screen.getByText('печать'));
    // закрытый <details> не печатается — схема должна попасть на лист
    expect(schema?.open).toBe(true);
  } finally {
    window.print = orig;
  }
});

test('назад из упражнения курса — к курсу; упражнение вне курсов — в каталог', () => {
  const { rerender } = render(<DrillPage id="bill-drill-carbine" data={data} />);
  const back = () => document.querySelector('.drill-page__nav a') as HTMLAnchorElement;
  expect(back().getAttribute('href')).toBe('#/course/trex-carbine');
  expect(back().textContent).toContain('T-Rex Arms: карабинный путь');

  rerender(<DrillPage id="the-wall" data={data} />);
  expect(back().getAttribute('href')).toBe('#/');
});

test('упражнение CLIFF: в источнике — ссылка на Telegram автора', () => {
  render(<DrillPage id="the-wall" data={data} />);
  const link = document.querySelector<HTMLAnchorElement>('a[href="https://t.me/beard_cliff"]');
  expect(link).toBeTruthy();
  expect(link?.closest('p')?.textContent).toContain('Источник: CLIFF');
});

test('другое упражнение не наследует ввод: лист подсчёта и пар-тайм начинаются заново', () => {
  const { rerender } = render(<DrillPage id="trex-50-round-cof" data={data} />);
  fireEvent.input(screen.getByLabelText('Серия 1, время, с'), { target: { value: '5' } });
  fireEvent.input(screen.getByLabelText('Мишень 1, зона A'), { target: { value: '2' } });
  rerender(<DrillPage id="the-wall" data={data} />);
  expect((screen.getByLabelText('Серия 1, время, с') as HTMLInputElement).value).toBe('');
  expect(text('.hfsheet__points')).toBe('Очки: 0');

  rerender(<DrillPage id="bill-drill-carbine" data={data} />);
  expect((screen.getByLabelText('Пар, с') as HTMLInputElement).value).toBe('4');
  rerender(<DrillPage id="the-wall" data={data} />);
  expect((screen.getByLabelText('Пар, с') as HTMLInputElement).value).toBe('');
});

test('share: кнопка «копировать ссылку» копирует короткий адрес упражнения и подтверждает', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  render(<DrillPage id="bill-drill-carbine" data={data} />);
  fireEvent.click(screen.getByText('копировать ссылку'));
  await waitFor(() => expect(writeText).toHaveBeenCalled());
  const url = writeText.mock.calls[0]?.[0] as string;
  // короткий роут #/d/<код>, код детерминирован по id
  expect(url.endsWith(`/#/d/${shortId('bill-drill-carbine')}`)).toBe(true);
  expect(screen.getByText('скопировано')).toBeTruthy();
});

test('бланк источника: внешней ссылки на CDN больше нет — она не открывается', () => {
  render(<DrillPage id="trex-50-round-cof" data={data} />);
  expect(document.querySelector('.drill-page__form')).toBeNull();
  expect(document.querySelector('a[href*="img.trex-arms.com"]')).toBeNull();
});

test('бланк источника картинкой: сворачивающийся блок, файл лежит в public/, без навигации', () => {
  render(<DrillPage id="trex-50-round-cof" data={data} />);
  const img = document.querySelector('.drill-page__form-img img');
  expect(img?.getAttribute('src')).toBe('media/trex/50rd-carbine-cof.webp');

  // service worker отвечает на любую навигацию оболочкой приложения: картинка
  // не должна вести себя как ссылка (в т.ч. target="_blank") — иначе PWA виснет
  expect(img?.closest('a')).toBeNull();
  // и без своего зума: приближение и прокрутка — нативным щипком браузера
  // (кнопка с прокруткой в рамке была «слишком близко и неудобно двигать»)
  expect(document.querySelector('.drill-page__form-img button, .drill-page__form-img a')).toBeNull();

  // блок стоит внутри блока «Схема», до самой схемы
  const block = document.querySelector('details.drill-page__form-img');
  const diagram = document.querySelector('svg.diagram');
  expect(block).toBeTruthy();
  expect(
    block!.compareDocumentPosition(diagram!) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();

  // битого пути к картинке быть не должно — иначе блок раскрывается в пустоту
  for (const d of data.drills) {
    for (const i of d.media?.images ?? []) {
      if (i.file) expect(existsSync(join('public', i.file)), `${d.id}: ${i.file}`).toBe(true);
    }
  }
});

test('условия — отдельным блоком до «Выполнения»: серии нумеруются с 1', () => {
  render(<DrillPage id="the-wall" data={data} />);
  expect(screen.getByRole('heading', { level: 3, name: 'Условия' })).toBeTruthy();
  expect(document.querySelector('.drill-page__setup')?.textContent).toContain('декорация на 25 м по центру');
  expect(document.querySelector('ol li .drill-page__label')?.textContent).toMatch(/^Серия 1/);
});

test('ни в одном упражнении условия не сдвигают нумерацию серий', async () => {
  const { drills } = await loadData();
  const displaced = drills.filter((d) => {
    const i = (d.steps.ru ?? []).findIndex((s) => /^Серия 1\b/.test(s));
    return i > 0;
  });
  expect(displaced.map((d) => d.id)).toEqual([]);
});

test('лист подсчёта хит-фактора: есть у упражнений с хит-фактором, у остальных нет', () => {
  render(<DrillPage id="trex-50-round-cof" data={data} />);
  expect(document.querySelector('.hfsheet')).toBeTruthy();
  cleanup();
  render(<DrillPage id="bill-drill-carbine" data={data} />);
  expect(document.querySelector('.hfsheet')).toBeNull();
});

test('несуществующий id → «Упражнение не найдено» и ссылка в каталог', () => {
  render(<DrillPage id="no-such-drill" data={data} />);
  expect(screen.getByText('Упражнение не найдено')).toBeTruthy();
  const back = screen.getByText('← В каталог') as HTMLAnchorElement;
  expect(back.getAttribute('href')).toBe('#/');
});

test('многосерийные упражнения: переключатель серий на месте, расклад по сериям — полный расход', () => {
  const marked = data.drills.filter((d) => (d.layout?.sequence ?? []).some((s) => s.string != null));
  // список растёт по мере проверки классифайеров USPSA: сверяем минимум, остальное — инвариантами ниже
  expect(marked.map((d) => d.id)).toEqual(
    expect.arrayContaining([
      '4-bill-drill-uspsa',
      'go-to-prone-nods',
      'meu-soc-qualification-course',
      'nods-transition-nods',
      'one-target-nods',
      'the-wall',
      'trex-50-round-cof',
      'trex-50-round-pistol',
      'trex-cqr-assessment',
      'trex-intermediate-carbine',
    ]),
  );

  for (const d of marked) {
    const steps = d.layout?.sequence ?? [];
    // первая серия — с первого шага, остальные — по меткам
    const count = 1 + steps.filter((s) => s.string != null).length;
    const { container, unmount } = render(<DrillPage id={d.id} data={data} />);
    const options = container.querySelectorAll('[role="radiogroup"][aria-label="Серия"] [role="radio"]').length;
    expect(options, d.id).toBe(count);
    unmount();
    if (d.scoring.strings != null) expect(d.scoring.strings, d.id).toBe(count);

    // выстрелы по всем сериям — весь боекомплект; позиция старта серии (at) существует
    const shots = steps.reduce(
      (sum, s) =>
        sum + (s.action === 'engage' ? s.shots : s.action === 'move' ? (s.engage ?? []).reduce((a, e) => a + e.shots, 0) : 0),
      0,
    );
    expect(shots, d.id).toBe(d.rounds);
    for (const s of steps) {
      if (s.at != null) expect(d.layout?.positions.some((p) => p.id === s.at), `${d.id}: at ${s.at}`).toBe(true);
    }
  }
});

test('классифайер USPSA 08-01 сверен с бланком: схема, две серии, лист подсчёта, картинка схемы', () => {
  const drill = data.drillById.get('4-bill-drill-uspsa')!;
  expect(drill.needsReview).toBeFalsy();
  expect(drill.scoring).toEqual({ type: 'hit-factor', points: 120, strings: 2 });
  // по схеме бланка: ближняя пара на 15 ярдов, дальняя на 35
  expect(drill.distance).toEqual({ min: 13.7, max: 32, unit: 'm' });
  expect(drill.steps.ru.join(' ')).toContain('только сильной рукой без поддержки (PCC — только с сильного плеча)');

  const { container } = render(<DrillPage id="4-bill-drill-uspsa" data={data} />);
  expect(container.querySelectorAll('[role="radiogroup"][aria-label="Серия"] [role="radio"]').length).toBe(2);
  expect(container.querySelectorAll('.hfsheet__times input').length).toBe(2);
  // в файле бланка — только схема, подпись блока это говорит
  expect(container.querySelector('.drill-page__form-img summary')?.textContent).toBe('Схема из бланка (USPSA) — картинкой');
});
