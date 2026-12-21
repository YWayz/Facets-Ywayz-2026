import random
random.seed(7)
# a sample QR-looking graphic (NOT a real code): random modules + three finder patterns
N=29; cell=6
mods=[[random.random()<0.48 for _ in range(N)] for _ in range(N)]
def finder(ox,oy):
    for y in range(7):
        for x in range(7):
            on = x in (0,6) or y in (0,6) or (2<=x<=4 and 2<=y<=4)
            mods[oy+y][ox+x]=on
    for i in range(8):
        for (x,y) in ((ox+i,oy+7),(ox+7,oy+i)):
            if 0<=x<N and 0<=y<N and not (x<ox+7 and y<oy+7): pass
finder(0,0); finder(N-7,0); finder(0,N-7)
rects=[f'<rect x="{x*cell}" y="{y*cell}" width="{cell}" height="{cell}"/>' for y in range(N) for x in range(N) if mods[y][x]]
qr=f'<svg viewBox="0 0 {N*cell} {N*cell}" width="150" height="150" shape-rendering="crispEdges" fill="#0B2240" aria-label="Sample QR code">{"".join(rects)}</svg>'

html = open('template.html', encoding='utf-8').read().replace('%%QR%%', qr)
open('staff-registration-wizard-mockup.html', 'w', encoding='utf-8').write(html)
print(len(html))
