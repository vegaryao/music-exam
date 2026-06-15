module.exports = [
  { id: 'ear_pitch', name: '单音听辨', type: 'section',
    children: [
      { id: 'ear_pitch_pitch', name: '音高', code: 'AA' },
      { id: 'ear_pitch_compare', name: '对比', code: 'AB' }
    ]
  },
  { id: 'ear_interval', name: '音程', type: 'section',
    children: [
      { id: 'ear_interval_pitch', name: '音程音高', code: 'BA' },
      { id: 'ear_interval_quality', name: '音程性质', code: 'BB' }
    ]
  },
  { id: 'ear_chord', name: '和弦', type: 'section',
    children: [
      { id: 'ear_chord_pitch', name: '和弦音高', code: 'CA' },
      { id: 'ear_chord_quality', name: '和弦性质', code: 'CB' }
    ]
  },
  { id: 'ear_rhythm', name: '节奏', type: 'section',
    children: [
      { id: 'ear_rhythm_4', name: '4拍子', code: 'DA' },
      { id: 'ear_rhythm_8', name: '8拍子', code: 'DB' }
    ]
  },
  { id: 'ear_melody', name: '旋律', type: 'section',
    children: [
      { id: 'ear_melody_single', name: '单声部谱例', code: 'EA' },
      { id: 'ear_melody_double', name: '双声部谱例', code: 'EB' },
      { id: 'ear_melody_compare', name: '旋律对比', code: 'EC' }
    ]
  },
  { id: 'ear_scale', name: '音阶', type: 'section',
    children: [
      { id: 'ear_scale_major_minor', name: '大小调', code: 'FA' },
      { id: 'ear_scale_national', name: '民族调', code: 'FB' },
      { id: 'ear_scale_medieval', name: '中古调', code: 'FC' }
    ]
  },
  { id: 'ear_mode', name: '调式', type: 'section',
    children: [
      { id: 'ear_mode_melody', name: '调式旋律', code: 'GA' },
      { id: 'ear_mode_interval', name: '调式音程', code: 'GB' },
      { id: 'ear_mode_alteration', name: '调式变音', code: 'GC' }
    ]
  },
  { id: 'ear_general', name: '常识', type: 'section',
    children: [
      { id: 'ear_general_basic', name: '常识', code: 'H' }
    ]
  }
];
