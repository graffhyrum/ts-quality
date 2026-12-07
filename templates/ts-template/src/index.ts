import indexHtml from "./index.html";
import { createStore } from "./store.ts";
import { CONFIG } from "../config.ts";
import { createApiHandler } from "./routes.ts";

function startServer(
  port = CONFIG.port,
  store = createStore(),
): ReturnType<typeof Bun.serve> {
  const apiHandler = createApiHandler(store);
  return Bun.serve({
    port,
    routes: {
      "/": indexHtml,
      "/api/*": async (request) => apiHandler(request),
    },
  });
}

// prettier-ignore
if (import.meta.main) console.log(`Todo app listening on http://localhost:${startServer().port}`);

export { startServer };
