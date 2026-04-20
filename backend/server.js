const express = require('express');
const bodyParser = require('body-parser');
const path = require('path');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');
const cors = require('cors');
const multer = require('multer');
const sqlite3 = require('sqlite3').verbose();
const fs = require('fs');

const app = express();
const port = process.env.PORT || 3000;

// =========================
// CONFIG
// =========================
const SECRET = "SECRETO";

// Ensure uploads folder exists
const uploadsDir = process.env.UPLOADS_DIR || path.join(__dirname, '../frontend/uploads');
if (!fs.existsSync(uploadsDir)){
    fs.mkdirSync(uploadsDir, { recursive: true });
}

// Multer Storage Configuration
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, uploadsDir);
    },
    filename: function (req, file, cb) {
        cb(null, Date.now() + path.extname(file.originalname));
    }
});
const upload = multer({ storage: storage });

// =========================
// MIDDLEWARE
// =========================
app.use(cors());
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, '../frontend'))); // Sirve frontend
app.use('/uploads', express.static(uploadsDir)); // Sirve fotos explícitamente

// =========================
// DATABASE SQLITE
// =========================
const dbPath = process.env.DB_PATH || path.join(__dirname, 'restaurant.db');
const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error('❌ Error al conectar con SQLite:', err.message);
    } else {
        console.log('✅ Conectado a la base de datos SQLite.');
        initDB();
    }
});

function initDB() {
    db.serialize(async () => {
        db.run(`CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user TEXT UNIQUE,
            pass TEXT,
            role TEXT
        )`);

        db.run(`CREATE TABLE IF NOT EXISTS products (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT,
            description TEXT,
            price REAL,
            imageUrl TEXT
        )`);

        db.run(`CREATE TABLE IF NOT EXISTS orders (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT,
            table_num TEXT,
            items TEXT,
            total REAL,
            status TEXT,
            date TEXT,
            createdBy TEXT
        )`);

        db.run(`CREATE TABLE IF NOT EXISTS categories (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT UNIQUE
        )`);

        // Intento de migración para añadir categoría a productos existentes (ignora si ya existe)
        db.run(`ALTER TABLE products ADD COLUMN category TEXT DEFAULT 'General'`, (err) => {});
        
        // Seed default category
        db.get("SELECT COUNT(*) as count FROM categories", (err, row) => {
             if (row && row.count === 0) {
                 db.run("INSERT INTO categories (name) VALUES ('General')");
                 console.log("✅ Categoría 'General' creada.");
             }
        });

        // Check and Seed Users
        db.get("SELECT COUNT(*) as count FROM users", async (err, row) => {
            if (row && row.count === 0) {
                const adminPass = await bcrypt.hash("admin123", 10);
                const meseraPass = await bcrypt.hash("1234", 10);
                const cajaPass = await bcrypt.hash("1234", 10);
                const cocinaPass = await bcrypt.hash("1234", 10);
                
                const stmt = db.prepare("INSERT INTO users (user, pass, role) VALUES (?, ?, ?)");
                stmt.run("admin", adminPass, "admin");
                stmt.run("mesera", meseraPass, "mesera");
                stmt.run("caja", cajaPass, "caja");
                stmt.run("cocina", cocinaPass, "cocina");
                stmt.finalize();
                console.log("✅ Usuarios iniciales creados.");
            }
        });
        
        // Seed some products if empty just in case to show the user
        db.get("SELECT COUNT(*) as count FROM products", (err, row) => {
             if (row && row.count === 0) {
                 const stmt = db.prepare("INSERT INTO products (name, description, price, imageUrl) VALUES (?, ?, ?, ?)");
                 stmt.run("Puerto Calditas", "Deliciosa hamburguesa de la casa con carne premium.", 32900, "img/puertocalditas.jpg");
                 stmt.run("Chaman Clásica", "Hamburguesa clásica con queso y tocino.", 25900, "img/hamburguesa2.jpg");
                 stmt.run("Papas Fritas", "Porción de papas fritas crujientes.", 8900, "img/papas.jpg");
                 stmt.finalize();
                 console.log("✅ Productos iniciales creados.");
             }
        });
    });
}

// =========================
// RUTA PRINCIPAL
// =========================
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

// =========================
// LOGIN
// =========================
app.post('/login', (req, res) => {
    const { user, pass } = req.body;

    db.get("SELECT * FROM users WHERE user = ?", [user], async (err, found) => {
        if (err) return res.status(500).json({ message: "Error interno" });
        if (!found) return res.status(401).json({ message: "Credenciales incorrectas" });

        const isValid = await bcrypt.compare(pass, found.pass);
        if (!isValid) return res.status(401).json({ message: "Credenciales incorrectas" });

        const token = jwt.sign(
            { user: found.user, role: found.role },
            SECRET,
            { expiresIn: "10h" }
        );

        res.json({ token, role: found.role });
    });
});

