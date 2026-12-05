const express = require("express");
const cors = require("cors");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const LOW_STOCK_LIMIT = 5;

app.use(cors());
app.use(express.json());

// Serve the frontend too, so http://localhost:3000 opens the app
app.use(express.static(path.join(__dirname, "..", "frontend")));

// ---------- In-memory data ----------
let products = [
  { id: 1, name: "Rice 5kg", price: 1450, quantity: 20 },
  { id: 2, name: "Cooking Oil 1L", price: 520, quantity: 4 },
  { id: 3, name: "Sugar 1kg", price: 160, quantity: 2 },
  { id: 4, name: "Tea 190g", price: 480, quantity: 12 },
];
let nextId = 5;

// ---------- Response helpers ----------
function sendSuccess(res, data, meta = {}, status = 200) {
  return res.status(status).json({ success: true, data, meta });
}

function sendError(res, status, code, message) {
  return res.status(status).json({ success: false, error: { code, message } });
}

// ---------- Validation ----------
function validateProduct(body) {
  if (!body || typeof body !== "object") {
    return "Request body is required.";
  }
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const price = Number(body.price);
  const quantity = Number(body.quantity);

  if (!name) return "Name is required.";
  if (name.length > 100) return "Name must be 100 characters or less.";
  if (body.price === "" || body.price === null || !Number.isFinite(price) || price < 0) {
    return "Price must be a number 0 or more.";
  }
  if (body.quantity === "" || body.quantity === null || !Number.isInteger(quantity) || quantity < 0) {
    return "Quantity must be a whole number 0 or more.";
  }
  return null;
}

function parseId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// ---------- Routes ----------

// GET /api/products?search=rice&lowStockOnly=true
app.get("/api/products", (req, res) => {
  const search = String(req.query.search || "").trim().toLowerCase();
  const lowStockOnly = req.query.lowStockOnly === "true";

  // Single pass: both filters are checked together in one loop
  const result = products.filter((p) => {
    if (lowStockOnly && p.quantity > LOW_STOCK_LIMIT) return false;
    if (search && !p.name.toLowerCase().includes(search)) return false;
    return true;
  });

  sendSuccess(res, result, {
    total: products.length,
    count: result.length,
    lowStockLimit: LOW_STOCK_LIMIT,
  });
});

// POST /api/products
app.post("/api/products", (req, res) => {
  const problem = validateProduct(req.body);
  if (problem) return sendError(res, 400, "VALIDATION_ERROR", problem);

  const product = {
    id: nextId++,
    name: req.body.name.trim(),
    price: Number(req.body.price),
    quantity: Number(req.body.quantity),
  };
  products.push(product);
  sendSuccess(res, product, {}, 201);
});

// PUT /api/products/:id
app.put("/api/products/:id", (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) return sendError(res, 400, "INVALID_ID", "Product id must be a positive number.");

  const index = products.findIndex((p) => p.id === id);
  if (index === -1) return sendError(res, 404, "NOT_FOUND", "Product not found.");

  const problem = validateProduct(req.body);
  if (problem) return sendError(res, 400, "VALIDATION_ERROR", problem);

  products[index] = {
    id,
    name: req.body.name.trim(),
    price: Number(req.body.price),
    quantity: Number(req.body.quantity),
  };
  sendSuccess(res, products[index]);
});

// DELETE /api/products/:id
app.delete("/api/products/:id", (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) return sendError(res, 400, "INVALID_ID", "Product id must be a positive number.");

  const index = products.findIndex((p) => p.id === id);
  if (index === -1) return sendError(res, 404, "NOT_FOUND", "Product not found.");

  const [removed] = products.splice(index, 1);
  sendSuccess(res, removed);
});

// ---------- Error handling ----------

// Unknown /api route -> 404
app.use("/api", (req, res) => {
  sendError(res, 404, "NOT_FOUND", "API route not found.");
});

// Bad JSON and any other error
app.use((err, req, res, next) => {
  if (err.type === "entity.parse.failed") {
    return sendError(res, 400, "INVALID_JSON", "Request body is not valid JSON.");
  }
  console.error(err);
  sendError(res, 500, "SERVER_ERROR", "Something went wrong on the server.");
});

app.listen(PORT, () => {
  console.log(`InventoryHub running at http://localhost:${PORT}`);
});
