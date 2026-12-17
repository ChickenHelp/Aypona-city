// AyFood — favoris persistants (Netlify Blobs)
// Scopé par un identifiant device anonyme (uid). Pour brancher le SSO Aypona
// plus tard : remplacer `uid` par l'ID utilisateur issu de la session.

const slug = (s = "") =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 60) || "recette";

exports.handler = async (event) => {
  const headers = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  };
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers, body: "" };

  let store;
  try {
    const { getStore } = await import("@netlify/blobs");
    store = getStore("ayfood-ayfood-favorites");
  } catch (e) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: "Blobs indisponible", detail: String(e).slice(0, 200) }) };
  }

  const readList = async (uid) => (await store.get(`fav-${uid}`, { type: "json" })) || [];
  const writeList = (uid, list) => store.setJSON(`fav-${uid}`, list);

  try {
    // GET ?uid=... → liste des favoris
    if (event.httpMethod === "GET") {
      const uid = (event.queryStringParameters || {}).uid;
      if (!uid) return { statusCode: 400, headers, body: JSON.stringify({ error: "uid requis" }) };
      return { statusCode: 200, headers, body: JSON.stringify({ favorites: await readList(uid) }) };
    }

    const payload = JSON.parse(event.body || "{}");
    const { uid } = payload;
    if (!uid) return { statusCode: 400, headers, body: JSON.stringify({ error: "uid requis" }) };

    // POST {uid, recipe} → ajoute / met à jour (toggle géré côté client)
    if (event.httpMethod === "POST") {
      const { recipe } = payload;
      if (!recipe || !recipe.titre) return { statusCode: 400, headers, body: JSON.stringify({ error: "recette invalide" }) };
      const id = recipe.id || slug(recipe.titre);
      const list = await readList(uid);
      const next = [{ ...recipe, id, saved_at: Date.now() }, ...list.filter((r) => r.id !== id)].slice(0, 100);
      await writeList(uid, next);
      return { statusCode: 200, headers, body: JSON.stringify({ favorites: next, id }) };
    }

    // DELETE {uid, id} → retire
    if (event.httpMethod === "DELETE") {
      const { id } = payload;
      const list = await readList(uid);
      const next = list.filter((r) => r.id !== id);
      await writeList(uid, next);
      return { statusCode: 200, headers, body: JSON.stringify({ favorites: next }) };
    }

    return { statusCode: 405, headers, body: JSON.stringify({ error: "Méthode non autorisée" }) };
  } catch (err) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: "Erreur serveur", detail: String(err).slice(0, 300) }) };
  }
};
