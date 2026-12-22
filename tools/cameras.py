"""Pack a SpeedCams.world global CSV without place names, ODbL 1.0."""
import sys,csv,gzip,json,collections
with open(sys.argv[1],encoding="utf-8-sig") as src:
    records=[]
    for r in csv.DictReader(src):
        y,x=float(r['latitude']),float(r['longitude'])
        assert -85.05<=y<=85.05 and -180<=x<=180
        k=['fixed','red_light','average'].index(r['type'])
        records.append([y,x,k,int(r['id']),r['maxspeed'] or '',r['unit'],r['country_code']])
records.sort()
assert len(set(i[3] for i in records))==len(records)
print(collections.Counter(i[2] for i in records),len(set(i[6] for i in records if not i[2])))
open(sys.argv[2],'wb').write(gzip.compress(json.dumps(records,separators=(',',':')).encode(),mtime=0))
