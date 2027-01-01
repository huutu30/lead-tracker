import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

const VALID_ACTIONS = new Set(['CALL', 'ZALO', 'FORM_WEB', 'FORM_SOP', 'PAGE_VIEW']);

function getCorsHeaders(origin: string | null) {
  const allowedRaw = process.env.ALLOWED_ORIGIN || '*';
  const allowedList = allowedRaw.split(',').map((s) => s.trim()).filter(Boolean);

  let allowOrigin = '*';
  if (allowedRaw !== '*' && origin) {
    allowOrigin = allowedList.includes(origin) ? origin : allowedList[0];
  }

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };
}

export async function OPTIONS(req: NextRequest) {
  const headers = getCorsHeaders(req.headers.get('origin'));
  return new NextResponse(null, { status: 204, headers });
}

export async function POST(req: NextRequest) {
  const origin = req.headers.get('origin');
  const headers = getCorsHeaders(origin);

  try {
    const rawText = await req.text();
    const body = JSON.parse(rawText || '{}');

    const actionType = String(body.action_type || '').toUpperCase();
    if (!VALID_ACTIONS.has(actionType)) {
      return NextResponse.json({ error: 'Invalid action_type' }, { status: 400, headers });
    }

    const timeOnPage = Math.max(0, Number(body.time_on_page) || 0);
    const status =
      actionType === 'PAGE_VIEW'
        ? 'HOP_LE'
        : timeOnPage < 2 || body.status === 'NGHI_NGO_BOT'
        ? 'NGHI_NGO_BOT'
        : 'HOP_LE';

    const gclid = String(body.gclid || '').slice(0, 200);
    const utmSource = String(body.utm_source || '').slice(0, 100);
    const utmMedium = String(body.utm_medium || '').slice(0, 100);
    const isGoogleAds =
      Boolean(gclid) ||
      utmSource.toLowerCase() === 'google' ||
      utmMedium.toLowerCase() === 'cpc';

    const ipAddress =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      req.headers.get('x-real-ip') ||
      '';

    const { error } = await supabaseAdmin.from('lead_clicks').insert({
      action_type: actionType,
      target_value: String(body.target_value || '').slice(0, 300),
      page_url: String(body.page_url || '').slice(0, 500),
      button_label: String(body.button_label || '').slice(0, 300),
      device_type: body.device_type === 'Mobile' ? 'Mobile' : 'Desktop',
      os_browser: String(body.os_browser || '').slice(0, 150),
      referrer: String(body.referrer || 'Direct').slice(0, 500),
      utm_source: utmSource,
      utm_medium: utmMedium,
      utm_campaign: String(body.utm_campaign || '').slice(0, 150),
      gclid,
      is_google_ads: isGoogleAds,
      time_on_page: timeOnPage,
      status,
      ip_address: ipAddress,
      user_agent: (req.headers.get('user-agent') || '').slice(0, 300),
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500, headers });
    }

    return NextResponse.json({ ok: true }, { status: 200, headers });
  } catch {
    return NextResponse.json({ error: 'Bad request' }, { status: 400, headers });
  }
}
