import sqlite3
import json
import time
import urllib.request
import urllib.parse
from pathlib import Path

base = Path(__file__).resolve().parent
output = base / "locations.json"

conn = sqlite3.connect(base / "ai-infrastructure.db")
conn.row_factory = sqlite3.Row

centers = conn.execute("""
    SELECT center_id, center_name, address, country
    FROM data_centers
    ORDER BY center_id
""").fetchall()

conn.close()

locations = {}

if output.exists() and output.stat().st_size:
    locations = json.loads(output.read_text())

cache = {
    r["query"]: r
    for r in locations.values()
    if r.get("query") and r.get("latitude") is not None
}

for i, center in enumerate(centers, 1):
    cid = str(center["center_id"])
    name = center["center_name"]
    address = (center["address"] or "").strip()
    country = center["country"] or ""

    if cid in locations:
        continue

    print(f"[{i}/{len(centers)}] {name}", flush=True)

    record = {
        "center_id": center["center_id"],
        "center_name": name,
        "address": address,
        "country": country,
        "latitude": None,
        "longitude": None,
        "accuracy": "unlocated",
        "verified": False
    }

    if address:
        query = f"{address}, {country}"
        record["query"] = query

        try:
            if query in cache:
                for key in ["latitude", "longitude", "accuracy",
                            "matched_address", "source"]:
                    record[key] = cache[query].get(key)
            else:
                params = urllib.parse.urlencode({
                    "q": query,
                    "format": "jsonv2",
                    "limit": 1,
                    "addressdetails": 1
                })

                request = urllib.request.Request(
                    "https://nominatim.openstreetmap.org/search?" + params,
                    headers={"User-Agent": "AILandRush-UALR-Portfolio/1.0"}
                )

                with urllib.request.urlopen(request, timeout=30) as response:
                    results = json.load(response)

                if results:
                    result = results[0]

                    record.update({
                        "latitude": float(result["lat"]),
                        "longitude": float(result["lon"]),
                        "accuracy": result.get("addresstype", "unknown"),
                        "matched_address": result.get("display_name"),
                        "source": "OpenStreetMap Nominatim"
                    })

                    cache[query] = record

                time.sleep(2)

        except Exception as error:
            print(f"Request failed: {error}")
            print("Progress saved. Stopping.")
            break

    locations[cid] = record

    output.write_text(
        json.dumps(locations, indent=2, ensure_ascii=False)
    )

    if record["latitude"] is not None:
        print(f"  Found: {record['latitude']}, {record['longitude']}")
    else:
        print("  Location unavailable")

mapped = sum(
    r["latitude"] is not None
    for r in locations.values()
)

print("\nGEOCODING SUMMARY")
print(f"Total facilities: {len(centers)}")
print(f"Coordinates found: {mapped}")
print(f"Remaining: {len(centers) - mapped}")
print("Results saved to locations.json")
