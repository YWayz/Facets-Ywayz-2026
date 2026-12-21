import random, base64
random.seed(11)
N=29; cell=6
def qr(seed):
    random.seed(seed)
    mods=[[random.random()<0.48 for _ in range(N)] for _ in range(N)]
    def finder(ox,oy):
        for y in range(7):
            for x in range(7):
                mods[oy+y][ox+x]= x in (0,6) or y in (0,6) or (2<=x<=4 and 2<=y<=4)
        for i in range(8):
            for (x,y) in ((ox+i,oy+7),(ox+7,oy+i)):
                if 0<=x<N and 0<=y<N and not (x<ox+7 and y<oy+7): mods[y][x]=False
    finder(0,0); finder(N-7,0); finder(0,N-7)
    r=''.join(f'<rect x="{x*cell}" y="{y*cell}" width="{cell}" height="{cell}"/>' for y in range(N) for x in range(N) if mods[y][x])
    return f'<svg viewBox="0 0 {N*cell} {N*cell}" shape-rendering="crispEdges" fill="#0B2240" aria-label="Sample QR code (not a real code)">{r}</svg>'
logo=base64.b64encode(open('../../Facets.Core/EmailTemplates/assets/facets-logo.png','rb').read()).decode()
cur=base64.b64encode(open('pass-current-live.png','rb').read()).decode()
sil='<svg viewBox="0 0 100 130" xmlns="http://www.w3.org/2000/svg"><rect width="100" height="130" fill="#dfe6f0"/><circle cx="50" cy="46" r="22" fill="#9fb0c6"/><path d="M8 130c3-34 22-48 42-48s39 14 42 48z" fill="#9fb0c6"/></svg>'
passes=[
 dict(cls='Visitor',color='#3369AF',name='NIMAL PERERA',sub='Colombo Gems (Pvt) Ltd',country='Sri Lanka',idl='NIC',idn='199512345678',day='05 JAN 2027',days='Valid 05, 06, 07 Jan 2027',ref='261206-780834',seed=3),
 dict(cls='Foreign Buyer',color='#1B7F5B',name='JANE SAMPLE-HARRINGTON',sub='Sample &amp; Co. Jewellers Ltd',country='United Kingdom',idl='PASSPORT',idn='SMPL123456',day='05 JAN 2027',days='Valid 05, 06, 07 Jan 2027',ref='261204-780835',seed=5),
 dict(cls='Organizer',color='#7A1B15',name='KAMAL DE SILVA',sub='Facets Organising Committee',country='Sri Lanka',idl='NIC',idn='198812345679',day='05 JAN 2027',days='Valid 05, 06, 07 Jan 2027',ref='261201-000112',seed=9),
]
def badge(p):
    return f'''<div class="badge" style="--band:{p['color']}">
  <div class="b-head"><img src="data:image/png;base64,{logo}" alt="FACETS SRI LANKA"><div class="b-day"><small>EVENT DAY</small><b>{p['day']}</b></div></div>
  <div class="b-mid">
    <div class="b-photo">{sil}</div>
    <div class="b-qr"><div class="qrbox">{qr(p['seed'])}</div><small>Scan at the gate</small></div>
  </div>
  <div class="b-name">{p['name']}</div>
  <div class="b-sub">{p['sub']}</div>
  <div class="b-meta"><div><small>COUNTRY</small><b>{p['country']}</b></div><div><small>{p['idl']}</small><b>{p['idn']}</b></div></div>
  <div class="b-band">{p['cls'].upper()}</div>
  <div class="b-foot"><span>{p['ref']}</span><span>{p['days']}</span></div>
</div>'''
html=f'''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Counter pass - proposed design (mockup)</title>
<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@600&family=Jost:wght@400;500;600&family=DM+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>
:root{{--navy:#0B2240;--blue:#3369AF;--text:#1c1c1c;--muted:#5e6b7d}}
*{{box-sizing:border-box}} body{{margin:0;background:#eef2f7;color:var(--text);font-family:'Jost',system-ui,sans-serif}}
.wrap{{max-width:1240px;margin:0 auto;padding:28px 24px 60px}} h1{{font-family:'Cormorant Garamond',Georgia,serif;font-size:34px;margin:0 0 6px}}
.lead{{color:var(--muted);max-width:820px;margin:0 0 22px;line-height:1.5}}
.cols{{display:grid;grid-template-columns:380px 1fr;gap:34px;align-items:start}}
.card{{background:#fff;border:1px solid rgba(28,40,60,.12);border-radius:12px;padding:20px 22px}} .card h2{{font-size:13px;letter-spacing:.18em;text-transform:uppercase;color:var(--blue);margin:0 0 10px;font-weight:500}}
.cur img{{width:100%;border:1px solid #bbb;display:block}} .cur ul,.notes ul{{margin:12px 0 0;padding-left:18px;font-size:14px;line-height:1.5}} .cur li{{color:#7a1b15}}
.row{{display:flex;gap:26px;flex-wrap:wrap}}
/* ---------- the badge: 92 x 140 mm, same physical size as today's pass ---------- */
.badge{{width:92mm;height:140mm;background:#fff;border:1px solid #c9d2df;border-radius:3mm;overflow:hidden;position:relative;display:flex;flex-direction:column;box-shadow:0 6px 18px rgba(11,34,64,.14);page-break-after:always}}
.b-head{{background:var(--navy);color:#fff;height:22mm;padding:0 6mm;display:flex;align-items:center;justify-content:space-between;border-bottom:1.2mm solid var(--band)}}
.b-head img{{height:11mm;width:auto}} .b-day{{text-align:right}} .b-day small{{display:block;font-size:6.5pt;letter-spacing:.2em;color:#56B4E9}} .b-day b{{font-size:11pt;font-weight:500;letter-spacing:.06em}}
.b-mid{{display:flex;gap:6mm;padding:6mm 6mm 2mm;align-items:flex-start}}
.b-photo{{width:30mm;height:39mm;border:.3mm solid #c9d2df;border-radius:1.5mm;overflow:hidden;flex:0 0 auto}} .b-photo svg{{width:100%;height:100%;display:block}}
.b-qr{{flex:1;text-align:center}} .qrbox{{background:#fff;padding:3mm;border:.3mm solid #c9d2df;border-radius:1.5mm;width:38mm;height:38mm;margin:0 auto}} .qrbox svg{{width:100%;height:100%;display:block}}
.b-qr small{{display:block;margin-top:1mm;font-size:6.5pt;letter-spacing:.12em;color:var(--muted);text-transform:uppercase}}
.b-name{{padding:3mm 6mm 0;font-family:'Cormorant Garamond',Georgia,serif;font-weight:600;font-size:21pt;line-height:1.05;color:var(--navy);min-height:16mm;display:flex;align-items:flex-end}}
.b-sub{{padding:1mm 6mm 0;font-size:9.5pt;color:var(--muted)}}
.b-meta{{display:flex;gap:6mm;padding:3.5mm 6mm 0}} .b-meta div{{flex:1}} .b-meta small{{display:block;font-size:6.5pt;letter-spacing:.16em;color:var(--muted)}} .b-meta b{{font-size:10pt;font-weight:500;font-family:'DM Mono','Courier New',monospace}}
.b-band{{margin-top:auto;background:var(--band);color:#fff;text-align:center;font-size:25pt;font-weight:600;letter-spacing:.08em;padding:3.2mm 2mm;line-height:1}}
.b-foot{{display:flex;justify-content:space-between;gap:3mm;padding:2mm 6mm;background:#f1f4f8;font-family:'DM Mono','Courier New',monospace;font-size:6.5pt;color:var(--muted)}}
.note-box{{margin-top:18px;border-left:4px solid var(--blue);background:rgba(51,105,175,.08);padding:12px 16px;border-radius:0 8px 8px 0;font-size:14px;line-height:1.5}}
@page{{size:92mm 140mm;margin:0}}
@media print{{body{{background:#fff}} .wrap>*:not(.print-only){{display:none}} .badge{{box-shadow:none;border:0;border-radius:0;margin:0}} .print-only{{display:block!important}}}}
@media(max-width:1000px){{.cols{{grid-template-columns:1fr}}}}
</style></head><body><div class="wrap">
<h1>Counter pass: current and proposed</h1>
<p class="lead">Left: the pass the counter prints today, taken from the live site (a real visitor). Right: the proposed design, same physical size (92 x 140 mm), shown for three pass types. The QR codes here are sample pictures, not real codes.</p>
<div class="cols">
 <div class="card cur"><h2>Today (live)</h2><img src="data:image/png;base64,{cur}" alt="Current printed pass">
  <ul><li><b>The QR is the wrong one:</b> it scans as <code>http://qr.net/iu2g</code> (a stock picture), not the visitor's pass</li><li>Photo cut off, QR touching the edge with no white border, date clipped</li><li>Tiny plain text, no labels, no logo, nothing readable from a distance</li><li>Printed as a low-resolution picture</li></ul></div>
 <div>
  <div class="row">{''.join(badge(p) for p in passes)}</div>
  <div class="note-box"><b>What the proposed pass carries:</b> the FACETS logo and event day, the photo, a large QR with a clear white border (the same signed gate QR as the email pass and the kiosk badge), the name in large type, company, country, NIC or passport, a colour band with the pass type (the colour comes from each pass category), the visitor reference and the days the pass is valid for. The long-name example shows two lines. Print: click your browser's Print on this page to preview each pass at true size.</div>
 </div>
</div>
</div></body></html>'''
open('pass-mockup.html','w',encoding='utf-8').write(html); print(len(html))
