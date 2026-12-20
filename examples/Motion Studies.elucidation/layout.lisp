;;; layout.lisp --- Elucidate layout  -*- mode: lisp; coding: utf-8 -*-
;;; Commentary:
;; One data-only property list. :entries is an association list keyed by Org ID.
;; Each pair contains a case-sensitive ID string and a geometry property list.
;; slides.org defines existence, type, parent and order. Unused entries are pruned.
;; Slide positions are absolute. Child positions are relative to their slide.
;; Colors use #RRGGBB or #00000000 for transparent. Path anchors and tangents are fractions of object size.
;; Text typography accepts :bullet and :bullet-gap. Open paths accept :start-cap and :end-cap.
;; :layout controls a Frame. :sizing describes a child. Insets use top, right, bottom, left.
;;; Data:
(:version 2
  :viewport (:x 54.0 :y 105.0 :zoom 0.488)
  :entries (("02c26e32-a50c-4211-bfa5-780d398980d3"
      (:x 88.0 :y 84.0 :width 34.0 :height 34.0
        :style (:fill "#3E7CB1" :stroke "#0D1821" :stroke-width 0.0)))
    ("032d5e28-08f0-4b4a-ba88-89f13afd7a8e"
      (:x 0.0 :y 0.0 :width 1920.0 :height 1080.0 :background "#A0EEC0"))
    ("04e5c89c-3b26-4cb2-aae7-f84bdc3f5b98"
      (:x 74.0 :y 238.0 :width 940.0 :height 735.0
        :style (:fill "#0D1821" :stroke "#0D1821" :stroke-width 0.0
          :typography (:align "left" :casing "normal" :face "bold" :font "Helvetica Neue" :letter-spacing -7.0 :line-height 90.0 :size 168.0 :vertical "middle"))))
    ("06b49712-9726-475e-875a-8fa9f95097c9"
      (:x 1156.0 :y 351.0 :width 510.0 :height 510.0
        :style (:fill "#0D1821" :stroke "#0D1821" :stroke-width 0.0)))
    ("08f39d4b-eb95-47bf-87e8-a62fc75f2ea8"
      (:x 1482.0 :y 439.2728620515838 :width 32.0 :height 333.4542758968324
        :style (:fill "#3E7CB1" :radius 16.0 :stroke "#0D1821" :stroke-width 0.0)))
    ("10ecc48b-514b-4775-a883-d679e3543ce1"
      (:x 1050.0 :y 391.0 :width 32.0 :height 430.0
        :style (:fill "#3E7CB1" :radius 16.0 :stroke "#0D1821" :stroke-width 0.0)))
    ("17049907-1767-4d08-a858-b7704dcaa360"
      (:x 1222.0 :y 417.0 :width 378.0 :height 378.0
        :style (:fill "#0D1821" :stroke "#0D1821" :stroke-width 0.0)))
    ("202e3464-bf8e-4edb-a9a5-7f833639e491"
      (:x 89.0 :y 920.0 :width 860.0 :height 88.0
        :style (:fill "#A0EEC0" :stroke "#0D1821" :stroke-width 0.0
          :typography (:align "left" :casing "normal" :face "regular" :font "Helvetica Neue" :letter-spacing -1.6 :line-height 90.0 :size 47.0 :vertical "middle"))))
    ("20ba93fe-d871-4a19-811e-71a49c461cec"
      (:x 1770.0 :y 427.7447072665615 :width 32.0 :height 356.51058546687705
        :style (:fill "#3E7CB1" :radius 16.0 :stroke "#0D1821" :stroke-width 0.0)))
    ("2a283496-4941-41cb-8eea-9d9e3c1b7d6b"
      (:x 1430.0 :y 68.0 :width 410.0 :height 65.0
        :style (:fill "#A0EEC0" :stroke "#0D1821" :stroke-width 0.0
          :typography (:align "right" :casing "normal" :face "bold" :font "Helvetica Neue" :letter-spacing -1.2 :line-height 90.0 :size 41.0 :vertical "middle"))))
    ("2b00bc26-553e-4bb8-857c-89ed409247ca"
      (:x 1319.0 :y 516.0 :width 182.0 :height 182.0
        :style (:fill "#B9314F" :stroke "#0D1821" :stroke-width 0.0)))
    ("326a492f-1986-45a2-94f6-bdf75c6fbab4"
      (:x 2720.0 :y 0.0 :width 1920.0 :height 1080.0 :background "#0D1821"))
    ("3553a126-dd4b-414a-b234-7fc1342fb9bb"
      (:x 1578.0 :y 303.3388243784377 :width 32.0 :height 605.3223512431246
        :style (:fill "#3E7CB1" :radius 16.0 :stroke "#0D1821" :stroke-width 0.0)))
    ("3d5c38ec-7336-4fa3-8118-19eeb88b41d5"
      (:x 1321.0 :y 516.0 :width 180.0 :height 180.0
        :style (:fill "#A0EEC0" :stroke "#0D1821" :stroke-width 0.0)))
    ("3f8de434-d18e-45c6-8538-58193e0e0118"
      (:x 1523.0 :y 568.0 :width 76.0 :height 76.0
        :style (:fill "#F1FFFA" :stroke "#0D1821" :stroke-width 0.0)))
    ("4202c6c5-66fa-4ab9-a564-e99d211d95be"
      (:x 74.0 :y 238.0 :width 940.0 :height 735.0
        :style (:fill "#0D1821" :stroke "#0D1821" :stroke-width 0.0
          :typography (:align "left" :casing "normal" :face "bold" :font "Helvetica Neue" :letter-spacing -9.0 :line-height 90.0 :size 236.0 :vertical "middle"))))
    ("47c4d7c4-9cdd-4b5e-a3ee-4d70e0a0e60d"
      (:x 1024.0 :y 219.0 :width 774.0 :height 774.0
        :style (:fill "#0D1821" :stroke "#0D1821" :stroke-width 0.0)))
    ("4ce96e59-6feb-4a99-9501-8af25800c8d3"
      (:x 1005.0 :y 200.0 :width 812.0 :height 812.0
        :style (:fill "#B9314F" :stroke "#F1FFFA" :stroke-width 6.0)))
    ("4e41eba7-8af8-4f3d-82b1-7050c1b5ed4e"
      (:x 1338.0 :y 470.09310830615703 :width 32.0 :height 271.81378338768593
        :style (:fill "#3E7CB1" :radius 16.0 :stroke "#0D1821" :stroke-width 0.0)))
    ("5145687d-71e0-46fa-9ceb-9e7245647eb1"
      (:x 1354.0 :y 549.0 :width 114.0 :height 114.0
        :style (:fill "#0D1821" :stroke "#0D1821" :stroke-width 0.0)))
    ("557d1dc7-95b8-4fb9-85b1-7118c179a94f"
      (:x 89.0 :y 920.0 :width 860.0 :height 88.0
        :style (:fill "#F1FFFA" :stroke "#0D1821" :stroke-width 0.0
          :typography (:align "left" :casing "normal" :face "regular" :font "Helvetica Neue" :letter-spacing -1.6 :line-height 90.0 :size 47.0 :vertical "middle"))))
    ("5e1dfbec-3f04-4c21-b0c1-6522447c91bb"
      (:x 1430.0 :y 68.0 :width 410.0 :height 65.0
        :style (:fill "#F1FFFA" :stroke "#0D1821" :stroke-width 0.0
          :typography (:align "right" :casing "normal" :face "bold" :font "Helvetica Neue" :letter-spacing -1.2 :line-height 90.0 :size 41.0 :vertical "middle"))))
    ("6519c26d-0985-4fa0-a113-b70348bf734d"
      (:x 88.0 :y 84.0 :width 34.0 :height 34.0
        :style (:fill "#B9314F" :stroke "#0D1821" :stroke-width 0.0)))
    ("666a1ad2-9ff3-4569-987e-1bc92efdbc7c"
      (:x 1368.0 :y 285.0 :width 86.0 :height 86.0
        :style (:fill "#F1FFFA" :stroke "#0D1821" :stroke-width 0.0)))
    ("66c1b72c-d540-49ba-94b7-6a6005570ef0"
      (:x 8160.0 :y 0.0 :width 1920.0 :height 1080.0 :background "#F1FFFA"))
    ("6bbc2677-b2de-4d46-8335-1146471fdc39"
      (:x 5440.0 :y 0.0 :width 1920.0 :height 1080.0 :background "#B9314F"))
    ("6cddbfff-3df9-4f65-b477-8dbfed528780"
      (:x 1290.0 :y 403.4424404709625 :width 32.0 :height 405.11511905807504
        :style (:fill "#3E7CB1" :radius 16.0 :stroke "#0D1821" :stroke-width 0.0)))
    ("6d48d352-b2d7-4a6d-9b46-5ae95fdb9f66"
      (:x 1434.0 :y 492.5972854078176 :width 32.0 :height 226.80542918436478
        :style (:fill "#3E7CB1" :radius 16.0 :stroke "#0D1821" :stroke-width 0.0)))
    ("706db007-bc22-447a-9322-c5a8456762da"
      (:x 1430.0 :y 68.0 :width 410.0 :height 65.0
        :style (:fill "#0D1821" :stroke "#0D1821" :stroke-width 0.0
          :typography (:align "right" :casing "normal" :face "bold" :font "Helvetica Neue" :letter-spacing -1.2 :line-height 90.0 :size 41.0 :vertical "middle"))))
    ("7c2e3e48-feca-41ef-8d24-46339f5898d7"
      (:x 142.0 :y 68.0 :width 640.0 :height 65.0
        :style (:fill "#A0EEC0" :stroke "#0D1821" :stroke-width 0.0
          :typography (:align "left" :casing "normal" :face "bold" :font "Helvetica Neue" :letter-spacing -1.2 :line-height 90.0 :size 41.0 :vertical "middle"))))
    ("7eac768d-7066-4af3-8952-a67c286eb17e"
      (:x 89.0 :y 920.0 :width 860.0 :height 88.0
        :style (:fill "#0D1821" :stroke "#0D1821" :stroke-width 0.0
          :typography (:align "left" :casing "normal" :face "regular" :font "Helvetica Neue" :letter-spacing -1.6 :line-height 90.0 :size 47.0 :vertical "middle"))))
    ("80e39bf2-3261-4ba8-9398-0c5fa28260ec"
      (:x 1530.0 :y 366.2612013699012 :width 32.0 :height 479.47759726019757
        :style (:fill "#3E7CB1" :radius 16.0 :stroke "#0D1821" :stroke-width 0.0)))
    ("84eb89fe-8444-4902-9e6f-a89cfa3adfc9"
      (:x 1362.0 :y 226.0 :width 96.0 :height 261.0
        :style (:effect "repeat" :fill "#0D1821" :radius 48.0 :repeat-count 16.0 :repeat-x 50.0 :repeat-y 146.0 :stroke "#0D1821" :stroke-width 0.0)))
    ("9585d8c1-8be4-4e23-824e-faf930a012fd"
      (:x 1430.0 :y 68.0 :width 410.0 :height 65.0
        :style (:fill "#0D1821" :stroke "#0D1821" :stroke-width 0.0
          :typography (:align "right" :casing "normal" :face "bold" :font "Helvetica Neue" :letter-spacing -1.2 :line-height 90.0 :size 41.0 :vertical "middle"))))
    ("963eaf87-51a1-47c6-bede-778f7d23ea1d"
      (:x 1626.0 :y 276.1675152819204 :width 32.0 :height 659.6649694361593
        :style (:fill "#B9314F" :radius 16.0 :stroke "#0D1821" :stroke-width 0.0)))
    ("9a8bd0c7-1c1a-4df3-acf4-5cb598f73304"
      (:x 89.0 :y 920.0 :width 860.0 :height 88.0
        :style (:fill "#0D1821" :stroke "#0D1821" :stroke-width 0.0
          :typography (:align "left" :casing "normal" :face "regular" :font "Helvetica Neue" :letter-spacing -1.6 :line-height 90.0 :size 47.0 :vertical "middle"))))
    ("9ae6bf3c-3a25-465b-aeae-3db5e0a71d4b"
      (:x 1123.0 :y 318.0 :width 576.0 :height 576.0
        :style (:fill "#A0EEC0" :stroke "#0D1821" :stroke-width 0.0)))
    ("9f3af1af-ca9f-4601-b795-b430871b603c"
      (:x 1261.0 :y 456.0 :width 300.0 :height 300.0
        :style (:fill "#B9314F" :stroke "#F1FFFA" :stroke-width 6.0)))
    ("a38b37e0-4426-4070-ab90-97468482758f"
      (:x 74.0 :y 238.0 :width 940.0 :height 735.0
        :style (:fill "#F1FFFA" :stroke "#0D1821" :stroke-width 0.0
          :typography (:align "left" :casing "normal" :face "bold" :font "Helvetica Neue" :letter-spacing -7.0 :line-height 90.0 :size 168.0 :vertical "middle"))))
    ("a39670cb-92da-4b8e-b9e0-6d35a004ea81"
      (:x 1057.0 :y 252.0 :width 708.0 :height 708.0
        :style (:fill "#A0EEC0" :stroke "#0D1821" :stroke-width 0.0)))
    ("a6bfa1fb-158e-43c7-bd43-d01c5a5e90da"
      (:x 991.0 :y 186.0 :width 840.0 :height 840.0
        :style (:fill "#A0EEC0" :stroke "#0D1821" :stroke-width 0.0)))
    ("a99542b5-844f-444a-8652-be23fe6b6fb6"
      (:x 1242.0 :y 331.7173422405316 :width 32.0 :height 548.5653155189368
        :style (:fill "#3E7CB1" :radius 16.0 :stroke "#0D1821" :stroke-width 0.0)))
    ("ac7fd267-7407-4825-9200-da5cc1e48810"
      (:x 1255.0 :y 450.0 :width 312.0 :height 312.0
        :style (:fill "#A0EEC0" :stroke "#0D1821" :stroke-width 0.0)))
    ("ae4538e8-08e7-4eb4-9ad8-3732426113d3"
      (:x 1133.0 :y 328.0 :width 556.0 :height 556.0
        :style (:fill "#B9314F" :stroke "#F1FFFA" :stroke-width 6.0)))
    ("b758dfb0-4a1b-45fb-9fa5-27d812bb35ae"
      (:x 142.0 :y 68.0 :width 640.0 :height 65.0
        :style (:fill "#F1FFFA" :stroke "#0D1821" :stroke-width 0.0
          :typography (:align "left" :casing "normal" :face "bold" :font "Helvetica Neue" :letter-spacing -1.2 :line-height 90.0 :size 41.0 :vertical "middle"))))
    ("be2ce0cb-214a-43f2-8dd7-c14e76fe0649"
      (:x 1090.0 :y 285.0 :width 642.0 :height 642.0
        :style (:fill "#0D1821" :stroke "#0D1821" :stroke-width 0.0)))
    ("bf22b02f-5487-4ee6-ac31-2e683598eb14"
      (:x 1722.0 :y 354.30368832982447 :width 32.0 :height 503.392623340351
        :style (:fill "#3E7CB1" :radius 16.0 :stroke "#0D1821" :stroke-width 0.0)))
    ("c7e781d4-0d2f-4c82-b5d4-aad6751ba1b3"
      (:x 142.0 :y 68.0 :width 640.0 :height 65.0
        :style (:fill "#0D1821" :stroke "#0D1821" :stroke-width 0.0
          :typography (:align "left" :casing "normal" :face "bold" :font "Helvetica Neue" :letter-spacing -1.2 :line-height 90.0 :size 41.0 :vertical "middle"))))
    ("d0fbc9ee-bd82-4f3b-a8c9-ee5a75994588"
      (:x 88.0 :y 155.0 :width 1752.0 :height 3.0
        :style (:fill "#0D1821" :stroke "#0D1821" :stroke-width 0.0)))
    ("d1b8bb45-0d25-4642-b162-6d11bf75956b"
      (:x 1346.0 :y 541.0 :width 130.0 :height 130.0
        :style (:fill "#0D1821" :stroke "#0D1821" :stroke-width 0.0)))
    ("d24ec722-de18-4021-9cd5-3e47a68f9871"
      (:x 88.0 :y 84.0 :width 34.0 :height 34.0
        :style (:fill "#0D1821" :stroke "#0D1821" :stroke-width 0.0)))
    ("d46a76ae-4eb3-45ca-917d-f2bafdf7559b"
      (:x 945.0 :y 546.0 :width 120.0 :height 120.0
        :style (:fill "#F1FFFA" :stroke "#0D1821" :stroke-width 0.0)))
    ("d74cc491-7cf2-4c44-ae1d-974c20115c9b"
      (:x 142.0 :y 68.0 :width 640.0 :height 65.0
        :style (:fill "#0D1821" :stroke "#0D1821" :stroke-width 0.0
          :typography (:align "left" :casing "normal" :face "bold" :font "Helvetica Neue" :letter-spacing -1.2 :line-height 90.0 :size 41.0 :vertical "middle"))))
    ("d8b96e8b-8fb9-4276-89c4-0033801d75ac"
      (:x 74.0 :y 238.0 :width 940.0 :height 735.0
        :style (:fill "#A0EEC0" :stroke "#0D1821" :stroke-width 0.0
          :typography (:align "left" :casing "normal" :face "bold" :font "Helvetica Neue" :letter-spacing -7.0 :line-height 90.0 :size 168.0 :vertical "middle"))))
    ("e4cd1cfb-108a-442e-8f2b-be94e68df5c8"
      (:x 1386.0 :y 504.4870437278722 :width 32.0 :height 203.0259125442556
        :style (:fill "#3E7CB1" :radius 16.0 :stroke "#0D1821" :stroke-width 0.0)))
    ("e76ed352-ac6c-47f4-84d2-0ac31d483fd7"
      (:x 1189.0 :y 384.0 :width 444.0 :height 444.0
        :style (:fill "#A0EEC0" :stroke "#0D1821" :stroke-width 0.0)))
    ("e92f795c-4fe4-48db-a5c6-248616af9bb1"
      (:x 88.0 :y 155.0 :width 1752.0 :height 3.0
        :style (:fill "#0D1821" :stroke "#0D1821" :stroke-width 0.0)))
    ("e948b8ba-54e5-4f03-8652-3d5e60c65c52"
      (:x 1098.0 :y 321.40356334035545 :width 32.0 :height 569.1928733192891
        :style (:fill "#3E7CB1" :radius 16.0 :stroke "#0D1821" :stroke-width 0.0)))
    ("f0b55db2-f3d5-4101-97be-d2a49a22b479"
      (:x 88.0 :y 155.0 :width 1752.0 :height 3.0
        :style (:fill "#A0EEC0" :stroke "#0D1821" :stroke-width 0.0)))
    ("f1af45c0-c0e4-4e3d-94d4-cc617bd691cd"
      (:x 88.0 :y 155.0 :width 1752.0 :height 3.0
        :style (:fill "#F1FFFA" :stroke "#0D1821" :stroke-width 0.0)))
    ("f7aa79be-0f50-4888-97a5-70d19e8096ea"
      (:x 1194.0 :y 284.169632774555 :width 32.0 :height 643.66073445089
        :style (:fill "#3E7CB1" :radius 16.0 :stroke "#0D1821" :stroke-width 0.0)))
    ("f81d7657-76b0-42b2-875d-9581e758b444"
      (:x 1288.0 :y 483.0 :width 246.0 :height 246.0
        :style (:fill "#0D1821" :stroke "#0D1821" :stroke-width 0.0)))
    ("f8e54c9b-5e6e-4737-a954-00ecb68812b3"
      (:x 1674.0 :y 295.828614359172 :width 32.0 :height 620.342771281656
        :style (:fill "#3E7CB1" :radius 16.0 :stroke "#0D1821" :stroke-width 0.0)))
    ("f952ea17-f4d6-4e21-9627-17dc11f5882a"
      (:x 88.0 :y 84.0 :width 34.0 :height 34.0
        :style (:fill "#B9314F" :stroke "#0D1821" :stroke-width 0.0)))
    ("fb01aa63-25d6-4e58-b967-1275feec6b9a"
      (:x 1146.0 :y 280.1908086770228 :width 32.0 :height 651.6183826459544
        :style (:fill "#3E7CB1" :radius 16.0 :stroke "#0D1821" :stroke-width 0.0)))))
