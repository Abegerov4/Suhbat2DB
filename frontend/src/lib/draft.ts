/**
 * Что интерфейс запоминает между визитами: черновики вопросов и выбранный
 * источник. Хранится только в браузере; без localStorage работает до перезагрузки.
 */
const PREFIX = "suhbat2db.";
const memory = new Map<string, string>();

function read(key: string): string | null {
  if (memory.has(key)) return memory.get(key)!;
  try {
    return localStorage.getItem(PREFIX + key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null) {
  if (value) memory.set(key, value);
  else memory.delete(key);
  try {
    if (value) localStorage.setItem(PREFIX + key, value);
    else localStorage.removeItem(PREFIX + key);
  } catch {}
}

/** Значения меняет только эта вкладка, поэтому подписка для useSyncExternalStore пустая. */
export const noSubscribe = () => () => {};

/** Черновик нового диалога — ключ "new", иначе id сессии. */
export const loadDraft = (scope: string) => read(`draft:${scope}`) ?? "";
export const saveDraft = (scope: string, text: string) =>
  write(`draft:${scope}`, text.trim() ? text : null);

export const loadDatasource = () => read("datasource");
export const saveDatasource = (id: string) => write("datasource", id);

/** Доля ширины чата, когда рядом открыта панель анализа (0–1). */
export function loadChatSplit(): number | null {
  const value = Number(read("chat-split"));
  return value > 0 && value < 1 ? value : null;
}
export const saveChatSplit = (ratio: number) =>
  write("chat-split", ratio.toFixed(3));

/** Пример из панели инструментов попадает в поле ввода открытого экрана. */
const EXAMPLE_EVENT = "suhbat2db:example";

export function insertExample(text: string) {
  window.dispatchEvent(new CustomEvent(EXAMPLE_EVENT, { detail: text }));
}

export function onExample(handler: (text: string) => void) {
  const listener = (e: Event) => handler((e as CustomEvent<string>).detail);
  window.addEventListener(EXAMPLE_EVENT, listener);
  return () => window.removeEventListener(EXAMPLE_EVENT, listener);
}

/** Последний открытый диалог — для кнопки «Продолжить последний диалог». */
export const loadLastSession = () => read("last-session");
export const saveLastSession = (id: string) => write("last-session", id);
