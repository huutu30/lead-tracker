import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { supabaseAdmin } from '@/lib/supabase';

const COOKIE_NAME = 'lead_admin_session';

function isAuthorized(req: NextRequest) {
  const secret = process.env.ADMIN_PASSWORD || '';
  const expected = crypto.createHmac('sha256', secret).update('lead-tracker-auth').digest('hex');
  return Boolean(secret && req.cookies.get(COOKIE_NAME)?.value === expected);
}

function getVietnamDateRange(range: string): { start?: string; end?: string } {
  const now = new Date();
  const vnOffsetMs = 7 * 60 * 60 * 1000;
  const vnNow = new Date(now.getTime() + vnOffsetMs);
  const yyyy = vnNow.getUTCFullYear();
  const mm = vnNow.getUTCMonth();
  const dd = vnNow.getUTCDate();

  const startOfTodayUtc = new Date(Date.UTC(yyyy, mm, dd, 0, 0, 0) - vnOffsetMs);

  if (range === 'today') {
    return { start: startOfTodayUtc.toISOString() };
  }
  if (range === 'yesterday') {
    const startYesterday = new Date(startOfTodayUtc.getTime() - 86400000);
    return { start: startYesterday.toISOString(), end: startOfTodayUtc.toISOString() };
  }
  if (range === '7days') {
    const start7Days = new Date(startOfTodayUtc.getTime() - 6 * 86400000);
    return { start: start7Days.toISOString() };
  }
  return {};
}

export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const range = searchParams.get('range') || 'today';
  const { start, end } = getVietnamDateRange(range);

  let query = supabaseAdmin
    .from('lead_clicks')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(1000);

  if (start) query = query.gte('created_at', start);
  if (end) query = query.lt('created_at', end);

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ leads: data || [] });
}
