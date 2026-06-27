const TOPIC_META = {
  ear_pitch: { icon: '♪', color: '#2ecc71', desc: '单音音高与对比' },
  ear_interval: { icon: '♫', color: '#3498db', desc: '旋律音程与和声音程' },
  ear_chord: { icon: '♬', color: '#e67e22', desc: '三和弦、七和弦' },
  ear_rhythm: { icon: '♩', color: '#9b59b6', desc: '2/4、3/4、4/4拍' },
  ear_melody: { icon: '𝄞', color: '#e74c3c', desc: '单声部、双声部听记' },
  ear_scale: { icon: '♯', color: '#1abc9c', desc: '大小调、民族调、中古调' },
  ear_mode: { icon: '𝄪', color: '#e91e63', desc: '调式分析' },
  ear_general: { icon: '●', color: '#607d8b', desc: '音乐常识与术语' },
};

const TOPIC_COLORS = {
  ear_pitch_pitch: '#2ecc71',
  ear_pitch_compare: '#27ae60',
  ear_interval_pitch: '#3498db',
  ear_interval_quality: '#2980b9',
  ear_chord_pitch: '#e67e22',
  ear_chord_quality: '#d35400',
  ear_rhythm_4: '#9b59b6',
  ear_rhythm_8: '#8e44ad',
  ear_melody_single: '#e74c3c',
  ear_melody_double: '#c0392b',
  ear_melody_compare: '#a93226',
  ear_scale_major_minor: '#1abc9c',
  ear_scale_national: '#16a085',
  ear_scale_medieval: '#0e6655',
  ear_mode_melody: '#e91e63',
  ear_mode_interval: '#c2185b',
  ear_mode_alteration: '#ad1457',
  ear_general_basic: '#607d8b',
};

Page({
  data: {
    sections: [],
    topicMeta: TOPIC_META,
  },

  onLoad() {
    // 练耳板块暂未开放
    wx.showToast({ title: '练耳板块暂未开放', icon: 'none', duration: 2000 });
    setTimeout(() => wx.navigateBack({ delta: 1 }), 1500);
    return;
    /* 暂未开放，以下代码保留待启用
    const raw = require('../../assets/topic-tree-ear');
    const sections = raw.map((sec) => ({
      ...sec,
      meta: TOPIC_META[sec.id] || { icon: '♪', color: '#888', desc: '' },
      children: (sec.children || []).map((t) => ({
        ...t,
        color: TOPIC_COLORS[t.id] || '#888',
      })),
    }));
    this.setData({ sections });
    */
  },

  goRandomPractice() {
    wx.navigateTo({ url: '/pages/ear-training-practice/ear-training-practice' });
  },

  goTopicPractice(e) {
    const topicId = e.currentTarget.dataset.topicId;
    wx.navigateTo({ url: `/pages/ear-training-practice/ear-training-practice?topicId=${topicId}` });
  },
});
