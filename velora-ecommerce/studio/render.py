"""Renders every product, texture and the campaign picture into studio/out.
Give product slugs, or the word campaign, as arguments to render only those."""
import sys,time; sys.path.insert(0,__import__('os').path.dirname(__file__)); from lib import *
Q=[('soft-start-milk-cleanser','cleanse',pump,'Soft Start|Milk Cleanser','150 ml',.62,3.1),
('clear-morning-gel-cleanser','cleanse',tube,'Clear Morning|Gel Cleanser','125 ml',.55,2.92),
('undo-cleansing-balm','cleanse',jar,'Undo|Cleansing Balm','90 g',.92,1.3),
('petal-water-toner','cleanse',bottle,'Petal Water|Toner','200 ml',.5,2.95),
('first-light-vitamin-c-serum','treat',dropper,'First Light|Vitamin C Serum','30 ml',.56,2.55),
('quiet-night-retinal-serum','treat',dropper,'Quiet Night|Retinal Serum','30 ml',.56,2.55),
('deep-drink-hyaluronic-serum','treat',dropper,'Deep Drink|Hyaluronic Serum','30 ml',.56,2.55),
('even-out-exfoliant','treat',bottle,'Even Out|Acid Exfoliant','100 ml',.5,2.95),
('cloud-day-cream','moisturise',jar,'Cloud|Day Cream','50 ml',.92,1.3),
('velvet-night-cream','moisturise',jar,'Velvet|Night Cream','50 ml',.92,1.3),
('weightless-gel-cream','moisturise',airless,'Weightless|Gel Cream','50 ml',.48,2.63),
('soft-focus-eye-cream','moisturise',tube,'Soft Focus|Eye Cream','15 ml',.4,2.2),
('daily-veil-spf-50','protect',tube,'Daily Veil|SPF 50','50 ml',.52,2.92),
('sun-stick-spf-50','protect',stick,'Sun Stick|SPF 50','20 g',.36,1.8),
('clear-day-spf-30-mist','protect',airless,'Clear Day|SPF 30 Mist','75 ml',.42,2.63),
('slow-body-oil','body',bottle,'Slow|Body Oil','100 ml',.5,2.95),
('everyday-body-milk','body',pump,'Everyday|Body Milk','300 ml',.7,3.4),
('late-shift-hand-cream','body',tube,'Late Shift|Hand Cream','40 ml',.44,2.4)]
kw={'slow-body-oil':dict(glass=True),'everyday-body-milk':dict(r=.72,h=2.55),'velvet-night-cream':dict(h=1.05,r=.86),'soft-focus-eye-cream':dict(r=.36,h=1.75,ch=.36),'late-shift-hand-cream':dict(r=.44,h=1.95),'clear-day-spf-30-mist':dict(r=.42,h=1.9),'petal-water-toner':dict(r=.52)}
def scene(slug,c,f,name,size,r,tot):
    reset(1000,1250,32); hh=max(tot/.6,2*r/.6/.8); d=hh/.4235*1.0; ph=.3
    studio(TINT[c],cam=(0,-d,ph+tot/2+d*.16),look=(0,0,ph+tot/2-.08),plinth=r+.5,ph=ph)
    group(f(c,name,size,**kw.get(slug,{})),0,0,math.radians(-6),ph+.006); render(f'{B}/out/p-{slug}.png')
TALL=('soft-start-milk-cleanser','clear-morning-gel-cleanser','undo-cleansing-balm','deep-drink-hyaluronic-serum','first-light-vitamin-c-serum','velvet-night-cream','weightless-gel-cream','cloud-day-cream')
def tall(slug,c,f,name,size,r,tot):
    """the narrow version used by the routine finder on the home page"""
    reset(700,1540,28); hh=max(tot/.34,2*r/.62*2.2); d=hh/.4235; ph=.3
    studio(TINT[c],cam=(0,-d,ph+tot/2+d*.13),look=(0,0,ph+tot/2+hh*.02),plinth=r+.3,ph=ph)
    group(f(c,name,size,**kw.get(slug,{})),0,0,math.radians(-6),ph+.006); render(f'{B}/out/t-{slug}.png')
def campaign():
    reset(2000,1200,40); studio(TINT['moisturise'],cam=(.2,-19,3.6),look=(.2,0,2.55),plinth=None,lens=57)
    for z,x,y,rad,h in [(0,-2.3,.7,1.15,.9),(0,.2,1.1,1.3,1.5),(0,2.6,.5,1.1,.55)]:
        o=lathe(prof(rad,h,.04),mat(TINT['moisturise'],.6)); o.location=(x,y,0)
    P={q[0]:q for q in Q}
    for s,x,y,z in [('soft-start-milk-cleanser',-2.3,.7,.9),('first-light-vitamin-c-serum',-.2,1.0,1.5),('cloud-day-cream',.1,-1.0,0),('daily-veil-spf-50',2.6,.5,.55),('slow-body-oil',4.3,-.3,0),('sun-stick-spf-50',1.75,-1.0,0),('quiet-night-retinal-serum',-3.9,-.5,0),('late-shift-hand-cream',-1.6,-1.1,0)]:
        q=P[s]; group(q[2](q[1],q[3],q[4],**kw.get(s,{})),x,y,math.radians(-x*3),z+.006)
    render(B+'/out/campaign.png')
only=sys.argv[1:]
if only:
    if 'campaign' in only: campaign()
    for q in Q:
        if q[0] in only: scene(*q)
        if q[0] in only and q[0] in TALL: tall(*q)
    sys.exit()
for q in Q:
    scene(*q)
    if q[0] in TALL: tall(*q)
for c in TINT:
    for k,f in (('cream',swirl),('gel',drops)):
        reset(1000,1250,28); studio(TINT[c],cam=(0,-7,10),look=(0,0,.1),plinth=None,lens=62); f(PACK[c]); render(f'{B}/out/x-{c}-{k}.png')
campaign()
