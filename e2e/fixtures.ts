import { expect, test as base, type Page } from "@playwright/test";

// Tests that need a signed-in user call `signIn(page)`. It uses the test-only login
// (/auth/test-login), which only exists when VERBATIM_E2E_AUTH=1 and can never run on Vercel or
// in a production build. It makes a throwaway user (e2e-...@example.test). After every test the
// `cleanup` fixture removes that user and everything they created (best effort: it does nothing
// if no one is signed in).
export async function signIn(page: Page): Promise<{ id: string; email: string }> {
  const res = await page.request.post("/auth/test-login", { data: {} });
  expect(res.ok(), "the test-only login should be on in the e2e server").toBeTruthy();
  return (await res.json()) as { id: string; email: string };
}

export const test = base.extend<{ cleanup: void }>({
  cleanup: [
    async ({ page }, provide) => {
      await provide();
      await page.request.delete("/auth/test-login").catch(() => {});
    },
    { auto: true },
  ],
});
export { expect };
