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

Kind accepts `fade morph push cover pull wipe split blinds checker comb randomBar dissolve random cut wheel strips diamond plus circle zoom wedge flash newsflash`. A random transition stores its chosen variant from the same list except Fade and Morph. Use `:dir` with `l r u d` for Push and Wipe. Cover and Pull also support `lu ru ld rd`. Strips uses those diagonals. Split and Zoom use `in out`. Split takes `:orient` of `horz vert`. Blinds, Checkerboard, Comb and Random bars use `horz vert` in `:dir`. Wheel takes `:spokes` (1–64 in the editor). For Random, these fields apply to the saved variant. Changing the variant clears its previous direction, orientation and spoke count. PPTX writes the concrete effect when these settings are present because the native Random transition has no direction, orientation or spoke controls.

The transition menu defaults to `:ease "quadratic"` for Push, `:ease "glide"` for Morph and `:ease "linear"` for other timed effects except a direct Fade. A direct Fade uses `:ease "bezier"` with `:curve (0.3642 0 0.6358 1)`. Cut has zero duration unless it passes through black.

Fade blends the two complete slides, including transparent backgrounds and gradients. With `:through-black t`, the outgoing slide fades to solid black before the incoming slide appears.

With `:staged-fade t`, Morph moves linked objects through the layer stack as they travel. If one rises three layers while another drops one and they start one layer apart, they switch order a quarter of the way through the eased motion.

Morph pairs matching pictures independently of the speed curve. Older links with `:ease "morph"` are rewritten on first open as `:effect (:kind "morph")` and `:ease "glide"`. Choosing a whole-slide effect keeps existing pairs for the next time you choose Morph. See [route defaults and numbering](../animation.md#slide-routes).
