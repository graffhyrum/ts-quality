import { Effect } from "effect";
import { expect, test } from "bun:test";
import {
  createStore,
  type Store,
  type StoreError,
  type Tenant,
  type Todo,
} from "./store.ts";

function mustCreateTenant(store: Store, name: string): Tenant {
  return Effect.runSync(store.createTenant(name));
}

function mustCreateTodo(store: Store, tenantId: unknown, title: string): Todo {
  return Effect.runSync(store.createTodo(tenantId, title));
}

function storeFailure<A>(effect: Effect.Effect<A, StoreError>): StoreError {
  return Effect.runSync(Effect.flip(effect));
}

test("creates a tenant with a trimmed name and branded id", () => {
  const store = createStore();
  const tenant = Effect.runSync(store.createTenant("  Acme  "));
  expect(tenant.name).toBe("Acme");
  expect(tenant.id.startsWith("tenant-")).toBe(true);
});

test("store effects defer mutations until execution", () => {
  const store = createStore();
  const createTenant = store.createTenant("Acme");

  expect(Effect.runSync(store.listTenants())).toEqual([]);
  const tenant = Effect.runSync(createTenant);
  expect(Effect.runSync(store.listTenants())).toEqual([tenant]);
});

test("rejects empty, whitespace, and non-string tenant names", () => {
  const store = createStore();
  const invalidInput = { _tag: "InvalidInput" } as const;
  expect(storeFailure(store.createTenant(""))).toEqual(invalidInput);
  expect(storeFailure(store.createTenant("   "))).toEqual(invalidInput);
  expect(storeFailure(store.createTenant(42))).toEqual(invalidInput);
  expect(storeFailure(store.createTenant(null))).toEqual(invalidInput);
  expect(storeFailure(store.createTenant(undefined))).toEqual(invalidInput);
});

test("lists created tenants", () => {
  const store = createStore();
  expect(Effect.runSync(store.listTenants())).toEqual([]);
  mustCreateTenant(store, "Acme");
  mustCreateTenant(store, "Globex");
  expect(Effect.runSync(store.listTenants())).toHaveLength(2);
});

test("creates a todo with trimmed title for an existing tenant", () => {
  const store = createStore();
  const tenant = mustCreateTenant(store, "Acme");
  const todo = Effect.runSync(store.createTodo(tenant.id, "  Buy milk  "));
  expect(todo.title).toBe("Buy milk");
  expect(todo.tenantId).toBe(tenant.id);
  expect(todo.id.startsWith("todo-")).toBe(true);
  expect(todo.done).toBe(false);
});

test("rejects todo creation with invalid tenant id or title", () => {
  const store = createStore();
  const tenant = mustCreateTenant(store, "Acme");
  const invalidInput = { _tag: "InvalidInput" } as const;
  expect(storeFailure(store.createTodo("", "Buy milk"))).toEqual(invalidInput);
  expect(storeFailure(store.createTodo("   ", "Buy milk"))).toEqual(
    invalidInput,
  );
  expect(storeFailure(store.createTodo(null, "Buy milk"))).toEqual(
    invalidInput,
  );
  expect(storeFailure(store.createTodo(tenant.id, ""))).toEqual(invalidInput);
  expect(storeFailure(store.createTodo(tenant.id, "   "))).toEqual(
    invalidInput,
  );
  expect(storeFailure(store.createTodo(tenant.id, 123))).toEqual(invalidInput);
});

test("rejects todo creation for unknown tenant", () => {
  const store = createStore();
  expect(storeFailure(store.createTodo("nope", "Buy milk"))).toEqual({
    _tag: "TenantNotFound",
  });
});

test("lists empty todos for existing tenant without todos", () => {
  const store = createStore();
  const tenant = mustCreateTenant(store, "Acme");
  expect(Effect.runSync(store.listTodos(tenant.id))).toEqual([]);
});

