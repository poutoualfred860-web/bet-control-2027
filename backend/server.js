import express from "express";
import cors from "cors";
import crypto from "crypto";

const app = express();
app.use(cors());
app.use(express.json());

const IDENTIFIANT = process.env.APP_IDENTIFIANT || "";
const MOT_DE_PASSE = process.env.APP_MOT_DE_PASSE || "";
const SECRET = process.env.APP_SECRET || "";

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

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log("Backend démarré sur le port " + PORT));
