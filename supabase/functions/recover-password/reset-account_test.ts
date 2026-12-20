import { assertEquals, assertRejects } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { resetAccountAfterRecovery } from "./reset-account.ts";

for (const initial of [
  { is_active: true, failed_login_attempts: 2, locked_at: null },
  { is_active: false, failed_login_attempts: 3, locked_at: "2026-12-20T07:00:00Z" },
]) {
  Deno.test(`new password resets attempts for ${initial.is_active ? "active" : "automatically blocked"} account`, async () => {
    let row = { ...initial };
    const client = {
      from(table: string) {
        assertEquals(table, "profiles");
        return {
          update(values: typeof row) {
            return {
              async eq(column: string, value: string) {
                assertEquals(column, "user_id");
                assertEquals(value, "target-user");
                row = { ...row, ...values };
                return { error: null };
              },
            };
          },
        };
      },
    };
    await resetAccountAfterRecovery(client, "target-user");
    assertEquals(row, { is_active: true, failed_login_attempts: 0, locked_at: null });
  });
}

Deno.test("reset failure is not silently treated as success", async () => {
  const client = {
    from: () => ({ update: () => ({ eq: async () => ({ error: new Error("unavailable") }) }) }),
  };
  await assertRejects(() => resetAccountAfterRecovery(client, "target-user"), Error,
    "Erro ao repor as tentativas de login");
});