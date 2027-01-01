'use strict';

const ANNEE = 2027;
const CLE = 'carnet-de-jeanne-2027';
const CLE_APP = 'carnet-de-jeanne-2027-app';
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const SEMAINE = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

// Critères cochés au départ, puis autres idées proposées à l'accueil.
const CRITERES_DEPART = ['Humeur', 'Énergie', 'Sommeil', 'Moments partagés', 'Temps pour moi', 'Travail'];
// Ce que veut dire chaque nombre de carreaux, quel que soit le critère.
const NIVEAUX = ['', 'Nuit noire', 'Temps gris', 'Éclaircies', 'Beau temps', 'Grand soleil'];
const COUVERTURES = { vert: ['Vert', '#1E7A63'], bleu: ['Bleu', '#2A5DA8'], prune: ['Prune', '#6B3F8C'], cerise: ['Cerise', '#A12D52'], ardoise: ['Ardoise', '#44505F'] };
const AUTRES_IDEES = ['Sport', 'Repas', 'Calme', 'Créativité', 'Famille', 'Amour', 'Nature', 'Lecture'];

const SUR_IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const INSTALLEE = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const grandEcran = matchMedia('(min-width: 1000px)');
const sansMouvement = matchMedia('(prefers-reduced-motion: reduce)');

const $ = (id) => document.getElementById(id);
const el = (nom, props = {}, ...enfants) => {
  const n = Object.assign(document.createElement(nom), props);
  n.append(...enfants);
  return n;
};
const bouton = (texte, className, action) => {
  const b = el('button', { type: 'button', className, textContent: texte });
  b.addEventListener('click', action);
  return b;
};
const icone = (nom) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const u = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  u.setAttribute('href', `#i-${nom}`);
  s.setAttribute('aria-hidden', 'true');
  s.append(u);
  return s;
};
const majuscule = (s) => s[0].toUpperCase() + s.slice(1);
const nombre = (n, d = 1) => n.toLocaleString('fr-FR', { maximumFractionDigits: d });
const animer = (noeud, etapes, duree, facilite = 'cubic-bezier(.3, .7, .2, 1)') =>
  noeud.animate(etapes, { duration: sansMouvement.matches ? 0 : duree, easing: facilite }).finished.catch(() => {});

/* ---------- Dates ---------- */

const nbJours = (mois) => new Date(ANNEE, mois + 1, 0).getDate();
const cle = (mois, jour) => `${ANNEE}-${String(mois + 1).padStart(2, '0')}-${String(jour).padStart(2, '0')}`;
const lire = (c) => { const [a, m, j] = c.split('-').map(Number); return new Date(a, m - 1, j); };
const cleDe = (d) => cle(d.getMonth(), d.getDate());
const decaler = (c, n) => { const d = lire(c); d.setDate(d.getDate() + n); return d.getFullYear() === ANNEE ? cleDe(d) : null; };
const quantieme = (j) => (j === 1 ? '1er' : String(j));
const dateLongue = (c) => { const d = lire(c); return `${SEMAINE[d.getDay()]} ${quantieme(d.getDate())} ${MOIS[d.getMonth()]}`; };

// Dernier jour que l'on peut noter : aujourd'hui, ou le 31 décembre une fois l'année finie.
function dernierJour() {
  const d = new Date();
  if (d.getFullYear() > ANNEE) return cle(11, 31);
  if (d.getFullYear() < ANNEE) return cle(0, 1);
  return cleDe(d);
}
const estAujourdhui = (c) => { const d = new Date(); return d.getFullYear() === ANNEE && cleDe(d) === c; };

/* ---------- Données ---------- */

// Chaque journée porte la date de sa dernière modification (m) : c'est elle qui départage
// deux appareils. Une journée effacée reste présente, vide, pour que l'effacement se propage.

const carnetVide = () => ({
  version: 1,
  criteres: CRITERES_DEPART.map((nom, i) => ({ id: `c${i + 1}`, nom, actif: true })),
  criteresM: 0,
  jours: {},
});

const entier = (n) => (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);

// Ne garde que ce qui a la bonne forme ; renvoie null si ce n'est pas un carnet.
function verifier(brut) {
  if (!brut || !Array.isArray(brut.criteres) || typeof brut.jours !== 'object' || !brut.jours) return null;
  const criteres = brut.criteres
    .filter((c) => c && typeof c.id === 'string' && typeof c.nom === 'string' && c.nom.trim())
    .map((c) => ({ id: c.id, nom: c.nom.slice(0, 28), actif: c.actif !== false }));
  if (!criteres.length) return null;
  if (!criteres.some((c) => c.actif)) criteres[0].actif = true;
  const jours = {};
  for (const [c, j] of Object.entries(brut.jours)) {
    if (!/^2027-\d\d-\d\d$/.test(c) || cleDe(lire(c)) !== c || !j) continue;
    const notes = {};
    for (const [id, v] of Object.entries(j.notes || {})) if (Number.isInteger(v) && v >= 1 && v <= 5) notes[id] = v;
    const texte = typeof j.texte === 'string' ? j.texte.slice(0, 4000) : '';
    const m = entier(j.m);
    if (Object.keys(notes).length || texte || m) jours[c] = { notes, texte, m };
  }
  return { version: 1, criteres, criteresM: entier(brut.criteresM), jours };
}

// Réunit deux carnets : pour chaque journée, la modification la plus récente l'emporte.
function fusionner(ici, ailleurs) {
  let iciPlusRecent = false;
  let ailleursPlusRecent = false;
  const jours = { ...ici.jours };
  for (const [c, j] of Object.entries(ailleurs.jours)) {
    if (!jours[c] || j.m > jours[c].m) { jours[c] = j; ailleursPlusRecent = true; }
  }
  for (const [c, j] of Object.entries(ici.jours)) if (!ailleurs.jours[c] || j.m > ailleurs.jours[c].m) iciPlusRecent = true;

  const [gagnant, perdant] = ailleurs.criteresM > ici.criteresM ? [ailleurs, ici] : [ici, ailleurs];
  if (ailleurs.criteresM > ici.criteresM) ailleursPlusRecent = true;
  if (ici.criteresM > ailleurs.criteresM) iciPlusRecent = true;
  const manquants = perdant.criteres.filter((c) => !gagnant.criteres.some((g) => g.id === c.id));
  if (manquants.length) { iciPlusRecent = true; ailleursPlusRecent = true; }
  return {
    carnet: { version: 1, criteres: [...gagnant.criteres, ...manquants.map((c) => ({ ...c, actif: perdant.criteresM > 0 && c.actif }))], criteresM: gagnant.criteresM, jours },
    iciPlusRecent,
    ailleursPlusRecent,
  };
}

function alerter(message) { $('alerte').textContent = message; $('alerte').hidden = !message; }

function charger() {
  let brut = null;
  try {
    brut = localStorage.getItem(CLE);
    if (!brut) return carnetVide();
    const ok = verifier(JSON.parse(brut));
    if (ok) return ok;
  } catch (_) { /* traité ci-dessous */ }
  // On met de côté ce qui n'a pas pu être lu, pour ne rien écraser.
  try { if (brut) localStorage.setItem(`${CLE}-a-recuperer`, brut); } catch (_) { /* enregistrer() le signalera */ }
  return carnetVide();
}

