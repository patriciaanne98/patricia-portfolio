import json
from pathlib import Path

base = Path(__file__).resolve().parent
file = base / "locations.json"
locations = json.loads(file.read_text())

backup = base / "locations-backup.json"

if not backup.exists():
    backup.write_text(
        json.dumps(locations, indent=2, ensure_ascii=False)
    )

international = {
    6: (1.42, 103.63, "Iskandar Puteri, Malaysia"),
    8: (1.54, 103.72, "Kempas, Malaysia"),
    18: (1.73, 103.59, "Sedenak, Malaysia"),
    39: (1.66, 103.60, "Kulai, Malaysia"),
    47: (51.70, -0.04, "Cheshunt, United Kingdom"),
    48: (41.03, 113.12, "Ulanqab, China"),
    56: (1.05, 104.03, "Batam, Indonesia"),
    58: (40.38, 111.82, "Horinger, China"),
    64: (31.33, 118.38, "Wuhu, China"),
    65: (58.31, 7.83, "Ovrebo, Norway"),
    66: (60.63, 25.32, "Mantsala, Finland"),
    67: (41.03, 113.12, "Ulanqab, China"),
    68: (-37.81, 144.96, "Melbourne, Australia"),
    72: (48.59, 2.19, "Bruyeres-le-Chatel, France"),
    74: (41.15, 114.70, "Zhangbei, China"),
    75: (37.96, -8.87, "Sines, Portugal"),
    77: (64.00, -22.56, "Reykjanesbaer, Iceland"),
    84: (60.49, 15.43, "Borlange, Sweden"),
    90: (68.55, 17.56, "Bjerkvik, Norway"),
    96: (24.45, 54.38, "Abu Dhabi, UAE")
}

updated = 0

for center_id, (lat, lon, locality) in international.items():

    key = str(center_id)

    if key not in locations:
        continue

    record = locations[key]

    if record.get("latitude") is not None and center_id != 72:
        continue

    record.update({
        "latitude": lat,
        "longitude": lon,
        "accuracy": "approximate_locality",
        "matched_address": locality,
        "source": "Manually assigned approximate locality",
        "verified": False
    })

    updated += 1
    print(f"Updated: {record['center_name']}")

file.write_text(
    json.dumps(locations, indent=2, ensure_ascii=False)
)

mapped = sum(
    record.get("latitude") is not None
    and record.get("longitude") is not None
    for record in locations.values()
)

print("\nGEOGRAPHIC COVERAGE")
print("----------------------------")
print(f"Total facilities: {len(locations)}")
print(f"Locations updated: {updated}")
print(f"Mapped facilities: {mapped}")
print(f"Remaining: {len(locations) - mapped}")
print("Updated locations.json")
print("Original backup preserved.")
