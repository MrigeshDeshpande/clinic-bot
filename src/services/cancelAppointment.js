import { notifyActivity } from '@/lib/messageEvents';

export async function cancelAppointment(sql, id, reason, clinicId = null) {
  const [appointment] = await sql`
    UPDATE appointments SET
      status = 'cancelled',
      cancelled_at = NOW(),
      cancellation_reason = ${reason || null},
      prescription_key = NULL,
      compiled_document_key = NULL,
      updated_at = NOW()
    WHERE id = ${id} AND status = 'confirmed'
      AND (${clinicId}::uuid IS NULL OR clinic_id = ${clinicId})
    RETURNING id, status, cancelled_at, cancellation_reason, patient_name, patient_id
  `;
  if (!appointment) {
    throw Object.assign(
      new Error('Appointment already cancelled, completed, or not found'),
      { status: 400 }
    );
  }
  notifyActivity({
    type: 'appointment_cancelled',
    title: `Appointment cancelled · ${appointment.patient_name || 'Patient'}`,
    detail: reason || 'Cancelled',
    patientId: appointment.patient_id,
  });
  return appointment;
}
