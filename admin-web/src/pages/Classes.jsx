import { useState, useEffect, useCallback } from 'react';
import { callFunction } from '../cloudbase';
import styles from './Classes.module.css';

export default function Classes() {
  const [classes, setClasses] = useState([]);
  const [orgs, setOrgs] = useState([]);
  const [filterOrg, setFilterOrg] = useState('');
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(null);

  const fetchClasses = useCallback(() => {
    setLoading(true);
    callFunction('admin-web-list-classes', { orgCode: filterOrg || undefined }).then(r => setClasses(r.data)).catch(console.error).finally(() => setLoading(false));
  }, [filterOrg]);

  useEffect(() => { callFunction('admin-web-list-orgs', {}).then(r => setOrgs(r.data)).catch(console.error); }, []);
  useEffect(() => { fetchClasses(); }, [fetchClasses]);

  async function handleSubmit(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const data = Object.fromEntries(fd.entries());
    const fn = modal.type === 'create' ? 'admin-web-create-class' : 'admin-web-update-class';
    try {
      await callFunction(fn, data);
      setModal(null);
      fetchClasses();
    } catch (err) {
      alert(err.message);
    }
  }

  async function handleDelete(classCode, orgCode) {
    if (!confirm(`确定删除班级 "${classCode}" 吗？`)) return;
    try {
      await callFunction('admin-web-delete-class', { classCode, orgCode });
      fetchClasses();
    } catch (err) {
      alert(err.message);
    }
  }

  return (
    <div>
      <div className={styles.header}>
        <h2 className={styles.pageTitle}>班级管理</h2>
        <button className="btn btn-primary" onClick={() => setModal({ type: 'create' })}>+ 新建班级</button>
      </div>

      <div className={styles.filter}>
        <select className="input" value={filterOrg} onChange={e => setFilterOrg(e.target.value)} style={{ width: 200 }}>
          <option value="">全部机构</option>
          {orgs.map(o => <option key={o.orgCode} value={o.orgCode}>{o.name}</option>)}
        </select>
      </div>

      {loading ? (
        <div className={styles.empty}>加载中…</div>
      ) : classes.length === 0 ? (
        <div className={styles.empty}>暂无班级数据</div>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>班级编码</th>
              <th>班级名称</th>
              <th>所属机构</th>
              <th>创建时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {classes.map(cls => (
              <tr key={cls._id}>
                <td><code>{cls.classCode}</code></td>
                <td>{cls.name}</td>
                <td>{cls.orgName || cls.orgCode}</td>
                <td>{cls.createTime ? new Date(cls.createTime).toLocaleDateString('zh-CN') : '-'}</td>
                <td>
                  <button className="btn btn-sm btn-outline" onClick={() => setModal({ type: 'edit', data: cls })}>编辑</button>
                  <button className="btn btn-sm btn-danger-outline" style={{ marginLeft: 8 }} onClick={() => handleDelete(cls.classCode, cls.orgCode)}>删除</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {modal && (
        <div className="modal-overlay" onClick={() => setModal(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h3 className="modal-title">{modal.type === 'create' ? '新建班级' : '编辑班级'}</h3>
            <form onSubmit={handleSubmit}>
              {modal.type === 'edit' && <input type="hidden" name="classCode" value={modal.data.classCode} />}
              <div className="form-group">
                <label className="label">所属机构</label>
                <select className="input" name="orgCode" defaultValue={modal.data?.orgCode || ''} required disabled={modal.type === 'edit'}>
                  <option value="">请选择机构</option>
                  {orgs.map(o => <option key={o.orgCode} value={o.orgCode}>{o.name}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="label">班级编码 {modal.type === 'create' && '(创建后不可修改)'}</label>
                <input className="input" name="classCode" defaultValue={modal.data?.classCode || ''} required disabled={modal.type === 'edit'} placeholder="如：C01" />
              </div>
              <div className="form-group">
                <label className="label">班级名称</label>
                <input className="input" name="name" defaultValue={modal.data?.name || ''} required placeholder="如：高一(1)班" />
              </div>
              <div className="modal-actions">
                <button type="button" className="btn btn-outline" onClick={() => setModal(null)}>取消</button>
                <button type="submit" className="btn btn-primary">{modal.type === 'create' ? '创建' : '保存'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
