// netlify/functions/pit-stop.js
//
// A real Netlify Function — meta-joke for the game.
// Simulates a pit-stop "worker" with cold-start delay.
// Could be wired into the game to record real high scores.

exports.handler = async (event) => {
  const startedAt = Date.now();

  // Simulate some work
  await new Promise(r => setTimeout(r, Math.random() * 200 + 50));

  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST',
        'Access-Control-Allow-Headers': 'Content-Type',
      },
    };
  }

  // Random 8% failure rate, just like in the game
  if (Math.random() < 0.08) {
    return {
      statusCode: 500,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({
        error: 'Pit crew unavailable',
        message: 'Cold start failure — retry in 2s',
      }),
    };
  }

  return {
    statusCode: 200,
    headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
    body: JSON.stringify({
      status: 'ok',
      worker: 'tire-swap.js',
      executionMs: Date.now() - startedAt,
      message: 'Pit stop registered. Tires warm. 🏎️',
    }),
  };
};
