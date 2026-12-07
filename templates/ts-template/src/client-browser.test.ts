import { expect, test } from "bun:test";
import { createBrowserView } from "./client-browser.ts";

test("browser view renders escaped tenant and todo data", () => {
  const tenantSelect = { innerHTML: "", value: "" };
  const newTenantInput = { value: "Acme" };
  const newTodoInput = { value: "Buy milk" };
  const todosContainer = { innerHTML: "" };
  const view = createBrowserView({
    tenantSelect,
    newTenantInput,
    newTodoInput,
    todosContainer,
  });

  view.setTenants([{ id: "tenant-1", name: '<b>Acme & "Co"</b>' }]);
  view.setTodos([
    {
      id: "todo-1",
      tenantId: "tenant-1",
      title: "Buy <milk> & eggs",
      done: false,
    },
    {
      id: "todo-2",
      tenantId: "tenant-1",
      title: 'Review "Done" item',
      done: true,
    },
  ]);

  expect(tenantSelect.innerHTML).toBe(
    `<option value="tenant-1">&lt;b&gt;Acme &amp; &quot;Co&quot;&lt;/b&gt;</option>`,
  );
  expect(todosContainer.innerHTML).toBe(
    `<div class="todo"><input type="checkbox" data-id="todo-1" /><span class="">Buy &lt;milk&gt; &amp; eggs</span><button data-delete="todo-1">x</button></div><div class="todo"><input type="checkbox" data-id="todo-2" checked/><span class="done">Review &quot;Done&quot; item</span><button data-delete="todo-2">x</button></div>`,
  );

  view.setSelectedTenant("tenant-1");
  view.clearNewTenantInput();
  view.clearNewTodoInput();

  expect(tenantSelect.value).toBe("tenant-1");
  expect(newTenantInput.value).toBe("");
  expect(newTodoInput.value).toBe("");
});
