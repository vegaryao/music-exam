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

const DIFFICULTY_LEVELS = [
  { value: 1, label: '基础' },
  { value: 2, label: '简单' },
  { value: 3, label: '进阶' },
  { value: 4, label: '困难' },
];

Page({
  data: {
    sections: [],
    allTopics: [],
    pickerVisible: false,
    pickerTopicId: '',
    pickerTopicName: '',
    pickerTimeSignature: '',
    pickerCounts: [],   // [{ value, label, count }]
    pickerLoading: false,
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

  /** 点击考点 → 弹出难度选择器 */
  goTopicPractice(e) {
    const topicId = e.currentTarget.dataset.topicId;
    const topicName = e.currentTarget.dataset.topicName || '';

    if (topicId && topicId.startsWith('vocal_meter_')) {
      const timeSignature = topicName.split(' ')[0];
      this.setData({
        pickerVisible: true,
        pickerTopicId: '',
        pickerTopicName: topicName,
        pickerTimeSignature: timeSignature,
        pickerCounts: DIFFICULTY_LEVELS.map(d => ({ ...d, count: -1 })),
        pickerLoading: true,
      });
      this._loadCounts({ timeSignature });
    } else {
      this.setData({
        pickerVisible: true,
        pickerTopicId: topicId,
        pickerTopicName: topicName,
        pickerTimeSignature: '',
        pickerCounts: DIFFICULTY_LEVELS.map(d => ({ ...d, count: -1 })),
        pickerLoading: true,
      });
      this._loadCounts({ topicId });
    }
  },

  /** 并行查询各难度题目数量 */
  async _loadCounts(filter) {
    const baseQuery = { subject: 'sight_singing', pageSize: 1 };
    if (filter.topicId) baseQuery.topicId = filter.topicId;
    if (filter.timeSignature) baseQuery.timeSignature = filter.timeSignature;

    try {
      const results = await Promise.all(
        DIFFICULTY_LEVELS.map(d =>
          callCloud('question-list', { ...baseQuery, difficulty: d.value })
            .then(r => ({ value: d.value, count: r && r.total != null ? r.total : 0 }))
            .catch(() => ({ value: d.value, count: 0 }))
        )
      );
      this.setData({
        pickerCounts: DIFFICULTY_LEVELS.map(d => {
          const found = results.find(r => r.value === d.value);
          return { ...d, count: found ? found.count : 0 };
        }),
        pickerLoading: false,
      });
    } catch (_) {
      this.setData({ pickerLoading: false });
    }
  },

  /** 关闭难度选择器 */
  closePicker() {
    this.setData({ pickerVisible: false });
  },

  /** 选择难度 → 进入练习 */
  goDifficultyPractice(e) {
    const diff = e.currentTarget.dataset.difficulty;
    const { pickerTopicId, pickerTimeSignature } = this.data;

    this.setData({ pickerVisible: false });

    if (pickerTimeSignature) {
      wx.navigateTo({
        url: `/pages/vocal-practice/vocal-practice?timeSignature=${pickerTimeSignature}&difficulty=${diff}`,
      });
    } else {
      wx.navigateTo({
        url: `/pages/vocal-practice/vocal-practice?topicId=${pickerTopicId}&difficulty=${diff}`,
      });
    }
  },
});
