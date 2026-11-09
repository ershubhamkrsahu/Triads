import { assertServerEnv } from "@/lib/server/env";

/** Runs once when the server starts; production misconfiguration fails fast. */
export async function register() {
  assertServerEnv();
}
