import argparse
import re
import sys
from pathlib import Path

ALLOWED_IMPORTS = {"react", "@motherduck/react-sql-query", "recharts", "lucide-react"}
IGNORED_DATABASES = {"sample_data", "memory", "system", "temp"}
SIZE_WARN_BYTES = 150_000

results = []


def record(level, rule, message):
    results.append((level, rule, message))


def strip_strings_and_comments(src):
    out = []
    i = 0
    n = len(src)
    while i < n:
        c = src[i]
        nxt = src[i + 1] if i + 1 < n else ""
        if c == "/" and nxt == "/":
            j = src.find("\n", i)
            i = n if j == -1 else j
        elif c == "/" and nxt == "*":
            j = src.find("*/", i + 2)
            i = n if j == -1 else j + 2
        elif c in ("'", '"'):
            q = c
            i += 1
            while i < n and src[i] != q:
                i += 2 if src[i] == "\\" else 1
            i += 1
        elif c == "`":
            i += 1
            while i < n and src[i] != "`":
                if src[i] == "\\":
                    i += 2
                elif src[i] == "$" and i + 1 < n and src[i + 1] == "{":
                    depth = 1
                    i += 2
                    while i < n and depth > 0:
                        if src[i] == "{":
                            depth += 1
                        elif src[i] == "}":
                            depth -= 1
                        i += 1
                else:
                    i += 1
            i += 1
        else:
            out.append(c)
            i += 1
    return "".join(out)


def check_structure(src):
    code = strip_strings_and_comments(src)
    depth = 0
    for c in code:
        if c == "{":
            depth += 1
        elif c == "}":
            depth -= 1
        if depth < 0:
            break
    if depth == 0:
        record("PASS", "structure", "curly braces balance outside strings and comments")
    else:
        record("FAIL", "structure", f"unbalanced curly braces (net depth {depth}); the file will not transpile")


def check_imports(src):
    specs = re.findall(r'import\s+(?:[^"\';]+?\s+from\s+)?["\']([^"\']+)["\']', src)
    bad = []
    for spec in specs:
        if spec.startswith("."):
            bad.append(f"{spec} (local imports do not exist in a single-file Dive)")
        elif spec == "react-dom" or spec.startswith("react-dom/"):
            bad.append("react-dom (the Dive runtime owns the root; never imported)")
        elif spec not in ALLOWED_IMPORTS:
            bad.append(f"{spec} (not in the Dive module surface)")
    if re.search(r"\brequire\s*\(", strip_strings_and_comments(src)):
        bad.append("require() call (ESM imports only)")
    if bad:
        record("FAIL", "imports", "disallowed: " + "; ".join(bad))
    else:
        record("PASS", "imports", f"only approved packages ({', '.join(sorted(set(specs)) or ['none'])})")


def check_default_export(src):
    if re.search(r"export\s+default\s+function\s+[A-Za-z_$][\w$]*\s*\(", src):
        record("PASS", "default-export", "export default function <Name>() present")
    elif "export default" in src:
        record("FAIL", "default-export", "default export must be `export default function Name() {...}`; named or arrow defaults fail Dive validation")
    else:
        record("FAIL", "default-export", "no default export found")


def check_styling(src):
    findings = []
    if re.search(r"\bclassName\s*=", src):
        findings.append("className attribute (this skill is inline-style-only; Tailwind exists on the platform but is out of contract here)")
    if re.search(r"<\s*style\b", src, re.IGNORECASE):
        findings.append("<style> block")
    if re.search(r"\bstyled\s*[.(]", src):
        findings.append("styled-components API")
    if re.search(r"\bcss\s*`", src):
        findings.append("css template literal")
    for token in ("@media", "@keyframes", "@font-face", "@import"):
        if token in src:
            findings.append(f"{token} rule")
    for pseudo in (":hover", ":focus-visible", ":active", "::before", "::after", ":nth-child"):
        if re.search(re.escape(pseudo) + r"\b", src):
            findings.append(f"{pseudo} selector string")
    if "dangerouslySetInnerHTML" in src:
        findings.append("dangerouslySetInnerHTML")
    if findings:
        record("FAIL", "inline-styles-only", "; ".join(findings))
    else:
        record("PASS", "inline-styles-only", "no class names, style blocks, selectors, or media queries")


def extract_required_databases(src):
    decls = re.findall(r"^.*REQUIRED_DATABASES.*$", src, re.MULTILINE)
    exported = [d for d in decls if re.search(r"export\s+const\s+REQUIRED_DATABASES\s*(?::[^=]+)?=", d)]
    return decls, exported


