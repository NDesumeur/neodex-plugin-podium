# Le public : de vraies personnes faites à partir des corps CC0 (homme.glb, femme.glb, cheveux), assises, en train d'applaudir et debout
# les bras levés, habillées (tissu lissé et gonflé par-dessus les muscles) et allégées pour être dessinées des milliers de fois.
# Sort assets/public.bin : un en-tête JSON (longueur sur 4 octets), puis les tampons de chaque personne.
#   python tools/public.py
import json, struct, os, heapq
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); AS = os.path.join(HERE, '..', 'assets')
UAL = os.path.join(HERE, '..', '..', 'podium-assets', 'ual', 'Universal Animation Library[Standard]', 'Unreal-Godot', 'UAL1_Standard.glb')
SKIN, SHIRT, PANTS, HAIR, SHOE, EYE, FORE = range(7)
CT = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32, 5120: np.int8, 5122: np.int16}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}

class Glb:
    def __init__(s, p):
        d = open(p, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; s.j = json.loads(d[20:20 + n]); s.b = d[28 + n:]
        s.N = s.j['nodes']; s.par = {c: i for i, x in enumerate(s.N) for c in x.get('children', [])}; s.name = {x.get('name'): i for i, x in enumerate(s.N)}
    def acc(s, i):
        a = s.j['accessors'][i]; v = s.j['bufferViews'][a['bufferView']]; t = np.dtype(CT[a['componentType']]); c = NC[a['type']]
        o = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride', t.itemsize * c)
        r = np.lib.stride_tricks.as_strided(np.frombuffer(s.b, np.uint8, (a['count'] - 1) * st + t.itemsize * c, o), (a['count'], t.itemsize * c), (st, 1)).copy().view(t).reshape(a['count'], c)
        return r / np.iinfo(t).max if a.get('normalized') else r

def trs(t, q, s):
    x, y, z, w = np.array(q) / np.linalg.norm(q); M = np.eye(4)
    M[:3, :3] = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * np.array(s)
    M[:3, 3] = t; return M

ual = Glb(UAL)
def clip(name, t):   # les valeurs de chaque os à l'instant t
    a = next(x for x in ual.j['animations'] if x['name'] == name); out = {}
    for c in a['channels']:
        sm = a['samplers'][c['sampler']]; T = ual.acc(sm['input'])[:, 0]; V = ual.acc(sm['output']); k = min(len(T) - 1, int(np.searchsorted(T, t)))
        out.setdefault(ual.N[c['target']['node']]['name'], {})[c['target']['path']] = V[k]
    return out

def globals_(g, pose):
    M = {}
    def go(i):
        n = g.N[i]; p = pose.get(n.get('name'), {}) if n.get('name') not in ('root', 'Armature') else {}
        L = trs(p.get('translation', n.get('translation', [0, 0, 0])), p.get('rotation', n.get('rotation', [0, 0, 0, 1])), n.get('scale', [1, 1, 1]))
        M[i] = (M[g.par[i]] if i in g.par else np.eye(4)) @ L
        for c in n.get('children', []): go(c)
    for i in range(len(g.N)):
        if i not in g.par: go(i)
    return M

def rot_to(u, v):
    u = u / np.linalg.norm(u); v = v / np.linalg.norm(v); c = u @ v; a = np.cross(u, v); K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c + 1e-9)
def turn(g, M, i, R):   # tourne l'os i (et tout ce qui en dépend) autour de son origine
    o = M[i][:3, 3].copy(); st = [i]
    while st:
        k = st.pop(); M[k][:3, :3] = R @ M[k][:3, :3]; M[k][:3, 3] = o + R @ (M[k][:3, 3] - o); st += g.N[k].get('children', [])
def arm(g, M, s, T, pole):
    a, b, c = (g.name[n + '_' + s] for n in ('upperarm', 'lowerarm', 'hand')); P = lambda i: M[i][:3, 3].copy()
    l1 = np.linalg.norm(P(b) - P(a)); l2 = np.linalg.norm(P(c) - P(b)); D = np.array(T) - P(a); d = min(np.linalg.norm(D), (l1 + l2) * 0.995); D /= np.linalg.norm(D)
    ca = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d); pp = np.array(pole, float); pp -= D * (pp @ D); pp /= np.linalg.norm(pp)
    E = P(a) + D * l1 * ca + pp * l1 * np.sqrt(max(0, 1 - ca * ca)); W = P(a) + D * d
    turn(g, M, a, rot_to(P(b) - P(a), E - P(a))); turn(g, M, b, rot_to(P(c) - P(b), W - P(b)))
    f = g.name['middle_01_' + s]; turn(g, M, c, rot_to(P(f) - P(c), (W - E) / np.linalg.norm(W - E)))   # la main dans l'axe du bras

