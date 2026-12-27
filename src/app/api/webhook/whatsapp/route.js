import { processEvent } from '@/lib/engine';
import { runMigrations } from '@/db/pool';
import { getClinicByPhoneNumberId } from '@/lib/tenant';
import { runWithWhatsAppContext } from '@/lib/whatsapp';
import { logger } from '@/lib/logger';
import { WEBHOOK_LIMITER } from '@/lib/rateLimit';

export async function GET(req) {
  const rateCheck = WEBHOOK_LIMITER(req);
  if (rateCheck.blocked) {
    return new Response('Too many requests', { status: 429 });
  }
    const { searchParams } = new URL(req.url);
    const mode = searchParams.get('hub.mode');
    const token = searchParams.get('hub.verify_token');
    const challenge = searchParams.get('hub.challenge');

    if (mode === 'subscribe' && token === process.env.WHATSAPP_VERIFY_TOKEN) {
        return new Response(challenge, { status: 200 });
    }
    return new Response('Forbidden', { status: 403 });
}

export async function POST(req) {
    const rateCheck = WEBHOOK_LIMITER(req);
    if (rateCheck.blocked) {
      return Response.json({ error: 'Too many requests' }, { status: 429 });
    }
    const rawBody = await req.text();

    // JSON.parse happens EXACTLY ONCE — right here — never again downstream
    let payload;
    try {
        payload = JSON.parse(rawBody);
    } catch {
        logger.warn('Invalid JSON in webhook body');
        return Response.json({ received: true }, { status: 200 });
    }

    // Ensure migrations complete before processing events (critical on cold start)
    await runMigrations().catch(err => logger.error('Migration failed', { error: err.message }));

    // Resolve target clinic by Meta phone_number_id
    const phoneNumberId = payload?.entry?.[0]?.changes?.[0]?.value?.metadata?.phone_number_id || null;
    const clinic = await getClinicByPhoneNumberId(phoneNumberId).catch(() => null);
    if (clinic && (!clinic.is_active || clinic.billing_locked || clinic.features?.whatsapp_bot === false)) {
      logger.warn('WEBHOOK_CLINIC_DISABLED', { clinicId: clinic.id, slug: clinic.slug });
      return Response.json({ received: true }, { status: 200 });
    }

    // Process the event inside the resolved clinic's WhatsApp context
    await runWithWhatsAppContext(
      {
        clinicId: clinic?.id || null,
        clinic,
        token: clinic?.whatsapp_access_token || null,
        phoneNumberId: clinic?.whatsapp_phone_number_id || phoneNumberId,
      },
      () => processEvent(payload)
    ).catch(err => logger.error('Unhandled engine error', { error: err.message }));

    return Response.json({ received: true }, { status: 200 });
}
