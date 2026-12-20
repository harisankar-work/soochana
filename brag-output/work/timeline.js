const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const eo=x=>1-Math.pow(1-clamp(x),3);
const eo5=x=>1-Math.pow(1-clamp(x),5);
const $=id=>document.getElementById(id);
const SC=[['s1',0,3],['s2',3,6],['s3',6,10.5],['s4',10.5,15],['s5',15,18.5],['s6',18.5,21]];
function enter(id,t,t0,d=.55,dy=44,dx=0){const e=$(id);const p=eo5((t-t0)/d);e.style.opacity=p;e.style.transform=`translate(${(1-p)*dx}px,${(1-p)*dy}px)`;}
function place(id,cx,cy,cw,ww,offY=0,offX=0,zoom=1){const im=$(id);const s=ww/cw*zoom;im.style.width=3840*s+'px';im.style.left=(-cx*s+offX)+'px';im.style.top=(-cy*s+offY)+'px';}
function winIn(id,t,t0,d=.7){const e=$(id);const p=eo5((t-t0)/d);e.style.opacity=p;e.style.transform=`translateY(${(1-p)*70}px) scale(${.96+.04*p})`;}
function render(t){
 for(const [id,a,b] of SC){const e=$(id);const on=t>=a&&t<b;e.style.display=on?'block':'none';
  if(on){const o=Math.min(1,(t-a)/.12+ (a===0?9:0)),x=1-clamp((t-(b-.2))/.2);e.style.opacity=Math.min(o,x);}}
 // S1
 enter('f1',t,2.3,.5,10);enter('h1',t,0.0,.5);enter('h2',t,1.0,.5);enter('h3',t,2.0,.5);
 // S2
 const t2=t-3; enter('lg',t,3.05,.5,-30); winIn('rw',t,3.2); enter('rp',t,4.0,.5,30);
 place('rimg',1103,238,2145,1296,0);
 // S3 (6-10.5): scroll the evidence table
 enter('c3',t,6.1,.6,0,-60);enter('u3',t,6.8,.6,30);enter('k3',t,7.6,.5,30);winIn('w3',t,6.2);
 place('i3',1167,570,2014,1040,0);
 {const s3=1040/2014*1.49,h=$('hl3');const rows=[[955,1032],[1032,1109],[1109,1185]];const st=[8.0,8.75,9.5];let r=-1;st.forEach((x,i)=>{if(t>=x)r=i});
  if(r>=0&&t<10.5){const [y0,y1]=rows[r];h.style.display='block';h.style.left=808+'px';h.style.top=130+(y0*1.49-570)*(1040/2014)+'px';h.style.width='1024px';h.style.height=(y1-y0)*s3+'px';h.style.opacity=Math.min(1,eo((t-st[r])/.15))*(1-clamp((t-10.3)/.2));}else h.style.display='none';}
 // S4 (10.5-15)
 enter('c4',t,10.6,.6,0,-60);enter('u4',t,11.3,.6,30);winIn('w4',t,10.7);
 {const im=$('i4');im.style.width='1700px';im.style.left='0px';im.style.top='0px';}
 {const k=1700/3040,wl=110,wt=470;const hc=$('hlc');
  if(t>=11.7&&t<15){hc.style.display='block';hc.style.left=wl+2335*k+'px';hc.style.top=wt+4+'px';hc.style.width=(2492-2335)*k+'px';hc.style.height=405-8+'px';hc.style.opacity=eo((t-11.7)/.25)*(1-clamp((t-14.8)/.2));}else hc.style.display='none';
  const rows=[[72,234],[234,395],[395,559]],st=[12.3,13.1,13.9];let r=-1;st.forEach((x,i)=>{if(t>=x)r=i});const hl=$('hl');
  if(r>=0&&t<15){const [y0,y1]=rows[r];hl.style.display='block';hl.style.left=wl+6+'px';hl.style.top=wt+y0*k+'px';hl.style.width=1700-12+'px';hl.style.height=(y1-y0)*k+'px';hl.style.opacity=Math.min(1,eo((t-st[r])/.15))*(1-clamp((t-14.8)/.2));}else hl.style.display='none';}
 // S5 (15-18.5)
 enter('c5',t,15.1,.6,0,-60);enter('k5a',t,15.9,.45,30);enter('k5b',t,16.4,.45,30);enter('k5c',t,16.9,.45,30);winIn('w5',t,15.2);
 place('i5',1167,380,2014,1040,0);
 // S6
 enter('o1',t,18.6,.5);enter('o2',t,19.1,.5);enter('o3',t,19.7,.5,30);enter('o4',t,20.1,.5,30);enter('o5',t,20.1,.5,0);
}
window.render=render;
