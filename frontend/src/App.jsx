import { useEffect, useState } from "react";

const API = import.meta.env.VITE_API_URL || "https://bet-control-2027.onrender.com";

export default function App() {
  const [token, setToken] = useState(localStorage.getItem("token") || "");
  const [identifiant, setIdentifiant] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [erreur, setErreur] = useState("");
  const [chargement, setChargement] = useState(false);

  useEffect(() => {
    if (!token) return;
    fetch(API + "/api/me", { headers: { Authorization: "Bearer " + token } })
      .then((r) => { if (!r.ok) throw new Error(); })
      .catch(() => { localStorage.removeItem("token"); setToken(""); });
  }, [token]);

  async function seConnecter(e) {
    e.preventDefault();
    setErreur("");
    setChargement(true);
    try {
      const r = await fetch(API + "/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifiant, motDePasse }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.erreur || "Connexion impossible");
      localStorage.setItem("token", data.token);
      setToken(data.token);
    } catch (err) {
      setErreur(err.message);
    } finally {
      setChargement(false);
    }
  }

  function seDeconnecter() {
    localStorage.removeItem("token");
    setToken("");
  }

  if (!token) {
    return (
      <div style={{ maxWidth: 400, margin: "40px auto", padding: 20, fontFamily: "sans-serif" }}>
        <h1>🔒 Bet Control</h1>
        <p>Accès réservé au propriétaire.</p>
        <form onSubmit={seConnecter}>
          <input
            placeholder="Identifiant"
            value={identifiant}
            onChange={(e) => setIdentifiant(e.target.value)}
            style={{ width: "100%", padding: 12, marginBottom: 10, boxSizing: "border-box" }}
          />
          <input
            type="password"
            placeholder="Mot de passe"
            value={motDePasse}
            onChange={(e) => setMotDePasse(e.target.value)}
            style={{ width: "100%", padding: 12, marginBottom: 10, boxSizing: "border-box" }}
          />
          {erreur && <p style={{ color: "red" }}>{erreur}</p>}
          <button disabled={chargement} style={{ width: "100%", padding: 12 }}>
            {chargement ? "Connexion..." : "Se connecter"}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 600, margin: "40px auto", padding: 20, fontFamily: "sans-serif" }}>
      <h1>✅ Connecté</h1>
      <p>Session sécurisée active.</p>
      <button onClick={seDeconnecter} style={{ padding: 12 }}>Se déconnecter</button>
    </div>
  );
}
