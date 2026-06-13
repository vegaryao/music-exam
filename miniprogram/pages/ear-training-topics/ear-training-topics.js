const TOPIC_COLORS = {
  ear_pitch_white: '#2ecc71',
  ear_pitch_chromatic: '#27ae60',
  ear_interval_melodic: '#3498db',
  ear_interval_harmonic: '#2980b9',
  ear_chord_triad: '#e67e22',
  ear_rhythm_2_4: '#9b59b6',
  ear_rhythm_3_4: '#8e44ad',
  ear_rhythm_4_4: '#7d3c98',
  ear_melody_short: '#e74c3c',
  ear_melody_long: '#c0392b',
};

Page({
  data: {
    sections: [],
  },

  onLoad() {
    const raw = require('../../assets/topic-tree-ear');
    const sections = raw.map((sec) => ({
      ...sec,
      children: (sec.children || []).map((t) => ({
        ...t,
        color: TOPIC_COLORS[t.id] || '#888',
      })),
    }));
    this.setData({ sections });
  },

  goTopicPractice(e) {
    const topicId = e.currentTarget.dataset.topicId;
    wx.navigateTo({ url: `/pages/ear-training-practice/ear-training-practice?topicId=${topicId}` });
  },
});
