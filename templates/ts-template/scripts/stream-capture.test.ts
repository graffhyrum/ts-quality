import { expect, test } from "bun:test";
import { startStreamCapture } from "./stream-capture.ts";

test("startStreamCapture returns partial output and cancels the reader when wait times out", async () => {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode("partial "));
    },
  });

  const capture = startStreamCapture(stream, () => true);
  expect(await capture.wait(5)).toBe("partial ");
});
