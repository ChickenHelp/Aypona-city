// AyDIY — Stockage des projets sauvegardés (Netlify Blobs)
const { getStore } = require('@netlify/blobs');

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: cors(), body: '' };
  }

  try {
    const store = getStore('aydiy-aydiy-projets');

    if (event.httpMethod === 'GET') {
      const { blobs } = await store.list();
      const items = [];
      for (const b of blobs) {
        try {
          const v = await store.get(b.key, { type: 'json' });
          if (v) items.push(v);
        } catch (_) {}
      }
      items.sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
      return resp(200, items);
    }

    if (event.httpMethod === 'POST') {
      const project = JSON.parse(event.body || '{}');
      const id = project.id || 'p_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
      project.id = id;
      project.savedAt = project.savedAt || Date.now();
      await store.setJSON(id, project);
      return resp(200, project);
    }

    if (event.httpMethod === 'DELETE') {
      const { id } = JSON.parse(event.body || '{}');
      if (!id) return resp(400, { error: 'id requis' });
      await store.delete(id);
      return resp(200, { ok: true, id });
    }

    return resp(405, { error: 'Method Not Allowed' });
  } catch (e) {
    return resp(500, { error: e.message || 'Erreur stockage' });
  }
};

function cors() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  };
}
function resp(statusCode, obj) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json', ...cors() },
    body: JSON.stringify(obj),
  };
}
