const express = require("express");
const app = express();
const mysql = require("mysql");
const port = process.env.PORT || 3002;
const bodyParser = require("body-parser");
const fs = require("fs");
const path = require("path");
const multer = require("multer");
const cors = require("cors"
);

app.use(cors());
app.use(bodyParser.json({ limit: "10mb" }));
app.use(bodyParser.urlencoded({ extended: false }));
app.use(express.static("public"));

app.use("/upload", express.static(path.join(__dirname, "upload")));
app.use("/upload", express.static(path.join(__dirname, "..", "upload")));

app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Allow-Credentials", true);
  next();
});

// ================= DATABASE POOL =================
const connection = mysql.createPool({
  host: "66.116.235.37",
  user: "mahilamediplex_website_user",
  password: "vz}@z2*+M{3g",
  database: "mahilamediplex_website_db",
  timezone: "Asia/Kolkata",
  connectionLimit: 25,
  waitForConnections: true,
  queueLimit: 0,
  charset: "utf8mb4",
});

connection.getConnection((err, conn) => {
  if (err) console.error("❌ MySQL connection failed:", err.message);
  else {
    console.log("✅ Connected to MySQL pool");
    conn.release();
  }
});

// Promise helper
function dbQuery(sql, values = []) {
  return new Promise((resolve, reject) => {
    connection.query(sql, values, (err, results) => {
      if (err) return reject(err);
      resolve(results);
    });
  });
}

function getCurrentDateTime() {
  const d = new Date();
  const p = (n) => ("0" + n).slice(-2);
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

// ================= FILE UPLOAD =================
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const imgName = req.query.imgName;
    if (!imgName) return cb(new Error("imgName query parameter is required"), null);

    let uploadPath;
    if (imgName == "aadhaarFront") uploadPath = path.join(__dirname, "..", "upload", "aadhaar", "front");
    else if (imgName == "aadhaarBack") uploadPath = path.join(__dirname, "..", "upload", "aadhaar", "back");
    else if (imgName == "photo") uploadPath = path.join(__dirname, "..", "upload", "photo");
    else if (imgName == "slip") uploadPath = path.join(__dirname, "..", "upload", "slip");
    else uploadPath = path.join(__dirname, "..", "upload", imgName);

    if (!fs.existsSync(uploadPath)) fs.mkdirSync(uploadPath, { recursive: true });
    cb(null, uploadPath);
  },
  filename: (req, file, cb) => cb(null, file.originalname),
});

const upload = multer({
  storage: storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: function (req, file, cb) {
    const allowedTypes = /jpeg|jpg|png/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    if (extname && mimetype) return cb(null, true);
    cb(new Error("Only images are allowed"), false);
  },
});

app.post("/mediplex/uploadImage", upload.single("image"), (req, res) => {
  const imgName = req.query.imgName;
  if (!req.file) return res.status(400).send("No files were uploaded.");

  const base = `${req.protocol}://${req.get("X-Forwarded-Host") || req.get("host")}`;
  let imageUrl;
  if (imgName == "aadhaarFront") imageUrl = `${base}/upload/aadhaar/front/${req.file.filename}`;
  else if (imgName == "aadhaarBack") imageUrl = `${base}/upload/aadhaar/back/${req.file.filename}`;
  else imageUrl = `${base}/upload/${imgName}/${req.file.filename}`;

  console.log(imageUrl);
  return res.status(200).send({
    message: "File uploaded successfully.",
    imageUrl: imageUrl,
    imageName: req.file.filename,
  });
});

app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) return res.status(500).json({ message: err.message });
  if (err) return res.status(500).json({ message: err.message });
  next();
});

