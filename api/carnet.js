// Copie en ligne du carnet. Le serveur ne reçoit que des données déjà chiffrées
// sur le téléphone : il ne connaît ni le code de Jeanne, ni le contenu du carnet.
const MAX_CARNETS = 50;
const MAX_TAILLE = 3_000_000;

const variable = (...fins) => {
  for (const fin of fins) {
    const nom = Object.keys(process.env).find((n) => n === fin || n.endsWith(`_${fin}`));
    if (nom && process.env[nom]) return process.env[nom];
  }
  return null;
};

async function redis(...commande) {
  const r = await fetch(variable('KV_REST_API_URL', 'UPSTASH_REDIS_REST_URL'), {
    method: 'POST',
    headers: { Authorization: `Bearer ${variable('KV_REST_API_TOKEN', 'UPSTASH_REDIS_REST_TOKEN')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(commande),
  });
  const { result, error } = await r.json();
  if (error) throw new Error(error);
  return result;
}

// Écrit seulement si personne n'a écrit depuis la version que le téléphone connaît.
const ECRIRE = `
local v = redis.call('HGET', KEYS[1], 'v')
if v == 'supprime' then return -2 end
if (v or '0') ~= ARGV[1] then return -1 end
if not v and redis.call('SCARD', KEYS[2]) >= tonumber(ARGV[3]) then return -3 end
local n = tonumber(ARGV[1]) + 1
redis.call('HSET', KEYS[1], 'v', string.format('%d', n), 'd', ARGV[2])
redis.call('SADD', KEYS[2], KEYS[1])
return n`;

const SUPPRIMER = `
redis.call('HDEL', KEYS[1], 'd')
redis.call('HSET', KEYS[1], 'v', 'supprime')
redis.call('EXPIRE', KEYS[1], 34560000)
redis.call('SREM', KEYS[2], KEYS[1])
return 1`;

module.exports = async (req, res) => {
  const repondre = (statut, corps) => {
    res.statusCode = statut;
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(corps ? JSON.stringify(corps) : '');
  };

  if (!variable('KV_REST_API_URL', 'UPSTASH_REDIS_REST_URL') || !variable('KV_REST_API_TOKEN', 'UPSTASH_REDIS_REST_TOKEN')) {
    return repondre(503, { erreur: 'Base de données non connectée' });
  }
  const id = req.headers['x-carnet'];
  if (!id && req.method === 'GET') return repondre(200, { pret: true });
  if (!/^[0-9a-f]{64}$/.test(id || '')) return repondre(400, { erreur: 'Identifiant invalide' });
  const cle = `carnet:${id}`;

  try {
    if (req.method === 'GET') {
      const [v, d] = await redis('HMGET', cle, 'v', 'd');
      if (v === 'supprime') return repondre(410);
      if (!v || !d) return repondre(404);
      if (req.headers['x-version'] === v) return repondre(204);
      return repondre(200, { version: Number(v), donnees: d });
    }
    if (req.method === 'PUT') {
      const { version, donnees } = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body) || {};
      if (!Number.isInteger(version) || version < 0 || typeof donnees !== 'string' || !/^[A-Za-z0-9+/=]+$/.test(donnees)) return repondre(400, { erreur: 'Contenu invalide' });
      if (donnees.length > MAX_TAILLE) return repondre(413);
      const n = await redis('EVAL', ECRIRE, 2, cle, 'carnets', String(version), donnees, String(MAX_CARNETS));
      if (n === -1) return repondre(409);
      if (n === -2) return repondre(410);
      if (n === -3) return repondre(507);
      return repondre(200, { version: n });
    }
    if (req.method === 'DELETE') {
      await redis('EVAL', SUPPRIMER, 2, cle, 'carnets');
      return repondre(204);
    }
    return repondre(405);
  } catch (e) {
    console.error(e);
    return repondre(502, { erreur: 'Base de données injoignable' });
  }
};
