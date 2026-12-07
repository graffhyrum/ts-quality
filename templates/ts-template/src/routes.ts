import { Effect } from "effect";
import type { Store, StoreError } from "./store.ts";

type ApiError = StoreError | { readonly _tag: "InvalidJson" };

export function createApiHandler(
  store: Store,
): (request: Request) => Promise<Response> {
  return (request) =>
    Effect.runPromise(
      handleRequest(store, request).pipe(
        Effect.catch((error) => Effect.succeed(failureResponse(error))),
      ),
    );
}

function handleRequest(
  store: Store,
  request: Request,
): Effect.Effect<Response, ApiError> {
  return Effect.gen(function* () {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    if (path === "/api/tenants" && method === "GET") {
      return jsonResponse(200, yield* store.listTenants());
    }
    if (path === "/api/tenants" && method === "POST") {
      const body = yield* readJson(request);
      const tenant = yield* store.createTenant(body?.name);
      return jsonResponse(201, tenant);
    }
    if (path === "/api/todos" && method === "GET") {
      const todos = yield* store.listTodos(url.searchParams.get("tenantId"));
      return jsonResponse(200, todos);
    }
    if (path === "/api/todos" && method === "POST") {
      const body = yield* readJson(request);
      const todo = yield* store.createTodo(body?.tenantId, body?.title);
      return jsonResponse(201, todo);
    }
    const todoMatch = path.match(/^\/api\/todos\/([^/]+)$/);
    if (todoMatch !== null) {
      const id = todoMatch[1];
      if (method === "PATCH") {
        const todo = yield* store.toggleTodo(
          id,
          url.searchParams.get("tenantId"),
        );
        return jsonResponse(200, todo);
      }
      if (method === "DELETE") {
        yield* store.deleteTodo(id, url.searchParams.get("tenantId"));
        return new Response(null, { status: 204 });
      }
    }
    return jsonResponse(404, { error: "not found" });
  });
}

function readJson(
  request: Request,
): Effect.Effect<Record<string, unknown> | undefined, ApiError> {
  return Effect.tryPromise({
    try: async () => (await request.json()) as unknown,
    catch: () => ({ _tag: "InvalidJson" as const }),
  }).pipe(
    Effect.map((parsed) => {
      if (typeof parsed !== "object" || parsed === null) return undefined;
      return parsed as Record<string, unknown>;
    }),
  );
}

function failureResponse(error: ApiError): Response {
  switch (error._tag) {
    case "InvalidInput":
    case "InvalidJson":
      return jsonResponse(400, { error: "invalid input" });
    case "TenantNotFound":
      return jsonResponse(404, { error: "tenant not found" });
    case "TodoNotFound":
      return jsonResponse(404, { error: "todo not found" });
  }
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}