def weld(P, F):
    _, idx, inv = np.unique(np.round(P, 5), axis=0, return_index=True, return_inverse=True); F = inv.ravel()[F]
    return idx, F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
def normals(P, F):
    n = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); N = np.zeros_like(P)
    for k in range(3): np.add.at(N, F[:, k], n)
    return N / np.maximum(1e-12, np.linalg.norm(N, axis=1))[:, None]

# allège un maillage : on replie l'arête qui abîme le moins la forme (dans toutes les poses à la fois) jusqu'à n sommets
def simplify(poses, F, n, weight):
    nv = len(poses[0]); Q = []
    for P in poses:
        c = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); a = np.linalg.norm(c, axis=1) + 1e-14; u = c / a[:, None]; p = np.concatenate([u, -(u * P[F[:, 0]]).sum(1)[:, None]], 1)
        q = np.einsum('ij,ik,i->ijk', p, p, a); S = np.zeros((nv, 4, 4))
        for k in range(3): np.add.at(S, F[:, k], q)
        Q.append(S)
    Q = np.stack(Q, 1) * weight[:, None, None, None]; H = np.ones((nv, len(poses), 4))
    for k, P in enumerate(poses): H[:, k, :3] = P
    tris = [set() for _ in range(nv)]; F = [list(f) for f in F]
    for i, f in enumerate(F):
        for v in f: tris[v].add(i)
    edges = {}
    for f in F:
        for a, b in ((0, 1), (1, 2), (2, 0)): e = (min(f[a], f[b]), max(f[a], f[b])); edges[e] = edges.get(e, 0) + 1
    border = np.zeros(nv, bool)
    for (a, b), c in edges.items():
        if c == 1: border[a] = border[b] = True
    ver = np.zeros(nv, int); alive = np.ones(nv, bool); heap = []
    def push(a, b):   # a disparaît dans b
        q = Q[a] + Q[b]; h = H[b]; c = float(np.einsum('pi,pij,pj->', h, q, h)) + 1e-7 * float(((H[a] - H[b]) ** 2).sum()) * weight[a]
        if border[a] and not border[b]: c += 1
        heapq.heappush(heap, (c, a, b, ver[a], ver[b]))
    for a, b in edges: push(a, b); push(b, a)
    left = len({v for f in F for v in f})
    while left > n and heap:
        c, a, b, va, vb = heapq.heappop(heap)
        if not (alive[a] and alive[b]) or va != ver[a] or vb != ver[b]: continue
        A = H[:, 0, :3]; bad = False
        for i in tris[a]:
            f = F[i]
            if b in f: continue
            g = [b if v == a else v for v in f]; n0 = np.cross(A[f[1]] - A[f[0]], A[f[2]] - A[f[0]]); n1 = np.cross(A[g[1]] - A[g[0]], A[g[2]] - A[g[0]])
            if n0 @ n1 < 0.2 * np.linalg.norm(n0) * np.linalg.norm(n1): bad = True; break
        if bad: continue
        for i in list(tris[a]):
            f = F[i]
            if b in f:
                for v in f: tris[v].discard(i)
            else: f[f.index(a)] = b; tris[b].add(i)
        alive[a] = False; tris[a].clear(); left -= 1; Q[b] += Q[a]; ver[b] += 1; border[b] |= border[a]
        for v in {v for i in tris[b] for v in F[i]} - {b}: push(v, b); push(b, v)
    keep = sorted({v for s in tris for i in s for v in F[i]}); m = {v: k for k, v in enumerate(keep)}; live = sorted({i for s in tris for i in s})
    return np.array(keep), np.array([[m[v] for v in F[i]] for i in live])

