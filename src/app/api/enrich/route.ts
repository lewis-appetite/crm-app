import { NextRequest, NextResponse } from 'next/server';
import { postToAppsScript } from '@/lib/appsScript';
import { draftEmailForContact } from '@/lib/draftEmail';
import { resolveConnectionsColumn } from '@/lib/sheetsApi';

export const maxDuration = 60;

const API_BASE = 'https://api.moltsets.com/api/v1/tools';

interface MoltsetsResult {
  email: string | null;
  riskScore: string | null;
}

async function callTool(apiKey: string, tool: string, body: Record<string, unknown>): Promise<MoltsetsResult> {
  const res = await fetch(`${API_BASE}/${tool}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      // Moltsets rejects requests without a User-Agent (403)
      'User-Agent': 'crm-app/1.0',
    },
    body: JSON.stringify(body),
    cache: 'no-store',
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.message || json?.error || json?.detail || `Moltsets responded ${res.status}`);
  }

  // A miss is a 200 with status "not_found" and a null email (and costs nothing)
  const results = json?.results;
  return {
    email: typeof results?.email === 'string' && results.email.includes('@') ? results.email : null,
    riskScore: typeof results?.risk_score === 'string' ? results.risk_score : null,
  };
}

// POST: find one contact's work email, write it to the sheet and trigger the
// auto-draft. Moltsets answers synchronously, so there's no polling or webhook:
// the LinkedIn URL is the strongest signal and is tried first, then name +
// company domain (a bare company name isn't accepted, only a domain/URL).
export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.MOLTSETS_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: 'MOLTSETS_API_KEY is not configured' }, { status: 500 });
    }

    const { rowIndex, firstName, lastName, linkedinUrl, domain } = await req.json();
    if (!rowIndex || !firstName) {
      return NextResponse.json({ error: 'rowIndex and firstName are required' }, { status: 400 });
    }
    if (!linkedinUrl && !domain) {
      return NextResponse.json({ error: 'Need a LinkedIn URL or a company domain to look up an email' }, { status: 400 });
    }

    let found: MoltsetsResult = { email: null, riskScore: null };
    if (linkedinUrl) {
      found = await callTool(apiKey, 'linkedin_to_business_email', { linkedin_url: linkedinUrl });
    }
    if (!found.email && domain) {
      found = await callTool(apiKey, 'search_business_email_by_name', {
        first_name: firstName,
        last_name: lastName || '',
        company_domain: domain,
      });
    }

    if (!found.email) {
      return NextResponse.json({ email: null });
    }

    const emailCol = await resolveConnectionsColumn('email');
    await postToAppsScript({ rowIndex: Number(rowIndex), cells: [{ col: emailCol, value: found.email }] });
    const draftResult = await draftEmailForContact(Number(rowIndex), true);

    return NextResponse.json({
      email: found.email,
      riskScore: found.riskScore,
      drafted: draftResult.ok && !draftResult.skipped,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
