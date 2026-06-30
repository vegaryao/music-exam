import { useState, useEffect, useCallback } from 'react';
import { callFunction } from '../cloudbase';
import styles from './Assignments.module.css';

export default function Assignments() {
  const [assignments, setAssignments] = useState([]);
  const [classes, setClasses] = useState([]);
  const [papers, setPapers] = useState([]);
  const [filterClass, setFilterClass] = useState('');
  const [loading, setLoading] = useState(false);
  const [modal, setModal] = useState(null);
  const [toast, setToast] = useState(null);

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 2500);
  };

  const fetchAssignments = useCallback(() => {
    if (!filterClass) { setAssignments([]); return; }
    setLoading(true);
    callFunction('admin-web-list-assignments', { classCode: filterClass })
      .then(r => setAssignments(r.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [filterClass]);

  useEffect(() => {
    callFunction('admin-web-list-classes', {}).then(r => setClasses(r.data)).catch(console.error);
    callFunction('admin-web-list-papers', {}).then(r => setPapers(r.data)).catch(console.error);
  }, []);
  useEffect(() => { fetchAssignments(); }, [fetchAssignments]);

  async function handleSubmit(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const data = Object.fromEntries(fd.entries());
    try {
      await callFunction('assignment-create', {
        classCode: data.classCode,
        paperId: data.paperId,
        title: data.title || undefined,
        dueAt: data.dueAt || undefined,
      });
      setModal(null);
      fetchAssignments();
      showToast('布置成功');
    } catch (err) {
      alert(err.message);
    }
  }

  return (
    <div>
      {toast && <div className={`toast toast-${toast.type}`}>{toast.msg}</div>}

      <div className="page-header">
        <h2 className="page-title">作业管理</h2>
        <button className="btn btn-primary" onClick={() => setModal({ type: 'create' })}>+ 布置作业</button>
      </div>

      <div className={styles.filter}>
        <select className="input" value={filterClass} onChange={e => setFilterClass(e.target.value)} style={{ width: 240 }}>
          <option value="">请选择班级</option>
          {classes.map(c => <option key={c.classCode} value={c.classCode}>{c.name} ({c.classCode})</option>)}
        </select>
      </div>

      {!filterClass ? (
        <div className="empty-state">请先选择班级查看作业</div>
      ) : loading ? (
        <div className="loading">加载中…</div>
      ) : assignments.length === 0 ? (
        <div className="empty-state">该班级暂无作业</div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>作业标题</th>
                <th>试卷</th>
                <th>学科</th>
                <th>截止时间</th>
                <th>创建时间</th>
              </tr>
            </thead>
            <tbody>
              {assignments.map(a => (
                <tr key={a._id}>
                  <td><strong>{a.title || a.paperId}</strong></td>
                  <td><code>{a.paperId}</code></td>
                  <td><span className="tag tag-teal">{a.subject}</span></td>
                  <td className={a.dueAt && new Date(a.dueAt) < Date.now() ? styles.expired : ''}>
                    {a.dueAtText}
                  </td>
                  <td className={styles.dateCell}>
                    {a.createdAt ? new Date(a.createdAt).toLocaleDateString('zh-CN') : '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {modal && (
        <div className="modal-overlay" onClick={() => setModal(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h3 className="modal-title">布置作业</h3>
            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label className="label">目标班级</label>
                <select className="input" name="classCode" required defaultValue={filterClass}>
                  <option value="">请选择班级</option>
                  {classes.map(c => <option key={c.classCode} value={c.classCode}>{c.name} ({c.classCode})</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="label">选择试卷</label>
                <select className="input" name="paperId" required defaultValue="">
                  <option value="">请选择试卷</option>
                  {papers.map(p => <option key={p.paperId} value={p.paperId}>{p.title} ({p.subject})</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="label">作业标题（可选，默认用试卷标题）</label>
                <input className="input" name="title" placeholder="如：周末练习" />
              </div>
              <div className="form-group">
                <label className="label">截止日期（可选）</label>
                <input className="input" name="dueAt" type="date" />
              </div>
              <div className="modal-actions">
                <button type="button" className="btn btn-outline" onClick={() => setModal(null)}>取消</button>
                <button type="submit" className="btn btn-primary">布置</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