function ecrireLocal() {
  try {
    localStorage.setItem(CLE, JSON.stringify(carnet));
    localStorage.setItem(CLE_APP, JSON.stringify(app));
    alerter('');
  } catch (e) {
    alerter("Le carnet ne peut pas s’enregistrer dans ce navigateur. Quitte la navigation privée, ou libère de la place sur l’appareil.");
  }
}

let modifications = 0;
function enregistrer() {
  modifications++;
  app.aEnvoyer = true;
  ecrireLocal();
  planifierEnvoi();
}

let carnet = charger();
// accueil : premier lancement terminé ; code : sauvegarde en ligne active ; refus : proposée et refusée.
let app = { accueil: false, code: '', version: 0, aEnvoyer: false, derniere: 0, refus: false, theme: 'auto', couverture: 'vert' };
try { Object.assign(app, JSON.parse(localStorage.getItem(CLE_APP)) || {}); } catch (_) { /* valeurs de départ */ }
let choisi = dernierJour();
let filtre = 'note';
let vue = 'jour';

const actifs = () => carnet.criteres.filter((c) => c.actif);
const journee = (c) => carnet.jours[c] || { notes: {}, texte: '', m: 0 };
const remplie = (c) => Object.keys(journee(c).notes).length > 0 || !!journee(c).texte;
const carnetEntame = () => Object.keys(carnet.jours).some(remplie);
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
  const suivant = { notes: { ...j.notes }, texte: j.texte, m: Math.max(Date.now(), j.m + 1) };
  changement(suivant);
  carnet.jours[c] = suivant;
  enregistrer();
}

function criteresModifies() {
  carnet.criteresM = Math.max(Date.now(), carnet.criteresM + 1);
  enregistrer();
  toutAfficher();
}

/* ---------- Semaine ---------- */

function construireSemaines() {
  const d = new Date(ANNEE, 0, 1);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  const semaines = [];
  while (d.getFullYear() <= ANNEE) {
    const s = el('div', { className: 'semaine' });
    for (let i = 0; i < 7; i++) {
      if (d.getFullYear() === ANNEE) {
        const b = el('button', { type: 'button' },
          el('span', { className: 'initiale', textContent: SEMAINE[d.getDay()][0].toUpperCase() }),
          el('span', { className: 'case' }, el('b', { textContent: d.getDate() })));
        b.dataset.jour = cleDe(d);
        s.append(b);
      } else s.append(el('span'));
      d.setDate(d.getDate() + 1);
    }
    semaines.push(s);
  }
  $('semaines').replaceChildren(...semaines);
  $('semaines').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) tournerVers(b.dataset.jour);
  });
}

function afficherSemaine(defiler = true) {
  const limite = dernierJour();
  let cible = null;
  $('semaines').querySelectorAll('button').forEach((b) => {
    const c = b.dataset.jour;
    const m = moyenneDuJour(c);
    b.disabled = c > limite;
    b.className = [c === choisi && 'choisi', estAujourdhui(c) && 'aujourdhui'].filter(Boolean).join(' ');
    b.querySelector('.case').className = `case${m ? ` crayon n${niveau(m)}` : ''}`;
    b.setAttribute('aria-label', `${dateLongue(c)}${m ? `, ${nombre(sur20(m))} sur 20` : ''}`);
    if (c === choisi) { b.setAttribute('aria-current', 'date'); cible = b; } else b.removeAttribute('aria-current');
  });
  if (defiler && cible) {
    const boite = $('semaines');
    const x = cible.parentElement.offsetLeft - boite.firstElementChild.offsetLeft;
    if (Math.abs(boite.scrollLeft - x) > 2) boite.scrollTo({ left: x, behavior: pret && !sansMouvement.matches ? 'smooth' : 'instant' });
  }
  titreSemaine();
}
$('aujourdhui').addEventListener('click', () => {
  if (choisi === dernierJour()) afficherSemaine(); else tournerVers(dernierJour());
});

// En feuilletant les semaines, le titre indique le mois affiché.
function titreSemaine() {
  const boite = $('semaines');
  const semaine = boite.children[Math.round(boite.scrollLeft / boite.clientWidth)];
  const jours = semaine ? [...semaine.querySelectorAll('button')].map((b) => b.dataset.jour) : [];
  const ici = !jours.length || jours.includes(choisi);
  const mois = [...new Set(jours.map((c) => MOIS[lire(c).getMonth()]))];
  $('titre-semaine').textContent = ici ? 'Le carnet de Jeanne' : majuscule(mois.join(' et '));
  $('aujourdhui').hidden = ici && choisi === dernierJour();
}
$('semaines').addEventListener('scroll', titreSemaine, { passive: true });

/* ---------- Journée ---------- */

function afficherNote(anime) {
  const m = moyenneDuJour(choisi);
  const p = $('note');
  const avant = p.hidden;
  const avantComplete = p.classList.contains('complete');
  const { notes } = journee(choisi);
  const complete = m !== null && actifs().every((c) => notes[c.id]);
  p.hidden = m === null;
  $('consigne').hidden = m !== null;
  p.classList.toggle('complete', complete);
  // Le cercle se trace au stylo rouge quand tous les critères sont notés.
  p.classList.toggle('trace', complete && anime && !avantComplete);
  if (m === null) return;
  p.querySelector('b').textContent = nombre(sur20(m));
  p.setAttribute('aria-label', `Note du jour : ${nombre(sur20(m))} sur 20${complete ? ', journée complète' : ''}`);
  if (anime && avant) animer(p, [{ transform: 'rotate(6deg) scale(1.6)', opacity: 0 }, { transform: 'rotate(-4deg)', opacity: 1 }], 260);
}

function colorier(champ, v, anime) {
  champ.querySelectorAll('.crayon').forEach((carre, i) => {
    const plein = v && i < v;
    const nouveau = plein && anime && !/ n\d/.test(carre.className);
    carre.className = `crayon${plein ? ` n${v}` : ''}${nouveau ? ' neuf' : ''}`;
  });
}

