import subprocess,os,sys,threading,queue,time,re
W=4; base=os.getcwd(); q=queue.Queue(); T=time.time(); LIM=float(sys.argv[1])
for l in open(sys.argv[2]): q.put(l.strip())
res=[]
def work(k):
    n=0
    while time.time()-T<LIM:
        try: s=q.get_nowait()
        except queue.Empty: return
        log=f'{base}/sw/{os.path.basename(sys.argv[2])}{k}_{n}.log'; n+=1; open(log,'w').close()
        e=dict(os.environ,ARDUINO_BUILD_CACHE_PATH=f'{base}/sw/c_{os.path.basename(sys.argv[2])}{k}',WLOG=log)
        r=subprocess.run(['arduino-cli','compile','-j','1','-b','nxp:mcx:frdm_mcxa153','--build-property',f'compiler.path={base}/wrap/',s],env=e,capture_output=True,text=True)
        t=open(log).read(); res.append((s,r.returncode,t,r.stderr[-300:]))
th=[threading.Thread(target=work,args=(k,)) for k in range(W)]; [t.start() for t in th]; [t.join() for t in th]
import pickle; pickle.dump(res,open('sw/res_'+os.path.basename(sys.argv[2])+'.pkl','wb'))
print('done',len(res),'left',q.qsize(),'sec',round(time.time()-T))
gccno=[r for r in res if r[1]]; ok=[r for r in res if not r[1] and 'CLANGFAIL' not in r[2] and 'lld 0' in r[2]]
cf=[r for r in res if not r[1] and 'CLANGFAIL' in r[2]]; lf=[r for r in res if not r[1] and 'CLANGFAIL' not in r[2] and 'lld 0' not in r[2]]
print('clang+lld ok',len(ok),'clang error',len(cf),'lld error',len(lf),'not built even with gcc',len(gccno))
print('files by clang',sum(r[2].count('\nclang ')+r[2].startswith('clang ') for r in res))
for n,L in(('CF',cf),('LF',lf)):
    for r in L: print(n,os.path.basename(r[0]),*[l[:230] for l in r[2].splitlines() if 'CLANGFAIL' in l or 'error' in l][:5],sep='\n   ')
for r in gccno: print('NO',os.path.basename(r[0]),r[3][-160:].replace('\n',' '))
d=[]
for r in ok:
    m=re.search(r"gccld=\['(\d+)'.*?lld=\['(\d+)'",r[2]); d.append(int(m[2])-int(m[1]))
if d: print('lld-gccld text diff min/max',min(d),max(d))
