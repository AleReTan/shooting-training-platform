import { test, expect, beforeEach } from 'vitest';
import { sortAuthors, touchAuthor } from './authors';

beforeEach(() => window.localStorage.clear());

test('без истории авторы идут по алфавиту', () => {
  expect(sortAuthors(['USPSA', 'T-Rex Arms', 'CLIFF'])).toEqual(['CLIFF', 'T-Rex Arms', 'USPSA']);
});

test('автор, которого открывали или фильтровали чаще, выше; равный счёт — по алфавиту', () => {
  touchAuthor('USPSA');
  touchAuthor('T-Rex Arms');
  touchAuthor('T-Rex Arms');
  expect(sortAuthors(['USPSA', 'T-Rex Arms', 'CLIFF'])).toEqual(['T-Rex Arms', 'USPSA', 'CLIFF']);
});

test('битый счётчик в хранилище не ломает каталог', () => {
  window.localStorage.setItem('shooting-authors-v1', '{не json');
  expect(sortAuthors(['USPSA', 'CLIFF'])).toEqual(['CLIFF', 'USPSA']);
  touchAuthor('USPSA');
  expect(sortAuthors(['USPSA', 'CLIFF'])).toEqual(['USPSA', 'CLIFF']);
});
