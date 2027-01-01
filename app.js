'use strict';

const ANNEE = 2027;
const CLE = 'carnet-de-jeanne-2027';
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const SEMAINE = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

// Critères proposés au départ. Jeanne peut tout changer depuis la page « Critères ».
const CRITERES_DEPART = ['Humeur', 'Énergie', 'Sommeil', 'Moments partagés', 'Temps pour moi', 'Travail'];

const $ = (id) => document.getElementById(id);
const el = (nom, props = {}, ...enfants) => {
  const n = Object.assign(document.createElement(nom), props);
  n.append(...enfants);
  return n;
};
const majuscule = (s) => s[0].toUpperCase() + s.slice(1);
const nombre = (n, d = 1) => n.toLocaleString('fr-FR', { maximumFractionDigits: d });

const SUR_IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const INSTALLEE = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

/* ---------- Dates ---------- */

const nbJours = (mois) => new Date(ANNEE, mois + 1, 0).getDate();
const cle = (mois, jour) => `${ANNEE}-${String(mois + 1).padStart(2, '0')}-${String(jour).padStart(2, '0')}`;
const lire = (c) => { const [a, m, j] = c.split('-').map(Number); return new Date(a, m - 1, j); };
const cleDe = (d) => cle(d.getMonth(), d.getDate());
const decaler = (c, n) => { const d = lire(c); d.setDate(d.getDate() + n); return d.getFullYear() === ANNEE ? cleDe(d) : null; };
const quantieme = (j) => (j === 1 ? '1er' : String(j));
const dateLongue = (c) => { const d = lire(c); return `${SEMAINE[d.getDay()]} ${quantieme(d.getDate())} ${MOIS[d.getMonth()]}`; };

// Dernier jour que l’on peut noter : aujourd’hui, ou le 31 décembre une fois l’année finie.
function dernierJour() {
  const d = new Date();
  if (d.getFullYear() > ANNEE) return cle(11, 31);
  if (d.getFullYear() < ANNEE) return cle(0, 1);
  return cleDe(d);
}
const estAujourdhui = (c) => { const d = new Date(); return d.getFullYear() === ANNEE && cleDe(d) === c; };

/* ---------- Données ---------- */

const carnetVide = () => ({
  version: 1,
  criteres: CRITERES_DEPART.map((nom, i) => ({ id: `c${i + 1}`, nom, actif: true })),
  jours: {},
});

// Ne garde que ce qui a la bonne forme ; renvoie null si ce n’est pas un carnet.
function verifier(brut) {
  if (!brut || !Array.isArray(brut.criteres) || typeof brut.jours !== 'object' || !brut.jours) return null;
  const criteres = brut.criteres
    .filter((c) => c && typeof c.id === 'string' && typeof c.nom === 'string' && c.nom.trim())
    .map((c) => ({ id: c.id, nom: c.nom.slice(0, 28), actif: c.actif !== false }));
  if (!criteres.length) return null;
  const jours = {};
  for (const [c, j] of Object.entries(brut.jours)) {
    if (!/^2027-\d\d-\d\d$/.test(c) || cleDe(lire(c)) !== c || !j) continue;
    const notes = {};
    for (const [id, v] of Object.entries(j.notes || {})) if (Number.isInteger(v) && v >= 1 && v <= 5) notes[id] = v;
    const texte = typeof j.texte === 'string' ? j.texte.slice(0, 4000) : '';
    if (Object.keys(notes).length || texte) jours[c] = { notes, texte };
  }
  return { version: 1, criteres, jours };
}

function alerter(message) { $('alerte').textContent = message; $('alerte').hidden = !message; }

function charger() {
  try {
    const brut = localStorage.getItem(CLE);
    if (!brut) return carnetVide();
    const ok = verifier(JSON.parse(brut));
    if (ok) return ok;
    throw new Error('illisible');
  } catch (e) {
    // On met de côté ce qui n’a pas pu être lu, pour ne rien écraser.
    try {
      const brut = localStorage.getItem(CLE);
      if (brut) localStorage.setItem(`${CLE}-a-recuperer`, brut);
    } catch (_) { /* stockage indisponible : enregistrer() le signalera */ }
    return carnetVide();
  }
}

function enregistrer() {
  try {
    localStorage.setItem(CLE, JSON.stringify(carnet));
    alerter('');
  } catch (e) {
    alerter("Le carnet ne peut pas s’enregistrer dans ce navigateur. Quitte la navigation privée, ou libère de la place sur l’appareil.");
  }
}

