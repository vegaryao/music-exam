const { callCloud } = require('../../utils/request');
const { membership } = require('../../config/features');

const MEMBER_LABELS = {
  trial: '试用中', org_paid: '机构付费', self_paid: '自费会员', none: '未激活',
};

const TOPIC_NAMES = {
  interval: '音程', chord: '和弦', scale: '调式调性', rhythm: '节拍节奏',
  clef: '记谱法', form: '综合题', pitch: '音高与音准', triad: '三和弦',
  key_signature: '调号', notation: '记谱法', musical_term: '音乐术语',
};

const EAR_TOPIC_NAMES = {
  ear_pitch_pitch: '单音-音高', ear_pitch_compare: '单音-对比',
  ear_interval_pitch: '音程-音高', ear_interval_quality: '音程-性质',
  ear_chord_pitch: '和弦-音高', ear_chord_quality: '和弦-性质',
  ear_rhythm_4: '节奏-4拍子', ear_rhythm_8: '节奏-8拍子',
  ear_melody_single: '旋律-单声部', ear_melody_double: '旋律-双声部', ear_melody_compare: '旋律-对比',
  ear_scale_major_minor: '音阶-大小调', ear_scale_national: '音阶-民族调', ear_scale_medieval: '音阶-中古调',
  ear_mode_melody: '调式-旋律', ear_mode_interval: '调式-音程', ear_mode_alteration: '调式-变音',
  ear_general_basic: '常识',
};

Page({
  data: {
    user: null, roleText: '学生', isTeacher: false, stats: null,
    editingName: '', nameBeforeEdit: '',
    membership: false, memberLabel: '', memberDesc: '', memberWarn: false,
  },

  onShow() {
    const app = getApp();
    const user = app && app.globalData && app.globalData.user;
    if (user) {
      const roleMap = { student: '学生', teacher: '教师', admin: '管理员' };
      const displayName = user.realName && user.realName !== '微信用户' ? user.realName : '';
      this.setData({
        user,
        roleText: roleMap[user.role] || '学生',
        isTeacher: user.role === 'teacher' || user.role === 'admin',
        editingName: displayName,
      });
      this._updateMemberUI(user);
    }
    if (app && app.globalData && app.globalData.cloudReady) {
      this.loadStats();
    }
  },

  _updateMemberUI(user) {
    if (!membership) {
      this.setData({ membership: false });
      return;
    }
    const mt = user.memberType || 'none';
    const label = MEMBER_LABELS[mt] || '未激活';
    let desc = '';
    let warn = false;
    const now = Date.now();

    if (mt === 'trial') {
      const q = user.trialQuestions ?? 0;
      desc = `剩余 ${q} 题`;
      if (q <= 0) { warn = true; desc = '题目已用完'; }
    } else if (mt === 'org_paid' || mt === 'self_paid') {
      if (user.memberExpireAt) {
        const d = new Date(user.memberExpireAt);
        desc = `有效期至 ${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        if (d.getTime() < now) { warn = true; desc = '已过期 · ' + desc; }
      } else {
        desc = '永久有效';
      }
    } else {
      desc = '请联系管理员开通';
      warn = true;
    }

    this.setData({ membership: true, memberLabel: label, memberDesc: desc, memberWarn: warn });
  },

  onNameFocus(e) {
    this.setData({ nameBeforeEdit: this.data.editingName });
  },

  async onNameBlur(e) {
    const name = (e.detail.value || '').trim();
    this.setData({ editingName: name });
    await this._saveName(name);
  },

  async onNameConfirm(e) {
    const name = (e.detail.value || '').trim();
    this.setData({ editingName: name });
    await this._saveName(name);
  },

  async _saveName(name) {
    if (!name || name === this.data.nameBeforeEdit) return;
    try {
      const res = await callCloud('user-update-profile', { realName: name });
      if (res && res.realName) {
        const app = getApp();
        if (app && app.globalData) {
          app.globalData.user = { ...app.globalData.user, realName: res.realName };
          wx.setStorageSync('userBind', app.globalData.user);
        }
        this.setData({
          user: { ...this.data.user, realName: res.realName },
          editingName: res.realName,
        });
        wx.showToast({ title: '已保存', icon: 'success', duration: 1500 });
      }
    } catch (_) {
      // 静默失败，回退旧值
      this.setData({ editingName: this.data.nameBeforeEdit });
    }
  },

  onRevokePrivacy() {
    wx.showModal({
      title: '撤回声纹授权',
      content: '撤回后您将无法使用视唱练习功能，确定要撤回吗？',
      confirmText: '确定撤回',
      confirmColor: '#e74c3c',
      success: (res) => {
        if (res.confirm) {
          wx.removeStorageSync('vocal_privacy_agreed');
          wx.showToast({ title: '已撤回声纹授权', icon: 'none' });
        }
      },
    });
  },

  async loadStats() {
    try {
      const stats = await callCloud('stats-user-profile', {});
      if (stats && stats.weakTopics) {
        const mapNames = (list, map) => list.map(t => ({ ...t, name: map[t.topicId] || t.topicId }));
        stats.weakTopics.theory = mapNames(stats.weakTopics.theory || [], TOPIC_NAMES);
        stats.weakTopics.ear_training = mapNames(stats.weakTopics.ear_training || [], EAR_TOPIC_NAMES);
      }
      this.setData({ stats });
    } catch (_) {}
  },
});