// =========================
// VERIFY TOKEN & ROLES MIDDLEWARES
// =========================
function verifyToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    if (!authHeader) return res.status(403).json({ message: "Token requerido" });
    const token = authHeader.split(" ")[1];
    jwt.verify(token, SECRET, (err, decoded) => {
        if (err) return res.status(401).json({ message: "Token inválido" });
        req.user = decoded;
        next();
    });
}

function isAdmin(req, res, next) {
    if (req.user.role !== "admin") return res.status(403).json({ message: "Solo admin" });
    next();
}

// =========================
// API USUARIOS (ADMIN)
// =========================
app.get('/users', verifyToken, isAdmin, (req, res) => {
    db.all("SELECT id, user, role FROM users", [], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ users: rows });
    });
});

app.post('/users', verifyToken, isAdmin, async (req, res) => {
    const { user, pass, role } = req.body;
    if (!user || !pass || !role) return res.status(400).json({ message: "Datos incompletos" });

    const hashedPassword = await bcrypt.hash(pass, 10);
    db.run("INSERT INTO users (user, pass, role) VALUES (?, ?, ?)", [user, hashedPassword, role], function(err) {
        if (err) {
            if(err.message.includes("UNIQUE")) return res.status(400).json({ message: "Usuario ya existe" });
            return res.status(500).json({ error: err.message });
        }
        res.json({ message: "Usuario creado correctamente", id: this.lastID });
    });
});

app.delete('/users/:id', verifyToken, isAdmin, (req, res) => {
    const { id } = req.params;
    db.run("DELETE FROM users WHERE id = ?", id, function(err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: "Usuario eliminado" });
    });
});

// =========================
// CAMBIAR CONTRASEÑA
// =========================
app.put('/change-password', verifyToken, async (req, res) => {
    const { user, newPass } = req.body;
    if (req.user.user !== user && req.user.role !== "admin") {
        return res.status(403).json({ message: "No autorizado" });
    }

    const hashedPassword = await bcrypt.hash(newPass, 10);
    db.run("UPDATE users SET pass = ? WHERE user = ?", [hashedPassword, user], function(err) {
        if (err) return res.status(500).json({ error: err.message });
        if (this.changes === 0) return res.status(404).json({ message: "Usuario no encontrado" });
        res.json({ message: "Contraseña actualizada" });
    });
});

// =========================
// API CATEGORÍAS
// =========================
app.get('/categories', (req, res) => {
    db.all("SELECT * FROM categories", [], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ categories: rows });
    });
});

app.post('/categories', verifyToken, isAdmin, (req, res) => {
    const { name } = req.body;
    if (!name) return res.status(400).json({ message: "Nombre de categoría requerido" });
    db.run("INSERT INTO categories (name) VALUES (?)", [name], function(err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: "Categoría creada", id: this.lastID, name });
    });
});

app.put('/categories/:id', verifyToken, isAdmin, (req, res) => {
    const { id } = req.params;
    const { name } = req.body;
    if (!name) return res.status(400).json({ message: "Nombre requerido" });

    db.get("SELECT name FROM categories WHERE id = ?", [id], (err, row) => {
        if (err || !row) return res.status(404).json({ message: "No encontrada" });
        const oldName = row.name;

        db.run("UPDATE categories SET name = ? WHERE id = ?", [name, id], function(err) {
            if (err) return res.status(500).json({ error: err.message });
            // Cascade update a los productos asociados para no dejar productos volando
            db.run("UPDATE products SET category = ? WHERE category = ?", [name, oldName]);
            res.json({ message: "Categoría actualizada" });
        });
    });
});

app.delete('/categories/:id', verifyToken, isAdmin, (req, res) => {
    const { id } = req.params;
    db.run("DELETE FROM categories WHERE id = ?", id, function(err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: "Categoría eliminada" });
    });
});

// =========================
// API PRODUCTOS
// =========================
app.get('/products', (req, res) => {
    db.all("SELECT * FROM products", [], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ products: rows });
    });
});

app.post('/products', verifyToken, isAdmin, upload.single('image'), (req, res) => {
    const { name, description, price, category } = req.body;
    const cat = category || 'General';
    const imageUrl = req.file ? 'uploads/' + req.file.filename : null;

    if (!name || !price) {
        return res.status(400).json({ message: "Nombre y precio son obligatorios" });
    }

    db.run("INSERT INTO products (name, description, price, imageUrl, category) VALUES (?, ?, ?, ?, ?)",
        [name, description, parseFloat(price), imageUrl, cat], function(err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: "Producto creado", id: this.lastID, imageUrl });
    });
});

