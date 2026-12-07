import { Effect } from "effect";
import { expect, test } from "bun:test";
import {
  createTodoClient,
  type ClientView,
  type Tenant,
  type Todo,
  type TodoClient,
  type Transport,
} from "./client.ts";
import { createApiHandler } from "./routes.ts";
import { createStore } from "./store.ts";

type FakeView = ClientView & {
  tenants: readonly Tenant[];
  selectedTenant: string | undefined;
  todos: readonly Todo[];
  clearedTenantInputs: number;
  clearedTodoInputs: number;
};

function createFakeView(): FakeView {
  const view: FakeView = {
    tenants: [],
    selectedTenant: undefined,
    todos: [],
    clearedTenantInputs: 0,
    clearedTodoInputs: 0,
    setTenants: (tenants) => {
      view.tenants = tenants;
    },
    setSelectedTenant: (tenantId) => {
      view.selectedTenant = tenantId;
    },
    setTodos: (todos) => {
      view.todos = todos;
    },
    clearNewTenantInput: () => {
      view.clearedTenantInputs += 1;
    },
    clearNewTodoInput: () => {
      view.clearedTodoInputs += 1;
    },
  };
  return view;
}

function createInProcessTransport(): {
  readonly transport: Transport;
  readonly store: ReturnType<typeof createStore>;
} {
  const store = createStore();
  const handler = createApiHandler(store);
  const transport: Transport = (input, init) =>
    handler(new Request(`http://localhost${input}`, init));
  return { transport, store };
}

function createPausedTransport(
  transport: Transport,
  method: "POST" | "PATCH" | "DELETE",
): {
  readonly transport: Transport;
  readonly paused: Promise<void>;
  readonly resume: () => void;
} {
  let signalPaused: () => void = () => {};
  let releaseResponse: (() => void) | undefined;
  const paused = new Promise<void>((resolve) => {
    signalPaused = resolve;
  });
  const delayedTransport: Transport = (input, init) => {
    const response = transport(input, init);
    if (init?.method !== method) return response;
    return response.then(
      (value) =>
        new Promise<Response>((resolve) => {
          releaseResponse = () => resolve(value);
          signalPaused();
        }),
    );
  };

  return {
    transport: delayedTransport,
    paused,
    resume: () => releaseResponse?.(),
  };
}

const delayedMutationCases: readonly {
  readonly name: string;
  readonly method: "POST" | "PATCH" | "DELETE";
  readonly run: (
    client: TodoClient,
    todoId: string,
  ) => ReturnType<TodoClient["addTodo"]>;
}[] = [
  {
    name: "addTodo",
    method: "POST",
    run: (client) => client.addTodo("Created for first tenant"),
  },
  {
    name: "toggleTodo",
    method: "PATCH",
    run: (client, todoId) => client.toggleTodo(todoId),
  },
  {
    name: "deleteTodo",
    method: "DELETE",
    run: (client, todoId) => client.deleteTodo(todoId),
  },
];

test("loadTenants passes empty tenant and todo lists when no tenants exist", async () => {
  const { transport } = createInProcessTransport();
  const view = createFakeView();
  const client = createTodoClient(transport, view);

  await Effect.runPromise(client.loadTenants());

  expect(view.tenants).toEqual([]);
  expect(view.selectedTenant).toBeUndefined();
  expect(view.todos).toEqual([]);
});

test("loadTenants selects first tenant and passes its data to the view", async () => {
  const { transport, store } = createInProcessTransport();
  const created = Effect.runSync(store.createTenant('<b>Acme & "Co"</b>'));
  Effect.runSync(store.createTodo(created.id, "Buy <milk>"));

  const view = createFakeView();
  const client = createTodoClient(transport, view);

  await Effect.runPromise(client.loadTenants());

  expect(view.tenants).toHaveLength(1);
  expect(view.tenants[0]?.name).toBe('<b>Acme & "Co"</b>');
  expect(view.selectedTenant).toBe(created.id);
  expect(view.todos[0]?.title).toBe("Buy <milk>");
});

test("addTenant creates tenant, clears input, selects it, and passes it to the view", async () => {
  const { transport } = createInProcessTransport();
  const view = createFakeView();
  const client = createTodoClient(transport, view);

  await Effect.runPromise(client.addTenant("Acme"));

  expect(view.clearedTenantInputs).toBe(1);
  expect(view.selectedTenant).toBeDefined();
  expect(view.tenants[0]?.name).toBe("Acme");
  expect(view.todos).toEqual([]);
});

test("addTenant ignores invalid tenant name without clearing input", async () => {
  const { transport } = createInProcessTransport();
  const view = createFakeView();
  const client = createTodoClient(transport, view);

  await Effect.runPromise(client.addTenant("   "));

  expect(view.clearedTenantInputs).toBe(0);
  expect(view.selectedTenant).toBeUndefined();
});

