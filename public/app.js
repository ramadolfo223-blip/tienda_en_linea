// ===== Configuración =====
const SUPABASE_URL = 'https://arjcgkjjrspzoowecoic.supabase.co';
const SUPABASE_KEY = 'sb_publishable_gQ8qFuoEtIUhPa9Af6UiVw_GOx62Art';
const ESTADOS = ['pendiente', 'confirmada', 'enviada', 'entregada'];

const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
let yo = null; // datos del usuario con sesión: usuario_id, nombre, rol

// ===== Utilidades =====
const $ = (id) => document.getElementById(id);

function esc(t) {
  return String(t ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function fechaFS(f) {
  return f && f._seconds ? new Date(f._seconds * 1000).toLocaleDateString('es-MX') : '';
}

let temporizador;
function aviso(texto, error = false) {
  const a = $('aviso');
  a.textContent = texto;
  a.className = error ? 'error' : 'ok';
  a.hidden = false;
  clearTimeout(temporizador);
  temporizador = setTimeout(() => (a.hidden = true), 4000);
}

// Todas las peticiones a la API pasan por aquí y llevan el token
async function api(ruta, metodo = 'GET', cuerpo) {
  const { data } = await sb.auth.getSession();
  const headers = { 'Content-Type': 'application/json' };
  if (data.session) headers.Authorization = 'Bearer ' + data.session.access_token;

  const res = await fetch('/api' + ruta, {
    method: metodo,
    headers,
    body: cuerpo ? JSON.stringify(cuerpo) : undefined
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || 'Error ' + res.status);
  return json;
}

// ===== Sesión =====
function mostrarLogin() {
  $('vistaLogin').hidden = false;
  $('vistaApp').hidden = true;
  $('sesion').hidden = true;
}

function mostrarApp() {
  $('vistaLogin').hidden = true;
  $('vistaApp').hidden = false;
  $('sesion').hidden = false;
  $('quien').textContent = `${yo.nombre} (${yo.rol})`;
  $('tabAdmin').hidden = yo.rol !== 'admin';
  ir('catalogo');
}

async function login() {
  const email = $('email').value.trim();
  const password = $('password').value;
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) return aviso('Correo o contraseña incorrectos', true);
  try {
    yo = await api('/yo');
    mostrarApp();
  } catch (e) {
    aviso(e.message, true);
  }
}

async function salir() {
  await sb.auth.signOut();
  yo = null;
  $('password').value = '';
  mostrarLogin();
}

async function iniciar() {
  const { data } = await sb.auth.getSession();
  if (!data.session) return mostrarLogin();
  try {
    yo = await api('/yo');
    mostrarApp();
  } catch {
    await sb.auth.signOut();
    mostrarLogin();
  }
}

// ===== Navegación =====
const vistas = { catalogo: verCatalogo, carrito: verCarrito, ordenes: verOrdenes, admin: verAdmin };

async function ir(nombre) {
  try {
    await vistas[nombre]();
  } catch (e) {
    aviso(e.message, true);
  }
}

// ===== Catálogo y reseñas =====
async function verCatalogo() {
  const productos = await api('/productos');
  $('contenido').innerHTML = '<h2>Catálogo</h2><div class="grid">' + productos.map((p) => `
    <div class="card">
      <h3>${esc(p.nombre)}</h3>
      <p class="muted">${esc(p.categorias?.nombre || '')}</p>
      <p class="precio">$${Number(p.precio).toFixed(2)}</p>
      <p>Stock: ${p.stock}</p>
      <input type="number" id="cant-${p.producto_id}" value="1" min="1" max="${p.stock}">
      <button onclick="agregar(${p.producto_id})" ${p.stock < 1 ? 'disabled' : ''}>Agregar al carrito</button>
      <button class="sec" onclick="verResenas(${p.producto_id})">Reseñas</button>
      <div id="res-${p.producto_id}"></div>
    </div>`).join('') + '</div>';
}

async function agregar(id) {
  const cantidad = parseInt($('cant-' + id).value, 10);
  try {
    await api(`/carrito/${yo.usuario_id}/items`, 'POST', { producto_id: id, cantidad });
    aviso('Producto agregado al carrito');
  } catch (e) {
    aviso(e.message, true);
  }
}

async function verResenas(id) {
  const caja = $('res-' + id);
  if (caja.innerHTML) { caja.innerHTML = ''; return; }
  try {
    const p = await api('/productos/' + id);
    const lista = p.resenas.map((r) => `
      <div class="resena">
        <strong>${'★'.repeat(r.calificacion)}${'☆'.repeat(5 - r.calificacion)}</strong>
        <span class="muted">${fechaFS(r.fecha)}</span>
        <p>${esc(r.comentario)}</p>
        ${(r.respuestas || []).map((x) => `<p class="respuesta">↳ Tienda: ${esc(x.texto)}</p>`).join('')}
        ${yo.rol === 'admin' ? `
          <input id="resp-${r.id}" placeholder="Responder...">
          <button class="sec" onclick="responder('${r.id}', ${id})">Responder</button>` : ''}
        ${(r.usuario_id === yo.usuario_id || yo.rol === 'admin') ? `
          <button class="peligro" onclick="borrarResena('${r.id}', ${id})">Eliminar</button>` : ''}
      </div>`).join('') || '<p class="muted">Aún no hay reseñas.</p>';

    caja.innerHTML = lista + `
      <h4>Escribe tu reseña</h4>
      <select id="cal-${id}"><option>5</option><option>4</option><option>3</option><option>2</option><option>1</option></select>
      <input id="com-${id}" placeholder="Tu comentario">
      <button onclick="crearResena(${id})">Publicar</button>`;
  } catch (e) {
    aviso(e.message, true);
  }
}

async function refrescarResenas(id) {
  $('res-' + id).innerHTML = '';
  await verResenas(id);
}

async function crearResena(id) {
  try {
    await api('/resenas', 'POST', {
      producto_id: id,
      calificacion: parseInt($('cal-' + id).value, 10),
      comentario: $('com-' + id).value
    });
    aviso('Reseña publicada');
    refrescarResenas(id);
  } catch (e) {
    aviso(e.message, true);
  }
}

async function responder(rid, pid) {
  const texto = $('resp-' + rid).value.trim();
  if (!texto) return;
  try {
    await api(`/resenas/${rid}/respuestas`, 'POST', { texto });
    aviso('Respuesta agregada');
    refrescarResenas(pid);
  } catch (e) {
    aviso(e.message, true);
  }
}

async function borrarResena(rid, pid) {
  if (!confirm('¿Eliminar esta reseña?')) return;
  try {
    await api('/resenas/' + rid, 'DELETE');
    aviso('Reseña eliminada');
    refrescarResenas(pid);
  } catch (e) {
    aviso(e.message, true);
  }
}

// ===== Carrito =====
async function verCarrito() {
  const c = await api('/carrito/' + yo.usuario_id);
  const items = c.items || [];
  if (items.length === 0) {
    $('contenido').innerHTML = '<h2>Carrito</h2><p>Tu carrito está vacío.</p>';
    return;
  }
  const total = items.reduce((s, i) => s + i.precio * i.cantidad, 0);
  $('contenido').innerHTML = `
    <h2>Carrito</h2>
    <table>
      <tr><th>Producto</th><th>Cantidad</th><th>Precio</th><th>Subtotal</th><th></th></tr>
      ${items.map((i) => `
        <tr>
          <td>${esc(i.nombre)}</td>
          <td>${i.cantidad}</td>
          <td>$${Number(i.precio).toFixed(2)}</td>
          <td>$${(i.precio * i.cantidad).toFixed(2)}</td>
          <td><button class="peligro" onclick="quitar(${i.producto_id})">Quitar</button></td>
        </tr>`).join('')}
    </table>
    <p class="total">Total: $${total.toFixed(2)}</p>
    <button onclick="comprar()">Finalizar compra</button>
    <button class="sec" onclick="vaciar()">Vaciar carrito</button>`;
}

async function quitar(id) {
  try {
    await api(`/carrito/${yo.usuario_id}/items/${id}`, 'DELETE');
    ir('carrito');
  } catch (e) {
    aviso(e.message, true);
  }
}

async function vaciar() {
  try {
    await api('/carrito/' + yo.usuario_id, 'DELETE');
    ir('carrito');
  } catch (e) {
    aviso(e.message, true);
  }
}

async function comprar() {
  try {
    const r = await api('/ordenes', 'POST', {});
    aviso(`Orden #${r.orden.orden_id} creada`);
    ir('ordenes');
  } catch (e) {
    aviso(e.message, true);
  }
}

// ===== Mis órdenes =====
async function verOrdenes() {
  const ordenes = await api('/ordenes/usuario/' + yo.usuario_id);
  $('contenido').innerHTML = '<h2>Mis órdenes</h2>' + (ordenes.map((o) => `
    <div class="orden">
      <strong>Orden #${o.orden_id}</strong> · ${new Date(o.fecha).toLocaleString('es-MX')}
      · Estado: <strong>${esc(o.estado)}</strong> · Total: $${Number(o.total).toFixed(2)}
      <ul>
        ${o.detalle_orden.map((d) =>
          `<li>${esc(d.productos?.nombre || 'Producto')} × ${d.cantidad} ($${Number(d.precio_unitario).toFixed(2)} c/u)</li>`).join('')}
      </ul>
    </div>`).join('') || '<p>Aún no tienes órdenes.</p>');
}

// ===== Administración =====
async function verAdmin() {
  const [productos, ordenes] = await Promise.all([api('/productos'), api('/ordenes')]);
  $('contenido').innerHTML = `
    <h2>Administración</h2>

    <h3>Nuevo producto</h3>
    <div class="fila">
      <input id="n-nombre" placeholder="Nombre">
      <input id="n-precio" type="number" step="0.01" placeholder="Precio">
      <input id="n-stock" type="number" placeholder="Stock">
      <input id="n-cat" type="number" placeholder="Categoría (1 a 3)">
      <button onclick="crearProducto()">Crear</button>
    </div>
    <p class="muted">Categorías: 1 = Electrónica, 2 = Accesorios, 3 = Hogar</p>

    <h3>Productos</h3>
    <table>
      <tr><th>ID</th><th>Nombre</th><th>Precio</th><th>Stock</th><th></th></tr>
      ${productos.map((p) => `
        <tr>
          <td>${p.producto_id}</td>
          <td>${esc(p.nombre)}</td>
          <td><input id="p-precio-${p.producto_id}" type="number" step="0.01" value="${p.precio}"></td>
          <td><input id="p-stock-${p.producto_id}" type="number" value="${p.stock}"></td>
          <td>
            <button onclick="guardarProducto(${p.producto_id})">Guardar</button>
            <button class="peligro" onclick="borrarProducto(${p.producto_id})">Eliminar</button>
          </td>
        </tr>`).join('')}
    </table>

    <h3>Todas las órdenes</h3>
    <table>
      <tr><th>Orden</th><th>Cliente</th><th>Total</th><th>Estado</th><th></th></tr>
      ${ordenes.map((o) => `
        <tr>
          <td>#${o.orden_id}</td>
          <td>${esc(o.usuarios?.nombre || '')}</td>
          <td>$${Number(o.total).toFixed(2)}</td>
          <td>
            <select onchange="cambiarEstado(${o.orden_id}, this.value)">
              ${ESTADOS.map((e) => `<option ${e === o.estado ? 'selected' : ''}>${e}</option>`).join('')}
            </select>
          </td>
          <td><button class="peligro" onclick="borrarOrden(${o.orden_id})">Eliminar</button></td>
        </tr>`).join('')}
    </table>`;
}

async function crearProducto() {
  try {
    await api('/productos', 'POST', {
      nombre: $('n-nombre').value.trim(),
      precio: parseFloat($('n-precio').value),
      stock: parseInt($('n-stock').value, 10),
      categoria_id: parseInt($('n-cat').value, 10)
    });
    aviso('Producto creado');
    ir('admin');
  } catch (e) {
    aviso(e.message, true);
  }
}

async function guardarProducto(id) {
  try {
    await api('/productos/' + id, 'PUT', {
      precio: parseFloat($('p-precio-' + id).value),
      stock: parseInt($('p-stock-' + id).value, 10)
    });
    aviso('Producto actualizado');
  } catch (e) {
    aviso(e.message, true);
  }
}

async function borrarProducto(id) {
  if (!confirm('¿Eliminar este producto y sus reseñas?')) return;
  try {
    const r = await api('/productos/' + id, 'DELETE');
    aviso(`Producto eliminado (${r.resenas_eliminadas} reseñas borradas)`);
    ir('admin');
  } catch (e) {
    aviso(e.message, true);
  }
}

async function cambiarEstado(id, estado) {
  try {
    await api(`/ordenes/${id}/estado`, 'PUT', { estado });
    aviso('Estado actualizado');
  } catch (e) {
    aviso(e.message, true);
  }
}

async function borrarOrden(id) {
  if (!confirm('¿Eliminar esta orden? El stock se devolverá.')) return;
  try {
    await api('/ordenes/' + id, 'DELETE');
    aviso('Orden eliminada');
    ir('admin');
  } catch (e) {
    aviso(e.message, true);
  }
}

// ===== Arranque =====
$('btnEntrar').onclick = login;
$('btnSalir').onclick = salir;
$('password').addEventListener('keydown', (e) => e.key === 'Enter' && login());
document.querySelectorAll('nav button').forEach((b) => (b.onclick = () => ir(b.dataset.vista)));
iniciar();