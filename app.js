const STORAGE_KEY = "driftboard-kanban-v1";

const STATUS_ORDER = ["todo", "progress", "review", "done"];

const STATUS_LABELS = {
  todo: "To Do",
  progress: "In Progress",
  review: "Review",
  done: "Done"
};

const SEED_TASKS = [
  {
    id: crypto.randomUUID(),
    title: "Shape launch story",
    description: "Turn the rough release notes into a crisp landing-page narrative with one clear CTA.",
    status: "todo",
    priority: "high",
    owner: "Enes",
    dueDate: offsetDate(1),
    tags: ["copy", "launch"],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: crypto.randomUUID(),
    title: "Wire drag interaction",
    description: "Confirm the card motion feels obvious on desktop and still readable after the move.",
    status: "progress",
    priority: "medium",
    owner: "Solo",
    dueDate: offsetDate(3),
    tags: ["ux", "motion"],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: crypto.randomUUID(),
    title: "Review storage edge cases",
    description: "Make sure empty fields, due dates, and filter state survive a refresh cleanly.",
    status: "review",
    priority: "high",
    owner: "QA",
    dueDate: offsetDate(0),
    tags: ["qa", "storage"],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: crypto.randomUUID(),
    title: "Archive v1 screenshot set",
    description: "Capture the final board views for desktop and mobile before the next visual pass.",
    status: "done",
    priority: "low",
    owner: "Design",
    dueDate: offsetDate(-1),
    tags: ["assets"],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }
];

const state = {
  tasks: loadTasks(),
  filters: {
    query: "",
    priority: "all",
    owner: "",
    overdueOnly: false
  },
  editingTaskId: null,
  dragTaskId: null
};

const elements = {
  openCount: document.getElementById("open-count"),
  dueSoonCount: document.getElementById("due-soon-count"),
  doneCount: document.getElementById("done-count"),
  visibleCount: document.getElementById("visible-count"),
  searchInput: document.getElementById("search-input"),
  priorityFilter: document.getElementById("priority-filter"),
  ownerFilter: document.getElementById("owner-filter"),
  overdueFilter: document.getElementById("overdue-filter"),
  clearFiltersButton: document.getElementById("clear-filters-button"),
  newTaskButton: document.getElementById("new-task-button"),
  seedButton: document.getElementById("seed-button"),
  dialog: document.getElementById("task-dialog"),
  dialogTitle: document.getElementById("dialog-title"),
  closeDialogButton: document.getElementById("close-dialog-button"),
  cancelTaskButton: document.getElementById("cancel-task-button"),
  deleteTaskButton: document.getElementById("delete-task-button"),
  form: document.getElementById("task-form"),
  taskId: document.getElementById("task-id"),
  taskTitle: document.getElementById("task-title"),
  taskDescription: document.getElementById("task-description"),
  taskStatus: document.getElementById("task-status"),
  taskPriority: document.getElementById("task-priority"),
  taskOwner: document.getElementById("task-owner"),
  taskDueDate: document.getElementById("task-due-date"),
  taskTags: document.getElementById("task-tags"),
  cardTemplate: document.getElementById("task-card-template"),
  columns: Object.fromEntries(
    STATUS_ORDER.map((status) => [status, document.querySelector(`[data-dropzone="${status}"]`)])
  ),
  counts: Object.fromEntries(
    STATUS_ORDER.map((status) => [status, document.getElementById(`count-${status}`)])
  )
};

bindEvents();
render();

function offsetDate(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

function loadTasks() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) {
      return structuredClone(SEED_TASKS);
    }
    const parsed = JSON.parse(saved);
    return Array.isArray(parsed) ? parsed : structuredClone(SEED_TASKS);
  } catch (error) {
    return structuredClone(SEED_TASKS);
  }
}

function saveTasks() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.tasks));
}

function bindEvents() {
  elements.searchInput.addEventListener("input", () => {
    state.filters.query = elements.searchInput.value.trim().toLowerCase();
    render();
  });

  elements.priorityFilter.addEventListener("change", () => {
    state.filters.priority = elements.priorityFilter.value;
    render();
  });

  elements.ownerFilter.addEventListener("input", () => {
    state.filters.owner = elements.ownerFilter.value.trim().toLowerCase();
    render();
  });

  elements.overdueFilter.addEventListener("change", () => {
    state.filters.overdueOnly = elements.overdueFilter.checked;
    render();
  });

  elements.clearFiltersButton.addEventListener("click", resetFilters);
  elements.newTaskButton.addEventListener("click", () => openDialog());
  elements.seedButton.addEventListener("click", restoreSeedTasks);
  elements.closeDialogButton.addEventListener("click", closeDialog);
  elements.cancelTaskButton.addEventListener("click", closeDialog);
  elements.deleteTaskButton.addEventListener("click", deleteEditingTask);

  elements.form.addEventListener("submit", (event) => {
    event.preventDefault();
    saveFormTask();
  });

  elements.dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeDialog();
  });

  Object.entries(elements.columns).forEach(([status, column]) => {
    column.addEventListener("dragover", (event) => handleDragOver(event, status));
    column.addEventListener("dragleave", () => column.classList.remove("drag-target"));
    column.addEventListener("drop", (event) => handleDrop(event, status));
  });
}

