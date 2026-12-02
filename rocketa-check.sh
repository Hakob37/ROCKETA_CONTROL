#!/usr/bin/env bash

cd "$(dirname "$0")" || exit 1

ERRORS=0
WARNINGS=0

ok()   { echo "✅ $1"; }
fail() { echo "❌ $1"; ERRORS=$((ERRORS+1)); }
warn() { echo "⚠️ $1"; WARNINGS=$((WARNINGS+1)); }

echo "======================================"
echo "       ROCKETA CONTROL AUDIT"
echo "======================================"

echo
echo "===== 1. JAVASCRIPT ====="
while IFS= read -r -d '' f; do
  if node --check "$f" >/dev/null 2>&1; then
    ok "$f"
  else
    fail "$f"
    node --check "$f"
  fi
done < <(find public tools -type f -name '*.js' -print0 2>/dev/null)

echo
echo "===== 2. JSON CONFIGURATION ====="
for f in firebase.json firestore.indexes.json; do
  if [ -f "$f" ] && node -e "const fs=require('fs'); const s=fs.readFileSync('$f','utf8').replace(/^\\s*\\/\\/.*$/gm,''); JSON.parse(s)" 2>/dev/null; then
    ok "$f"
  else
    fail "$f բացակայում է կամ սխալ JSON է"
  fi
done

echo
echo "===== 3. HTML LOCAL REFERENCES ====="
python3 - <<'PY'
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlparse

class Parser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.refs = []
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        for key in ("src", "href"):
            value = a.get(key, "")
            if value:
                self.refs.append(value)

errors = 0
for html in Path("public").glob("*.html"):
    p = Parser()
    try:
        p.feed(html.read_text(errors="ignore"))
    except Exception as e:
        print("ERROR:", html, e)
        errors += 1
        continue

    for ref in p.refs:
        ref = ref.strip()
        if not ref or ref.startswith(("#", "//")):
            continue
        parsed = urlparse(ref)
        if parsed.scheme or ref.startswith(("data:", "mailto:", "tel:", "javascript:")):
            continue
        path = parsed.path
        if not path:
            continue
        target = (Path("public") / path.lstrip("/")).resolve()
        if not target.exists():
            print(f"MISSING: {html} -> {ref}")
            errors += 1

if errors == 0:
    print("OK: HTML տեղային հղումների բացակայող ֆայլեր չեն գտնվել")
else:
    print("HTML հղումների սխալներ:", errors)
    raise SystemExit(1)
PY
if [ $? -eq 0 ]; then ok "HTML հղումներ"; else fail "HTML հղումներ"; fi

echo
echo "===== 4. FIREBASE FILES ====="
for f in firestore.rules .firebaserc public/firebase-config.js; do
  if [ -s "$f" ]; then ok "$f"; else fail "$f բացակայում է կամ դատարկ է"; fi
done

echo
echo "===== 5. EMULATORS ====="
for p in 8080 9099 5000; do
  code=$(curl -s --max-time 2 -o /dev/null -w "%{http_code}" "http://127.0.0.1:$p" || true)
  if [ "$code" != "000" ]; then
    ok "Պորտ $p հասանելի է (HTTP $code)"
  else
    warn "Պորտ $p հասանելի չէ"
  fi
done

echo
echo "===== 6. GIT BACKUP STATUS ====="
if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  git log -1 --oneline
  if [ -z "$(git status --porcelain)" ]; then
    ok "Git աշխատանքային թղթապանակը մաքուր է"
  else
    warn "Կան չպահուստավորված փոփոխություններ"
    git status --short
  fi
else
  fail "Git պահոցը չի հայտնաբերվել"
fi

echo
echo "======================================"
echo "ՍԽԱԼՆԵՐ: $ERRORS"
echo "ԶԳՈՒՇԱՑՈՒՄՆԵՐ: $WARNINGS"
echo "======================================"

if [ "$ERRORS" -gt 0 ]; then
  exit 1
fi