function creerChamp(critere) {
  const carreaux = el('div', { className: 'carreaux' });
  for (let v = 1; v <= 5; v++) {
    const radio = el('input', { type: 'radio', name: critere.id, value: v });
    radio.setAttribute('aria-label', `${v} sur 5, ${NIVEAUX[v].toLowerCase()}`);
    carreaux.append(el('span', { className: 'carreau' }, radio, el('span', { className: 'crayon' })));
  }
  const nom = el('span', { className: 'critere-nom', textContent: critere.nom, id: `nom-${critere.id}` });
  const mot = el('span', { className: 'critere-mot' });
  const champ = el('fieldset', {}, el('div', { className: 'critere' }, nom, mot), carreaux);
  champ.setAttribute('role', 'radiogroup');
  champ.setAttribute('aria-labelledby', nom.id);

  const actuelle = () => journee(choisi).notes[critere.id] || 0;
  const montrer = (v, anime) => {
    colorier(champ, v, anime);
    mot.textContent = NIVEAUX[v];
    champ.querySelectorAll('input').forEach((r) => { r.checked = Number(r.value) === v; });
  };
  const noter = (v) => {
    montrer(v, true);
    if (v === actuelle()) return;
    modifier(choisi, (j) => { if (v) j.notes[critere.id] = v; else delete j.notes[critere.id]; });
    afficherNote(true);
    afficherSemaine(false);
    afficherAnnee();
    afficherBilan();
  };
  montrer(actuelle(), false);

  // Clavier et lecteurs d'écran.
  champ.addEventListener('change', (e) => noter(Number(e.target.value)));
  champ.addEventListener('keydown', (e) => { if (e.key === 'Backspace' || e.key === 'Delete') noter(0); });

  // Au doigt : toucher un carreau, ou glisser pour colorier. Retoucher la même note l'efface.
  let geste = null;
  const sousLeDoigt = (e) => {
    const r = carreaux.getBoundingClientRect();
    return Math.min(5, Math.max(0, Math.ceil((e.clientX - r.left) / (r.width / 5))));
  };
  carreaux.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    geste = { x: e.clientX, glisse: false };
    carreaux.setPointerCapture(e.pointerId);
  });
  carreaux.addEventListener('pointermove', (e) => {
    if (!geste) return;
    if (!geste.glisse && Math.abs(e.clientX - geste.x) < 8) return;
    geste.glisse = true;
    montrer(sousLeDoigt(e), true);
  });
  carreaux.addEventListener('pointerup', (e) => {
    if (!geste) return;
    const v = sousLeDoigt(e);
    const efface = !geste.glisse && v === actuelle();
    geste = null;
    noter(efface ? 0 : v);
  });
  carreaux.addEventListener('pointercancel', () => { geste = null; montrer(actuelle(), false); });
  return champ;
}

function afficherJour() {
  const d = lire(choisi);
  $('date').replaceChildren(el('span', { textContent: `${majuscule(SEMAINE[d.getDay()])} ` }), el('small', { textContent: `${quantieme(d.getDate())} ${MOIS[d.getMonth()]}` }));
  $('notation').replaceChildren(...actifs().map(creerChamp));
  const t = $('texte');
  if (document.activeElement !== t || t.dataset.jour !== choisi) t.value = journee(choisi).texte;
  t.dataset.jour = choisi;
  ajusterTexte();
  afficherNote(false);
}

// La zone de texte grandit ligne par ligne, pour rester calée sur les carreaux.
function ajusterTexte() {
  const t = $('texte');
  const ligne = parseFloat(getComputedStyle(t).lineHeight) || 32;
  t.style.height = 'auto';
  if (t.scrollHeight) t.style.height = `${Math.max(5, Math.ceil((t.scrollHeight - 8) / ligne)) * ligne}px`;
}

$('texte').addEventListener('input', (e) => {
  modifier(choisi, (j) => { j.texte = e.target.value; });
  ajusterTexte();
  afficherAnnee();
});
$('notation').addEventListener('submit', (e) => e.preventDefault());

function choisir(c) {
  if (!c || c > dernierJour()) return false;
  choisi = c;
  afficherJour();
  afficherSemaine();
  afficherAnnee();
  return true;
}

// Tourne la page vers un autre jour : la feuille sort d'un côté, la nouvelle arrive de l'autre.
let tourne = false;
async function tournerVers(c, depuis = 0) {
  const feuille = $('feuille-jour');
  if (tourne || !c || c > dernierJour() || c === choisi) return;
  $('texte').blur();
  if (grandEcran.matches) { choisir(c); return; }
  tourne = true;
  const sens = c > choisi ? 1 : -1;
  await animer(feuille, [{ transform: `translateX(${depuis}px)` }, { transform: `translateX(${-sens * 104}%)` }], 150, 'ease-in');
  feuille.style.transform = `translateX(${sens * 104}%)`;
  choisir(c);
  $('defile-jour').scrollTop = 0;
  feuille.style.transform = '';
  await animer(feuille, [{ transform: `translateX(${sens * 104}%)` }, { transform: 'none' }], 240);
  tourne = false;
}

(function glisserEntreLesJours() {
  const feuille = $('feuille-jour');
  let g = null;
  feuille.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || tourne || e.target.closest('.carreaux')) return;
    g = { x: e.clientX, y: e.clientY, horizontal: false, dx: 0 };
  });
  feuille.addEventListener('pointermove', (e) => {
    if (!g) return;
    const dx = e.clientX - g.x;
    if (!g.horizontal) {
      if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(e.clientY - g.y) * 1.3) return;
      g.horizontal = true;
      feuille.setPointerCapture(e.pointerId);
    }
    const voisin = decaler(choisi, dx < 0 ? 1 : -1);
    g.cible = voisin && voisin <= dernierJour() ? voisin : null;
    g.dx = g.cible ? dx : dx * 0.2;
    feuille.style.transform = `translateX(${g.dx}px)`;
  });
  const fin = (annule) => {
    if (!g) return;
    const { dx, cible, horizontal } = g;
    g = null;
    if (!horizontal) return;
    feuille.style.transform = '';
    if (!annule && cible && Math.abs(dx) > 60) tournerVers(cible, dx);
    else animer(feuille, [{ transform: `translateX(${dx}px)` }, { transform: 'none' }], 200);
  };
  feuille.addEventListener('pointerup', () => fin(false));
  feuille.addEventListener('pointercancel', () => fin(true));
})();

/* ---------- Année ---------- */

const enteteMois = () => {
  const ligne = el('tr', {}, el('td'));
  MOIS.forEach((m) => {
    const th = el('th', { scope: 'col', textContent: m[0].toUpperCase() });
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
    b.setAttribute('aria-label', `${dateLongue(c)}, ${lu}${auj ? ', aujourd’hui' : ''}`);
  });
  $('compte').textContent = notees ? `${notees} ${notees > 1 ? 'jours notés' : 'jour noté'}` : '';
}

function afficherFiltres() {
  if (filtre !== 'note' && !actifs().some((c) => c.id === filtre)) filtre = 'note';
  $('filtres').replaceChildren(...[{ id: 'note', nom: 'Note du jour' }, ...actifs()].map((c) => {
    const b = bouton(c.nom, 'puce', () => {
      filtre = c.id;
      $('filtres').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b));
      b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: sansMouvement.matches ? 'auto' : 'smooth' });
      afficherAnnee();
    });
    b.setAttribute('aria-pressed', c.id === filtre);
    return b;
  }));
}

$('grille').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const c = b.dataset.jour;
  if (grandEcran.matches) choisir(c);
  else if (remplie(c)) apercu(c);
  else ouvrir(c);
});
$('grille').addEventListener('keydown', (e) => {
  const b = e.target.closest('button');
  const pas = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
  if (!b || !pas) return;
  e.preventDefault();
  const d = lire(b.dataset.jour);
  const cible = document.querySelector(`#grille [data-jour="${cle(d.getMonth() + pas[0], d.getDate() + pas[1])}"]:not(:disabled)`);
  if (cible) cible.focus();
});

function ouvrir(c) {
  choisir(c);
  $('defile-jour').scrollTop = 0;
  if (!grandEcran.matches) allerA('jour');
}