function render() {
  const visibleTasks = getVisibleTasks();
  renderStats(visibleTasks);
  renderColumns(visibleTasks);
}

function renderStats(visibleTasks) {
  const openTasks = state.tasks.filter((task) => task.status !== "done").length;
  const dueSoon = state.tasks.filter((task) => isDueSoon(task.dueDate) && task.status !== "done").length;
  const doneTasks = state.tasks.filter((task) => task.status === "done").length;

  elements.openCount.textContent = String(openTasks);
  elements.dueSoonCount.textContent = String(dueSoon);
  elements.doneCount.textContent = String(doneTasks);
  elements.visibleCount.textContent = String(visibleTasks.length);
}

function renderColumns(visibleTasks) {
  STATUS_ORDER.forEach((status) => {
    const column = elements.columns[status];
    column.innerHTML = "";
    column.classList.remove("drag-target");

    const tasks = visibleTasks.filter((task) => task.status === status);
    elements.counts[status].textContent = String(tasks.length);

    if (tasks.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = "No tasks match here yet.";
      column.appendChild(empty);
      return;
    }

    tasks.forEach((task) => {
      column.appendChild(createTaskCard(task));
    });
  });
}

function createTaskCard(task) {
  const fragment = elements.cardTemplate.content.cloneNode(true);
  const card = fragment.querySelector(".task-card");
  const badge = fragment.querySelector(".priority-badge");
  const title = fragment.querySelector(".task-title");
  const description = fragment.querySelector(".task-description");
  const owner = fragment.querySelector(".task-owner");
  const dueDate = fragment.querySelector(".task-due-date");
  const tags = fragment.querySelector(".task-tags");
  const editButton = fragment.querySelector(".card-menu-button");

  card.dataset.taskId = task.id;
  card.dataset.status = task.status;
  badge.textContent = task.priority;
  badge.classList.add(`priority-${task.priority}`);
  title.textContent = task.title;
  description.textContent = task.description || "No extra note yet.";
  owner.textContent = task.owner ? `Owner: ${task.owner}` : "Unassigned";
  dueDate.textContent = task.dueDate ? formatDueDate(task.dueDate) : "No due date";
  if (isOverdue(task.dueDate) && task.status !== "done") {
    dueDate.classList.add("overdue");
  }

  task.tags.forEach((tag) => {
    const tagNode = document.createElement("span");
    tagNode.className = "task-tag";
    tagNode.textContent = tag;
    tags.appendChild(tagNode);
  });

  card.addEventListener("dblclick", () => openDialog(task.id));
  editButton.addEventListener("click", () => openDialog(task.id));
  card.addEventListener("dragstart", () => {
    state.dragTaskId = task.id;
    card.classList.add("dragging");
  });
  card.addEventListener("dragend", () => {
    state.dragTaskId = null;
    card.classList.remove("dragging");
    clearDropzoneHighlights();
  });

  return fragment;
}

function getVisibleTasks() {
  return [...state.tasks]
    .sort(sortTasks)
    .filter((task) => matchesFilters(task));
}

function sortTasks(a, b) {
  const statusDiff = STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status);
  if (statusDiff !== 0) {
    return statusDiff;
  }

  const priorityScore = { high: 0, medium: 1, low: 2 };
  const priorityDiff = priorityScore[a.priority] - priorityScore[b.priority];
  if (priorityDiff !== 0) {
    return priorityDiff;
  }

  return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
}

function matchesFilters(task) {
  const haystack = [task.title, task.description, task.owner, ...(task.tags || [])]
    .join(" ")
    .toLowerCase();

  const queryPass = !state.filters.query || haystack.includes(state.filters.query);
  const priorityPass = state.filters.priority === "all" || task.priority === state.filters.priority;
  const ownerPass = !state.filters.owner || (task.owner || "").toLowerCase().includes(state.filters.owner);
  const overduePass = !state.filters.overdueOnly || isOverdue(task.dueDate);

  return queryPass && priorityPass && ownerPass && overduePass;
}

