import express from 'express';
import dotenv from 'dotenv';
import fetch from 'node-fetch'; // Necesario para Node 18 o inferior
import sqlite3 from 'sqlite3';
import { open } from 'sqlite';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
const UA = process.env.USER_AGENT || 'LabUCSM/1.0 (laboratorio academico)';

app.use(express.json());
app.use(express.static('public')); // Carpeta donde está tu HTML

// ── Helper: fetch con User-Agent ──
const osmFetch = (url) =>
  fetch(url, { headers: { 'User-Agent': UA } }).then((r) => r.json());

// ── Helper: abrir conexión a SQLite ──
async function openDB() {
  return open({
    filename: './historial.db',
    driver: sqlite3.Database,
  });
}

// ── Endpoint 1: Geocodificación inversa (Nominatim) ──
app.get('/api/geocode', async (req, res) => {
  const { lat, lon } = req.query;
  if (!lat || !lon) return res.status(400).json({ error: 'Se requieren lat y lon' });

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json`;
    const data = await osmFetch(url);

    res.json({
      direccion: data.display_name,
      ciudad: data.address?.city || data.address?.town,
      pais: data.address?.country,
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ── Endpoint 2: Ruta entre dos puntos (OSRM) + guardar historial ──
app.get('/api/ruta', async (req, res) => {
  const { oLat, oLon, dLat, dLon } = req.query;
  if (!oLat || !oLon || !dLat || !dLon)
    return res.status(400).json({ error: 'Se requieren coordenadas de origen y destino' });

  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${oLon},${oLat};${dLon},${dLat}?overview=false`;
    const data = await osmFetch(url);

    if (data.code !== 'Ok') return res.status(502).json({ error: data.code });

    const ruta = data.routes[0];
    const resultado = {
      distancia_km: (ruta.distance / 1000).toFixed(2),
      duracion_min: (ruta.duration / 60).toFixed(1),
    };

    // Guardar en historial
    const db = await openDB();
    await db.run(`CREATE TABLE IF NOT EXISTS historial (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      oLat TEXT, oLon TEXT, dLat TEXT, dLon TEXT,
      distancia TEXT, duracion TEXT,
      fecha TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`);
    await db.run(
      `INSERT INTO historial (oLat, oLon, dLat, dLon, distancia, duracion) VALUES (?, ?, ?, ?, ?, ?)`,
      [oLat, oLon, dLat, dLon, resultado.distancia_km, resultado.duracion_min]
    );

    res.json(resultado);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ── Endpoint 3: Ver historial ──
app.get('/api/historial', async (req, res) => {
  try {
    const db = await openDB();
    const filas = await db.all('SELECT * FROM historial ORDER BY fecha DESC');
    res.json(filas);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ── Servidor ──
app.listen(PORT, () => console.log(`Servidor corriendo en http://localhost:${PORT}`));