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
    );
    CREATE TABLE IF NOT EXISTS historique (
      id SERIAL PRIMARY KEY,
      type TEXT NOT NULL,
      description TEXT NOT NULL,
      cree_le TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS paris (
      id SERIAL PRIMARY KEY,
      montante_id INTEGER NOT NULL REFERENCES montantes(id),
      etape INTEGER NOT NULL,
      mise NUMERIC NOT NULL,
      cote NUMERIC NOT NULL,
      marche TEXT NOT NULL,
      type_pari TEXT NOT NULL,
      resultat TEXT NOT NULL DEFAULT 'en_attente',
      gain NUMERIC NOT NULL DEFAULT 0,
      cree_le TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS pauses (
      id SERIAL PRIMARY KEY,
      raison TEXT NOT NULL,
      fin TIMESTAMPTZ NOT NULL,
      cree_le TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}
initDb().catch((e) => console.error("Erreur base de données", e.message));

async function log(type, description) {
  await pool.query("INSERT INTO historique (type, description) VALUES ($1,$2)", [type, description]);
}

async function imposerPause(heures, raison) {
  const fin = new Date(Date.now() + heures * 60 * 60 * 1000);
  await pool.query("INSERT INTO pauses (raison, fin) VALUES ($1,$2)", [raison, fin]);
  await log("pause_imposee", raison + " Pause jusqu'au " + fin.toISOString());
  return fin;
}

async function pauseActive() {
  const r = await pool.query("SELECT * FROM pauses WHERE fin > NOW() ORDER BY fin DESC LIMIT 1");
  return r.rows[0] || null;
}

async function bloquerSiPause(req, res, next) {
  const p = await pauseActive();
  if (p) return res.status(423).json({ erreur: "⏸️ Pause imposée : " + p.raison + " Reprise après le " + new Date(p.fin).toLocaleString("fr-FR") });
  next();
}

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

app.post("/api/montantes", verifierToken, bloquerSiPause, async (req, res) => {
  const recentes = await pool.query(
    "SELECT COUNT(*)::int AS n FROM montantes WHERE cree_le > NOW() - INTERVAL '24 hours'"
  );
  if (recentes.rows[0].n >= 3) {
    await log("risque", "Création excessive de montantes détectée");
    const fin = await imposerPause(24, "Création excessive de montantes.");
    return res.status(423).json({ erreur: "⏸️ Pause de 24h imposée : trop de montantes créées. Reprise après le " + fin.toLocaleString("fr-FR") });
  }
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
  await log("montante_creee", "Montante créée : " + m.nom);
  res.status(201).json(r.rows[0]);
});

app.post("/api/montantes/:id/demarrer", verifierToken, bloquerSiPause, async (req, res) => {
  const r = await pool.query(
    "UPDATE montantes SET statut='en_cours', verrouille=true WHERE id=$1 AND verrouille=false RETURNING *",
    [req.params.id]
  );
  if (!r.rows[0]) return res.status(403).json({ erreur: "🔒 Verrou disciplinaire : montante déjà verrouillée" });
  await log("montante_demarree", "Montante démarrée et verrouillée : " + r.rows[0].nom);
  res.json(r.rows[0]);
});

app.post("/api/montantes/:id/abandonner", verifierToken, async (req, res) => {
  const r = await pool.query(
    "UPDATE montantes SET statut='abandonnee' WHERE id=$1 AND statut='en_cours' RETURNING *",
    [req.params.id]
  );
  if (!r.rows[0]) return res.status(400).json({ erreur: "Montante non abandonnable" });
  await log("montante_abandonnee", "Montante abandonnée : " + r.rows[0].nom);
  res.json(r.rows[0]);
});

async function refuserSiVerrouille(req, res, next) {
  const r = await pool.query("SELECT verrouille, nom FROM montantes WHERE id=$1", [req.params.id]);
  if (!r.rows[0]) return res.status(404).json({ erreur: "Montante introuvable" });
  if (r.rows[0].verrouille && !r.rows[0].nom.startsWith("Test")) {
    await log("modification_refusee", "Modification tentée sur la montante verrouillée : " + r.rows[0].nom);
    const recentes = await pool.query(
      "SELECT COUNT(*)::int AS n FROM historique WHERE type='modification_refusee' AND cree_le > NOW() - INTERVAL '1 hour'"
    );
    if (recentes.rows[0].n >= 3) await imposerPause(2, "Modifications répétées sur une montante verrouillée.");
    return res.status(403).json({ erreur: "🔒 Verrou disciplinaire : modification interdite (cote, marché, type de pari, mise, durée, étapes). Tentative enregistrée." });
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
  await pool.query("DELETE FROM paris WHERE montante_id=$1", [req.params.id]);
  await pool.query("DELETE FROM montantes WHERE id=$1", [req.params.id]);
  res.json({ supprime: true });
});

app.get("/api/paris", verifierToken, async (req, res) => {
  const r = await pool.query("SELECT * FROM paris ORDER BY id DESC");
  res.json(r.rows);
});

app.post("/api/montantes/:id/paris", verifierToken, bloquerSiPause, async (req, res) => {
  const mr = await pool.query("SELECT * FROM montantes WHERE id=$1", [req.params.id]);
  const m = mr.rows[0];
  if (!m) return res.status(404).json({ erreur: "Montante introuvable" });
  if (m.statut !== "en_cours") return res.status(403).json({ erreur: "Montante non active (statut : " + m.statut + "). Aucune récupération des pertes n'est autorisée." });

  const { mise, cote, marche, typePari } = req.body || {};
  if (!mise || !cote || !marche || !typePari) return res.status(400).json({ erreur: "Champs manquants" });

  const derniers = await pool.query(
    "SELECT * FROM paris WHERE montante_id=$1 ORDER BY etape DESC LIMIT 1", [m.id]
  );
  const dernier = derniers.rows[0];
  if (dernier && dernier.resultat === "en_attente") {
    return res.status(403).json({ erreur: "Un pari est déjà en attente sur cette montante. Attends son résultat." });
  }
  const etape = dernier ? dernier.etape + 1 : 1;
  if (etape > m.nombre_etapes) return res.status(403).json({ erreur: "Nombre d'étapes atteint. Montante terminée." });

  const misePrevue = dernier ? Number(dernier.gain) : Number(m.mise_initiale);
  if (Number(mise) > misePrevue * 1.2) {
    await log("risque", "Augmentation soudaine de mise détectée sur " + m.nom + " : " + mise + " au lieu de " + misePrevue);
    const fin = await imposerPause(12, "Augmentation soudaine des mises.");
    return res.status(423).json({ erreur: "⏸️ Pari refusé et pause de 12h : mise trop élevée par rapport au plan (" + misePrevue + "). Ne cherche pas à récupérer tes pertes. Reprise après le " + fin.toLocaleString("fr-FR") });
  }
  if (marche.trim().toLowerCase() !== m.marche_autorise.trim().toLowerCase()) {
    await log("risque", "Marché non autorisé tenté sur " + m.nom + " : " + marche);
    return res.status(403).json({ erreur: "🔒 Marché refusé. Seul le marché autorisé est permis : " + m.marche_autorise });
  }
  const combine = /combin|multiple/i.test(typePari);
  const combineAutorise = /combin|multiple/i.test(m.type_pari_autorise);
  if ((combine && !combineAutorise) || typePari.trim().toLowerCase() !== m.type_pari_autorise.trim().toLowerCase()) {
    await log("risque", "Type de pari non autorisé tenté sur " + m.nom + " : " + typePari);
    return res.status(403).json({ erreur: "🔒 Type de pari refusé. Seul le type autorisé est permis : " + m.type_pari_autorise });
  }
  if (Number(cote) > Number(m.cote_cible) * 1.2) {
    await log("risque", "Cote trop élevée tentée sur " + m.nom + " : " + cote);
    return res.status(403).json({ erreur: "🔒 Cote refusée : trop éloignée de la cote cible " + m.cote_cible });
  }

  const r = await pool.query(
    "INSERT INTO paris (montante_id, etape, mise, cote, marche, type_pari) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *",
    [m.id, etape, mise, cote, marche, typePari]
  );
  await log("pari", "Pari étape " + etape + " sur " + m.nom + " : mise " + mise + ", cote " + cote);
  res.status(201).json(r.rows[0]);
});

app.post("/api/paris/:id/resultat", verifierToken, async (req, res) => {
  const { resultat } = req.body || {};
  if (!["gagne", "perdu"].includes(resultat)) return res.status(400).json({ erreur: "Résultat invalide" });
  const pr = await pool.query("SELECT * FROM paris WHERE id=$1", [req.params.id]);
  const p = pr.rows[0];
  if (!p || p.resultat !== "en_attente") return res.status(400).json({ erreur: "Pari déjà clôturé" });
  const gain = resultat === "gagne" ? Number(p.mise) * Number(p.cote) : 0;
  const r = await pool.query(
    "UPDATE paris SET resultat=$1, gain=$2 WHERE id=$3 RETURNING *", [resultat, gain, p.id]
  );
  const mr = await pool.query("SELECT * FROM montantes WHERE id=$1", [p.montante_id]);
  const m = mr.rows[0];
  if (resultat === "perdu") {
    await pool.query("UPDATE montantes SET statut='echouee' WHERE id=$1", [m.id]);
    await log("perte", "Pari perdu étape " + p.etape + " sur " + m.nom + " : perte " + p.mise + ". Montante échouée, aucune récupération autorisée.");
  } else {
    await log("gain", "Pari gagné étape " + p.etape + " sur " + m.nom + " : gain " + gain);
    if (p.etape >= m.nombre_etapes) {
      await pool.query("UPDATE montantes SET statut='reussie' WHERE id=$1", [m.id]);
      await log("montante_reussie", "Montante réussie : " + m.nom);
    }
  }
  res.json(r.rows[0]);
});

app.post("/api/historique", verifierToken, async (req, res) => {
  const { type, description } = req.body || {};
  if (!["emotion", "decision_impulsive", "erreur"].includes(type) || !description) {
    return res.status(400).json({ erreur: "Type ou description invalide" });
  }
  await log(type, description);
  res.status(201).json({ enregistre: true });
});

app.get("/api/historique", verifierToken, async (req, res) => {
  const r = await pool.query("SELECT * FROM historique ORDER BY id DESC LIMIT 200");
  res.json(r.rows);
});

app.get("/api/dashboard", verifierToken, async (req, res) => {
  const q = async (sql) => (await pool.query(sql)).rows[0];
  const montantes = await q(`SELECT COUNT(*)::int AS total,
    COUNT(*) FILTER (WHERE statut='reussie')::int AS reussies,
    COUNT(*) FILTER (WHERE statut='echouee')::int AS echouees,
    COUNT(*) FILTER (WHERE statut='en_cours')::int AS en_cours,
    COUNT(*) FILTER (WHERE statut='abandonnee')::int AS abandonnees FROM montantes`);
  const paris = await q(`SELECT COALESCE(SUM(mise),0) AS total_mises,
    COALESCE(SUM(mise) FILTER (WHERE resultat='perdu'),0) AS total_pertes,
    COALESCE(SUM(gain) FILTER (WHERE resultat='gagne'),0) AS total_gains FROM paris`);
  const refus = await q("SELECT COUNT(*)::int AS n FROM historique WHERE type='modification_refusee'");
  const pauses = await q("SELECT COUNT(*)::int AS n FROM pauses");
  const risques = await q("SELECT COUNT(*)::int AS n FROM historique WHERE type IN ('risque','decision_impulsive')");
  const indice = Math.max(0, 100 - refus.n * 5 - pauses.n * 10 - risques.n * 5);
  const pause = await pauseActive();
  res.json({ montantes, paris, changementsRefuses: refus.n, pausesImposees: pauses.n,
    comportementsRisque: risques.n, indiceDiscipline: indice, pauseActive: pause });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log("Backend démarré sur le port " + PORT));
