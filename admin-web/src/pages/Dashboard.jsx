import { useState, useEffect } from 'react';
import { callFunction } from '../cloudbase';
import styles from './Dashboard.module.css';

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    callFunction('admin-web-get-stats', {}).then(r => {
      setStats(r.data);
    }).catch(console.error).finally(() => setLoading(false));
  }, []);

  if (loading) return <div className={styles.loading}>加载中…</div>;

  const cards = [
    { label: '机构总数', value: stats?.orgCount ?? '-', icon: '◆' },
    { label: '班级总数', value: stats?.classCount ?? '-', icon: '◇' },
    { label: '教师总数', value: stats?.teacherCount ?? '-', icon: '♪' },
    { label: '学生总数', value: stats?.studentCount ?? '-', icon: '♫' },
  ];

  return (
    <div>
      <h2 className={styles.pageTitle}>仪表盘</h2>
      <div className={styles.grid}>
        {cards.map(c => (
          <div key={c.label} className={styles.card}>
            <div className={styles.cardIcon}>{c.icon}</div>
            <div className={styles.cardValue}>{c.value}</div>
            <div className={styles.cardLabel}>{c.label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
