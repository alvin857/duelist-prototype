import sys, json, struct, bisect, re
from capstone import Cs, CS_ARCH_ARM64, CS_MODE_ARM
from elftools.elf.elffile import ELFFile
so, mapf = sys.argv[1], sys.argv[2]
targets = sys.argv[3].split(',')   # Class.Method names
cls = sys.argv[4]                  # class for field-offset annotation of x0/this
j = json.load(open(mapf))
addr2name = {int(k, 16): v for k, v in j['methods'].items()}
starts = sorted(addr2name)
raw = open(so, 'rb').read()
elf = ELFFile(open(so, 'rb'))
segs = [(s['p_vaddr'], s['p_offset'], s['p_filesz']) for s in elf.iter_segments() if s['p_type'] == 'PT_LOAD']
def fo(v):
    for va, off, sz in segs:
        if va <= v < va + sz: return v - va + off
fields = {f['off']: f['name'] for f in j['classes'].get(cls, {}).get('fields', [])}
md = Cs(CS_ARCH_ARM64, CS_MODE_ARM)
for t in targets:
    addr = next(a for a, n in addr2name.items() if n.endswith('::' + t))
    end = starts[bisect.bisect_right(starts, addr)]
    end = min(end, addr + 0x1200)
    code = raw[fo(addr):fo(addr) + (end - addr)]
    print(f'\n===== {t} @ {addr:#x} ({(end - addr) // 4} insns)')
    for ins in md.disasm(code, addr):
        note = ''
        if ins.mnemonic in ('bl', 'b') and ins.op_str.startswith('#'):
            tgt = int(ins.op_str[1:], 16)
            note = addr2name.get(tgt, '')
            if not note and ins.mnemonic == 'b' and addr <= tgt < end: note = ''
        m = re.search(r'\[x(\d+), #(0x[0-9a-f]+)\]', ins.op_str)
        if m and int(m.group(2), 16) in fields: note += f' ({fields[int(m.group(2), 16)]}?)'
        if ins.mnemonic == 'fmov' and '#' in ins.op_str: pass
        print(f'{ins.address:#x}: {ins.mnemonic:6} {ins.op_str:40} {note}')
