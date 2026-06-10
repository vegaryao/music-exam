import { useState, useEffect, useCallback } from 'react';
import { callFunction } from '../cloudbase';
import styles from './Orgs.module.css';

export default function Orgs() {
  const [orgs, setOrgs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(null); // { type: 'create'|'edit', data }

  const fetchOrgs = useCallback(() => {
    setLoading(true);
    callFunction('admin-web-list-orgs', {}).then(r => setOrgs(r.data)).catch(console.error).finally(() => setLoading(false));
  }, []);

  useEffect(() => { fetchOrgs(); }, [fetchOrgs]);

  async function handleSubmit(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const data = Object.fromEntries(fd.entries());
    const fn = modal.type === 'create' ? 'admin-web-create-org' : 'admin-web-update-org';
    try {
      await callFunction(fn, data);
      setModal(null);
      fetchOrgs();
    } catch (err) {
      alert(err.message);
    }
  }

  async function handleDelete(orgCode) {
    if (!confirm(`确定删除机构 "${orgCode}" 吗？此操作不可恢复。`)) return;
    try {
      await callFunction('admin-web-delete-org', { orgCode });
      fetchOrgs();
    } catch (err) {
      alert(err.message);
    }
  }

  return (
    <div>
      <div className={styles.header}>
        <h2 className={styles.pageTitle}>机构管理</h2>
        <button className="btn btn-primary" onClick={() => setModal({ type: 'create' })}>+ 新建机构</button>
      </div>

      {loading ? (
        <div className={styles.empty}>加载中…</div>
      ) : orgs.length === 0 ? (
        <div className={styles.empty}>暂无机构数据</div>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>机构编码</th>
              <th>机构名称</th>
              <th>联系人</th>
              <th>联系电话</th>
              <th>创建时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {orgs.map(org => (
              <tr key={org._id}>
                <td><code>{org.orgCode}</code></td>
                <td>{org.name}</td>
                <td>{org.contact || '-'}</td>
                <td>{org.phone || '-'}</td>
                <td>{org.createTime ? new Date(org.createTime).toLocaleDateString('zh-CN') : '-'}</td>
                <td>
                  <button className="btn btn-sm btn-outline" onClick={() => setModal({ type: 'edit', data: org })}>编辑</button>
                  <button className="btn btn-sm btn-danger-outline" style={{ marginLeft: 8 }} onClick={() => handleDelete(org.orgCode)}>删除</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {modal && (
        <div className="modal-overlay" onClick={() => setModal(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h3 className="modal-title">{modal.type === 'create' ? '新建机构' : '编辑机构'}</h3>
            <form onSubmit={handleSubmit}>
              {modal.type === 'edit' && <input type="hidden" name="orgCode" value={modal.data.orgCode} />}
              <div className="form-group">
                <label className="label">机构编码 {modal.type === 'create' && '(创建后不可修改)'}</label>
                <input className="input" name="orgCode" defaultValue={modal.data?.orgCode || ''} required disabled={modal.type === 'edit'} placeholder="如：ORG01" />
              </div>
              <div className="form-group">
                <label className="label">机构名称</label>
                <input className="input" name="name" defaultValue={modal.data?.name || ''} required placeholder="如：星海音乐学院附中" />
              </div>
              <div className="form-group">
                <label className="label">联系人</label>
                <input className="input" name="contact" defaultValue={modal.data?.contact || ''} />
              </div>
              <div className="form-group">
                <label className="label">联系电话</label>
                <input className="input" name="phone" defaultValue={modal.data?.phone || ''} />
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
