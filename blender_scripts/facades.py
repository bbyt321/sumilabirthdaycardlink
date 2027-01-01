"""Day and night maps, with four independently tiled 16-storey strips."""
from math import sin, cos, pi
from pathlib import Path
from random import Random

import numpy as np
from PIL import Image, ImageDraw, ImageFont


def facades(folder):
    rng = Random(528)
    day = Image.new('RGB', (2048, 1024))
    lights = Image.new('RGB', day.size)
    d, e = ImageDraw.Draw(day), ImageDraw.Draw(lights)
    for panel, base in enumerate(['#425864','#dbdbcf','#c5bdb3','#475a62']):
        left = panel * 512
        d.rectangle((left,0,left+511,1023),base)
        for row in range(16):
            y = row*64
            tone = rng.randrange(-15,13)
            lamp = rng.choice(['#f3c178','#b2dcf3','#ffdd9d','#e9f3fc'])
            step = 32 if panel == 0 else 64
            for col in range(512//step):
                x = left+step*col
                if panel == 0:
                    d.line((x,y+3,x+step-1,y+3),'#adc4c9',2)
                    d.line((x,y,x,y+63),'#bed0d2',2)
                    if row==11:
                        for v in range(6,62,4):
                            d.line((x+2,y+v,x+30,y+v),'#172b39',2)
                        continue
                    l,t,r,b=x+3,y+7,x+30,y+51
                elif panel==1:
                    d.line((x,y,x,y+63),'#a2a298',3)
                    d.line((x+3,y,x+3,y+63),'#faf5e9',2)
                    d.rectangle((x+6,y+7,x+59,y+47),'#7d827d')
                    d.rectangle((x+7,y+9,x+59,y+47),'#f1eee3')
                    l,t,r,b=x+9,y+10,x+56,y+44
                elif panel==2:
                    d.line((x,y,x+63,y),'#686863',2)
                    d.line((x,y,x,y+63),'#a6a399',1)
                    d.rectangle((x+7,y+10,x+56,y+51),'#fcf1dc')
                    d.rectangle((x+6,y+8,x+55,y+49),'#736e64')
                    l,t,r,b=x+10,y+13,x+54,y+48
                else:
                    d.rectangle((x,y,x+63,y+63),'#273b41')
                    for v in range(0,14,4):
                        d.line((x,y+v,x+63,y+v),'#a68e71',2)
                    d.rectangle((x,y+14,x+7,y+63),'#c5b397')
                    d.line((x+1,y+14,x+1,y+63),'#fff0c7',2)
                    l,t,r,b=x+10,y+17,x+61,y+60
                tint = rng.randrange(-25,23)+tone+(7 if panel==0 else -16)
                d.rectangle((l-1,t-1,r+1,b+1),'#16262e')
                lit = rng.random() < [.26,.23,.15,.52][panel]
                if panel != 0:
                    lamp = rng.choice(['#ffe2ad','#fab675','#a0d1f2','#ffd18a','#e0f8ff'])
                for v in range(t,b+1):
                    k = tint+int(32*(v-t)/(b-t))
                    d.line((l,v,r,v),(69+k,109+k,128+k))
                if lit:
                    e.rectangle((l,t,r,b),lamp)
                    e.rectangle((l,b-6,l+rng.randrange(6,17),b),'#1b1816')
                    e.line((l,t+3,r,t+3),'#fffcee',2)
                if rng.random()<.58:
                    shade = rng.randrange(3,b-t-2)
                    d.rectangle((l,t,r,t+shade),(125+tint,146+tint,150+tint))
                    for v in range(t,t+shade,3):d.line((l,v,r,v),'#798e90')
                    if lit:e.rectangle((l,t,r,t+shade),'#866941')
                if panel:
                    for u in ([l+14,r-14] if panel==1 else [(l+r)//2]):
                        d.line((u,t,u,b),'#213238',3)
                        d.line((u+1,t,u+1,b),'#bcc4bc')
                        e.line((u,t,u,b),'black',3)
                    d.line((l,t+9,r,t+9),'#27363b',2)
                    e.line((l,t+9,r,t+9),'black',2)
                if panel==1 and rng.random()<.77:
                    u=x+(9 if rng.random()<.5 else 33)
                    d.rectangle((u+2,y+50,u+24,y+63),'#757870')
                    d.rectangle((u,y+47,u+22,y+60),'#f4f0de',outline='#989788')
                    d.ellipse((u+2,y+48,u+13,y+59),'#3c494b')
                    for j in range(49,60,2):d.line((u+2,y+j,u+20,y+j),'#aaa99d')
    noise = np.random.default_rng(127)
    grain = noise.normal(0,2.4,(1024,2048))
    stain = noise.normal(0,5,(32,1024)).repeat(32,axis=0)
    grain[:,512:1536] += stain
    image = np.asarray(day)+grain[:,:,None]
    Image.fromarray(image.clip(0,255).astype('uint8')).save(folder/'glass.png')
    lights.save(folder/'lights.png')


def make_media(folder):
    # Two columns by four rows. Gutters keep neighbouring ads out of mip levels.
    atlas = Image.new('RGB',(1536,1536))
    han = next(p for p in ['/System/Library/Fonts/STHeiti Medium.ttc',
        '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'] if Path(p).exists())
    roman = next(p for p in ['/System/Library/Fonts/Supplemental/Arial Bold.ttf',
        '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'] if Path(p).exists())
    for i,(zh,en,base,accent) in enumerate([
        ('光之海','SEA OF LIGHT','#161334','#36fcdc'),
        ('維港','VICTORIA HARBOUR','#081d45','#fa345a'),
        ('星夜','STARRY NIGHTS','#22134b','#ffc64a'),
        ('港灣茶室','HARBOUR TEA','#044947','#ffbf53'),
        ('香港','HONG KONG','#a50827','#ffcc5d'),
        ('海風','SEA BREEZE','#1030aa','#5efad2'),
        ('金星餅家','GOLD STAR BAKERY','#610c26','#ffc26e'),
        ('','','#05091e','#5ddff7')]):
        image=Image.new('RGB',(736,352),base)
        d=ImageDraw.Draw(image)
        if i in (0,5,7):
            for k in range(56):
                pts=[(x,222+81*sin(.009*x+.046*k+i)+1.7*k-54*cos(.012*x+k*.03)) for x in range(-5,748,4)]
                d.line(pts,accent if k<27 else '#fb446e' if i!=5 else '#d5ffff',width=2)
        if i==0:
            for k in range(8):
                d.arc((403+k*12,8+k*12,743-k*12,348-k*12),190,380,'#ff967e',6)
        elif i==1:
            d.ellipse((439,32,684,277),'#ffbd60')
            for y in [275,292,314]:d.line((379,y,708,y),accent,4)
            d.polygon([(402,228),(689,228),(649,264),(462,264)],'#0f1743')
            for u,v,w in [(504,80,76),(609,22,99),(673,115,55)]:
                d.line((u,216,u,v),'#201941',5)
                for j in range(7):
                    a=v+j*(217-v)/7
                    d.polygon([(u-3,a),(u-w*(.55+.06*j),a+4),(u-w*(.63+.06*j),a+(217-v)/7),(u-3,a+(217-v)/7-2)],accent)
        elif i in (2,4):
            for x,y,s in [(549,157,132),(394,74,64),(692,65,77)]:
                for a in range(36):
                    dx,dy=cos(a*pi/18),sin(a*pi/18)
                    d.line((x+dx*s*.24,y+dy*s*.24,x+dx*s,y+dy*s),accent if a%2 else '#ff819f',4)
            rng=Random(98)
            for x in range(0,738,18):
                h=rng.randrange(21,79)
                d.rectangle((x,352-h,x+16,352),'#090b32')
                for y in range(360-h,352,8):d.line((x+3,y,x+10,y),accent,2)
        elif i==3:
            d.ellipse((466,55,704,293),accent)
            d.ellipse((600,132,677,211),outline=base,width=14)
            d.rounded_rectangle((492,124,630,230),32,base)
            d.ellipse((490,114,632,151),'#fffbdb')
            d.ellipse((502,123,620,148),'#b95527')
            d.line((495,240,648,240),base,8)
        elif i==6:
            for n in range(14):
                x,y=586+88*cos(n*pi/7),176+88*sin(n*pi/7)
                d.ellipse((x-31,y-31,x+31,y+31),accent)
            d.ellipse((490,80,682,272),accent,outline=base,width=6)
            d.polygon([(586+(77 if n%2==0 else 33)*sin(n*pi/5),176-(77 if n%2==0 else 33)*cos(n*pi/5)) for n in range(10)],base)
        if zh:
            if i in (0,5):
                mask=Image.new('L',image.size)
                md=ImageDraw.Draw(mask)
                for x in range(460):md.line((x,0,x,352),max(0,min(210,(460-x)*2)))
                image.paste(base,(0,0,*image.size),mask)
            d.text((40,143),zh,'#fff8ed',anchor='lm',font=ImageFont.truetype(han,98 if len(zh)==4 else 126),stroke_width=2)
            d.text((43,241),en,accent,anchor='lm',font=ImageFont.truetype(roman,32 if len(en)>13 else 40))
        atlas.paste(np_image_pad(image),((i%2)*768,(i//2)*384))
    atlas.save(folder/'media.png')


def np_image_pad(image):
    return Image.fromarray(np.pad(np.asarray(image),((16,16),(16,16),(0,0)),mode='edge'))
