# Research artifacts

Phase-0/1 verification material kept for maintainers. Every platform claim in the
published skill traces to a file here.

| File | What it is |
|---|---|
| `FINDINGS.md` | What was verified, what differed from the original brief, and what changed as a result. Read this first. |
| `dive-guide-raw.md` | The Dive component contract with per-claim provenance. A reconstruction, not raw `get_dive_guide` output — see its status banner for the replace-and-diff procedure once an authenticated MotherDuck MCP session is available. |
| `gemini-dive-guide.ts` | Verbatim copy from [motherduckdb/labs](https://github.com/motherduckdb/labs) (MIT, (c) MotherDuck): the official supplement encoding Dive validator hard rules. |
| `dive-viewer.ts` | Verbatim copy from [motherduckdb/labs](https://github.com/motherduckdb/labs) (MIT, (c) MotherDuck): the sample Dive viewer, including the server-side `REQUIRED_DATABASES` parser this skill's rules derive from. |
| `clones/` | Gitignored working clones of the three design/reference repos. `blessed-dives-example` has no license file, so nothing from it is redistributed here; `emilkowalski/skills` and `cathrynlavery/diagram-design` are MIT and are credited in the root README. |

Re-verification procedure lives in `SKILL.md` (contract stamp section) and the banner of
`dive-guide-raw.md`.
