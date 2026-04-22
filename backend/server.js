const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const express = require('express');
const bodyParser = require('body-parser');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');
const cors = require('cors');
const multer = require('multer');
const mongoose = require('mongoose');
const { CloudinaryStorage } = require('multer-storage-cloudinary');
const cloudinary = require('cloudinary').v2;

const app = express();
const port = process.env.PORT || 3000;
const SECRET = process.env.SECRET || "SECRETO";

// =========================
// MIDDLEWARE
// =========================
app.use(cors());
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, '../frontend')));

// =========================
// CLOUDINARY CONFIG
// =========================
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

const storage = new CloudinaryStorage({
  cloudinary: cloudinary,
  params: {
    folder: 'chamanburger',
    allowed_formats: ['jpg', 'png', 'jpeg', 'webp']
  }
});
const upload = multer({ storage: storage });

// =========================
// DATABASE MONGOOSE
// =========================
const mongoURI = process.env.MONGO_URI;

if (!mongoURI) {
    console.error('❌ ERROR: MONGO_URI no está definida en el archivo .env');
} else {
    console.log("Attempting to connect to MongoDB...");
    mongoose.connect(mongoURI)
    .then(() => {
        console.log('✅ Conectado a MongoDB Atlas exitosamente.');
        initDB();
    }).catch(err => {
        console.error('❌ Error al conectar a MongoDB:', err.message);
        console.log('👉 Asegúrate de que tu IP esté en la lista blanca (Whitelist) de MongoDB Atlas.');
    });
}

// SCHEMAS
const UserSchema = new mongoose.Schema({
    user: { type: String, unique: true, required: true },
    pass: { type: String, required: true },
    role: { type: String, required: true }
});
UserSchema.set('toJSON', { virtuals: true, transform: (doc, ret) => { delete ret._id; delete ret.__v; } });

const ProductSchema = new mongoose.Schema({
    name: { type: String, required: true },
    description: { type: String },
    price: { type: Number, required: true },
    imageUrl: { type: String },
    category: { type: String, default: 'General' }
});
ProductSchema.set('toJSON', { virtuals: true, transform: (doc, ret) => { delete ret._id; delete ret.__v; } });

const OrderSchema = new mongoose.Schema({
    name: { type: String, required: true },
    table_num: { type: String, required: true },
    items: { type: Array, required: true },
    total: { type: Number, required: true },
    status: { type: String, default: 'pendiente' },
    date: { type: String },
    createdBy: { type: String }
});
OrderSchema.set('toJSON', { virtuals: true, transform: (doc, ret) => { delete ret._id; delete ret.__v; } });

const CategorySchema = new mongoose.Schema({
    name: { type: String, unique: true, required: true }
});
CategorySchema.set('toJSON', { virtuals: true, transform: (doc, ret) => { delete ret._id; delete ret.__v; } });

const EventSchema = new mongoose.Schema({
    title: { type: String, required: true },
    description: { type: String },
    badge: { type: String },
    imageUrl: { type: String },
    buttonText: { type: String, default: "Ver más" },
    link: { type: String, default: "menu.html" }
});
EventSchema.set('toJSON', { virtuals: true, transform: (doc, ret) => { delete ret._id; delete ret.__v; } });

const Order = mongoose.model('Order', OrderSchema);
const Product = mongoose.model('Product', ProductSchema);
const Category = mongoose.model('Category', CategorySchema);
const User = mongoose.model('User', UserSchema);
const Event = mongoose.model('Event', EventSchema);