// ================= AUTH / USER =================
app.post("/mediplex/register", async (req, res) => {
  try {
    const cdate_time = getCurrentDateTime();
    const { name, mobile, password } = req.body.data;
    const client_id = `EMM${Math.floor(1000 + Math.random() * 9000)}`;

    const existing = await dbQuery("SELECT mobile FROM user_register_account WHERE mobile = ? LIMIT 1", [mobile]);
    if (existing.length > 0) return res.status(409).json({ message: "User already exists" });

    const result = await dbQuery(
      `INSERT INTO user_register_account (client_id, client_entry_name, mobile, client_entry_code, user_type, created_at, status)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [client_id, name, mobile, password, "user App", cdate_time, "Active"]
    );

    const insertedRow = await dbQuery("SELECT * FROM user_register_account WHERE id = ? LIMIT 1", [result.insertId]);
    console.log("User registered successfully:", insertedRow[0]);

    res.status(201).json({ message: "User registered successfully", user: insertedRow[0] });
  } catch (err) {
    console.error("register error:", err);
    res.status(500).json({ error: "Failed to register" });
  }
});

app.get("/mediplex/userlogin", async (req, res) => {
  try {
    const { mobile, password } = req.query;
    const rows = await dbQuery(
      "SELECT * FROM user_register_account WHERE mobile = ? AND client_entry_code = ? LIMIT 1",
      [mobile, password]
    );
    if (rows.length > 0) return res.status(200).json(rows[0]);
    res.status(404).json({ message: "User not found" });
  } catch (err) {
    console.error("login error:", err);
    res.status(500).json({ error: "Failed to login" });
  }
});

app.get("/mediplex/verify", async (req, res) => {
  try {
    const { client_id } = req.query;
    const rows = await dbQuery("SELECT COUNT(*) AS count FROM user_register_account WHERE client_id = ?", [client_id]);
    if (rows[0].count === 0) return res.status(404).send(null);
    res.status(200).json(rows);
  } catch (err) {
    res.status(500).send("ClientId not found");
  }
});

app.get("/mediplex/clientDetails", async (req, res) => {
  try {
    const { client_id } = req.query;
    const rows = await dbQuery("SELECT * FROM user_register_account WHERE client_id = ? LIMIT 1", [client_id]);
    if (rows.length === 0) return res.status(404).send(null);
    res.status(200).json(rows);
  } catch (err) {
    res.status(500).send("ClientId not found");
  }
});

app.post("/mediplex/updateProfile", async (req, res) => {
  try {
    const cdate_time = getCurrentDateTime();
    const { first_name, m_address, m_mobile, m_email, photo, client_id } = req.body;

    await dbQuery(
      `UPDATE user_register_account
       SET client_entry_name = ?, address = ?, mobile = ?, email = ?, image = ?, updated_at = ?
       WHERE client_id = ?`,
      [first_name, m_address, m_mobile, m_email, photo, cdate_time, client_id]
    );
    res.send("Profile updated successfully");
  } catch (err) {
    console.error("updateProfile error:", err);
    res.status(500).send("Error updating profile");
  }
});

app.post("/mediplex/change-password", async (req, res) => {
  try {
    const { client_id, newPassword, oldPassword } = req.body;
    const result = await dbQuery(
      "UPDATE user_register_account SET client_entry_code = ? WHERE client_id = ? AND client_entry_code = ?",
      [newPassword, client_id, oldPassword]
    );
    if (result.affectedRows === 0)
      return res.status(404).send("No matching records found or incorrect current password");
    res.status(200).send("Password changed successfully");
  } catch (err) {
    console.error("change-password error:", err);
    res.status(500).send("Error changing password");
  }
});

// ================= SHOPS =================
app.get("/mediplex/allShops", async (req, res) => {
  try {
    const rows = await dbQuery(`
      SELECT cpp.client_id, cpp.m_name, cpp.first_name, cpp.last_name, cpp.m_mobile,
             cpp.business_name, cpp.business_type, cpa.business_approval
      FROM client_profile_personal cpp
      JOIN client_profile_account cpa ON cpp.client_id = cpa.client_id
      WHERE cpp.business_type = 'Business' AND cpa.business_approval = '1'
    `);
    res.json(rows);
  } catch (err) {
    console.error("allShops error:", err);
    res.status(500).send("An error occurred while fetching shops.");
  }
});

app.get("/mediplex/defaultShops", async (req, res) => {
  try {
    const rows = await dbQuery(`
      SELECT cpp.client_id, cpp.m_name, cpp.first_name, cpp.last_name,
             cpp.business_name, cpp.business_type, cpa.business_approval
      FROM client_profile_personal cpp
      JOIN client_profile_account cpa ON cpp.client_id = cpa.client_id
      WHERE cpp.business_type = 'Business' AND cpa.default_shop = '1'
    `);
    res.json(rows);
  } catch (err) {
    console.error("defaultShops error:", err);
    res.status(500).send("An error occurred while fetching shops.");
  }
});

// ================= PRODUCTS =================
app.get("/mediplex/getProductId", async (req, res) => {
  try {
    const { client_id } = req.query;
    const rows = await dbQuery(
      "SELECT DISTINCT pid FROM manage_lmc_order_details WHERE cby = ? AND status = 3",
      [client_id]
    );
    res.json(rows);
  } catch (err) {
    console.error("getProductId error:", err);
    res.status(500).send("An error occurred while fetching products.");
  }
});

app.get("/mediplex/products", async (req, res) => {
  try {
    const { product_id } = req.query;
    const rows = await dbQuery(
      `SELECT ms.id, ms.sale_id, ms.barcode, ms.batch_no, ms.pcode, ms.mrp, ms.price,
              ms.todays_offer, ms.best_selling, ms.cart_limit, ms.stock_status,
              ms.first_purchase, ms.prescription, ms.pincode, ms.image AS sale_image,
              ms.main_product, mp.name, mp.category, mp.sub_category, mp.sub_sub_category,
              mp.brand, mp.details, mc.name AS category_name, mb.name AS brand_name,
              mp.image AS product_image
       FROM master_sale ms
       JOIN master_product mp ON ms.pcode = mp.pcode
       JOIN manage_category mc ON mp.category = mc.cat_id
       JOIN manage_brand mb ON mp.brand = mb.brand_id
       WHERE ms.sale_id = ?`,
      [product_id]
    );
    res.json(rows);
  } catch (err) {
    console.error("products error:", err);
    res.status(500).send("An error occurred while fetching products.");
  }
});

app.get("/mediplex/allProducts", async (req, res) => {
  try {
    const { client_id } = req.query;
    if (!client_id) return res.status(400).json({ error: "client_id is required" });

    const rows = await dbQuery(
      `SELECT DISTINCT
         ms.id, ms.sale_id, ms.barcode, ms.batch_no, ms.pcode, ms.mrp, ms.price,
         ms.todays_offer, ms.best_selling, ms.cart_limit, ms.stock_status, ms.prescription,
         ms.first_purchase, ms.pincode, ms.image AS sale_image, ms.main_product,
         mp.name, mp.category, mp.sub_category, mp.sub_sub_category, mp.brand, mp.details,
         mb.name AS brand_name, mp.image AS product_image
       FROM master_sale ms
       JOIN manage_lmc_order_details lod ON ms.sale_id = lod.pid
       JOIN master_product mp ON ms.pcode = mp.pcode
       JOIN manage_brand mb ON mp.brand = mb.brand_id
       WHERE lod.cby = ? AND lod.status = 3`,
      [client_id]
    );
    res.json(rows);
  } catch (err) {
    console.error("allProducts error:", err);
    res.status(500).json({ error: "Database query failed." });
  }
});

app.get("/mediplex/categoryProducts", async (req, res) => {
  try {
    const { category, client_id } = req.query;
    if (!client_id) return res.status(400).json({ error: "client_id is required" });
    if (!category) return res.status(400).json({ error: "category is required" });

    const rows = await dbQuery(
      `SELECT DISTINCT
         ms.id, ms.sale_id, ms.barcode, ms.batch_no, ms.pcode, ms.mrp, ms.price,
         ms.todays_offer, ms.best_selling, ms.cart_limit, ms.stock_status,
         ms.first_purchase, ms.prescription, ms.pincode, ms.image AS sale_image,
         ms.main_product, mp.name, mp.brand, mp.details,
         mb.name AS brand_name, mp.image AS product_image
       FROM master_sale ms
       JOIN manage_lmc_order_details lod ON ms.sale_id = lod.pid
       JOIN master_product mp ON ms.pcode = mp.pcode
       JOIN manage_brand mb ON mp.brand = mb.brand_id
       WHERE lod.cby = ? AND lod.status = 3 AND mp.category = ?`,
      [client_id, category]
    );
    res.json(rows);
  } catch (err) {
    console.error("categoryProducts error:", err);
    res.status(500).json({ error: "Database query failed." });
  }
});

app.get("/mediplex/searchProducts", async (req, res) => {
  try {
    let { search, client_id } = req.query;
    if (!client_id || client_id.trim() === "")
      return res.status(400).json({ error: "client_id is required" });

    const term = search && search.trim() !== "" ? search.trim().toLowerCase() : null;

    let sql = `
      SELECT DISTINCT
        ms.id, ms.sale_id, ms.barcode, ms.batch_no, ms.pcode, ms.mrp, ms.price,
        ms.todays_offer, ms.best_selling, ms.cart_limit, ms.stock_status, ms.prescription,
        ms.first_purchase, ms.pincode, ms.image AS sale_image, ms.main_product,
        mp.name AS product_name, mp.name, mp.category, mp.sub_category, mp.sub_sub_category,
        mp.brand, mp.details, mb.name AS brand_name, mp.image AS product_image
      FROM master_sale ms
      JOIN manage_lmc_order_details lod ON ms.sale_id = lod.pid
      JOIN master_product mp ON ms.pcode = mp.pcode
      JOIN manage_brand mb ON mp.brand = mb.brand_id
      WHERE lod.cby = ? AND lod.status = 3`;
    const values = [client_id];

    if (term) {
      sql += ` AND LOWER(mp.name) LIKE ?`;
      values.push(`%${term}%`);
    }

    const rows = await dbQuery(sql, values);
    res.json(rows);
  } catch (err) {
    console.error("searchProducts error:", err);
    res.status(500).json({ error: "Database query failed." });
  }
});

app.get("/mediplex/allCategory", async (req, res) => {
  try {
    const rows = await dbQuery("SELECT DISTINCT cat_id, name FROM manage_category");
    res.send(rows);
  } catch (err) {
    console.error("allCategory error:", err);
    res.status(500).send([]);
  }
});

app.get("/mediplex/minimumOrder", async (req, res) => {
  try {
    const rows = await dbQuery("SELECT minimum_order FROM website_data LIMIT 1");
    res.send(rows);
  } catch (err) {
    console.error("minimumOrder error:", err);
    res.status(500).send([]);
  }
});

// ================= ORDERS =================
app.post("/mediplex/orderDetails", async (req, res) => {
  try {
    const cdate_time = getCurrentDateTime();
    const { uid, order_id, lmc_id, wallet_type, shoppingWallet, mainWallet,
            cby, payment_type, location, address, coupon_code, coupon_value } = req.body;

    const result = await dbQuery(
      `INSERT INTO user_orders
        (uid, order_id, lmc_id, wallet_type, shopping_wallet_used, main_wallet_used,
         cby, payment_type, cdate, status, location, address, coupon_code, coupon_value)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [uid, order_id, lmc_id, wallet_type, shoppingWallet, mainWallet,
       uid, payment_type, cdate_time, "1", location, address, coupon_code, coupon_value]
    );
    res.status(201).json({ message: "Data inserted successfully", insertId: result.insertId });
  } catch (err) {
    console.error("orderDetails error:", err);
    res.status(500).json({ error: "Failed to insert data" });
  }
});

