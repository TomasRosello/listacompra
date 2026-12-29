import { firebaseConfig } from "./firebase-config.js";

const STORAGE_PREFIX = "lista-compra";
const CATEGORIES = ["Limpieza", "Carnes", "Verdura y Fruta", "Fiambre", "Especias", "Despensa", "Otros"];
const VIEWS = ["shopping", "habituals", "occasional", "plan"];
const EMPTY_STATE = { habituals: {}, occasional: {}, estimate: {}, shopping: {} };
const firebaseVersion = "11.6.0";

const connectionStatus = document.querySelector("#connectionStatus");
const shareButton = document.querySelector("#shareButton");
const setupNotice = document.querySelector("#setupNotice");
const noticeTitle = document.querySelector("#noticeTitle");
const noticeText = document.querySelector("#noticeText");
const shoppingList = document.querySelector("#shoppingList");
const habitualList = document.querySelector("#habitualList");
const occasionalList = document.querySelector("#occasionalList");
const estimateList = document.querySelector("#estimateList");
const itemTemplate = document.querySelector("#itemTemplate");
const remainingCount = document.querySelector("#remainingCount");
const progressBar = document.querySelector("#progressBar");
const progressText = document.querySelector("#progressText");
const clearCompletedButton = document.querySelector("#clearCompleted");
const estimateCount = document.querySelector("#estimateCount");
const startShoppingButton = document.querySelector("#startShopping");
const occasionalPicker = document.querySelector("#occasionalPicker");
const alertsPanel = document.querySelector("#alertsPanel");

const urlRoomId = window.location.hash.slice(1).toLowerCase();
const validRoomId = /^[a-f0-9]{32}$/;
let invalidInvitation = Boolean(urlRoomId && !validRoomId.test(urlRoomId));
let roomId = invalidInvitation ? "" : urlRoomId || getOrCreateRoomId();
let state = loadLocalState();
let activeFilter = "all";
let activeView = "shopping";
let database = null;
let databaseSdk = null;
let databasePath = "";

function createId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (value) => value.toString(16).padStart(2, "0")).join("");
}

function getOrCreateRoomId() {
  try {
    const saved = localStorage.getItem(`${STORAGE_PREFIX}-room`);
    if (saved && validRoomId.test(saved)) return saved;
    const created = createId();
    localStorage.setItem(`${STORAGE_PREFIX}-room`, created);
    return created;
  } catch (error) {
    showNotice("Almacenamiento no disponible", error.message || "El navegador no permite guardar esta lista.");
    return createId();
  }
}

function loadLocalState() {
  if (!roomId) return structuredClone(EMPTY_STATE);
  try {
    const saved = JSON.parse(localStorage.getItem(`${STORAGE_PREFIX}-${roomId}`) || "null");
    return normalizeState(saved);
  } catch (error) {
    showNotice("No se pudo leer la copia local", error.message || "Los datos guardados no tienen un formato válido.");
    return structuredClone(EMPTY_STATE);
  }
}

function normalizeState(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return structuredClone(EMPTY_STATE);
  return Object.fromEntries(Object.keys(EMPTY_STATE).map((key) => [
    key,
    value[key] && typeof value[key] === "object" && !Array.isArray(value[key]) ? value[key] : {},
  ]));
}

function showNotice(title, text) {
  noticeTitle.textContent = title;
  noticeText.textContent = text;
  setupNotice.hidden = false;
}

function setConnection(label, notice = null) {
  connectionStatus.textContent = label;
  connectionStatus.classList.toggle("connected", label === "Sincronizado");
  if (notice) showNotice(notice.title, notice.text);
  else setupNotice.hidden = true;
}

function persistLocalState() {
  if (!roomId) return;
  try {
    localStorage.setItem(`${STORAGE_PREFIX}-${roomId}`, JSON.stringify(state));
  } catch (error) {
    showNotice("No se pudo guardar en este dispositivo", error.message || "Comprueba el espacio disponible del navegador.");
  }
}

function saveBucket(bucket) {
  persistLocalState();
  if (!database || !databaseSdk || !roomId) return;
  databaseSdk.set(databaseSdk.ref(database, `${databasePath}/${bucket}`), state[bucket])
    .catch((error) => {
      setConnection("Error de sincronización", {
        title: "No se pudo sincronizar",
        text: error.message || "Comprueba la conexión y las reglas de Firebase.",
      });
    });
}

function entries(bucket) {
  return Object.values(state[bucket] || {});
}

