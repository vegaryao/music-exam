module.exports = [
  { id: 'ear_pitch', name: '单音听辨', type: 'section',
    children: [
      { id: 'ear_pitch_white', name: '白键单音' },
      { id: 'ear_pitch_chromatic', name: '变化音' }
    ]
  },
  { id: 'ear_interval', name: '音程听辨', type: 'section',
    children: [
      { id: 'ear_interval_melodic', name: '旋律音程' },
      { id: 'ear_interval_harmonic', name: '和声音程' }
    ]
  },
  { id: 'ear_chord', name: '和弦听辨', type: 'section',
    children: [
      { id: 'ear_chord_triad', name: '三和弦' }
    ]
  },
  { id: 'ear_rhythm', name: '节奏听记', type: 'section',
    children: [
      { id: 'ear_rhythm_2_4', name: '2/4拍' },
      { id: 'ear_rhythm_3_4', name: '3/4拍' },
      { id: 'ear_rhythm_4_4', name: '4/4拍' }
    ]
  },
  { id: 'ear_melody', name: '旋律听记', type: 'section',
    children: [
      { id: 'ear_melody_short', name: '短旋律 (4小节)' },
      { id: 'ear_melody_long', name: '长旋律 (8小节)' }
    ]
  }
];
