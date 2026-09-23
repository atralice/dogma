#!/bin/bash
set -euo pipefail

# AppMap Quick Start seed script
# Usage: curl -fsSL "https://your-host/install/seed.sh" | bash -s -- OWNER REPO

OWNER="${1:-}"
REPO="${2:-}"

if [ -z "$OWNER" ] || [ -z "$REPO" ]; then
  echo "Error: Missing arguments"
  echo "Usage: bash seed.sh OWNER REPO"
  echo "Example: bash seed.sh atralice appmap"
  exit 1
fi

# Refuse if map already exists
if [ -f ".map/appmap.yaml" ]; then
  echo "Error: .map/appmap.yaml already exists"
  echo "Remove it first if you want to re-seed"
  exit 1
fi

echo "Creating minimal schema-v3 seed for ${OWNER}/${REPO}..."

# 1. Create directories
mkdir -p .map/surfaces .map/features .map/zones

# 2. Create appmap.yaml (schema v3)
cat > .map/appmap.yaml << EOF
schema_version: 3
name: ${REPO}
github: ${OWNER}/${REPO}
modes:
  - eng
EOF

# 3. Create a surface
cat > .map/surfaces/core.yaml << EOF
id: core
title: Core
what: Main product surface
owners:
  - ${OWNER}
status: active
EOF

# 4. Create a feature
cat > .map/features/example.yaml << EOF
id: example
surface: core
title: Example Feature
what: Example feature to demonstrate AppMap
status: building
owners:
  - ${OWNER}
EOF

# 5. Create a zone
cat > .map/zones/main.yaml << EOF
id: main
kind: package
title: Main codebase
paths:
  - src/**
EOF

echo "✓ Created .map/ directory structure"

# 6. Validate (only if map is on PATH)
if command -v map &> /dev/null; then
  echo "Running map validate..."
  if map validate; then
    echo "✓ Validation passed"
  else
    echo "⚠ Validation failed - check errors above"
  fi
else
  echo "ℹ 'map' CLI not found on PATH - skipping validation"
  echo "  Install: npm install -g @appmap/cli"
fi

# 7. Print git instructions (do NOT auto-commit)
echo ""
echo "Next steps:"
echo "  git add .map/"
echo "  git commit -m \"Add AppMap configuration\""
echo "  git push"
echo ""
echo "Then refresh your browser to see the map."
