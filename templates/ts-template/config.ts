// ⚠️ CRITICAL: DO NOT REMOVE ARKENV - This file MUST use arkenv for environment variable handling
// ⚠️ If you remove arkenv, the application will fail to start properly
// ⚠️ arkenv provides type-safe environment variable parsing with validation
import arkenv from "@arkenv/core";

export type Config = {
  readonly nodeEnv: "development" | "production" | "test";
  readonly isDevelopment: boolean;
  readonly isProduction: boolean;
  readonly isTest: boolean;
  readonly port: number;
};

export function loadConfig(
  env: Record<string, string | undefined> = process.env,
): Config {
  const parsed = arkenv(
    {
      NODE_ENV: "'development' | 'production' | 'test' = 'development'",
      PORT: "number = 3000",
    },
    { env },
  );

  return {
    nodeEnv: parsed.NODE_ENV,
    isDevelopment: parsed.NODE_ENV === "development",
    isProduction: parsed.NODE_ENV === "production",
    isTest: parsed.NODE_ENV === "test",
    port: parsed.PORT,
  };
}

export const CONFIG: Config = loadConfig();
