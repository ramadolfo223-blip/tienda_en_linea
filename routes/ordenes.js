const { requireAuth, requireAdmin, soloPropioOAdmin } = require('../middleware/auth');
const express = require('express');
const { supabase, firestore } = require('../db');
const router = express.Router();

const ESTADOS = ['pendiente', 'confirmada', 'enviada', 'entregada'];

// CREAR orden a partir del carrito (Firestore -> SQL -> Firestore)
router.post('/', requireAuth, async (req, res) => {
    const usuario_id = req.usuario.usuario_id;

  // 1. Leer el carrito (Firestore)
  const cartRef = firestore.collection('carritos').doc(usuario_id);
  const cartDoc = await cartRef.get();
  const items = cartDoc.exists ? (cartDoc.data().items || []) : [];
  if (items.length === 0) return res.status(400).json({ error: 'El carrito está vacío' });

  // 2. Revisar stock y precios actuales (SQL)
  const ids = items.map(i => i.producto_id);
  const { data: productos, error: errProd } = await supabase
    .from('productos').select('producto_id, nombre, precio, stock').in('producto_id', ids);
  if (errProd) return res.status(500).json({ error: errProd.message });

  let total = 0;
  const detalle = [];
  for (const item of items) {
    const p = productos.find(x => x.producto_id === item.producto_id);
    if (!p) return res.status(400).json({ error: `El producto "${item.nombre}" ya no existe` });
    if (p.stock < item.cantidad) {
      return res.status(400).json({ error: `Stock insuficiente de "${p.nombre}" (disponible: ${p.stock})` });
    }
    total += Number(p.precio) * item.cantidad;
    detalle.push({ producto_id: p.producto_id, cantidad: item.cantidad, precio_unitario: p.precio });
  }
  total = Math.round(total * 100) / 100;

  // 3. Crear la orden (SQL)
  const { data: orden, error: errOrden } = await supabase
    .from('ordenes').insert({ usuario_id, total, estado: 'pendiente' }).select().single();
  if (errOrden) return res.status(400).json({ error: errOrden.message });

  // 4. Crear el detalle (SQL)
  const { error: errDet } = await supabase
    .from('detalle_orden').insert(detalle.map(d => ({ ...d, orden_id: orden.orden_id })));
  if (errDet) {
    await supabase.from('ordenes').delete().eq('orden_id', orden.orden_id);
    return res.status(400).json({ error: errDet.message });
  }

  // 5. Descontar stock (SQL)
  for (const item of items) {
    const p = productos.find(x => x.producto_id === item.producto_id);
    await supabase.from('productos')
      .update({ stock: p.stock - item.cantidad }).eq('producto_id', p.producto_id);
  }

  // 6. Vaciar el carrito (Firestore)
  await cartRef.delete();

  res.status(201).json({ orden, detalle });
});

// LEER todas las órdenes (SQL)
router.get('/', requireAuth, requireAdmin, async (req, res) => {
  const { data, error } = await supabase
    .from('ordenes').select('*, usuarios(nombre)').order('fecha', { ascending: false });
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// LEER las órdenes de un usuario con su detalle (SQL)
router.get('/usuario/:usuario_id', requireAuth, soloPropioOAdmin, async (req, res) => {
  const { data, error } = await supabase
    .from('ordenes')
    .select('*, detalle_orden(*, productos(nombre))')
    .eq('usuario_id', req.params.usuario_id)
    .order('fecha', { ascending: false });
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// ACTUALIZAR el estado de una orden (SQL)
router.put('/:id/estado', requireAuth, requireAdmin, async (req, res) => {
  const { estado } = req.body;
  if (!ESTADOS.includes(estado)) {
    return res.status(400).json({ error: 'Estado inválido. Usa: ' + ESTADOS.join(', ') });
  }
  const { data, error } = await supabase
    .from('ordenes').update({ estado }).eq('orden_id', req.params.id).select().single();
  if (error) return res.status(400).json({ error: error.message });
  res.json(data);
});

// ELIMINAR una orden y devolver el stock (SQL)
router.delete('/:id', requireAuth, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const { data: detalle } = await supabase
    .from('detalle_orden').select('producto_id, cantidad').eq('orden_id', id);

  const { error } = await supabase.from('ordenes').delete().eq('orden_id', id);
  if (error) return res.status(400).json({ error: error.message });

  for (const d of detalle || []) {
    const { data: p } = await supabase
      .from('productos').select('stock').eq('producto_id', d.producto_id).single();
    if (p) {
      await supabase.from('productos')
        .update({ stock: p.stock + d.cantidad }).eq('producto_id', d.producto_id);
    }
  }
  res.json({ mensaje: 'Orden eliminada y stock devuelto' });
});

module.exports = router;