function apercu(c) {
  const { notes, texte } = journee(c);
  const m = moyenneDuJour(c);
  const lignes = actifs().filter((k) => notes[k.id]).map((k) => {
    const carres = el('span', { className: 'mini' });
    for (let i = 1; i <= 5; i++) carres.append(el('i', { className: `crayon${i <= notes[k.id] ? ` n${notes[k.id]}` : ''}` }));
    carres.setAttribute('role', 'img');
    carres.setAttribute('aria-label', `${notes[k.id]} sur 5`);
    return el('li', {}, k.nom, carres);
  });
  ouvrirTiroir(majuscule(dateLongue(c)), [
    ...(m !== null ? [el('p', { className: 'note-tiroir', textContent: `${nombre(sur20(m))}/20` })] : []),
    el('ul', { className: 'apercu' }, ...lignes),
    ...(texte ? [el('p', { className: 'extrait', textContent: texte })] : []),
    bouton('Ouvrir la journée', 'principal', async () => { await fermerTiroir(); ouvrir(c); }),
  ]);
}

/* ---------- Bilan ---------- */

const MOIS_DE = MOIS.map((m) => (/^[ao]/.test(m) ? `d’${m}` : `de ${m}`));

// La courbe des 30 derniers jours, tracée à l'encre sur le papier : un carreau = 4 points.
function creerCourbe() {
  const NB = 30;
  const fin = lire(dernierJour());
  const jours = [];
  for (let i = NB - 1; i >= 0; i--) {
    const d = new Date(fin); d.setDate(d.getDate() - i);
    const c = d.getFullYear() === ANNEE ? cleDe(d) : null;
    jours.push({ c, m: c && moyenneDuJour(c) });
  }
  const points = jours.map((j, i) => ({ ...j, x: ((i + 0.5) / NB) * 120, y: j.m ? (5 - j.m) * 10 : 0 })).filter((p) => p.m);
  if (points.length < 3) return [];

  const NS = 'http://www.w3.org/2000/svg';
  const svgEl = (nom, attributs) => { const n = document.createElementNS(NS, nom); for (const [k, v] of Object.entries(attributs)) n.setAttribute(k, v); return n; };
  const svg = svgEl('svg', { viewBox: '0 0 120 40', class: 'trace-courbe', role: 'img', tabindex: 0 });
  // Le trait passe en pointillé quand des journées manquent.
  let d = '';
  let trous = '';
  points.forEach((p, i) => {
    const suite = i && decaler(points[i - 1].c, 1) === p.c;
    d += `${suite ? 'L' : 'M'}${p.x.toFixed(2)} ${p.y.toFixed(2)}`;
    if (i && !suite) trous += `M${points[i - 1].x.toFixed(2)} ${points[i - 1].y.toFixed(2)}L${p.x.toFixed(2)} ${p.y.toFixed(2)}`;
  });
  const repere = svgEl('line', { y1: 0, y2: 40, class: 'repere', visibility: 'hidden' });
  svg.append(repere, svgEl('path', { d: trous, class: 'trous' }), svgEl('path', { d, class: 'encre' }));
  points.forEach((p) => { p.rond = svgEl('circle', { cx: p.x, cy: p.y, r: 1.55, class: `n${niveau(p.m)}` }); svg.append(p.rond); });

  const moyenneGenerale = `${nombre(sur20(moyenne(points.map((p) => p.m))))} sur 20 en moyenne`;
  const lecture = el('p', { className: 'lecture' });
  const dire30 = () => lecture.replaceChildren(el('strong', { textContent: moyenneGenerale }), ' sur 30 jours');
  dire30();
  svg.setAttribute('aria-label', `Note des 30 derniers jours : ${moyenneGenerale}. Flèches gauche et droite pour lire chaque jour.`);

  let vise = null;
  const viser = (p) => {
    vise?.rond.setAttribute('r', 1.55);
    vise = p;
    repere.setAttribute('visibility', p ? 'visible' : 'hidden');
    if (!p) { dire30(); return; }
    p.rond.setAttribute('r', 2.4);
    repere.setAttribute('x1', p.x); repere.setAttribute('x2', p.x);
    lecture.replaceChildren(el('strong', { textContent: `${nombre(sur20(p.m))} sur 20` }), ` ${dateLongue(p.c)}`);
  };
  const auDoigt = (e) => {
    const r = svg.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 120;
    viser(points.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a)));
  };
  svg.addEventListener('pointerdown', auDoigt);
  svg.addEventListener('pointermove', auDoigt);
  svg.addEventListener('pointerleave', () => viser(null));
  svg.addEventListener('pointercancel', () => viser(null));
  svg.addEventListener('blur', () => viser(null));
  svg.addEventListener('keydown', (e) => {
    const pas = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!pas) return;
    e.preventDefault();
    const i = vise ? points.indexOf(vise) + pas : points.length - 1;
    viser(points[Math.min(points.length - 1, Math.max(0, i))]);
  });
  lecture.setAttribute('aria-live', 'polite');

  const echelle = el('div', { className: 'echelle' }, el('span', { textContent: '20' }), el('span', { textContent: '12' }), el('span', { textContent: '4' }));
  echelle.setAttribute('aria-hidden', 'true');
  return [lecture, el('div', { className: 'courbe' }, echelle, svg)];
}

// Ce qui a le plus bougé depuis le mois dernier, s'il y a assez de journées pour comparer.
function creerTendances() {
  const mois = lire(dernierJour()).getMonth();
  if (!mois) return [];
  const moyenneDuMois = (m, id) => {
    const v = Object.keys(carnet.jours).filter((c) => lire(c).getMonth() === m).map((c) => journee(c).notes[id]).filter(Boolean);
    return v.length >= 5 ? moyenne(v) : null;
  };
  const ecarts = actifs().map((c) => {
    const [avant, maintenant] = [moyenneDuMois(mois - 1, c.id), moyenneDuMois(mois, c.id)];
    return { nom: c.nom, ecart: avant === null || maintenant === null ? 0 : Math.round((maintenant - avant) * 10) / 10 };
  }).filter((t) => Math.abs(t.ecart) >= 0.2).sort((a, b) => Math.abs(b.ecart) - Math.abs(a.ecart)).slice(0, 3);
  if (!ecarts.length) return [];
  return [el('h3', { textContent: `Depuis le mois ${MOIS_DE[mois - 1]}` }),
    el('ul', { className: 'tendances' }, ...ecarts.map((t) => el('li', {}, el('span', { textContent: t.nom }),
      el('strong', { textContent: `${t.ecart > 0 ? 'en hausse, +' : 'en baisse, −'}${nombre(Math.abs(t.ecart))}` }))))];
}

