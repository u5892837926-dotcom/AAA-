const c=document.querySelector('canvas')!, g=c.getContext('2d')!
const shops=['南风花房','东桥书局','山茶咖啡','日和面包','青禾商店']
const centers=shops.map((_,i)=>(i-2)*360)
const accents=['#547760','#395367','#934839','#c58338','#386860']
function rect(x:number,y:number,w:number,h:number,color:string){
 g.fillStyle=color;g.fillRect(x,y,w,h)
}
function ground(x:number,y:number,w:number,d:number,color:string,z=0){
 g.save();g.transform(1,0,.36,.62,x+.36*y,.62*y-z);rect(0,0,w,d,color);g.restore()
}
function box(x:number,y:number,w:number,d:number,h:number,front:string,top:string,side='#795744',z=0){
 g.save();g.translate(x+.36*y,.62*y-z)
 g.save();g.transform(.36,.62,0,1,0,0);rect(-d,-h,d,h,side);g.restore()
 rect(0,-h,w,h,front);g.restore()
 ground(x,y-d,w,d,top,z+h)
}
function textAt(t:string,x:number,y:number,size=14,color='#fff5d8'){
 g.fillStyle=color;g.font='bold '+size+'px "Microsoft Yahei",sans-serif';g.textAlign='center';g.fillText(t,x,y)
}
function shop(x:number,i:number){
 const a=accents[i], h=i%2?216:324
 ground(x-134,-164,340,208,'#49372855')
 box(x-145,0,290,175,h,i%2?'#dfa577':'#f4dbad','#bd8863','#ab7856')
 for(let j=0;j<3;j++)for(let k=0;k<29;k++)rect(x-145+k*10,-h+j*5,9,4,'#ffffff28')
 for(let y=108;y<h;y+=108){
 for(let u=-110;u<=100;u+=60){
 rect(x+u-4,-y-83,47,65,'#b17a55')
 rect(x+u,-y-78,39,56,'#44545a')
 rect(x+u+3,-y-74,33,33,'#879693')
 rect(x+u+18,-y-78,3,56,'#ffe4b5')
 box(x+u-6,4,50,6,6,'#cc9164','#ffe4b5','#89543a',y+16)
 }
 box(x-149,6,298,10,7,'#b6815a','#ffdfad','#9f6747',y)
 }
 box(x-152,7,304,190,11,a,'#f4d6a5','#74503b',h)
 ground(x-141,-171,282,164,'#aa8067',h+11)
 box(x-88,-52,88,56,26,'#c49875','#ffebc2','#876149',h+11)
 for(let k=0;k<9;k++)rect(x-100+k*8,-h-63,4,17,'#755646')
 rect(x-139,-80,278,80,a)
 for(let u=-128;u<130;u+=37){
 rect(x+u,-58,33,49,'#343f40')
 rect(x+u+2,-54,29,34,'#927454')
 rect(x+u+3,-52,26,23,'#ffc470')
 rect(x+u,-32,33,3,'#534739')
 }
 rect(x-21,-58,42,58,'#442f29');rect(x-17,-54,34,54,'#785039');rect(x-13,-50,26,34,'#352f2b');rect(x+10,-22,3,3,'#ffda84')
 for(let k=0;k<20;k++)box(x-140+14*k,22,14,22,9,k%2?a:'#ead5ac',k%2?a:'#fff2ce','#915e40',73)
 rect(x-139,-106,278,28,a);textAt(shops[i],x,-85,19)
}
function street(){
 ground(-2400,-2000,4800,4000,'#93a267')
 ground(-2400,0,4800,730,'#dccba9')
 for(let x=-1600;x<1600;x+=48)ground(x,0,1,730,'#63432722')
 for(let y=0;y<730;y+=42)ground(-1600,y,3200,1,'#63432722')
 ground(-2400,218,4800,284,'#676665')
 for(let y of [218,496])ground(-2400,y,4800,6,'#fff2d1')
 for(let x=-1600;x<1600;x+=84)ground(x,358,48,4,'#e5bf78')
 for(let y=234;y<490;y+=24)ground(132,y,96,13,'#eee5cf')
 centers.forEach(shop)
}
function draw(){
 g.setTransform(1,0,0,1,0,0);g.translate(c.width/2-40,c.height/2-75)
 street()
}
function resize(){c.width=innerWidth;c.height=innerHeight;draw()}
onresize=resize;resize()
