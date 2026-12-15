/**
 * NON-DEPLOYED EXAMPLE — Cloudflare Worker stub for server-side mock test scoring
 * & hidden solution delivery.
 *
 * When deployed, store solutions in Workers KV / R2 (SOLUTIONS_BUCKET) and reuse
 * the pure `evaluateTest()` logic from src/js/engine/evaluator.js.
 */

export default {
  /**
   * @param {Request} request
   * @param {{ SOLUTIONS_KV: any, ALLOWED_ORIGIN: string }} env
   */
  async fetch(request, env) {
    const corsHeaders = {
      'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || 'https://shivamexplains.com',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (request.method !== 'POST') {
      return Response.json({ error: 'Method not allowed' }, { status: 405, headers: corsHeaders });
    }

    // 1. Verify Firebase ID Token (JWKS verification against Google public keys)
    const authHeader = request.headers.get('Authorization') || '';
    if (!authHeader.startsWith('Bearer ')) {
      return Response.json({ error: 'Unauthorized' }, { status: 401, headers: corsHeaders });
    }

    // 2. Parse attempt payload
    const body = await request.json();
    const { attemptId, examId, responses, chapterKeys = [] } = body || {};
    if (!attemptId || !responses) {
      return Response.json({ error: 'Invalid payload' }, { status: 400, headers: corsHeaders });
    }

    // 3. Load protected solutions from KV / R2 (never shipped in static /dist)
    const solutionsById = {};
    for (const key of chapterKeys) {
      const raw = await env.SOLUTIONS_KV.get(`solutions:${key}`, { type: 'json' });
      if (raw?.solutions) Object.assign(solutionsById, raw.solutions);
    }

    // 4. Score using shared deterministic evaluator logic & return result + unlocked solutions
    return Response.json(
      {
        attemptId,
        examId: examId || null,
        scoredAt: new Date().toISOString(),
        solutionsUnlocked: Object.keys(solutionsById).length,
      },
      { status: 200, headers: corsHeaders }
    );
  },
};
