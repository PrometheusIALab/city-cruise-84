#!/usr/bin/env python3
"""Bake OSM data into a local City Cruise map. Python 3; optional osmium for .pbf.
Use --help for example. No network access at runtime or in this tool."""
import argparse
import collections
import hashlib
import json
import math
from pathlib import Path
import unicodedata
import xml.etree.ElementTree as ET

ROAD = {'primary','secondary','tertiary','residential','living_street','unclassified',
        'primary_link','secondary_link','tertiary_link','trunk','trunk_link'}
GREEN = {'park','garden','recreation_ground'}
STREET_BOUNDARIES = (
    ('mitre',), ('sarmiento',), ('avellaneda','saenz pena'), ('roca',), ('alem',)
)

def key(s):
    return ''.join(x for x in unicodedata.normalize('NFD', s.casefold()) if unicodedata.category(x) != 'Mn')

def ingest(path):
    if path.suffix == '.pbf':
        try:
            import osmium
        except ImportError:
            raise SystemExit('Para PBF: python -m pip install osmium, o usá una exportación XML/JSON de OSM.')
        class Handler(osmium.SimpleHandler):
            def __init__(self):
                super().__init__()
                self.nodes, self.ways = {}, []
            def node(self, n):
                if n.location.valid():
                    self.nodes[n.id] = (n.lon,n.lat)
            def way(self, w):
                t = dict(w.tags)
                if useful(t):
                    self.ways.append((w.id, [n.ref for n in w.nodes], t))
        handler = Handler()
        handler.apply_file(str(path))
        header = osmium.io.Reader(str(path))
        date = header.header().get('osmosis_replication_timestamp')
        header.close()
        return handler.nodes, handler.ways, date
    if path.suffix == '.json':
        data = json.loads(path.read_text(encoding='utf-8'))
        nodes = {e['id']: (e['lon'],e['lat']) for e in data['elements'] if e['type']=='node'}
        ways = [(e['id'], e['nodes'],e.get('tags',{})) for e in data['elements'] if e['type']=='way' and useful(e.get('tags',{}))]
        return nodes, ways, data.get('osm3s',{}).get('timestamp_osm_base','')
    root = ET.parse(path).getroot()
    nodes = {int(e.attrib['id']):(float(e.attrib['lon']),float(e.attrib['lat'])) for e in root.findall('node')}
    ways = [(int(e.attrib['id']),[int(n.attrib['ref']) for n in e.findall('nd')],{t.attrib['k']:t.attrib['v'] for t in e.findall('tag')}) for e in root.findall('way')]
    meta = root.find('meta')
    return nodes, [w for w in ways if useful(w[2])], '' if meta is None else meta.attrib.get('osm_base','')

def drive(tags):
    return (tags.get('highway') in ROAD and tags.get('area') != 'yes' and
            tags.get('motor_vehicle', tags.get('vehicle',tags.get('access'))) not in {'private','no','agricultural','forestry'})

def green(tags):
    return tags.get('leisure') in GREEN or tags.get('landuse') in GREEN or tags.get('place') == 'square'

def useful(tags):
    return drive(tags) or green(tags)

def area(points):
    return sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(points,points[1:]+points[:1]))/2

def clip_segment(a,b,box):
    x,y = a
    dx,dy = b[0]-x,b[1]-y
    enter,leave = 0,1
    for start,direction,mn,mx in [(x,dx,box[0],box[2]),(y,dy,box[1],box[3])]:
        if abs(direction)<1e-10:
            if not mn<=start<=mx: return None
            continue
        s,t=sorted(((mn-start)/direction,(mx-start)/direction))
        enter,leave=max(enter,s),min(leave,t)
        if enter>=leave: return None
    return enter,leave

def clip_polygon(points,box):
    for axis,bound,sign in [(0,box[0],1),(0,box[2],-1),(1,box[1],1),(1,box[3],-1)]:
        new=[]
        if not points: break
        for a,b in zip(points[-1:]+points[:-1],points):
            ai,bi=(a[axis]-bound)*sign>=0,(b[axis]-bound)*sign>=0
            if ai != bi:
                f=(bound-a[axis])/(b[axis]-a[axis])
                new.append(tuple(a[i]+f*(b[i]-a[i]) for i in (0,1)))
            if bi: new.append(b)
        points=new
    return points

def inside_poly(p,polygon):
    return all((b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0])>=-0.000001 for a,b in zip(polygon,polygon[1:]+polygon[:1]))

def clip_convex(a,b,polygon):
    enter,leave=0,1
    for c,d in zip(polygon,polygon[1:]+polygon[:1]):
        ca=(d[0]-c[0])*(a[1]-c[1])-(d[1]-c[1])*(a[0]-c[0])
        cb=(d[0]-c[0])*(b[1]-c[1])-(d[1]-c[1])*(b[0]-c[0])
        if ca<0 and cb<0: return None
        if ca>=0 and cb>=0: continue
        t = ca/(ca-cb)
        if ca<0: enter=max(enter,t)
        else: leave=min(leave,t)
        if enter>=leave: return None
    return enter,leave

