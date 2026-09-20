#!/bin/bash
set -e

echo "=== AppMap CLI Test Suite ==="
echo ""

cd "$(dirname "$0")"

echo "1. Building CLI..."
npm install --silent
npm run build --silent
echo "✓ Build complete"
echo ""

echo "2. Testing 'map --help'..."
node dist/index.js --help > /dev/null
echo "✓ Help works"
echo ""

echo "3. Testing 'map validate' from repo root..."
cd ..
node cli/dist/index.js validate
echo "✓ Validation passed"
echo ""

echo "4. Testing 'map pack checkout'..."
OUTPUT=$(node cli/dist/index.js pack checkout)
echo "$OUTPUT" | jq . > /dev/null
echo "✓ Pack checkout returned valid JSON"
echo ""

echo "5. Verifying pack output structure..."
FLOW_COUNT=$(echo "$OUTPUT" | jq '.flows | length')
DECISION_COUNT=$(echo "$OUTPUT" | jq '.decisions | length')
REGION_COUNT=$(echo "$OUTPUT" | jq '.regions | length')
echo "  - Flows: $FLOW_COUNT"
echo "  - Decisions: $DECISION_COUNT"
echo "  - Regions: $REGION_COUNT"

if [ "$FLOW_COUNT" -eq 1 ]; then
  echo "✓ Pack contains exactly 1 flow (checkout)"
else
  echo "✗ Expected 1 flow, got $FLOW_COUNT"
  exit 1
fi

if [ "$DECISION_COUNT" -gt 0 ]; then
  echo "✓ Pack contains related decisions"
else
  echo "⚠ Pack contains no decisions (may be expected)"
fi
echo ""

echo "6. Testing 'map pack' (all confirmed flows)..."
OUTPUT_ALL=$(node cli/dist/index.js pack)
echo "$OUTPUT_ALL" | jq . > /dev/null
FLOW_COUNT_ALL=$(echo "$OUTPUT_ALL" | jq '.flows | length')
echo "✓ Pack all returned valid JSON with $FLOW_COUNT_ALL flow(s)"
echo ""

echo "7. Testing invalid flow ID..."
if node cli/dist/index.js pack nonexistent 2>&1 | grep -q "Flow not found"; then
  echo "✓ Invalid flow ID handled correctly"
else
  echo "✗ Invalid flow ID should produce error"
  exit 1
fi
echo ""

echo "=== All tests passed ==="
