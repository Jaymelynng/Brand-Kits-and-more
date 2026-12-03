import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.58.0';
import { isIP } from 'node:net';

const origins = new Set(['https://gym-brand-kits.vercel.app', 'https://brandkits.mygymtools.com']);

Deno.serve(async (req) => {
  const origin = req.headers.get('origin') || '';
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': origins.has(origin) ? origin : 'null', Vary: 'Origin',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS' };
  const reply = (status: number, body: object) => new Response(JSON.stringify(body), { status, headers });
  if (!origins.has(origin)) return reply(403, { error: 'Origin not allowed' });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (req.method !== 'POST') return reply(405, { error: 'Method not allowed' });
  const token = req.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return reply(401, { error: 'Administrator sign-in required' });
  try {
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: { user }, error: authError } = await db.auth.getUser(token);
    if (authError || !user) return reply(401, { error: 'Administrator sign-in required' });
    const { data: role, error: roleError } = await db.from('user_roles').select('role')
      .eq('user_id', user.id).eq('role', 'admin').maybeSingle();
    if (roleError) { console.error('activity-preferences role lookup', roleError.code); return reply(503, { error: 'Activity preferences unavailable' }); }
    if (!role) return reply(403, { error: 'Administrator access required' });
    // Use the same gateway address as the collector; never accept an IP or
    // account ID from request JSON or an arbitrary forwarding-chain entry.
    const address = req.headers.get('cf-connecting-ip')?.trim() || '';
    if (!isIP(address)) { console.error('activity-preferences gateway address unavailable'); return reply(503, { error: 'Your current network could not be identified' }); }
    const { data, error } = await db.rpc('remember_kit_activity_address', { p_user_id: user.id, p_ip: address });
    if (error || data !== true) { console.error('activity-preferences save failed', error?.code, error?.message); return reply(503, { error: 'Your current network could not be saved' }); }
    return reply(200, { remembered: true });
  } catch { console.error('activity-preferences unexpected failure'); return reply(503, { error: 'Activity preferences unavailable' }); }
});