def fit(nodes, ways, args):
    west,south,east,north=args.bbox
    sx=111195*math.cos(math.radians((north+south)/2))
    sy=111195
    move=lambda p: ((p[0]-west)*sx,(north-p[1])*sy)
    coords={i:move(p) for i,p in nodes.items() if west-.015<=p[0]<=east+.015 and south-.015<=p[1]<=north+.015}
    out_nodes,index,roads,parks,park_names=[],{},[],[],[]
    bounds=(0,0,(east-west)*sx,(north-south)*sy)
    edge = [move(tuple(p)) for p in json.loads(args.perimeter)] if args.perimeter else None
    if edge:
        if len(edge)<3 or any(not bounds[0]<=p[0]<=bounds[2] or not bounds[1]<=p[1]<=bounds[3] for p in edge):
            raise SystemExit('El polígono debe tener al menos tres puntos dentro del bbox.')
        if area(edge)<0: edge.reverse()
        if any(not inside_poly(p,edge) for p in edge): raise SystemExit('El recorte debe ser convexo.')
    N=lambda p: [round(v,1) for v in p]
    def use(identity,p):
        if identity not in index:
            index[identity]=len(out_nodes); out_nodes.append(N(p))
        return index[identity]
    for wid, ids,t in sorted(ways):
        name=t.get('name','')
        if green(t) and len(ids)>3 and ids[0]==ids[-1] and all(i in coords for i in ids):
            ring=clip_polygon([coords[i] for i in ids[:-1]], bounds)
            if edge and not all(inside_poly(p,edge) for p in ring):
                ring=[]
            if len(ring)>=3 and abs(area(ring))>=20:
                parks.append([N(p) for p in ring])
                park_names.append(name)
        if not drive(t): continue
        direction=t.get('oneway:motor_vehicle',t.get('oneway',''))
        one=-1 if direction in {'-1','reverse'} else 1 if direction in {'yes','1','true'} or (not direction and t.get('junction') in {'roundabout'}) else 0
        road={'name':name,'kind':t['highway'],'oneway':one,'osmId':wid}
        def accept(ids):
            if len(ids)>=2: roads.append({**road,'nodes':ids})
        run=[]
        for j,(a,b) in enumerate(zip(ids,ids[1:])):
            if a not in coords or b not in coords or a==b: 
                accept(run); run=[]; continue
            p,q = coords[a],coords[b]
            if math.dist(p,q)<.16: continue
            lim=clip_convex(p,q,edge) if edge else clip_segment(p,q,bounds)
            if lim is None:
                accept(run);run=[];continue
            f,g=lim
            interpolate=lambda z: (p[0]+z*(q[0]-p[0]),p[1]+z*(q[1]-p[1]))
            if math.dist(interpolate(f),interpolate(g))<.16: continue
            i,k=use(a if f<=1e-10 else (wid,j,'in'),interpolate(f)),use(b if g>=1-1e-10 else (wid,j,'out'),interpolate(g))
            if not run or run[-1]!=i:
                accept(run); run=[i]
            run.append(k)
        accept(run)
    count=len(roads)
    min_roads=1 if args.allow_small else 100
    if count<min_roads: raise SystemExit(f'Recorte inválido o incompleto: {count} trazas.')
    adj=collections.defaultdict(set)
    for w in roads:
        for a,b in zip(w['nodes'],w['nodes'][1:]): adj[a].add(b);adj[b].add(a)
    pending=set(adj)
    components=[]
    while pending:
        todo=[pending.pop()]; size=0
        while todo:
            size+=1
            for b in adj[todo.pop()] & pending:
                pending.remove(b); todo.append(b)
        components.append(size)
    names={key(r['name']) for r in roads}
    omitted=[alts for alts in STREET_BOUNDARIES if not any('avenida' in n and any(s in n for s in alts) for n in names)]
    if omitted and not args.allow_small: raise SystemExit(f'Faltan avenidas del perímetro: {omitted}; revisar bbox / datos.')
    if not args.allow_small and max(components)/len(out_nodes)<.85: raise SystemExit('Red vial incompleta: menos del 85 % de nodos en la componente principal.')
    stats={'roadParts':count,'nodeCount':len(out_nodes),'namedRoads':len({r['name'] for r in roads if r['name']}),'junctions':sum(len(v)>=3 for v in adj.values()),'oneWayParts':sum(bool(r['oneway']) for r in roads),'parks':len(parks),'largestComponent':max(components)}
    return {'schema':1,'bounds':N(bounds),'boundary':[N(v) for v in edge] if edge else None,'nodes':out_nodes,'roads':roads,'parks':parks,'parkNames':park_names,'attribution':'© OpenStreetMap contributors','license':'ODbL-1.0','source':{'url':args.source,'boundingBoxWgs84':args.bbox,'perimeterWgs84':json.loads(args.perimeter) if args.perimeter else None},'stats':stats}

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('input',type=Path)
    p.add_argument('output',type=Path)
    p.add_argument('--source',required=True)
    p.add_argument('--as-of',help='Fecha de fuente si no está en el archivo')
    p.add_argument('--bbox',type=float,nargs=4,metavar=('OESTE','SUR','ESTE','NORTE'),required=True)
    p.add_argument('--perimeter',help='Polígono convexo opcional JSON [[lon,lat], ...]; no repetir punto final.')
    p.add_argument('--allow-small',action='store_true',help='Solo para datos ficticios de tests.')
    args=p.parse_args()
    data,nets,stamp=ingest(args.input)
    scene=fit(data,nets,args)
    scene['source'].update({'date':args.as_of or stamp or None,'inputSha256':hashlib.sha256(args.input.read_bytes()).hexdigest()})
    encoded=json.dumps(scene,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')
    args.output.write_text('window.TUCUMAN_MAP='+encoded+';\n',encoding='utf-8')
    print(json.dumps(scene['stats'],ensure_ascii=False))
if __name__=='__main__': main()
