const express = require("express");
const cors = require("cors");
const { Pool } = require("pg");

const app = express();
app.use(cors());
app.use(express.json());

const pool = process.env.DATABASE_URL
  ? new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
  : null;

app.get("/", (req, res) => {
  res.json({ app: "BET CONTROL 2027", statut: "ok" });
});

app.get("/health", async (req, res) => {
  let base = "non configuree";
  if (pool) {
    try {
      await pool.query("SELECT 1");
      base = "connectee";
    } catch (e) {
      base = "erreur";
    }
  }
  res.json({ serveur: "ok", base_de_donnees: base });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log("BET CONTROL 2027 backend sur le port " + PORT));