function afficherBilan() {
  const boite = $('bilan');
  const dates = Object.keys(carnet.jours).filter((c) => moyenneDuJour(c) !== null).sort();
  if (!dates.length) {
    boite.replaceChildren(el('div', { className: 'vide' },
      el('p', { className: 'cursive', textContent: 'Rien à compter pour l’instant' }),
      el('p', { textContent: 'Note une première journée : les moyennes de chaque critère apparaîtront ici, mois par mois.' }),
      bouton('Noter une journée', 'principal', () => allerA('jour'))));
    return;
  }

  const corps = el('tbody');
  const ligne = (nom, quoi) => {
    const valeurs = dates.map((c) => [c, valeur(c, quoi)]).filter(([, v]) => v);
    const total = moyenne(valeurs.map(([, v]) => v));
    const texte = total === null ? 'pas de note' : quoi === 'note' ? `${nombre(sur20(total))} sur 20` : `${nombre(total)} sur 5`;
    corps.append(el('tr', { className: 'nom-bilan' }, el('td'),
      el('td', { colSpan: 12 }, el('span', {}, el('span', { textContent: nom }), el('strong', { textContent: texte })))));
    const mois = el('tr', { className: 'ligne-bilan' }, el('td'));
    for (let m = 0; m < 12; m++) {
      const v = moyenne(valeurs.filter(([c]) => lire(c).getMonth() === m).map(([, x]) => x));
      mois.append(el('td', {}, ...(v === null ? [] : [el('span', { className: `crayon n${niveau(v)}` },
        el('b', { textContent: quoi === 'note' ? nombre(v * 4, 0) : nombre(v) }))])));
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
    b.addEventListener('click', () => (grandEcran.matches ? choisir(c) : apercu(c)));
    return el('li', {}, b);
  }));
  boite.replaceChildren(...creerCourbe(), ...creerTendances(), el('h3', { className: 'titre-tableau', textContent: 'Mois par mois' }), tableau, el('h3', { textContent: 'Les plus belles journées' }), liste);

  // Le jour de la semaine préféré n'a de sens qu'avec un peu de recul.
  if (dates.length >= 21) {
    const parJour = SEMAINE.map((nom, i) => [nom, moyenne(dates.filter((c) => lire(c).getDay() === i).map(moyenneDuJour))])
      .filter(([, m]) => m !== null).sort((a, b) => b[1] - a[1]);
    boite.append(el('h3', { textContent: 'Le meilleur jour de la semaine' }),
      el('p', { textContent: `Le ${parJour[0][0]}, avec ${nombre(sur20(parJour[0][1]))} sur 20 en moyenne.` }));
  }
}

/* ---------- Réglages ---------- */

let enLigne = null; // null tant que le serveur n'a pas répondu, puis true ou false
let etatSynchro = '';

const rangee = (texte, action, { detail = '', fin = 'suite', classe = '' } = {}) => {
  const b = el('button', { type: 'button', className: `rangee ${classe}` }, el('span', { textContent: texte }));
  if (detail) b.append(el('small', { textContent: detail }));
  if (fin) b.append(icone(fin));
  b.addEventListener('click', action);
  return b;
};
const groupe = (titre, rangees, note = '') => el('section', { className: 'groupe' },
  el('h3', { textContent: titre }), el('div', { className: 'rangees' }, ...rangees), ...(note ? [el('p', { textContent: note })] : []));

function dateSauvegarde() {
  if (!app.derniere) return 'pas encore faite';
  const d = new Date(app.derniere);
  const heure = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === new Date().toDateString() ? `aujourd’hui à ${heure}` : `le ${quantieme(d.getDate())} ${MOIS[d.getMonth()]} à ${heure}`;
}

function afficherReglages() {
  const retires = carnet.criteres.filter((c) => !c.actif && Object.values(carnet.jours).some((j) => j.notes[c.id]));
  const groupes = [
    groupe('Critères', [...actifs().map((c) => rangee(c.nom, () => tiroirCritere(c))), rangee('Ajouter un critère', tiroirAjout, { fin: 'plus', classe: 'ajout' })]),
  ];
  if (retires.length) {
    groupes.push(groupe('Critères retirés', retires.map((c) => rangee(c.nom, () => {
      c.actif = true; criteresModifies(); dire('Critère remis');
    }, { fin: 'plus', detail: 'Remettre' })), 'Leurs notes sont gardées.'));
  }

  if (app.code) {
    groupes.push(groupe('Sauvegarde en ligne', [
      rangee('Dernière sauvegarde', () => synchroniser(true), { detail: etatSynchro || dateSauvegarde(), fin: '' }),
      rangee('Voir mon code', tiroirCode),
      rangee('Arrêter la sauvegarde en ligne', tiroirArret, { fin: '', classe: 'danger' }),
    ], 'Tes notes sont chiffrées avec ton code avant de quitter ton téléphone : sans lui, personne ne peut les lire.'));
  } else if (enLigne) {
    groupes.push(groupe('Sauvegarde en ligne', [
      rangee('Activer la sauvegarde', () => accueillir('code')),
      rangee('J’ai déjà un code', tiroirSaisieCode),
    ], 'Pour retrouver ton carnet si tu changes de téléphone. Pour l’instant, il n’existe que sur cet appareil.'));
  }

  const choixTheme = el('div', { className: 'segments' }, ...[['auto', 'Auto'], ['clair', 'Clair'], ['sombre', 'Sombre']].map(([id, nom]) => {
    const b = bouton(nom, '', () => { app.theme = id; ecrireLocal(); habiller(); afficherReglages(); });
    b.setAttribute('aria-pressed', (app.theme || 'auto') === id);
    return b;
  }));
  const choixCouverture = el('div', { className: 'pastilles' }, ...Object.entries(COUVERTURES).map(([id, [nom, couleur]]) => {
    const b = bouton('', '', () => { app.couverture = id; ecrireLocal(); habiller(); afficherReglages(); });
    b.style.setProperty('--pastille', couleur);
    b.setAttribute('aria-label', nom);
    b.setAttribute('aria-pressed', app.couverture === id);
    return b;
  }));
  choixTheme.setAttribute('role', 'group'); choixTheme.setAttribute('aria-label', 'Papier');
  choixCouverture.setAttribute('role', 'group'); choixCouverture.setAttribute('aria-label', 'Couverture');
  groupes.push(groupe('Apparence', [
    el('div', { className: 'rangee' }, el('span', { textContent: 'Papier' }), choixTheme),
    el('div', { className: 'rangee' }, el('span', { textContent: 'Couverture' }), choixCouverture),
  ]));

  groupes.push(groupe('Fichier de sauvegarde', [
    rangee('Exporter le carnet', exporter),
    rangee('Importer un carnet', () => $('importer').click()),
  ], app.code || enLigne ? '' : 'Le carnet n’existe que sur cet appareil. Exporte-le de temps en temps, et avant de changer de téléphone.'));
  $('reglages').replaceChildren(...groupes);
}

const champTexte = (props) => el('input', { type: 'text', autocomplete: 'off', enterKeyHint: 'done', ...props });

function tiroirCritere(c) {
  const champ = champTexte({ value: c.nom, maxLength: 28, id: 'nom-critere' });
  const liste = actifs();
  const rang = liste.indexOf(c);
  const deplacer = (pas) => {
    const voisin = liste[rang + pas];
    const i = carnet.criteres.indexOf(c);
    const k = carnet.criteres.indexOf(voisin);
    [carnet.criteres[i], carnet.criteres[k]] = [voisin, c];
    criteresModifies();
    tiroirCritere(c);
  };
  const monter = bouton('Monter', 'secondaire', () => deplacer(-1));
  const descendre = bouton('Descendre', 'secondaire', () => deplacer(1));
  monter.disabled = rang === 0;
  descendre.disabled = rang === liste.length - 1;
  const formulaire = el('form', {},
    el('label', { htmlFor: 'nom-critere', textContent: 'Nom' }), champ,
    el('div', { className: 'paire' }, monter, descendre),
    el('button', { type: 'submit', className: 'principal', textContent: 'Enregistrer' }));
  formulaire.addEventListener('submit', (e) => {
    e.preventDefault();
    const nom = champ.value.trim();
    if (nom && nom !== c.nom) { c.nom = nom; criteresModifies(); }
    fermerTiroir();
  });
  ouvrirTiroir(c.nom, [formulaire, ...(liste.length > 1 ? [bouton('Retirer ce critère', 'danger', () => {
    c.actif = false; criteresModifies(); fermerTiroir(); dire('Critère retiré');
  })] : [])]);
}

