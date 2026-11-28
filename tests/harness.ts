// A very small test harness (describe / it / assert) that runs inside the browser
// page. Results are collected in window.__results for tests/run.mjs to print.

type Hook = () => void | Promise<void>;
interface Case {
  suite: string;
  name: string;
  fn: () => void | Promise<void>;
}
export interface Result {
  suite: string;
  name: string;
  ok: boolean;
  ms: number;
  error?: string;
}

const cases: Case[] = [];
const beforeHooks: Hook[] = [];
const afterHooks: Hook[] = [];
let currentSuite = "";

export function describe(name: string, define: () => void) {
  const parent = currentSuite;
  currentSuite = parent ? `${parent} › ${name}` : name;
  define();
  currentSuite = parent;
}

export function it(name: string, fn: () => void | Promise<void>) {
  cases.push({ suite: currentSuite, name, fn });
}

export function beforeEach(hook: Hook) {
  beforeHooks.push(hook);
}

export function afterEach(hook: Hook) {
  afterHooks.push(hook);
}

const show = (value: unknown) => {
  try {
    return typeof value === "string" ? JSON.stringify(value) : JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
};

export const assert = {
  ok(condition: unknown, message = "expected a truthy value") {
    if (!condition) throw new Error(message);
  },

  equal(actual: unknown, expected: unknown, message = "values differ") {
    if (actual !== expected) {
      throw new Error(`${message}: expected ${show(expected)}, got ${show(actual)}`);
    }
  },

  notEqual(actual: unknown, expected: unknown, message = "values should differ") {
    if (actual === expected) throw new Error(`${message}: both are ${show(actual)}`);
  },

  deepEqual(actual: unknown, expected: unknown, message = "values differ") {
    if (show(actual) !== show(expected)) {
      throw new Error(`${message}: expected ${show(expected)}, got ${show(actual)}`);
    }
  },

  approx(actual: number, expected: number, epsilon = 1e-9, message = "numbers differ") {
    if (!(Math.abs(actual - expected) <= epsilon)) {
      throw new Error(`${message}: expected ${expected} ±${epsilon}, got ${actual}`);
    }
  },

  throws(fn: () => unknown, match?: string | RegExp, message = "expected the call to throw") {
    try {
      fn();
    } catch (error) {
      const text = error instanceof Error ? error.message : String(error);
      if (match && !(typeof match === "string" ? text.includes(match) : match.test(text))) {
        throw new Error(`threw "${text}", which doesn't match ${String(match)}`);
      }
      return;
    }
    throw new Error(message);
  },

  async rejects(promise: Promise<unknown>, match?: string | RegExp) {
    try {
      await promise;
    } catch (error) {
      const text = error instanceof Error ? error.message : String(error);
      if (match && !(typeof match === "string" ? text.includes(match) : match.test(text))) {
        throw new Error(`rejected with "${text}", which doesn't match ${String(match)}`);
      }
      return;
    }
    throw new Error("expected the promise to reject");
  },
};

export async function runAll() {
  const results: Result[] = [];

  for (const testCase of cases) {
    const started = performance.now();
    let error: string | undefined;

    try {
      for (const hook of beforeHooks) await hook();
      await testCase.fn();
    } catch (caught) {
      error = caught instanceof Error ? caught.message : String(caught);
    } finally {
      try {
        for (const hook of afterHooks) await hook();
      } catch (caught) {
        error ??= `afterEach failed: ${caught instanceof Error ? caught.message : caught}`;
      }
    }

    results.push({
      suite: testCase.suite,
      name: testCase.name,
      ok: error === undefined,
      ms: Math.round(performance.now() - started),
      error,
    });
  }

  (window as any).__results = results;
  (window as any).__done = true;
}
