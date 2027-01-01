'use strict';

// Sauvegarde en ligne. Le code de Jeanne sert à calculer deux choses, ici, sur le téléphone :
// l'identifiant du carnet sur le serveur et la clé qui le chiffre. Le code n'est jamais envoyé.
const Synchro = (() => {
  const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const texte = new TextEncoder();

  const nouveauCode = () => {
    let code = '';
    while (code.length < 16) {
      const [o] = crypto.getRandomValues(new Uint8Array(1));
      if (o < 248) code += ALPHABET[o % 31];
    }
    return code;
  };
  const nettoyer = (saisie) => saisie.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const presenter = (code) => code.match(/.{1,4}/g).join(' ');
  const valide = (code) => code.length === 16 && [...code].every((c) => ALPHABET.includes(c));

  const secrets = new Map();
  async function deriver(code) {
    if (secrets.has(code)) return secrets.get(code);
    const base = await crypto.subtle.importKey('raw', texte.encode(code), 'PBKDF2', false, ['deriveBits']);
    const bits = new Uint8Array(await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: texte.encode('carnet-de-jeanne-2027'), iterations: 200000, hash: 'SHA-256' }, base, 512));
    const secret = {
      id: [...bits.slice(0, 32)].map((o) => o.toString(16).padStart(2, '0')).join(''),
      cle: await crypto.subtle.importKey('raw', bits.slice(32), 'AES-GCM', false, ['encrypt', 'decrypt']),
    };
    secrets.set(code, secret);
    return secret;
  }

  const passer = async (octets, flux) => new Uint8Array(await new Response(new Blob([octets]).stream().pipeThrough(flux)).arrayBuffer());

  async function chiffrer(objet, cle) {
    let contenu = texte.encode(JSON.stringify(objet));
    const comprime = typeof CompressionStream === 'function';
    if (comprime) contenu = await passer(contenu, new CompressionStream('gzip'));
    const clair = new Uint8Array(contenu.length + 1);
    clair[0] = comprime ? 1 : 0;
    clair.set(contenu, 1);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const code = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, cle, clair));
    let binaire = '';
    for (const bloc of [iv, code]) for (let i = 0; i < bloc.length; i += 8192) binaire += String.fromCharCode(...bloc.subarray(i, i + 8192));
    return btoa(binaire);
  }

  async function dechiffrer(donnees, cle) {
    const octets = Uint8Array.from(atob(donnees), (c) => c.charCodeAt(0));
    const clair = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: octets.subarray(0, 12) }, cle, octets.subarray(12)));
    const contenu = clair[0] === 1 ? await passer(clair.subarray(1), new DecompressionStream('gzip')) : clair.subarray(1);
    return JSON.parse(new TextDecoder().decode(contenu));
  }

  const appeler = (options = {}) => fetch('api/carnet', { cache: 'no-store', signal: AbortSignal.timeout(15000), ...options });

  async function disponible() {
    if (!window.isSecureContext || !crypto.subtle) return false;
    try {
      const r = await appeler({ signal: AbortSignal.timeout(5000) });
      return r.ok && (await r.json()).pret === true;
    } catch (_) { return false; }
  }

  // { etat: 'ok', version, carnet } | 'a-jour' | 'absent' | 'supprime' ; lève une erreur si le réseau manque.
  async function recevoir(code, version = 0) {
    const { id, cle } = await deriver(code);
    const r = await appeler({ headers: { 'x-carnet': id, 'x-version': String(version) } });
    if (r.status === 204) return { etat: 'a-jour' };
    if (r.status === 404) return { etat: 'absent' };
    if (r.status === 410) return { etat: 'supprime' };
    if (!r.ok) throw new Error(`Réponse ${r.status}`);
    const recu = await r.json();
    return { etat: 'ok', version: recu.version, carnet: await dechiffrer(recu.donnees, cle) };
  }

  async function envoyer(code, version, carnet) {
    const { id, cle } = await deriver(code);
    const body = JSON.stringify({ version, donnees: await chiffrer(carnet, cle) });
    // keepalive : l'envoi se termine même si l'app passe en arrière-plan (limité à 64 Ko).
    const r = await appeler({ method: 'PUT', body, keepalive: body.length < 60000, headers: { 'x-carnet': id, 'Content-Type': 'application/json' } });
    if (r.status === 409) return { etat: 'conflit' };
    if (r.status === 410) return { etat: 'supprime' };
    if (!r.ok) throw new Error(`Réponse ${r.status}`);
    return { etat: 'ok', version: (await r.json()).version };
  }

  async function supprimer(code) {
    const { id } = await deriver(code);
    const r = await appeler({ method: 'DELETE', headers: { 'x-carnet': id } });
    if (!r.ok) throw new Error(`Réponse ${r.status}`);
  }

  return { nouveauCode, nettoyer, presenter, valide, disponible, recevoir, envoyer, supprimer };
})();
