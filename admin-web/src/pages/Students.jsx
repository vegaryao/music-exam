import { useState, useEffect, useCallback } from 'react';
import { callFunction } from '../cloudbase';
import styles from './Students.module.css';

const MEMBER_LABELS = {
  trial: { text: '试用', cls: 'tag-teal' },
  none: { text: '未激活', cls: '' },
  org_paid: { text: '机构付费', cls: 'tag-purple' },
  self_paid: { text: '自费', cls: 'tag-blue' },
};

function memberLabel(type) {
  return MEMBER_LABELS[type] || MEMBER_LABELS.none;
}

export default function Students() {
  const [users, setUsers] = useState([]);
  const [orgs, setOrgs] = useState([]);
  const [classes, setClasses] = useState([]);
  const [filterOrg, setFilterOrg] = useState('');
  const [filterClass, setFilterClass] = useState('');
  const [keyword, setKeyword] = useState('');
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(null);
  const [toast, setToast] = useState(null);

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 2500);
  };

  const fetchUsers = useCallback(() => {
    setLoading(true);
    callFunction('admin-web-list-users', {
      role: 'student',
      orgCode: filterOrg || undefined,
      classCode: filterClass || undefined,
      keyword: keyword || undefined,
    }).then(r => setUsers(r.data)).catch(console.error).finally(() => setLoading(false));
  }, [filterOrg, filterClass, keyword]);

  useEffect(() => { callFunction('admin-web-list-orgs', {}).then(r => setOrgs(r.data)).catch(console.error); }, []);
  useEffect(() => { callFunction('admin-web-list-classes', { orgCode: filterOrg || undefined }).then(r => setClasses(r.data)).catch(console.error); }, [filterOrg]);
  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  const assigned = users.filter(u => u.orgCode).length;
  const unassigned = users.length - assigned;

  async function handleSubmit(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const data = Object.fromEntries(fd.entries());
    try {
      await callFunction('admin-web-update-user', data);
      setModal(null);
      fetchUsers();
      showToast('保存成功');
    } catch (err) {
      alert(err.message);
    }
  }

  async function handleDelete(userId, name) {
    if (!confirm(`确定删除学生「${name}」吗？此操作不可撤销。`)) return;
    try {
      await callFunction('admin-web-delete-user', { userId });
      fetchUsers();
      showToast('已删除');
    } catch (err) {
      alert(err.message);
    }
  }

  async function handleResetBinding(userId) {
    if (!confirm('确定要重置该学生的机构/班级绑定吗？')) return;
    try {
      await callFunction('admin-web-reset-binding', { userId });
      fetchUsers();
      showToast('绑定已重置');
    } catch (err) {
      alert(err.message);
    }
  }

  return (
    <div>
      {toast && <div className={`toast toast-${toast.type}`}>{toast.msg}</div>}

      <div className="page-header">
        <h2 className="page-title">学生管理</h2>
        <span className={styles.countBadge}>{users.length} 名学生</span>
      </div>

      {/* 统计卡片 */}
      <div className={styles.statsRow}>
        <div className={styles.statCard}>
          <div className={styles.statNumber}>{users.length}</div>
          <div className={styles.statLabel}>学生总数</div>
        </div>
        <div className={styles.statCard}>
          <div className={styles.statNumber}>{assigned}</div>
          <div className={styles.statLabel}>已分配机构</div>
        </div>
        <div className={`${styles.statCard} ${unassigned > 0 ? styles.statWarn : ''}`}>
          <div className={styles.statNumber}>{unassigned}</div>
          <div className={styles.statLabel}>未分配</div>
        </div>
        <div className={styles.statCard}>
          <div className={styles.statNumber}>{users.filter(u => u.trialQuestions > 0 || u.memberType === 'org_paid' || u.memberType === 'self_paid').length}</div>
          <div className={styles.statLabel}>可答题</div>
        </div>
      </div>

      {/* 搜索 + 筛选 */}
      <div className={styles.filterRow}>
        <input
          className="input"
          style={{ width: 240 }}
          placeholder="搜索姓名…"
          value={keyword}
          onChange={e => setKeyword(e.target.value)}
        />
        <select className="input" value={filterOrg} onChange={e => { setFilterOrg(e.target.value); setFilterClass(''); }} style={{ width: 200 }}>
          <option value="">全部机构</option>
          {orgs.map(o => <option key={o.orgCode} value={o.orgCode}>{o.name}</option>)}
        </select>
        <select className="input" value={filterClass} onChange={e => setFilterClass(e.target.value)} style={{ width: 200 }}>
          <option value="">全部班级</option>
          {classes.map(c => <option key={c.classCode} value={c.classCode}>{c.name}</option>)}
        </select>
      </div>

      {/* 表格 */}
      {loading ? (
        <div className="loading">加载中…</div>
      ) : users.length === 0 ? (
        <div className="empty-state">
          <div className={styles.emptyIcon}>♫</div>
          <div>暂无学生数据</div>
          <div className={styles.emptyHint}>学生在微信小程序端注册后会自动出现在这里</div>
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>姓名</th>
                <th>所属机构</th>
                <th>所属班级</th>
                <th>会员</th>
                <th>注册时间</th>
                <th style={{ width: 160 }}>操作</th>
              </tr>
            </thead>
            <tbody>
              {users.map(u => {
                const m = memberLabel(u.memberType);
                return (
                  <tr key={u._id}>
                    <td>
                      <span className={styles.studentName}>{u.realName || '-'}</span>
                      {u.username && <span className={styles.studentMeta}>@{u.username}</span>}
                      {u.openid && <span className={styles.studentMeta} style={{ fontSize: 10, display: 'block' }}>WX: {u.openid.slice(0, 12)}…</span>}
                    </td>
                    <td>
                      {u.orgCode ? (
                        <span className="tag tag-purple">{u.orgCode}</span>
                      ) : (
                        <span className={styles.unbound}>未分配</span>
                      )}
                    </td>
                    <td>
                      {u.classCode ? (
                        <span className="tag tag-teal">{u.classCode}</span>
                      ) : (
                        <span className={styles.unbound}>未分配</span>
                      )}
                    </td>
                    <td>
                      <span className={`tag ${m.cls}`}>{m.text}</span>
                      {u.memberType === 'trial' && (
                        <span className={styles.memberExtra}>余{u.trialQuestions}题</span>
                      )}
                      {u.memberExpireAt && (
                        <span className={styles.memberExtra}>
                          {new Date(u.memberExpireAt).toLocaleDateString('zh-CN')}到期
                        </span>
                      )}
                    </td>
                    <td className={styles.dateCell}>
                      {u.createTime ? new Date(u.createTime).toLocaleDateString('zh-CN') : '-'}
                    </td>
                    <td>
                      <div className={styles.actions}>
                        <button className="btn btn-sm btn-outline" onClick={() => setModal({ type: 'edit', data: u })}>编辑</button>
                        <button className="btn btn-sm btn-outline" style={{ color: 'var(--color-accent-teal)', borderColor: 'var(--color-accent-teal)' }} onClick={() => handleResetBinding(u._id)}>重置</button>
                        <button className="btn btn-sm" style={{ color: 'var(--color-danger)', background: 'var(--color-danger-bg)' }} onClick={() => handleDelete(u._id, u.realName)}>删除</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* 编辑弹窗 */}
      {modal && (
        <div className="modal-overlay" onClick={() => setModal(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h3 className="modal-title">编辑学生</h3>
            <form onSubmit={handleSubmit}>
              <input type="hidden" name="userId" value={modal.data._id} />
              <div className="form-group">
                <label className="label">姓名</label>
                <input className="input" name="realName" defaultValue={modal.data.realName || ''} required />
              </div>
              <div className="form-group">
                <label className="label">微信 OpenID（用于小程序登录匹配）</label>
                <input className="input" name="openid" defaultValue={modal.data.openid || ''} placeholder="留空则不修改" />
              </div>
              <div className="form-group">
                <label className="label">所属机构</label>
                <select className="input" name="orgCode" defaultValue={modal.data.orgCode || ''}>
                  <option value="">未分配</option>
                  {orgs.map(o => <option key={o.orgCode} value={o.orgCode}>{o.name}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="label">所属班级</label>
                <select className="input" name="classCode" defaultValue={modal.data.classCode || ''}>
                  <option value="">未分配</option>
                  {classes.map(c => <option key={c.classCode} value={c.classCode}>{c.name}</option>)}
                </select>
              </div>
              <div className={styles.divider} />
              <div className="form-group">
                <label className="label">会员类型</label>
                <select className="input" name="memberType" defaultValue={modal.data.memberType || 'trial'}>
                  <option value="trial">试用</option>
                  <option value="none">未激活</option>
                  <option value="org_paid">机构付费</option>
                  <option value="self_paid">自费</option>
                </select>
              </div>
              <div className="form-group">
                <label className="label">可用题数</label>
                <input className="input" name="trialQuestions" type="number" min="0" defaultValue={modal.data.trialQuestions ?? 50} />
              </div>
              <div className="form-group">
                <label className="label">会员到期日</label>
                <input className="input" name="memberExpireAt" type="date" defaultValue={modal.data.memberExpireAt ? new Date(modal.data.memberExpireAt).toISOString().split('T')[0] : ''} />
              </div>
              <div className="modal-actions">
                <button type="button" className="btn btn-outline" onClick={() => setModal(null)}>取消</button>
                <button type="submit" className="btn btn-primary">保存</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
