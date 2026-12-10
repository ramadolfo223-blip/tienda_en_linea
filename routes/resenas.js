const { requireAuth, requireAdmin } = require('../middleware/auth');
const express = require('express');
const { FieldValue } = require('firebase-admin/firestore');
const { supabase, firestore } = require('../db');
const router = express.Router();

const coleccion = firestore.collection('reseñas');

// CREAR reseña (valida usuario y producto en SQL, guarda en Firestore)
router.post('/', requireAuth, async (req, res) => {
  const { producto_id, calificacion, comentario } = req.body;
  const usuario_id = req.usuario.usuario_id;
  if (!Number.isInteger(calificacion) || calificacion < 1 || calificacion > 5) {
    return res.status(400).json({ error: 'La calificación debe ser un entero de 1 a 5' });
  }

  const { data: usuario } = await supabase
    .from('usuarios').select('usuario_id').eq('usuario_id', usuario_id).maybeSingle();
  if (!usuario) return res.status(404).json({ error: 'El usuario no existe' });

  const { data: producto } = await supabase
    .from('productos').select('producto_id').eq('producto_id', producto_id).maybeSingle();
  if (!producto) return res.status(404).json({ error: 'El producto no existe' });

  const ref = await coleccion.add({
    producto_id, usuario_id, calificacion,
    comentario: comentario || '',
    fecha: new Date(),
    respuestas: []
  });
  res.status(201).json({ id: ref.id });
});

// LEER las reseñas de un producto (Firestore)
router.get('/producto/:producto_id', async (req, res) => {
  const snap = await coleccion.where('producto_id', '==', Number(req.params.producto_id)).get();
  res.json(snap.docs.map(d => ({ id: d.id, ...d.data() })));
});

// ACTUALIZAR calificación o comentario (Firestore)
router.put('/:id', requireAuth, async (req, res) => {
  const ref = coleccion.doc(req.params.id);
  const doc = await ref.get();
  if (!doc.exists) return res.status(404).json({ error: 'Reseña no encontrada' });
    if (doc.data().usuario_id !== req.usuario.usuario_id && req.usuario.rol !== 'admin') {
    return res.status(403).json({ error: 'Solo puedes modificar tus propias reseñas' });
  }

  const { calificacion, comentario } = req.body;
  const cambios = {};
  if (calificacion !== undefined) cambios.calificacion = calificacion;
  if (comentario !== undefined) cambios.comentario = comentario;
  await ref.update(cambios);
  res.json({ mensaje: 'Reseña actualizada' });
});

// AGREGAR una respuesta anidada (valida usuario en SQL, guarda en Firestore)
router.post('/:id/respuestas', requireAuth, requireAdmin, async (req, res) => {
  const { texto } = req.body;
  const usuario_id = req.usuario.usuario_id;
  const { data: usuario } = await supabase
    .from('usuarios').select('usuario_id').eq('usuario_id', usuario_id).maybeSingle();
  if (!usuario) return res.status(404).json({ error: 'El usuario no existe' });

  const ref = coleccion.doc(req.params.id);
  const doc = await ref.get();
  if (!doc.exists) return res.status(404).json({ error: 'Reseña no encontrada' });

  await ref.update({
    respuestas: FieldValue.arrayUnion({ usuario_id, texto, fecha: new Date() })
  });
  res.status(201).json({ mensaje: 'Respuesta agregada' });
});

// ELIMINAR reseña (Firestore)
router.delete('/:id', requireAuth, async (req, res) => {
  const ref = coleccion.doc(req.params.id);
  const doc = await ref.get();
  if (!doc.exists) return res.status(404).json({ error: 'Reseña no encontrada' });
  await ref.delete();
    if (doc.data().usuario_id !== req.usuario.usuario_id && req.usuario.rol !== 'admin') {
    return res.status(403).json({ error: 'Solo puedes modificar tus propias reseñas' });
  }
  res.json({ mensaje: 'Reseña eliminada' });
});

module.exports = router;