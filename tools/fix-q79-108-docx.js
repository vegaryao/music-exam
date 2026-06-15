/**
 * 根据调号拍号.docx 修复 Q79-108 的 stem/key/meter/bars/maxRecordSeconds
 * DOCX 数据:
 *   Q79:  C大调, 4/4拍, 8小节
 *   Q80:  C大调, 3/4拍, 16小节
 *   ...
 *   Q108: C大调, 3/8拍, 16小节
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const META_PATH = path.join(ROOT, 'data', 'vocal', 'metadata.json');

// 从 DOCX 提取的调号拍号数据 (题号 → {meter, bars})
const docxData = {
  79:  { meter: '4/4', bars: 8  },
  80:  { meter: '3/4', bars: 16 },
  81:  { meter: '4/4', bars: 8  },
  82:  { meter: '4/4', bars: 8  },
  83:  { meter: '3/4', bars: 16 },
  84:  { meter: '2/4', bars: 16 },
  85:  { meter: '4/4', bars: 8  },
  86:  { meter: '3/4', bars: 16 },
  87:  { meter: '4/4', bars: 8  },
  88:  { meter: '4/4', bars: 8  },
  89:  { meter: '4/4', bars: 12 },
  90:  { meter: '4/4', bars: 12 },
  91:  { meter: '4/4', bars: 8  },
  92:  { meter: '3/4', bars: 16 },
  93:  { meter: '3/4', bars: 16 },
  94:  { meter: '2/4', bars: 16 },
  95:  { meter: '4/4', bars: 8  },
  96:  { meter: '4/4', bars: 8  },
  97:  { meter: '3/4', bars: 16 },
  98:  { meter: '2/4', bars: 16 },
  99:  { meter: '4/4', bars: 8  },
  100: { meter: '4/4', bars: 8  },
  101: { meter: '3/4', bars: 16 },
  102: { meter: '4/4', bars: 8  },
  103: { meter: '4/4', bars: 8  },
  104: { meter: '3/4', bars: 16 },
  105: { meter: '3/4', bars: 16 },
  106: { meter: '3/4', bars: 16 },
  107: { meter: '4/4', bars: 8  },
  108: { meter: '3/8', bars: 16 },
};

function buildStem(n, key, meter, bars, tempo) {
  const keyLabel = key === 'C' ? 'C大调' : `${key}大调`;
  const groupMap = { C: 'C自然调', G: '一升调', F: '一降调' };
  const group = groupMap[key] || 'C自然调';
  return `视唱练习 ${n}（${group}·${keyLabel}，${meter}拍，${bars}小节，♩=${tempo}）`;
}

function buildAnalysis(key) {
  if (key === 'F') return 'F大调视唱，注意 Bb 降号音准，保持节奏稳定。';
  if (key === 'G') return 'G大调视唱，注意 F# 升号音准，保持节奏稳定。';
  return 'C大调视唱，注意音阶自然音准，保持节奏稳定。';
}

function getDifficulty(meter) {
  if (meter === '4/4' || meter === '2/4') return 1;
  if (meter === '3/4' || meter === '3/8') return 2;
  if (meter === '6/4' || meter === '6/8') return 2;
  if (meter === '7/4' || meter === '8/4') return 2;
  return 1;
}

function getMaxRecord(bars) {
  if (bars >= 12) return 90;
  if (bars >= 9) return 70;
  return 60;
}

// Read current metadata
const list = JSON.parse(fs.readFileSync(META_PATH, 'utf8'));
const key = 'C'; // All Q79-108 are C大调 per DOCX
const tempo = 60;
let updated = 0;

for (const q of list) {
  const qn = parseInt(q.id.replace('VOC-GD-', '')) - 100;
  if (qn >= 79 && qn <= 108) {
    const docx = docxData[qn];
    if (!docx) {
      console.log(`WARN: Q${qn} (${q.id}) not in DOCX data, skipping`);
      continue;
    }
    const meter = docx.meter;
    const bars = docx.bars;

    q.key = key;
    q.meter = meter;
    q.topicId = 'vocal_key_c';
    q.difficulty = getDifficulty(meter);
    q.stem = buildStem(qn, key, meter, bars, tempo);
    q.analysis = buildAnalysis(key);
    q.maxRecordSeconds = getMaxRecord(bars);
    q.tempo = tempo;

    updated++;
    console.log(`  ✓ Q${qn} ${q.id}: ${meter} ${bars}小节 → diff:${q.difficulty} rec:${q.maxRecordSeconds}s`);
  }
}

fs.writeFileSync(META_PATH, JSON.stringify(list, null, 2));
console.log(`\n已修复 ${updated} 题 → ${META_PATH}`);
