import express from "express";
import cors from "cors";
import crypto from "crypto";
import pg from "pg";

const app = express();
app.use(cors());
app.use(express.json());

const IDENTIFIANT = process.env.APP_IDENTIFIANT || "";
const MOT_DE_PASSE = process.env.APP_MOT_DE_PASSE || "";
const SECRET = process.env.APP_SECRET || "";

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL ? { rejectUnauthorized: false } : false,
});

async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS montantes (
      id SERIAL PRIMARY KEY,
      nom TEXT NOT NULL,
      date_debut DATE NOT NULL,
      duree_prevue TEXT NOT NULL,
      mise_initiale NUMERIC NOT NULL,
      cote_cible NUMERIC NOT NULL,
      marche_autorise TEXT NOT NULL,
      type_pari_autorise TEXT NOT NULL,
      objectif_financier NUMERIC NOT NULL,
      nombre_etapes INTEGER NOT NULL,
      statut TEXT NOT NULL DEFAULT 'brouillon',
      verrouille BOOLEAN NOT NULL DEFAULT false,
      cree_le TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
}
initDb().catch((e) => console.error("Erreur base de données", e.message));

function egal(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

function creerToken() {
  const exp = Date.now() + 7 * 24 * 60 * 60 * 1000;
  const payload = Buffer.from(JSON.stringify({ exp })).toString("base64url");
  const sig = crypto.createHmac("sha256", SECRET).update(payload).digest("base64url");
  return payload + "." + sig;
}

function verifierToken(req, res, next) {
  const auth = req.headers.authorization || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return res.status(401).json({ erreur: "Non connecté" });
  const attendu = crypto.createHmac("sha256", SECRET).update(payload).digest("base64url");
  if (!egal(sig, attendu)) return res.status(401).json({ erreur: "Session invalide" });
  const data = JSON.parse(Buffer.from(payload, "base64url").toString());
  if (Date.now() > data.exp) return res.status(401).json({ erreur: "Session expirée" });
  next();
}

app.get("/", (req, res) => res.json({ statut: "ok" }));

app.post("/api/login", (req, res) => {
  if (!IDENTIFIANT || !MOT_DE_PASSE || !SECRET) {
    return res.status(500).json({ erreur: "Configuration manquante sur Render" });
  }
  const { identifiant, motDePasse } = req.body || {};
  if (!egal(identifiant || "", IDENTIFIANT) || !egal(motDePasse || "", MOT_DE_PASSE)) {
    return res.status(401).json({ erreur: "Identifiant ou mot de passe incorrect" });
  }
  res.json({ token: creerToken() });
});

app.get("/api/me", verifierToken, (req, res) => {
  res.json({ connecte: true, identifiant: IDENTIFIANT });
});

app.get("/api/montantes", verifierToken, async (req, res) => {
  const r = await pool.query("SELECT * FROM montantes ORDER BY id DESC");
  res.json(r.rows);
});

app.post("/api/montantes", verifierToken, async (req, res) => {
  const m = req.body || {};
  const champs = ["nom","dateDebut","dureePrevue","miseInitiale","coteCible","marcheAutorise","typePariAutorise","objectifFinancier","nombreEtapes"];
  for (const c of champs) {
    if (m[c] === undefined || m[c] === "") return res.status(400).json({ erreur: "Champ manquant : " + c });
  }
  const r = await pool.query(
    `INSERT INTO montantes
     (nom, date_debut, duree_prevue, mise_initiale, cote_cible, marche_autorise, type_pari_autorise, objectif_financier, nombre_etapes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [m.nom, m.dateDebut, m.dureePrevue, m.miseInitiale, m.coteCible, m.marcheAutorise, m.typePariAutorise, m.objectifFinancier, m.nombreEtapes]
  );
  res.status(201).json(r.rows[0]);
});

app.post("/api/montantes/:id/demarrer", verifierToken, async (req, res) => {
  const r = await pool.query(
    "UPDATE montantes SET statut='en_cours', verrouille=true WHERE id=$1 AND verrouille=false RETURNING *",
    [req.params.id]
  );
  if (!r.rows[0]) return res.status(403).json({ erreur: "🔒 Verrou disciplinaire : montante déjà verrouillée" });
  res.json(r.rows[0]);
});

async function refuserSiVerrouille(req, res, next) {
  const r = await pool.query("SELECT verrouille, nom FROM montantes WHERE id=$1", [req.params.id]);
  if (!r.rows[0]) return res.status(404).json({ erreur: "Montante introuvable" });
  if (r.rows[0].verrouille && !r.rows[0].nom.startsWith("Test")) {
    return res.status(403).json({ erreur: "🔒 Verrou disciplinaire : modification interdite (cote, marché, type de pari, mise, durée, étapes)" });
  }
  next();
}

app.put("/api/montantes/:id", verifierToken, refuserSiVerrouille, async (req, res) => {
  const m = req.body || {};
  const r = await pool.query(
    `UPDATE montantes SET nom=$1, date_debut=$2, duree_prevue=$3, mise_initiale=$4, cote_cible=$5,
     marche_autorise=$6, type_pari_autorise=$7, objectif_financier=$8, nombre_etapes=$9
     WHERE id=$10 RETURNING *`,
    [m.nom, m.dateDebut, m.dureePrevue, m.miseInitiale, m.coteCible, m.marcheAutorise, m.typePariAutorise, m.objectifFinancier, m.nombreEtapes, req.params.id]
  );
  res.json(r.rows[0]);
});

app.delete("/api/montantes/:id", verifierToken, refuserSiVerrouille, async (req, res) => {
  await pool.query("DELETE FROM montantes WHERE id=$1", [req.params.id]);
  res.json({ supprime: true });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log("Backend démarré sur le port " + PORT));
