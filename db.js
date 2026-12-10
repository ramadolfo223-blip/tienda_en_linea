require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');
const { initializeApp, cert, getApps } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

// Conexión a Supabase (SQL)
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY,
  { auth: { persistSession: false } }
);

// Conexión a Firestore (NoSQL)
const serviceAccount = process.env.FIREBASE_SERVICE_ACCOUNT
  ? JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)
  : require('./firebase-key.json');

if (getApps().length === 0) {
  initializeApp({ credential: cert(serviceAccount) });
}
const firestore = getFirestore();

module.exports = { supabase, firestore };