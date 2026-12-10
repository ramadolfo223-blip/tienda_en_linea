const { requireAuth, soloPropioOAdmin } = require('../middleware/auth');
const express = require('express');
const { supabase, firestore } = require('../db');
const router = express.Router();
router.use('/:usuario_id', requireAuth, soloPropioOAdmin);

const carritoRef = (usuario_id) => firestore.collection('carritos').doc(usuario_id);

// LEER el carrito (Firestore)
router.get('/:usuario_id', async (req, res) => {
  const doc = await carritoRef(req.params.usuario_id).get();
  if (!doc.exists) return res.json({ usuario_id: req.params.usuario_id, items: [] });
  res.json(doc.data());
});

// AGREGAR producto al carrito (valida en SQL, guarda en Firestore)
router.post('/:usuario_id/items', async (req, res) => {
  const { usuario_id } = req.params;
  const { producto_id, cantidad } = req.body;
  if (!producto_id || !Number.isInteger(cantidad) || cantidad < 1) {
    return res.status(400).json({ error: 'Se requiere producto_id y cantidad (entero mayor a 0)' });
  }

  const { data: usuario } = await supabase
    .from('usuarios').select('usuario_id').eq('usuario_id', usuario_id).maybeSingle();
  if (!usuario) return res.status(404).json({ error: 'El usuario no existe' });

  const { data: producto } = await supabase
    .from('productos').select('producto_id, nombre, precio, stock')
    .eq('producto_id', producto_id).maybeSingle();
  if (!producto) return res.status(404).json({ error: 'El producto no existe' });

  const ref = carritoRef(usuario_id);
  const doc = await ref.get();
  const items = doc.exists ? (doc.data().items || []) : [];

  const existente = items.find(i => i.producto_id === producto.producto_id);
  const nuevaCantidad = (existente ? existente.cantidad : 0) + cantidad;
  if (nuevaCantidad > producto.stock) {
    return res.status(400).json({ error: `Stock insuficiente (disponible: ${producto.stock})` });
  }

  if (existente) {
    existente.cantidad = nuevaCantidad;
  } else {
    items.push({
      producto_id: producto.producto_id,
      nombre: producto.nombre,
      cantidad,
      precio: Number(producto.precio)
    });
  }

  await ref.set({ usuario_id, items, actualizado_en: new Date() });
  res.json({ usuario_id, items });
});

// QUITAR un producto del carrito (Firestore)
router.delete('/:usuario_id/items/:producto_id', async (req, res) => {
  const { usuario_id } = req.params;
  const producto_id = Number(req.params.producto_id);
  const ref = carritoRef(usuario_id);
  const doc = await ref.get();
  if (!doc.exists) return res.status(404).json({ error: 'El carrito no existe' });

  const items = (doc.data().items || []).filter(i => i.producto_id !== producto_id);
  await ref.set({ usuario_id, items, actualizado_en: new Date() });
  res.json({ usuario_id, items });
});

// VACIAR el carrito (Firestore)
router.delete('/:usuario_id', async (req, res) => {
  await carritoRef(req.params.usuario_id).delete();
  res.json({ mensaje: 'Carrito vaciado' });
});

module.exports = router;