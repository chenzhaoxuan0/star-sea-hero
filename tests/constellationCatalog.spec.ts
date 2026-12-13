import { expect, test } from "@playwright/test";

test("lists and points to all 88 IAU constellation figures", async ({ page }) => {
  await page.goto("/");
  const canvas = page.getByTestId("star-sea-canvas");
  await expect(canvas).toHaveClass(/is-ready/, { timeout: 30_000 });

  const selector = page.locator('select[aria-label="选择星宿天区"]');
  await expect(selector.locator("option")).toHaveCount(89); // 88 figures and the overview option
  await expect(selector.locator('option[value="octans"]')).toContainText("Oct");
  await selector.selectOption("octans");
  await expect(page.locator("text=已对准【南极座")).toBeVisible();

  const debug = await page.evaluate(() => {
    const value = (window as unknown as {
      __debug?: { handle?: { scene?: { children: Array<{ type: string }> } } };
    }).__debug;
    return value?.handle?.scene?.children.length ?? 0;
  });
  expect(debug).toBeGreaterThan(0);
});
