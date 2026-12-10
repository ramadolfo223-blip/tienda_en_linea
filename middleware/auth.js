const { supabase } = require('../db');

// Exige que el usuario haya iniciado sesión
async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Debes iniciar sesión' });

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) {
    return res.status(401).json({ error: 'Sesión inválida o expirada' });
  }

  const { data: perfil } = await supabase
    .from('usuarios')
    .select('usuario_id, nombre, email, rol')
    .eq('usuario_id', data.user.id)
    .maybeSingle();
  if (!perfil) return res.status(403).json({ error: 'El usuario no tiene perfil' });

  req.usuario = perfil;
  next();
}

// Exige que el usuario sea administrador
function requireAdmin(req, res, next) {
  if (req.usuario.rol !== 'admin') {
    return res.status(403).json({ error: 'Solo administradores' });
  }
  next();
}

// Un cliente solo puede ver lo suyo; el admin puede ver todo
function soloPropioOAdmin(req, res, next) {
  if (req.usuario.rol === 'admin' || req.usuario.usuario_id === req.params.usuario_id) {
    return next();
  }
  res.status(403).json({ error: 'No puedes acceder a datos de otro usuario' });
}

module.exports = { requireAuth, requireAdmin, soloPropioOAdmin };