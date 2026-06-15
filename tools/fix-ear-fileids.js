/**
 * 修正 ear-26day2-skeleton.json 中 cloud:// fileID 缺子 ID 的问题
 * 用法: node tools/fix-ear-fileids.js
 */
const fs = require('fs');
const path = require('path');

const SKELETON = path.join(__dirname, '../data/ear-uploads/ear-26day2-skeleton.json');
const ENV_ID = 'cloudbase-d4gvlw35ua35b4430';
const SUB_ID = '636c-cloudbase-d4gvlw35ua35b4430-1437144254';
const WRONG = `cloud://${ENV_ID}/`;
const CORRECT = `cloud://${ENV_ID}.${SUB_ID}/`;

const sk = JSON.parse(fs.readFileSync(SKELETON, 'utf8'));
let fixed = 0;

sk.questions.forEach(q => {
  ['imageUrl', 'audioUrl'].forEach(field => {
    if (q[field] && q[field].startsWith(WRONG)) {
      q[field] = q[field].replace(WRONG, CORRECT);
      fixed++;
    }
  });
});

fs.writeFileSync(SKELETON, JSON.stringify(sk, null, 2), 'utf8');
console.log(`修正: ${fixed} 个 fileID`);
console.log(`样例: ${sk.questions[0].audioUrl}`);