app.get("/mediplex/getNextOrderId", async (req, res) => {
  try {
    const rows = await dbQuery(
      "SELECT MAX(order_id) as last_order_id FROM user_orders WHERE order_id LIKE 'ORD%'"
    );
    let nextOrderId = "ORD1001";
    if (rows[0].last_order_id) {
      const n = parseInt(rows[0].last_order_id.replace("ORD", ""), 10);
      if (!isNaN(n)) nextOrderId = `ORD${n + 1}`;
    }
    console.log("Generated Order ID:", nextOrderId);
    res.json({ order_id: nextOrderId });
  } catch (err) {
    console.error("getNextOrderId error:", err);
    res.status(500).json({ error: "Failed to generate order ID" });
  }
});

app.post("/mediplex/orderProductDetails", async (req, res) => {
  try {
    const cdate_time = getCurrentDateTime();
    const { uid, order_id, pid, qty, barcode, cby, image, mrp, offer_price } = req.body;

    const result = await dbQuery(
      `INSERT INTO user_orders_details
        (uid, order_id, pid, mrp, offer_price, qty, barcode, cby, prescription, cdate, status)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      [uid, order_id, pid, mrp, offer_price, qty, barcode, uid, image, cdate_time, "1"]
    );
    res.status(201).json({ message: "Data inserted successfully", insertId: result.insertId });
  } catch (err) {
    console.error("orderProductDetails error:", err);
    res.status(500).json({ error: "Failed to insert data" });
  }
});

app.get("/mediplex/allProductOrders", async (req, res) => {
  try {
    const { uid } = req.query;
    if (!uid) return res.status(400).send({ error: "User ID (uid) is required" });

    const rows = await dbQuery(
      `SELECT mts.uid, mts.cdate, mts.status, mts.location, mts.delivery_date,
              mts.delivery_status, mts.address, mts.order_id, mts.payment_type,
              mts.coupon_code, mts.coupon_value, mts.expected_delivery_date,
              cpp.business_name, mts.confirmed_date, mts.processing_date, mts.delivered_date
       FROM user_orders mts
       JOIN client_profile_personal cpp ON mts.lmc_id = cpp.client_id
       WHERE mts.uid = ?
       ORDER BY mts.id DESC`,
      [uid]
    );
    res.status(200).send(rows);
  } catch (err) {
    console.error("allProductOrders error:", err);
    res.status(500).send({ error: "Database query failed" });
  }
});

app.get("/mediplex/allProductDetails", async (req, res) => {
  try {
    const { uid, order_id } = req.query;
    const rows = await dbQuery(
      `SELECT uod.id, uod.order_id, uod.uid, uod.pid, uod.qty, uod.mrp, uod.offer_price,
              uod.prescription, uod.barcode, uod.batch_details, uod.status, uod.cby, uod.cdate,
              ms.price, mp.name, mp.image
       FROM user_orders_details uod
       JOIN master_sale ms ON uod.pid = ms.sale_id
       JOIN master_product mp ON ms.pcode = mp.pcode
       WHERE uod.uid = ? AND uod.order_id = ?
       ORDER BY uod.id DESC`,
      [uid, order_id]
    );
    res.status(200).send(rows);
  } catch (err) {
    console.error("allProductDetails error:", err);
    res.status(500).send({ error: "Database query failed" });
  }
});

app.post("/mediplex/createOrder", async (req, res) => {
  try {
    const { uid } = req.body;
    const result = await dbQuery("INSERT INTO user_orders (uid) VALUES (?)", [uid]);
    const autoId = result.insertId;
    const orderId = `ORD${String(autoId).padStart(4, "0")}`;
    await dbQuery("UPDATE user_orders SET order_id = ? WHERE id = ?", [orderId, autoId]);
    res.json({ order_id: orderId });
  } catch (err) {
    console.error("createOrder error:", err);
    res.status(500).json({ error: "Order creation failed" });
  }
});

app.post("/mediplex/updateOrderDetails", async (req, res) => {
  try {
    const cdate_time = getCurrentDateTime();
    const { user_id, order_id } = req.body;
    if (!user_id || !order_id)
      return res.status(400).json({ error: "Missing required fields: user_id or order_id" });

    const result = await dbQuery(
      "UPDATE user_orders SET status = 2, cdate = ? WHERE uid = ? AND order_id = ?",
      [cdate_time, user_id, order_id]
    );
    if (result.affectedRows === 0)
      return res.status(404).json({ error: "Order not found or already updated" });
    res.status(200).json({ message: "Order updated successfully", affectedRows: result.affectedRows });
  } catch (err) {
    console.error("updateOrderDetails error:", err);
    res.status(500).json({ error: "Failed to update order status" });
  }
});

app.post("/mediplex/updateOrderStatus", async (req, res) => {
  try {
    const { order_id, status, uid } = req.body;
    const cdate_time = getCurrentDateTime();

    if (!order_id || !status || !uid)
      return res.status(400).json({ success: false, error: "Missing required fields: order_id, status, uid" });

    const s = parseInt(status, 10);
    if (![2, 3, 4].includes(s))
      return res.status(400).json({ success: false, error: "Invalid status. Must be 2, 3, or 4" });

    const dateCol = s === 2 ? "confirmed_date" : s === 3 ? "processing_date" : "delivered_date";

    const upd = await dbQuery(
      `UPDATE user_orders SET status = ?, ${dateCol} = ? WHERE order_id = ? AND uid = ?`,
      [s, cdate_time, order_id, uid]
    );
    if (upd.affectedRows === 0)
      return res.status(404).json({ success: false, error: "Order not found for this user" });

    const rows = await dbQuery(
      `SELECT order_id, status, confirmed_date, processing_date, delivered_date
       FROM user_orders WHERE order_id = ? AND uid = ?`,
      [order_id, uid]
    );

    res.status(200).json({
      success: true,
      message: "Order status updated successfully",
      status: s,
      date: cdate_time,
      data: rows[0] || null,
    });
  } catch (err) {
    console.error("updateOrderStatus error:", err);
    res.status(500).json({ success: false, error: "Database update failed: " + err.message });
  }
});

// ================= CANCEL ORDER =================
app.post("/mediplex/cancelOrder", async (req, res) => {
  try {
    const cdate_time = getCurrentDateTime();
    const { user_id, order_id, pid, price, type } = req.body;

    const rows = await dbQuery(
      `SELECT main_wallet_used, shopping_wallet_used, payment_type
       FROM user_orders WHERE uid = ? AND order_id = ? LIMIT 1`,
      [user_id, order_id]
    );
    if (rows.length === 0)
      return res.status(404).json({ error: "No order found for this uid and order_id" });

    const { payment_type } = rows[0];

    await dbQuery(
      `UPDATE user_orders_details
       SET status = 2, cdate = ?, type = ?
       WHERE uid = ? AND order_id = ? AND pid = ?`,
      [cdate_time, type, user_id, order_id, pid]
    );

    if (String(payment_type).toLowerCase() === "cash") {
      return res.status(200).json({
        message: "Order canceled successfully. No wallet updates required for cash payment.",
      });
    }

    const upd = await dbQuery(
      `UPDATE user_register_account
       SET shopping_wallet = shopping_wallet + ?, updated_at = ?
       WHERE client_id = ?`,
      [price, cdate_time, user_id]
    );
    if (upd.affectedRows === 0)
      return res.status(404).json({ error: "No client profile found for the given client_id" });

    const w = await dbQuery(
      "SELECT mani_wallet, shopping_wallet FROM user_register_account WHERE client_id = ?",
      [user_id]
    );
    res.status(200).json({
      message: "Order canceled and wallet values added successfully",
      added_main_wallet: w[0].mani_wallet,
      added_shopping_wallet: w[0].shopping_wallet,
    });
  } catch (err) {
    console.error("cancelOrder error:", err);
    res.status(500).json({ error: "Failed to cancel order" });
  }
});

// ================= WALLET =================
app.get("/mediplex/updateMainWallet", async (req, res) => {
  try {
    const { newBalance, client_id } = req.query;
    await dbQuery("UPDATE user_register_account SET mani_wallet = ? WHERE client_id = ?", [newBalance, client_id]);
    const rows = await dbQuery("SELECT * FROM user_register_account WHERE client_id = ? LIMIT 1", [client_id]);
    res.json(rows[0]);
  } catch (err) {
    console.error("updateMainWallet error:", err);
    res.status(500).send("An error occurred while updating the wallet.");
  }
});

app.get("/mediplex/updateShoppingWallet", async (req, res) => {
  try {
    const { newBalance, client_id } = req.query;
    await dbQuery("UPDATE user_register_account SET shopping_wallet = ? WHERE client_id = ?", [newBalance, client_id]);
    const rows = await dbQuery("SELECT * FROM user_register_account WHERE client_id = ? LIMIT 1", [client_id]);
    res.json(rows[0]);
  } catch (err) {
    console.error("updateShoppingWallet error:", err);
    res.status(500).send("An error occurred while updating the wallet.");
  }
});

app.get("/mediplex/wallet_amt", async (req, res) => {
  try {
    const { client_id } = req.query;
    const rows = await dbQuery(
      "SELECT mani_wallet, shopping_wallet FROM user_register_account WHERE client_id = ? LIMIT 1",
      [client_id]
    );
    res.json(rows);
  } catch (err) {
    console.error("wallet_amt error:", err);
    res.status(500).send("An error occurred while fetching the data.");
  }
});

app.post("/mediplex/addWithdrawDetails", async (req, res) => {
  try {
    const cdate_time = getCurrentDateTime();
    const { user_id, total } = req.body;
    const result = await dbQuery(
      "INSERT INTO user_payment_history (user_id, total, cdate, status) VALUES (?,?,?,?)",
      [user_id, total, cdate_time, "9"]
    );
    res.status(200).json({ message: "Inserted successfully", result });
  } catch (err) {
    console.error("addWithdrawDetails error:", err);
    res.status(500).send("An error occurred while inserting data.");
  }
});

app.get("/mediplex/getWithdrawData", async (req, res) => {
  try {
    const { client_id } = req.query;
    const rows = await dbQuery(
      "SELECT * FROM user_payment_history WHERE user_id = ? ORDER BY id DESC",
      [client_id]
    );
    res.status(200).json(rows);
  } catch (err) {
    console.error("getWithdrawData error:", err);
    res.status(500).send("An error occurred while fetching the data.");
  }
});

// ================= WALLET LOG =================
app.post("/mediplex/shopping-wallet-log", async (req, res) => {
  try {
    const cdate = getCurrentDateTime();
    const { order_id, product_id, shopping_wallet, user_id, reason, status } = req.body.params;
    const result = await dbQuery(
      "INSERT INTO shopping_wallet_log (order_id, product_id, shopping_wallet, cdate, user_id, reason, status) VALUES (?,?,?,?,?,?,?)",
      [order_id, product_id, shopping_wallet, cdate, user_id, reason, status]
    );
    res.json({ success: true, message: "Data inserted successfully", insertId: result.insertId });
  } catch (err) {
    console.error("shopping-wallet-log error:", err);
    res.status(500).json({ error: "Database insertion failed" });
  }
});

app.get("/mediplex/shoppingWalletDetails", async (req, res) => {
  try {
    const { client_id } = req.query;
    let rows;
    if (client_id) {
      rows = await dbQuery(
        "SELECT * FROM shopping_wallet_log WHERE user_id = ? ORDER BY id DESC LIMIT 500",
        [client_id]
      );
    } else {
      rows = await dbQuery("SELECT * FROM shopping_wallet_log ORDER BY id DESC LIMIT 500");
    }
    res.json(rows);
  } catch (err) {
    console.error("shoppingWalletDetails error:", err);
    res.status(500).json({ error: "Database query failed" });
  }
});

// ================= FUND REQUEST =================
app.post("/mediplex/fund-request", async (req, res) => {
  try {
    const { name, mobile_no, client_id, user_id, slip, paid_amt, txt_no, package } = req.body;
    const cdate = getCurrentDateTime();
    const result = await dbQuery(
      `INSERT INTO client_fund_request
        (pay_type_id, name, mobile_no, client_id, user_id, slip, paid_amt, created_at, txt_no, package)
       VALUES (0,?,?,?,?,?,?,?,?,?)`,
      [name, mobile_no, client_id, user_id, slip, paid_amt, cdate, txt_no, package]
    );
    res.status(200).json({ message: "Data inserted successfully", insertId: result.insertId });
  } catch (err) {
    console.error("fund-request error:", err);
    res.status(500).json({ error: "Database error" });
  }
});

app.get("/mediplex/fund-request-status", async (req, res) => {
  try {
    const { client_id } = req.query;
    const rows = await dbQuery(
      "SELECT req_id, pay_type_id, name, mobile_no, client_id, user_id, user_type, slip, paid_amt, status, created_at, txt_no, package, remarks FROM client_fund_request WHERE client_id = ?",
      [client_id]
    );
    res.json(rows);
  } catch (err) {
    console.error("fund-request-status error:", err);
    res.status(500).send("An error occurred while fetching data.");
  }
});

// ================= KYC & LOCATION =================
app.get("/mediplex/getKYCData", async (req, res) => {
  try {
    const { client_id } = req.query;
    if (!client_id) return res.status(400).send("client_id is required.");
    const rows = await dbQuery(
      "SELECT adhaar_front_image, adhaar_back_image, pan_image, cheque_image FROM client_profile_personal WHERE client_id = ? LIMIT 1",
      [client_id]
    );
    res.json(rows);
  } catch (err) {
    console.error("getKYCData error:", err);
    res.status(500).send("An error occurred while fetching KYC data.");
  }
});

app.get("/mediplex/state", async (req, res) => {
  try {
    const rows = await dbQuery("SELECT id, state FROM master_states WHERE country_id = 100");
    res.json(rows);
  } catch (err) {
    console.error("state error:", err);
    res.status(500).send("An error occurred while fetching state data.");
  }
});

app.get("/mediplex/district", async (req, res) => {
  try {
    const { state_id } = req.query;
    const rows = await dbQuery("SELECT name, district_code FROM master_district WHERE state_id = ?", [state_id]);
    res.json(rows);
  } catch (err) {
    console.error("district error:", err);
    res.status(500).send("An error occurred while fetching district data.");
  }
});

app.get("/mediplex/subDivision", async (req, res) => {
  try {
    const { district_id } = req.query;
    const rows = await dbQuery("SELECT sub_div_id, name FROM sub_division WHERE district = ?", [district_id]);
    res.json(rows);
  } catch (err) {
    console.error("subDivision error:", err);
    res.status(500).send("An error occurred while fetching data.");
  }
});

app.get("/mediplex/block", async (req, res) => {
  try {
    const { subDivision_id } = req.query;
    const rows = await dbQuery("SELECT block_id, name FROM master_block WHERE sub_division = ?", [subDivision_id]);
    res.json(rows);
  } catch (err) {
    console.error("block error:", err);
    res.status(500).send("An error occurred while fetching data.");
  }
});

app.get("/mediplex/bankDetails", async (req, res) => {
  try {
    const rows = await dbQuery("SELECT * FROM master_company_account WHERE show_status = 1");
    res.json(rows);
  } catch (err) {
    console.error("bankDetails error:", err);
    res.status(500).send("An error occurred while fetching bank data.");
  }
});

// ================= COUPONS =================
app.post("/mediplex/validateCoupon", async (req, res) => {
  try {
    const { couponCode, cartValue } = req.body;
    if (!couponCode) return res.status(400).json({ error: "Invalid input. Provide couponCode." });

    const rows = await dbQuery(
      'SELECT * FROM coupon_code WHERE coupon_code = ? AND status = "active" LIMIT 1',
      [couponCode]
    );
    if (rows.length === 0) return res.status(404).json({ error: "Coupon code does not exist." });

    const c = rows[0];
    const now = new Date();
    if (now < new Date(c.start_date) || now > new Date(c.end_date) || c.status !== "active")
      return res.status(400).json({ error: "Coupon code is not valid or has expired." });

    if (cartValue < c.minimum_cart_value) {
      return res.status(400).json({
        error: `Cart value does not meet the requirement for this coupon, Total amount must be at least Rs ${c.minimum_cart_value}`,
        minimumCartValue: c.minimum_cart_value,
      });
    }

    res.json({
      message: c.success_msg || "Coupon applied successfully!",
      discountValue: c.discount_value,
      maxDiscount: c.max_discount,
      couponUsedType: c.coupon_type,
      type: c.type,
    });
  } catch (err) {
    console.error("validateCoupon error:", err);
    res.status(500).json({ error: "Failed to check existing data." });
  }
});

app.get("/mediplex/coupons", async (req, res) => {
  try {
    const rows = await dbQuery("SELECT * FROM coupon_code WHERE status = 'active'");
    res.json(rows);
  } catch (err) {
    console.error("coupons error:", err);
    res.status(500).send("An error occurred while fetching the data.");
  }
});

// ================= BANNERS / ADDS =================
app.get("/mediplex/bannerImage", async (req, res) => {
  try {
    const rows = await dbQuery('SELECT id, image, status FROM app_banner WHERE status = "Publish"');
    res.send(rows);
  } catch (err) {
    console.error("bannerImage error:", err);
    res.send(err);
  }
});

app.get("/mediplex/verifyCart", async (req, res) => {
  try {
    const { product_id } = req.query;
    const rows = await dbQuery("SELECT COUNT(*) AS c FROM master_sale WHERE sale_id = ?", [product_id]);
    if (rows[0].c === 0) return res.status(404).send(null);
    res.status(200).json(rows);
  } catch (err) {
    console.error("verifyCart error:", err);
    res.status(500).send("Error");
  }
});

app.get("/mediplex/getAdds", async (req, res) => {
  try {
    const rows = await dbQuery(
      "SELECT id, add_id, image, status, created_at, updated_at, created_by, updated_by FROM adds ORDER BY id DESC"
    );
    res.status(200).json({ success: true, data: rows });
  } catch (err) {
    console.error("getAdds error:", err);
    res.status(500).json({ success: false, error: "Failed to fetch adds data" });
  }
});

app.get("/mediplex/getActiveAdds", async (req, res) => {
  try {
    const rows = await dbQuery(
      "SELECT id, add_id, image, status, created_at, updated_at, created_by, updated_by FROM adds WHERE status = 'Publish' OR status = 'Active' ORDER BY id DESC"
    );
    res.status(200).json({ success: true, data: rows });
  } catch (err) {
    console.error("getActiveAdds error:", err);
    res.status(500).json({ success: false, error: "Failed to fetch active adds data" });
  }
});

app.get("/mediplex/getAddById", async (req, res) => {
  try {
    const { id } = req.query;
    if (!id) return res.status(400).json({ success: false, error: "Add ID is required" });
    const rows = await dbQuery(
      "SELECT id, add_id, image, status, created_at, updated_at, created_by, updated_by FROM adds WHERE id = ? OR add_id = ? LIMIT 1",
      [id, id]
    );
    if (rows.length === 0) return res.status(404).json({ success: false, error: "Add not found" });
    res.status(200).json({ success: true, data: rows[0] });
  } catch (err) {
    console.error("getAddById error:", err);
    res.status(500).json({ success: false, error: "Failed to fetch add data" });
  }
});

app.get("/mediplex/getAddsByStatus", async (req, res) => {
  try {
    const { status } = req.query;
    if (!status) return res.status(400).json({ success: false, error: "Status is required" });
    const rows = await dbQuery(
      "SELECT id, add_id, image, status, created_at, updated_at, created_by, updated_by FROM adds WHERE status = ? ORDER BY id DESC",
      [status]
    );
    res.status(200).json({ success: true, data: rows });
  } catch (err) {
    console.error("getAddsByStatus error:", err);
    res.status(500).json({ success: false, error: "Failed to fetch adds data" });
  }
});

app.get("/mediplex/getAddsPaginated", async (req, res) => {
  try {
    const page = parseInt(req.query.page || 1, 10);
    const limit = parseInt(req.query.limit || 10, 10);
    const offset = (page - 1) * limit;

    const countRows = await dbQuery("SELECT COUNT(*) AS total FROM adds");
    const total = countRows[0].total;

    const rows = await dbQuery(
      "SELECT id, add_id, image, status, created_at, updated_at, created_by, updated_by FROM adds ORDER BY id DESC LIMIT ? OFFSET ?",
      [limit, offset]
    );

    res.status(200).json({
      success: true,
      data: rows,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
    });
  } catch (err) {
    console.error("getAddsPaginated error:", err);
    res.status(500).json({ success: false, error: "Failed to fetch adds data" });
  }
});

// ================= CLIENTS (paginated to prevent full-table dump) =================
app.get("/mediplex/clients", async (req, res) => {
  try {
    const page = parseInt(req.query.page || 1, 10);
    const limit = Math.min(parseInt(req.query.limit || 100, 10), 500);
    const offset = (page - 1) * limit;

    const rows = await dbQuery(
      "SELECT client_id, client_entry_name, mobile, email, status, created_at FROM user_register_account ORDER BY id DESC LIMIT ? OFFSET ?",
      [limit, offset]
    );
    res.json(rows);
  } catch (err) {
    console.error("clients error:", err);
    res.status(500).send("An error occurred while fetching the data.");
  }
});

// ================= ROOT =================
app.get("/mediplex", (req, res) => res.send("Hello1111"));

app.listen(port, () => {
  console.log(`✅ Server running on port ${port}`);
});