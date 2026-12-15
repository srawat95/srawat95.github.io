/**
 * NON-DEPLOYED EXAMPLE — Cloudflare Worker stub for AI Doubt-Solver Proxy.
 * Protects model API keys server-side, enforces per-user daily rate limits,
 * and caps output tokens to control billing.
 */

const DAILY_LIMIT = 10;

export default {
  /**
   * @param {Request} request
   * @param {{ RATE_LIMIT_KV: any, GEMINI_API_KEY: string, ALLOWED_ORIGIN: string }} env
   */
  async fetch(request, env) {
    const corsHeaders = {
      'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || 'https://shivamexplains.com',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    };

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders });
    if (request.method !== 'POST') {
      return Response.json({ error: 'Method not allowed' }, { status: 405, headers: corsHeaders });
    }

    const authHeader = request.headers.get('Authorization') || '';
    if (!authHeader.startsWith('Bearer ')) {
      return Response.json({ error: 'Sign in required' }, { status: 401, headers: corsHeaders });
    }

    // Extract verified uid after JWT verification; placeholder key derivation shown
    const uid = authHeader.slice(7, 39);
    const dayKey = `rl:${uid}:${new Date().toISOString().split('T')[0]}`;
    const used = Number((await env.RATE_LIMIT_KV.get(dayKey)) || 0);

    if (used >= DAILY_LIMIT) {
      return Response.json(
        { error: 'Daily doubt limit reached. Try again tomorrow.' },
        { status: 429, headers: corsHeaders }
      );
    }

    const { questionId, prompt } = await request.json();
    if (!prompt || String(prompt).length > 1000) {
      return Response.json({ error: 'Prompt missing or too long (max 1000 chars)' }, { status: 400, headers: corsHeaders });
    }

    await env.RATE_LIMIT_KV.put(dayKey, String(used + 1), { expirationTtl: 86400 });

    // Upstream LLM call happens here using env.GEMINI_API_KEY with maxOutputTokens cap
    return Response.json(
      {
        questionId: questionId || null,
        remainingToday: DAILY_LIMIT - (used + 1),
        note: 'Connect upstream model call with env.GEMINI_API_KEY before deploying.',
      },
      { status: 200, headers: corsHeaders }
    );
  },
};
