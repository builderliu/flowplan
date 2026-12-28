import { test, expect } from "@playwright/test";

// Diagnosis only (temporary branch).
for (let n = 0; n < 14; n++)
  test(`menu ${n}`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    await page.addInitScript(() => {
      const log: string[] = [];
      (window as unknown as { __log: string[] }).__log = log;
      const say = (what: string) => log.push(`${Math.round(performance.now())} ${what}`);
      const name = (n: EventTarget | null) => (n instanceof Element ? `${n.tagName}.${n.className} [${n.getAttribute("role") ?? ""}|${n.getAttribute("aria-label") ?? ""}]` : String(n)).slice(0, 160);
      const focus = HTMLElement.prototype.focus;
      HTMLElement.prototype.focus = function (o) {
        say(`focus() ${name(this)} by ${(new Error().stack ?? "").split("\n").slice(2, 6).map((l) => l.trim().replace(/https?:\/\/[^/]+/, "")).join(" < ")}`);
        return focus.call(this, o);
      };
      for (const type of ["focusin", "focusout", "pointerdown", "pointerup", "click", "keydown", "scroll", "resize", "blur"]) window.addEventListener(type, (e) => (type === "scroll" ? null : say(`${type} ${name(e.target)} -> ${name((e as FocusEvent).relatedTarget ?? null)}`)), true);
      new MutationObserver((list) => {
        for (const m of list)
          for (const [kind, nodes] of [["+", m.addedNodes], ["-", m.removedNodes]] as const)
            for (const node of nodes)
              if (node instanceof Element) {
                const hit = node.matches("[role=menu],[role=dialog],.toast,.modal-heading-actions,.modal-heading-actions *") ? node : node.querySelector("[role=menu],[role=dialog],.toast,.modal-heading-actions,[aria-label='Weitere Aktionen']");
                if (hit) say(`${kind} ${name(node)} (${name(hit)}) in ${name(m.target)}`);
              }
      }).observe(document, { childList: true, subtree: true });
    });
    const origin = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";
    await page.request.post("/api/auth/demo", { headers: { origin } });
    const boot = await (await page.request.get("/api/bootstrap")).json();
    const command = async (data: Record<string, unknown>) => (await page.request.post("/api/command", { headers: { origin }, data })).json();
    const db = await command({ action: "page.create", workspaceId: boot.workspace.id, spaceId: boot.spaces[0].id, title: `Diagnose ${n}`, kind: "database" });
    const row = await command({ action: "row.create", pageId: db.id, cells: { title: `Idee ${n}` } });
    await page.goto(`/#page=${db.id}&row=${row.id}`);
    const entry = page.getByRole("dialog", { name: "Eintrag", exact: true });
    await expect(entry).toBeVisible({ timeout: 30_000 });
    await entry.getByRole("button", { name: "Weitere Aktionen" }).click();
    let failed: unknown = null;
    await page.getByRole("menuitem", { name: "In Seite umwandeln …", exact: true }).click({ timeout: 6000 }).catch((e) => (failed = e));
    const log = await page.evaluate(() => (window as unknown as { __log: string[] }).__log);
    console.log(`DIAG ${n} ${failed ? "FAILED" : "ok"}\n${log.map((l) => `DIAG ${n} ${l}`).join("\n")}`);
    if (failed) console.log((await page.locator("body").ariaSnapshot()).split("\n").slice(0, 200).map((l) => `DIAG ${n} snap ${l}`).join("\n"));
    expect(failed).toBeNull();
  });