function setCategoryOptions() {
  document.querySelectorAll(".category-select").forEach((select) => {
    select.replaceChildren(...CATEGORIES.map((category) => {
      const option = document.createElement("option");
      option.value = category;
      option.textContent = category;
      return option;
    }));
  });
}

function emptyState(container, title, hint) {
  const message = document.createElement("div");
  message.className = "empty-state";
  const strong = document.createElement("strong");
  strong.textContent = title;
  const detail = document.createElement("span");
  detail.textContent = hint;
  message.append(strong, detail);
  container.append(message);
}

function filteredShoppingItems() {
  const allItems = entries("shopping");
  if (activeFilter === "pending") return allItems.filter((item) => !item.completed);
  if (activeFilter === "completed") return allItems.filter((item) => item.completed);
  return allItems;
}

function renderShopping() {
  shoppingList.replaceChildren();
  const visibleItems = filteredShoppingItems();
  if (!visibleItems.length) {
    const title = activeFilter === "completed"
      ? "Todavía no has comprado nada"
      : activeFilter === "pending"
        ? "No quedan pendientes"
        : "Tu lista está vacía";
    emptyState(shoppingList, title, activeFilter === "all" ? "Prepara una compra para empezar." : "Prueba otro filtro.");
  } else {
    visibleItems.forEach((item) => shoppingList.append(createQuantityRow(item, "shopping")));
  }

  const allItems = entries("shopping");
  const completed = allItems.filter((item) => item.completed).length;
  remainingCount.textContent = String(allItems.length - completed);
  const percentage = allItems.length ? Math.round((completed / allItems.length) * 100) : 0;
  progressText.textContent = `${percentage}%`;
  progressBar.style.width = `${percentage}%`;
  clearCompletedButton.disabled = completed === 0;
}

function createQuantityRow(item, bucket) {
  const fragment = itemTemplate.content.cloneNode(true);
  const article = fragment.querySelector(".shopping-item");
  article.classList.toggle("completed", bucket === "shopping" && Boolean(item.completed));

  fragment.querySelector(".item-name").textContent = item.name;
  fragment.querySelector(".item-category").textContent = item.category || "Otros";
  fragment.querySelector(".quantity").textContent = String(item.quantity || 1);

  const checkButton = fragment.querySelector(".check-button");
  checkButton.hidden = bucket !== "shopping";
  checkButton.setAttribute("aria-label", item.completed ? "Marcar como pendiente" : "Marcar como comprado");
  checkButton.addEventListener("click", () => updateEntry(bucket, item.id, { completed: !item.completed }));

  fragment.querySelector(".minus").addEventListener("click", () => {
    if (item.quantity > 1) updateEntry(bucket, item.id, { quantity: item.quantity - 1 });
  });
  fragment.querySelector(".plus").addEventListener("click", () => updateEntry(bucket, item.id, { quantity: (item.quantity || 1) + 1 }));
  fragment.querySelector(".delete-button").addEventListener("click", () => removeEntry(bucket, item.id));
  return fragment;
}

function updateEntry(bucket, id, changes) {
  const current = state[bucket][id];
  if (!current) return;
  state[bucket][id] = { ...current, ...changes };
  saveBucket(bucket);
  render();
}

function removeEntry(bucket, id) {
  delete state[bucket][id];
  saveBucket(bucket);
  render();
}

function getAlerts() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const soonDate = new Date(today);
  soonDate.setDate(soonDate.getDate() + 7);
  const todayString = formatDate(today);
  const soonString = formatDate(soonDate);

  return entries("habituals").flatMap((item) => {
    const alerts = [];
    if (Number(item.quantity) <= Number(item.lowStockAt)) {
      alerts.push({ id: item.id, name: item.name, detail: `Quedan ${item.quantity}; el aviso está fijado en ${item.lowStockAt}.` });
    }
    if (item.expiresAt && item.expiresAt <= soonString) {
      alerts.push({
        id: `${item.id}-expiry`,
        name: item.name,
        detail: item.expiresAt < todayString ? `Caducó el ${item.expiresAt}.` : `Caduca el ${item.expiresAt}.`,
      });
    }
    return alerts;
  });
}

function formatDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function renderAlerts() {
  alertsPanel.replaceChildren();
  const alerts = getAlerts();
  const heading = document.createElement("strong");
  heading.textContent = alerts.length ? `Avisos para esta compra (${alerts.length})` : "Todo al día";
  alertsPanel.append(heading);
  if (!alerts.length) {
    const detail = document.createElement("span");
    detail.textContent = entries("habituals").length
      ? "No hay productos con poco stock ni próximos a caducar."
      : "Añade productos habituales para recibir avisos de stock y caducidad.";
    alertsPanel.append(detail);
  } else {
    const list = document.createElement("ul");
    alerts.forEach((alert) => {
      const row = document.createElement("li");
      row.textContent = `${alert.name}: ${alert.detail}`;
      list.append(row);
    });
    alertsPanel.append(list);
  }
  document.querySelector("#addAlerts").disabled = alerts.length === 0;
}

