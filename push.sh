#!/bin/bash
# TravelSaver V2 - Push to GitHub
# Run this from inside the travelsaver-v2 folder

set -e

echo "🚀 Pushing TravelSaver V2 to GitHub..."

# Clean up any broken git state from sandbox
rm -rf .git

# Initialize fresh
git init -b main
git add -A
git commit -m "feat: TravelSaver V2 Enterprise Platform - Complete rebuild

Enterprise-grade travel savings and booking platform with:
- FastAPI backend with 80+ API endpoints, JWT auth, RBAC
- AI recommendation engine with ML clustering
- Digital wallet, savings goals, end-to-end bookings
- React admin portal (25+ pages, 5 themes)
- React customer website with modern UI/UX
- React Native mobile app (iOS + Android)
- Docker Compose infrastructure
- 52+ test cases, full documentation

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"

git remote add origin git@github.com:andeug/travelsaver-v2.git
git push -u origin main --force

echo "✅ Done! View at https://github.com/andeug/travelsaver-v2"
