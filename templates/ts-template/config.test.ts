import { expect, test } from "bun:test";
import { CONFIG, loadConfig } from "./config.ts";

test("loadConfig defaults to development and port 3000", () => {
  expect(loadConfig({})).toEqual({
    nodeEnv: "development",
    isDevelopment: true,
    isProduction: false,
    isTest: false,
    port: 3000,
  });
});

test("loadConfig parses development NODE_ENV", () => {
  expect(loadConfig({ NODE_ENV: "development" })).toEqual({
    nodeEnv: "development",
    isDevelopment: true,
    isProduction: false,
    isTest: false,
    port: 3000,
  });
});

test("loadConfig parses production NODE_ENV and custom PORT", () => {
  expect(loadConfig({ NODE_ENV: "production", PORT: "8080" })).toEqual({
    nodeEnv: "production",
    isDevelopment: false,
    isProduction: true,
    isTest: false,
    port: 8080,
  });
});

test("loadConfig parses test NODE_ENV", () => {
  expect(loadConfig({ NODE_ENV: "test", PORT: "0" })).toEqual({
    nodeEnv: "test",
    isDevelopment: false,
    isProduction: false,
    isTest: true,
    port: 0,
  });
});

test("loadConfig rejects invalid NODE_ENV", () => {
  expect(() => loadConfig({ NODE_ENV: "staging" })).toThrow();
});

test("loadConfig rejects invalid PORT", () => {
  expect(() => loadConfig({ PORT: "not-a-number" })).toThrow();
});

test("CONFIG is loaded from process.env", () => {
  expect(CONFIG).toEqual(loadConfig());
});