// Ajoute un critère, ou remet celui qui porte déjà ce nom.
function ajouterCritere(nom) {
  const connu = carnet.criteres.find((c) => c.nom.toLowerCase() === nom.toLowerCase());
  if (connu) connu.actif = true;
  else carnet.criteres.push({ id: `c${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`, nom, actif: true });
  criteresModifies();
}

function tiroirAjout() {
  const champ = champTexte({ maxLength: 28, id: 'nom-critere', required: true });
  const idees = [...CRITERES_DEPART, ...AUTRES_IDEES].filter((n) => !actifs().some((c) => c.nom === n)).slice(0, 8);
  const ajouter = (nom) => { ajouterCritere(nom); fermerTiroir(); dire('Critère ajouté'); };
  const formulaire = el('form', {}, el('label', { htmlFor: 'nom-critere', textContent: 'Nom' }), champ,
    el('div', { className: 'idees' }, ...idees.map((n) => bouton(n, 'idee', () => ajouter(n)))),
    el('button', { type: 'submit', className: 'principal', textContent: 'Ajouter' }));
  formulaire.addEventListener('submit', (e) => { e.preventDefault(); const nom = champ.value.trim(); if (nom) ajouter(nom); });
  ouvrirTiroir('Nouveau critère', [formulaire]);
}

async function copier(code) {
  try { await navigator.clipboard.writeText(Synchro.presenter(code)); dire('Code copié'); return true; }
  catch (_) { dire('Copie impossible : note le code ou fais une capture d’écran'); return false; }
}

function tiroirCode() {
  ouvrirTiroir('Ton code', [
    el('p', { className: 'code', textContent: Synchro.presenter(app.code) }),
    el('p', { textContent: 'Il ouvre ton carnet sur un autre téléphone. Garde-le ailleurs que sur celui-ci : s’il est perdu, il ne peut pas être retrouvé.' }),
    bouton('Copier le code', 'principal', () => copier(app.code)),
  ]);
}

function tiroirArret() {
  ouvrirTiroir('Arrêter la sauvegarde en ligne ?', [
    el('p', { textContent: 'La copie en ligne est supprimée et ton code ne marchera plus. Le carnet reste sur ce téléphone.' }),
    bouton('Supprimer la copie en ligne', 'principal rouge', async () => {
      try { await Synchro.supprimer(app.code); } catch (_) { fermerTiroir(); dire('Pas de connexion : la copie n’a pas été supprimée'); return; }
      Object.assign(app, { code: '', version: 0, derniere: 0, refus: true });
      ecrireLocal(); afficherReglages(); fermerTiroir(); dire('Copie en ligne supprimée');
    }),
    bouton('Annuler', 'secondaire', () => fermerTiroir()),
  ]);
}

function tiroirSaisieCode() {
  const champ = champTexte({ id: 'saisie-code', autocapitalize: 'characters', spellcheck: false, placeholder: 'XXXX XXXX XXXX XXXX', className: 'saisie-code', maxLength: 24 });
  const erreur = el('p', { className: 'erreur' });
  erreur.setAttribute('role', 'alert');
  const valider = el('button', { type: 'submit', className: 'principal', textContent: 'Retrouver mon carnet' });
  const formulaire = el('form', {}, el('label', { htmlFor: 'saisie-code', textContent: 'Les 16 lettres et chiffres de ton code' }), champ, erreur, valider);
  formulaire.addEventListener('submit', async (e) => {
    e.preventDefault();
    const code = Synchro.nettoyer(champ.value);
    if (!Synchro.valide(code)) { erreur.textContent = 'Ce code n’est pas complet ou contient une erreur. Il compte 16 caractères, sans O, I, L, 0 ni 1.'; return; }
    valider.disabled = true;
    erreur.textContent = '';
    try {
      const r = await Synchro.recevoir(code);
      const recu = r.etat === 'ok' && verifier(r.carnet);
      if (!recu) { erreur.textContent = r.etat === 'supprime' ? 'Ce carnet a été supprimé en ligne.' : 'Aucun carnet ne correspond à ce code. Vérifie chaque caractère.'; return; }
      // Sur un téléphone neuf, les critères de l'accueil ne doivent pas remplacer les siens.
      if (!carnetEntame()) carnet = carnetVide();
      const f = fusionner(carnet, recu);
      carnet = f.carnet;
      Object.assign(app, { code, version: r.version, aEnvoyer: f.iciPlusRecent, derniere: Date.now(), accueil: true, refus: false });
      ecrireLocal(); toutAfficher(); planifierEnvoi();
      fermerTiroir();
      if ($('accueil').open) $('accueil').close();
      dire('Carnet retrouvé');
    } catch (_) {
      erreur.textContent = 'Connexion impossible. Vérifie ta connexion, puis réessaie.';
    } finally { valider.disabled = false; }
  });
  ouvrirTiroir('Retrouver mon carnet', [formulaire]);
}

/* ---------- Fichier ---------- */

