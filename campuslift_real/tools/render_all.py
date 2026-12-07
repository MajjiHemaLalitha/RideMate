import base64, pathlib, subprocess, json
from playwright.sync_api import sync_playwright
B = pathlib.Path('/home/claude/build/out'); fr = B/'frames'; fr.mkdir(parents=True, exist_ok=True)
N = 240
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width':1600,'height':900})
    pg.on('pageerror', lambda e: print('ERR', e))
    pg.goto('file:///home/claude/build/film/film.html')
    pg.evaluate('size(1600,900)')
    for i in range(N):
        t = i/(N-1)
        d = pg.evaluate(f'(()=>{{renderFrame({t}); return document.getElementById("c").toDataURL("image/jpeg",.93)}})()')
        (fr/f'f{i:04d}.jpg').write_bytes(base64.b64decode(d.split(',')[1]))
    # stills (custom cameras), 2000x1250
    pg.evaluate('size(2000,1250)')
    stills = {
      'still-pickup': (0.5, '{pos:V(-6,52,270),tgt:V(8,14,470)}', 50),
      'still-campus': (1.0, '{pos:V(60,120,840),tgt:V(330,60,1350)}', 55),
      'still-night':  (0.02,'{pos:V(-520,420,-120),tgt:V(80,0,620)}', 48),
      'still-route':  (0.72,'{pos:V(160,260,520),tgt:V(240,0,900)}', 52),
    }
    for name,(t,cam,fov) in stills.items():
        d = pg.evaluate(f'(()=>{{renderFrame({t}, {cam}, {fov}); return document.getElementById("c").toDataURL("image/png")}})()')
        (B/f'{name}.png').write_bytes(base64.b64decode(d.split(',')[1]))
    b.close()
print('done')