async function initDB() {
    try {
        const catCount = await Category.countDocuments();
        if (catCount === 0) {
            await Category.create({ name: 'General' });
            console.log("✅ Categoría 'General' creada.");
        }

        const userCount = await User.countDocuments();
        if (userCount === 0) {
            const adminPass = await bcrypt.hash("admin123", 10);
            const meseraPass = await bcrypt.hash("1234", 10);
            const cajaPass = await bcrypt.hash("1234", 10);
            const cocinaPass = await bcrypt.hash("1234", 10);
            
            await User.insertMany([
                { user: "admin", pass: adminPass, role: "admin" },
                { user: "mesera", pass: meseraPass, role: "mesera" },
                { user: "caja", pass: cajaPass, role: "caja" },
                { user: "cocina", pass: cocinaPass, role: "cocina" }
            ]);
            console.log("✅ Usuarios iniciales creados.");
        }

        const prodCount = await Product.countDocuments();
        if (prodCount === 0) {
            await Product.insertMany([
                { name: "Puerto Calditas", description: "Deliciosa hamburguesa de la casa con carne premium.", price: 32900, imageUrl: "img/puertocalditas.jpg", category: "General" },
                { name: "Chaman Clásica", description: "Hamburguesa clásica con queso y tocino.", price: 25900, imageUrl: "img/hamburguesa2.jpg", category: "General" },
                { name: "Papas Fritas", description: "Porción de papas fritas crujientes.", price: 8900, imageUrl: "img/papas.jpg", category: "General" }
            ]);
            console.log("✅ Productos iniciales creados.");
        }

        const eventCount = await Event.countDocuments();
        if (eventCount === 0) {
            await Event.insertMany([
                { 
                    title: "Burger Master 2026", 
                    description: "¡Ya estamos participando! Ven y prueba nuestra propuesta especial para este año y vota por nosotros.", 
                    badge: "¡ACTUALMENTE!", 
                    imageUrl: "https://images.unsplash.com/photo-1550547660-d9450f859349?q=80&w=1000&auto=format&fit=crop",
                    buttonText: "¡Quiero Probarla!",
                    link: "menu.html"
                },
                { 
                    title: "Noches de Jazz & Burgers", 
                    description: "Todos los jueves tendremos música en vivo para acompañar tus hamburguesas favoritas.", 
                    badge: "PRÓXIMAMENTE", 
                    imageUrl: "https://images.unsplash.com/photo-1514525253344-f814d074e015?q=80&w=1000&auto=format&fit=crop",
                    buttonText: "Entrada Libre",
                    link: "menu.html"
                }
            ]);
            console.log("✅ Eventos iniciales creados.");
        }
    } catch (err) {
        console.error("Error al inicializar la base de datos:", err);
    }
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
app.post('/login', async (req, res) => {
    try {
        const { user, pass } = req.body;
        const found = await User.findOne({ user });
        if (!found) return res.status(401).json({ message: "Credenciales incorrectas" });

        const isValid = await bcrypt.compare(pass, found.pass);
        if (!isValid) return res.status(401).json({ message: "Credenciales incorrectas" });

        const token = jwt.sign(
            { user: found.user, role: found.role },
            SECRET,
            { expiresIn: "10h" }
        );

        res.json({ token, role: found.role });
    } catch (err) {
        res.status(500).json({ message: "Error interno" });
    }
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
app.get('/users', verifyToken, isAdmin, async (req, res) => {
    try {
        const users = await User.find({}, 'user role');
        res.json({ users });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/users', verifyToken, isAdmin, async (req, res) => {
    try {
        const { user, pass, role } = req.body;
        if (!user || !pass || !role) return res.status(400).json({ message: "Datos incompletos" });

        const hashedPassword = await bcrypt.hash(pass, 10);
        const newUser = await User.create({ user, pass: hashedPassword, role });
        res.json({ message: "Usuario creado correctamente", id: newUser.id });
    } catch (err) {
        if(err.code === 11000) return res.status(400).json({ message: "Usuario ya existe" });
        res.status(500).json({ error: err.message });
    }
});

app.delete('/users/:id', verifyToken, isAdmin, async (req, res) => {
    try {
        await User.findByIdAndDelete(req.params.id);
        res.json({ message: "Usuario eliminado" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.put('/change-password', verifyToken, async (req, res) => {
    try {
        const { user, newPass } = req.body;
        if (req.user.user !== user && req.user.role !== "admin") {
            return res.status(403).json({ message: "No autorizado" });
        }

        const hashedPassword = await bcrypt.hash(newPass, 10);
        const updated = await User.findOneAndUpdate({ user }, { pass: hashedPassword });
        if (!updated) return res.status(404).json({ message: "Usuario no encontrado" });
        res.json({ message: "Contraseña actualizada" });
    } catch (err) {
         res.status(500).json({ error: err.message });
    }
});

// =========================
// API CATEGORÍAS
// =========================
app.get('/categories', async (req, res) => {
    try {
        const categories = await Category.find();
        res.json({ categories });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/categories', verifyToken, isAdmin, async (req, res) => {
    try {
        const { name } = req.body;
        if (!name) return res.status(400).json({ message: "Nombre de categoría requerido" });
        const newCat = await Category.create({ name });
        res.json({ message: "Categoría creada", id: newCat.id, name });
    } catch (err) {
         if(err.code === 11000) return res.status(400).json({ message: "La categoría ya existe" });
         res.status(500).json({ error: err.message });
    }
});

app.put('/categories/:id', verifyToken, isAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const { name } = req.body;
        if (!name) return res.status(400).json({ message: "Nombre requerido" });

        const oldCat = await Category.findById(id);
        if(!oldCat) return res.status(404).json({ message: "No encontrada" });
        const oldName = oldCat.name;

        oldCat.name = name;
        await oldCat.save();
        
        await Product.updateMany({ category: oldName }, { category: name });
        res.json({ message: "Categoría actualizada" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.delete('/categories/:id', verifyToken, isAdmin, async (req, res) => {
    try {
        await Category.findByIdAndDelete(req.params.id);
        res.json({ message: "Categoría eliminada" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// =========================
// API PRODUCTOS
// =========================
app.get('/products', async (req, res) => {
    try {
         const products = await Product.find();
         res.json({ products });
    } catch (err) {
         res.status(500).json({ error: err.message });
    }
});

app.post('/products', verifyToken, isAdmin, upload.single('image'), async (req, res) => {
    try {
        const { name, description, price, category } = req.body;
        const cat = category || 'General';
        const imageUrl = req.file ? req.file.path : null;

        if (!name || !price) {
            return res.status(400).json({ message: "Nombre y precio son obligatorios" });
        }

        const newProd = await Product.create({ name, description, price: parseFloat(price), imageUrl, category: cat });
        res.json({ message: "Producto creado", id: newProd.id, imageUrl });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.put('/products/:id', verifyToken, isAdmin, upload.single('image'), async (req, res) => {
    try {
        const { id } = req.params;
        const { name, description, price, category } = req.body;
        const cat = category || 'General';
        
        if (!name || !price) {
            return res.status(400).json({ message: "Nombre y precio son obligatorios" });
        }

        const updateData = { name, description, price: parseFloat(price), category: cat };
        if (req.file) {
            updateData.imageUrl = req.file.path;
        }

        const prod = await Product.findByIdAndUpdate(id, updateData, { new: true });
        if(!prod) return res.status(404).json({ message: "No encontrado" });
        
        res.json({ message: "Producto actualizado", imageUrl: prod.imageUrl });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.delete('/products/:id', verifyToken, isAdmin, async (req, res) => {
    try {
        await Product.findByIdAndDelete(req.params.id);
        res.json({ message: "Producto eliminado" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// =========================
// API PEDIDOS
// =========================
app.post('/order', verifyToken, async (req, res) => {
    try {
        const { name, table, items } = req.body;
        if (!name || !table || !items || items.length === 0) {
            return res.status(400).json({ message: "Datos incompletos" });
        }

        const total = items.reduce((sum, item) => sum + item.price, 0);
        const status = "pendiente";
        const date = new Date().toISOString();

        const order = await Order.create({ name, table_num: table, items, total, status, date, createdBy: req.user.user });
        
        const orderRes = order.toJSON();
        orderRes.table = orderRes.table_num;

        res.json({
            message: "Pedido creado",
            order: orderRes
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/order/delivery', async (req, res) => {
    try {
        const { name, address, items } = req.body;
        if (!name || !address || !items || items.length === 0) {
            return res.status(400).json({ message: "Datos incompletos" });
        }

        const tableFormatted = `Domicilio: ${address}`;
        const total = items.reduce((sum, item) => sum + item.price, 0);
        const status = "pendiente";
        const date = new Date().toISOString();

        const order = await Order.create({ name, table_num: tableFormatted, items, total, status, date, createdBy: "Cliente Online" });
        res.json({ message: "Pedido a domicilio enviado", orderId: order.id });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/orders', verifyToken, async (req, res) => {
    try {
        const orders = await Order.find().sort({ _id: -1 });
        const ordersFormatted = orders.map(o => {
            const obj = o.toJSON();
            obj.table = obj.table_num;
            return obj;
        });
        res.json({ orders: ordersFormatted });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.put('/order/:id', verifyToken, async (req, res) => {
    try {
        const { id } = req.params;
        const { status } = req.body;

        const updated = await Order.findByIdAndUpdate(id, { status });
        if (!updated) return res.status(404).json({ message: "Pedido no encontrado" });
        res.json({ message: "Estado actualizado", status });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.delete('/order/:id', verifyToken, isAdmin, async (req, res) => {
    try {
         await Order.findByIdAndDelete(req.params.id);
         res.json({ message: "Pedido eliminado" });
    } catch (err) {
         res.status(500).json({ error: err.message });
    }
});

// =========================
// ESTADÍSTICAS (ADMIN)
// =========================
app.get('/stats', verifyToken, isAdmin, async (req, res) => {
    try {
         const orders = await Order.find();
         const totalOrders = orders.length;
         const totalSales = orders.reduce((sum, o) => sum + o.total, 0);
         const pendientes = orders.filter(o => o.status === "pendiente").length;
         const listos = orders.filter(o => o.status === "listo").length;
         
         res.json({ totalOrders, totalSales, pendientes, listos });
    } catch (err) {
         res.status(500).json({ error: err.message });
    }
});

// =========================
// SERVIDOR
// =========================
app.listen(port, () => {
    console.log(`🔥 Servidor corriendo en http://localhost:${port}`);
});