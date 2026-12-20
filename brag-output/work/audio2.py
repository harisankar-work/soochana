import numpy as np, wave
SR=44100; D=21.0; N=int(SR*D); BEAT=.5
rs=np.random.RandomState(7)
L=np.zeros(N); R=np.zeros(N)
def add(sig,t,pan=0.0,g=1.0):
    i=int(t*SR); n=min(len(sig),N-i)
    if n<=0: return
    L[i:i+n]+=sig[:n]*g*(1-max(pan,0)); R[i:i+n]+=sig[:n]*g*(1+min(pan,0))
def tt(d): return np.arange(int(d*SR))/SR
NOTE=lambda m:440*2**((m-69)/12)
def lp(x,fc):
    a=min(.99,2*np.pi*fc/SR); y=np.zeros_like(x); s=0
    for i in range(len(x)): s+=a*(x[i]-s); y[i]=s
    return y
def saw(f,t): return 2*((f*t)%1)-1
def kick():
    t=tt(.32); f=45+120*np.exp(-t*32); ph=2*np.pi*np.cumsum(f)/SR; return np.sin(ph)*np.exp(-t*9)*1.0
def hat(d=.04,g=.4):
    t=tt(d); n=np.diff(rs.randn(len(t)),prepend=0); return n*np.exp(-t*110)*g
def ohat():
    t=tt(.18); n=np.diff(rs.randn(len(t)),prepend=0); return n*np.exp(-t*20)*.35
def snare():
    t=tt(.22); n=lp(rs.randn(len(t)),6000)*np.exp(-t*22); tn=np.sin(2*np.pi*190*t)*np.exp(-t*25); return (n*.7+tn*.5)*.8
def bell(f,d=1.2):
    t=tt(d); s=np.sin(2*np.pi*f*t)+.5*np.sin(2*np.pi*f*2.76*t)*np.exp(-t*5)+.25*np.sin(2*np.pi*f*5.4*t)*np.exp(-t*9)
    return s*np.minimum(1,t/.003)*np.exp(-t*3.2)
def sub(f,d=.5):
    t=tt(d); return np.sin(2*np.pi*f*t)*np.minimum(1,t/.01)*np.minimum(1,(d-t)/.03)
def pulse(f,d=.22):
    t=tt(d); x=lp(saw(f,t)+saw(f*1.005,t),900); return x*np.minimum(1,t/.004)*np.exp(-t*9)
def pad(chord,d,rise=True):
    t=tt(d); s=sum(lp(saw(NOTE(n),t)+saw(NOTE(n)*1.004,t),1400) for n in chord)/len(chord)
    return s*np.minimum(1,t/.8)*np.minimum(1,(d-t)/.5)
def whoosh(d=.5):
    t=tt(d); n=rs.randn(len(t)); out=np.zeros_like(n); y=0
    for i in range(len(n)):
        fc=250+6000*(t[i]/d)**2; a=min(.95,2*np.pi*fc/SR); y+=a*(n[i]-y); out[i]=y
    return out*(t/d)**1.6*.9
def impact():
    t=tt(.7); return (np.sin(2*np.pi*(38+60*np.exp(-t*20))*t)*np.exp(-t*6)+lp(rs.randn(len(t)),1500)*np.exp(-t*14)*.4)
# F# minor: i  VI  III  VII  (F#m, D, A, E)
prog=[(30,[54,57,61,66]),(26,[50,54,57,62]),(33,[52,57,61,64]),(28,[52,56,59,64])]
K=kick();SN=snare();OH=ohat()
for b in range(int(D/2)):
    t0=b*2.0; root,ch=prog[b%4]
    add(pad([n for n in ch],2.0),t0,0,.16 if t0>=1 else .1)
    for q in range(4):
        t=t0+q*BEAT
        if t>=1.0:
            add(K,t,0,.95)
            add(OH,t+BEAT/2,.25,.3)
        if t>=1.0:
            for s16 in range(4):
                add(hat(g=.35 if s16%2 else .22),t+s16*BEAT/4,-.2 if s16%2 else .2,.5)
        if q in(1,3) and t>=3.0: add(SN,t,0,.5)
        # pulsing bass on off-beat 8ths
        if t>=1.0:
            add(pulse(NOTE(root+12),.2),t+BEAT/2,0,.5)
    add(sub(NOTE(root),1.9),t0,0,.55)
    # bell melody: sparse, on beat 1 and "and of 3"
    mel=[ch[2]+12,ch[3]+12] 
    if t0>=3.0:
        add(bell(NOTE(mel[0]),1.0),t0,.25,.2)
        add(bell(NOTE(mel[1]),1.0),t0+1.25,-.25,.16)
        add(bell(NOTE(mel[0]+12),.6),t0+1.75,.2,.1)
for cut in (3.0,6.0,10.5,15.0,18.5):
    add(whoosh(.5),cut-.5,0,.5); add(impact(),cut,0,.5)
def tick(f):
    t=tt(.05); return np.sin(2*np.pi*f*t)*np.exp(-t*100)*.5
ticks=[0.0,1.0,2.0,3.05,3.2,4.0,6.1,6.8,7.6,8.0,8.75,9.5,10.6,11.3,12.0,12.75,13.5,15.1,15.9,16.4,16.9,18.6,19.1,19.7,20.1]
for i,t in enumerate(ticks): add(tick(1480 if i%2 else 2217),t,.2,.2)
fade=np.ones(N); f0=int((D-1.2)*SR); fade[f0:]=np.linspace(1,0,N-f0)
st=np.stack([L,R],1)*fade[:,None]
duck=np.ones(N)
for b in range(int(D/.5)):
    t=b*.5
    if t<1.0: continue
    i=int(t*SR); n=int(.2*SR)
    if i+n<N: duck[i:i+n]=np.minimum(duck[i:i+n],0.55+0.45*np.linspace(0,1,n)**1.5)
st*=duck[:,None]**0.8
st=np.tanh(st*1.15); st/=np.max(np.abs(st)); st*=0.89
w=wave.open('audio2.wav','wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((st*32767).astype('<i2').tobytes()); w.close(); print('ok')
