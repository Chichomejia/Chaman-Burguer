// Si el origen no es el puerto 3000 (ej. XAMPP en puerto 80), forzamos localhost:3000
const API_URL = window.location.port === '3000' ? window.location.origin : 'http://localhost:3000';

/* =========================
   INICIO & UTILIDADES GLOBALES
   ========================= */
document.addEventListener("DOMContentLoaded", () => {
    updateNavbar();
    updateCartCount();
    if(window.location.pathname.includes("order.html")) {
        renderCart();
    }
});

function showToast(message, type = 'success') {
    const toast = document.getElementById('toast');
    if(!toast) return;
    toast.innerText = message;
    if(type === 'error') toast.style.background = 'var(--danger)';
    else toast.style.background = 'var(--success)';
    
    toast.classList.add('show');
    setTimeout(() => {
        toast.classList.remove('show');
    }, 3000);
}

function parseJwt(token) {
    try {
        return JSON.parse(atob(token.split('.')[1]));
    } catch (e) {
        return null;
    }
}

/* =========================
   AUTENTICACIÓN
   ========================= */
async function login() {
    const user = document.getElementById('user').value;
    const pass = document.getElementById('pass').value;
    const errorMsg = document.getElementById('errorMsg');

    try {
        const response = await fetch(`${API_URL}/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ user, pass })
        });

        const data = await response.json();

        if (!response.ok) {
            errorMsg.innerText = data.message || "Error en login";
            errorMsg.style.display = 'block';
            return;
        }

        localStorage.setItem("token", data.token);
        localStorage.setItem("role", data.role);

        // Redirección por rol
        if (data.role === "mesera") {
            window.location.href = "mesera.html";
        } else if (data.role === "admin") {
            window.location.href = "admin.html";
        } else if (data.role === "caja") {
            window.location.href = "caja.html";
        } else if (data.role === "cocina") {
            window.location.href = "cocina.html";
        }

    } catch (error) {
        errorMsg.innerText = "Error conectando con el servidor";
        errorMsg.style.display = 'block';
    }
}

function logout() {
    localStorage.removeItem("token");
    localStorage.removeItem("role");
    window.location.href = "index.html";
}

function checkAuth(requiredRole) {
    const token = localStorage.getItem("token");
    const role = localStorage.getItem("role");

    if (!token || (requiredRole && role !== requiredRole)) {
        window.location.href = "login.html";
    }
}

function updateNavbar() {
    const role = localStorage.getItem("role");
    const loginBtn = document.getElementById("loginBtn");
    const logoutBtn = document.getElementById("logoutBtn");

    if (!loginBtn || !logoutBtn) return;

    if (role === "admin") {
        loginBtn.href = "admin.html";
    } else if (role === "caja") {
        loginBtn.href = "caja.html";
    } else if (role === "cocina") {
        loginBtn.href = "cocina.html";
    } else {
        loginBtn.href = "mesera.html";
    }
}


/* =========================
   PRODUCTOS PUBLICOS (MENU)
   ========================= */
async function loadProductsFromDB() {
    const container = document.getElementById('menu-container');
    if(!container) return;
    try {
        const response = await fetch(`${API_URL}/products`);
        const data = await response.json();

        container.innerHTML = '';
        data.products.forEach(p => {
            const imgPath = p.imageUrl ? `${API_URL}/${p.imageUrl}` : 'img/papas.jpg';
            container.innerHTML += `
                <div class="menu-item fade-in">
                    <img src="${imgPath}" alt="${p.name}">
                    <h3>${p.name}</h3>
                    <p class="desc">${p.description}</p>
                    <div class="price-row">
                        <span class="price">$${p.price.toLocaleString()}</span>
                        <button class="button" onclick="addToCart('${p.id}', '${p.name}', ${p.price}, this)">🛒 Agregar</button>
                    </div>
                </div>
            `;
        });
    } catch(e) {
        container.innerHTML = '<p>Error al cargar el menú.</p>';
    }
}


/* =========================
   CARRITO PUBLICO
   ========================= */
function addToCart(id, name, price, btn) {
    let cart = JSON.parse(localStorage.getItem('cart')) || [];
    cart.push({ id, name, price });
    localStorage.setItem('cart', JSON.stringify(cart));
    
    updateCartCount();
    showToast(`${name} agregado!`);
    
    if(btn) {
        const originalText = btn.innerHTML;
        btn.innerHTML = "✔";
        btn.classList.add('success');
        setTimeout(() => {
            btn.innerHTML = originalText;
            btn.classList.remove('success');
        }, 1000);
    }
}

function updateCartCount() {
    let cart = JSON.parse(localStorage.getItem('cart')) || [];
    const countEl = document.getElementById('cart-count');
    if (countEl) countEl.innerText = cart.length;
}

// =========================
// API HEADERS
// =========================
function getAuthHeaders() {
    return {
        "Authorization": "Bearer " + localStorage.getItem("token")
    };
}


/* =========================
   LÓGICA ADMIN PANEL
   ========================= */
async function loadAdminStats() {
    try {
        const res = await fetch(`${API_URL}/stats`, { headers: getAuthHeaders() });
        const stats = await res.json();
        
        const container = document.getElementById('statsContainer');
        if(!container) return;

        container.innerHTML = `
            <div class="stat-card"><h3>${stats.totalOrders}</h3><p>Total Órdenes</p></div>
            <div class="stat-card"><h3>$${stats.totalSales.toLocaleString()}</h3><p>Ingresos ($)</p></div>
            <div class="stat-card" style="border-left: 4px solid var(--warning)"><h3>${stats.pendientes}</h3><p>Pendientes</p></div>
            <div class="stat-card" style="border-left: 4px solid var(--success)"><h3>${stats.listos}</h3><p>Listos / Entregados</p></div>
        `;
    } catch(e) { console.error(e); }
}

window.adminProductsCache = [];

async function loadAllProductsAdmin() {
    const tbody = document.getElementById('productsTableBody');
    if(!tbody) return;
    try {
        const response = await fetch(`${API_URL}/products`);
        const data = await response.json();
        if(!response.ok || !data.products) throw new Error();
        window.adminProductsCache = data.products;
        tbody.innerHTML = '';
        data.products.forEach(p => {
            const imgPath = p.imageUrl ? `${API_URL}/${p.imageUrl}` : '';
            tbody.innerHTML += `
                <tr>
                    <td><img src="${imgPath}" width="40" height="40" style="border-radius:5px; object-fit:cover;"></td>
                    <td>
                        <strong>${p.name}</strong><br>
                        <span class="badge" style="background:var(--panel-border); margin-bottom:5px;">${p.category || 'General'}</span><br>
                        <small style="color:var(--text-muted)">${p.description}</small>
                    </td>
                    <td>$${p.price.toLocaleString()}</td>
                    <td>
                        <button class="button" style="padding: 5px 10px; font-size:0.8rem; background:var(--warning);" onclick="editProduct('${p.id}')">Editar ✏️</button>
                        <button class="button danger" style="padding: 5px 10px; font-size:0.8rem;" onclick="deleteProduct('${p.id}')">Borrar</button>
                    </td>
                </tr>
            `;
        });
    } catch(e) {
        tbody.innerHTML = '<tr><td colspan="4">Error de sesión o permisos. Intenta volver a entrar.</td></tr>';
    }
}

function editProduct(id) {
    const p = window.adminProductsCache.find(x => x.id === id);
    if(!p) return;
    document.getElementById('modalProductTitle').innerText = "Editar Producto";
    document.getElementById('prodId').value = p.id;
    document.getElementById('prodName').value = p.name;
    document.getElementById('prodCategory').value = p.category || 'General';
    document.getElementById('prodDesc').value = p.description;
    document.getElementById('prodPrice').value = p.price;
    openModal('modalProduct');
}

async function saveProduct(e) {
    if(e) e.preventDefault();
    const id = document.getElementById('prodId').value;
    const name = document.getElementById('prodName').value;
    const category = document.getElementById('prodCategory').value;
    const desc = document.getElementById('prodDesc').value;
    const price = document.getElementById('prodPrice').value;
    const imageFile = document.getElementById('prodImage').files[0];

    const formData = new FormData();
    formData.append('name', name);
    formData.append('category', category);
    formData.append('description', desc);
    formData.append('price', price);
    if(imageFile) formData.append('image', imageFile);

    const url = id ? `${API_URL}/products/${id}` : `${API_URL}/products`;
    const method = id ? 'PUT' : 'POST';

    try {
        const res = await fetch(url, {
            method: method,
            headers: {
                "Authorization": "Bearer " + localStorage.getItem("token")
                // No setear form-data explícitamente, fetch lo hace automático con los boundaries
            },
            body: formData
        });
        if(res.ok) {
            showToast("Producto guardado exitosamente");
            closeModal('modalProduct');
            loadAllProductsAdmin();
        } else {
            showToast("Error al guardar", "error");
        }
    } catch(e) {}
}

async function deleteProduct(id) {
    if(!confirm("¿Seguro que deseas eliminar el producto?")) return;
    try {
        await fetch(`${API_URL}/products/${id}`, { method: 'DELETE', headers: getAuthHeaders() });
        showToast("Producto eliminado");
        loadAllProductsAdmin();
    } catch(e){}
}

async function loadAllUsersAdmin() {
    const tbody = document.getElementById('usersTableBody');
    if(!tbody) return;
    try {
        const response = await fetch(`${API_URL}/users`, { headers: getAuthHeaders() });
        const data = await response.json();
        if(!response.ok || !data.users) throw new Error();
        tbody.innerHTML = '';
        data.users.forEach(u => {
            const bclass = u.role === 'admin' ? 'admin' : 'mesera';
            tbody.innerHTML += `
                <tr>
                    <td>${u.id}</td>
                    <td>${u.user}</td>
                    <td><span class="badge ${bclass}">${u.role.toUpperCase()}</span></td>
                    <td>
                        <button class="button danger" style="padding: 5px 10px; font-size:0.8rem;" onclick="deleteUser('${u.id}')">Borrar</button>
                    </td>
                </tr>
            `;
        });
    } catch(e) {}
}

async function saveUser(e) {
    if(e) e.preventDefault();
    const user = document.getElementById('newUsername').value;
    const pass = document.getElementById('newUserPass').value;
    const role = document.getElementById('newUserRole').value;

    try {
        const res = await fetch(`${API_URL}/users`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                ...getAuthHeaders()
            },
            body: JSON.stringify({ user, pass, role })
        });
        if(res.ok) {
            showToast("Usuario creado/modificado!");
            closeModal('modalUser');
            loadAllUsersAdmin();
        } else {
            showToast("Hubo un error", "error");
        }
    } catch(e){}
}

async function deleteUser(id) {
    if(!confirm("¿Seguro que deseas eliminar usuario?")) return;
    try {
        await fetch(`${API_URL}/users/${id}`, { method: 'DELETE', headers: getAuthHeaders() });
        showToast("Usuario eliminado");
        loadAllUsersAdmin();
    } catch(e){}
}

async function loadAllOrdersAdmin() {
    const tbody = document.getElementById('allOrdersTableBody');
    if(!tbody) return;
    try {
        const response = await fetch(`${API_URL}/orders`, { headers: getAuthHeaders() });
        const data = await response.json();
        if(!response.ok || !data.orders) throw new Error();
        tbody.innerHTML = '';
        data.orders.forEach(o => {
            const stColor = o.status == "entregado" ? "color:var(--success)" : (o.status == "pendiente" ? "color:var(--warning)" : "");
            tbody.innerHTML += `
                <tr>
                    <td><strong>Mesa ${o.table}</strong></td>
                    <td>${o.name}<br><small>Por: ${o.createdBy}</small></td>
                    <td>$${o.total.toLocaleString()}</td>
                    <td style="${stColor}; font-weight:bold">${o.status.toUpperCase()}</td>
                    <td>${new Date(o.date).toLocaleDateString()}</td>
                    <td><button class="button danger" style="padding: 5px 10px; font-size:0.8rem;" onclick="deleteOrderAdmin('${o.id}')">Borrar</button></td>
                </tr>
            `;
        });
    } catch(e) {}
}

async function deleteOrderAdmin(id) {
    if(!confirm("Seguro?")) return;
    await fetch(`${API_URL}/order/${id}`, { method:'DELETE', headers: getAuthHeaders()});
    loadAllOrdersAdmin();
    loadAdminStats();
}


/* =========================
   LÓGICA OPERACIONAL (MESERA)
   ========================= */

async function loadActiveOrders() {
    const tableCont = document.getElementById('tablesContainer');
    const ordersCont = document.getElementById('activeOrdersContainer');
    if(!tableCont || !ordersCont) return;

    try {
        const response = await fetch(`${API_URL}/orders`, { headers: getAuthHeaders() });
        const data = await response.json();
        
        let mesasHtml = '';
        const ocupadas = data.orders.filter(o => o.status !== "entregado" && o.status !== "pagado").map(o => o.table.toString());

        for(let i=1; i<=15; i++) {
            if(ocupadas.includes(i.toString())) {
                mesasHtml += `<div class="table-card ocupada">Mesa ${i}</div>`;
            } else {
                mesasHtml += `<div class="table-card libre">Mesa ${i}</div>`;
            }
        }
        tableCont.innerHTML = mesasHtml;

        // Render Pedidos Activos
        const activos = data.orders.filter(o => o.status !== "entregado" && o.status !== "pagado");
        if(activos.length === 0) {
             ordersCont.innerHTML = '<p>Todo despejado. No hay pedidos activos.</p>';
        } else {
             let ordHtml = '';
             activos.forEach(o => {
                 let itemsList = o.items.map(i => `${i.name}`).join(", ");
                 ordHtml += `
                    <div class="order-item ${o.status}">
                        <div>
                            <h3 style="margin-bottom:5px">Mesa ${o.table} - ${o.name}</h3>
                            <p style="font-size:0.9rem; color:var(--text-muted);">${itemsList}</p>
                            <p style="font-size:0.8rem; margin-top:5px;"><strong>Fase:</strong> ${o.status.toUpperCase()}</p>
                        </div>
                        <div style="display:flex; flex-direction:column; gap:5px;">
                            ${o.status === "pendiente" ? `<button class="button" onclick="cambiarEstadoPedido('${o.id}', 'listo')">Marcar Listo ✅</button>` : ''}
                            ${o.status === "listo" ? `<button class="button success" onclick="cambiarEstadoPedido('${o.id}', 'entregado')">Entregar a Mesa 🍽️</button>` : ''}
                        </div>
                    </div>
                 `;
             });
             ordersCont.innerHTML = ordHtml;
        }

    } catch (e) { console.error(e); }
}

async function cambiarEstadoPedido(id, nuevoEstado) {
    try {
        await fetch(`${API_URL}/order/${id}`, {
            method: "PUT",
            headers: {
                "Content-Type": "application/json",
                ...getAuthHeaders()
            },
            body: JSON.stringify({ status: nuevoEstado })
        });
        showToast("Estado actualizado");
        loadActiveOrders();
    } catch(error) {
        showToast("Error al actualizar", "error");
    }
}

/* =========================
   LÓGICA CATEGORÍAS (ADMIN)
   ========================= */
async function loadAllCategoriesAdmin() {
    const tbody = document.getElementById('categoriesTableBody');
    const select = document.getElementById('prodCategory');
    if(!tbody && !select) return;

    try {
        const response = await fetch(`${API_URL}/categories`);
        const data = await response.json();
        if(!response.ok || !data.categories) throw new Error();

        if (tbody) {
            tbody.innerHTML = '';
            data.categories.forEach(c => {
                tbody.innerHTML += `
                    <tr>
                        <td>${c.name}</td>
                        <td style="display:flex; gap:10px;">
                            <button class="button warning" style="padding: 5px 10px; font-size:0.8rem;" onclick="editCategory('${c.id}', '${c.name}')">Editar ✏️</button>
                            <button class="button danger" style="padding: 5px 10px; font-size:0.8rem;" onclick="deleteCategory('${c.id}')">Borrar</button>
                        </td>
                    </tr>
                `;
            });
        }
        if (select) {
            select.innerHTML = '<option value="" disabled selected>Selecciona una categoría...</option>';
            data.categories.forEach(c => {
                select.innerHTML += `<option value="${c.name}">${c.name}</option>`;
            });
        }
    } catch(e) {
        if(tbody) tbody.innerHTML = '<tr><td colspan="2">Error al cargar.</td></tr>';
    }
}

let currentEditCategoryId = null;

function editCategory(id, name) {
    currentEditCategoryId = id;
    document.getElementById('newCategoryName').value = name;
    document.getElementById('btnSaveCategory').innerText = 'Guardar';
}

async function saveCategory(e) {
    if(e) e.preventDefault();
    const name = document.getElementById('newCategoryName').value;
    const url = currentEditCategoryId ? `${API_URL}/categories/${currentEditCategoryId}` : `${API_URL}/categories`;
    const method = currentEditCategoryId ? 'PUT' : 'POST';

    try {
        const res = await fetch(url, {
            method: method,
            headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
            body: JSON.stringify({ name })
        });
        if(res.ok) {
            showToast("Categoría guardada");
            document.getElementById('newCategoryName').value = '';
            document.getElementById('btnSaveCategory').innerText = 'Añadir';
            currentEditCategoryId = null;
            loadAllCategoriesAdmin();
            loadAllProductsAdmin(); // Reload products to fetch new cascaded names
        } else {
            showToast("Hubo un error", "error");
        }
    } catch(e) {}
}

async function deleteCategory(id) {
    if(!confirm("¿Seguro que deseas eliminarla?")) return;
    try {
        await fetch(`${API_URL}/categories/${id}`, { method: 'DELETE', headers: getAuthHeaders() });
        showToast("Categoría eliminada");
        loadAllCategoriesAdmin();
    } catch(e){}
}

/* =========================
   LÓGICA EVENTOS
   ========================= */
async function loadEventsPublic() {
    const container = document.getElementById('eventsContainer');
    if(!container) return;
    try {
        const res = await fetch(`${API_URL}/events`);
        const data = await res.json();
        container.innerHTML = '';
        data.events.forEach(ev => {
            container.innerHTML += `
                <div class="stat-card" style="text-align: left; padding: 0; overflow: hidden; border-color: var(--warning);">
                    <img src="${ev.imageUrl}" style="width: 100%; height: 200px; object-fit: cover;" alt="${ev.title}">
                    <div style="padding: 20px;">
                        <span class="badge" style="background: var(--warning); color: #000; margin-bottom: 10px;">${ev.badge}</span>
                        <h3>${ev.title}</h3>
                        <p style="font-size: 0.9rem; margin-top: 10px;">${ev.description}</p>
                        <a href="${ev.link}" class="button" style="margin-top: 15px; width: 100%; text-align: center;">${ev.buttonText}</a>
                    </div>
                </div>
            `;
        });
    } catch(e) {}
}

async function loadAllEventsAdmin() {
    const tbody = document.getElementById('eventsTableBody');
    if(!tbody) return;
    try {
        const response = await fetch(`${API_URL}/events`);
        const data = await response.json();
        tbody.innerHTML = '';
        data.events.forEach(ev => {
            tbody.innerHTML += `
                <tr>
                    <td><img src="${ev.imageUrl}" width="40" height="40" style="border-radius:5px; object-fit:cover;"></td>
                    <td><strong>${ev.title}</strong></td>
                    <td>${ev.badge}</td>
                    <td>
                        <button class="button warning" style="padding: 5px 10px; font-size:0.8rem;" onclick="editEvent('${ev.id}')">Editar</button>
                        <button class="button danger" style="padding: 5px 10px; font-size:0.8rem;" onclick="deleteEvent('${ev.id}')">Borrar</button>
                    </td>
                </tr>
            `;
        });
        window.adminEventsCache = data.events;
    } catch(e) {}
}

async function saveEvent(e) {
    if(e) e.preventDefault();
    const id = document.getElementById('eventId').value;
    const eventData = {
        title: document.getElementById('eventTitle').value,
        description: document.getElementById('eventDesc').value,
        badge: document.getElementById('eventBadge').value,
        imageUrl: document.getElementById('eventImage').value,
        buttonText: document.getElementById('eventButtonText').value,
        link: document.getElementById('eventLink').value
    };

    const url = id ? `${API_URL}/events/${id}` : `${API_URL}/events`;
    const method = id ? 'PUT' : 'POST';

    try {
        const res = await fetch(url, {
            method: method,
            headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
            body: JSON.stringify(eventData)
        });
        if(res.ok) {
            showToast("Evento guardado");
            closeModal('modalEvent');
            loadAllEventsAdmin();
        }
    } catch(e) {}
}

function editEvent(id) {
    const ev = window.adminEventsCache.find(x => x.id === id);
    if(!ev) return;
    document.getElementById('eventId').value = ev.id;
    document.getElementById('eventTitle').value = ev.title;
    document.getElementById('eventDesc').value = ev.description;
    document.getElementById('eventBadge').value = ev.badge;
    document.getElementById('eventImage').value = ev.imageUrl;
    document.getElementById('eventButtonText').value = ev.buttonText;
    document.getElementById('eventLink').value = ev.link;
    openModal('modalEvent');
}

async function deleteEvent(id) {
    if(!confirm("¿Borrar evento?")) return;
    await fetch(`${API_URL}/events/${id}`, { method: 'DELETE', headers: getAuthHeaders() });
    loadAllEventsAdmin();
}