let carnet = charger();
let choisi = dernierJour();
let filtre = 'note';

const actifs = () => carnet.criteres.filter((c) => c.actif);
const journee = (c) => carnet.jours[c] || { notes: {}, texte: '' };
const moyenne = (t) => (t.length ? t.reduce((a, b) => a + b, 0) / t.length : null);

// Moyenne sur 5 des critères notés ce jour-là.
function moyenneDuJour(c) {
  const { notes } = journee(c);
  return moyenne(actifs().map((k) => notes[k.id]).filter(Boolean));
}
const valeur = (c, quoi) => (quoi === 'note' ? moyenneDuJour(c) : journee(c).notes[quoi] || null);
const sur20 = (m) => Math.round(m * 8) / 2;
const niveau = (m) => Math.min(5, Math.max(1, Math.round(m)));

function modifier(c, changement) {
  const j = journee(c);
  const suivant = { notes: { ...j.notes }, texte: j.texte };
  changement(suivant);
  if (Object.keys(suivant.notes).length || suivant.texte) carnet.jours[c] = suivant;
  else delete carnet.jours[c];
  enregistrer();
}

/* ---------- Journée ---------- */

function afficherNote() {
  const m = moyenneDuJour(choisi);
  const p = $('note');
  p.replaceChildren();
  if (m !== null) p.append(el('b', { textContent: nombre(sur20(m)) }), el('small', { textContent: '20' }));
  p.setAttribute('aria-label', m !== null ? `Note du jour : ${nombre(sur20(m))} sur 20` : '');
  $('consigne').textContent = m !== null ? '' : 'Colorie de 1 à 5 carreaux.';
}

function colorier(champ, v, anime) {
  champ.querySelectorAll('.crayon').forEach((carre, i) => {
    carre.className = `crayon${v && i < v ? ` n${v}${anime ? ' neuf' : ''}` : ''}`;
  });
}

function afficherJour() {
  const d = lire(choisi);
  $('date').replaceChildren(
    el('span', { textContent: majuscule(SEMAINE[d.getDay()]) + ' ' }),
    el('span', { textContent: `${quantieme(d.getDate())} ${MOIS[d.getMonth()]}` }),
  );
  $('veille').disabled = !decaler(choisi, -1);
  $('lendemain').disabled = choisi >= dernierJour();

  const { notes, texte } = journee(choisi);
  $('notation').replaceChildren(...actifs().map((critere) => {
    const carreaux = el('div', { className: 'carreaux' });
    for (let v = 1; v <= 5; v++) {
      const radio = el('input', { type: 'radio', name: critere.id, value: v, checked: notes[critere.id] === v });
      radio.setAttribute('aria-label', `${v} sur 5`);
      const carre = el('span', { className: 'crayon' });
      carre.style.setProperty('--i', v - 1);
      carreaux.append(el('label', {}, radio, carre));
    }
    const nom = el('span', { className: 'critere-nom', textContent: critere.nom, id: `nom-${critere.id}` });
    const champ = el('fieldset', {}, nom, carreaux);
    champ.setAttribute('role', 'radiogroup');
    champ.setAttribute('aria-labelledby', nom.id);
    colorier(champ, notes[critere.id], false);

    const noter = (v) => {
      modifier(choisi, (j) => { if (v) j.notes[critere.id] = v; else delete j.notes[critere.id]; });
      colorier(champ, v, true);
      afficherNote();
      afficherAnnee();
      afficherBilan();
    };
    const effacer = () => {
      champ.querySelectorAll('input').forEach((r) => { r.checked = false; });
      noter(0);
    };
    champ.addEventListener('change', (e) => noter(Number(e.target.value)));
    // Toucher à nouveau la même note l’efface.
    champ.addEventListener('click', (e) => {
      if (e.target.type !== 'radio' || e.detail === 0) return;
      if (champ.dataset.avant === e.target.value) effacer();
      champ.dataset.avant = champ.querySelector('input:checked')?.value || '';
    });
    champ.addEventListener('keydown', (e) => {
      if (e.key === 'Backspace' || e.key === 'Delete') { effacer(); champ.dataset.avant = ''; }
    });
    champ.dataset.avant = notes[critere.id] || '';
    return champ;
  }));

  $('texte').value = texte;
  ajusterTexte();
  afficherNote();
}

