import { assertIndependence } from "./independence";

export async function runIndependenceFlow(): Promise<void> {
  const result = assertIndependence();
  console.log("INDEPENDENCE_FLOW_OK", `commits ${result.commits}`, `verification commits ${result.verifyCommits}`);
}
