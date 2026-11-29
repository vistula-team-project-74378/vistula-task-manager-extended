const state = {
  config: null,
  categories: [],
  tasks: [],
  editingTask: null,
};

const elements = {
  categoryForm: document.getElementById("category-form"),
  categoryNameInput: document.getElementById("category-name"),
  categorySubmitButton: document.getElementById("category-submit"),
  categoryList: document.getElementById("category-list"),
  taskForm: document.getElementById("task-form"),
  formHeading: document.getElementById("form-heading"),
  titleInput: document.getElementById("task-title"),
  categorySelect: document.getElementById("task-category"),
  descriptionInput: document.getElementById("task-description"),
  submitButton: document.getElementById("task-submit"),
  cancelEditButton: document.getElementById("cancel-edit"),
  filterCategory: document.getElementById("filter-category"),
  filterStatus: document.getElementById("filter-status"),
  resetFiltersButton: document.getElementById("reset-filters"),
  statusMessage: document.getElementById("status-message"),
  taskList: document.getElementById("task-list"),
  taskCount: document.getElementById("task-count"),
};

function showStatus(message, type = "info") {
  if (!message) {
    elements.statusMessage.textContent = "";
    elements.statusMessage.className = "status-message";
    return;
  }

  elements.statusMessage.textContent = message;
  elements.statusMessage.className = `status-message is-visible ${type}`;
}

