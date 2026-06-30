import { useState, useEffect, useCallback } from 'react';
import { callFunction } from '../cloudbase';
import styles from './VocalReview.module.css';

const GRADE_LABELS = { S: '优秀', A: '良好', B: '及格', C: '不及格', D: '较差' };
const GRADE_COLORS = { S: '#1a5f4a', A: '#2e7d32', B: '#f57f17', C: '#e65100', D: '#c62828' };

export default function VocalReview() {
  const [classes, setClasses] = useState([]);
  const [filterClass, setFilterClass] = useState('');
  const [loading, setLoading] = useState(false);
  const [attempts, setAttempts] = useState([]);
  const [students, setStudents] = useState([]);
  const [expanded, setExpanded] = useState(null);
  const [audioUrl, setAudioUrl] = useState(null);
  const [audioLoading, setAudioLoading] = useState(false);

  useEffect(() => {
    callFunction('admin-web-list-classes', {}).then(r => setClasses(r.data)).catch(console.error);
  }, []);

  const fetchAttempts = useCallback(() => {
    if (!filterClass) { setAttempts([]); setStudents([]); return; }
    setLoading(true);
    callFunction('vocal-review-list', { classCode: filterClass })
      .then(r => {
        setAttempts(r.data.attempts || []);
        setStudents(r.data.students || []);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [filterClass]);

  useEffect(() => { fetchAttempts(); }, [fetchAttempts]);

  const playAudio = async (recordFileId) => {
    if (!recordFileId) return;
    setAudioLoading(true);
    try {
      const r = await callFunction('storage-get-url', { fileID: recordFileId });
      const files = r.data?.files || [];
      const url = files[0]?.tempFileURL;
      if (url) {
        setAudioUrl(url);
        setTimeout(() => setAudioUrl(null), 300000);
      }
    } catch (err) {
      console.error('获取播放链接失败', err);
    } finally {
      setAudioLoading(false);
    }
  };

  const formatDuration = (ms) => {
    if (!ms) return '-';
    const s = Math.round(ms / 1000);
    return `${Math.floor(s / 60)}′${String(s % 60).padStart(2, '0')}″`;
  };

  const toggleExpand = (id) => {
    setExpanded(expanded === id ? null : id);
  };

  return (
    <div>
      <div className="page-header">
        <h2 className="page-title">视唱回放</h2>
      </div>

      <div className={styles.filter}>
        <select className="input" value={filterClass} onChange={e => setFilterClass(e.target.value)} style={{ width: 240 }}>
          <option value="">请选择班级</option>
          {classes.map(c => <option key={c.classCode} value={c.classCode}>{c.name} ({c.classCode})</option>)}
        </select>
      </div>

      {!filterClass ? (
        <div className="empty-state">请先选择班级查看视唱记录</div>
      ) : loading ? (
        <div className="loading">加载中…</div>
      ) : attempts.length === 0 ? (
        <div className="empty-state">该班级暂无视唱记录</div>
      ) : (
        <>
          <div className={styles.summary}>
            共 {students.length} 名学生，{attempts.length} 条录音
          </div>

          {audioUrl && (
            <div className={styles.audioBar}>
              <audio controls autoPlay src={audioUrl} className={styles.audioPlayer} />
              <button className="btn btn-outline" onClick={() => setAudioUrl(null)}>关闭</button>
            </div>
          )}
          {audioLoading && <div className="loading">获取播放链接中…</div>}

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>学生</th>
                  <th>题目</th>
                  <th>时长</th>
                  <th>评分</th>
                  <th>日期</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {attempts.map(a => {
                  const score = a.autoScore;
                  const grade = score?.grade || '-';
                  return (
                    <tr key={a._id}>
                      <td><strong>{a.studentName}</strong></td>
                      <td className={styles.stemCell}>{a.questionStem || a.questionId}</td>
                      <td className="muted">{formatDuration(a.durationMs)}</td>
                      <td>
                        {score ? (
                          <span className={styles.gradeBadge} style={{ background: GRADE_COLORS[grade] || '#666' }}>
                            {Math.round(score.totalScore)}分 {GRADE_LABELS[grade] || grade}
                          </span>
                        ) : (
                          <span className="muted">-</span>
                        )}
                      </td>
                      <td className="muted">
                        {a.createdAt ? new Date(a.createdAt).toLocaleDateString('zh-CN') : '-'}
                      </td>
                      <td>
                        <div className={styles.actionBtns}>
                          <button className="btn btn-sm btn-outline" onClick={() => playAudio(a.recordFileId)}>
                            播放
                          </button>
                          {score && (
                            <button className="btn btn-sm btn-outline" onClick={() => toggleExpand(a._id)}>
                              {expanded === a._id ? '收起' : '详情'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {expanded && (() => {
            const a = attempts.find(x => x._id === expanded);
            if (!a || !a.autoScore) return null;
            const s = a.autoScore;
            return (
              <div className={styles.detailPanel}>
                <h4 className={styles.detailTitle}>评分详情 — {a.studentName} · {a.questionStem || a.questionId}</h4>
                <div className={styles.detailGrid}>
                  <div className={styles.detailItem}>
                    <span className={styles.detailLabel}>音准分</span>
                    <span className={styles.detailValue}>{s.pitchScore != null ? Math.round(s.pitchScore) : '-'}</span>
                  </div>
                  <div className={styles.detailItem}>
                    <span className={styles.detailLabel}>节奏分</span>
                    <span className={styles.detailValue}>{s.rhythmScore != null ? Math.round(s.rhythmScore) : '-'}</span>
                  </div>
                  <div className={styles.detailItem}>
                    <span className={styles.detailLabel}>总分</span>
                    <span className={styles.detailValue}>{Math.round(s.totalScore)}</span>
                  </div>
                  <div className={styles.detailItem}>
                    <span className={styles.detailLabel}>等级</span>
                    <span className={styles.detailValue} style={{ color: GRADE_COLORS[s.grade] || '#666' }}>
                      {GRADE_LABELS[s.grade] || s.grade}
                    </span>
                  </div>
                  {s.coverage != null && (
                    <div className={styles.detailItem}>
                      <span className={styles.detailLabel}>完整度</span>
                      <span className={styles.detailValue}>{Math.round(s.coverage * 100)}%</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}
        </>
      )}
    </div>
  );
}
