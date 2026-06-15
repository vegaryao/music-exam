#!/bin/bash
# 批量导入视唱题目到云数据库
# 用法: bash tools/import-vocal-batches.sh

set -e

DATA_DIR="data"
FN_NAME="admin-import-questions"
TOTAL=0
OK=0
FAIL=0

invoke_file() {
  local file="$1"
  local label="$2"
  TOTAL=$((TOTAL + 1))
  echo "===== [$TOTAL/132] $label ====="
  local result
  result=$(npx cloudbase fn invoke "$FN_NAME" -d "@${file}" --json 2>&1)
  local exit_code=$?
  echo "$result" | grep -o '"RetMsg":"{[^}]*}"' | head -1 || true
  if [ $exit_code -eq 0 ] && echo "$result" | grep -q '"InvokeResult":0'; then
    OK=$((OK + 1))
    echo "  => OK"
  else
    FAIL=$((FAIL + 1))
    echo "  => FAIL (exit=$exit_code)"
    echo "$result" | tail -5
  fi
}

echo "=========================================="
echo "  视唱题库批量导入"
echo "  共 1 cleanup + 22 lite + 108 asset + 1 papers = 132 次调用"
echo "  预计耗时 10-20 分钟"
echo "=========================================="
echo ""

# Step 1: Cleanup
invoke_file "$DATA_DIR/vocal-cleanup.json" "cleanup"

# Step 2: Lite batches 1-22 (questions without images)
for i in $(seq 1 22); do
  invoke_file "$DATA_DIR/vocal-lite-batch-$i.json" "lite-$i/22"
done

# Step 3: Asset batches 1-108 (spectral images)
for i in $(seq 1 108); do
  invoke_file "$DATA_DIR/vocal-asset-batch-$i.json" "asset-$i/108"
done

# Step 4: Papers
invoke_file "$DATA_DIR/vocal-papers-import.json" "papers"

echo ""
echo "=========================================="
echo "  导入完成: 总计 $TOTAL, 成功 $OK, 失败 $FAIL"
echo "=========================================="
