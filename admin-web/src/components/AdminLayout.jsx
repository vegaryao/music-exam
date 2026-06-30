import { Navigate } from 'react-router-dom';
import styles from './AdminLayout.module.css';

const NAV_ITEMS = [
  { hash: '#/', label: '仪表盘', icon: '◈' },
  { hash: '#/orgs', label: '机构管理', icon: '◆' },
  { hash: '#/classes', label: '班级管理', icon: '◇' },
  { hash: '#/teachers', label: '教师管理', icon: '♪' },
  { hash: '#/students', label: '学生管理', icon: '♫' },
  { hash: '#/assignments', label: '作业管理', icon: '📋' },
  { hash: '#/vocal-review', label: '视唱回放', icon: '🎵' },
];

function getHashPath() {
  return window.location.hash || '#/';
}

export default function AdminLayout({ user, onLogout, children }) {
  const curHash = getHashPath();

  return (
    <div className={styles.layout}>
      {/* 侧边栏 */}
      <aside className={styles.sidebar}>
        <div className={styles.brand}>
          <div className={styles.brandIcon}>♪</div>
          <div className={styles.brandName}>音乐联考</div>
          <div className={styles.brandSub}>管理后台</div>
        </div>

        <nav className={styles.nav}>
          {NAV_ITEMS.map(item => (
            <a
              key={item.hash}
              href={item.hash}
              className={`${styles.navItem} ${curHash === item.hash ? styles.navActive : ''}`}
            >
              <span className={styles.navIcon}>{item.icon}</span>
              <span>{item.label}</span>
            </a>
          ))}
        </nav>

        <div className={styles.sidebarFooter}>
          <div className={styles.userInfo}>
            <span className={styles.userName}>{user?.realName || '管理员'}</span>
          </div>
          <button className={styles.logoutBtn} onClick={onLogout}>退出登录</button>
        </div>
      </aside>

      {/* 主内容区 */}
      <main className={styles.main}>
        {children}
      </main>
    </div>
  );
}