def shade(g, prim, idx):   # les ombres peintes dans la texture de peau (lèvres, yeux, nez), en clair ou foncé par rapport à la moyenne
    from PIL import Image; import io
    m = g.j['materials'][prim['material']]['pbrMetallicRoughness'].get('baseColorTexture')
    if not m: return np.ones(len(idx))
    v = g.j['bufferViews'][g.j['images'][g.j['textures'][m['index']]['source']]['bufferView']]; im = np.asarray(Image.open(io.BytesIO(g.b[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']])).convert('L'), float)
    uv = g.acc(prim['attributes']['TEXCOORD_0'])[idx] % 1; l = im[(uv[:, 1] * (im.shape[0] - 1)).astype(int), (uv[:, 0] * (im.shape[1] - 1)).astype(int)]
    return np.clip(l / np.median(l), 0.35, 1.3)

def person(sex, hairs, sit, up, out, sizes):
    g = Glb(os.path.join(AS, sex + '.glb')); rest = globals_(g, {}); sk = g.j['skins'][0]; IB = g.acc(sk['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)
    # les trois poses : assis, assis les mains jointes, debout les bras en l'air (cibles des poignets dans le repère de la personne, z devant)
    S = globals_(g, clip(*sit)); C = {k: v.copy() for k, v in S.items()}; ch = S[g.name['spine_03']][:3, 3]
    for s, x in (('l', 1), ('r', -1)): arm(g, C, s, ch + [x * 0.035, 0.02, 0.36], [x, -0.7, 0])
    U = globals_(g, clip('Idle_Loop', 0.5)); hd = U[g.name['Head']][:3, 3]
    for s, x, T in (('l', 1, up[0]), ('r', -1, up[1])):
        if T: arm(g, U, s, hd + np.array([x * T[0], T[1], T[2]]), [x, 0, -0.2])
    parts = []
    for n in g.N:
        if 'mesh' not in n: continue
        for p in g.j['meshes'][n['mesh']]['primitives']:
            mt = g.j['materials'][p['material']]['name'] if 'material' in p else ''
            P = g.acc(p['attributes']['POSITION']).astype(float); F = g.acc(p['indices']).reshape(-1, 3).astype(int); idx, F = weld(P, F); P = P[idx]
            J = g.acc(p['attributes']['JOINTS_0'])[idx].astype(int); Wt = g.acc(p['attributes']['WEIGHTS_0'])[idx].astype(float); Wt /= Wt.sum(1)[:, None]
            kind = 'body' if 'uperhero' in mt else 'eye' if 'ye' in mt and 'row' not in mt else 'brow'
            if kind == 'body':
                nm = [g.N[j]['name'] for j in sk['joints']]; top = P[:, 1].max(); Z = np.zeros(len(P), int)
                for v in range(len(P)):
                    b = nm[J[v, Wt[v].argmax()]]; h = P[v, 1] / top
                    Z[v] = SHOE if 'foot' in b or 'ball' in b else PANTS if 'calf' in b or 'thigh' in b or ('pelvis' in b and h < 0.53) else SHIRT if any(k in b for k in ('pelvis', 'spine', 'clavicle', 'upperarm')) or ('neck' in b and h < 0.84) else FORE if 'lowerarm' in b else SKIN
                sh = shade(g, p, idx)
                # le tissu : lissé (plus de muscles dessinés), puis écarté du corps
                e = np.unique(np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1), axis=0); deg = np.zeros(len(P)); np.add.at(deg, e[:, 0], 1); np.add.at(deg, e[:, 1], 1)
                k = np.isin(Z, (SHIRT, PANTS, SHOE)).astype(float)[:, None]
                for _ in range(14):
                    A = np.zeros_like(P); np.add.at(A, e[:, 0], P[e[:, 1]]); np.add.at(A, e[:, 1], P[e[:, 0]]); P = P + (A / deg[:, None] - P) * 0.6 * k
                P = P + normals(P, F) * np.array([0, 0.028, 0.02, 0, 0.016, 0, 0.012])[Z][:, None]
                w = np.where(Z == SKIN, np.where(P[:, 1] > 0.84 * top, 9, 0.25), 1.0); sh = np.where(Z == SKIN, sh, 1)
            elif kind == 'eye': Z = np.full(len(P), EYE); sh = np.ones(len(P)); w = np.ones(len(P)) * 0.3
            else: continue   # les sourcils d'origine ne servent pas (comme dans le jeu)
            skin = lambda M: np.einsum('vk,vkij,vj->vi', Wt, np.stack([M[j] @ IB[i] for i, j in enumerate(sk['joints'])])[J], np.c_[P, np.ones(len(P))])[:, :3]
            parts.append((kind, [skin(S), skin(C), skin(U)], F, Z, sh, w))
    # cheveux et sourcils : suivent l'os de la tête
    inv = np.linalg.inv(rest[g.name['Head']])
    for h in hairs:
        q = Glb(os.path.join(AS, h + '.glb')); R = globals_(q, {})
        for i, n in enumerate(q.N):
            if 'mesh' not in n: continue
            for p in q.j['meshes'][n['mesh']]['primitives']:
                P = q.acc(p['attributes']['POSITION']).astype(float); F = q.acc(p['indices']).reshape(-1, 3).astype(int); idx, F = weld(P, F); P = np.c_[P[idx], np.ones(len(idx))] @ R[i].T
                parts.append(('brow' if 'eyebrow' in h else 'hair', [(P @ (M[g.name['Head']] @ inv).T)[:, :3] for M in (S, C, U)], F, np.full(len(P), HAIR), np.ones(len(P)), np.ones(len(P))))
    low = [min(p[1][k][:, 1].min() for p in parts) for k in range(3)]; H = max(p[1][2][:, 1].max() for p in parts if p[0] == 'body') - low[2]   # les bras levés dépassent : taille prise sur la tête
    H = U[g.name['Head']][2 - 1, 3] + 0.22 - low[2]; sc = (1.76 if sex == 'homme' else 1.66) / H
    hip = [M[g.name['pelvis']][:3, 3] for M in (S, C, U)]
    for lod, sz in enumerate(sizes):
        V = [[], [], []]; NN = [[], [], []]; I = []; ZZ = []; SH = []; o = 0
        for kind, poses, F, Z, sh, w in parts:
            if not sz.get(kind): continue
            nor = [normals(p, F) for p in poses]; keep, f = simplify([poses[0], poses[2]], F, sz[kind], w)
            for k in range(3):
                q = (poses[k][keep] - [hip[k][0], low[k], hip[k][2]]) * sc + ([0, 0, 0.2] if k == 2 else [0, 0, 0]); V[k].append(q * [-1, 1, 1]); NN[k].append(nor[k][keep] * [-1, 1, 1])
            I.append(f[:, [0, 2, 1]] + o); ZZ.append(Z[keep]); SH.append(sh[keep]); o += len(keep)
        V = [np.concatenate(v) for v in V]; NN = [np.concatenate(v) for v in NN]; I = np.concatenate(I)
        out.append({'sex': sex, 'lod': lod, 'v': V, 'n': NN, 'i': I, 'z': np.concatenate(ZZ), 's': np.concatenate(SH)}); print(sex, hairs, 'niveau', lod, o, 'sommets', len(I), 'triangles, assis', round(V[0][:, 1].max(), 2), 'debout', round(V[2][:, 1].max(), 2), 'hanche', round(float((hip[0][1] - low[0]) * sc), 2))

SZ = [{'body': 760, 'eye': 24, 'brow': 24, 'hair': 130}, {'body': 250, 'hair': 45}]
L = []
person('homme', ['hair_simpleparted', 'eyebrows_regular'], ('Sitting_Idle_Loop', 0.4), ([0.3, 0.5, 0.05], [0.28, 0.48, 0.1]), L, SZ)
person('homme', ['hair_buzzed', 'hair_beard', 'eyebrows_regular'], ('Sitting_Talking_Loop', 0.8), (None, [0.22, 0.5, 0.12]), L, SZ)
person('homme', ['hair_buzzed', 'eyebrows_regular'], ('Sitting_Talking_Loop', 2.0), ([0.06, 0.42, 0.14], [0.06, 0.42, 0.14]), L, SZ)
person('femme', ['hair_long', 'eyebrows_female'], ('Sitting_Idle_Loop', 1.2), ([0.26, 0.48, 0.05], [0.3, 0.5, 0.0]), L, SZ)
person('femme', ['hair_long', 'eyebrows_female'], ('Sitting_Talking_Loop', 1.4), ([0.05, -0.12, 0.3], [0.05, -0.12, 0.3]), L, SZ)
person('femme', ['hair_simpleparted', 'eyebrows_female'], ('Sitting_Talking_Loop', 0.3), ([0.24, 0.5, 0.1], None), L, SZ)
head = []; blob = bytearray()
for m in L:
    h = {'sex': m['sex'], 'lod': m['lod'], 'nv': len(m['z']), 'ni': m['i'].size, 'at': len(blob)}
    for k in range(3): blob += np.round(m['v'][k] * 10000).astype('<i2').tobytes()
    blob += m['i'].astype('<u2').tobytes()
    for k in range(3): blob += np.round(m['n'][k] * 127).astype('i1').tobytes()
    blob += m['z'].astype('u1').tobytes() + np.round(m['s'] * 150).clip(0, 255).astype('u1').tobytes()
    blob += b'\0' * (-len(blob) % 4); head.append(h)
js = json.dumps(head, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
open(os.path.join(AS, 'public.bin'), 'wb').write(struct.pack('<I', len(js)) + js + blob); print('public.bin', round((len(js) + len(blob)) / 1024), 'Ko')
