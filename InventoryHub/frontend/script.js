// Change this only if your backend runs on a different port
const API_URL = "http://localhost:3000/api/products";
const LOW_STOCK_LIMIT = 5;

// ---------- Page elements ----------
const form = document.getElementById("productForm");
const formTitle = document.getElementById("formTitle");
const idInput = document.getElementById("productId");
const nameInput = document.getElementById("name");
const priceInput = document.getElementById("price");
const quantityInput = document.getElementById("quantity");
const saveBtn = document.getElementById("saveBtn");
const cancelBtn = document.getElementById("cancelBtn");
const searchInput = document.getElementById("searchInput");
const lowStockCheckbox = document.getElementById("lowStockOnly");
const productList = document.getElementById("productList");
const countInfo = document.getElementById("countInfo");
const messageBox = document.getElementById("message");

let currentProducts = [];
let currentController = null; // used to cancel outdated requests
let messageTimer = null;

// ---------- Helpers ----------

// Escape HTML so product names can never inject code (XSS protection)
function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Debounce: wait until the user stops typing before running the function
function debounce(fn, delay) {
  let timer;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), delay);
  };
}

function showMessage(text, type) {
  messageBox.textContent = text; // textContent is safe, no HTML is parsed
  messageBox.className = "message " + type;
  clearTimeout(messageTimer);
  messageTimer = setTimeout(() => {
    messageBox.className = "message hidden";
  }, 4000);
}

// Calls the API and returns the parsed JSON.
// Throws an Error with a readable message if the request fails.
async function apiRequest(url, options = {}) {
  let response;
  try {
    response = await fetch(url, {
      headers: { "Content-Type": "application/json" },
      ...options,
    });
  } catch (err) {
    if (err.name === "AbortError") throw err; // cancelled on purpose
    throw new Error("Cannot reach the server. Is the backend running?");
  }

  let json;
  try {
    json = await response.json();
  } catch (err) {
    throw new Error("Server sent an unreadable response.");
  }

  if (!json.success) {
    const message = json.error && json.error.message ? json.error.message : "Request failed.";
    throw new Error(message);
  }
  return json;
}

// ---------- Load and show products ----------
async function loadProducts() {
  // Cancel the previous request if it is still running
  if (currentController) currentController.abort();
  currentController = new AbortController();
  const controller = currentController;

  const params = new URLSearchParams();
  const search = searchInput.value.trim();
  if (search) params.set("search", search);
  if (lowStockCheckbox.checked) params.set("lowStockOnly", "true");

  try {
    const result = await apiRequest(API_URL + "?" + params.toString(), {
      signal: controller.signal,
    });
    currentProducts = result.data;
    renderProducts(result.data, result.meta);
  } catch (err) {
    if (err.name === "AbortError") return; // an newer request replaced this one
    showMessage(err.message, "error");
  }
}

function renderProducts(products, meta) {
  if (products.length === 0) {
    productList.innerHTML = '<tr><td colspan="4" class="empty">No products found.</td></tr>';
  } else {
    productList.innerHTML = products
      .map((p) => {
        const isLow = p.quantity <= LOW_STOCK_LIMIT;
        return `
          <tr>
            <td>${escapeHtml(p.name)}${isLow ? '<span class="badge">Low stock</span>' : ""}</td>
            <td>${escapeHtml(Number(p.price).toLocaleString())}</td>
            <td class="${isLow ? "low" : ""}">${escapeHtml(p.quantity)}</td>
            <td>
              <button class="btn small" data-action="edit" data-id="${escapeHtml(p.id)}">Edit</button>
              <button class="btn small danger" data-action="delete" data-id="${escapeHtml(p.id)}">Delete</button>
            </td>
          </tr>`;
      })
      .join("");
  }
  countInfo.textContent = `Showing ${meta.count} of ${meta.total} products`;
}

// ---------- Add / update ----------
function resetForm() {
  form.reset();
  idInput.value = "";
  formTitle.textContent = "Add Product";
  saveBtn.textContent = "Add Product";
  cancelBtn.classList.add("hidden");
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const payload = {
    name: nameInput.value.trim(),
    price: priceInput.value,
    quantity: quantityInput.value,
  };

  // Quick check in the browser (the server checks again)
  if (!payload.name) return showMessage("Please enter a product name.", "error");
  if (payload.price === "" || Number(payload.price) < 0) return showMessage("Please enter a valid price.", "error");
  if (payload.quantity === "" || !Number.isInteger(Number(payload.quantity)) || Number(payload.quantity) < 0) {
    return showMessage("Quantity must be a whole number 0 or more.", "error");
  }

  const editingId = idInput.value;
  const url = editingId ? `${API_URL}/${editingId}` : API_URL;
  const method = editingId ? "PUT" : "POST";

  saveBtn.disabled = true;
  try {
    await apiRequest(url, { method, body: JSON.stringify(payload) });
    showMessage(editingId ? "Product updated." : "Product added.", "success");
    resetForm();
    loadProducts();
  } catch (err) {
    showMessage(err.message, "error");
  } finally {
    saveBtn.disabled = false;
  }
});

cancelBtn.addEventListener("click", resetForm);

// ---------- Edit / delete buttons (one listener for the whole table) ----------
productList.addEventListener("click", async (event) => {
  const button = event.target.closest("button");
  if (!button) return;

  const id = button.dataset.id;
  const action = button.dataset.action;

  if (action === "edit") {
    const product = currentProducts.find((p) => String(p.id) === id);
    if (!product) return;
    idInput.value = product.id;
    nameInput.value = product.name;
    priceInput.value = product.price;
    quantityInput.value = product.quantity;
    formTitle.textContent = "Edit Product";
    saveBtn.textContent = "Save Changes";
    cancelBtn.classList.remove("hidden");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  if (action === "delete") {
    if (!confirm("Delete this product?")) return;
    try {
      await apiRequest(`${API_URL}/${id}`, { method: "DELETE" });
      showMessage("Product deleted.", "success");
      if (idInput.value === id) resetForm();
      loadProducts();
    } catch (err) {
      showMessage(err.message, "error");
    }
  }
});

// ---------- Search and filter ----------
searchInput.addEventListener("input", debounce(loadProducts, 250));
lowStockCheckbox.addEventListener("change", loadProducts);

// ---------- Start ----------
loadProducts();
