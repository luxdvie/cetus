import { test, expect, type Page } from "@playwright/test";

/**
 * Drives the real CETUS build through window.__CETUS__ (the Zustand store) plus
 * DOM assertions. Covers: boot → title → sail → catch → hold → port → sell →
 * upgrade, the panic loop, and determinism.
 */

type State = Record<string, unknown>;

async function store<T>(page: Page, fn: (s: State) => T): Promise<T> {
  return page.evaluate(
    ([body]) => {
      const g = (window as unknown as { __CETUS__: { getState: () => State } })
        .__CETUS__;
      // eslint-disable-next-line no-new-func
      return new Function("s", `return (${body})(s)`)(g.getState());
    },
    [fn.toString()] as const,
  );
}

async function act(page: Page, body: string) {
  await page.evaluate((b) => {
    const g = (
      window as unknown as {
        __CETUS__: { getState: () => Record<string, unknown>; setState: (p: object) => void };
      }
    ).__CETUS__;
    // eslint-disable-next-line no-new-func
    new Function("s", "set", b)(g.getState(), g.setState.bind(g));
  }, body);
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    try {
      window.localStorage.removeItem("cetus.save.v1");
    } catch {}
  });
});

test("boots to the title and sets sail", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("CETUS", { exact: true })).toBeVisible();
  // set sail (fresh save → SET SAIL)
  await page.getByRole("button", { name: /set sail/i }).click();
  await expect(page.getByTestId("world-canvas")).toBeVisible();
  await expect(page.getByTestId("gold")).toBeVisible();
  expect(await store(page, (s) => s.phase)).toBe("sailing");
});

test("catches a fish, logs it, and stows the hold", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /set sail/i }).click();
  await expect(page.getByTestId("world-canvas")).toBeVisible();

  // place the boat on a surface node (rod tier 0 can reach it), clear target
  await act(
    page,
    `const n = s.nodes.find(n => n.depth === "surface" && n.stock > 0) || s.nodes[0];
     set({ boat: { x: n.pos.x, y: n.pos.y }, target: null, moving: false, activeNodeId: null });`,
  );

  // start fishing → wheel appears
  await act(page, `s.tryStartFishing();`);
  await expect(page.getByTestId("fishing-wheel")).toBeVisible();
  await expect(page.getByTestId("strike-btn")).toBeVisible();
  expect(await store(page, (s) => s.phase)).toBe("fishing");

  const before = await store(page, (s) => (s.hold as unknown[]).length);
  // resolve a successful catch deterministically through the store
  await act(page, `s.resolveCatch({ success: true, trophy: false });`);

  await expect
    .poll(async () => store(page, (s) => (s.hold as unknown[]).length))
    .toBe(before + 1);
  expect(await store(page, (s) => (s.discovered as unknown[]).length)).toBeGreaterThan(0);
  expect(await store(page, (s) => s.phase)).toBe("sailing");

  // open the hold; the grid renders
  await page.getByTestId("hold-btn").click();
  await expect(page.getByTestId("hold-grid")).toBeVisible();

  // every caught fish should be auto-stowable into the starting grid
  await act(page, `s.autoStow();`);
  const loose = await store(
    page,
    (s) => (s.hold as { placement: unknown }[]).filter((f) => !f.placement).length,
  );
  expect(loose).toBe(0);
});

test("docks at the home port, sells the hold, and buys an upgrade", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: /set sail/i }).click();
  await expect(page.getByTestId("world-canvas")).toBeVisible();

  // give a catch and money, then teleport to the home port
  await act(
    page,
    `const n = s.nodes.find(n => n.depth === "surface" && n.stock > 0) || s.nodes[0];
     set({ boat: { x: n.pos.x, y: n.pos.y }, target: null, activeNodeId: n.id, phase: "fishing" });`,
  );
  await act(page, `s.resolveCatch({ success: true, trophy: false });`);

  // teleport precisely onto the home port (Greymoor, PORTS[0])
  await act(
    page,
    `const np = s.nearestPort();
     set({ boat: { x: np.port.pos.x, y: np.port.pos.y }, target: null, moving: false });`,
  );
  await act(page, `s.tryDock();`);
  await expect(page.getByText(/fishmonger|shipwright|harbor/i).first()).toBeVisible();
  expect(await store(page, (s) => s.phase)).toBe("port");

  const goldBefore = await store(page, (s) => s.gold as number);
  await act(page, `s.sellAll(false);`);
  await expect
    .poll(async () => store(page, (s) => s.gold as number))
    .toBeGreaterThan(goldBefore);

  // fund and buy the engine upgrade
  await act(page, `set({ gold: 9999 }); s.buyUpgrade("engine");`);
  expect(await store(page, (s) => (s.levels as { engine: number }).engine)).toBe(1);
});

test("panic rises in the dark and falls in daylight", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /set sail/i }).click();
  await expect(page.getByTestId("world-canvas")).toBeVisible();

  // deep night, far from any safety; let the sim run
  await act(page, `set({ clock: 0.72, panic: 0, target: null });`);
  const p0 = await store(page, (s) => s.panic as number);
  await page.waitForTimeout(1500);
  const p1 = await store(page, (s) => s.panic as number);
  expect(p1).toBeGreaterThan(p0);

  // daylight recovers
  await act(page, `set({ clock: 0.2 });`);
  await page.waitForTimeout(1200);
  const p2 = await store(page, (s) => s.panic as number);
  expect(p2).toBeLessThan(p1);
});

test("the roster is deterministic for a fixed seed", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /set sail/i }).click();

  const namesA = await page.evaluate(() => {
    const g = (window as unknown as { __CETUS__: { getState: () => { newRun: (n: number) => void; species: { name: string }[] } } }).__CETUS__;
    g.getState().newRun(424242);
    return g.getState().species.map((s) => s.name).slice(0, 8);
  });
  const namesB = await page.evaluate(() => {
    const g = (window as unknown as { __CETUS__: { getState: () => { newRun: (n: number) => void; species: { name: string }[] } } }).__CETUS__;
    g.getState().newRun(424242);
    return g.getState().species.map((s) => s.name).slice(0, 8);
  });
  expect(namesA).toEqual(namesB);
  expect(namesA.length).toBe(8);
});
