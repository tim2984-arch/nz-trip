import hashlib
import os
import shutil
B=os.path.dirname(os.path.abspath(__file__))
D=os.path.join(B,'..','docs')
r=lambda f:open(os.path.join(B,f),encoding='utf-8').read()
m=r('map.json')
html='''<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<title>紐西蘭南島行程</title>
<meta name="robots" content="noindex">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme:light)">
<meta name="theme-color" content="#08191d" media="(prefers-color-scheme:dark)">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="apple-mobile-web-app-title" content="南島行程">
<link rel="apple-touch-icon" href="icon-180.png">
<link rel="manifest" href="manifest.webmanifest">
<style>
'''+r('style.css')+'''</style>
</head>
<body>
<nav id="strip" aria-label="選日期"></nav>
<main id="main"></main>
<nav id="tabs" aria-label="主選單">
<a data-v="day" href="#day-0116"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"/></svg>每日</a>
<a data-v="map" href="#map"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4L3 6.500V20l6-2.500 6 2.500 6-2.500V4l-6 2.500zM9 4v13.500M15 6.500V20"/></svg>全程</a>
<a data-v="weather" href="#weather"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 11.500 3.300 3.300 0 0 0 7 18z"/></svg>天氣</a>
<a data-v="roads" href="#roads"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3L4 21M16 3l4 18M12 4v3M12 11v3M12 18v3"/></svg>路況</a>
</nav>
<script>
{
'''+r('data.js')+'\nconst MAP='+m+';\n'+r('app.js')+'''}
</script>
</body>
</html>
'''
os.makedirs(D,exist_ok=True)
COPY=['manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png']
for f in COPY:shutil.copyfile(os.path.join(B,f),os.path.join(D,f))
# 版本號＝所有外殼檔案的雜湊，內容變了手機才會換新版
h=hashlib.sha256((html+r('sw.js')).encode())
for f in COPY:h.update(open(os.path.join(B,f),'rb').read())
v=h.hexdigest()[:10]
w=lambda f,s:open(os.path.join(D,f),'w',encoding='utf-8').write(s)
w('index.html',html);w('sw.js',r('sw.js').replace('nz-shell-__VERSION__','nz-shell-'+v));w('.nojekyll','')
if not os.path.exists(os.path.join(D,'roads.json')):shutil.copyfile(os.path.join(B,'roads.json'),os.path.join(D,'roads.json'))
print(v,len(html.encode()))