function openDialog(taskId = null) {
  state.editingTaskId = taskId;
  const task = taskId ? state.tasks.find((item) => item.id === taskId) : null;

  elements.dialogTitle.textContent = task ? "Edit Task" : "Create Task";
  elements.deleteTaskButton.hidden = !task;

  elements.taskId.value = task?.id ?? "";
  elements.taskTitle.value = task?.title ?? "";
  elements.taskDescription.value = task?.description ?? "";
  elements.taskStatus.value = task?.status ?? "todo";
  elements.taskPriority.value = task?.priority ?? "high";
  elements.taskOwner.value = task?.owner ?? "";
  elements.taskDueDate.value = task?.dueDate ?? "";
  elements.taskTags.value = task?.tags?.join(", ") ?? "";

  elements.dialog.showModal();
  elements.taskTitle.focus();
}

function closeDialog() {
  elements.dialog.close();
  elements.form.reset();
  state.editingTaskId = null;
}

function saveFormTask() {
  const task = {
    id: elements.taskId.value || crypto.randomUUID(),
    title: elements.taskTitle.value.trim(),
    description: elements.taskDescription.value.trim(),
    status: elements.taskStatus.value,
    priority: elements.taskPriority.value,
    owner: elements.taskOwner.value.trim(),
    dueDate: elements.taskDueDate.value,
    tags: elements.taskTags.value
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  if (state.editingTaskId) {
    const current = state.tasks.find((item) => item.id === state.editingTaskId);
    task.createdAt = current?.createdAt || task.createdAt;
    state.tasks = state.tasks.map((item) => (item.id === state.editingTaskId ? task : item));
  } else {
    state.tasks.unshift(task);
  }

  saveTasks();
  closeDialog();
  render();
}

function deleteEditingTask() {
  if (!state.editingTaskId) {
    return;
  }

  state.tasks = state.tasks.filter((task) => task.id !== state.editingTaskId);
  saveTasks();
  closeDialog();
  render();
}

function restoreSeedTasks() {
  state.tasks = structuredClone(SEED_TASKS);
  saveTasks();
  render();
}

function resetFilters() {
  state.filters = {
    query: "",
    priority: "all",
    owner: "",
    overdueOnly: false
  };

  elements.searchInput.value = "";
  elements.priorityFilter.value = "all";
  elements.ownerFilter.value = "";
  elements.overdueFilter.checked = false;
  render();
}

function handleDragOver(event, status) {
  event.preventDefault();
  const column = elements.columns[status];
  column.classList.add("drag-target");

  const draggingCard = document.querySelector(".task-card.dragging");
  if (!draggingCard) {
    return;
  }

  const nextCard = getDropTarget(column, event.clientY);
  if (!nextCard) {
    column.appendChild(draggingCard);
  } else {
    column.insertBefore(draggingCard, nextCard);
  }
}

function handleDrop(event, status) {
  event.preventDefault();
  const movedTaskId = state.dragTaskId;
  clearDropzoneHighlights();
  if (!movedTaskId) {
    return;
  }

  const column = elements.columns[status];
  const orderedIds = [...column.querySelectorAll(".task-card")].map((card) => card.dataset.taskId);

  state.tasks = state.tasks.map((task) => {
    if (task.id !== movedTaskId) {
      return task;
    }
    return {
      ...task,
      status,
      updatedAt: new Date().toISOString()
    };
  });

  const movedTask = state.tasks.find((task) => task.id === movedTaskId);
  const remaining = state.tasks.filter((task) => task.id !== movedTaskId);
  const sameColumn = remaining.filter((task) => task.status === status);
  const otherColumns = remaining.filter((task) => task.status !== status);
  const hiddenColumnTasks = sameColumn.filter((task) => !orderedIds.includes(task.id));

  const reorderedColumn = orderedIds
    .map((id) => (id === movedTaskId ? movedTask : sameColumn.find((task) => task.id === id)))
    .filter(Boolean);

  state.tasks = [...otherColumns, ...reorderedColumn, ...hiddenColumnTasks];
  saveTasks();
  render();
}

function getDropTarget(column, pointerY) {
  const draggableCards = [...column.querySelectorAll(".task-card:not(.dragging)")];

  return draggableCards.reduce(
    (closest, card) => {
      const box = card.getBoundingClientRect();
      const offset = pointerY - box.top - box.height / 2;

      if (offset < 0 && offset > closest.offset) {
        return { offset, element: card };
      }

      return closest;
    },
    { offset: Number.NEGATIVE_INFINITY, element: null }
  ).element;
}

function clearDropzoneHighlights() {
  Object.values(elements.columns).forEach((column) => column.classList.remove("drag-target"));
}

function isOverdue(dueDate) {
  if (!dueDate) {
    return false;
  }
  const today = new Date();
  const normalizedToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return new Date(dueDate) < normalizedToday;
}

function isDueSoon(dueDate) {
  if (!dueDate) {
    return false;
  }

  const today = new Date();
  const target = new Date(dueDate);
  const diff = target.getTime() - new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const days = diff / (1000 * 60 * 60 * 24);
  return days >= 0 && days <= 2;
}

function formatDueDate(dueDate) {
  const date = new Date(dueDate);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
