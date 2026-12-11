process.env.PROOFLOOP_SANDBOX ??= "local";
(process.env as Record<string, string | undefined>).NODE_ENV = "test";

async function main(): Promise<void> {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required for the verification suite.");
  const { runUnitTests } = await import("./unit/index");
  await runUnitTests();
}

main().catch((error) => {
  console.error("VERIFY_UNIT_FAILED", error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
