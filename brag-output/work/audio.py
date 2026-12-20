import numpy as np, wave
SR=44100; D=21.0; N=int(SR*D); BEAT=0.5
L=np.zeros(N); R=np.zeros(N)
def add(sig,t,pan=0.0,g=1.0):
    i=int(t*SR); n=min(len(sig),N-i)
    if n<=0: return
    L[i:i+n]+=sig[:n]*g*(1-max(pan,0)); R[i:i+n]+=sig[:n]*g*(1+min(pan,0))
def tt(d): return np.arange(int(d*SR))/SR
def kick():
    t=tt(.28); f=50+110*np.exp(-t*28); ph=2*np.pi*np.cumsum(f)/SR
    return np.sin(ph)*np.exp(-t*11)
def hat(d=.05):
    t=tt(d); n=np.random.RandomState(1).randn(len(t)); n=np.diff(n,prepend=0)
    return n*np.exp(-t*90)*.5
def clap():
    t=tt(.18); rs=np.random.RandomState(2); n=rs.randn(len(t)); n=np.convolve(n,np.ones(3)/3,'same')
    env=np.exp(-t*30)+.6*np.exp(-((t-.012)**2)/2e-5); return n*env*.5
def tone(f,d,a=.005,r=8,kind='pluck'):
    t=tt(d); s=np.sin(2*np.pi*f*t)+.4*np.sin(4*np.pi*f*t)*np.exp(-t*6)+.2*np.sin(6*np.pi*f*t)*np.exp(-t*10)
    return s*np.minimum(1,t/a)*np.exp(-t*r)
def bass(f,d=.45):
    t=tt(d); s=np.sin(2*np.pi*f*t)+.25*np.sin(4*np.pi*f*t); return s*np.minimum(1,t/.008)*np.exp(-t*4.5)
def whoosh(d=.5,rise=True):
    t=tt(d); n=np.random.RandomState(3).randn(len(t))
    # one-pole lowpass sweep
    out=np.zeros_like(n); y=0
    for i in range(len(n)):
        fc=(300+5500*((t[i]/d)**2 if rise else (1-t[i]/d)**2)); a=min(.95,2*np.pi*fc/SR); y+=a*(n[i]-y); out[i]=y
    env=(t/d)**1.5*np.exp(-((t-d)/ (d*.4))**2*0) if rise else np.exp(-t*8)
    return out*env*(np.minimum(1,(d-t)/.05+.0)) *.9
def click(f=1800):
    t=tt(.05); return np.sin(2*np.pi*f*t)*np.exp(-t*110)*.5
# A minor pentatonic grid; chords per bar (bar=2s): Am, F, C, G
NOTE=lambda m:440*2**((m-69)/12)
bars=[(57,[69,72,76]),(53,[65,69,72]),(48,[67,72,76]),(55,[67,71,74])]
np.random.seed(0)
K=kick(); H=hat(); C=clap()
for b in range(int(D/2)):
    t0=b*2.0; root,ch=bars[b%4]
    for q in range(4):
        t=t0+q*BEAT
        if t<1.0: continue   # light intro: only plucks/click until bar 1.0s
        add(K,t,0,.9)
        add(H,t+BEAT/2,.3,.35)
        if q in(1,3) and t>=3.0: add(C,t,0,.55)
    # bass: root on beat 1 and the "and" of 2
    if t0>=3.0 or t0>=1.0:
        add(bass(NOTE(root-12 if root>45 else root)),t0,0,.55)
        add(bass(NOTE(root-12)),t0+1.25,0,.4)
    # arpeggio 8ths
    for e in range(8):
        n=ch[[0,1,2,1,2,1,2,0][e]]+ (12 if e in (4,6) else 0)
        add(tone(NOTE(n),.4,r=7),t0+e*.25,pan=(-.3 if e%2 else .3),g=.28)
# pad bed (soft)
for b in range(int(D/2)):
    t0=b*2.0; root,ch=bars[b%4]
    for n in ch:
        d=2.0; t=tt(d); s=np.sin(2*np.pi*NOTE(n-12)*t)*np.minimum(1,t/.4)*np.minimum(1,(d-t)/.4)
        add(s,t0,0,.07)
# whooshes into each cut (end 0.0 on the beat), riser before, + impact
for cut in (3.0,6.0,10.5,15.0,18.5):
    add(whoosh(.5,True),cut-.5,0,.5)
    add(tone(NOTE(45),.5,r=5),cut,0,.45)  # low thud
# text-appear ticks (soft, in key: A5/E6)
ticks=[0.0,1.0,2.0,3.05,3.2,4.0,6.1,6.8,7.6,8.0,8.75,9.5,10.6,11.3,12.0,12.75,13.5,15.1,15.9,16.4,16.9,18.6,19.1,19.7,20.1]
for i,t in enumerate(ticks): add(click(1760 if i%2 else 2637),t,0.2,.22)
# fade out + limiter
fade=np.ones(N); f0=int((D-1.0)*SR); fade[f0:]=np.linspace(1,0,N-f0); 
st=np.stack([L,R],1)*fade[:,None]
# simple sidechain duck on kick
duck=np.ones(N)
for b in range(int(D/.5)):
    t=b*.5
    if t<1.0: continue
    i=int(t*SR); n=int(.18*SR); 
    if i+n<N: duck[i:i+n]=np.minimum(duck[i:i+n],0.6+0.4*np.linspace(0,1,n))
# duck everything but the kick itself approximately: apply gently
st*=duck[:,None]**0.7
st=np.tanh(st*1.1); st/=np.max(np.abs(st)); st*=0.89
w=wave.open('audio.wav','wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((st*32767).astype('<i2').tobytes()); w.close()
print('ok',N/SR)
