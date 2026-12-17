# Slide links

A pair in `:slide-links` contains a fresh link UUID and the route. Each ordered pair of distinct slides can occur once. The route shares a record with its incoming [transition](Transitions.md).

```lisp
("48b67dd6-ebc0-4d2e-84cc-f278f5b2f673"
 (:from "0208d8ea-c678-42de-96cc-bc080dc3ff48"
  :to "110ec3c2-6112-4fe7-88a1-47f3eb6698df"
  :automatic nil :delay 0 :duration 0.6 :ease "ease"
  :effect (:kind "push" :dir "l")))
```

| Field | Meaning |
| --- | --- |
| `:from :to` | Source and destination slide IDs. Travel from the source's last pose to the destination's first pose. |
| `:automatic :delay` | Default false and zero. Delay in seconds, 0–86400. |
| `:through-black :staged-fade` | Optional booleans for the transition's fade treatment |
| `:effect` | Optional effect record with required `:kind`, optional `:variant :dir :orient :spokes`. Spokes is an unsigned integer. |
| Transition fields | Duration, easing, curve, changes and morphs. A morph spans the two slides. Changes target incoming artwork. |

Kind and variant accept `push cover pull wipe split blinds checker comb randomBar dissolve random cut wheel strips diamond plus circle zoom wedge newsflash`. Preserve direction and orientation codes from the editor for the chosen variant. See [route defaults and numbering](../animation.md#slide-routes).
