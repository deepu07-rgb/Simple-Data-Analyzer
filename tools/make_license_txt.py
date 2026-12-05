"""Turns EULA.md (English) and EULA.hi.md (Hindi) into installer/license.txt (plain text, UTF-8 with BOM) for the installer's "I accept" page.
   python3 tools/make_license_txt.py"""
import os, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
md = open(os.path.join(ROOT, 'EULA.md'), encoding='utf-8').read() + '\n\n---\n\n' + open(os.path.join(ROOT, 'EULA.hi.md'), encoding='utf-8').read()   # English, then the Hindi text
out = []
for ln in md.splitlines():
    ln = re.sub(r'\*\*(.+?)\*\*', r'\1', ln); ln = re.sub(r'(?<!\*)\*(?!\*)(.+?)\*', r'\1', ln); ln = ln.replace('`', '')
    m = re.match(r'^(#{1,3})\s+(.*)$', ln)
    if m: out += ['', m.group(2).upper() if len(m.group(1)) == 1 else m.group(2), '']; continue
    out.append('------------------------------------------------------------' if re.match(r'^---+$', ln) else ln)
txt = re.sub(r'\n{3,}', '\n\n', '\n'.join(out)).strip() + '\n'
with open(os.path.join(ROOT, 'installer', 'license.txt'), 'w', encoding='utf-8-sig', newline='\r\n') as f: f.write(txt)
print('wrote installer/license.txt', len(txt), 'chars')
