# Tienda en línea: arquitectura híbrida SQL + NoSQL

Aplicación web de tienda en línea con dos bases de datos en la nube:

- **PostgreSQL (Supabase):** usuarios, categorías, productos, órdenes y detalle de órdenes.
- **Firestore (Firebase):** carritos temporales y reseñas con respuestas anidadas.

Ambas se vinculan con `usuario_id` y `producto_id`.

## Tecnologías
Node.js, Express, Supabase (PostgreSQL + Auth), Firebase Firestore, HTML/CSS/JS.

## Ejecutar localmente
1. `npm install`
2. Crear un archivo `.env` con `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` y `PORT`.
3. Colocar `firebase-key.json` en la raíz.
4. `npm start`
5. Abrir http://localhost:3000

## Estructura
- `routes/`: endpoints del CRUD híbrido
- `middleware/`: autenticación y roles
- `public/`: interfaz web
- `db.js`: conexión a ambas bases