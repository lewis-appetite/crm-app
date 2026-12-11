'use client';

import { useState } from 'react';
import { ScheduledFollowUp } from '@/lib/sheets';
import styles from '../OutreachApp.module.css';

const PRESETS = [
  { label: '1 month', months: 1 },
  { label: '3 months', months: 3 },
  { label: '6 months', months: 6 },
];

// <input type="date"> speaks YYYY-MM-DD; the sheet speaks DD/MM/YYYY
const toInput = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const toSheet = (v: string) => v.split('-').reverse().join('/');

function monthsFromNow(months: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() + months);
  return toInput(d);
}

export default function ScheduleFollowUp({ plan, onSchedule }: {
  plan: ScheduledFollowUp | undefined;
  onSchedule: (until: string, tag: string) => void;
}) {
  const [date, setDate] = useState(plan ? plan.until.split('/').reverse().join('-') : '');
  const [tag, setTag] = useState(plan?.tag ?? '');
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const minDate = toInput(tomorrow);

  return (
    <div className={styles.scheduleBox}>
      <label className={styles.editLabel}>Snooze until</label>
      <div className={styles.scheduleRow}>
        {PRESETS.map(p => (
          <button key={p.label} className={styles.hideBtn} onClick={() => setDate(monthsFromNow(p.months))}>
            {p.label}
          </button>
        ))}
      </div>
      <input className={styles.editInput} type="date" min={minDate} value={date} onChange={e => setDate(e.target.value)} />
      <input
        className={styles.editInput}
        placeholder="Tag, e.g. No bandwidth until Q2"
        value={tag}
        onChange={e => setTag(e.target.value)}
      />
      <div className={styles.scheduleRow}>
        <button
          className={styles.editSaveBtn}
          disabled={date < minDate}
          onClick={() => onSchedule(toSheet(date), tag.trim() || 'Follow up')}
        >
          {plan ? 'Update snooze' : 'Snooze'}
        </button>
        {plan && (
          <button className={styles.editCancelBtn} onClick={() => { onSchedule('', ''); setDate(''); setTag(''); }}>
            Remove
          </button>
        )}
      </div>
      {plan && !plan.due && (
        <span className={styles.scheduledNote}>Hidden from Follow-ups until {plan.until}</span>
      )}
    </div>
  );
}
