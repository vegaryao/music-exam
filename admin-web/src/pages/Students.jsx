import { useState, useEffect, useCallback } from 'react';
import { callFunction } from '../cloudbase';
import styles from './Students.module.css';

export default function Students() {
  const [users, setUsers] = useState([]);
  const [orgs, setOrgs] = useState([]);
  const [classes, setClasses] = useState([]);
  const [filterOrg, setFilterOrg] = useState('');
  const [filterClass, setFilterClass] = useState('');
  const [loading, setLoading] = useState(true);

  const fetchUsers = useCallback(() => {
    setLoading(true);
    callFunction('admin-web-list-users', {
      role: 'student',
      orgCode: filterOrg || undefined,
      classCode: filterClass || undefined,
    }).then(r => setUsers(r.data)).catch(console.error).finally(() => setLoading(false));
  }, [filterOrg, filterClass]);

  useEffect(() => { callFunction('admin-web-list-orgs', {}).then(r => setOrgs(r.data)).catch(console.error); }, []);
  useEffect(() => { callFunction('admin-web-list-classes', { orgCode: filterOrg || undefined }).then(r => setClasses(r.data)).catch(console.error); }, [filterOrg]);
  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  async function handleResetBinding(userId) {
    if (!confirm('确定要重置该学生的机构/班级绑定吗？')) return;
    try {
      await callFunction('admin-web-reset-binding', { userId });
      fetchUsers();
    } catch (err) {
      alert(err.message);
    }
  }

  return (
    <div>
      <div className={styles.header}>
        <h2 className={styles.pageTitle}>学生管理</h2>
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
        <div className={styles.empty}>暂无学生数据</div>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>姓名</th>
              <th>所属机构</th>
              <th>所属班级</th>
              <th>注册时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {users.map(u => (
              <tr key={u._id}>
                <td>{u.realName || '-'}</td>
                <td>{u.orgName || u.orgCode || '-'}</td>
                <td>{u.className || u.classCode || '-'}</td>
                <td>{u.createTime ? new Date(u.createTime).toLocaleDateString('zh-CN') : '-'}</td>
                <td>
                  <button className="btn btn-sm btn-danger-outline" onClick={() => handleResetBinding(u._id)}>重置绑定</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
