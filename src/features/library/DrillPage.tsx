// Карточка упражнения: все разделы схемы Drill (спека §8 п.2).

import { useEffect, useState } from 'preact/hooks';
import { localized, localizedList, PAR_LABELS, FIRE_LABELS } from '../../app/i18n';
import { SequencePlayer } from '../../app/diagram/SequencePlayer';
import { HitFactorSheet } from '../calc/HitFactorSheet';
import { TimerPanel } from '../../features/timer/TimerPanel';
import { useFavorites } from './favorites';
import { touchAuthor } from './authors';
import { presentText, type PresentedText } from './stepText';
import { distanceText } from './DrillCard';
import type { AppData } from '../../data/load';
import { shortId } from '../../data/shortId';
import type { Drill } from '../../data/types';

/** Текст карточки по строкам: заголовок (если есть) и строки. Маркер пункта — только
 *  у настоящего перечисления (перенос строки, «;») или под заголовком; предложения
 *  связного текста идут просто с новой строки. */
function TextLines(props: { text: string; title?: boolean; bullets?: boolean }) {
  const p = presentText(props.text, { title: props.title });
  const plain = props.bullets === false || (p.title == null && !p.listed);
  return (
    <>
      {p.title ? <b class="drill-page__label">{p.title}</b> : null}
      {p.lines.map((line, i) => (
        <span key={i} class={plain ? 'drill-page__para' : 'drill-page__line'}>
          {line}
        </span>
      ))}
    </>
  );
}

/** Заголовок шага: «место серии» или подпись; «Серия N» — только без бейджа со номером. */
const stepHeading = (s: PresentedText, badge: boolean): string | undefined => {
  if (s.series == null) return s.title;
  const series = badge ? '' : `Серия ${s.series}${s.title ? ' · ' : ''}`;
  return `${series}${s.title ?? ''}` || undefined;
};

