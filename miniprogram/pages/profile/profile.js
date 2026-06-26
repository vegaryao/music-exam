const { callCloud } = require('../../utils/request');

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
  },

  onShow() {
    const app = getApp();
    const user = app && app.globalData && app.globalData.user;
    if (user) {
      const roleMap = { student: '学生', teacher: '教师', admin: '管理员' };
      this.setData({
        user,
        roleText: roleMap[user.role] || '学生',
        isTeacher: user.role === 'teacher' || user.role === 'admin',
      });
    }
    if (app && app.globalData && app.globalData.cloudReady) {
      this.loadStats();
    }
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