// La zone de texte grandit ligne par ligne, pour rester calée sur les carreaux.
function ajusterTexte() {
  const t = $('texte');
  t.style.height = 'auto';
  if (t.scrollHeight) t.style.height = `${Math.max(160, Math.ceil((t.scrollHeight - 7) / 32) * 32)}px`;
}

$('texte').addEventListener('input', (e) => {
  modifier(choisi, (j) => { j.texte = e.target.value; });
  ajusterTexte();
  afficherAnnee();
});
$('notation').addEventListener('submit', (e) => e.preventDefault());

function choisir(c) {
  if (!c || c > dernierJour()) return;
  choisi = c;
  afficherJour();
  afficherAnnee();
}
$('veille').addEventListener('click', () => choisir(decaler(choisi, -1)));
$('lendemain').addEventListener('click', () => choisir(decaler(choisi, 1)));

/* ---------- Année ---------- */

const enteteMois = () => {
  const ligne = el('tr', {}, el('td'));
  MOIS.forEach((m) => {
    const th = el('th', { scope: 'col', textContent: m[0].toUpperCase(), title: m });
    th.setAttribute('aria-label', m);
    ligne.append(th);
  });
  return el('thead', {}, ligne);
};

function construireGrille() {
  const corps = el('tbody');
  for (let j = 1; j <= 31; j++) {
    const ligne = el('tr', {}, el('th', { scope: 'row', textContent: j }));
    for (let m = 0; m < 12; m++) {
      if (j > nbJours(m)) { ligne.append(el('td', { className: 'absent' })); continue; }
      const b = el('button', { type: 'button' });
      b.dataset.jour = cle(m, j);
      ligne.append(el('td', {}, b));
    }
    corps.append(ligne);
  }
  $('grille').replaceChildren(enteteMois(), corps);
}

function afficherAnnee() {
  const limite = dernierJour();
  let notees = 0;
  document.querySelectorAll('#grille button').forEach((b) => {
    const c = b.dataset.jour;
    const v = valeur(c, filtre);
    if (moyenneDuJour(c) !== null) notees++;
    const auj = estAujourdhui(c);
    b.className = ['jour', v && `crayon n${niveau(v)}`, journee(c).texte && 'ecrit', c === choisi && 'choisi', auj && 'aujourdhui'].filter(Boolean).join(' ');
    b.disabled = c > limite;
    b.tabIndex = c === choisi ? 0 : -1;
    if (auj !== !!b.firstChild) b.replaceChildren(...(auj ? [el('span')] : []));
    const lu = !v ? 'pas de note' : filtre === 'note' ? `${nombre(sur20(v))} sur 20` : `${v} sur 5`;
    b.setAttribute('aria-label', `${dateLongue(c)}, ${lu}${auj ? ", aujourd’hui" : ''}`);
    if (c === choisi) b.setAttribute('aria-current', 'date'); else b.removeAttribute('aria-current');
  });
  $('compte').textContent = notees === 0 ? 'Aucune journée notée pour le moment.'
    : `${notees} ${notees > 1 ? 'journées notées' : 'journée notée'} sur 365.`;
}

function afficherFiltre() {
  if (filtre !== 'note' && !actifs().some((c) => c.id === filtre)) filtre = 'note';
  $('filtre').replaceChildren(
    new Option('la note du jour', 'note'),
    ...actifs().map((c) => new Option(c.nom, c.id)),
  );
  $('filtre').value = filtre;
}
$('filtre').addEventListener('change', (e) => { filtre = e.target.value; afficherAnnee(); });

$('grille').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b) ouvrir(b.dataset.jour);
});
$('grille').addEventListener('keydown', (e) => {
  const b = e.target.closest('button');
  const pas = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
  if (!b || !pas) return;
  e.preventDefault();
  const d = lire(b.dataset.jour);
  const m = d.getMonth() + pas[0];
  const j = d.getDate() + pas[1];
  const cible = document.querySelector(`#grille [data-jour="${cle(m, j)}"]:not(:disabled)`);
  if (cible) cible.focus();
});

function ouvrir(c) {
  choisir(c);
  if (location.hash !== '#jour') location.hash = 'jour';
  $('date').focus({ preventScroll: true });
}

/* ---------- Bilan ---------- */

