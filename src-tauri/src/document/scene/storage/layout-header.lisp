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