function addToEstimate(item, key = createId()) {
  const existing = item.sourceId && entries("estimate").find((entry) => entry.sourceId === item.sourceId);
  if (existing) {
    state.estimate[existing.id] = { ...existing, quantity: existing.quantity + item.quantity };
  } else {
    state.estimate[key] = { ...item, id: key };
  }
}

function renderEstimate() {
  estimateList.replaceChildren();
  const items = entries("estimate");
  if (!items.length) emptyState(estimateList, "Aún no hay productos", "Añade productos ocasionales o los que te indiquen los avisos.");
  else items.forEach((item) => estimateList.append(createQuantityRow(item, "estimate")));
  estimateCount.textContent = `${items.length} ${items.length === 1 ? "producto" : "productos"}`;
  startShoppingButton.disabled = items.length === 0;
}

function renderHabituals() {
  habitualList.replaceChildren();
  const items = entries("habituals");
  if (!items.length) {
    emptyState(habitualList, "Todavía no hay habituales", "Añade productos que suelas tener en casa.");
    return;
  }
  CATEGORIES.forEach((categoryName) => {
    const categorized = items.filter((item) => (item.category || "Otros") === categoryName);
    if (!categorized.length) return;
    const group = document.createElement("section");
    group.className = "category-group";
    const title = document.createElement("h3");
    title.textContent = categoryName;
    group.append(title);
    const cards = document.createElement("div");
    cards.className = "list-section";
    categorized.forEach((item) => {
      const card = document.createElement("article");
      card.className = "inventory-card";
      const heading = document.createElement("div");
      heading.className = "inventory-heading";
      const name = document.createElement("strong");
      name.textContent = item.name;
      const category = document.createElement("span");
      category.className = "item-category";
      category.textContent = item.category;
      heading.append(name, category);

      const fields = document.createElement("div");
      fields.className = "inventory-fields";
      const inputs = [
        ["quantity", "Quedan", "number", item.quantity],
        ["lowStockAt", "Avisar con", "number", item.lowStockAt],
        ["restockQuantity", "Comprar", "number", item.restockQuantity || 1],
        ["expiresAt", "Caducidad", "date", item.expiresAt || ""],
        ["purchasedAt", "Comprado el", "date", item.purchasedAt || ""],
      ].map(([field, label, type, value]) => {
        const wrapper = document.createElement("label");
        wrapper.textContent = label;
        const input = document.createElement("input");
        input.type = type;
        input.dataset.field = field;
        input.value = value ?? "";
        if (type === "number") {
          input.required = true;
          input.min = field === "restockQuantity" ? "1" : "0";
          input.max = "999";
        }
        wrapper.append(input);
        fields.append(wrapper);
        return input;
      });

      const actions = document.createElement("div");
      actions.className = "inventory-actions";
      const addButton = document.createElement("button");
      addButton.type = "button";
      addButton.className = "secondary-button";
      addButton.textContent = "Añadir a la estimación";
      addButton.addEventListener("click", () => {
        addToEstimate({
          name: item.name,
          category: item.category,
          quantity: Math.max(1, Number(item.restockQuantity) || 1),
          sourceId: item.id,
        }, `habitual-${item.id}`);
        saveBucket("estimate");
        render();
      });
      const saveButton = document.createElement("button");
      saveButton.type = "button";
      saveButton.className = "text-button";
      saveButton.textContent = "Guardar cambios";
      saveButton.addEventListener("click", () => {
        if (inputs.some((input) => !input.reportValidity())) return;
        const [quantity, lowStockAt, restockQuantity, expiresAt, purchasedAt] = inputs;
        updateEntry("habituals", item.id, {
          quantity: Number(quantity.value),
          lowStockAt: Number(lowStockAt.value),
          restockQuantity: Number(restockQuantity.value),
          expiresAt: expiresAt.value,
          purchasedAt: purchasedAt.value,
        });
      });
      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.className = "text-button danger-text";
      deleteButton.textContent = "Eliminar";
      deleteButton.addEventListener("click", () => removeEntry("habituals", item.id));
      actions.append(addButton, saveButton, deleteButton);
      card.append(heading, fields, actions);
      cards.append(card);
    });
    group.append(cards);
    habitualList.append(group);
  });
}

