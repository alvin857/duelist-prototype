# Minimal IL2CPP v31 dumper: method addresses, field offsets and field types for selected classes.
import sys, struct, json, numpy as np
from elftools.elf.elffile import ELFFile
so, meta, outp = sys.argv[1], sys.argv[2], sys.argv[3]
raw = open(so, 'rb').read()
elf = ELFFile(open(so, 'rb'))
segs = [(s['p_vaddr'], s['p_offset'], s['p_filesz'], s['p_memsz']) for s in elf.iter_segments() if s['p_type'] == 'PT_LOAD']
top = max(v + m for v, o, f, m in segs)
mem = bytearray(top)
for v, o, f, m in segs: mem[v:v + f] = raw[o:o + f]
# Apply relocations (RELATIVE addends and absolute symbol relocs).
dynsym = elf.get_section_by_name('.dynsym')
for secname in ('.rela.dyn', '.rela.plt'):
    sec = elf.get_section_by_name(secname)
    data = raw[sec['sh_offset']:sec['sh_offset'] + sec['sh_size']]
    arr = np.frombuffer(data, dtype=np.uint64).reshape(-1, 3)
    for off, info, add in arr:
        t = int(info) & 0xffffffff
        if t == 1027: mem[int(off):int(off) + 8] = struct.pack('<Q', int(add))
        elif t in (257, 1025, 1026):
            sym = dynsym.get_symbol(int(info) >> 32)
            mem[int(off):int(off) + 8] = struct.pack('<Q', (sym['st_value'] + int(add)) & 0xffffffffffffffff)
u32 = lambda a: struct.unpack_from('<I', mem, a)[0]
i32 = lambda a: struct.unpack_from('<i', mem, a)[0]
u64 = lambda a: struct.unpack_from('<Q', mem, a)[0]
def cstr(a):
    e = mem.index(b'\0', a); return mem[a:e].decode('utf8', 'replace')

# --- metadata
d = open(meta, 'rb').read()
H = struct.unpack_from('<2I' + 'I' * 70, d, 0)
names = ['stringLiteral','stringLiteralData','string','events','properties','methods','paramDefVals','fieldDefVals','defValData','fieldMarshal','parameters','fields','genParams','genConstraints','genContainers','nested','interfaces','vtable','ifaceOffsets','typeDefs','images','assemblies']
sec = {n: (H[2 + 2 * i], H[3 + 2 * i]) for i, n in enumerate(names)}
so_ = sec['string'][0]
def s(i): e = d.index(b'\0', so_ + i); return d[so_ + i:e].decode('utf8', 'replace')
TD, MD = 88, 36
nTypes = sec['typeDefs'][1] // TD
images = [struct.unpack_from('<10i', d, sec['images'][0] + k * 40) for k in range(sec['images'][1] // 40)]
typedef = lambda t: struct.unpack_from('<16i8HII', d, sec['typeDefs'][0] + t * TD)
fieldDef = lambda f: struct.unpack_from('<3i', d, sec['fields'][0] + f * 12)
methodDef = lambda m: struct.unpack_from('<7i4H', d, sec['methods'][0] + m * MD)
print('types', nTypes, 'images', len(images), file=sys.stderr)

# --- find CodeGenModules by moduleName pointer
memv = memoryview(mem)
def find_ptr(target):
    pat = struct.pack('<Q', target); res = []; i = mem.find(pat)
    while i != -1:
        if i % 8 == 0: res.append(i)
        i = mem.find(pat, i + 1)
    return res
methodAddr = {}
for im in images:
    iname = s(im[0])
    sa = mem.find(iname.encode() + b'\0')
    while sa != -1 and mem[sa - 1] != 0: sa = mem.find(iname.encode() + b'\0', sa + 1)
    mods = [p for p in find_ptr(sa) if 0 < u32(p + 8) < 200000] if sa != -1 else []
    if not mods: print('no module for', iname, file=sys.stderr); continue
    m = mods[0]; cnt = u32(m + 8); ptrs = u64(m + 16)
    for t in range(im[2], im[2] + im[3]):
        td = typedef(t); tname = s(td[0]); ns = s(td[1])
        for k in range(td[16]):
            md = methodDef(td[9] + k)
            rid = md[6] & 0xffffff
            if 1 <= rid <= cnt:
                a = u64(ptrs + (rid - 1) * 8)
                if a: methodAddr.setdefault(a, f"{iname[:-4]}::{(ns + '.') if ns else ''}{tname}.{s(md[0])}")
print('methods mapped', len(methodAddr), file=sys.stderr)

# --- find MetadataRegistration: fieldOffsetsCount (+80) == typeDefinitionsSizesCount (+96) == nTypes
cand = []
pat = struct.pack('<q', nTypes)
i = mem.find(pat)
while i != -1:
    if i % 8 == 0 and u64(i + 16) == nTypes: cand.append(i - 80)
    i = mem.find(pat, i + 1)
print('metareg candidates', [hex(c) for c in cand], file=sys.stderr)
mr = cand[0]
typesCount, typesPtr = u64(mr + 48), u64(mr + 56)
fieldOffsetsPtr = u64(mr + 88)
def il2type(idx):
    p = u64(typesPtr + idx * 8); data = u64(p); bits = u32(p + 8)
    t = (bits >> 16) & 0xff
    return t, data
TYPE = {1:'void',2:'bool',3:'char',4:'i1',5:'u1',6:'i2',7:'u2',8:'int',9:'uint',10:'long',11:'ulong',12:'float',13:'double',14:'string',15:'ptr',17:'valuetype',18:'class',19:'var',20:'array',21:'generic',24:'intptr',28:'object',29:'array[]',30:'mvar'}
def tname_of(idx):
    t, data = il2type(idx)
    if t in (17, 18) and data < nTypes: return s(typedef(data)[0])
    if t == 29:
        et, ed = struct.unpack_from('<QI', mem, data)[0], 0
        try:
            inner = u64(data); bits = u32(data + 8); it = (bits >> 16) & 0xff
            if it in (17, 18): return s(typedef(u64(data))[0]) + '[]'
            return TYPE.get(it, str(it)) + '[]'
        except Exception: return 'array[]'
    if t == 21: return 'generic'
    return TYPE.get(t, str(t))
want = set(sys.argv[4].split(','))
classes = {}
for im in images:
    if s(im[0]) != 'Assembly-CSharp.dll': continue
    for t in range(im[2], im[2] + im[3]):
        td = typedef(t); nm = s(td[0])
        if nm not in want: continue
        offs = u64(fieldOffsetsPtr + t * 8)
        fl = []
        for k in range(td[18]):
            fd = fieldDef(td[8] + k)
            off = i32(offs + k * 4) if offs else -1
            fl.append({'name': s(fd[0]), 'off': off, 'type': tname_of(fd[1])})
        ms = []
        for k in range(td[16]):
            md = methodDef(td[9] + k)
            ms.append(s(md[0]))
        parent = td[4]
        classes[nm] = {'fields': fl, 'parent': tname_of(parent) if parent >= 0 else None}
json.dump({'methods': {hex(k): v for k, v in methodAddr.items()}, 'classes': classes}, open(outp, 'w'), indent=1)