app.put('/products/:id', verifyToken, isAdmin, upload.single('image'), (req, res) => {
    const { id } = req.params;
    const { name, description, price, category } = req.body;
    const cat = category || 'General';
    
    if (!name || !price) {
        return res.status(400).json({ message: "Nombre y precio son obligatorios" });
    }

    if (req.file) {
        const imageUrl = 'uploads/' + req.file.filename;
        db.run("UPDATE products SET name = ?, description = ?, price = ?, imageUrl = ?, category = ? WHERE id = ?",
            [name, description, parseFloat(price), imageUrl, cat, id], function(err) {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ message: "Producto actualizado", imageUrl });
        });
    } else {
        db.run("UPDATE products SET name = ?, description = ?, price = ?, category = ? WHERE id = ?",
            [name, description, parseFloat(price), cat, id], function(err) {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ message: "Producto actualizado" });
        });
    }
});

app.delete('/products/:id', verifyToken, isAdmin, (req, res) => {
    const { id } = req.params;
    db.run("DELETE FROM products WHERE id = ?", id, function(err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: "Producto eliminado" });
    });
});

// =========================
// API PEDIDOS
// =========================
app.post('/order', verifyToken, (req, res) => {
    const { name, table, items } = req.body;
    if (!name || !table || !items || items.length === 0) {
        return res.status(400).json({ message: "Datos incompletos" });
    }

    const total = items.reduce((sum, item) => sum + item.price, 0);
    const status = "pendiente";
    const date = new Date().toISOString();
    const itemsJson = JSON.stringify(items);

    db.run("INSERT INTO orders (name, table_num, items, total, status, date, createdBy) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [name, table, itemsJson, total, status, date, req.user.user], function(err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({
            message: "Pedido creado",
            order: { id: this.lastID, name, table, items, total, status, date, createdBy: req.user.user }
        });
    });
});

app.post('/order/delivery', (req, res) => {
    const { name, address, items } = req.body;
    if (!name || !address || !items || items.length === 0) {
        return res.status(400).json({ message: "Datos incompletos" });
    }

    const tableFormatted = `Domicilio: ${address}`;
    const total = items.reduce((sum, item) => sum + item.price, 0);
    const status = "pendiente";
    const date = new Date().toISOString();
    const itemsJson = JSON.stringify(items);

    db.run("INSERT INTO orders (name, table_num, items, total, status, date, createdBy) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [name, tableFormatted, itemsJson, total, status, date, "Cliente Online"], function(err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: "Pedido a domicilio enviado", orderId: this.lastID });
    });
});

app.get('/orders', verifyToken, (req, res) => {
    db.all("SELECT * FROM orders ORDER BY id DESC", [], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        
        // Parse items JSON back into object
        const orders = rows.map(r => {
            return {
                ...r,
                table: r.table_num, 
                items: JSON.parse(r.items)
            };
        });
        
        res.json({ orders });
    });
});

app.put('/order/:id', verifyToken, (req, res) => {
    const { id } = req.params;
    const { status } = req.body;

    db.run("UPDATE orders SET status = ? WHERE id = ?", [status, id], function(err) {
        if (err) return res.status(500).json({ error: err.message });
        if (this.changes === 0) return res.status(404).json({ message: "Pedido no encontrado" });
        res.json({ message: "Estado actualizado", status });
    });
});

app.delete('/order/:id', verifyToken, isAdmin, (req, res) => {
    const { id } = req.params;
    db.run("DELETE FROM orders WHERE id = ?", id, function(err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: "Pedido eliminado" });
    });
});

// =========================
// ESTADÍSTICAS (ADMIN)
// =========================
app.get('/stats', verifyToken, isAdmin, (req, res) => {
    db.all("SELECT * FROM orders", [], (err, rows) => {
         if (err) return res.status(500).json({ error: err.message });
         const totalOrders = rows.length;
         const totalSales = rows.reduce((sum, o) => sum + o.total, 0);
         const pendientes = rows.filter(o => o.status === "pendiente").length;
         const listos = rows.filter(o => o.status === "listo").length;
         
         res.json({ totalOrders, totalSales, pendientes, listos });
    });
});

// =========================
// SERVIDOR
// =========================
app.listen(port, () => {
    console.log(`🔥 Servidor corriendo en http://localhost:${port}`);
});