async function exporter() {
  const nom = `carnet-de-jeanne-${cleDe(new Date()).slice(5)}.json`;
  const fichier = new File([JSON.stringify(carnet, null, 2)], nom, { type: 'application/json' });
  // Sur iPhone, la feuille de partage permet « Enregistrer dans Fichiers ».
  if (SUR_IOS && navigator.canShare?.({ files: [fichier] })) {
    try { await navigator.share({ files: [fichier] }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(fichier);
  el('a', { href: url, download: nom }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  dire('Carnet exporté');
}

$('importer').addEventListener('change', async (e) => {
  const fichier = e.target.files[0];
  if (!fichier) return;
  let recu = null;
  try { recu = verifier(JSON.parse(await fichier.text())); } catch (_) { /* traité juste après */ }
  e.target.value = '';
  if (!recu) {
    ouvrirTiroir('Fichier non reconnu', [el('p', { textContent: 'Choisis un fichier exporté depuis le carnet : son nom commence par carnet-de-jeanne et finit par .json.' }), bouton('Fermer', 'secondaire', () => fermerTiroir())]);
    return;
  }
  const n = Object.values(recu.jours).filter((j) => j.texte || Object.keys(j.notes).length).length;
  ouvrirTiroir('Remplacer le carnet ?', [
    el('p', { textContent: `Le fichier contient ${n} ${n > 1 ? 'journées' : 'journée'}. Il remplace tout ce que contient le carnet actuel.` }),
    bouton('Remplacer', 'principal', () => {
      // Tout est daté de maintenant, pour que l'import l'emporte aussi sur la copie en ligne.
      const m = Date.now();
      const jours = {};
      for (const c of Object.keys(carnet.jours)) jours[c] = { notes: {}, texte: '', m };
      for (const [c, j] of Object.entries(recu.jours)) jours[c] = { ...j, m };
      carnet = { ...recu, criteresM: m, jours };
      enregistrer(); toutAfficher(); fermerTiroir(); dire('Carnet importé');
    }),
    bouton('Annuler', 'secondaire', () => fermerTiroir()),
  ]);
});

/* ---------- Sauvegarde en ligne ---------- */

let minuteur = 0;
let enCours = false;
let encore = false;

function planifierEnvoi(delai = 2500) {
  if (!app.code || !app.aEnvoyer) return;
  clearTimeout(minuteur);
  minuteur = setTimeout(synchroniser, delai);
}

async function synchroniser(recevoirDabord = false) {
  if (!app.code) return;
  if (enCours) { encore = true; return; }
  enCours = true;
  clearTimeout(minuteur);
  const { code } = app;
  etatSynchro = '';
  let recevoir = recevoirDabord === true || !app.version;
  try {
    for (let essai = 0; essai < 5; essai++) {
      if (recevoir) {
        const r = await Synchro.recevoir(code, app.version);
        if (app.code !== code) return;
        if (r.etat === 'supprime') { Object.assign(app, { code: '', version: 0, refus: true }); ecrireLocal(); dire('La copie en ligne a été supprimée depuis un autre appareil'); return; }
        if (r.etat === 'absent') { app.version = 0; app.aEnvoyer = true; }
        if (r.etat === 'ok') {
          const recu = verifier(r.carnet);
          if (!recu) throw new Error('Copie illisible');
          const f = fusionner(carnet, recu);
          carnet = f.carnet;
          app.version = r.version;
          app.aEnvoyer = f.iciPlusRecent;
          ecrireLocal();
          if (f.ailleursPlusRecent) toutAfficher();
        }
        recevoir = false;
      }
      if (!app.aEnvoyer) break;
      const avant = modifications;
      const r = await Synchro.envoyer(code, app.version, carnet);
      if (app.code !== code) return;
      if (r.etat === 'conflit' || r.etat === 'supprime') { recevoir = true; continue; }
      app.version = r.version;
      if (avant === modifications) { app.aEnvoyer = false; break; }
    }
    app.derniere = Date.now();
    ecrireLocal();
  } catch (_) {
    etatSynchro = navigator.onLine ? 'nouvel essai bientôt' : 'hors connexion';
    minuteur = setTimeout(synchroniser, 60000);
  } finally {
    enCours = false;
    afficherReglages();
    if (encore) { encore = false; planifierEnvoi(500); }
  }
}
addEventListener('online', () => synchroniser(true));

/* ---------- Tiroir, messages ---------- */

const tiroir = $('tiroir');

function ouvrirTiroir(titre, contenu) {
  const deja = tiroir.open;
  const h2 = el('h2', { id: 'titre-tiroir', textContent: titre, tabIndex: -1 });
  h2.setAttribute('autofocus', '');
  $('contenu-tiroir').replaceChildren(h2, ...contenu);
  tiroir.scrollTop = 0;
  if (deja) return;
  tiroir.showModal();
  animer(tiroir, [{ transform: 'translateY(100%)' }, { transform: 'none' }], 320);
}

async function fermerTiroir(depuis = 0) {
  if (!tiroir.open) return;
  tiroir.classList.add('ferme');
  await animer(tiroir, [{ transform: `translateY(${depuis}px)` }, { transform: 'translateY(100%)' }], 200, 'ease-in');
  tiroir.close();
  tiroir.classList.remove('ferme');
  tiroir.style.transform = '';
}
tiroir.addEventListener('cancel', (e) => { e.preventDefault(); fermerTiroir(); });
tiroir.addEventListener('click', (e) => { if (e.target === tiroir) fermerTiroir(); });
(function tirerVersLeBas() {
  const p = tiroir.querySelector('.poignee');
  let y = null;
  let dy = 0;
  p.addEventListener('pointerdown', (e) => { y = e.clientY; dy = 0; p.setPointerCapture(e.pointerId); });
  p.addEventListener('pointermove', (e) => { if (y === null) return; dy = Math.max(0, e.clientY - y); tiroir.style.transform = `translateY(${dy}px)`; });
  const fin = () => {
    if (y === null) return;
    y = null;
    if (dy > 80) fermerTiroir(dy);
    else { tiroir.style.transform = ''; animer(tiroir, [{ transform: `translateY(${dy}px)` }, { transform: 'none' }], 200); }
  };
  p.addEventListener('pointerup', fin);
  p.addEventListener('pointercancel', fin);
})();

let minuteurMessage = 0;
function dire(texte) {
  const m = $('message');
  m.textContent = texte;
  m.hidden = false;
  // Au-dessus des fiches ouvertes aussi.
  (document.querySelector('dialog[open]:last-of-type') || document.body).append(m);
  animer(m, [{ opacity: 0, transform: 'translate(-50%, 12px)' }, { opacity: 1, transform: 'translate(-50%, 0)' }], 200);
  clearTimeout(minuteurMessage);
  minuteurMessage = setTimeout(() => { m.hidden = true; document.body.append(m); }, 2600);
}
// Un message affiché dans une fiche qui se ferme revient sur la page.
tiroir.addEventListener('close', () => document.body.append($('message')));

/* ---------- Premier lancement ---------- */

const accueil = $('accueil');

const TOURNER = [{ transform: 'perspective(1400px) rotateY(0)' }, { transform: 'perspective(1400px) rotateY(-105deg)' }];

// Chaque étape est une page : la précédente se tourne et découvre la suivante.
function etape(nom, ...contenu) {
  const ancienne = accueil.open ? el('div', { className: `${accueil.className} tournee` }, ...accueil.childNodes) : null;
  accueil.className = `plein etape-${nom}`;
  accueil.replaceChildren(...contenu);
  const h2 = accueil.querySelector('h2');
  if (h2) { h2.tabIndex = -1; h2.id = 'titre-accueil'; accueil.setAttribute('aria-labelledby', 'titre-accueil'); }
  if (!accueil.open) accueil.showModal();
  h2?.focus();
  accueil.scrollTop = 0;
  if (ancienne) {
    ancienne.inert = true;
    ancienne.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
    accueil.append(ancienne);
    animer(ancienne, TOURNER, 650, 'cubic-bezier(.5, 0, .3, 1)').then(() => ancienne.remove());
  }
}

function finirAccueil() {
  app.accueil = true;
  ecrireLocal();
  toutAfficher();
  accueil.classList.add('part');
  animer(accueil, TOURNER, 700, 'cubic-bezier(.5, 0, .3, 1)').then(() => accueil.close());
}

function accueillir(depart = 'couverture') {
  if (depart === 'couverture') {
    const couleurs = el('div', { className: 'couleurs' });
    for (let n = 1; n <= 5; n++) { const i = el('i', { className: `crayon n${n} neuf` }); i.style.setProperty('--i', n); couleurs.append(i); }
    etape('couverture',
      el('div', { className: 'etiquette' }, el('h2', {}, 'Le carnet', el('br'), 'de Jeanne'), el('p', { textContent: '2027' }), couleurs),
      bouton('Ouvrir le carnet', 'principal', () => accueillir('criteres')),
      ...(enLigne === false ? [] : [bouton('J’ai déjà un code', 'lien', tiroirSaisieCode)]));
    return;
  }

  if (depart === 'criteres') {
    const choix = el('div', { className: 'choix' });
    const suite = bouton('Continuer', 'principal', async () => {
      suite.disabled = true;
      if (enLigne === null) enLigne = await verification;
      if (enLigne) accueillir('code'); else finirAccueil();
    });
    const noms = [...new Set([...CRITERES_DEPART, ...AUTRES_IDEES, ...carnet.criteres.map((c) => c.nom)])];
    const ajouterChoix = (nom) => {
      const actif = () => actifs().some((c) => c.nom === nom);
      const b = bouton(nom, 'idee', () => {
        if (actif()) { carnet.criteres.find((c) => c.nom === nom).actif = false; criteresModifies(); } else ajouterCritere(nom);
        b.setAttribute('aria-pressed', actif());
        suite.disabled = !actifs().length;
      });
      b.setAttribute('aria-pressed', actif());
      choix.append(b);
    };
    noms.forEach(ajouterChoix);
    const champ = champTexte({ maxLength: 28, placeholder: 'Autre chose…' });
    champ.setAttribute('aria-label', 'Autre critère');
    const libre = el('form', { className: 'libre' }, champ, el('button', { type: 'submit', className: 'secondaire', textContent: 'Ajouter' }));
    libre.addEventListener('submit', (e) => {
      e.preventDefault();
      const nom = champ.value.trim();
      champ.value = '';
      if (!nom) return;
      const existant = [...choix.children].find((b) => b.textContent.toLowerCase() === nom.toLowerCase());
      if (existant) { if (existant.getAttribute('aria-pressed') !== 'true') existant.click(); return; }
      ajouterCritere(nom); ajouterChoix(nom); suite.disabled = false;
    });
    etape('criteres',
      el('h2', { textContent: 'Qu’est-ce qui fait une bonne journée ?' }),
      el('p', { textContent: 'Choisis ce que tu veux noter chaque jour. Tu pourras changer d’avis.' }),
      choix, libre, suite);
    return;
  }

  const code = Synchro.nouveauCode();
  const activer = async () => {
    Object.assign(app, { code, version: 0, aEnvoyer: true, refus: false });
    finirAccueil();
    synchroniser();
  };
  etape('code',
    el('h2', { textContent: 'Garde ton code' }),
    el('p', { textContent: 'Ton carnet se sauvegarde en ligne tout seul. Si tu changes de téléphone, ce code le fait revenir.' }),
    el('p', { className: 'code', textContent: Synchro.presenter(code) }),
    el('p', { textContent: 'Copie-le dans l’app Mots de passe ou fais une capture d’écran. Lui seul permet de lire tes notes : s’il est perdu, il ne peut pas être retrouvé.' }),
    bouton('Copier le code', 'secondaire', () => copier(code)),
    bouton('C’est noté, commencer', 'principal', activer),
    bouton('Ne pas sauvegarder en ligne', 'lien', () => { app.refus = true; finirAccueil(); }));
}
accueil.addEventListener('cancel', (e) => e.preventDefault());

/* ---------- Apparence ---------- */

const nuit = matchMedia('(prefers-color-scheme: dark)');
function habiller() {
  if (!COUVERTURES[app.couverture]) app.couverture = 'vert';
  const { dataset } = document.documentElement;
  dataset.couverture = app.couverture;
  dataset.theme = app.theme === 'sombre' || (app.theme !== 'clair' && nuit.matches) ? 'sombre' : 'clair';
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(document.body).backgroundColor;
}
nuit.addEventListener('change', habiller);

/* ---------- Navigation ---------- */

function allerA(nom) {
  const change = vue !== nom;
  vue = nom;
  document.body.dataset.vue = nom;
  const courant = grandEcran.matches && nom === 'jour' ? 'annee' : nom;
  document.querySelectorAll('.onglets button').forEach((b) => {
    if (b.dataset.onglet === courant) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  if (change && nom === 'annee') montrerChoisi();
  if (nom === 'jour') { afficherSemaine(); ajusterTexte(); }
}
// À l'ouverture de l'année, le jour choisi est visible.
function montrerChoisi() {
  const b = document.querySelector('#grille .choisi');
  const d = $('defile-annee');
  if (b && !grandEcran.matches) d.scrollTop = Math.max(0, b.closest('tr').offsetTop - d.clientHeight / 2);
}
document.querySelector('.onglets').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  // Retoucher l'onglet ouvert remonte en haut, comme dans les apps iPhone.
  if (b.dataset.onglet === vue) document.querySelector(`.page-${vue} .defile`).scrollTo({ top: 0, behavior: sansMouvement.matches ? 'auto' : 'smooth' });
  else allerA(b.dataset.onglet);
});
grandEcran.addEventListener('change', () => { allerA(vue); toutAfficher(); });

// Clavier ouvert : l'app se resserre au-dessus et la barre d'onglets s'efface.
if (window.visualViewport) {
  const ajuster = () => {
    const v = visualViewport;
    if (v.scale > 1.01) return;
    const clavier = innerHeight - v.height > 120;
    document.documentElement.style.setProperty('--clavier', clavier ? `${Math.round(innerHeight - v.height)}px` : '0px');
    document.body.classList.toggle('clavier', clavier);
    if (clavier && !grandEcran.matches) {
      scrollTo(0, 0);
      if (document.activeElement === $('texte')) $('texte').scrollIntoView({ block: 'center' });
    }
  };
  visualViewport.addEventListener('resize', ajuster);
}

function toutAfficher() {
  afficherFiltres();
  afficherJour();
  afficherSemaine();
  afficherAnnee();
  afficherBilan();
  afficherReglages();
}

// Retour dans l'app : nouvelle journée après minuit, et nouvelles d'un autre appareil.
let limiteConnue = dernierJour();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (app.aEnvoyer) synchroniser(); return; }
  if (limiteConnue !== dernierJour()) {
    limiteConnue = dernierJour();
    choisi = limiteConnue;
    toutAfficher();
    allerA('jour');
  }
  synchroniser(true);
});
// Carnet ouvert dans deux onglets : on reprend la dernière version enregistrée.
addEventListener('storage', (e) => {
  if (e.key === CLE) { carnet = charger(); toutAfficher(); }
  if (e.key === CLE_APP) { try { Object.assign(app, JSON.parse(e.newValue) || {}); } catch (_) { /* inchangé */ } }
});

/* ---------- Démarrage ---------- */

let pret = false;
habiller();
construireSemaines();
construireGrille();
toutAfficher();
allerA('jour');
document.fonts?.ready.then(ajusterTexte);
requestAnimationFrame(() => { pret = true; });

const verification = Synchro.disponible();
function demarrer() {
  if (!app.accueil && !carnetEntame()) accueillir();
  else verification.then((ok) => { if (ok && !app.code && !app.refus && !document.querySelector('dialog[open]')) accueillir('code'); });
}
verification.then((ok) => { enLigne = ok; afficherReglages(); });
synchroniser(true);

// Dans Safari sur iPhone, l'installation passe avant tout.
$('plus-tard').addEventListener('click', () => { $('installer').close(); demarrer(); });
if (SUR_IOS && !INSTALLEE && !carnetEntame()) $('installer').showModal();
else demarrer();

navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
