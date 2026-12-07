import { Effect } from "effect";
import { type } from "arktype";

const tenantSchema = type({ id: "string", name: "string" });
const tenantsSchema = tenantSchema.array();
const todoSchema = type({
  id: "string",
  tenantId: "string",
  title: "string",
  done: "boolean",
});
const todosSchema = todoSchema.array();

export type Tenant = typeof tenantSchema.infer;
export type Todo = typeof todoSchema.infer;

export type Transport = (
  input: string,
  init?: RequestInit,
) => Promise<Response>;

type ClientError = {
  readonly _tag: "TransportError";
  readonly cause: unknown;
};

export type ClientView = {
  readonly setTenants: (tenants: readonly Tenant[]) => void;
  readonly setSelectedTenant: (tenantId: string) => void;
  readonly setTodos: (todos: readonly Todo[]) => void;
  readonly clearNewTenantInput: () => void;
  readonly clearNewTodoInput: () => void;
};

export type TodoClient = {
  readonly loadTenants: () => Effect.Effect<void, ClientError>;
  readonly selectTenant: (tenantId: string) => Effect.Effect<void, ClientError>;
  readonly addTenant: (name: string) => Effect.Effect<void, ClientError>;
  readonly addTodo: (title: string) => Effect.Effect<void, ClientError>;
  readonly toggleTodo: (id: string) => Effect.Effect<void, ClientError>;
  readonly deleteTodo: (id: string) => Effect.Effect<void, ClientError>;
};

type ClientState = {
  currentTenantId: string | undefined;
};

export function createTodoClient(
  transport: Transport,
  view: ClientView,
): TodoClient {
  const state: ClientState = { currentTenantId: undefined };

  return {
    loadTenants: () => loadTenants(state, transport, view),
    selectTenant: (tenantId) => selectTenant(state, transport, view, tenantId),
    addTenant: (name) => addTenant(state, transport, view, name),
    addTodo: (title) => addTodo(state, transport, view, title),
    toggleTodo: (id) => toggleTodo(state, transport, view, id),
    deleteTodo: (id) => deleteTodo(state, transport, view, id),
  };
}

function addTenant(
  state: ClientState,
  transport: Transport,
  view: ClientView,
  name: string,
): Effect.Effect<void, ClientError> {
  return Effect.gen(function* () {
    const response = yield* sendRequest(transport, "/api/tenants", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (!response.ok) return;
    const tenant = yield* decodeJson(response, tenantSchema);
    if (tenant === undefined) return;
    yield* Effect.sync(() => {
      view.clearNewTenantInput();
      state.currentTenantId = tenant.id;
    });
    yield* loadTenants(state, transport, view);
  });
}

function loadTenants(
  state: ClientState,
  transport: Transport,
  view: ClientView,
): Effect.Effect<void, ClientError> {
  return Effect.gen(function* () {
    const response = yield* sendRequest(transport, "/api/tenants");
    if (!response.ok) return;
    const tenants = yield* decodeJson(response, tenantsSchema);
    if (tenants === undefined) return;
    const selectedTenantId = yield* Effect.sync(() => {
      view.setTenants(tenants);
      if (state.currentTenantId === undefined && tenants.length > 0) {
        state.currentTenantId = tenants[0]?.id;
      }
      if (state.currentTenantId !== undefined) {
        view.setSelectedTenant(state.currentTenantId);
      }
      return state.currentTenantId;
    });
    if (selectedTenantId !== undefined) {
      yield* loadTodos(selectedTenantId, transport, view);
    }
  });
}

function selectTenant(
  state: ClientState,
  transport: Transport,
  view: ClientView,
  tenantId: string,
): Effect.Effect<void, ClientError> {
  return Effect.gen(function* () {
    yield* Effect.sync(() => {
      state.currentTenantId = tenantId;
    });
    yield* loadTodos(tenantId, transport, view);
  });
}

function addTodo(
  state: ClientState,
  transport: Transport,
  view: ClientView,
  title: string,
): Effect.Effect<void, ClientError> {
  return Effect.gen(function* () {
    const tenantId = state.currentTenantId;
    if (tenantId === undefined) return;
    const response = yield* sendRequest(transport, "/api/todos", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ tenantId, title }),
    });
    if (!response.ok) return;
    yield* Effect.sync(() => view.clearNewTodoInput());
    yield* loadSelectedTodos(state, transport, view);
  });
}

function toggleTodo(
  state: ClientState,
  transport: Transport,
  view: ClientView,
  id: string,
): Effect.Effect<void, ClientError> {
  return Effect.gen(function* () {
    const tenantId = state.currentTenantId;
    if (tenantId === undefined) return;
    const response = yield* sendRequest(
      transport,
      `/api/todos/${encodeURIComponent(id)}?tenantId=${encodeURIComponent(tenantId)}`,
      { method: "PATCH" },
    );
    if (!response.ok) return;
    yield* loadSelectedTodos(state, transport, view);
  });
}

function deleteTodo(
  state: ClientState,
  transport: Transport,
  view: ClientView,
  id: string,
): Effect.Effect<void, ClientError> {
  return Effect.gen(function* () {
    const tenantId = state.currentTenantId;
    if (tenantId === undefined) return;
    const response = yield* sendRequest(
      transport,
      `/api/todos/${encodeURIComponent(id)}?tenantId=${encodeURIComponent(tenantId)}`,
      { method: "DELETE" },
    );
    if (!response.ok) return;
    yield* loadSelectedTodos(state, transport, view);
  });
}

function loadSelectedTodos(
  state: ClientState,
  transport: Transport,
  view: ClientView,
): Effect.Effect<void, ClientError> {
  return Effect.gen(function* () {
    const tenantId = state.currentTenantId;
    if (tenantId === undefined) return;
    yield* loadTodos(tenantId, transport, view);
  });
}

function loadTodos(
  tenantId: string,
  transport: Transport,
  view: ClientView,
): Effect.Effect<void, ClientError> {
  return Effect.gen(function* () {
    const response = yield* sendRequest(
      transport,
      `/api/todos?tenantId=${encodeURIComponent(tenantId)}`,
    );
    if (!response.ok) return;
    const todos = yield* decodeJson(response, todosSchema);
    if (todos === undefined) return;
    yield* Effect.sync(() => view.setTodos(todos));
  });
}

function sendRequest(
  transport: Transport,
  input: string,
  init?: RequestInit,
): Effect.Effect<Response, ClientError> {
  return Effect.tryPromise({
    try: () => transport(input, init),
    catch: (cause) => ({ _tag: "TransportError" as const, cause }),
  });
}

function decodeJson<T>(
  response: Response,
  schema: (data: unknown) => T | type.errors,
): Effect.Effect<T | undefined> {
  return Effect.tryPromise({
    try: async () => {
      const parsed: unknown = await response.json();
      const result = schema(parsed);
      if (result instanceof type.errors) return undefined;
      return result;
    },
    catch: () => ({ _tag: "InvalidJson" as const }),
  }).pipe(Effect.catch(() => Effect.succeed(undefined)));
}