function renderOccasional() {
  occasionalList.replaceChildren();
  const products = entries("occasional");
  if (!products.length) emptyState(occasionalList, "Tu lista ocasional está vacía", "Guarda aquí productos que compras de vez en cuando.");

  products.forEach((item) => {
    const row = document.createElement("article");
    row.className = "catalog-row";
    const copy = document.createElement("div");
    copy.className = "item-copy";
    const name = document.createElement("strong");
    name.className = "item-name";
    name.textContent = item.name;
    const category = document.createElement("span");
    category.className = "item-category";
    category.textContent = item.category;
    copy.append(name, category);
    const addButton = document.createElement("button");
    addButton.type = "button";
    addButton.className = "secondary-button";
    addButton.textContent = "Añadir";
    addButton.addEventListener("click", () => {
      addToEstimate({ name: item.name, category: item.category, quantity: 1, sourceId: item.id });
      saveBucket("estimate");
      render();
    });
    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "text-button danger-text";
    deleteButton.textContent = "Eliminar";
    deleteButton.addEventListener("click", () => removeEntry("occasional", item.id));
    row.append(copy, addButton, deleteButton);
    occasionalList.append(row);
  });
}

function renderPicker() {
  const previous = occasionalPicker.value;
  occasionalPicker.replaceChildren();
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = entries("occasional").length ? "Elige un producto guardado…" : "Guarda productos en Ocasionales primero";
  occasionalPicker.append(placeholder);
  entries("occasional").forEach((item) => {
    const option = document.createElement("option");
    option.value = item.id;
    option.textContent = `${item.name} · ${item.category}`;
    occasionalPicker.append(option);
  });
  if (previous && state.occasional[previous]) occasionalPicker.value = previous;
}

function render() {
  renderShopping();
  renderHabituals();
  renderOccasional();
  renderAlerts();
  renderEstimate();
  renderPicker();
}

function switchView(view) {
  activeView = VIEWS.includes(view) ? view : "shopping";
  VIEWS.forEach((name) => {
    document.querySelector(`#${name}View`).hidden = name !== activeView;
    document.querySelector(`[data-view="${name}"]`).classList.toggle("active", name === activeView);
  });
}

function addShoppingItems() {
  const estimated = entries("estimate");
  if (!estimated.length) return;
  if (entries("shopping").length && !window.confirm("Se reemplazará la lista de compra actual. ¿Quieres continuar?")) return;
  state.shopping = Object.fromEntries(estimated.map((item) => {
    const id = createId();
    return [id, { id, name: item.name, category: item.category, quantity: item.quantity, completed: false }];
  }));
  saveBucket("shopping");
  switchView("shopping");
  render();
}

function setOfflineMode() {
  if (invalidInvitation) {
    setConnection("Enlace no válido", {
      title: "No se reconoce este enlace de invitación",
      text: "Pide a la otra persona el enlace completo para unirte a la lista compartida.",
    });
    return;
  }
  const configured = firebaseConfig && Object.values(firebaseConfig).every((value) => (
    typeof value === "string" && value.trim() && !value.includes("YOUR_")
  ));
  if (!configured) {
    setConnection("Solo este dispositivo", {
      title: "Sincronización todavía sin configurar",
      text: "La lista funciona en este dispositivo. Configura Firebase siguiendo la guía para compartirla entre móviles.",
    });
    return;
  }
  connectFirebase();
}

async function connectFirebase() {
  setConnection("Conectando…");
  try {
    const [appSdk, authSdk, dbSdk] = await Promise.all([
      import(`https://www.gstatic.com/firebasejs/${firebaseVersion}/firebase-app.js`),
      import(`https://www.gstatic.com/firebasejs/${firebaseVersion}/firebase-auth.js`),
      import(`https://www.gstatic.com/firebasejs/${firebaseVersion}/firebase-database.js`),
    ]);
    const app = appSdk.initializeApp(firebaseConfig);
    const auth = authSdk.getAuth(app);
    await authSdk.signInAnonymously(auth);
    database = dbSdk.getDatabase(app);
    databaseSdk = dbSdk;
    databasePath = `families/${roomId}`;
    databaseSdk.onValue(
      databaseSdk.ref(database, `${databasePath}`),
      (snapshot) => {
        if (!snapshot.exists()) {
          const localState = normalizeState(state);
          const hasLocalData = Object.values(localState).some((bucket) => Object.keys(bucket).length > 0);
          if (hasLocalData) {
            databaseSdk.set(databaseSdk.ref(database, databasePath), localState)
              .catch((error) => setConnection("Error de sincronización", {
                title: "No se pudo copiar la lista local a Firebase",
                text: error.message || "Comprueba las reglas y la conexión de la base de datos.",
              }));
            return;
          }
        }
        state = normalizeState(snapshot.val());
        persistLocalState();
        setConnection("Sincronizado");
        shareButton.disabled = false;
        render();
      },
      (error) => setConnection("Error de sincronización", {
        title: "Firebase rechazó el acceso",
        text: error.message || "Revisa las reglas de la base de datos y la autenticación anónima.",
      }),
    );
  } catch (error) {
    setConnection("Sin conexión", {
      title: "No se pudo conectar con Firebase",
      text: error.message || "Comprueba la configuración del proyecto y la conexión a internet.",
    });
  }
}

