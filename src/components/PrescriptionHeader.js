'use client';
import { useState, useEffect } from 'react';
import Image from 'next/image';
import { Poppins } from 'next/font/google';
import styles from './PrescriptionHeader.module.css';

const poppins = Poppins({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
});

export default function PrescriptionHeader({ clinic: clinicProp, doctor: doctorProp } = {}) {
  const [fetchedClinic, setFetchedClinic] = useState(null);
  const clinic = clinicProp || fetchedClinic;

  useEffect(() => {
    if (clinicProp) return;
    fetch('/api/dashboard/clinic/me')
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (d?.clinic) setFetchedClinic(d.clinic);
      })
      .catch(() => {});
  }, [clinicProp]);

  const clinicName = clinic?.name || 'Clinic Name';
  const clinicSubtitle = clinic?.subtitle || 'Dental Care & Implant Center';
  const clinicLogo = clinic?.logo_url || '/logo1.png';
  const clinicPhone = clinic?.phone || '';
  const clinicEmail = clinic?.email || '';
  const clinicAddress = clinic?.address || '';
  const docName = doctorProp?.name || 'Consulting Dental Surgeon';
  const docDesg = doctorProp?.designation || 'Dental Surgeon';
  const docReg = doctorProp?.registration || '';

  return (
    <header className={`${styles['rx-header']} ${poppins.className}`}>
      <div className={styles.left}>
        <div>
          <div className={styles['brand-row']}>
            <Image className={styles.logo} src={clinicLogo} alt={`${clinicName} logo`} width={58} height={58} />
            <div className={styles.brand}>
              <div className={styles.name}>{clinicName}</div>
            </div>
          </div>
          {clinicSubtitle && (
            <div className={styles.subtitle} style={{ paddingLeft: '84px', marginTop: '-3px' }}>
              <div className={styles.sub1}>{clinicSubtitle.toUpperCase()}</div>
            </div>
          )}
        </div>
        <div className={styles.timing}>
          <span>MON – SAT : 10 AM – 8 PM</span>
        </div>
      </div>
      <div className={styles.divider} />
      <div className={styles.right}>
        <div className={styles['doc-name-row']}>
          <span className={styles.ico}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <circle cx="12" cy="7.5" r="3.8" />
              <path d="M4.5 21c0-4.1 3.4-7 7.5-7s7.5 2.9 7.5 7" />
            </svg>
          </span>
          <span className={styles['doc-name']}>{docName}</span>
        </div>
        <div className={styles['doc-desg']}>{docDesg}</div>
        {docReg && <div className={styles['doc-reg']}>Reg. No. - {docReg}</div>}
        <div className={styles.contacts}>
          {clinicPhone && (
            <div className={styles.crow}>
              <span className={styles.badge}>
                <svg viewBox="0 0 24 24" fill="currentColor">
                  <path d="M6.6 10.8c1.4 2.8 3.8 5.2 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1C10.6 21 3 13.4 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.2.2 2.4.6 3.6.1.4 0 .8-.3 1l-2.2 2.2z" />
                </svg>
              </span>
              <a className={styles.ct} href={`tel:${clinicPhone}`}>{clinicPhone}</a>
            </div>
          )}
          {clinicEmail && (
            <div className={styles.crow}>
              <span className={styles.badge}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="3" y="5" width="18" height="14" rx="2" />
                  <path d="M3.5 7.5l8.5 6 8.5-6" />
                </svg>
              </span>
              <a className={styles.ct} href={`mailto:${clinicEmail}`}>{clinicEmail}</a>
            </div>
          )}
          {clinicAddress && (
            <div className={styles.crow}>
              <span className={styles.badge}>
                <svg viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 2c-3.9 0-7 3.1-7 7 0 5.2 7 13 7 13s7-7.8 7-13c0-3.9-3.1-7-7-7zm0 9.5a2.5 2.5 0 110-5 2.5 2.5 0 010 5z" />
                </svg>
              </span>
              <span>{clinicAddress}</span>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
