// Tiny persisted state store with change subscriptions.
const KEY = 'fsaw:v1';

const DEFAULTS = {
  visited: [], // stop ids whose narration has finished at least once
  settings: {
    autoplay: true,
    vibrate: true,
    keepAwake: true,
    demoSpeed: 8,
  },
};

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return { ...DEFAULTS, ...saved, settings: { ...DEFAULTS.settings, ...saved.settings } };
  } catch {
    return structuredClone(DEFAULTS);
  }
}

export class Store extends EventTarget {
  #state = load();

  get state() {
    return this.#state;
  }

  isVisited(id) {
    return this.#state.visited.includes(id);
  }

  markVisited(id) {
    if (!this.isVisited(id)) this.#set({ visited: [...this.#state.visited, id] });
  }

  setSetting(key, value) {
    this.#set({ settings: { ...this.#state.settings, [key]: value } });
  }

  resetProgress() {
    this.#set({ visited: [] });
  }

  #set(patch) {
    this.#state = { ...this.#state, ...patch };
    try {
      localStorage.setItem(KEY, JSON.stringify(this.#state));
    } catch {
      /* private mode / quota: keep in memory */
    }
    this.dispatchEvent(new Event('change'));
  }
}
