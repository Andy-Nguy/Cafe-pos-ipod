import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

afterEach(() => {
  cleanup();
});

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(String(key)) ?? null;
    },
    setItem(key: string, value: string) {
      store.set(String(key), String(value));
    },
    removeItem(key: string) {
      store.delete(String(key));
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
  };
}

if (typeof window !== 'undefined') {
  const needsStoragePolyfill =
    typeof globalThis.localStorage?.clear !== 'function' ||
    typeof window.localStorage?.clear !== 'function';

  if (needsStoragePolyfill) {
    for (const storageKey of ['localStorage', 'sessionStorage'] as const) {
      const fallbackStorage = createMemoryStorage();
      Object.defineProperty(window, storageKey, {
        configurable: true,
        writable: true,
        value: fallbackStorage,
      });
      Object.defineProperty(globalThis, storageKey, {
        configurable: true,
        writable: true,
        value: fallbackStorage,
      });
    }
  }

  if (!window.matchMedia) {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  }
}

if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class ResizeObserver {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
}
