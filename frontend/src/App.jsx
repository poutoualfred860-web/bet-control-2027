export default function App() {
  return (
    <div style={S.page}>
      <div style={S.entete}>
        <span style={S.logo}>BC</span>
        <div>
          <b style={{ fontSize: 18 }}>BET CONTROL 2027</b>
          <br />
          <span style={S.petit}>Discipline. Contrôle. Protection du budget.</span>
        </div>
      </div>

      <div style={S.carte}>
        <h3 style={S.h3}>🛡️ Ton bouclier</h3>
        <p>
          Cette application ne sert pas à parier plus.
          Elle sert à te protéger des décisions impulsives
          et à garder le contrôle de ton budget.
        </p>
      </div>

      <div style={S.carte}>
        <h3 style={S.h3}>📋 Règle numéro 1</h3>
        <p>Aucune décision sous le coup de l'émotion. On respire, on attend, on réfléchit.</p>
      </div>
    </div>
  );
}

const S = {
  page: { background: "#071426", color: "#ffffff", minHeight: "100vh", padding: 16, fontFamily: "sans-serif", maxWidth: 600, margin: "0 auto" },
  entete: { display: "flex", gap: 12, alignItems: "center", padding: "8px 0 14px", borderBottom: "1px solid #1e3a5f", marginBottom: 8 },
  logo: { background: "#22c55e", color: "#071426", fontWeight: "bold", borderRadius: 10, padding: "10px 12px", fontSize: 18 },
  carte: { background: "#0d213f", border: "1px solid #1e3a5f", borderRadius: 14, padding: 16, margin: "14px 0" },
  h3: { marginTop: 0, color: "#22c55e" },
  petit: { color: "#94a3b8", fontSize: 13 }
};
