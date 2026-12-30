#!/usr/bin/env python3
# Stands in for gcc: the sketch and the libraries go to clang, the core stays with gcc; links with both linkers.
import sys,os,subprocess,shlex,re
G=os.path.expanduser('~/Library/Arduino15/packages/nxp/tools/arm-none-eabi-gcc/14.2.1-1.1')
LLD=os.path.expanduser('~/.rustup/toolchains/nightly-aarch64-apple-darwin/lib/rustlib/aarch64-apple-darwin/bin/rust-lld')
me=os.path.basename(sys.argv[0]); a=sys.argv[1:]; real=[G+'/bin/'+me]+a
log=open(os.environ['WLOG'],'a')
if '-E' in a or not a or '--version' in a: sys.exit(subprocess.call(real))
if '-c' in a:
    out=a[a.index('-o')+1]
    if '/core/' in out or a[-1].endswith('.S') or any(x.endswith('.S') for x in a): sys.exit(subprocess.call(real))
    cxx='++' in me; I=G+'/arm-none-eabi/include'
    sysi=([I+'/c++/14.2.1',I+'/c++/14.2.1/arm-none-eabi/thumb/v8-m.main/nofp',I+'/c++/14.2.1/backward'] if cxx else [])+[I]
    drop=('-specs','--specs','-fmerge-constants','-fstack-usage')
    c=['clang++' if cxx else 'clang','--target=thumbv8m.main-none-eabi','-mfloat-abi=soft','-mfpu=none','-fshort-enums','-U_GNU_SOURCE','-Wno-builtin-macro-redefined','-D__UINT32_TYPE__=long unsigned int','-D__INT32_TYPE__=long int','-D__UINT_LEAST32_TYPE__=long unsigned int','-D__INT_LEAST32_TYPE__=long int','-nostdlibinc','-nostdinc++']
    for s in sysi: c+=['-isystem',s]
    c+=[x for x in a if not x.startswith(drop)]
    if not cxx: c.remove('-nostdinc++')
    r=subprocess.run(c,capture_output=True,text=True)
    if r.returncode:
        e=[l for l in r.stderr.splitlines() if 'error' in l][:4]; log.write('CLANGFAIL '+out+'\n   '+'\n   '.join(e)+'\n')
        sys.exit(subprocess.call(real))   # carry on, to see the rest
    log.write('clang '+os.path.basename(out)+'\n'); sys.exit(0)
rc=subprocess.call(real)
log.write('gccld %d\n'%rc)
if rc: sys.exit(rc)
v=subprocess.run(real+['-###'],capture_output=True,text=True).stderr
l=[x for x in v.splitlines() if 'collect2' in x][-1]; l=shlex.split(l)[1:]
o=[];i=0
while i<len(l):
    x=l[i]
    if x in('-plugin',): i+=2; continue
    if x.startswith(('-plugin','--print-memory','-print-memory','--sort-section','--no-warn-rwx','-Map')) : i+=1; continue
    if x=='-X' : i+=1; continue
    o.append(x); i+=1
out=o[o.index('-o')+1]; o[o.index('-o')+1]=out+'.lld'
r=subprocess.run([LLD,'-flavor','gnu']+o,capture_output=True,text=True,env=dict(os.environ,DYLD_LIBRARY_PATH=os.path.expanduser('~/.rustup/toolchains/nightly-aarch64-apple-darwin/lib')))
log.write('lld %d %s\n'%(r.returncode,'\n   '.join(r.stderr.splitlines()[:12])))
if r.returncode==0:
    s=subprocess.run([G+'/bin/arm-none-eabi-size',out,out+'.lld'],capture_output=True,text=True).stdout.splitlines()
    log.write('size gccld=%s lld=%s\n'%(s[1].split()[:3],s[2].split()[:3]))