test("addTodo, toggleTodo, and deleteTodo update todos for selected tenant", async () => {
  const { transport, store } = createInProcessTransport();
  const view = createFakeView();
  const client = createTodoClient(transport, view);

  await Effect.runPromise(client.addTenant("Acme"));
  const tenant = Effect.runSync(store.listTenants())[0];
  expect(tenant).toBeDefined();
  if (tenant === undefined) return;

  await Effect.runPromise(client.addTodo("Buy milk"));
  expect(view.clearedTodoInputs).toBe(1);
  const todo = Effect.runSync(store.listTodos(tenant.id))[0];
  expect(todo).toBeDefined();
  if (todo === undefined) return;
  expect(view.todos[0]?.id).toBe(todo.id);
  expect(view.todos[0]?.title).toBe("Buy milk");
  expect(view.todos[0]?.done).toBe(false);

  await Effect.runPromise(client.toggleTodo(todo.id));
  expect(view.todos[0]?.done).toBe(true);

  await Effect.runPromise(client.deleteTodo(todo.id));
  expect(view.todos).toEqual([]);
});

test("selectTenant switches active tenant and passes only its todos", async () => {
  const { transport, store } = createInProcessTransport();
  const acme = Effect.runSync(store.createTenant("Acme"));
  const beta = Effect.runSync(store.createTenant("Beta"));
  Effect.runSync(store.createTodo(acme.id, "Acme task"));
  Effect.runSync(store.createTodo(beta.id, "Beta task"));

  const view = createFakeView();
  const client = createTodoClient(transport, view);

  await Effect.runPromise(client.loadTenants());
  expect(view.todos.map((todo) => todo.title)).toEqual(["Acme task"]);

  await Effect.runPromise(client.selectTenant(beta.id));
  expect(view.todos.map((todo) => todo.title)).toEqual(["Beta task"]);
});

test("todo mutations no-op when no tenant is selected", async () => {
  let requests = 0;
  const transport: Transport = async () => {
    requests += 1;
    return new Response("[]", { status: 200 });
  };
  const view = createFakeView();
  const client = createTodoClient(transport, view);

  await Effect.runPromise(client.addTodo("Ignored"));
  await Effect.runPromise(client.toggleTodo("todo-1"));
  await Effect.runPromise(client.deleteTodo("todo-1"));

  expect(requests).toBe(0);
});

test("todo mutations ignore non-ok responses without reloading todos", async () => {
  const { transport } = createInProcessTransport();
  const view = createFakeView();
  let calls = 0;
  const countingTransport: Transport = async (input, init) => {
    calls += 1;
    return transport(input, init);
  };
  const client = createTodoClient(countingTransport, view);

  await Effect.runPromise(client.addTenant("Acme"));
  const callsAfterSetup = calls;

  await Effect.runPromise(client.addTodo("   "));
  await Effect.runPromise(client.toggleTodo("missing-id"));
  await Effect.runPromise(client.deleteTodo("missing-id"));

  expect(view.clearedTodoInputs).toBe(0);
  expect(calls).toBe(callsAfterSetup + 3);
});

test("handles failing and malformed JSON responses cleanly via ArkType", async () => {
  const responses: Response[] = [
    new Response("err", { status: 500 }),
    new Response("{not-json", { status: 200 }),
    new Response(JSON.stringify({ wrong: true }), { status: 200 }),
    new Response(JSON.stringify({ bad: "tenant" }), { status: 201 }),
    new Response(JSON.stringify([{ id: "t1", name: "Acme" }]), { status: 200 }),
    new Response("err", { status: 500 }),
    new Response(JSON.stringify([{ id: "t1", name: "Acme" }]), { status: 200 }),
    new Response(JSON.stringify([{ bad: "todo" }]), { status: 200 }),
  ];
  const transport: Transport = async () =>
    responses.shift() ?? new Response("[]", { status: 200 });
  const view = createFakeView();
  const client = createTodoClient(transport, view);

  await Effect.runPromise(client.loadTenants());
  await Effect.runPromise(client.loadTenants());
  await Effect.runPromise(client.loadTenants());
  await Effect.runPromise(client.addTenant("Acme"));
  await Effect.runPromise(client.loadTenants());
  await Effect.runPromise(client.loadTenants());

  expect(view.clearedTenantInputs).toBe(0);
  expect(view.selectedTenant).toBe("t1");
  expect(view.todos).toEqual([]);
});

test("reports transport rejection through the Effect error channel", async () => {
  const transport: Transport = () => Promise.reject(new Error("offline"));
  const client = createTodoClient(transport, createFakeView());

  const error = await Effect.runPromise(Effect.flip(client.loadTenants()));

  expect(error._tag).toBe("TransportError");
  expect(error.cause).toEqual(new Error("offline"));
});

for (const { name, method, run } of delayedMutationCases) {
  test(`reloads the selected tenant after a pending ${name}`, async () => {
    const { transport, store } = createInProcessTransport();
    const firstTenant = Effect.runSync(store.createTenant("First"));
    const selectedTenant = Effect.runSync(store.createTenant("Selected"));
    const firstTodo = Effect.runSync(
      store.createTodo(firstTenant.id, "First tenant todo"),
    );
    Effect.runSync(store.createTodo(selectedTenant.id, "Selected tenant todo"));
    const delayed = createPausedTransport(transport, method);
    const view = createFakeView();
    const client = createTodoClient(delayed.transport, view);

    await Effect.runPromise(client.selectTenant(firstTenant.id));
    const pendingMutation = Effect.runPromise(run(client, firstTodo.id));
    await delayed.paused;
    await Effect.runPromise(client.selectTenant(selectedTenant.id));
    delayed.resume();
    await pendingMutation;

    expect(view.todos.map((todo) => todo.title)).toEqual([
      "Selected tenant todo",
    ]);
  });
}
