"""Coordinate frame of the UBC Main Mall site model (frame id "UBC-MM-LOCAL-2026").

Horizontal: NAD83 / UTM zone 10N (EPSG:26910) shifted by a fixed local origin, metres.
    x = easting  - E0   (grid east)
    y = northing - N0   (grid north)
Vertical: CGVD2013 orthometric height in metres (the vertical datum of NRCan HRDEM), no exaggeration.

Notes that matter for calculations
- Grid north is not true north. At the origin the meridian convergence is about -0.19 deg
  (grid north lies 0.19 deg WEST of true north); `CONVERGENCE_DEG` is computed, not assumed, and the
  sun-position code converts true azimuths to grid azimuths with it.
- UTM point scale factor at the origin is about 0.99960: a ground distance of 100.00 m measures
  99.96 m in the frame (4 cm per 100 m). Lengths and areas in the model are grid values; the factor is
  stored in the model so a consumer can convert.
- UBC publishes its GeoJSON as "WGS84 / EPSG:4326" and HRDEM is NAD83(CSRS) (EPSG:3979). pyproj applies
  no datum shift between WGS84 and NAD83 for EPSG:26910 (ballpark, < ~1.5 m real-world). The registration
  between the two sources is measured in build_site.py (roof mask vs building footprints) and recorded.
"""
import math
from pyproj import Transformer, Proj

FRAME_ID = "UBC-MM-LOCAL-2026"
EPSG_PROJECTED = 26910
E0, N0 = 481560.0, 5457000.0
VERTICAL_DATUM = "CGVD2013"

_fwd = Transformer.from_crs(4326, EPSG_PROJECTED, always_xy=True)
_inv = Transformer.from_crs(EPSG_PROJECTED, 4326, always_xy=True)
_fwd3979 = Transformer.from_crs(EPSG_PROJECTED, 3979, always_xy=True)
_inv3979 = Transformer.from_crs(3979, EPSG_PROJECTED, always_xy=True)


def to_local(lon, lat):
    e, n = _fwd.transform(lon, lat)
    return e - E0, n - N0


def to_lonlat(x, y):
    return _inv.transform(x + E0, y + N0)


def local_to_3979(x, y):
    return _fwd3979.transform(x + E0, y + N0)


def from_3979(X, Y):
    e, n = _inv3979.transform(X, Y)
    return e - E0, n - N0


ORIGIN_LON, ORIGIN_LAT = to_lonlat(0.0, 0.0)
_f = Proj(EPSG_PROJECTED).get_factors(ORIGIN_LON, ORIGIN_LAT)
CONVERGENCE_DEG = _f.meridian_convergence      # true azimuth of grid north (negative = west of true north)
SCALE_FACTOR = _f.meridional_scale


def true_to_grid_azimuth(az_true_deg):
    """Azimuth clockwise from true north -> azimuth clockwise from grid north (+y)."""
    return az_true_deg - CONVERGENCE_DEG


if __name__ == "__main__":
    print(FRAME_ID, "origin lon/lat", ORIGIN_LON, ORIGIN_LAT, "convergence", CONVERGENCE_DEG, "k", SCALE_FACTOR)
