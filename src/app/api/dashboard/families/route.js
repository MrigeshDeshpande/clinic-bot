import { NextResponse } from 'next/server';
import { getSql, runMigrations } from '@/db/pool';
import { getRequestTenant } from '@/lib/tenant';
import { createFamilyMember, normalizePhone } from '@/db/repositories/patientRepository';
import { getInverseRelationship, normalizeRelationshipType } from '@/lib/familyUtils';
import { logger } from '@/lib/logger';
import { checkRateLimit, jsonError, sanitizeResponse } from '@/lib/apiAuth';

export async function GET(req) {
  const rateErr = checkRateLimit(req);
  if (rateErr) return rateErr;
  try {
    await runMigrations();
    const sql = getSql();
    const tenant = await getRequestTenant(req);
    const { searchParams } = new URL(req.url);
    const q = (searchParams.get('q') || '').trim();
    const showAll = searchParams.get('all') === '1';

    let matchedPhones = null;
    if (q.length >= 2) {
      const term = `%${q}%`;
      const cleaned = normalizePhone(q);
      const phoneTerm = cleaned ? `%${cleaned}%` : term;
      const phoneRows = await sql`
        SELECT DISTINCT phone
        FROM patients
        WHERE clinic_id = ${tenant.clinicId}
          AND phone IS NOT NULL AND phone <> ''
          AND (name ILIKE ${term} OR phone ILIKE ${phoneTerm})
        LIMIT 50
      `;
      matchedPhones = phoneRows.map(r => r.phone);
      if (matchedPhones.length === 0) {
        return NextResponse.json({ families: [] });
      }
    }

    let groupRows;
    if (matchedPhones) {
      groupRows = await sql`
        SELECT
          p.phone,
          COUNT(*)::int AS member_count,
          MAX(p.updated_at) AS last_activity
        FROM patients p
        WHERE p.clinic_id = ${tenant.clinicId} AND p.phone = ANY(${matchedPhones})
        GROUP BY p.phone
        ORDER BY COUNT(*) DESC, MAX(p.updated_at) DESC NULLS LAST
        LIMIT 50
      `;
    } else if (showAll) {
      groupRows = await sql`
        SELECT
          p.phone,
          COUNT(*)::int AS member_count,
          MAX(p.updated_at) AS last_activity
        FROM patients p
        WHERE p.clinic_id = ${tenant.clinicId} AND p.phone IS NOT NULL AND p.phone <> ''
        GROUP BY p.phone
        ORDER BY COUNT(*) DESC, MAX(p.updated_at) DESC NULLS LAST
        LIMIT 60
      `;
    } else {
      groupRows = await sql`
        SELECT
          p.phone,
          COUNT(*)::int AS member_count,
          MAX(p.updated_at) AS last_activity
        FROM patients p
        WHERE p.clinic_id = ${tenant.clinicId} AND p.phone IS NOT NULL AND p.phone <> ''
        GROUP BY p.phone
        HAVING COUNT(*) > 1
        ORDER BY COUNT(*) DESC, MAX(p.updated_at) DESC NULLS LAST
        LIMIT 60
      `;
    }

    const phones = groupRows.map(g => g.phone);
    if (phones.length === 0) {
      return NextResponse.json({ families: [] });
    }

    const members = await sql`
      SELECT
        p.id,
        p.name,
        p.age,
        p.sex,
        p.phone,
        p.wa_id,
        p.created_at,
        (
          SELECT COUNT(*)::int FROM appointments a
          WHERE a.patient_id = p.id AND a.status = 'completed'
        ) AS visit_count
      FROM patients p
      WHERE p.phone = ANY(${phones})
      ORDER BY p.created_at ASC
    `;

    // Fetch relationships among these members
    const memberIds = members.map(m => m.id);
    const rels = memberIds.length > 0
      ? await sql`
          SELECT patient_id, related_patient_id, relationship_type
          FROM patient_relationships
          WHERE patient_id = ANY(${memberIds}) AND related_patient_id = ANY(${memberIds})
        `
      : [];

    const relMap = new Map();
    for (const r of rels) {
      relMap.set(`${r.patient_id}:${r.related_patient_id}`, r.relationship_type);
    }

    const byPhone = new Map();
    for (const m of members) {
      if (!byPhone.has(m.phone)) byPhone.set(m.phone, []);
      byPhone.get(m.phone).push(m);
    }

    const families = groupRows.map(g => {
      const groupMembers = byPhone.get(g.phone) || [];
      const primary = groupMembers[0];
      return {
        phone: g.phone,
        memberCount: g.member_count,
        primaryPatientId: primary?.id || null,
        members: groupMembers.map((m, idx) => ({
          ...m,
          isPrimary: idx === 0,
          relationshipToPrimary: idx === 0
            ? 'primary'
            : (relMap.get(`${primary.id}:${m.id}`) || 'family'),
        })),
      };
    });

    return NextResponse.json({ families: sanitizeResponse(families) });
  } catch (error) {
    logger.error('FAMILIES_LIST_ERROR', { error: error.message });
    return jsonError(error);
  }
}

export async function POST(req) {
  const rateErr = checkRateLimit(req);
  if (rateErr) return rateErr;
  try {
    await runMigrations();
    const sql = getSql();
    const body = await req.json();
    const { phone, primaryPatientId, name, age, sex, relationshipType } = body;

    if (!name || !name.trim()) {
      return NextResponse.json({ error: 'Name is required' }, { status: 400 });
    }

    let cleanPhone = normalizePhone(phone);
    let primary = null;

    if (primaryPatientId) {
      const rows = await sql`
        SELECT id, phone, wa_id, location FROM patients WHERE id = ${primaryPatientId} LIMIT 1
      `;
      if (rows.length > 0) {
        primary = rows[0];
        if (!cleanPhone) cleanPhone = normalizePhone(primary.phone);
      }
    }

    if (!cleanPhone || cleanPhone.length < 10) {
      return NextResponse.json({ error: 'Valid 10-digit mobile number is required' }, { status: 400 });
    }

    if (!primary) {
      const existingOnPhone = await sql`
        SELECT id, phone, wa_id, location FROM patients WHERE phone = ${cleanPhone} ORDER BY created_at ASC LIMIT 1
      `;
      primary = existingOnPhone[0] || null;
    }

    const newMember = await createFamilyMember({
      name: name.trim(),
      age: age ? parseInt(age, 10) : null,
      sex: sex || null,
      phone: cleanPhone,
      waId: primary?.wa_id || `91${cleanPhone}`,
      location: primary?.location || null,
    });

    if (!newMember) {
      return NextResponse.json({ error: 'Failed to create family member' }, { status: 500 });
    }

    const type = normalizeRelationshipType(relationshipType);
    const inverseType = getInverseRelationship(type);

    if (primary) {
      await sql`
        INSERT INTO patient_relationships (patient_id, related_patient_id, relationship_type)
        VALUES (${primary.id}, ${newMember.id}, ${type})
        ON CONFLICT (patient_id, related_patient_id) DO UPDATE SET relationship_type = EXCLUDED.relationship_type
      `;
      await sql`
        INSERT INTO patient_relationships (patient_id, related_patient_id, relationship_type)
        VALUES (${newMember.id}, ${primary.id}, ${inverseType})
        ON CONFLICT (patient_id, related_patient_id) DO UPDATE SET relationship_type = EXCLUDED.relationship_type
      `;
    }

    return NextResponse.json({ patient: sanitizeResponse(newMember) }, { status: 201 });
  } catch (error) {
    logger.error('FAMILIES_CREATE_ERROR', { error: error.message });
    return jsonError(error);
  }
}
