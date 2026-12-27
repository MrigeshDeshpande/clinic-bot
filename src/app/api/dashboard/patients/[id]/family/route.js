import { NextResponse } from 'next/server';
import { getSql, runMigrations } from '@/db/pool';
import { getRequestTenant } from '@/lib/tenant';
import { createFamilyMember, normalizePhone } from '@/db/repositories/patientRepository';
import { getInverseRelationship, normalizeRelationshipType } from '@/lib/familyUtils';
import { logger } from '@/lib/logger';
import { checkRateLimit, jsonError, sanitizeResponse } from '@/lib/apiAuth';

export async function GET(req, { params }) {
  const rateErr = checkRateLimit(req);
  if (rateErr) return rateErr;
  try {
    await runMigrations();
    const tenant = await getRequestTenant(req);
    const sql = getSql();
    const { id } = await params;

    const currentRows = await sql`
      SELECT id, phone FROM patients WHERE id = ${id} AND clinic_id = ${tenant.clinicId} LIMIT 1
    `;
    if (currentRows.length === 0) {
      return NextResponse.json({ error: 'Patient not found' }, { status: 404 });
    }
    const cleanPhone = currentRows[0]?.phone ? normalizePhone(currentRows[0].phone) : null;

    const relationships = await sql`
      SELECT
        pr.id AS relationship_id,
        pr.relationship_type,
        p.id,
        p.name,
        p.age,
        p.sex,
        p.phone,
        p.created_at,
        FALSE AS shared_phone_only
      FROM patient_relationships pr
      JOIN patients p ON p.id = pr.related_patient_id
      WHERE pr.patient_id = ${id} AND p.clinic_id = ${tenant.clinicId}
      ORDER BY pr.created_at ASC
    `;

    // Also include any other patients sharing the exact same phone number in this clinic
    let sharedPhoneMembers = [];
    if (cleanPhone) {
      const linkedIds = new Set(relationships.map(r => r.id));
      const samePhone = await sql`
        SELECT id, name, age, sex, phone, created_at
        FROM patients
        WHERE clinic_id = ${tenant.clinicId} AND phone = ${cleanPhone} AND id <> ${id}
        ORDER BY created_at ASC
      `;
      sharedPhoneMembers = samePhone
        .filter(p => !linkedIds.has(p.id))
        .map(p => ({
          relationship_id: null,
          relationship_type: 'other',
          id: p.id,
          name: p.name,
          age: p.age,
          sex: p.sex,
          phone: p.phone,
          created_at: p.created_at,
          shared_phone_only: true,
        }));
    }

    return NextResponse.json({
      family: sanitizeResponse([...(relationships || []), ...sharedPhoneMembers]),
    });
  } catch (error) {
    logger.error('PATIENT_FAMILY_ERROR', { params, error: error.message });
    return jsonError(error);
  }
}

export async function POST(req, { params }) {
  const rateErr = checkRateLimit(req);
  if (rateErr) return rateErr;
  try {
    await runMigrations();
    const tenant = await getRequestTenant(req);
    const sql = getSql();
    const { id } = await params;
    const body = await req.json();
    const { relatedPatientId, relationshipType, createNew, name, age, sex } = body;

    const type = normalizeRelationshipType(relationshipType);
    const inverseType = getInverseRelationship(type);

    let targetId = relatedPatientId;

    if (createNew) {
      if (!name || !name.trim()) {
        return NextResponse.json({ error: 'Member name is required' }, { status: 400 });
      }
      const primaryRows = await sql`
        SELECT id, phone, wa_id, location FROM patients WHERE id = ${id} AND clinic_id = ${tenant.clinicId} LIMIT 1
      `;
      if (primaryRows.length === 0) {
        return NextResponse.json({ error: 'Primary patient not found' }, { status: 404 });
      }
      const primary = primaryRows[0];
      const newMember = await createFamilyMember({
        clinicId: tenant.clinicId,
        name: name.trim(),
        age: age ? parseInt(age, 10) : null,
        sex: sex || null,
        phone: primary.phone,
        waId: primary.wa_id || (primary.phone ? `91${normalizePhone(primary.phone)}` : null),
        location: primary.location || null,
      });
      if (!newMember) {
        return NextResponse.json({ error: 'Failed to create family member' }, { status: 500 });
      }
      targetId = newMember.id;
    } else {
      if (!targetId) {
        return NextResponse.json({ error: 'relatedPatientId is required' }, { status: 400 });
      }
      if (targetId === id) {
        return NextResponse.json({ error: 'Cannot link a patient to themselves' }, { status: 400 });
      }

      const patients = await sql`
        SELECT id FROM patients WHERE clinic_id = ${tenant.clinicId} AND id IN (${id}, ${targetId}) LIMIT 2
      `;
      if (patients.length !== 2) {
        return NextResponse.json({ error: 'One or both patients not found' }, { status: 404 });
      }
    }

    // Create bidirectional relationships with proper inverse type
    await sql`
      INSERT INTO patient_relationships (patient_id, related_patient_id, relationship_type)
      VALUES (${id}, ${targetId}, ${type})
      ON CONFLICT (patient_id, related_patient_id) DO UPDATE SET relationship_type = EXCLUDED.relationship_type
    `;
    await sql`
      INSERT INTO patient_relationships (patient_id, related_patient_id, relationship_type)
      VALUES (${targetId}, ${id}, ${inverseType})
      ON CONFLICT (patient_id, related_patient_id) DO UPDATE SET relationship_type = EXCLUDED.relationship_type
    `;

    const created = await sql`
      SELECT
        pr.id AS relationship_id,
        pr.relationship_type,
        p.id,
        p.name,
        p.age,
        p.sex,
        p.phone,
        p.created_at,
        FALSE AS shared_phone_only
      FROM patient_relationships pr
      JOIN patients p ON p.id = pr.related_patient_id
      WHERE pr.patient_id = ${id} AND pr.related_patient_id = ${targetId}
      LIMIT 1
    `;

    return NextResponse.json({ family: sanitizeResponse(created?.[0] || null) }, { status: 201 });
  } catch (error) {
    logger.error('PATIENT_FAMILY_CREATE_ERROR', { params, error: error.message });
    return jsonError(error);
  }
}

export async function DELETE(req, { params }) {
  const rateErr = checkRateLimit(req);
  if (rateErr) return rateErr;
  try {
    const sql = getSql();
    const { id } = await params;
    const { searchParams } = new URL(req.url);
    const relationshipId = searchParams.get('relationshipId');
    const relatedPatientId = searchParams.get('relatedPatientId');

    if (relationshipId) {
      // Delete by relationship ID (must belong to this patient)
      const rel = await sql`
        DELETE FROM patient_relationships
        WHERE id = ${relationshipId} AND patient_id = ${id}
        RETURNING related_patient_id
      `;
      if (rel.length > 0) {
        // Also delete the reverse relationship
        await sql`
          DELETE FROM patient_relationships
          WHERE patient_id = ${rel[0].related_patient_id} AND related_patient_id = ${id}
        `;
      }
    } else if (relatedPatientId) {
      // Delete by related patient ID
      await sql`
        DELETE FROM patient_relationships
        WHERE patient_id = ${id} AND related_patient_id = ${relatedPatientId}
      `;
      await sql`
        DELETE FROM patient_relationships
        WHERE patient_id = ${relatedPatientId} AND related_patient_id = ${id}
      `;
    } else {
      return NextResponse.json({ error: 'relationshipId or relatedPatientId required' }, { status: 400 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error('PATIENT_FAMILY_DELETE_ERROR', { params, error: error.message });
    return jsonError(error);
  }
}
