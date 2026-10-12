import sys, struct
from elftools.elf.elffile import ELFFile
so = sys.argv[1]
raw = open(so, 'rb').read(); elf = ELFFile(open(so, 'rb'))
segs = [(s['p_vaddr'], s['p_offset'], s['p_filesz']) for s in elf.iter_segments() if s['p_type'] == 'PT_LOAD']
def fo(v):
    for va, off, sz in segs:
        if va <= v < va + sz: return v - va + off
for a in sys.argv[2:]:
    v = int(a, 16)
    print(a, 'f32', struct.unpack_from('<f', raw, fo(v))[0], 'f64', struct.unpack_from('<d', raw, fo(v))[0])
