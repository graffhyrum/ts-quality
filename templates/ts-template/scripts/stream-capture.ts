export type StreamCapture = {
  readonly wait: (timeoutMs: number | null) => Promise<string>;
};

export function startStreamCapture(
  stream: ReadableStream<Uint8Array> | number | null | undefined,
  isAborted: () => boolean,
): StreamCapture {
  if (stream == null || typeof stream === "number") {
    return { wait: async () => "" };
  }
  const parts: string[] = [];
  const decoder = new TextDecoder();
  const reader = stream.getReader();
  const finished = drainReader({ reader, decoder, parts, isAborted });

  return {
    wait: async (timeoutMs) => {
      if (timeoutMs === null) return finished;
      return new Promise((resolve) => {
        let settled = false;
        const timer = setTimeout(() => {
          if (settled) return;
          settled = true;
          void reader.cancel().catch(() => {});
          resolve(parts.join(""));
        }, timeoutMs);
        void finished.then((text) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve(text);
        });
      });
    },
  };
}

async function drainReader({
  reader,
  decoder,
  parts,
  isAborted,
}: {
  readonly reader: ReadableStreamDefaultReader<Uint8Array>;
  readonly decoder: TextDecoder;
  readonly parts: string[];
  readonly isAborted: () => boolean;
}): Promise<string> {
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(decoder.decode(value, { stream: true }));
    }
    const tail = decoder.decode();
    if (tail.length > 0) parts.push(tail);
  } catch (err) {
    if (!isAborted()) throw err;
  }
  return parts.join("");
}
