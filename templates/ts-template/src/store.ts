import { Effect } from "effect";
import { type } from "arktype";

const NonEmptyTrimmedString = type("string.trim").to("string > 0");
const TenantId = type("string.trim").to("string > 0").brand("TenantId");
const TodoId = type("string.trim").to("string > 0").brand("TodoId");

export type TenantId = typeof TenantId.infer;
export type TodoId = typeof TodoId.infer;

export type Tenant = {
  readonly id: TenantId;
  readonly name: string;
};

export type Todo = {
  readonly id: TodoId;
  readonly tenantId: TenantId;
  readonly title: string;
  readonly done: boolean;
  readonly createdAt: number;
};

export type StoreError =
  | { readonly _tag: "InvalidInput" }
  | { readonly _tag: "TenantNotFound" }
  | { readonly _tag: "TodoNotFound" };

export type Store = {
  readonly createTenant: (name: unknown) => Effect.Effect<Tenant, StoreError>;
  readonly listTenants: () => Effect.Effect<readonly Tenant[]>;
  readonly createTodo: (
    tenantId: unknown,
    title: unknown,
  ) => Effect.Effect<Todo, StoreError>;
  readonly listTodos: (
    tenantId: unknown,
  ) => Effect.Effect<readonly Todo[], StoreError>;
  readonly toggleTodo: (
    id: unknown,
    tenantId: unknown,
  ) => Effect.Effect<Todo, StoreError>;
  readonly deleteTodo: (
    id: unknown,
    tenantId: unknown,
  ) => Effect.Effect<void, StoreError>;
};

export function createStore(): Store {
  const tenants = new Map<TenantId, Tenant>();
  const todos = new Map<TodoId, Todo>();
  const tenantTodos = new Map<TenantId, Set<TodoId>>();

  return {
    createTenant: (rawName) =>
      Effect.gen(function* () {
        const name = parseTrimmedString(rawName);
        if (name === undefined) {
          return yield* Effect.fail({ _tag: "InvalidInput" as const });
        }
        const tenant: Tenant = { id: newTenantId(), name };
        yield* Effect.sync(() => tenants.set(tenant.id, tenant));
        return tenant;
      }),
    listTenants: () => Effect.sync(() => [...tenants.values()]),
    createTodo: (rawTenantId, rawTitle) =>
      Effect.gen(function* () {
        const tenantId = parseTenantId(rawTenantId);
        const title = parseTrimmedString(rawTitle);
        if (tenantId === undefined || title === undefined) {
          return yield* Effect.fail({ _tag: "InvalidInput" as const });
        }
        if (!tenants.has(tenantId)) {
          return yield* Effect.fail({ _tag: "TenantNotFound" as const });
        }
        const todo: Todo = {
          id: newTodoId(),
          tenantId,
          title,
          done: false,
          createdAt: Date.now(),
        };
        yield* Effect.sync(() => {
          todos.set(todo.id, todo);
          const ids = tenantTodos.get(tenantId);
          if (ids) ids.add(todo.id);
          else tenantTodos.set(tenantId, new Set([todo.id]));
        });
        return todo;
      }),
    listTodos: (rawTenantId) =>
      Effect.gen(function* () {
        const tenantId = parseTenantId(rawTenantId);
        if (tenantId === undefined) {
          return yield* Effect.fail({ _tag: "InvalidInput" as const });
        }
        if (!tenants.has(tenantId)) {
          return yield* Effect.fail({ _tag: "TenantNotFound" as const });
        }
        const listedTodos: Todo[] = [];
        const ids = tenantTodos.get(tenantId);
        if (ids) {
          for (const id of ids) {
            const todo = todos.get(id);
            if (todo) listedTodos.push(todo);
          }
        }
        return listedTodos;
      }),
    toggleTodo: (rawId, rawTenantId) =>
      Effect.gen(function* () {
        const id = parseTodoId(rawId);
        const tenantId = parseTenantId(rawTenantId);
        if (id === undefined || tenantId === undefined) {
          return yield* Effect.fail({ _tag: "InvalidInput" as const });
        }
        const existing = todos.get(id);
        if (existing?.tenantId !== tenantId) {
          return yield* Effect.fail({ _tag: "TodoNotFound" as const });
        }
        const updated: Todo = { ...existing, done: !existing.done };
        yield* Effect.sync(() => todos.set(id, updated));
        return updated;
      }),
    deleteTodo: (rawId, rawTenantId) =>
      Effect.gen(function* () {
        const id = parseTodoId(rawId);
        const tenantId = parseTenantId(rawTenantId);
        if (id === undefined || tenantId === undefined) {
          return yield* Effect.fail({ _tag: "InvalidInput" as const });
        }
        const existing = todos.get(id);
        if (existing?.tenantId !== tenantId) {
          return yield* Effect.fail({ _tag: "TodoNotFound" as const });
        }
        yield* Effect.sync(() => {
          todos.delete(id);
          tenantTodos.get(tenantId)?.delete(id);
        });
      }),
  };
}

function parseTenantId(value: unknown): TenantId | undefined {
  const result = TenantId(value);
  if (result instanceof type.errors) return undefined;
  return result;
}

function parseTodoId(value: unknown): TodoId | undefined {
  const result = TodoId(value);
  if (result instanceof type.errors) return undefined;
  return result;
}

function parseTrimmedString(value: unknown): string | undefined {
  const result = NonEmptyTrimmedString(value);
  if (result instanceof type.errors) return undefined;
  return result;
}

function newTenantId(): TenantId {
  return `tenant-${crypto.randomUUID()}` as TenantId;
}

function newTodoId(): TodoId {
  return `todo-${crypto.randomUUID()}` as TodoId;
}
