let montantes = JSON.parse(localStorage.getItem("montantes") || "[]");
let stats = JSON.parse(localStorage.getItem("stats") || '{"tentatives":0,"respectees":0,"pauseJusqua":0}');

function sauver() {
  localStorage.setItem("montantes", JSON.stringify(montantes));
  localStorage.setItem("stats", JSON.stringify(stats));
}

function creerMontante() {
  const m = {
    id: Date.now(),
    nom: document.getElementById("nom").value.trim(),
    miseInitiale: Number(document.getElementById("miseInitiale").value),
    coteCible: Number(document.getElementById("coteCible").value),
    marche: document.getElementById("marche").value,
    type: document.getElementById("type").value,
    objectif: Number(document.getElementById("objectif").value),
    etapes: Number(document.getElementById("etapes").value),
    duree: Number(document.getElementById("duree").value),
    statut: "brouillon",
    solde: 0,
    paris: []
  };
  if (!m.nom || !m.miseInitiale || !m.coteCible || !m.etapes) {
    alert("Remplis au moins le nom, la mise, la cote et les étapes.");
    return;
  }
  montantes.push(m);
  sauver(); afficher();
  alert("Montante créée : " + m.nom);
}

function demarrer(id) {
  const m = montantes.find(x => x.id === id);
  m.statut = "en_cours";
  m.solde = m.miseInitiale;
  m.debut = Date.now();
  sauver(); afficher();
}

function ajouterPari(id) {
  const m = montantes.find(x => x.id === id);
  const mise = Number(document.getElementById("mise-" + id).value);
  const cote = Number(document.getElementById("cote-" + id).value);
  const marche = document.getElementById("marche-" + id).value;
  const type = document.getElementById("type-" + id).value;

  if (Date.now() < stats.pauseJusqua) {
    alert("Pause de discipline en cours. Reviens plus tard.");
    return;
  }

  stats.tentatives++;

  if (marche !== m.marche || type !== m.type) {
    sauver(); afficher();
    alert("Refusé : marché ou type différent du plan verrouillé.");
    return;
  }
  if (cote > m.coteCible + 0.10) {
    sauver(); afficher();
    alert("Refusé : cote trop élevée par rapport à la cote cible.");
    return;
  }
  if (!mise || mise > m.solde) {
    stats.pauseJusqua = Date.now() + 12 * 60 * 60 * 1000;
    sauver(); afficher();
    alert("Mise supérieure au solde autorisé. Pause de discipline : 12 heures.");
    return;
  }

  stats.respectees++;
  m.paris.push({ mise, cote, marche, type, resultat: "en_attente" });
  sauver(); afficher();
}

function resultat(id, gagne) {
  const m = montantes.find(x => x.id === id);
  const pari = m.paris[m.paris.length - 1];
  if (!pari || pari.resultat !== "en_attente") return;

  if (gagne) {
    pari.resultat = "gagne";
    pari.gain = Math.round(pari.mise * pari.cote);
    m.solde = pari.gain;
    const gagnees = m.paris.filter(p => p.resultat === "gagne").length;
    if (gagnees >= m.etapes || m.solde >= m.objectif) m.statut = "reussie";
  } else {
    pari.resultat = "perdu";
    pari.gain = 0;
    m.solde = 0;
    m.statut = "echouee";
  }
  sauver(); afficher();
}

function afficher() {
  let gains = 0, pertes = 0;
  montantes.forEach(m => m.paris.forEach(p => {
    if (p.resultat === "gagne") gains += p.gain;
    if (p.resultat === "perdu") pertes += p.mise;
  }));

  document.getElementById("dEnCours").textContent = montantes.filter(m => m.statut === "en_cours").length;
  document.getElementById("dReussies").textContent = montantes.filter(m => m.statut === "reussie").length;
  document.getElementById("dEchouees").textContent = montantes.filter(m => m.statut === "echouee").length;
  document.getElementById("dGains").textContent = gains;
  document.getElementById("dPertes").textContent = pertes;
  document.getElementById("dDiscipline").textContent =
    stats.tentatives ? Math.round(stats.respectees / stats.tentatives * 100) : 100;

  document.getElementById("pauseInfo").textContent =
    Date.now() < stats.pauseJusqua
      ? "⏸ Pause de discipline jusqu'à " + new Date(stats.pauseJusqua).toLocaleString()
      : "";

  document.getElementById("liste").innerHTML = montantes.map(m => {
    const gagnees = m.paris.filter(p => p.resultat === "gagne").length;
    const dernier = m.paris[m.paris.length - 1];
    let html = `<div class="carte">
      <h3>${m.nom}</h3>
      <p>Statut : <strong>${m.statut}</strong></p>
      <p>Étape : ${gagnees} / ${m.etapes} · Solde : ${m.solde}</p>
      <p>Mise initiale : ${m.miseInitiale} · Cote cible : ${m.coteCible}</p>
      <p>Marché : ${m.marche} · Type : ${m.type}</p>
      <p>Objectif : ${m.objectif} · Durée : ${m.duree} jours</p>`;

    m.paris.forEach((p, i) => {
      html += `<p>Pari ${i + 1} : mise ${p.mise}, cote ${p.cote}, ${p.resultat}${p.gain ? ", gain " + p.gain : ""}</p>`;
    });

    if (m.statut === "brouillon") {
      html += `<button onclick="demarrer(${m.id})">▶️ Démarrer et verrouiller</button>`;
    }

    if (m.statut === "en_cours") {
      if (dernier && dernier.resultat === "en_attente") {
        html += `<button onclick="resultat(${m.id}, true)">✅ Gagné</button>
                 <button class="rouge" onclick="resultat(${m.id}, false)">❌ Perdu</button>`;
      } else {
        html += `
          <label>Mise du pari</label>
          <input id="mise-${m.id}" type="number" value="${m.solde}">
          <label>Cote du pari</label>
          <input id="cote-${m.id}" type="number" step="0.01" value="${m.coteCible}">
          <label>Marché</label>
          <select id="marche-${m.id}">
            <option ${m.marche === "1x2" ? "selected" : ""}>1x2</option>
            <option ${m.marche === "Plus/Moins" ? "selected" : ""}>Plus/Moins</option>
            <option ${m.marche === "Les deux équipes marquent" ? "selected" : ""}>Les deux équipes marquent</option>
            <option ${m.marche === "Handicap" ? "selected" : ""}>Handicap</option>
            <option ${m.marche === "Double chance" ? "selected" : ""}>Double chance</option>
          </select>
          <label>Type</label>
          <select id="type-${m.id}">
            <option ${m.type === "Simple" ? "selected" : ""}>Simple</option>
            <option ${m.type === "Combiné" ? "selected" : ""}>Combiné</option>
          </select>
          <button onclick="ajouterPari(${m.id})">Enregistrer le pari</button>`;
      }
    }
    return html + "</div>";
  }).join("");
}

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js");
}

afficher();
