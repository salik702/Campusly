# Campus mapping verification

This guide keeps map improvements evidence based. The current `data/campus.json` inventory contains 6 building records, 15 destinations, 19 walkway nodes, and 20 walkway edges. One destination and one node are marked verified; no building or walkway edge is currently verified. Eleven destinations have a graph node, but mapped does not mean surveyed.

## What to collect on campus

1. Confirm the campus boundary and every public entrance with campus staff.
2. Record each building footprint, entrance, floor count, and public facilities. Capture photos that show the entrance and enough surrounding context to match it on the map.
3. Walk each public route. Add nodes at entrances, intersections, turns, and landmarks. Add an edge for each continuous walkable segment.
4. Record ramps, stairs, indoor segments, restricted access, one-way paths, and step-free continuity separately.
5. For every edge with bends, add `pathCoordinates` in travel order from its `from` node to its `to` node. Coordinates use GeoJSON order: `[longitude, latitude]`. Do not trace through a building or estimate a shortcut.
6. Record the evidence source and an on-site note before changing a feature to `verified` in Admin.

## Admin workflow

- Use Admin's map and GPS capture to position nodes and destinations. GPS captures show the device accuracy; capture several readings and check them against a campus landmark before saving.
- For curved paths, enter the coordinate array in the Walkways editor or import a GeoJSON `LineString`. Keep its first and last points within 8 metres of the linked nodes; Admin validation reports endpoint and boundary mismatches.
- Keep `distanceMeters` empty when the drawn path geometry is authoritative. When only a measured length is available, enter that length and leave a note explaining how it was measured; the app scales route progress to the saved length but the map line remains schematic until surveyed geometry is added.
- Importing data is a draft operation. Review connectivity and validation warnings, then save only after checking the affected routes.
- Export GeoJSON and keep an independent copy before a large field-survey import.

## Evidence standards

- `verified`: confirmed on site or by a reliable primary campus source, with source details recorded.
- `estimated`: inferred from supplied photos or public imagery; useful for discovery but not survey-grade.
- `demonstration`: sample geometry or a placeholder; never treat as an operational route claim.
- `unverified`: no defensible position or facility details yet.

Do not infer room numbers, floors, accessible entrances, or opening hours from nearby locations. Keep these fields unknown until staff or a primary source confirms them.