async function loadConfig() {
  const response = await fetch("config.json", { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Failed to load config.json (HTTP ${response.status}).`);
  }

  const config = await response.json();
  const supabaseUrl = (config.supabaseUrl || "").trim().replace(/\/+$/, "");
  const supabasePublishableKey = (config.supabasePublishableKey || "").trim();
  const tableName = (config.tableName || "tasks").trim();
  const categoriesTableName = (config.categoriesTableName || "categories").trim();

  if (!supabaseUrl || supabaseUrl.startsWith("YOUR_") || !tableName) {
    throw new Error("Set supabaseUrl and tableName in config.json before using the app.");
  }

  if (!supabasePublishableKey || supabasePublishableKey.startsWith("YOUR_")) {
    throw new Error("Set your public supabasePublishableKey in config.json to connect to Supabase.");
  }

  return {
    restBaseUrl: `${supabaseUrl}/rest/v1`,
    supabasePublishableKey,
    tableName,
    categoriesTableName,
  };
}

function buildHeaders({ includeJson = false, preferRepresentation = false } = {}) {
  const key = state.config.supabasePublishableKey;
  const headers = { apikey: key };

  // Only legacy anon keys are JWTs; sending sb_publishable_ in Authorization triggers a 401.
  if (!key.startsWith("sb_publishable_") && key.split(".").length === 3) {
    headers.Authorization = `Bearer ${key}`;
  }

  if (includeJson) {
    headers["Content-Type"] = "application/json";
  }

  if (preferRepresentation) {
    headers.Prefer = "return=representation";
  }

  return headers;
}

async function apiRequest(endpoint, options = {}) {
  if (!state.config) {
    throw new Error("Application configuration is not loaded.");
  }

  const response = await fetch(`${state.config.restBaseUrl}${endpoint}`, options);
  const rawText = await response.text();

  let payload = null;
  if (rawText) {
    try {
      payload = JSON.parse(rawText);
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const details =
      (payload && (payload.message || payload.error || payload.hint)) ||
      rawText ||
      response.statusText;
    throw new Error(`API error (${response.status}): ${details}`);
  }

  return payload;
}

async function fetchCategories() {
  const table = encodeURIComponent(state.config.categoriesTableName);
  const data = await apiRequest(`/${table}?select=*`, {
    method: "GET",
    headers: buildHeaders(),
  });
  return Array.isArray(data) ? data : [];
}

async function createCategory(name) {
  const table = encodeURIComponent(state.config.categoriesTableName);
  const data = await apiRequest(`/${table}`, {
    method: "POST",
    headers: buildHeaders({ includeJson: true, preferRepresentation: true }),
    body: JSON.stringify({ name }),
  });
  return Array.isArray(data) && data.length > 0 ? data[0] : null;
}

async function fetchTasks() {
  const table = encodeURIComponent(state.config.tableName);
  const params = [];

  const selectedCategory = elements.filterCategory.value;
  const selectedStatus = elements.filterStatus.value;

  if (selectedCategory && selectedCategory !== "all") {
    params.push(`category_id=eq.${encodeURIComponent(selectedCategory)}`);
  }

  if (selectedStatus === "true" || selectedStatus === "false") {
    params.push(`completed=eq.${selectedStatus}`);
  }

  // Embed the related category name via PostgREST foreign-key join.
  params.push("select=*,categories(name)");

  const data = await apiRequest(`/${table}?${params.join("&")}`, {
    method: "GET",
    headers: buildHeaders(),
  });
  return Array.isArray(data) ? data : [];
}

async function createTask({ title, description, categoryId }) {
  const table = encodeURIComponent(state.config.tableName);
  const data = await apiRequest(`/${table}`, {
    method: "POST",
    headers: buildHeaders({ includeJson: true, preferRepresentation: true }),
    body: JSON.stringify({
      title,
      description: description || null,
      completed: false,
      category_id: Number(categoryId),
    }),
  });
  return Array.isArray(data) && data.length > 0 ? data[0] : null;
}

async function patchTask(id, fields) {
  const table = encodeURIComponent(state.config.tableName);
  const data = await apiRequest(`/${table}?id=eq.${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: buildHeaders({ includeJson: true, preferRepresentation: true }),
    body: JSON.stringify(fields),
  });
  return Array.isArray(data) && data.length > 0 ? data[0] : null;
}

async function deleteTask(id) {
  const table = encodeURIComponent(state.config.tableName);
  await apiRequest(`/${table}?id=eq.${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: buildHeaders(),
  });
}

function renderCategories() {
  const sorted = [...state.categories].sort((a, b) => Number(a.id) - Number(b.id));

  elements.categoryList.innerHTML = "";
  if (sorted.length === 0) {
    const empty = document.createElement("span");
    empty.className = "muted-note";
    empty.textContent = "No categories yet. Add one above before creating tasks.";
    elements.categoryList.appendChild(empty);
  } else {
    for (const category of sorted) {
      const tag = document.createElement("span");
      tag.className = "category-tag";
      tag.textContent = category.name;
      elements.categoryList.appendChild(tag);
    }
  }

  // Keep current selections intact when categories refresh after creating a new one.
  const prevTaskCategory = elements.categorySelect.value;
  const prevFilterCategory = elements.filterCategory.value;

  elements.categorySelect.innerHTML = '<option value="">Select a category...</option>';
  elements.filterCategory.innerHTML = '<option value="all">All Categories</option>';

  for (const category of sorted) {
    const idStr = String(category.id);

    const formOpt = document.createElement("option");
    formOpt.value = idStr;
    formOpt.textContent = category.name;
    elements.categorySelect.appendChild(formOpt);

    const filterOpt = document.createElement("option");
    filterOpt.value = idStr;
    filterOpt.textContent = category.name;
    elements.filterCategory.appendChild(filterOpt);
  }

  if (prevTaskCategory && sorted.some((c) => String(c.id) === prevTaskCategory)) {
    elements.categorySelect.value = prevTaskCategory;
  } else if (sorted.length > 0 && !state.editingTask) {
    elements.categorySelect.value = String(sorted[0].id);
  }

  if (
    prevFilterCategory &&
    (prevFilterCategory === "all" || sorted.some((c) => String(c.id) === prevFilterCategory))
  ) {
    elements.filterCategory.value = prevFilterCategory;
  }
}

function renderTasksLoading() {
  elements.taskList.innerHTML = "";
  const loading = document.createElement("p");
  loading.className = "empty-state";
  loading.textContent = "Loading tasks from Supabase...";
  elements.taskList.appendChild(loading);
}

function renderTasksError(message) {
  elements.taskList.innerHTML = "";
  const errorBox = document.createElement("p");
  errorBox.className = "empty-state";
  errorBox.textContent = `Could not load tasks (${message}). Check config.json and Supabase policies, then reload.`;
  elements.taskList.appendChild(errorBox);
}

function renderTasks() {
  const sortedTasks = [...state.tasks].sort((a, b) => Number(a.id) - Number(b.id));
  elements.taskList.innerHTML = "";
  elements.taskCount.textContent =
    sortedTasks.length === 1 ? "1 task" : `${sortedTasks.length} tasks`;

  if (sortedTasks.length === 0) {
    const hasActiveFilter =
      elements.filterCategory.value !== "all" || elements.filterStatus.value !== "all";
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = hasActiveFilter
      ? "No tasks match the selected filters. Reset filters or add a matching task."
      : "No tasks in this workspace yet. Use the New Task form to create one.";
    elements.taskList.appendChild(empty);
    return;
  }

  for (const task of sortedTasks) {
    const isCompleted = Boolean(task.completed);
    const categoryName = (task.categories && task.categories.name) || "Uncategorized";

    const item = document.createElement("article");
    item.className = isCompleted ? "task-item is-completed" : "task-item";
    item.dataset.id = String(task.id);

    const topRow = document.createElement("div");
    topRow.className = "task-top";

    const titleWrap = document.createElement("div");
    titleWrap.className = "task-title-wrap";

    const title = document.createElement("h3");
    title.className = "task-title";
    title.textContent = task.title;

    const categoryBadge = document.createElement("span");
    categoryBadge.className = "task-category";
    categoryBadge.textContent = categoryName;

    titleWrap.append(title, categoryBadge);

    const status = document.createElement("span");
    status.className = isCompleted ? "task-status completed" : "task-status incomplete";
    status.textContent = isCompleted ? "Completed" : "Incomplete";

    topRow.append(titleWrap, status);

    const description = document.createElement("p");
    description.className = "task-description";
    description.textContent = task.description ? task.description : "No description.";

    const actions = document.createElement("div");
    actions.className = "task-actions";

    const toggleButton = document.createElement("button");
    toggleButton.type = "button";
    toggleButton.className = "btn btn-secondary toggle-task";
    toggleButton.textContent = isCompleted ? "Mark Incomplete" : "Mark Completed";
    toggleButton.addEventListener("click", () => handleToggleTask(task.id));

    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.className = "btn btn-secondary edit-task";
    editButton.textContent = "Edit";
    editButton.addEventListener("click", () => handleStartEdit(task.id));

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "btn btn-danger delete-task";
    deleteButton.textContent = "Delete";
    deleteButton.addEventListener("click", () => handleDeleteTask(task.id));

    actions.append(toggleButton, editButton, deleteButton);
    item.append(topRow, description, actions);
    elements.taskList.appendChild(item);
  }
}

function resetTaskForm() {
  state.editingTask = null;
  elements.taskForm.reset();
  if (state.categories.length > 0) {
    const sorted = [...state.categories].sort((a, b) => Number(a.id) - Number(b.id));
    elements.categorySelect.value = String(sorted[0].id);
  }
  elements.formHeading.textContent = "New Task";
  elements.submitButton.textContent = "Add Task";
  elements.cancelEditButton.hidden = true;
}

function enterEditMode(task) {
  state.editingTask = {
    id: task.id,
    completed: Boolean(task.completed),
  };
  elements.titleInput.value = task.title || "";
  elements.descriptionInput.value = task.description || "";
  elements.categorySelect.value = task.category_id ? String(task.category_id) : "";
  elements.formHeading.textContent = `Edit Task #${task.id}`;
  elements.submitButton.textContent = "Update Task";
  elements.cancelEditButton.hidden = false;
  elements.titleInput.focus();
}

async function refreshCategoriesAndTasks() {
  state.categories = await fetchCategories();
  renderCategories();
  state.tasks = await fetchTasks();
  renderTasks();
}

async function refreshTasksOnly() {
  state.tasks = await fetchTasks();
  renderTasks();
}

async function handleCategorySubmit(event) {
  event.preventDefault();
  const name = elements.categoryNameInput.value.trim();
  if (!name) {
    showStatus("Please enter a category name.", "error");
    return;
  }

  elements.categorySubmitButton.disabled = true;
  try {
    await createCategory(name);
    elements.categoryForm.reset();
    await refreshCategoriesAndTasks();
    showStatus(`Category "${name}" added.`, "success");
  } catch (error) {
    showStatus(error.message, "error");
  } finally {
    elements.categorySubmitButton.disabled = false;
  }
}

async function handleTaskSubmit(event) {
  event.preventDefault();
  const title = elements.titleInput.value.trim();
  const description = elements.descriptionInput.value.trim();
  const categoryId = elements.categorySelect.value;

  if (!title) {
    showStatus("Please enter a task title.", "error");
    elements.titleInput.focus();
    return;
  }

  if (!categoryId) {
    showStatus("Please select a category for the task.", "error");
    elements.categorySelect.focus();
    return;
  }

  elements.submitButton.disabled = true;
  try {
    if (state.editingTask) {
      await patchTask(state.editingTask.id, {
        title,
        description: description || null,
        category_id: Number(categoryId),
      });
      resetTaskForm();
      await refreshTasksOnly();
      showStatus("Task updated successfully.", "success");
    } else {
      await createTask({ title, description, categoryId });
      resetTaskForm();
      await refreshTasksOnly();
      showStatus("Task added successfully.", "success");
    }
  } catch (error) {
    showStatus(error.message, "error");
  } finally {
    elements.submitButton.disabled = false;
  }
}

function handleStartEdit(id) {
  const task = state.tasks.find((item) => Number(item.id) === Number(id));
  if (!task) {
    showStatus(`Task #${id} could not be found.`, "error");
    return;
  }
  enterEditMode(task);
  showStatus(`Editing task "${task.title}".`, "info");
}

async function handleToggleTask(id) {
  const existing = state.tasks.find((item) => Number(item.id) === Number(id));
  if (!existing) {
    showStatus(`Task #${id} could not be found.`, "error");
    return;
  }

  try {
    const updated = await patchTask(id, {
      completed: !Boolean(existing.completed),
    });
    if (state.editingTask && Number(state.editingTask.id) === Number(id)) {
      state.editingTask.completed = Boolean(updated && updated.completed);
    }
    await refreshTasksOnly();
    showStatus(
      updated && updated.completed
        ? "Task marked as completed."
        : "Task marked as incomplete.",
      "success"
    );
  } catch (error) {
    showStatus(error.message, "error");
  }
}

async function handleDeleteTask(id) {
  try {
    await deleteTask(id);
    if (state.editingTask && Number(state.editingTask.id) === Number(id)) {
      resetTaskForm();
    }
    await refreshTasksOnly();
    showStatus("Task deleted successfully.", "success");
  } catch (error) {
    showStatus(error.message, "error");
  }
}

async function handleFilterChange() {
  try {
    showStatus("Applying filters...", "info");
    await refreshTasksOnly();
    showStatus("");
  } catch (error) {
    showStatus(error.message, "error");
  }
}

async function init() {
  elements.categoryForm.addEventListener("submit", handleCategorySubmit);
  elements.taskForm.addEventListener("submit", handleTaskSubmit);
  elements.cancelEditButton.addEventListener("click", () => {
    resetTaskForm();
    showStatus("Edit cancelled.", "info");
  });
  elements.filterCategory.addEventListener("change", handleFilterChange);
  elements.filterStatus.addEventListener("change", handleFilterChange);
  elements.resetFiltersButton.addEventListener("click", async () => {
    elements.filterCategory.value = "all";
    elements.filterStatus.value = "all";
    await handleFilterChange();
  });

  renderTasksLoading();
  try {
    showStatus("Loading categories and tasks...", "info");
    state.config = await loadConfig();
    await refreshCategoriesAndTasks();
    showStatus("");
  } catch (error) {
    showStatus(error.message, "error");
    renderCategories();
    renderTasksError(error.message);
  }
}

document.addEventListener("DOMContentLoaded", init);