function afficherBilan() {
  const boite = $('bilan');
  const dates = Object.keys(carnet.jours).filter((c) => moyenneDuJour(c) !== null).sort();
  if (!dates.length) {
    boite.replaceChildren(el('p', { textContent: 'Note une première journée : les moyennes de chaque critère apparaîtront ici, mois par mois.' }));
    return;
  }

  const corps = el('tbody');
  const ligne = (nom, quoi) => {
    const valeurs = dates.map((c) => [c, valeur(c, quoi)]).filter(([, v]) => v);
    const total = moyenne(valeurs.map(([, v]) => v));
    const affiche = (m) => (quoi === 'note' ? nombre(sur20(m)) : nombre(m));
    const court = (m) => (quoi === 'note' ? nombre(m * 4, 0) : nombre(m));
    const texte = total === null ? 'pas de note' : `${affiche(total)} sur ${quoi === 'note' ? 20 : 5}`;
    const titre = el('td', { colSpan: 12 }, el('span', {}, el('span', { textContent: nom }), el('strong', { textContent: texte })));
    corps.append(el('tr', { className: 'nom-bilan' }, el('td'), titre));
    const mois = el('tr', { className: 'ligne-bilan' }, el('td'));
    for (let m = 0; m < 12; m++) {
      const v = moyenne(valeurs.filter(([c]) => lire(c).getMonth() === m).map(([, x]) => x));
      mois.append(el('td', {}, ...(v === null ? [] : [el('span', { className: `crayon n${niveau(v)}` }, el('b', { textContent: court(v) }))])));
    }
    corps.append(mois);
  };
  ligne('Note du jour', 'note');
  actifs().forEach((c) => ligne(c.nom, c.id));
  const tableau = el('table', {}, enteteMois(), corps);
  tableau.setAttribute('aria-label', 'Moyennes par critère et par mois');

  const belles = [...dates].sort((a, b) => moyenneDuJour(b) - moyenneDuJour(a) || (a < b ? 1 : -1)).slice(0, 3);
  const liste = el('ul', { className: 'belles' }, ...belles.map((c) => {
    const extrait = journee(c).texte.trim().split('\n')[0];
    const b = el('button', { type: 'button' },
      el('b', { textContent: nombre(sur20(moyenneDuJour(c))) }),
      el('span', {}, majuscule(dateLongue(c)), ...(extrait ? [el('em', { textContent: extrait })] : [])));
    b.addEventListener('click', () => { ouvrir(c); window.scrollTo(0, 0); });
    return el('li', {}, b);
  }));

  boite.replaceChildren(tableau, el('h3', { textContent: 'Les plus belles journées' }), liste);

  // Le jour de la semaine préféré n’a de sens qu’avec un peu de recul.
  if (dates.length >= 21) {
    const parJour = SEMAINE.map((nom, i) => [nom, moyenne(dates.filter((c) => lire(c).getDay() === i).map(moyenneDuJour))])
      .filter(([, m]) => m !== null).sort((a, b) => b[1] - a[1]);
    boite.append(el('h3', { textContent: 'Le meilleur jour de la semaine' }),
      el('p', { textContent: `Le ${parJour[0][0]}, avec ${nombre(sur20(parJour[0][1]))} sur 20 en moyenne.` }));
  }
}

/* ---------- Critères ---------- */

function toutAfficher() {
  afficherFiltre();
  afficherJour();
  afficherAnnee();
  afficherBilan();
}

function afficherCriteres() {
  const seul = actifs().length === 1;
  $('liste-criteres').replaceChildren(...actifs().map((c) => {
    const champ = el('input', { value: c.nom, maxLength: 28 });
    champ.setAttribute('aria-label', `Renommer ${c.nom}`);
    champ.addEventListener('change', () => {
      const nom = champ.value.trim();
      if (!nom) { champ.value = c.nom; return; }
      c.nom = nom; enregistrer(); toutAfficher();
    });
    const retirer = el('button', { type: 'button', textContent: 'Retirer', hidden: seul });
    retirer.setAttribute('aria-label', `Retirer ${c.nom}`);
    retirer.addEventListener('click', () => { c.actif = false; enregistrer(); toutAfficher(); afficherCriteres(); });
    return el('li', {}, champ, retirer);
  }));

  const retires = carnet.criteres.filter((c) => !c.actif);
  $('retires').replaceChildren(...(retires.length ? [
    el('h3', { textContent: 'Critères retirés' }),
    el('p', { textContent: 'Leurs notes sont gardées et reviennent si tu les remets.' }),
    el('ul', { className: 'liste-criteres' }, ...retires.map((c) => {
      const b = el('button', { type: 'button', textContent: 'Remettre' });
      b.setAttribute('aria-label', `Remettre ${c.nom}`);
      b.addEventListener('click', () => { c.actif = true; enregistrer(); toutAfficher(); afficherCriteres(); });
      const nom = el('span', { textContent: c.nom });
      nom.style.flex = '1';
      return el('li', {}, nom, b);
    })),
  ] : []));
}

