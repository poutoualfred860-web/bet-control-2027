import { useEffect, useState } from "react";

const API = import.meta.env.VITE_API_URL || "https://bet-control-2027.onrender.com";
const styleInput = { width: "100%", padding: 12, marginBottom: 10, boxSizing: "border-box" };
const carte = { border: "1px solid #ccc", borderRadius: 8, padding: 15, marginBottom: 10 };

function Barre({ label, valeur, max, couleur }) {
  const pct = max > 0 ? Math.min(100, (valeur / max) * 100) : 0;
  return (
    <div style={{ marginBottom: 10 }}>
      <div>{label} : <strong>{valeur}</strong></div>
      <div style={{ background: "#eee", height: 16, borderRadius: 8 }}>
        <div style={{ background: couleur, height: 16, borderRadius: 8, width: pct + "%" }} />
      </div>
    </div>
  );
}

export default function App() {
  const [token, setToken] = useState(localStorage.getItem("token") || "");
  const [identifiant, setIdentifiant] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [erreur, setErreur] = useState("");
  const [montantes, setMontantes] = useState([]);
  const [paris, setParis] = useState([]);
  const [historique, setHistorique] = useState([]);
  const [dash, setDash] = useState(null);
  const [form, setForm] = useState({
    nom: "", dateDebut: "", dureePrevue: "", miseInitiale: "", coteCible: "",
    marcheAutorise: "", typePariAutorise: "", objectifFinancier: "", nombreEtapes: "",
  });

  const headers = { "Content-Type": "application/json", Authorization: "Bearer " + token };

  async function charger() {
    const [a, b, c, d] = await Promise.all([
      fetch(API + "/api/montantes", { headers }),
      fetch(API + "/api/paris", { headers }),
      fetch(API + "/api/historique", { headers }),
      fetch(API + "/api/dashboard", { headers }),
    ]);
    if (a.ok) setMontantes(await a.json());
    if (b.ok) setParis(await b.json());
    if (c.ok) setHistorique(await c.json());
    if (d.ok) setDash(await d.json());
  }

  useEffect(() => { if (token) charger(); }, [token]);

  async function appel(url, options) {
    const r = await fetch(API + url, { headers, ...options });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) { alert(data.erreur || "Erreur"); return null; }
    await charger();
    return data;
  }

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
    const ok = await appel("/api/montantes", { method: "POST", body: JSON.stringify(form) });
    if (ok) setForm({ nom: "", dateDebut: "", dureePrevue: "", miseInitiale: "", coteCible: "",
      marcheAutorise: "", typePariAutorise: "", objectifFinancier: "", nombreEtapes: "" });
  }

  async function ajouterPari(e, m) {
    e.preventDefault();
    const f = new FormData(e.target);
    await appel("/api/montantes/" + m.id + "/paris", {
      method: "POST",
      body: JSON.stringify({
        mise: f.get("mise"), cote: f.get("cote"),
        marche: f.get("marche"), typePari: f.get("typePari"),
      }),
    });
  }

  async function noterEmotion(e) {
    e.preventDefault();
    const f = new FormData(e.target);
    const ok = await appel("/api/historique", {
      method: "POST",
      body: JSON.stringify({ type: f.get("type"), description: f.get("description") }),
    });
    if (ok) e.target.reset();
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
      <h1>🛡️ Bet Control</h1>
      <button onClick={() => { localStorage.removeItem("token"); setToken(""); }} style={{ padding: 10, marginBottom: 20 }}>
        Se déconnecter
      </button>

      {dash && dash.pauseActive && (
        <div style={{ ...carte, background: "#fff3cd" }}>
          ⏸️ <strong>Pause imposée</strong> : {dash.pauseActive.raison}
          <br />Reprise après le {new Date(dash.pauseActive.fin).toLocaleString("fr-FR")}
        </div>
      )}

      {dash && (
        <div style={carte}>
          <h2>📊 Tableau de bord</h2>
          <p>Montantes : {dash.montantes.total} | Réussies : {dash.montantes.reussies} | Échouées : {dash.montantes.echouees} | En cours : {dash.montantes.en_cours} | Abandonnées : {dash.montantes.abandonnees}</p>
          <p>Total des mises : {dash.paris.total_mises} | Pertes : {dash.paris.total_pertes} | Gains : {dash.paris.total_gains}</p>
          <p>Changements refusés : {dash.changementsRefuses} | Pauses imposées : {dash.pausesImposees}</p>
          <Barre label="✅ Réussies" valeur={dash.montantes.reussies} max={dash.montantes.total} couleur="#2e7d32" />
          <Barre label="❌ Échouées" valeur={dash.montantes.echouees} max={dash.montantes.total} couleur="#c62828" />
          <Barre label="💰 Gains" valeur={Number(dash.paris.total_gains)} max={Math.max(Number(dash.paris.total_gains), Number(dash.paris.total_pertes))} couleur="#2e7d32" />
          <Barre label="📉 Pertes" valeur={Number(dash.paris.total_pertes)} max={Math.max(Number(dash.paris.total_gains), Number(dash.paris.total_pertes))} couleur="#c62828" />
          <Barre label="🎯 Indice de discipline /100" valeur={dash.indiceDiscipline} max={100} couleur="#1565c0" />
        </div>
      )}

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
        <button style={{ width: "100%", padding: 12 }}>Créer la montante</button>
      </form>

      <h2>📈 Mes montantes</h2>
      {montantes.length === 0 && <p>Aucune montante pour le moment.</p>}
      {montantes.map((m) => (
        <div key={m.id} style={carte}>
          <strong>{m.nom}</strong> {m.verrouille ? "🔒" : "📝"} Statut : {m.statut}
          <p>Mise : {m.mise_initiale} | Cote cible : {m.cote_cible} | Étapes : {m.nombre_etapes}</p>
          <p>Marché : {m.marche_autorise} | Type : {m.type_pari_autorise} | Objectif : {m.objectif_financier}</p>

          {!m.verrouille && (
            <button style={{ padding: 10, marginRight: 10 }}
              onClick={() => confirm("⚠️ Démarrer verrouille définitivement les paramètres. Continuer ?") &&
                appel("/api/montantes/" + m.id + "/demarrer", { method: "POST" })}>
              ▶️ Démarrer et verrouiller
            </button>
          )}
          {m.statut === "en_cours" && (
            <button style={{ padding: 10 }}
              onClick={() => confirm("Abandonner cette montante ? Elle restera dans l'historique.") &&
                appel("/api/montantes/" + m.id + "/abandonner", { method: "POST" })}>
              🏳️ Abandonner
            </button>
          )}
          {(!m.verrouille || m.nom.startsWith("Test")) && (
            <button style={{ padding: 10, marginLeft: 10 }}
              onClick={() => confirm("Supprimer « " + m.nom + " » ?") &&
                appel("/api/montantes/" + m.id, { method: "DELETE" })}>
              🗑️ Supprimer
            </button>
          )}

          {paris.filter((p) => p.montante_id === m.id).map((p) => (
            <div key={p.id} style={{ background: "#f5f5f5", padding: 10, marginTop: 10, borderRadius: 6 }}>
              Étape {p.etape} : mise {p.mise}, cote {p.cote}, {p.marche}, {p.type_pari}
              <br />Résultat : <strong>{p.resultat}</strong>{p.resultat === "gagne" && " | Gain : " + p.gain}
              {p.resultat === "en_attente" && (
                <div style={{ marginTop: 8 }}>
                  <button style={{ padding: 8, marginRight: 8 }}
                    onClick={() => appel("/api/paris/" + p.id + "/resultat", { method: "POST", body: JSON.stringify({ resultat: "gagne" }) })}>
                    ✅ Gagné
                  </button>
                  <button style={{ padding: 8 }}
                    onClick={() => confirm("Confirmer la perte ? La montante sera échouée, sans récupération possible.") &&
                      appel("/api/paris/" + p.id + "/resultat", { method: "POST", body: JSON.stringify({ resultat: "perdu" }) })}>
                    ❌ Perdu
                  </button>
                </div>
              )}
            </div>
          ))}

          {m.statut === "en_cours" && (
            <form onSubmit={(e) => ajouterPari(e, m)} style={{ marginTop: 12 }}>
              <strong>Ajouter le pari de l'étape suivante</strong>
              <input name="mise" type="number" step="any" placeholder="Mise prévue par le plan" required style={styleInput} />
              <input name="cote" type="number" step="any" placeholder="Cote du pari" required style={styleInput} />
              <input name="marche" defaultValue={m.marche_autorise} required style={styleInput} />
              <input name="typePari" defaultValue={m.type_pari_autorise} required style={styleInput} />
              <button style={{ width: "100%", padding: 12 }}>Enregistrer le pari</button>
            </form>
          )}
        </div>
      ))}

      <h2>📝 Noter une émotion ou une décision</h2>
      <form onSubmit={noterEmotion}>
        <select name="type" style={styleInput}>
          <option value="emotion">Émotion</option>
          <option value="decision_impulsive">Décision impulsive</option>
          <option value="erreur">Erreur</option>
        </select>
        <input name="description" placeholder="Décris ce que tu ressens ou ce qui s'est passé" required style={styleInput} />
        <button style={{ width: "100%", padding: 12 }}>Enregistrer dans l'historique</button>
      </form>

      <h2>🕘 Historique permanent</h2>
      <p>Cet historique est sauvegardé sur PostgreSQL et ne peut pas être effacé depuis l'application.</p>
      {historique.map((h) => (
        <div key={h.id} style={{ borderBottom: "1px solid #eee", padding: "8px 0" }}>
          <small>{new Date(h.cree_le).toLocaleString("fr-FR")} | {h.type}</small>
          <div>{h.description}</div>
        </div>
      ))}
    </div>
  );
}
