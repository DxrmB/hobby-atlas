#!/usr/bin/env python3
"""Build a single self-contained HTML file that runs even over file://."""
import base64
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "hobby-atlas-standalone.html"

def strip_esm(code: str) -> str:
    code = re.sub(r"^\s*import\s+[\s\S]*?from\s+['\"][^'\"]+['\"];?\s*$", "", code, flags=re.MULTILINE)
    code = re.sub(r"^\s*export\s+(?=(?:async\s+)?(?:const|let|var|function|class)\b)", "", code, flags=re.MULTILINE)
    return code.strip()

def build(output_path: Path = OUT):
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    css = "\n\n".join([
        (ROOT / "styles" / "tokens.css").read_text(encoding="utf-8"),
        (ROOT / "styles" / "layout.css").read_text(encoding="utf-8"),
        (ROOT / "styles" / "components.css").read_text(encoding="utf-8"),
    ])
    # A single file has nowhere to load fonts from, so they travel inside it.
    fonts = (ROOT / "styles" / "fonts.css").read_text(encoding="utf-8")
    fonts = re.sub(
        r'url\("\.\./fonts/([^"]+)"\)',
        lambda m: f'url("data:font/woff2;base64,{base64.b64encode((ROOT / "fonts" / m.group(1)).read_bytes()).decode()}")',
        fonts,
    )
    css = f"{fonts}\n\n{css}"

    def minify_json(path: Path) -> str:
        return json.dumps(json.loads(path.read_text(encoding="utf-8")), separators=(",", ":"), ensure_ascii=False)

    data_json = minify_json(ROOT / "data" / "hobbies.json")
    interests_json = minify_json(ROOT / "data" / "interests.json")
    pairs_json = minify_json(ROOT / "data" / "pairs.json")

    shopping_json = minify_json(ROOT / "data" / "shopping.json")
    own_items_json = minify_json(ROOT / "data" / "own_items.json")
    useful_json = minify_json(ROOT / "data" / "useful.json")

    js_order = [
        ROOT / "js" / "utils.js",
        ROOT / "js" / "icons.js",
        ROOT / "js" / "location.js",
        ROOT / "js" / "state.js",
        ROOT / "js" / "common-words.js",
        ROOT / "js" / "search.js",
        ROOT / "js" / "engine.js",
        ROOT / "js" / "quiz-rank.js",
        ROOT / "js" / "views" / "catalog.js",
        ROOT / "js" / "views" / "quiz.js",
        ROOT / "js" / "views" / "bench.js",
        ROOT / "js" / "views" / "interests.js",
        ROOT / "js" / "views" / "useful.js",
        ROOT / "js" / "views" / "home.js",
        ROOT / "js" / "app" / "context.js",
        ROOT / "js" / "app" / "chrome.js",
        ROOT / "js" / "app" / "actions.js",
        ROOT / "js" / "app" / "render.js",
        ROOT / "js" / "app" / "navigation.js",
        ROOT / "js" / "app" / "nearby.js",
        ROOT / "js" / "app" / "compare.js",
        ROOT / "js" / "app" / "session-dialogs.js",
        ROOT / "js" / "app" / "picker.js",
        ROOT / "js" / "app" / "backup-dialog.js",
        ROOT / "js" / "app" / "command-palette.js",
        ROOT / "js" / "app" / "quiz-actions.js",
        ROOT / "js" / "app" / "home-events.js",
        ROOT / "js" / "app" / "bench-events.js",
        ROOT / "js" / "app" / "interest-events.js",
        ROOT / "js" / "app" / "explore-events.js",
        ROOT / "js" / "app" / "drawer-events.js",
        ROOT / "js" / "app" / "useful-events.js",
        ROOT / "js" / "main.js",
    ]
    bundled_js = "\n\n".join(strip_esm(p.read_text(encoding="utf-8")) for p in js_order)

    html = re.sub(r'\s*<link rel="stylesheet" href="\./styles/[^"]+" />\s*', "\n", html)
    # The scripts are inlined below, so there is nothing to fetch ahead of time.
    html = re.sub(r'\s*(<!--[^>]*-->\s*)?(<link rel="modulepreload" href="[^"]+" />\s*)+', "\n", html)
    html = html.replace("</head>", f"<style>\n{css}\n</style>\n</head>", 1)
    html = html.replace('<link rel="manifest" href="./manifest.json" />\n', "")
    html = html.replace('<link rel="apple-touch-icon" href="./icons/apple-touch-icon.png" />\n', "")
    html = re.sub(r'\s*<link rel="preload" href="\./fonts/[^"]+"[^>]*/>', "", html)

    inline_script = (
        f"<script>\nwindow.__HOBBY_DATA__ = {data_json};\n"
        f"window.__INTERESTS_DATA__ = {interests_json};\n"
        f"window.__OWN_ITEMS__ = {own_items_json};\n"
        f"window.__SHOPPING_DATA__ = {shopping_json.replace('</', '<\\/')};\n"
        f"window.__PAIRS_DATA__ = {pairs_json.replace('</', '<\\/')};\n"
        f"window.__USEFUL_DATA__ = {useful_json.replace('</', '<\\/')};\n</script>\n"
        f"<script>\n(() => {{\n{bundled_js}\n}})();\n</script>"
    )
    html = html.replace('<script type="module" src="./js/main.js"></script>', inline_script)
    output_path.write_text(html, encoding="utf-8")
    print(f"Built standalone bundle: {output_path} ({len(html):,} bytes)")

if __name__ == "__main__":
    build()
