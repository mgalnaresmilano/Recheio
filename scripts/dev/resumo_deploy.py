"""Resume o JSON de `sf project deploy start --json` e de `sf apex run test --json`."""
import json
import sys

d = json.load(open(sys.argv[1] if len(sys.argv) > 1 else "/tmp/dep.json"))
r = d.get("result", d) or {}
if "summary" in r and "tests" in r:
    s = r["summary"]
    print("Testes:", s.get("outcome"), "passaram", s.get("passing"), "falharam", s.get("failing"),
          "cobertura", s.get("testRunCoverage"))
    for t in r.get("tests", []):
        if t.get("Outcome") != "Pass":
            print(" ", t.get("FullName"), t.get("Message"), (t.get("StackTrace") or "")[:300])
    for c in r.get("coverage", {}).get("coverage", []):
        print("  cobertura", c.get("name"), c.get("coveredPercent"))
else:
    print(r.get("status"), d.get("message", ""))
    det = r.get("details", {}) or {}
    fal = det.get("componentFailures", []) or []
    if isinstance(fal, dict):
        fal = [fal]
    for f in fal:
        print(" ", f.get("fullName"), f.get("lineNumber"), f.get("problem"))
