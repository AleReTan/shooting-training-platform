// Частота авторов: сколько раз открывали их упражнения или фильтровали по ним.
// localStorage, без бэкенда (как избранное) — часто используемые стоят в фильтре
// каталога выше.

const KEY = 'shooting-authors-v1';

/** Счётчики авторов; битые данные → пустой объект. */
function scores(): Record<string, number> {
  try {
    const raw = window.localStorage.getItem(KEY);
    const v: unknown = raw ? JSON.parse(raw) : {};
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
    const out: Record<string, number> = {};
    for (const [author, n] of Object.entries(v as Record<string, unknown>)) {
      if (typeof n === 'number' && Number.isFinite(n)) out[author] = n;
    }
    return out;
  } catch {
    return {};
  }
}

/** Засчитывает обращение к автору; приватный режим Safari и т.п. — молча. */
export function touchAuthor(origin: string): void {
  try {
    const s = scores();
    s[origin] = (s[origin] ?? 0) + 1;
    window.localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // нет хранилища — не критично
  }
}

/** Авторы по частоте использования, равный счёт — по алфавиту. */
export function sortAuthors(origins: string[]): string[] {
  const s = scores();
  return [...origins].sort((a, b) => (s[b] ?? 0) - (s[a] ?? 0) || a.localeCompare(b));
}
