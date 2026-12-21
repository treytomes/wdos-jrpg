;;; Raised scenery shares the actor layer: sprite centres are depth anchors.
;;; Transparent padding puts the artwork above its anchor without a new layer.
(define (%jrpg-wall-face-svg kind)
  (let ((left (if (= kind 3) 4 0)) (right (if (= kind 4) 12 16)))
    (string-append
      "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"32\" viewBox=\"0 -16 16 32\">"
      "<rect x=\"" (number->string left) "\" y=\"-10\" width=\""
      (number->string (- right left)) "\" height=\"21\" fill=\"#ead5a2\"/>"
      "<path d=\"M" (number->string left) " -10H" (number->string right)
      "M" (number->string left) " 11H" (number->string right)
      "\" stroke=\"#654b37\" stroke-width=\"1\" fill=\"none\"/>"
      "<rect x=\"" (number->string left) "\" y=\"-10\" width=\""
      (number->string (- right left)) "\" height=\"3\" fill=\"#9c7050\"/>"
      (case kind
        ((1) "<rect x=\"5\" y=\"-5\" width=\"6\" height=\"9\" fill=\"#654b37\"/><circle cx=\"8\" cy=\"-2\" r=\"2\" fill=\"#f4e7c8\"/><path d=\"M8 -3V-2H9\" stroke=\"#896240\" stroke-width=\"0.5\" fill=\"none\"/>")
        ((2) "<rect x=\"1\" y=\"-5\" width=\"14\" height=\"12\" fill=\"#654b37\"/><rect x=\"2\" y=\"-4\" width=\"12\" height=\"10\" fill=\"#896240\"/><path d=\"M2 1H14M2 6H14\" stroke=\"#c29a5b\" stroke-width=\"1\"/><path d=\"M4 -3V0M10 2V5\" stroke=\"#477ca8\" stroke-width=\"2\"/><path d=\"M7 -3V0M4 2V5\" stroke=\"#a44c68\" stroke-width=\"2\"/><path d=\"M11 -3V0M7 2V5\" stroke=\"#edcf74\" stroke-width=\"2\"/>")
        ((3 4) "<path d=\"M8 -6V-3\" stroke=\"#654b37\" stroke-width=\"1\"/><rect x=\"6\" y=\"-3\" width=\"4\" height=\"6\" fill=\"#654b37\"/>")
        (else ""))
      "</svg>")))
(define %jrpg-blanket-svg
  "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"40\" viewBox=\"0 -20 16 40\"><rect x=\"2\" y=\"-15\" width=\"12\" height=\"26\" fill=\"#477ca8\"/><rect x=\"2\" y=\"-15\" width=\"12\" height=\"3\" fill=\"#a6c7d8\"/><path d=\"M4 -11V10M12 -11V10M2 8H14\" stroke=\"#78a2bb\" stroke-width=\"1\" fill=\"none\"/><path d=\"M3 -6H13M3 2H13\" stroke=\"#588bb2\" stroke-width=\"0.5\" fill=\"none\"/></svg>")
(define %jrpg-pendulum-svg
  "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"32\" viewBox=\"0 -16 16 32\"><path d=\"M8 1V3\" stroke=\"#c29a5b\" stroke-width=\"0.5\" fill=\"none\"/><circle cx=\"8\" cy=\"3\" r=\"0.75\" fill=\"#edcf74\"/></svg>")
(define %jrpg-lantern-light-svg
  "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"32\" viewBox=\"0 -16 16 32\"><circle cx=\"8\" cy=\"0\" r=\"3\" fill=\"#ffffff\" fill-opacity=\"0.18\"/><rect x=\"7\" y=\"-2\" width=\"2\" height=\"4\" fill=\"#ffffff\"/><rect x=\"7.5\" y=\"-1\" width=\"1\" height=\"2\" fill=\"#ffffff\"/></svg>")
(define (%jrpg-furnishing-source index)
  (case index
    ((5) %jrpg-blanket-svg) ((6) %jrpg-pendulum-svg)
    ((7) %jrpg-lantern-light-svg) (else (%jrpg-wall-face-svg index))))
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