async function shareList() {
  if (!roomId || !database) return;
  const invitation = new URL(window.location.href);
  invitation.hash = roomId;
  try {
    if (!navigator.clipboard?.writeText) throw new Error("El navegador no permite copiar al portapapeles.");
    await navigator.clipboard.writeText(invitation.href);
    showNotice("Enlace copiado", "Envíalo a la otra persona; al abrirlo, verá y editará esta misma lista.");
  } catch (error) {
    window.prompt("Copia este enlace y compártelo:", invitation.href);
    showNotice("Comparte el enlace privado", error.message || "Copia el enlace para que la otra persona se una.");
  }
}

document.querySelector("#tabs").addEventListener("click", (event) => {
  const button = event.target.closest("[data-view]");
  if (button) switchView(button.dataset.view);
});

document.querySelector("#filters").addEventListener("click", (event) => {
  const button = event.target.closest("[data-filter]");
  if (!button) return;
  activeFilter = button.dataset.filter;
  document.querySelectorAll(".filter").forEach((filter) => filter.classList.toggle("active", filter === button));
  renderShopping();
});

document.querySelector("#habitualForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const values = new FormData(form);
  const id = createId();
  state.habituals[id] = {
    id,
    name: String(values.get("name")).trim(),
    category: String(values.get("category")),
    quantity: Number(values.get("quantity")),
    lowStockAt: Number(values.get("lowStockAt")),
    restockQuantity: Number(values.get("restockQuantity")),
    expiresAt: String(values.get("expiresAt") || ""),
    purchasedAt: String(values.get("purchasedAt") || ""),
  };
  saveBucket("habituals");
  form.reset();
  render();
});

document.querySelector("#occasionalForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const values = new FormData(form);
  const id = createId();
  state.occasional[id] = {
    id,
    name: String(values.get("name")).trim(),
    category: String(values.get("category")),
  };
  saveBucket("occasional");
  form.reset();
  render();
});

document.querySelector("#estimateForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const product = state.occasional[occasionalPicker.value];
  if (!product) return;
  const quantity = Number(new FormData(event.currentTarget).get("quantity"));
  addToEstimate({ name: product.name, category: product.category, quantity, sourceId: product.id });
  saveBucket("estimate");
  event.currentTarget.reset();
  render();
});

document.querySelector("#customEstimateForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const values = new FormData(form);
  const name = String(values.get("name")).trim();
  const category = "Otros";
  const productId = createId();
  state.occasional[productId] = { id: productId, name, category };
  const estimateId = createId();
  state.estimate[estimateId] = {
    id: estimateId,
    name,
    category,
    quantity: Number(values.get("quantity")),
    sourceId: productId,
  };
  saveBucket("occasional");
  saveBucket("estimate");
  form.reset();
  render();
});

document.querySelector("#addAlerts").addEventListener("click", () => {
  const products = entries("habituals").filter((item) => getAlerts().some((alert) => alert.id === item.id || alert.id === `${item.id}-expiry`));
  products.forEach((item) => {
    if (entries("estimate").some((entry) => entry.sourceId === item.id)) return;
    addToEstimate({
      name: item.name,
      category: item.category,
      quantity: Math.max(1, Number(item.restockQuantity) || 1),
      sourceId: item.id,
    }, `habitual-${item.id}`);
  });
  saveBucket("estimate");
  render();
});

document.querySelector("#startShopping").addEventListener("click", addShoppingItems);
document.querySelector("#clearCompleted").addEventListener("click", () => {
  state.shopping = Object.fromEntries(entries("shopping").filter((item) => !item.completed).map((item) => [item.id, item]));
  saveBucket("shopping");
  render();
});
shareButton.addEventListener("click", shareList);

setCategoryOptions();
document.querySelectorAll(".view").forEach((view) => {
  view.hidden = view.id !== "shoppingView";
});
render();
setOfflineMode();
