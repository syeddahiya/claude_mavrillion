# Milestone 3B: geography and adaptations

The scene is an interpretation of real UTA geography, compressed into one side-scrolling drive.
Sources were public UTA pages (parking, the Festival of Ideas event page, the SEIR building
page and press material) and public architecture write-ups. No maps or photographs were copied.

## What is real

| Feature | Real-world basis |
|---|---|
| Start in Lot 49 | Lot 49 sits between Cooper Street, Mitchell Street and Doug Russell Road |
| First landmark: SEIR | Science and Engineering Innovation and Research building, 655 W. Mitchell St. Two wings flank a five-storey glass Great Hall; glass and aluminium curtainwall on a local limestone base; tall portico columns (ZGF Architects with Carbonado) |
| Pedestrian bridge | A steps-only bridge links Lot 49 to the back of SEIR |
| Life Science Building | Linked to SEIR by a two-storey glass bridge |
| Residence hall | Interpretation of Kalpana Chawla Hall (901 S. Oak St.) in the College Park District direction |
| Arena | College Park Center as a distant silhouette |
| Mitchell Street | Runs between the lot and the buildings, with light traffic |

## Adaptations (artistic, deliberate)

- **Viewing direction.** The camera looks north while the car drives east, so the buildings
  stand behind the far stall row.
- **Order.** Lot entrance and sign, then SEIR with the bridge, the Life Science Building, the
  residence hall around 280 m, and the arena near the end (world anchors in `SCENERY`,
  `lib/scene/world.ts`). Real distances are compressed; the order is kept coherent but the
  spacing is not to scale.
- **Mitchell Street** is compressed to a narrow band.
- **The bridge** is drawn in perspective, crossing from the lot's back curb toward SEIR's
  rear door. Its real span and number of flights are simplified.
- **The pond, ducks and turtles** are artistic additions on the lawn between the street and the
  buildings. UTA has campus wildlife, but there is no pond at this location.
- **Lot layout.** One long aisle with stall rows on both sides, islands every 14 stalls, and a
  shaded premium front row at the end. The real lot is a grid of several aisles.
- **Signs** use our own lettering ("Lot 49", "Student parking", "P"); no UTA logos or marks.
- **Buildings** are stylized interpretations, not architectural reproductions.

## Not yet placed (Stage C)

The full landmark sequence past the residence hall (and any further buildings the user wants)
is Stage C work, pending approval.
