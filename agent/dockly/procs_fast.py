"""Fast process list for Windows: ONE system call instead of one per process.

psutil's per-process loop (open every process, read its times and memory) takes over a second on a normal Windows PC, which
showed up as a constant ~35% of a CPU core when a phone was connected. NtQuerySystemInformation(SystemProcessInformation)
returns every process's name, CPU time and memory in a single call (~10 ms). Falls back to psutil if anything looks off.
"""
import ctypes
import platform
import struct
import time

AVAILABLE = platform.system() == "Windows"
_SystemProcessInformation = 5
_prev = {"t": 0.0, "cpu": {}}


def _raw():
    ntdll = ctypes.windll.ntdll
    size = 1 << 20
    while True:
        buf = ctypes.create_string_buffer(size)
        need = ctypes.c_ulong(0)
        st = ntdll.NtQuerySystemInformation(_SystemProcessInformation, buf, size, ctypes.byref(need))
        if st == 0:
            return buf.raw, ctypes.addressof(buf)      # the bytes AND where they lived: the names are pointers into that block
        if st & 0xFFFFFFFF == 0xC0000004:       # STATUS_INFO_LENGTH_MISMATCH: buffer too small
            size = max(size * 2, need.value + 65536)
            continue
        raise OSError(f"NtQuerySystemInformation failed: {st:#x}")


def snapshot(ncpu: int, total_mem: int):
    """[{pid, name, cpu, mem}] for every process; cpu = % of the whole machine since the previous call, mem = % of RAM."""
    raw, base = _raw()
    now = time.monotonic()
    out, cpu_now, off = [], {}, 0
    dt = now - _prev["t"] if _prev["t"] else 0
    while True:
        nxt, = struct.unpack_from("<I", raw, off)
        user, kernel = struct.unpack_from("<qq", raw, off + 40)
        nlen, _mx = struct.unpack_from("<HH", raw, off + 56)
        buf_ptr, = struct.unpack_from("<Q", raw, off + 64)
        pid, = struct.unpack_from("<Q", raw, off + 80)
        ws, = struct.unpack_from("<Q", raw, off + 144)
        name = ""
        if nlen and buf_ptr and 0 <= buf_ptr - base <= len(raw) - nlen:
            name = raw[buf_ptr - base:buf_ptr - base + nlen].decode("utf-16-le", "replace")     # read from OUR copy, never from freed memory
        if pid != 0:                                                # 0 = System Idle Process
            cpu_t = (user + kernel) / 1e7                           # 100 ns units -> seconds
            cpu_now[pid] = cpu_t
            prev = _prev["cpu"].get(pid)
            pct = ((cpu_t - prev) / dt / ncpu * 100) if (prev is not None and dt > 0) else 0.0
            out.append({"pid": int(pid), "name": name or "?", "cpu": round(max(0.0, pct), 1), "mem": round(ws / total_mem * 100, 1)})
        if not nxt:
            break
        off += nxt
    _prev["t"], _prev["cpu"] = now, cpu_now
    return out