export function DrillPage({ id, data }: { id: string; data: AppData }) {
  const { drillById, coursesByDrillId, taxonomy } = data;
  // Хуки до раннего return: drill может быть не найден.
  const [favorites, toggleFav] = useFavorites();
  const [copied, setCopied] = useState(false);
  const drill = drillById.get(id);

  // открытие упражнения — обращение к автору: в фильтре каталога он поднимается
  useEffect(() => {
    if (drill) touchAuthor(drill.source.origin);
  }, [drill]);

  if (!drill) {
    return (
      <section>
        <h2>Упражнение не найдено</h2>
        <p>
          <a href="#/">← В каталог</a>
        </p>
      </section>
    );
  }

  const copyLink = async () => {
    // короткий адрес #/d/<код> собираем из id: он не зависит от того, как открыли страницу
    const url = new URL(`#/d/${shortId(drill.id)}`, window.location.href).href;
    // без защищённого контекста (http) буфер недоступен — показываем адрес вручную
    if (!navigator.clipboard?.writeText) {
      window.prompt('Ссылка на упражнение', url);
      return;
    }
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const tagLabels = new Map(taxonomy.tags.map((t) => [t.id, localized(t.label)]));
  const targetLabels = new Map(taxonomy.targetTypes.map((t) => [t.id, localized(t.label)]));
  const courses = coursesByDrillId.get(drill.id) ?? [];
  // официальный бланк/схема источника — локальной картинкой над схемой
  const form = drill.media?.images?.[0];
  // назад — к курсу, куда входит упражнение; вне курсов (// shortcut: или в двух и
  // больше курсах — тогда в каталог, курсы перечислены внизу карточки)
  const course = courses.length === 1 ? courses[0] : undefined;

  const isFav = favorites.includes(drill.id);

  // шаги — заголовком и действиями построчно; нумерация списка не нужна, если заголовок
  // (место или номер серии) есть у каждого шага — серии получают бейдж с номером
  const steps = localizedList(drill.steps).map((s) => presentText(s));
  const titled = steps.length > 0 && steps.every((s) => s.title != null || s.series != null);

  // свёрнутые блоки (схема) не печатаются: раскрываем верхние блоки на время печати —
  // вложенный «Бланк — картинкой» остаётся закрытым, как и до печати
  const printCard = () => {
    const folded = [...document.querySelectorAll<HTMLDetailsElement>('details.drill-page__fold:not([open])')];
    folded.forEach((d) => (d.open = true));
    window.print();
    window.addEventListener('afterprint', () => folded.forEach((d) => (d.open = false)), { once: true });
  };

  // у холостых патронов нет — тип тренировки уже говорит «холостая»
  const metaParts = [
    distanceText(drill.distance),
    drill.rounds > 0 ? `${drill.rounds} патр.` : '',
    `сложность ${drill.difficulty}/5`,
    drill.fireMode.map((m) => FIRE_LABELS[m] ?? m).join(' + '),
  ].filter(Boolean);

  return (
    <section>
      <p class="drill-page__nav">
        {course ? (
          <a href={`#/course/${course.id}`}>← {localized(course.name)}</a>
        ) : (
          <a href="#/">← В каталог</a>
        )}
      </p>
      <div class="drill-page__head">
        <h2>{localized(drill.name)}</h2>
        <div class="drill-page__actions">
          <button type="button" class="drill-page__share" aria-live="polite" onClick={copyLink}>
            {copied ? 'скопировано' : 'копировать ссылку'}
          </button>
          <button type="button" class="drill-page__print" onClick={printCard}>
            печать
          </button>
          <button
            type="button"
            class={'drill-card__star' + (isFav ? ' drill-card__star--on' : '')}
            aria-pressed={isFav}
            aria-label={isFav ? 'убрать из избранного' : 'в избранное'}
            onClick={() => toggleFav(drill.id)}
          >
            ★
          </button>
        </div>
      </div>
      {drill.name.en && drill.name.en !== drill.name.ru ? (
        <p class="drill-page__alt">{drill.name.en}</p>
      ) : null}

      <p class="drill-card__meta">{metaParts.join(' · ')}</p>

      {drill.needsReview ? (
        <p class="drill-page__review">
          <strong>на проверке</strong> — черновой импорт: сверь с первоисточником
        </p>
      ) : null}

      <p class="drill-card__tags">
        {drill.tags.map((t) => tagLabels.get(t) ?? t).join(' · ')}
      </p>

      <p>
        Источник: {drill.source.origin}
        {drill.source.url ? (
          <>
            {' — '}
            <a href={drill.source.url} rel="noreferrer" target="_blank">
              ссылка
            </a>
          </>
        ) : null}
      </p>

      <h3>Цель</h3>
      <div class="drill-page__prose">
        <TextLines text={localized(drill.goal)} title={false} bullets={false} />
      </div>

      {drill.setup ? (
        <>
          <h3>Условия</h3>
          <div class="drill-page__setup drill-page__prose">
            <TextLines text={localized(drill.setup)} />
          </div>
        </>
      ) : null}

      <h3>Выполнение</h3>
      <ol
        class={'drill-page__steps drill-page__prose' + (titled ? ' drill-page__steps--titled' : '')}
        role="list"
      >
        {steps.map((s, i) => {
          const heading = stepHeading(s, titled);
          return (
            <li key={i}>
              {titled ? (
                <span
                  class={'drill-page__series' + (s.series == null ? ' drill-page__series--empty' : '')}
                  aria-hidden="true"
                >
                  {s.series}
                </span>
              ) : null}
              <div class="drill-page__step-text">
                {heading ? (
                  <b class="drill-page__label">
                    {/* списку с бейджами «Серия N» показывает бейдж; для читалки слово остаётся */}
                    {s.series != null && titled ? (
                      <span class="drill-page__vh">{`Серия ${s.series}${s.title ? ' · ' : ''}`}</span>
                    ) : null}
                    {heading}
                  </b>
                ) : null}
                {s.lines.map((line, k) => (
                  <span key={k} class={heading == null && !s.listed ? 'drill-page__para' : 'drill-page__line'}>
                    {line}
                  </span>
                ))}
              </div>
            </li>
          );
        })}
      </ol>

      {drill.parTimes?.length ? (
        <>
          <h3>Пар-таймы</h3>
          <table class="drill-page__pars">
            <tbody>
              {drill.parTimes.map((p) => (
                <tr key={p.level}>
                  <td>{PAR_LABELS[p.level] ?? p.level}</td>
                  <td>{p.time} с</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}

      {drill.safety ? (
        <>
          <h3>Техника безопасности</h3>
          <div class="drill-page__prose">
            <TextLines text={localized(drill.safety)} />
          </div>
        </>
      ) : null}

      {drill.equipment.length ? (
        <>
          <h3>Снаряжение</h3>
          <ul>
            {drill.equipment.map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
        </>
      ) : null}

      {drill.targets.length ? (
        <p>
          Мишени:{' '}
          {drill.targets
            .map((t) => `${t.count} × ${targetLabels.get(t.type) ?? t.type}`)
            .join(', ')}
        </p>
      ) : null}

      {drill.variants ? (
        <>
          <h3>Варианты</h3>
          <ul class="drill-page__prose">
            {localizedList(drill.variants).map((v, i) => (
              <li key={i}>{v}</li>
            ))}
          </ul>
        </>
      ) : null}

      {/* Схема и таймер — свёрнутые блоки: закрыты по умолчанию, развёрнутыми они
          «постоянно болтаются на экране». key по упражнению: у другого упражнения
          блоки заново закрыты, а проигрыватель и таймер внутри не наследуют состояние */}
      {drill.layout || form?.file ? (
        <details key={drill.id} class="drill-page__fold">
          <summary>
            <h3>Схема</h3>
          </summary>
          {form?.file ? (
            <details class="drill-page__form-img">
              <summary>
                {form.caption ?? 'Бланк'}
                {form.credit ? ` (${form.credit})` : ''} — картинкой
              </summary>
              {/* без ссылки и без своего зума: навигацию перехватывает service worker,
                  а приближение и прокрутку делает сам браузер (щипок) */}
              <img
                src={form.file}
                alt={`${form.caption ?? 'Бланк'} упражнения: ${localized(drill.name)}`}
                loading="lazy"
              />
              <p class="drill-page__form-hint">Мелкий текст приблизь щипком — страница двигается как обычно</p>
            </details>
          ) : null}
          {drill.layout ? <SequencePlayer layout={drill.layout} /> : null}
        </details>
      ) : null}

      {drill.scoring.type === 'hit-factor' ? (
        <div class="no-print">
          <h3>Счёт</h3>
          <HitFactorSheet key={drill.id} drill={drill} />
        </div>
      ) : null}

      <div class="no-print">
        <details key={drill.id} class="drill-page__fold">
          <summary>
            <h3>Таймер</h3>
          </summary>
          <TimerPanel parTimes={drill.parTimes} />
        </details>
      </div>

      {drill.related?.length ? (
        <div class="no-print">
          <h3>Похожие</h3>
          <ul>
            {drill.related.map((rid) => {
              const r = drillById.get(rid);
              if (!r) return null;
              return (
                <li key={rid}>
                  <a href={`#/drill/${rid}`}>{localized(r.name)}</a>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      {courses.length ? (
        <div class="no-print">
          <h3>Входит в курсы</h3>
          <ul>
            {courses.map((c) => (
              <li key={c.id}>
                <a href={`#/course/${c.id}`}>{localized(c.name)}</a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* картинки бланков не линкуем наружу: CDN источников из РФ не открывается */}
      {drill.media?.video?.length ? (
        <div class="no-print">
          <h3>Медиа</h3>
          <ul>
            {(drill.media.video ?? []).map((v, i) => (
              <li key={`vid-${i}`}>
                {v.provider === 'youtube' ? (
                  <a href={`https://www.youtube.com/watch?v=${v.id}`} rel="noreferrer" target="_blank">
                    видео ({v.provider})
                  </a>
                ) : (
                  `видео (${v.provider})`
                )}
                {v.credit ? ` — ${v.credit}` : ''}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
