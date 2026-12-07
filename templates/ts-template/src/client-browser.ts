import { Effect } from "effect";
import {
  createTodoClient,
  type ClientView,
  type Tenant,
  type Todo,
  type TodoClient,
} from "./client.ts";

type BrowserElements = {
  readonly tenantSelect: HTMLSelectElement | null;
  readonly newTenantInput: HTMLInputElement | null;
  readonly addTenantButton: HTMLButtonElement | null;
  readonly newTodoInput: HTMLInputElement | null;
  readonly addTodoButton: HTMLButtonElement | null;
  readonly todosContainer: HTMLDivElement | null;
};

type BrowserViewElements = {
  readonly tenantSelect: Pick<HTMLSelectElement, "innerHTML" | "value"> | null;
  readonly newTenantInput: Pick<HTMLInputElement, "value"> | null;
  readonly newTodoInput: Pick<HTMLInputElement, "value"> | null;
  readonly todosContainer: Pick<HTMLDivElement, "innerHTML"> | null;
};

if (typeof document !== "undefined") {
  mountTodoBrowser();
}

function mountTodoBrowser(): void {
  const elements = queryElements();
  const view = createBrowserView(elements);
  const client = createTodoClient((input, init) => fetch(input, init), view);
  wireEvents(elements, client);
  void Effect.runPromise(client.loadTenants());
}

function queryElements(): BrowserElements {
  return {
    tenantSelect: document.getElementById("tenant") as HTMLSelectElement | null,
    newTenantInput: document.getElementById(
      "new-tenant",
    ) as HTMLInputElement | null,
    addTenantButton: document.getElementById(
      "add-tenant",
    ) as HTMLButtonElement | null,
    newTodoInput: document.getElementById(
      "new-todo",
    ) as HTMLInputElement | null,
    addTodoButton: document.getElementById(
      "add-todo",
    ) as HTMLButtonElement | null,
    todosContainer: document.getElementById("todos") as HTMLDivElement | null,
  };
}

export function createBrowserView(elements: BrowserViewElements): ClientView {
  return {
    setTenants: (tenants) => {
      if (elements.tenantSelect !== null) {
        elements.tenantSelect.innerHTML = renderTenantOptions(tenants);
      }
    },
    setSelectedTenant: (tenantId) => {
      if (elements.tenantSelect !== null) {
        elements.tenantSelect.value = tenantId;
      }
    },
    setTodos: (todos) => {
      if (elements.todosContainer !== null) {
        elements.todosContainer.innerHTML = renderTodos(todos);
      }
    },
    clearNewTenantInput: () => {
      if (elements.newTenantInput !== null) {
        elements.newTenantInput.value = "";
      }
    },
    clearNewTodoInput: () => {
      if (elements.newTodoInput !== null) {
        elements.newTodoInput.value = "";
      }
    },
  };
}

function renderTenantOptions(tenants: readonly Tenant[]): string {
  return tenants
    .map(
      (tenant) =>
        `<option value="${escapeHtml(tenant.id)}">${escapeHtml(tenant.name)}</option>`,
    )
    .join("");
}

function renderTodos(todos: readonly Todo[]): string {
  return todos
    .map(
      (todo) =>
        `<div class="todo"><input type="checkbox" data-id="${escapeHtml(todo.id)}" ${todo.done ? "checked" : ""}/><span class="${todo.done ? "done" : ""}">${escapeHtml(todo.title)}</span><button data-delete="${escapeHtml(todo.id)}">x</button></div>`,
    )
    .join("");
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function wireEvents(elements: BrowserElements, client: TodoClient): void {
  elements.tenantSelect?.addEventListener("change", () => {
    if (elements.tenantSelect !== null) {
      void Effect.runPromise(client.selectTenant(elements.tenantSelect.value));
    }
  });
  elements.addTenantButton?.addEventListener("click", () => {
    void Effect.runPromise(
      client.addTenant(elements.newTenantInput?.value ?? ""),
    );
  });
  elements.addTodoButton?.addEventListener("click", () => {
    void Effect.runPromise(client.addTodo(elements.newTodoInput?.value ?? ""));
  });
  elements.todosContainer?.addEventListener("change", (event) => {
    const target = event.target as HTMLInputElement | null;
    if (target?.dataset.id !== undefined) {
      void Effect.runPromise(client.toggleTodo(target.dataset.id));
    }
  });
  elements.todosContainer?.addEventListener("click", (event) => {
    const target = event.target as HTMLElement | null;
    const id = target?.dataset.delete;
    if (id !== undefined) void Effect.runPromise(client.deleteTodo(id));
  });
}
