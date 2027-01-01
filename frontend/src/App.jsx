import { useEffect, useState } from "react";

const API = import.meta.env.VITE_API_URL || "https://bet-control-2027.onrender.com";
const styleInput = { width: "100%", padding: 12, marginBottom: 10, boxSizing: "border-box" };

export default function App() {
  const [token, setToken] = useState(localStorage.getItem("token") || "");
  const [identifiant, setIdentifiant] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [erreur, setErreur] = useState("");
  const [montantes, setMontantes] = useState([]);
  const [form, setForm] = useState({
    nom: "", dateDebut: "", dureePrevue: "", miseInitiale: "", coteCible: "",
    marcheAutorise: "", typePariAutorise: "", objectifFinancier: "", nombreEtapes: "",
  });

  const headers = { "Content-Type": "application/json", Authorization: "Bearer " + token };

  async function chargerMontantes() {
    const r = await fetch(API + "/api/montantes", { headers });
    if (r.ok) setMontantes(await r.json());
  }

  useEffect(() => { if (token) chargerMontantes(); }, [token]);

  async function seConnecter(e) {
    e.preventDefault();
    setErreur("");
    const r = await fetch(API + "/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifiant, motDePasse }),
    });
    const data = await r.json();
    if (!r.ok) return setErreur(data.erreur || "Connexion impossible");
    localStorage.setItem("token", data.token);
    setToken(data.token);
  }

  async function creerMontante(e) {
    e.preventDefault();
    setErreur("");
    const r = await fetch(API + "/api/montantes", {
      method: "POST", headers, body: JSON.stringify(form),
    });
    const data = await r.json();
    if (!r.ok) return setErreur(data.erreur || "Création impossible");
    setForm({ nom: "", dateDebut: "", dureePrevue: "", miseInitiale: "", coteCible: "",
      marcheAutorise: "", typePariAutorise: "", objectifFinancier: "", nombreEtapes: "" });
    chargerMontantes();
  }

  async function demarrer(id) {
    if (!confirm("⚠️ Démarrer verrouille définitivement : cote, marché, type de pari, mise, durée et étapes. Continuer ?")) return;
    const r = await fetch(API + "/api/montantes/" + id + "/demarrer", { method: "POST", headers });
    const data = await r.json();
    if (!r.ok) return alert(data.erreur);
    chargerMontantes();
  }

  async function supprimer(m) {
    if (!confirm("Supprimer définitivement « " + m.nom + " » ?")) return;
    const r = await fetch(API + "/api/montantes/" + m.id, { method: "DELETE", headers });
    const data = await r.json();
    if (!r.ok) return alert(data.erreur);
    chargerMontantes();
  }

  if (!token) {
    return (
      <div style={{ maxWidth: 400, margin: "40px auto", padding: 20, fontFamily: "sans-serif" }}>
        <h1>🔒 Bet Control</h1>
        <p>Accès réservé au propriétaire.</p>
        <form onSubmit={seConnecter}>
          <input placeholder="Identifiant" value={identifiant} onChange={(e) => setIdentifiant(e.target.value)} style={styleInput} />
          <input type="password" placeholder="Mot de passe" value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)} style={styleInput} />
          {erreur && <p style={{ color: "red" }}>{erreur}</p>}
          <button style={{ width: "100%", padding: 12 }}>Se connecter</button>
        </form>
      </div>
    );
  }

  const champ = (cle, label, type = "text") => (
    <input type={type} placeholder={label} required value={form[cle]}
      onChange={(e) => setForm({ ...form, [cle]: e.target.value })} style={styleInput} />
  );

  return (
    <div style={{ maxWidth: 600, margin: "20px auto", padding: 20, fontFamily: "sans-serif" }}>
      <h1>📈 Mes montantes</h1>
      <button onClick={() => { localStorage.removeItem("token"); setToken(""); }} style={{ padding: 10, marginBottom: 20 }}>
        Se déconnecter
      </button>

      <h2>Nouvelle montante</h2>
      <form onSubmit={creerMontante}>
        {champ("nom", "Nom de la montante")}
        <label>Date de début</label>
        {champ("dateDebut", "Date de début", "date")}
        {champ("dureePrevue", "Durée prévue (ex : 30 jours)")}
        {champ("miseInitiale", "Mise initiale", "number")}
        {champ("coteCible", "Cote cible (ex : 1.50)", "number")}
        {champ("marcheAutorise", "Marché autorisé")}
        {champ("typePariAutorise", "Type de pari autorisé")}
        {champ("objectifFinancier", "Objectif financier", "number")}
        {champ("nombreEtapes", "Nombre d'étapes", "number")}
        {erreur && <p style={{ color: "red" }}>{erreur}</p>}
        <button style={{ width: "100%", padding: 12 }}>Créer la montante</button>
      </form>

      <h2>Liste</h2>
      {montantes.length === 0 && <p>Aucune montante pour le moment.</p>}
      {montantes.map((m) => (
        <div key={m.id} style={{ border: "1px solid #ccc", borderRadius: 8, padding: 15, marginBottom: 10 }}>
          <strong>{m.nom}</strong> {m.verrouille ? "🔒 Verrouillée" : "📝 Brouillon"}
          <p>Mise : {m.mise_initiale} | Cote cible : {m.cote_cible} | Étapes : {m.nombre_etapes}</p>
          <p>Marché : {m.marche_autorise} | Type : {m.type_pari_autorise}</p>
          <p>Objectif : {m.objectif_financier} | Durée : {m.duree_prevue} | Statut : {m.statut}</p>
          {!m.verrouille && (
            <button onClick={() => demarrer(m.id)} style={{ padding: 10, marginRight: 10 }}>
              ▶️ Démarrer et verrouiller
            </button>
          )}
          {(!m.verrouille || m.nom.startsWith("Test")) && (
            <button onClick={() => supprimer(m)} style={{ padding: 10 }}>
              🗑️ Supprimer
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
