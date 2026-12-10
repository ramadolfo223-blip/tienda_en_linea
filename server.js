require('dotenv').config();
const { requireAuth } = require('./middleware/auth');
const express = require('express');
const cors = require('cors');
const { supabase, firestore } = require('./db');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Ruta de prueba: consulta las dos bases
app.get('/api/salud', async (req, res) => {
  try {
    const { data, error } = await supabase.from('productos').select('*').limit(1);
    if (error) throw error;
    const snap = await firestore.collection('carritos').limit(1).get();
    res.json({
      supabase: 'conectado',
      producto_ejemplo: data,
      firestore: 'conectado',
      carritos_encontrados: snap.size
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/yo', requireAuth, (req, res) => res.json(req.usuario));
// Rutas del CRUD híbrido
app.use('/api/productos', require('./routes/productos'));
app.use('/api/carrito', require('./routes/carrito'));
app.use('/api/ordenes', require('./routes/ordenes'));
app.use('/api/resenas', require('./routes/resenas'));

// Manejo de errores inesperados
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: err.message });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Servidor en http://localhost:${PORT}`));