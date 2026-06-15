/**
 * 批量上传练耳素材（PNG + MP3）到云存储
 * 用法: node tools/upload-ear-batch.js <sourceDir> <cloudPrefix>
 * 示例: node tools/upload-ear-batch.js "d:/音乐高考/2025DXC/26联考第二天" "ear/26day2"
 *
 * 输出:
 *   1. 上传每个文件到云存储
 *   2. 生成 data/ear-uploads/<cloudPrefix>.json 文件对照表
 *   3. 生成导入 JSON 骨架，待用户补充题目元数据
 */

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ENV_ID = 'cloudbase-d4gvlw35ua35b4430';
const ENV_SUB_ID = '636c-cloudbase-d4gvlw35ua35b4430-1437144254';

function toCloudFileID(cloudPath) {
  return `cloud://${ENV_ID}.${ENV_SUB_ID}/${cloudPath}`;
}

function getQuestionNumber(filename) {
  // 从 "6.png" 提取 "6", 从 "1&2.png" 提取 "1"
  const m = filename.match(/^(\d+)/);
  return m ? parseInt(m[1], 10) : null;
}

function isSharedImage(filename) {
  return /^\d+&\d+\.(png|jpg|jpeg)$/i.test(filename);
}

function getSharedQuestionNumbers(filename) {
  // "1&2.png" → [1, 2]
  const m = filename.match(/^(\d+)&(\d+)/);
  return m ? [parseInt(m[1], 10), parseInt(m[2], 10)] : [];
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length < 2) {
    console.error('用法: node tools/upload-ear-batch.js <sourceDir> <cloudPrefix>');
    console.error('示例: node tools/upload-ear-batch.js "d:/音乐高考/2025DXC/26联考第二天" "ear/26day2"');
    process.exit(1);
  }

  const sourceDir = args[0];
  const cloudPrefix = args[1].replace(/\/$/, '');

  if (!fs.existsSync(sourceDir)) {
    console.error('目录不存在: ' + sourceDir);
    process.exit(1);
  }

  // 1. 扫描目录
  const files = fs.readdirSync(sourceDir);
  const pngFiles = files.filter(f => /\.(png|jpg|jpeg)$/i.test(f));
  const mp3Files = files.filter(f => /\.mp3$/i.test(f));

  console.log(`发现 ${pngFiles.length} 个图片, ${mp3Files.length} 个音频`);

  // 2. 分析题目-文件对应关系
  const questionFiles = {}; // { questionNumber: { images: [], audios: [] } }

  pngFiles.forEach(f => {
    if (isSharedImage(f)) {
      const nums = getSharedQuestionNumbers(f);
      nums.forEach(n => {
        if (!questionFiles[n]) questionFiles[n] = { images: [], audios: [] };
        questionFiles[n].images.push(f);
      });
    } else {
      const n = getQuestionNumber(f);
      if (n !== null) {
        if (!questionFiles[n]) questionFiles[n] = { images: [], audios: [] };
        questionFiles[n].images.push(f);
      }
    }
  });

  mp3Files.forEach(f => {
    const n = getQuestionNumber(f);
    if (n !== null) {
      if (!questionFiles[n]) questionFiles[n] = { images: [], audios: [] };
      questionFiles[n].audios.push(f);
    }
  });

  const questionNums = Object.keys(questionFiles).map(Number).sort((a, b) => a - b);
  console.log(`共 ${questionNums.length} 道题: ${questionNums.join(', ')}`);

  // 检查完整性
  const incomplete = questionNums.filter(n => {
    const q = questionFiles[n];
    return !q.images.length || !q.audios.length;
  });
  if (incomplete.length) {
    console.log(`警告: 以下题目缺少图片或音频: ${incomplete.join(', ')}`);
  }

  // 3. 上传所有文件
  const allFiles = [...new Set([
    ...pngFiles,
    ...mp3Files.filter(f => {
      // 排除整体音频（如 "26第二天.mp3"，不是单题的）
      const n = getQuestionNumber(f);
      return n !== null || f.match(/^\d/);
    })
  ])];

  console.log(`\n开始上传 ${allFiles.length} 个文件...\n`);

  const uploaded = {};
  let success = 0;
  let failed = 0;

  for (const f of allFiles) {
    const localPath = path.join(sourceDir, f).replace(/\\/g, '/');
    const cloudPath = `${cloudPrefix}/${f}`;
    const fileID = toCloudFileID(cloudPath);

    try {
      console.log(`[${success + failed + 1}/${allFiles.length}] ${f} → ${cloudPath}`);
      const cmd = `npx cloudbase storage upload "${localPath}" "${cloudPath}" --json 2>&1`;
      const r = execSync(cmd, { timeout: 60000, encoding: 'utf8', stdio: 'pipe' });
      uploaded[f] = { cloudPath, fileID, localPath };
      success++;
      console.log(`  OK ${fileID}`);
    } catch (err) {
      console.log(`  FAIL ${err.message}`);
      failed++;
    }
  }

  // 4. 生成对照表
  const mapping = {};
  questionNums.forEach(n => {
    if (incomplete.includes(n)) return;
    const q = questionFiles[n];
    const imageFile = q.images[0];
    const audioFile = q.audios[0];
    if (!uploaded[imageFile] || !uploaded[audioFile]) return;

    mapping[n] = {
      imageUrl: uploaded[imageFile].fileID,
      audioUrl: uploaded[audioFile].fileID,
      imageFile,
      audioFile,
    };
  });

  // 5. 输出结果
  const outDir = path.join(__dirname, '..', 'data', 'ear-uploads');
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

  const mappingFile = path.join(outDir, `${cloudPrefix.replace(/\//g, '-')}-mapping.json`);
  fs.writeFileSync(mappingFile, JSON.stringify(mapping, null, 2), 'utf8');

  // 生成导入 JSON 骨架
  const skeleton = {
    upsert: true,
    uploadAssets: false,
    source: cloudPrefix.replace(/\//g, '-'),
    questions: Object.keys(mapping).map(n => ({
      id: `EAR-GD-${String(n).padStart(4, '0')}`,
      subject: 'ear_training',
      type: 'single_choice',
      topicId: '',
      difficulty: 2,
      stem: '',
      imageUrl: mapping[n].imageUrl,
      audioUrl: mapping[n].audioUrl,
      options: [],
      answer: [''],
      analysis: '',
      score: 2,
      status: 'published',
      _sourceFile: `${cloudPrefix}/${n}`,
    })),
  };

  const skeletonFile = path.join(outDir, `${cloudPrefix.replace(/\//g, '-')}-skeleton.json`);
  fs.writeFileSync(skeletonFile, JSON.stringify(skeleton, null, 2), 'utf8');

  console.log(`\n上传完成: ${success} 成功, ${failed} 失败`);
  console.log(`对照表: ${mappingFile}`);
  console.log(`骨架文件: ${skeletonFile}`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
