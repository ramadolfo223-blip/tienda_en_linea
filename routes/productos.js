const { requireAuth, requireAdmin } = require('../middleware/auth');
const express = require('express');
const { supabase, firestore } = require('../db');
const router = express.Router();

// LEER todos los productos (SQL)
router.get('/', async (req, res) => {
  const { data, error } = await supabase
    .from('productos')
    .select('*, categorias(nombre)')
    .order('producto_id');
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// LEER un producto (SQL) junto con sus reseñas (Firestore)
router.get('/:id', async (req, res) => {
  const id = Number(req.params.id);
  const { data: producto, error } = await supabase
    .from('productos')
    .select('*, categorias(nombre)')
    .eq('producto_id', id)
    .single();
  if (error) return res.status(404).json({ error: 'Producto no encontrado' });

  const snap = await firestore.collection('reseñas').where('producto_id', '==', id).get();
  const resenas = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  res.json({ ...producto, resenas });
});

// CREAR producto (SQL)
router.post('/', requireAuth, requireAdmin, async (req, res) => {
  const { categoria_id, nombre, precio, stock } = req.body;
  const { data, error } = await supabase
    .from('productos')
    .insert({ categoria_id, nombre, precio, stock })
    .select()
    .single();
  if (error) return res.status(400).json({ error: error.message });
  res.status(201).json(data);
});

// ACTUALIZAR producto (SQL)
router.put('/:id', requireAuth, requireAdmin, async (req, res) => {
  const { categoria_id, nombre, precio, stock } = req.body;
  const cambios = { categoria_id, nombre, precio, stock };
  Object.keys(cambios).forEach(k => cambios[k] === undefined && delete cambios[k]);

  const { data, error } = await supabase
    .from('productos')
    .update(cambios)
    .eq('producto_id', req.params.id)
    .select()
    .single();
  if (error) return res.status(400).json({ error: error.message });
  res.json(data);
});

// ELIMINAR producto (SQL) y sus reseñas (Firestore)
router.delete('/:id', requireAuth, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const { error } = await supabase.from('productos').delete().eq('producto_id', id);
  if (error) {
    return res.status(400).json({
      error: 'No se pudo eliminar (puede que el producto ya esté en alguna orden): ' + error.message
    });
  }

  const snap = await firestore.collection('reseñas').where('producto_id', '==', id).get();
  const batch = firestore.batch();
  snap.docs.forEach(d => batch.delete(d.ref));
  await batch.commit();

  res.json({ mensaje: 'Producto eliminado', resenas_eliminadas: snap.size });
});

module.exports = router;