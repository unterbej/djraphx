import json,sys
d=json.load(open(sys.argv[1]))
K=125.8; LON0=9.47; LAT0=49.06; SY=1/0.685; PAD=20
def P(lat,lon): return (round((lon-LON0)*K+PAD,1), round((LAT0-lat)*K*SY+PAD,1))
def path(geom):
    polys=geom['coordinates'] if geom['type']=='MultiPolygon' else [geom['coordinates']]
    out=[]
    for poly in polys:
        for ring in poly:
            pts=[P(la,lo) for lo,la in ring]
            # drop near-duplicate points
            s=[pts[0]]
            for p in pts[1:]:
                if abs(p[0]-s[-1][0])+abs(p[1]-s[-1][1])>1.2: s.append(p)
            out.append('M'+' '.join(f'{x},{y}' for x,y in s)+'Z')
    return ''.join(out)
states=''; kaernten=''
for f in d['features']:
    n=f['properties']['name']; pth=path(f['geometry'])
    if n=='Kärnten': kaernten=f'<path class="k-land" d="{pth}"/>'
    else: states+=f'<path d="{pth}"/>'
home=P(46.699,13.611)
# Kärnten: (name, lat, lon, dx, dy, anchor)
KT=[('Spittal an der Drau',46.800,13.495,-12,-12,'end'),('Villach',46.614,13.846,4,24,'end'),('Velden',46.613,14.040,0,-14,'middle'),
    ('Klagenfurt',46.624,14.305,12,5,'start'),('St. Veit an der Glan',46.768,14.360,12,-8,'start')]
# außerhalb: (label, sub, lat, lon, dx, dy, anchor)
OUT=[('Wien','',48.208,16.373,0,-16,'middle'),('Steiermark','Graz',47.070,15.440,12,5,'start'),('Salzburg','',47.809,13.055,0,-16,'middle'),
     ('Oberösterreich','Linz',48.306,14.286,0,-16,'middle'),('Tirol','Innsbruck',47.269,11.404,0,-16,'middle')]
W=round((17.17-LON0)*K+2*PAD); H=round((LAT0-46.37)*K*SY+2*PAD)
g=[]
g.append(f'<svg class="at-map" viewBox="0 0 {W} {H}" role="img" aria-labelledby="map-t map-d" xmlns="http://www.w3.org/2000/svg">')
g.append('<title id="map-t">Karte: DJ RAPHX in Kärnten und ganz Österreich</title><desc id="map-d">Heimatort Feffernitz in Kärnten. Linien zu Spittal an der Drau, Villach, Velden, Klagenfurt und St. Veit an der Glan sowie nach Tirol, Salzburg, Oberösterreich, Steiermark und Wien.</desc>')
g.append('<defs><linearGradient id="kg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#00d4ff" stop-opacity=".28"/><stop offset=".55" stop-color="#007aff" stop-opacity=".22"/><stop offset="1" stop-color="#7857ff" stop-opacity=".26"/></linearGradient>'
         '<linearGradient id="og" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="%d" y2="0"><stop offset="0" stop-color="#00d4ff"/><stop offset=".5" stop-color="#007aff"/><stop offset="1" stop-color="#7857ff"/></linearGradient>'%W+
         '<radialGradient id="hg"><stop offset="0" stop-color="#00d4ff" stop-opacity=".55"/><stop offset="1" stop-color="#007aff" stop-opacity="0"/></radialGradient>'
         '<marker id="ar" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M1 1 L8 5 L1 9" fill="none" stroke="#9db8ff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>')
g.append(f'<g class="at-states">{states}</g>{kaernten}')
pass
g.append(f'<circle cx="{home[0]}" cy="{home[1]}" r="70" fill="url(#hg)"/>')
# outward curves
for i,(lab,sub,la,lo,dx,dy,an) in enumerate(OUT):
    x,y=P(la,lo); hx,hy=home
    mx,my=(hx+x)/2,(hy+y)/2; vx,vy=x-hx,y-hy; L=(vx*vx+vy*vy)**.5
    nx,ny=-vy/L,vx/L; bend=.18*L*(1 if i%2==0 else -1)
    cx,cy=mx+nx*bend,my+ny*bend
    # stop a bit before the city dot
    ex,ey=x-cx,y-cy; el=(ex*ex+ey*ey)**.5; x2,y2=x-ex/el*13,y-ey/el*13
    g.append(f'<path class="ln-out" style="--i:{i}" d="M{hx},{hy} Q{cx:.1f},{cy:.1f} {x2:.1f},{y2:.1f}" marker-end="url(#ar)"/>')
for i,(n,la,lo,dx,dy,an) in enumerate(KT):
    x,y=P(la,lo)
    g.append(f'<path class="ln-k" style="--i:{i}" d="M{home[0]},{home[1]} L{x},{y}"/>')
for (lab,sub,la,lo,dx,dy,an) in OUT:
    x,y=P(la,lo)
    g.append(f'<circle class="pt-out" cx="{x}" cy="{y}" r="5"/>')
    t=f'<text class="lb-out" x="{x+dx}" y="{y+dy}" text-anchor="{an}">{lab}</text>'
    if sub: t+=f'<text class="lb-sub" x="{x+dx}" y="{y+dy+(17 if dy>0 else -20)}" text-anchor="{an}">{sub}</text>' if False else ''
    g.append(t)
for (n,la,lo,dx,dy,an) in KT:
    x,y=P(la,lo)
    g.append(f'<circle class="pt-k" cx="{x}" cy="{y}" r="5.5"/><text class="lb-k" x="{x+dx}" y="{y+dy}" text-anchor="{an}">{n}</text>')
g.append(f'<circle class="home-ring" cx="{home[0]}" cy="{home[1]}" r="10"/><circle class="home" cx="{home[0]}" cy="{home[1]}" r="9"/>')
g.append(f'<text class="lb-home" x="{home[0]-14}" y="{home[1]+30}" text-anchor="end">Feffernitz</text><text class="lb-home-s" x="{home[0]-14}" y="{home[1]+48}" text-anchor="end">mein Heimatort</text>')
g.append('</svg>')
open(sys.argv[2],'w',encoding='utf-8').write(''.join(g)); print(W,H,home)
