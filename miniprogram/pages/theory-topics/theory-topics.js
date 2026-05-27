const TOPIC_META = {
  interval: { icon: '♪', color: '#3498db', desc: '音程的识别与性质判断' },
  chord: { icon: '♫', color: '#e67e22', desc: '三和弦、七和弦的识别' },
  scale: { icon: '♯', color: '#9b59b6', desc: '调式与调性分析' },
  rhythm: { icon: '♩', color: '#e74c3c', desc: '节拍、节奏型与拍号' },
  clef: { icon: '𝄞', color: '#1abc9c', desc: '谱号与记谱法知识' },
  form: { icon: '▦', color: '#2c3e50', desc: '曲式、音乐史综合' },
};

Page({
  data: {
    topics: [],
    topicMeta: TOPIC_META,
  },

  onLoad() {
    const raw = require('../../assets/topic-tree');
    const topics = raw.map((t) => ({
      ...t,
      meta: TOPIC_META[t.id] || { icon: '♪', color: '#888', desc: '' },
    }));
    this.setData({ topics });
  },

  goRandomPractice() {
    wx.navigateTo({ url: '/pages/exam/exam?source=random&paperId=PAPER-DEMO' });
  },

  goTopicPractice(e) {
    const topicId = e.currentTarget.dataset.topicId;
    wx.navigateTo({ url: `/pages/theory-practice/theory-practice?topicId=${topicId}` });
  },
});
