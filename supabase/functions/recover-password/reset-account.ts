interface RecoveryClient {
  from(table: string): {
    update(values: { is_active: boolean; failed_login_attempts: number; locked_at: null }): {
      eq(column: string, value: string): PromiseLike<{ error: unknown }>;
    };
  };
}

export async function resetAccountAfterRecovery(client: RecoveryClient, userId: string) {
  const { error } = await client
    .from("profiles")
    .update({ is_active: true, failed_login_attempts: 0, locked_at: null })
    .eq("user_id", userId);

  if (error) throw new Error("Erro ao repor as tentativas de login");
}