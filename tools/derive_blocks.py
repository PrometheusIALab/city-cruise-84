"""Derive playable block contours from the projected road graph. No external input."""
from collections import defaultdict
from pathlib import Path
from math import atan2
import json, sys

def blocks(data):
    pts=data['nodes']
    rings=defaultdict(set)
    for road in data['roads']:
        for a,b in zip(road['nodes'],road['nodes'][1:]):
            if a!=b and pts[a]!=pts[b]:
                rings[a].add(b);rings[b].add(a)
    ordered={u:sorted(vs,key=lambda v:atan2(pts[v][1]-pts[u][1],pts[v][0]-pts[u][0])) for u,vs in rings.items()}
    indices={u:{v:i for i,v in enumerate(vs)} for u,vs in ordered.items()}
    seen=set()
    faces=[]
    for u0,vs in ordered.items():
        for v0 in vs:
            if (u0,v0) in seen:continue
            face=[];u,v=u0,v0
            while (u,v) not in seen:
                seen.add((u,v));face.append(u)
                u,v=v,ordered[v][(indices[v][u]-1)%len(ordered[v])]
            if (u,v)!=(u0,v0) or len(set(face))<3:continue
            xy=[pts[i] for i in face]
            area=sum(x*y2-x2*y for (x,y),(x2,y2) in zip(xy,xy[1:]+xy[:1]))/2
            # Positive orientation is the interior with screen y pointing south.
            # Drop median strips and degenerate faces, not artificial parcels.
            if 280<area<140000:faces.append(face)
    return faces

if __name__=='__main__':
    inp,out=map(Path,sys.argv[1:3])
    raw=inp.read_text(encoding='utf-8').strip()
    if raw.startswith('window.TUCUMAN_MAP='):raw=raw.removeprefix('window.TUCUMAN_MAP=').removesuffix(';')
    d=json.loads(raw)
    d['blocks']=blocks(d)
    d['stats']['derivedBlocks']=len(d['blocks'])
    encoded=json.dumps(d,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')
    out.write_text(encoded+'\n',encoding='utf-8')
    print(json.dumps(d['stats'],ensure_ascii=False))
