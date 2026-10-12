import sys, json, bisect, re
from capstone import Cs, CS_ARCH_ARM64, CS_MODE_ARM
from elftools.elf.elffile import ELFFile
so, mapf = sys.argv[1], sys.argv[2]
offs = [int(x, 16) for x in sys.argv[3].split(',')]
j = json.load(open(mapf))
a2n = {int(k, 16): v for k, v in j['methods'].items()}
starts = sorted(a2n)
raw = open(so, 'rb').read(); elf = ELFFile(open(so, 'rb'))
segs = [(s['p_vaddr'], s['p_offset'], s['p_filesz']) for s in elf.iter_segments() if s['p_type'] == 'PT_LOAD']
fo = lambda v: next(v - va + o for va, o, sz in segs if va <= v < va + sz)
md = Cs(CS_ARCH_ARM64, CS_MODE_ARM)
pat = re.compile(r'\[x\d+, #(0x[0-9a-f]+)\]')
hits = {}
for i, a in enumerate(starts):
    n = a2n[a]
    if not n.startswith('Assembly-CSharp::'): continue
    end = starts[i + 1] if i + 1 < len(starts) else a + 4
    size = min(end - a, 0x4000)
    found = set()
    for ins in md.disasm(raw[fo(a):fo(a) + size], a):
        if ins.mnemonic.startswith(('ldr', 'str', 'ldur', 'stur')):
            m = pat.search(ins.op_str)
            if m and int(m.group(1), 16) in offs: found.add(int(m.group(1), 16))
    if len(found) == len(offs): hits[n] = sorted(found)
for k in sorted(hits): print(k)
