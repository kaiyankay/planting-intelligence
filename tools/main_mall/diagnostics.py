"""Gate A plan diagnostic: a check drawing of the canonical model (not the interactive UI).

    .venv/bin/python tools/main_mall/diagnostics.py

Reads data/main-mall/site.json, terrain.bin, sun.bin and writes docs/main-mall/qa/gateA-*.png
"""
import json, os, sys
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from shapely.geometry import shape

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
D = os.path.join(ROOT, "data", "main-mall"); Q = os.path.join(ROOT, "docs", "main-mall", "qa")


def main():
    os.makedirs(Q, exist_ok=True)
    m = json.load(open(os.path.join(D, "site.json")))
    ax_ = m["georef"]["mallAxis"]; ox, oy = ax_["origin"]; dx, dy = ax_["dir"]

    def uv(c):
        c = np.asarray(c, float); x = c[:, 0] - ox; y = c[:, 1] - oy
        return x * dx + y * dy, -x * dy + y * dx

    def fill(ax, gjs, **k):
        g = shape(gjs)
        for p in ([g] if g.geom_type == "Polygon" else g.geoms):
            u, v = uv(p.exterior.coords); ax.fill(u, v, **k)
            for h in p.interiors:
                u, v = uv(h.coords); ax.fill(u, v, fc="white", ec=k.get("ec"), lw=k.get("lw", .3))

    def line(ax, gjs, **k):
        g = shape(gjs)
        for p in ([g] if g.geom_type == "Polygon" else g.geoms):
            u, v = uv(p.exterior.coords); ax.plot(u, v, **k)

    L = m["layers"]
    fig, ax = plt.subplots(figsize=(24, 17))
    for r in L["hardscape"]:
        fill(ax, r["geometry"], fc={"Pedestrian": "#ededed", "Driveway": "#d9d9d9", "Concrete": "#e4e4e4"}.get(r["type"], "#ccc"), ec="#888", lw=.4)
    for r in L["softscape"]:
        fill(ax, r["geometry"], fc={"Lawn": "#e3f0d6", "PlantingBed": "#b9d7a6"}.get(r["type"], "#fcd"), ec="#5a7a4a", lw=.4)
    for r in L["candidatePlantable"]:
        fill(ax, r["geometry"], fc="#9ad27a", ec="#2d6a1e", lw=1.2, alpha=.75)
        c = shape(r["geometry"]).representative_point(); u, v = uv([[c.x, c.y]]); ax.text(u[0], v[0], f"{r['id']}\n{r['areaM2']:.0f} m²", ha="center", va="center", fontsize=8)
    for c in m["terrain"]["contours"]["lines"]:
        u, v = uv(c["coordinates"]); ax.plot(u, v, color="#a67c52", lw=.9 if c["index"] else .35, alpha=.8)
        if c["index"] and len(u) > 30:
            ax.text(u[len(u) // 2], v[len(u) // 2], f"{c['z']:.0f}", fontsize=6, color="#7a5230")
    for b in L["buildings"]:
        for p in b["parts"]:
            fill(ax, p["geometry"], fc="#c9ccd6", ec="#555", lw=.5, alpha=.9)
            c = shape(p["geometry"]).representative_point(); u, v = uv([[c.x, c.y]])
            if True:
                ax.text(u[0], v[0], f"{p['heightM']:.0f}", fontsize=6, ha="center", color="#223")
        line(ax, b["geometry"], color="k", lw=1.0)
        c = shape(b["geometry"]).intersection(shape(m["georef"]["contextExtent"]["geometry"])).representative_point(); u, v = uv([[c.x, c.y]])
        ax.text(u[0], v[0] + 4, f"{b['name']}\nUBC H {b['ubcHeightM']} · model {b['heightM']['value']}", fontsize=7, ha="center", color="#003", weight="bold")
    for f in L["fixedElements"]:
        g = f["geometry"]
        if g["type"] == "Point":
            u, v = uv([g["coordinates"]]); mk = {"fireHydrant": ("r", "P"), "electricalOutlet": ("#e69500", "s"), "bollard": ("k", ".")}[f["kind"]]
            ax.plot(u, v, mk[1], color=mk[0], ms=7 if f["kind"] != "bollard" else 3)
            if f["kind"] == "fireHydrant":
                ax.text(u[0] + 1.5, v[0], f["id"].split(".")[-1], fontsize=7, color="r")
        else:
            fill(ax, g, fc="#9fdcf5" if f["kind"] == "waterFeature" else "#ddd", ec="#1668a8", lw=1)
    for t in L["existingTrees"]:
        u, v = uv([t["geometry"]["coordinates"]]); r = t["crownRadiusM"]["value"]; st = t["crownRadiusM"]["evidence"]["status"]
        if not t["present"]:
            ax.plot(u, v, "x", color="#999", ms=4); continue
        if r:
            ax.add_patch(plt.Circle((u[0], v[0]), r, fc="none", ec="#2e7d32" if st == "measured" else "#c77700", lw=.6, ls="-" if st == "measured" else "--"))
        ax.plot(u, v, ".", color="#1b5e20" if t["leafHabit"]["value"] == "deciduous" else "#004d40", ms=3)
    for s in m["sections"]:
        line(ax, s["geometry"], color="#d0021b", lw=1.6)
        c = shape(s["geometry"]).centroid; u, v = uv([[c.x, c.y]]); ax.text(u[0], v[0] + 8.5, f"{s['name']} · official {s['official']['lengthM']} × {s['official']['widthM']} m", color="#d0021b", fontsize=9, ha="center")
    line(ax, m["georef"]["contextExtent"]["geometry"], color="#333", lw=1.2, ls="--")
    cu = m["georef"]["contextExtent"]["uv"]
    ax.set_aspect("equal"); ax.set_xlim(cu[0] - 5, cu[2] + 5); ax.set_ylim(cu[1] - 5, cu[3] + 5)
    ax.set_xticks(range(int(cu[0]), int(cu[2]) + 1, 10)); ax.set_yticks(range(int(cu[1]) - int(cu[1]) % 10, int(cu[3]) + 1, 10)); ax.grid(True, lw=.2); ax.tick_params(labelsize=7)
    ax.set_xlabel("u, metres along Main Mall from the Agricultural Road centre line"); ax.set_ylabel("v, metres across (towards Chemistry +)")
    ax.set_title("UBC Main Mall Sections 3-5 · Gate A plan diagnostic (canonical model in mall-axis coordinates)\n"
                 "red = official event-area perimeters (PDF), green = candidate plantable (GIS lawn minus obstacles), brown = contours 0.25 m (index 1 m), "
                 "numbers on roofs = roof-zone height from LiDAR 2016, circles = crown radius (solid measured, dashed proxy)", fontsize=10)
    fig.savefig(os.path.join(Q, "gateA-plan-diagnostic.png"), dpi=100, bbox_inches="tight"); plt.close(fig)

    # sun planes
    S = m["environment"]["sunExposure"]; lat = S["storage"]["lattice"]; nu, nv = lat["nu"], lat["nv"]
    raw = np.fromfile(os.path.join(D, "sun.bin"), np.uint8).reshape(-1, nv, nu).astype(float); raw[raw == 255] = np.nan; raw /= 10
    fig, axs = plt.subplots(4, 3, figsize=(24, 22))
    ext = [lat["u0"], lat["u0"] + nu * lat["cellM"], lat["v0"], lat["v0"] + nv * lat["cellM"]]
    for i, d in enumerate(S["days"]):
        for j, v in enumerate(["buildingsOnly", "seasonal", "allCanopy"]):
            a = axs[i, j]; im = a.imshow(raw[d["planes"][v]], origin="lower", extent=ext, cmap="YlOrBr", vmin=0, vmax=d["windowHours"])
            for r in L["candidatePlantable"]:
                line(a, r["geometry"], color="#1b5e20", lw=.8)
            a.set_title(f"{d['id']} {d['date']} · {v} · window {d['windowHours']} h ({d['windowLocalStandardTime'][0]}-{d['windowLocalStandardTime'][1]} PST)", fontsize=9)
            fig.colorbar(im, ax=a, fraction=.03, label="h direct sun")
    fig.suptitle("Potential direct-sun hours (clear sky, geometry only) · grey = under a building", y=.995)
    fig.tight_layout(); fig.savefig(os.path.join(Q, "gateA-sun-diagnostic.png"), dpi=60); plt.close(fig)
    print("written", os.listdir(Q))


if __name__ == "__main__":
    main()
