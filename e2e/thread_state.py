"""止まったとき、ページのプロセスのどの糸（スレッド）が計算を回していて、どれが待っているかを書く（#634）。

cdp_spy.py は「スクリプトの外で止まっている」までしか言えない。同じ止まりでも、描画の側が終わらない計算を回し続けて
いるのか（CPU を使い続ける）、何かを待ったまま動かないのか（CPU を使わない）で、次に調べる所がちがう。Linux の /proc を
読むだけで、ページには触らない。読めない所（ほかの OS など）では何も書かない。出すのは糸の名前・状態・使った時間だけ
（起動の引数やアドレスは出さない）。
"""
import glob, os, time

_TICK = os.sysconf("SC_CLK_TCK") if hasattr(os, "sysconf") else 100


def _read(path):
    try:
        with open(path, "rb") as f: return f.read().decode("utf-8", "replace")
    except OSError:
        return ""


def _stat(path):
    """(状態, 親, 使った CPU の秒)。名前に空白や括弧が入るので、最後の「)」から後ろを読む。"""
    s = _read(path)
    if ")" not in s: return None
    f = s[s.rindex(")") + 2:].split()
    return f[0], int(f[1]), (int(f[11]) + int(f[12])) / _TICK


def _children(root):
    """root から起きた、ページ（renderer）と描画（gpu-process）のプロセス。"""
    parent = {}
    for d in glob.glob("/proc/[0-9]*"):
        st = _stat(d + "/stat")
        if st: parent[int(d[6:])] = st[1]
    out = []
    for pid in sorted(parent):
        p = pid
        while p in parent and p != root: p = parent[p]
        if p != root: continue
        cmd = _read(f"/proc/{pid}/cmdline").replace("\0", " ")
        kind = next((k for k in ("renderer", "gpu-process") if f"--type={k}" in cmd), None)
        if kind: out.append((pid, kind))
    return out


def _threads(pid):
    out = {}
    for d in glob.glob(f"/proc/{pid}/task/[0-9]*"):
        st = _stat(d + "/stat")
        if st: out[int(d.rsplit("/", 1)[1])] = (_read(d + "/comm").strip(), st[0], st[2], _read(d + "/wchan").strip("\0\n "))
    return out


def report(say=print, seconds=5.0, root=None):
    """seconds のあいだに使った CPU を糸ごとに書く。1つ目（本線）と Compositor は、使っていなくても書く。"""
    procs = _children(root or os.getpid())
    before = {pid: _threads(pid) for pid, _ in procs}
    time.sleep(seconds)
    for pid, kind in procs:
        say(f"[thread] {kind}：{seconds:.0f}秒のあいだに使った CPU")
        for tid, (name, state, cpu, wait) in sorted(_threads(pid).items()):
            used = cpu - before[pid].get(tid, (0, 0, 0.0))[2]
            if used >= 0.05 or tid == pid or name == "Compositor":
                say(f"[thread]   {'本線' if tid == pid else name}：{used:.2f}秒（状態 {state}{'、待ち ' + wait if wait not in ('', '0') else ''}）")
