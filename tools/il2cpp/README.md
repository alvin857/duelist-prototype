# IL2CPP helpers

These scripts recovered the movement code documented in `docs/physics-decompiled.md`. They read
`libil2cpp.so` (from `config.arm64_v8a.apk`) and `global-metadata.dat` (from the base APK,
`assets/bin/Data/Managed/Metadata/`). They need Python 3 with `pyelftools`, `capstone` and `numpy`.

- `dump.py SO META OUT.json Class1,Class2`: maps every method to its address (CodeGenModules)
  and dumps field offsets and types for the listed classes (MetadataRegistration).
- `dis.py SO OUT.json Class.Method[,..] Class`: disassembles methods, labelling calls with their
  method names and memory accesses with field names.
- `xref_field.py SO OUT.json 0xOFF1,0xOFF2`: lists game-script methods that access all the given
  field offsets.
- `rdconst.py SO 0xADDR ...`: reads float constants from `.rodata`.
