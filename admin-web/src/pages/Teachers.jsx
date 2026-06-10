import { useState, useEffect, useCallback } from 'react';
import { callFunction } from '../cloudbase';
import styles from './Teachers.module.css';

export default function Teachers() {
  const [users, setUsers] = useState([]);
  const [orgs, setOrgs] = useState([]);
  const [classes, setClasses] = useState([]);
  const [filterOrg, setFilterOrg] = useState('');
  const [filterClass, setFilterClass] = useState('');
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(null);

  const fetchUsers = useCallback(() => {
    setLoading(true);
    callFunction('admin-web-list-users', {
      role: 'teacher',
      orgCode: filterOrg || undefined,
      classCode: filterClass || undefined,
    }).then(r => setUsers(r.data)).catch(console.error).finally(() => setLoading(false));
  }, [filterOrg, filterClass]);

  useEffect(() => { callFunction('admin-web-list-orgs', {}).then(r => setOrgs(r.data)).catch(console.error); }, []);
  useEffect(() => { callFunction('admin-web-list-classes', { orgCode: filterOrg || undefined }).then(r => setClasses(r.data)).catch(console.error); }, [filterOrg]);
  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  async function handleSubmit(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const data = Object.fromEntries(fd.entries());
    const fn = modal.type === 'create' ? 'admin-web-create-user' : 'admin-web-update-user';
    if (modal.type === 'create') data.role = 'teacher';
    try {
      await callFunction(fn, data);
      setModal(null);
      fetchUsers();
    } catch (err) {
      alert(err.message);
    }
  }

  async function handleDelete(userId) {
    if (!confirm('确定删除该教师吗？')) return;
    try {
      await callFunction('admin-web-delete-user', { userId });
      fetchUsers();
    } catch (err) {
      alert(err.message);
    }
  }

  return (
    <div>
      <div className={styles.header}>
        <h2 className={styles.pageTitle}>教师管理</h2>
        <button className="btn btn-primary" onClick={() => setModal({ type: 'create' })}>+ 新建教师</button>
      </div>

      <div className={styles.filter}>
        <select className="input" value={filterOrg} onChange={e => { setFilterOrg(e.target.value); setFilterClass(''); }} style={{ width: 200 }}>
          <option value="">全部机构</option>
          {orgs.map(o => <option key={o.orgCode} value={o.orgCode}>{o.name}</option>)}
        </select>
        <select className="input" value={filterClass} onChange={e => setFilterClass(e.target.value)} style={{ width: 200, marginLeft: 12 }}>
          <option value="">全部班级</option>
          {classes.map(c => <option key={c.classCode} value={c.classCode}>{c.name}</option>)}
        </select>
      </div>

      {loading ? (
        <div className={styles.empty}>加载中…</div>
      ) : users.length === 0 ? (
        <div className={styles.empty}>暂无教师数据</div>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>姓名</th>
              <th>用户名</th>
              <th>所属机构</th>
              <th>所属班级</th>
              <th>创建时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {users.map(u => (
              <tr key={u._id}>
                <td>{u.realName || '-'}</td>
                <td><code>{u.username || '-'}</code></td>
                <td>{u.orgName || u.orgCode || '-'}</td>
                <td>{u.className || u.classCode || '-'}</td>
                <td>{u.createTime ? new Date(u.createTime).toLocaleDateString('zh-CN') : '-'}</td>
                <td>
                  <button className="btn btn-sm btn-outline" onClick={() => setModal({ type: 'edit', data: u })}>编辑</button>
                  <button className="btn btn-sm btn-danger-outline" style={{ marginLeft: 8 }} onClick={() => handleDelete(u._id)}>删除</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {modal && (
        <div className="modal-overlay" onClick={() => setModal(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h3 className="modal-title">{modal.type === 'create' ? '新建教师' : '编辑教师'}</h3>
            <form onSubmit={handleSubmit}>
              {modal.type === 'edit' && <input type="hidden" name="userId" value={modal.data._id} />}
              <div className="form-group">
                <label className="label">姓名</label>
                <input className="input" name="realName" defaultValue={modal.data?.realName || ''} required placeholder="如：李老师" />
              </div>
              {modal.type === 'create' && (
                <>
                  <div className="form-group">
                    <label className="label">用户名</label>
                    <input className="input" name="username" required placeholder="登录用户名" autoComplete="off" />
                  </div>
                  <div className="form-group">
                    <label className="label">密码</label>
                    <input className="input" name="password" type="password" required placeholder="至少6位" autoComplete="new-password" />
                  </div>
                </>
              )}
              <div className="form-group">
                <label className="label">所属机构</label>
                <select className="input" name="orgCode" defaultValue={modal.data?.orgCode || ''} required>
                  <option value="">请选择机构</option>
                  {orgs.map(o => <option key={o.orgCode} value={o.orgCode}>{o.name}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="label">所属班级</label>
                <select className="input" name="classCode" defaultValue={modal.data?.classCode || ''}>
                  <option value="">不分配</option>
                  {classes.map(c => <option key={c.classCode} value={c.classCode}>{c.name}</option>)}
                </select>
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
