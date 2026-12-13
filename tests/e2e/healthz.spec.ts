import { expect, test } from "@playwright/test";

test.describe("Application baseline E2E smoke checks", () => {
  test("GET /api/healthz responds with HTTP 200 and valid JSON payload", async ({
    request,
  }) => {
    // Arrange
    const endpoint = "/api/healthz";

    // Act
    const response = await request.get(endpoint);
    const body = await response.json();

    // Assert
    expect(response.status()).toBe(200);
    expect(body).toBeTruthy();
    expect(typeof body).toBe("object");
  });

  test("public root route renders without uncaught page errors", async ({
    page,
  }) => {
    // Arrange
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => {
      pageErrors.push(error.message);
    });

    // Act
    const response = await page.goto("/");

    // Assert
    expect(response?.status()).toBeLessThan(400);
    await expect(page.locator("body")).toBeVisible();
    expect(pageErrors).toEqual([]);
  });
});