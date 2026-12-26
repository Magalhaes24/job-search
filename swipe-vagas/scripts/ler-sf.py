import re, sys, html, urllib.request

for u in sys.argv[1:]:
    req = urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0"})
    try:
        h = urllib.request.urlopen(req, timeout=30).read().decode("utf8", "ignore")
    except Exception as e:
        print("=====", u, "erro", e)
        continue
    h = re.sub(r"<script[\s\S]*?</script>|<style[\s\S]*?</style>", "", h)
    t = html.unescape(re.sub(r"<[^>]+>", "\n", h))
    t = re.sub(r"\s*\n\s*", "\n", t)
    i = t.find("Candidatar")
    j = t.find("Candidatar", i + 20)
    corpo = t[i:j] if j > i + 200 else t[max(0, t.find("Local") - 200):][:3000]
    meta = re.findall(r"(?:Local|Localização|Data|Posted)[^\n]{0,60}", t)[:4]
    print("=====", u)
    print(meta)
    print(corpo[:2600])
