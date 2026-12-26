import pathlib
import shutil

root = pathlib.Path(__file__).resolve().parent
pub = root / "public"
html = (pub / "index.html").read_text(encoding="utf-8")
css = (pub / "styles.css").read_text(encoding="utf-8")
seed = (pub / "seed_data.js").read_text(encoding="utf-8")
eng = (pub / "local_engine.js").read_text(encoding="utf-8")
guide = (pub / "help_guide.js").read_text(encoding="utf-8")
app = (pub / "app.js").read_text(encoding="utf-8")

# Build self-contained HTML keeping PWA tags (for GitHub Pages / Netlify / HTTPS)
pwa_out = html.replace('<link rel="stylesheet" href="styles.css" />', f"<style>\n{css}\n</style>")
pwa_out = pwa_out.replace('<script src="seed_data.js"></script>', f"<script>\n{seed}\n</script>")
pwa_out = pwa_out.replace('<script src="local_engine.js"></script>', f"<script>\n{eng}\n</script>")
pwa_out = pwa_out.replace('<script src="help_guide.js"></script>', f"<script>\n{guide}\n</script>")
pwa_out = pwa_out.replace('<script src="app.js"></script>', f"<script>\n{app}\n</script>")

deploy_dir = root / "deploy"
deploy_dir.mkdir(exist_ok=True)
(deploy_dir / "index.html").write_text(pwa_out, encoding="utf-8")
for asset in ("manifest.json", "icon.svg"):
    shutil.copy2(pub / asset, deploy_dir / asset)

# Build standalone single-file HTML (for WhatsApp / Email file attachment)
standalone = pwa_out.replace('<link rel="manifest" href="manifest.json" />', "")
standalone = standalone.replace('<link rel="icon" type="image/svg+xml" href="icon.svg" />', "")
standalone = standalone.replace('<link rel="apple-touch-icon" href="icon.svg" />', "")
sw_start = standalone.find("<script>\n    if ('serviceWorker'")
if sw_start != -1:
    sw_end = standalone.find("</script>", sw_start)
    if sw_end != -1:
        standalone = standalone[:sw_start] + standalone[sw_end + len("</script>"):]

dest = root / "Angreez_Greenhouse_App.html"
dest.write_text(standalone, encoding="utf-8")
print(f"OK deploy/index.html ({(deploy_dir / 'index.html').stat().st_size} bytes)")
print(f"OK Angreez_Greenhouse_App.html ({dest.stat().st_size} bytes)")