test("lists todos only for the given tenant", () => {
  const store = createStore();
  const a = mustCreateTenant(store, "A");
  const b = mustCreateTenant(store, "B");
  mustCreateTodo(store, a.id, "A todo");
  mustCreateTodo(store, b.id, "B todo");
  const todos = Effect.runSync(store.listTodos(a.id));
  expect(todos).toHaveLength(1);
  expect(todos[0]?.title).toBe("A todo");
});

test("lists every todo created for the same tenant", () => {
  const store = createStore();
  const tenant = mustCreateTenant(store, "Acme");
  mustCreateTodo(store, tenant.id, "First");
  mustCreateTodo(store, tenant.id, "Second");
  const todos = Effect.runSync(store.listTodos(tenant.id));
  expect(todos).toHaveLength(2);
  expect(todos.map((todo) => todo.title)).toEqual(["First", "Second"]);
});

test("rejects listTodos for invalid or unknown tenant", () => {
  const store = createStore();
  const invalidInput = { _tag: "InvalidInput" } as const;
  expect(storeFailure(store.listTodos(""))).toEqual(invalidInput);
  expect(storeFailure(store.listTodos("   "))).toEqual(invalidInput);
  expect(storeFailure(store.listTodos(null))).toEqual(invalidInput);
  expect(storeFailure(store.listTodos("nope"))).toEqual({
    _tag: "TenantNotFound",
  });
});

test("toggles a todo done state", () => {
  const store = createStore();
  const tenant = mustCreateTenant(store, "Acme");
  const todo = mustCreateTodo(store, tenant.id, "Task");
  const first = Effect.runSync(store.toggleTodo(todo.id, tenant.id));
  expect(first.done).toBe(true);
  const second = Effect.runSync(store.toggleTodo(todo.id, tenant.id));
  expect(second.done).toBe(false);
});

test("rejects toggle for invalid input, unknown todo, or wrong tenant", () => {
  const store = createStore();
  const a = mustCreateTenant(store, "A");
  const b = mustCreateTenant(store, "B");
  const todo = mustCreateTodo(store, a.id, "Task");
  const invalidInput = { _tag: "InvalidInput" } as const;
  const todoNotFound = { _tag: "TodoNotFound" } as const;
  expect(storeFailure(store.toggleTodo("", a.id))).toEqual(invalidInput);
  expect(storeFailure(store.toggleTodo(todo.id, ""))).toEqual(invalidInput);
  expect(storeFailure(store.toggleTodo(null, a.id))).toEqual(invalidInput);
  expect(storeFailure(store.toggleTodo("nope", a.id))).toEqual(todoNotFound);
  expect(storeFailure(store.toggleTodo(todo.id, b.id))).toEqual(todoNotFound);
});

test("deletes a todo and removes it from tenant listing", () => {
  const store = createStore();
  const tenant = mustCreateTenant(store, "Acme");
  const todo = mustCreateTodo(store, tenant.id, "Task");
  expect(Effect.runSync(store.deleteTodo(todo.id, tenant.id))).toBeUndefined();
  expect(Effect.runSync(store.listTodos(tenant.id))).toEqual([]);
});

test("rejects delete for invalid input, unknown todo, or wrong tenant", () => {
  const store = createStore();
  const a = mustCreateTenant(store, "A");
  const b = mustCreateTenant(store, "B");
  const todo = mustCreateTodo(store, a.id, "Task");
  const invalidInput = { _tag: "InvalidInput" } as const;
  const todoNotFound = { _tag: "TodoNotFound" } as const;
  expect(storeFailure(store.deleteTodo("", a.id))).toEqual(invalidInput);
  expect(storeFailure(store.deleteTodo(todo.id, ""))).toEqual(invalidInput);
  expect(storeFailure(store.deleteTodo(undefined, a.id))).toEqual(invalidInput);
  expect(storeFailure(store.deleteTodo("nope", a.id))).toEqual(todoNotFound);
  expect(storeFailure(store.deleteTodo(todo.id, b.id))).toEqual(todoNotFound);
});