def check_required_databases(src):
    db_refs = {m.group(1) for m in re.finditer(r'"(\w+)"\s*\.\s*"\w+"\s*\.\s*"\w+"', src)}
    external = sorted(db_refs - IGNORED_DATABASES)
    decls, exported = extract_required_databases(src)
    if not exported:
        if external:
            record("FAIL", "required-databases", f"SQL references {external} but there is no `export const REQUIRED_DATABASES = [...]`; viewers' catalogs will not attach the share and every query renders blank")
        else:
            record("PASS", "required-databases", "no external database references; declaration not required")
        return
    if len(exported) > 1:
        record("FAIL", "required-databases", "declared more than once; a duplicate declaration fails to transpile")
        return
    line = exported[0]
    problems = []
    if "];" not in line and not line.rstrip().endswith("]"):
        problems.append("must be a single line (the blessed-dives CI strips it with a line-anchored regex)")
    literal = line.split("=", 1)[1] if "=" in line else ""
    if "${" in literal or "..." in literal or re.search(r"\w\s*\(", literal):
        problems.append("must be a literal array of objects; template literals, spreads, and calls parse server-side as an empty list")
    entries = re.findall(r"\{[^{}]*\}", literal)
    if not entries:
        problems.append("no object entries found; a string array parses as empty")
    for entry in entries:
        if not re.search(r"path\s*:\s*['\"][^'\"]+['\"]", entry) or not re.search(r"alias\s*:\s*['\"][^'\"]+['\"]", entry):
            problems.append(f"entry {entry.strip()} needs string `path` and `alias`")
    if problems:
        record("FAIL", "required-databases", "; ".join(problems))
        return
    aliases = set(re.findall(r"alias\s*:\s*['\"]([^'\"]+)['\"]", literal))
    missing = sorted(set(external) - aliases)
    if missing:
        record("WARN", "required-databases", f"SQL references {missing} not covered by declared aliases {sorted(aliases)}")
    else:
        record("PASS", "required-databases", f"single-line literal declaration covering {sorted(aliases)}")


def check_dive_state(src):
    if not re.search(r"\buseDiveState\s*\(", src):
        record("FAIL", "dive-state", "useDiveState not used; the slide index must live in dive state so URLs deep-link and embeds can seed initial_state")
        return
    if re.search(r"useDiveState\s*\(\s*['\"]slide['\"]", src):
        record("PASS", "dive-state", "slide index in useDiveState(\"slide\", ...)")
    else:
        record("WARN", "dive-state", "useDiveState present but no \"slide\" key found; confirm the slide index is the dive-state value")


def check_navigation(src):
    if re.search(r"addEventListener\s*\(\s*['\"]keydown['\"]", src):
        record("PASS", "keyboard-nav", "window keydown listener present")
    else:
        record("WARN", "keyboard-nav", "no keydown listener found; decks must advance with arrow keys")


def check_query_states(src):
    if not re.search(r"\buseSQLQuery\s*\(", src):
        record("PASS", "query-states", "no queries in this deck")
        return
    missing = [f for f in ("isLoading", "isError") if f not in src]
    if missing:
        record("WARN", "query-states", f"useSQLQuery present but {missing} never read; every query slide needs a sized loading state and an explicit error state")
    else:
        record("PASS", "query-states", "loading and error states are handled somewhere; verify per-slide")


def check_motion(src):
    findings = []
    if re.search(r"transition\s*:\s*['\"]\s*all\b", src):
        findings.append("transition: all (name the exact properties)")
    bare_ease_in = re.sub(r"ease-in-out", "", src)
    if re.search(r"ease-in\b", bare_ease_in):
        findings.append("ease-in easing (delays the moment the user is watching; use the strong ease-out token)")
    if re.search(r"scale\(\s*0\s*\)", src):
        findings.append("scale(0) entrance (enter from scale(0.96) + opacity 0)")
    if findings:
        record("WARN", "motion", "; ".join(findings))
    else:
        record("PASS", "motion", "no transition:all, bare ease-in, or scale(0)")


def check_size(path):
    size = path.stat().st_size
    if size > SIZE_WARN_BYTES:
        record("WARN", "size", f"{size:,} bytes exceeds {SIZE_WARN_BYTES:,}; a deck this large usually means data baked into the file that belongs in SQL")
    else:
        record("PASS", "size", f"{size:,} bytes")


def main():
    parser = argparse.ArgumentParser(description="Static checks for a dive-slides deck file. No network, no credentials; run before every save.")
    parser.add_argument("file", help="path to the deck .tsx file")
    args = parser.parse_args()
    path = Path(args.file)
    if not path.is_file():
        print(f"FAIL file: {path} not found")
        sys.exit(1)
    if path.suffix not in (".tsx", ".jsx"):
        record("WARN", "file", f"extension {path.suffix}; Dives are conventionally .tsx")
    src = path.read_text(encoding="utf-8")
    if not src.strip():
        print("FAIL file: empty file")
        sys.exit(1)
    check_size(path)
    check_structure(src)
    check_imports(src)
    check_default_export(src)
    check_styling(src)
    check_required_databases(src)
    check_dive_state(src)
    check_navigation(src)
    check_query_states(src)
    check_motion(src)
    fails = sum(1 for level, _, _ in results if level == "FAIL")
    warns = sum(1 for level, _, _ in results if level == "WARN")
    for level, rule, message in results:
        print(f"{level} {rule}: {message}")
    print(f"\n{len(results)} checks: {len(results) - fails - warns} passed, {warns} warnings, {fails} failures")
    sys.exit(1 if fails else 0)


if __name__ == "__main__":
    main()
