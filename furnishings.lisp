;;; Raised scenery shares the actor layer: sprite centres are depth anchors.
;;; Transparent padding puts the artwork above its anchor without a new layer.
(define %jrpg-furnishing-files
  '#("wall.svg" "wall-clock.svg" "wall-bookshelf.svg"
     "wall-lantern-left.svg" "wall-lantern-right.svg"
     "blanket.svg" "pendulum.svg" "lantern-light.svg"))
(define (%jrpg-furnishing-source index)
  (%jrpg-art-source (vector-ref %jrpg-furnishing-files index)))

(define (%jrpg-furnishing-phase kind x y time)
  (if (= kind 6) (modulo (quotient time 160) 8)
      ;; Stagger flames spatially, without randomness or real-time clocks.
      (modulo (+ (quotient time 120) (quotient x 64) (quotient y 64)) 4)))
(define (%jrpg-pendulum-offset phase)
  (vector-ref '#(-2 -1 0 1 2 1 0 -1) phase))
(define (%jrpg-lantern-tint phase)
  (case phase
    ((0) (color 255 211 116 240)) ((1) (color 255 177 81 210))
    ((2) (color 255 226 143 255)) (else (color 255 195 99 225))))

;;; Entries are #(image-index world-centre-x world-depth-y).
;;; Source IDs and transforms, not render indices, identify scenery.
(define (%jrpg-furnishing-layout)
  (let ((out '()))
    (do ((row 0 (+ row 1))) ((= row (vector-length jrpg-scene-map)))
      (do ((column 0 (+ column 1)))
          ((= column (vector-length (vector-ref jrpg-scene-map row))))
        (let* ((tile (vector-ref (vector-ref jrpg-scene-map row) column))
               (flags (vector-ref (vector-ref jrpg-scene-transforms row) column))
               (mask (%jrpg-wall-mask tile flags))
               (east (odd? (quotient mask 2))) (west (>= mask 8)))
          (cond
            ((or east west)
             (let ((kind (cond ((not west) 3) ((not east) 4)
                     ((and (= row 6) (= column 5)) 1)
                     ((and (= row 9) (= column 15)) 2) (else 0)))
                   (x (+ (* column 64) 32)) (y (* row 64)))
               (set! out (cons (vector kind x y) out))
               ;; Reverse at the end keeps the decoration AFTER its wall on
               ;; equal-depth stable sorting. Both retain the same y anchor.
               (when (memv kind '(1 3 4))
                 (set! out (cons (vector (if (= kind 1) 6 7) x y) out)))))
            ((= tile 23)
             ;; Foot-cell centre is below an occupant's depth, but above the
             ;; next row's actor centre. Blanket begins on the pillow cell.
             (set! out (cons (vector 5 (+ (* column 64) 32) (+ (* row 64) 32)) out)))))))
    (reverse out)))
