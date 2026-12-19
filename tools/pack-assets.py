# Prépare les modèles 3D du jeu à partir des packs CC0 de Quaternius (dossier apps\podium-assets, hors du dépôt) :
#  - un .glb par sportif (corps, cheveux, yeux) avec des textures réduites en JPEG ;
#  - un .glb d'animations : seulement le squelette et les animations utiles, sans le mannequin.
# Les fichiers vont dans assets/ et sont mis dans index.js par tools/build.js.
#   python tools/pack-assets.py
import json, struct, io, os, sys
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, '..', '..', 'podium-assets')
OUT = os.path.join(HERE, '..', 'assets')
CH = os.path.join(SRC, 'ubc', 'Universal Base Characters[Standard]', 'Base Characters', 'Godot - UE')
ANIM = os.path.join(SRC, 'ual', 'Universal Animation Library[Standard]', 'Unreal-Godot', 'UAL1_Standard.glb')
KEEP_ANIMS = ['Idle_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Walk_Loop', 'Punch_Jab', 'Punch_Cross', 'Hit_Chest', 'Hit_Head', 'Death01',
              'Dance_Loop', 'Jump_Start', 'Jump_Loop', 'Jump_Land', 'Sword_Attack', 'Crouch_Idle_Loop', 'Roll', 'Spell_Simple_Shoot', 'Idle_Talking_Loop', 'Interact',
              'Swim_Fwd_Loop', 'Swim_Idle_Loop', 'Pistol_Aim_Neutral', 'Pistol_Aim_Up', 'Pistol_Shoot', 'Pistol_Idle_Loop', 'Sword_Idle', 'Push_Loop',
              'Crouch_Fwd_Loop', 'PickUp_Table', 'Spell_Simple_Enter', 'Spell_Simple_Idle_Loop']

def read_glb(p):
    d = open(p, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]
    j = json.loads(d[20:20 + n]); b = d[20 + n + 8:]
    return j, b

def write_glb(p, j, b):
    js = json.dumps(j, separators=(',', ':')).encode()
    js += b' ' * ((4 - len(js) % 4) % 4); b += b'\0' * ((4 - len(b) % 4) % 4)
    total = 12 + 8 + len(js) + 8 + len(b)
    with open(p, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total)); f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack('<II', len(b), 0x004E4942)); f.write(b)
    print(os.path.basename(p), round(total / 1e6, 2), 'Mo')

def img_bytes(path, size, kind):
    im = Image.open(path)
    im = im.convert('RGB') if kind != 'png' else im.convert('RGBA')
    if max(im.size) > size: im = im.resize((size, size * im.size[1] // im.size[0]), Image.LANCZOS)
    o = io.BytesIO()
    if kind == 'png': im.save(o, 'PNG', optimize=True); return o.getvalue(), 'image/png'
    im.save(o, 'JPEG', quality=kind, optimize=True); return o.getvalue(), 'image/jpeg'

# reconstruit un seul tampon avec les vues gardées (et les images données en octets)
def compact(j, bufs, keep_views, images=None):
    out = bytearray(); remap = {}
    for vi in sorted(keep_views):
        v = j['bufferViews'][vi]; data = bufs[v.get('buffer', 0)][v.get('byteOffset', 0): v.get('byteOffset', 0) + v['byteLength']]
        while len(out) % 4: out.append(0)
        nv = dict(v); nv['buffer'] = 0; nv['byteOffset'] = len(out); remap[vi] = nv; out += data
    views = []; idx = {}
    for vi in sorted(remap): idx[vi] = len(views); views.append(remap[vi])
    for a in j.get('accessors', []):
        if 'bufferView' in a: a['bufferView'] = idx[a['bufferView']]
    if images:
        for im, (data, mime) in zip(j['images'], images):
            while len(out) % 4: out.append(0)
            views.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': len(data)}); out += data
            im.pop('uri', None); im['bufferView'] = len(views) - 1; im['mimeType'] = mime
    j['bufferViews'] = views; j['buffers'] = [{'byteLength': len(out)}]
    return bytes(out)

def character(name, out, CH=CH):
    j = json.load(open(os.path.join(CH, name + '.gltf'), encoding='utf8'))
    bufs = [open(os.path.join(CH, b['uri']), 'rb').read() for b in j['buffers']]
    imgs = []
    for im in j['images']:
        u = im['uri']; p = os.path.join(CH, u)
        if not os.path.exists(p): p = os.path.join(CH, u.replace('_png.png', '.png'))
        low = u.lower()
        size = 256 if 'eye' in low else 1024
        imgs.append(img_bytes(p, size, 90 if 'normal' in low else 85))
    keep = set(range(len(j['bufferViews'])))
    b = compact(j, bufs, keep, imgs)
    write_glb(os.path.join(OUT, out), j, b)

def anims():
    j, b = read_glb(ANIM)
    j['animations'] = [a for a in j['animations'] if a['name'] in KEEP_ANIMS]
    missing = set(KEEP_ANIMS) - {a['name'] for a in j['animations']}
    if missing: sys.exit('animations absentes : ' + ', '.join(missing))
    # plus de mannequin : on garde le squelette (les nœuds) et les animations
    for n in j['nodes']: n.pop('mesh', None); n.pop('skin', None)
    for k in ('meshes', 'skins', 'materials', 'textures', 'images', 'samplers'): j.pop(k, None)
    used = set()
    acc_used = sorted({s[k] for a in j['animations'] for s in a['samplers'] for k in ('input', 'output')})
    newacc = []; amap = {}
    for ai in acc_used: amap[ai] = len(newacc); newacc.append(j['accessors'][ai]); used.add(j['accessors'][ai]['bufferView'])
    for a in j['animations']:
        for s in a['samplers']: s['input'] = amap[s['input']]; s['output'] = amap[s['output']]
    j['accessors'] = newacc
    out = compact(j, [b], used)
    write_glb(os.path.join(OUT, 'anims.glb'), j, out)

os.makedirs(OUT, exist_ok=True)
character('Superhero_Male_FullBody', 'homme.glb')
character('Superhero_Female_FullBody', 'femme.glb')
HAIR = os.path.join(SRC, 'ubc', 'Universal Base Characters[Standard]', 'Hairstyles', 'Origin at 0', 'glTF (Godot)')
for h in ['Hair_SimpleParted', 'Hair_Buzzed', 'Hair_Long', 'Hair_Beard', 'Eyebrows_Regular', 'Eyebrows_Female']: character(h, h.lower() + '.glb', HAIR)
anims()
