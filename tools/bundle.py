"""src/ altındaki modülleri tek dosyada birleştirir: dist/app.bundle.js

    python tools/bundle.py

Tarayıcılar, diskten açılan (file://) sayfalarda JavaScript modüllerini yüklemez. Bu paket,
index.html dosyasına çift tıklandığında da sitenin çalışması içindir. Siteyi sunucudan açarken
gerekmez; src/ içinde bir şey değiştirdikten sonra yeniden çalıştırmak yeterlidir.
"""
import posixpath
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
OUT = ROOT / "dist" / "app.bundle.js"

IMPORT = re.compile(r"^import\s+([^;']+?)\s+from\s+'([^']+)';[ \t]*\n?", re.M)
EXPORT_NAMED = re.compile(r"^export\s+((?:async\s+)?function\*?|const|class)\s+([\w$]+)", re.M)
EXPORT_DEFAULT = re.compile(r"^export\s+default\s+", re.M)
LEFTOVER = re.compile(r"^(?:import|export)\s.*$", re.M)


def read_module(path):
    """Bir modülü okur; bağımlılıklarını, dışa açtığı adları ve sade kodunu döndürür."""
    code = (SRC / path).read_text(encoding="utf-8")
    imports = [(names.strip(), posixpath.normpath(posixpath.join(posixpath.dirname(path), target))) for names, target in IMPORT.findall(code)]
    exports = [name for _, name in EXPORT_NAMED.findall(code)]
    body = IMPORT.sub("", code)
    body = EXPORT_NAMED.sub(r"\1 \2", body)
    if EXPORT_DEFAULT.search(body):
        body = EXPORT_DEFAULT.sub("const defaultExport = ", body, count=1)
        exports.append("default: defaultExport")
    leftover = LEFTOVER.search(body)
    if leftover:
        raise SystemExit(f"{path}: desteklenmeyen satır: {leftover.group(0)}")
    return imports, exports, body.strip()


def collect(entry):
    """Bağımlılıkları önce gelecek biçimde sıralar; döngü varsa durur."""
    order, modules, active = [], {}, []

    def visit(path):
        if path in active:
            raise SystemExit("Döngüsel bağımlılık: " + " → ".join(active[active.index(path):] + [path]))
        if path in modules:
            return
        active.append(path)
        loaded = read_module(path)
        for _, target in loaded[0]:
            visit(target)
        active.pop()
        modules[path] = loaded
        order.append(path)

    visit(entry)
    return order, modules


def binding(names, source):
    """`import` satırını, modülün döndürdüğü nesneden okuyan bir satıra çevirir."""
    if names.startswith("* as "):
        return f"const {names[5:]} = {source};"
    if names.startswith("{"):
        return f"const {re.sub(r'\s+as\s+', ': ', names)} = {source};"
    return f"const {names} = {source}.default;"


def main():
    order, modules = collect("main.js")
    ident = {path: f"m{index}" for index, path in enumerate(order)}
    parts = ["/* Bu dosya tools/bundle.py ile üretildi; elle düzenlemeyin, src/ klasörünü düzenleyin. */", "(() => {", "'use strict';"]
    for path in order:
        imports, exports, body = modules[path]
        lines = [binding(names, ident[target]) for names, target in imports]
        parts.append(f"\n// ---- {path}\nconst {ident[path]} = (() => {{\n" + "\n".join([*lines, body, f"return {{ {', '.join(exports)} }};"]) + "\n})();")
    parts.append("})();\n")
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text("\n".join(parts), encoding="utf-8", newline="\n")

    unused = sorted({str(file.relative_to(SRC)).replace("\\", "/") for file in SRC.rglob("*.js")} - set(order))
    print(f"{OUT.relative_to(ROOT)}: {len(order)} modül, {OUT.stat().st_size // 1024} KB")
    if unused:
        print("Hiçbir yerden kullanılmayan dosyalar: " + ", ".join(unused))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    main()
