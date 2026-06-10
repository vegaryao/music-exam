const { callCloud } = require('../../utils/request');
const { mockExam } = require('../../config/features');

const TOPIC_COLORS = {
  vocal_key_c: '#2ecc71',
  vocal_key_1sharp: '#3498db',
  vocal_key_1flat: '#e67e22',
  vocal_meter_2_4: '#9b59b6',
  vocal_meter_3_4: '#e74c3c',
  vocal_meter_3_8: '#34495e',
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
    const filtered = mockExam ? raw : raw.filter((sec) => sec.id !== 'vocal_exam');
    const sections = filtered.map((sec) => ({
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
    // 拍号考点：按 scoreSpec.timeSignature 筛选，不走 topicId
    if (topicId && topicId.startsWith('vocal_meter_')) {
      const topicName = e.currentTarget.dataset.topicName || '';
      const timeSignature = topicName.split(' ')[0]; // "2/4 拍" → "2/4"
      wx.navigateTo({ url: `/pages/vocal-practice/vocal-practice?timeSignature=${timeSignature}` });
    } else {
      wx.navigateTo({ url: `/pages/vocal-practice/vocal-practice?topicId=${topicId}` });
    }
  },
});