$('ajout').addEventListener('submit', (e) => {
  e.preventDefault();
  const nom = $('nouveau').value.trim();
  if (!nom) return;
  const connu = carnet.criteres.find((c) => c.nom.toLowerCase() === nom.toLowerCase());
  if (connu) connu.actif = true;
  else carnet.criteres.push({ id: `c${Date.now().toString(36)}`, nom, actif: true });
  $('nouveau').value = '';
  enregistrer(); toutAfficher(); afficherCriteres();
});

/* ---------- Sauvegarde ---------- */

$('exporter').addEventListener('click', async () => {
  const nom = `carnet-de-jeanne-${cleDe(new Date()).slice(5)}.json`;
  const fichier = new File([JSON.stringify(carnet, null, 2)], nom, { type: 'application/json' });
  // Sur iPhone, la feuille de partage permet « Enregistrer dans Fichiers ».
  if (SUR_IOS && navigator.canShare?.({ files: [fichier] })) {
    try {
      await navigator.share({ files: [fichier] });
      $('retour').textContent = 'Sauvegarde prête.';
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(fichier);
  el('a', { href: url, download: nom }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  $('retour').textContent = 'Sauvegarde téléchargée.';
});

$('importer').addEventListener('change', async (e) => {
  const fichier = e.target.files[0];
  e.target.value = '';
  if (!fichier) return;
  let recu = null;
  try { recu = verifier(JSON.parse(await fichier.text())); } catch (_) { /* traité juste après */ }
  if (!recu) { $('retour').textContent = "Ce fichier n’est pas une sauvegarde du carnet. Choisis le fichier carnet-de-jeanne en .json."; return; }
  const n = Object.keys(recu.jours).length;
  if (!confirm(`Remplacer le carnet de cet appareil par cette sauvegarde (${n} ${n > 1 ? 'journées' : 'journée'}) ?`)) return;
  carnet = recu;
  enregistrer(); toutAfficher(); afficherCriteres();
  $('retour').textContent = 'Sauvegarde restaurée.';
});

/* ---------- Navigation ---------- */

const VUES = ['jour', 'annee', 'bilan', 'criteres'];
const grandEcran = matchMedia('(min-width: 1000px)');

function afficherVue() {
  const demande = location.hash.slice(1);
  const vue = VUES.includes(demande) ? demande : 'jour';
  const avant = document.body.dataset.vue;
  document.body.dataset.vue = vue;
  // Sur grand écran, la journée reste à gauche et l’année est la page de droite par défaut.
  const courant = grandEcran.matches && vue === 'jour' ? 'annee' : vue;
  document.querySelectorAll('.onglets a').forEach((a) => {
    if (a.dataset.onglet === courant) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  if (avant !== vue && !grandEcran.matches) window.scrollTo(0, 0);
  ajusterTexte();
}
addEventListener('hashchange', afficherVue);
grandEcran.addEventListener('change', afficherVue);

// Carnet resté ouvert après minuit : on passe à la nouvelle journée.
let limiteConnue = dernierJour();
document.addEventListener('visibilitychange', () => {
  if (document.hidden || limiteConnue === dernierJour()) return;
  const suivre = choisi === limiteConnue;
  limiteConnue = dernierJour();
  if (suivre) choisi = limiteConnue;
  toutAfficher();
});
// Carnet ouvert dans deux onglets : on reprend la dernière version enregistrée.
addEventListener('storage', (e) => {
  if (e.key !== CLE) return;
  carnet = charger();
  toutAfficher(); afficherCriteres();
});

construireGrille();
toutAfficher();
afficherCriteres();
afficherVue();
document.fonts?.ready.then(ajusterTexte);

navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});

// Dans Safari sur iPhone, on propose l’installation avant que la première journée soit notée.
if (SUR_IOS && !INSTALLEE && !Object.keys(carnet.jours).length) $('installer').showModal();
$('plus-tard').addEventListener('click', () => $('installer').close());
