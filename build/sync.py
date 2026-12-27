"""ينسخ البرنامج من مجلد studio لمجلد app، بنسخة تشتغل من غير نت"""
import re,os,shutil,sys
S=sys.argv[1];D=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'app');shutil.rmtree(D,ignore_errors=True);os.makedirs(D)
for f in 'engine.js motion.js mgx.js music.js tools.js styles.js ui.js kf.js lang.js speech.js pro.js shell.js news.json'.split(): shutil.copy(f'{S}/{f}',D)
for f in ('asr','cut','lang','music','lib'): shutil.copytree(f'{S}/{f}',f'{D}/{f}')
css=open(f'{S}/fonts.css').read();out=[]
for p in re.findall(r'@import "([^"]+)"',css):
  t=open(f'{S}/{p}').read();b=os.path.dirname(p)
  def u(m):
    r=os.path.normpath(f'{b}/{m.group(1)}');os.makedirs(os.path.dirname(f'{D}/{r}'),exist_ok=True);shutil.copy(f'{S}/{r}',f'{D}/{r}');return f'url({r}) format("woff2")'
  t=re.sub(r'url\(([^)]+\.woff2)\)\s*format\([^)]*\)',u,t);t=re.sub(r',\s*url\([^)]+\.woff\)\s*format\([^)]*\)','',t);out.append(t)
  L=f'{S}/{b}/LICENSE'
  if os.path.exists(L): shutil.copy(L,f'{D}/{b}/LICENSE')
rest=re.sub(r'@import "[^"]+";?','',css).strip();open(f'{D}/fonts.css','w').write('\n'.join(out)+rest)
h=open(f'{S}/index.html').read();h=re.sub(r'<link rel="stylesheet" href="https://fonts.googleapis[^>]*>','<link rel="stylesheet" href="fonts.css">\n<script src="boot.js"></script>',h);h=re.sub(r'https://cdn.jsdelivr.net/npm/mediabunny@[^"]*','lib/mediabunny.min.cjs',h);assert 'https://' not in re.sub('<meta[^>]*>','',h),re.findall('https://[^"]*',h)
open(f'{D}/index.html','w').write(h);open(f'{D}/boot.js','w').write('window.NOWEB = 1;\n')
