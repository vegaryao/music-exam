const { callCloud } = require('../../utils/request');

const TOPIC_COLORS = {
  vocal_key_1sharp: '#3498db',
  vocal_key_1flat: '#e67e22',
  vocal_meter_2_4: '#9b59b6',
  vocal_meter_3_4: '#e74c3c',
  vocal_meter_4_4: '#1abc9c',
  vocal_meter_6_8: '#f39c12',
  vocal_exam_sim: '#c0392b',
};

Page({
  data: {
    sections: [],
    allTopics: [],
  },

  onLoad() {
    const raw = require('../../assets/topic-tree-vocal');
    const sections = raw.map((sec) => ({
      ...sec,
      children: (sec.children || []).map((t) => ({
        ...t,
        color: TOPIC_COLORS[t.id] || '#888',
      })),
    }));
    const allTopics = sections.reduce((arr, sec) => arr.concat(sec.children || []), []);
    this.setData({ sections, allTopics });
  },

  goTopicPractice(e) {
    const topicId = e.currentTarget.dataset.topicId;
    wx.navigateTo({ url: `/pages/vocal-practice/vocal-practice?topicId=${topicId}` });
  },
});
