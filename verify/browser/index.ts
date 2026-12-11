import { runBrowserAppTest } from "./app.test";

export async function runBrowserTests(): Promise<void> {
  await runBrowserAppTest();
}
