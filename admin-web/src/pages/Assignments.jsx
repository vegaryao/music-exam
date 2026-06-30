import { useState, useEffect, useCallback } from 'react';
import { callFunction } from '../cloudbase';
import styles from './Assignments.module.css';

const SUBJECTS = [
  { value: 'sight_singing', label: '视唱' },
  { value: 'theory', label: '乐理' },
  { value: 'ear_training', label: '练耳' },
];

const PAGE_SIZE = 20;

export default function Assignments() {
  const [assignments, setAssignments] = useState([]);
  const [classes, setClasses] = useState([]);
  const [filterClass, setFilterClass] = useState('');
  const [loading, setLoading] = useState(false);
  const [modal, setModal] = useState(null);
  const [toast, setToast] = useState(null);

  // 题库选题状态
  const [pickSubject, setPickSubject] = useState('sight_singing');
  const [questions, setQuestions] = useState([]);
  const [qTotal, setQTotal] = useState(0);
  const [qPage, setQPage] = useState(1);
  const [qLoading, setQLoading] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [imageUrls, setImageUrls] = useState({});
  const [previewImage, setPreviewImage] = useState(null);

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
  }, []);
  useEffect(() => { fetchAssignments(); }, [fetchAssignments]);

  // 加载题库题目 + 谱面缩略图
  const loadQuestions = useCallback(async (subject, page) => {
    setQLoading(true);
    setImageUrls({});
    try {
      const r = await callFunction('question-list', { subject, page, pageSize: PAGE_SIZE });
      const list = r.data.list || [];
      setQuestions(list);
      setQTotal(r.data.total || 0);

      // 批量转换谱面临时链接
      const fileIds = list
        .filter(q => q.scoreImageUrl && q.scoreImageUrl.startsWith('cloud://'))
        .map(q => q.scoreImageUrl);
      if (fileIds.length) {
        try {
          const urlRes = await callFunction('storage-get-url', { fileList: fileIds });
          const files = urlRes.data && urlRes.data.files ? urlRes.data.files : [];
          const map = {};
          // fileID → tempFileURL
          const urlByFileId = {};
          files.forEach(f => { if (f.fileID && f.tempFileURL) urlByFileId[f.fileID] = f.tempFileURL; });
          list.forEach(q => {
            if (q.scoreImageUrl && urlByFileId[q.scoreImageUrl]) {
              map[q.id] = urlByFileId[q.scoreImageUrl];
            }
          });
          setImageUrls(map);
        } catch (_) {}
      }
    } catch (err) {
      console.error(err);
      setQuestions([]);
      setQTotal(0);
    } finally {
      setQLoading(false);
    }
  }, []);

  function openCreateModal() {
    setPickSubject('sight_singing');
    setQuestions([]);
    setQTotal(0);
    setQPage(1);
    setSelectedIds([]);
    setModal({ type: 'create' });
    loadQuestions('sight_singing', 1);
  }

  function handleSubjectChange(subject) {
    setPickSubject(subject);
    setQPage(1);
    setSelectedIds([]);
    loadQuestions(subject, 1);
  }

  function handlePageChange(page) {
    setQPage(page);
    loadQuestions(pickSubject, page);
  }

  function toggleQuestion(id) {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  }

  function toggleAll() {
    if (selectedIds.length === questions.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(questions.map(q => q.id));
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const data = Object.fromEntries(fd.entries());

    if (!selectedIds.length) {
      alert('请至少选择一道题目');
      return;
    }

    try {
      await callFunction('assignment-create', {
        classCode: data.classCode,
        questionIds: selectedIds,
        subject: pickSubject,
        title: data.title || undefined,
        dueAt: data.dueAt || undefined,
      });
      setModal(null);
      fetchAssignments();
      showToast(`已布置 ${selectedIds.length} 道题目`);
    } catch (err) {
      alert(err.message);
    }
  }

  const totalPages = Math.ceil(qTotal / PAGE_SIZE);

  return (
    <div>
      {toast && <div className={`toast toast-${toast.type}`}>{toast.msg}</div>}

      <div className="page-header">
        <h2 className="page-title">作业管理</h2>
        <button className="btn btn-primary" onClick={openCreateModal}>+ 布置作业</button>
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
                  <td><span className="tag tag-teal">{a.subject || '-'}</span></td>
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
          <div className={`modal ${styles.createModal}`} onClick={e => e.stopPropagation()}>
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
                <label className="label">学科</label>
                <select className="input" value={pickSubject} onChange={e => handleSubjectChange(e.target.value)}>
                  {SUBJECTS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </div>

              <div className="form-group">
                <label className="label">
                  选择题目
                  <span className={styles.qTotal}>（共 {qTotal} 题，已选 {selectedIds.length} 题）</span>
                </label>
                <div className={styles.qToolbar}>
                  <button type="button" className="btn btn-sm btn-outline" onClick={toggleAll}>
                    {selectedIds.length === questions.length && questions.length > 0 ? '取消全选' : '全选本页'}
                  </button>
                </div>
                {qLoading ? (
                  <div className="loading">加载题目中…</div>
                ) : questions.length === 0 ? (
                  <div className="empty-state">该学科暂无题目</div>
                ) : (
                  <>
                    <div className={styles.qList}>
                      {questions.map(q => (
                        <label key={q.id} className={styles.qItem}>
                          <input
                            type="checkbox"
                            className={styles.qCheck}
                            checked={selectedIds.includes(q.id)}
                            onChange={() => toggleQuestion(q.id)}
                          />
                          <code className={styles.qId}>{q.id}</code>
                          <span className={styles.qStem}>{(q.stem || '').slice(0, 50)}</span>
                          {imageUrls[q.id] && (
                            <img className={styles.qThumb} src={imageUrls[q.id]} alt={q.id}
                              onClick={e => { e.preventDefault(); e.stopPropagation(); setPreviewImage(imageUrls[q.id]); }} />
                          )}
                        </label>
                      ))}
                    </div>
                    {totalPages > 1 && (
                      <div className={styles.pagination}>
                        <button type="button" className="btn btn-sm btn-outline" disabled={qPage <= 1} onClick={() => handlePageChange(qPage - 1)}>上一页</button>
                        <span className={styles.pageInfo}>{qPage} / {totalPages}</span>
                        <button type="button" className="btn btn-sm btn-outline" disabled={qPage >= totalPages} onClick={() => handlePageChange(qPage + 1)}>下一页</button>
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="form-group">
                <label className="label">作业标题（可选）</label>
                <input className="input" name="title" placeholder="如：周末视唱练习" />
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

      {previewImage && (
        <div className={styles.lightbox} onClick={() => setPreviewImage(null)}>
          <img src={previewImage} alt="谱面预览" onClick={e => e.stopPropagation()} />
          <button className={styles.lightboxClose} onClick={() => setPreviewImage(null)}>✕</button>
        </div>
      )}
    </div>
  );
}
