// Persistent, validated preferences for the Interlude scene.
// Stored in localStorage so it works in stock and heavily customised DSH
// installs without depending on any host configuration service.

export const SETTINGS_KEY = 'dsh-interlude:settings';

export const DEFAULT_SETTINGS = Object.freeze({
  enabled: true,
  idleMs: 6000,
  freezeMs: 5500,
});

export const SETTINGS_LIMITS = Object.freeze({
  idleMs: Object.freeze({ min: 1000, max: 60000, step: 500 }),
  freezeMs: Object.freeze({ min: 1000, max: 15000, step: 500 }),
});

function clampToLimit(value, fallback, limit) {
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(number)) return fallback;
  const clamped = Math.min(limit.max, Math.max(limit.min, number));
  const steps = Math.round((clamped - limit.min) / limit.step);
  return Math.min(limit.max, limit.min + steps * limit.step);
}

export function normalizeSettings(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  return {
    enabled: source.enabled !== false,
    idleMs: clampToLimit(source.idleMs, DEFAULT_SETTINGS.idleMs, SETTINGS_LIMITS.idleMs),
    freezeMs: clampToLimit(source.freezeMs, DEFAULT_SETTINGS.freezeMs, SETTINGS_LIMITS.freezeMs),
  };
}

function resolveStorage(storage) {
  if (storage !== undefined) return storage;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch (_) {
    return null;
  }
}

export function readStoredSettings(storage) {
  const target = resolveStorage(storage);
  try {
    const raw = target && target.getItem(SETTINGS_KEY);
    return normalizeSettings(raw ? JSON.parse(raw) : null);
  } catch (_) {
    return normalizeSettings(null);
  }
}

export function writeStoredSettings(storage, settings) {
  const target = resolveStorage(storage);
  try {
    if (target) target.setItem(SETTINGS_KEY, JSON.stringify(normalizeSettings(settings)));
  } catch (_) {}
}

export function createSettingsStore(storage) {
  const listeners = new Set();
  let current = readStoredSettings(storage);

  const update = (patch) => {
    const next = normalizeSettings({ ...current, ...(patch || {}) });
    if (next.enabled === current.enabled && next.idleMs === current.idleMs && next.freezeMs === current.freezeMs) return current;
    current = next;
    writeStoredSettings(storage, current);
    for (const listener of [...listeners]) {
      try { listener(current); } catch (_) {}
    }
    return current;
  };

  return {
    get() { return current; },
    update,
    reset() { return update(DEFAULT_SETTINGS); },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
